import { getWorkspaceSession } from '@/lib/workspaceSession';
import { NextRequest, NextResponse } from 'next/server';
import { processAndPersistMeetingAudio } from '@/lib/ai/whisperService';
import { validateAudioUpload } from '@/lib/ai/audioUtils';
import { runComprehensiveExtraction } from '@/lib/ai/extractor';
import { prisma } from '@/lib/db/prisma';
import { recordTiming, serverTiming, type PipelineTimings } from '@/lib/ai/pipelineTiming';

export async function POST(req: NextRequest) {
  const totalStart = performance.now();
  const timings: PipelineTimings = {};
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const parseStart = performance.now();
    const formData = await req.formData();
    recordTiming(timings, 'multipart_parse', parseStart);
    const file = formData.get('file');
    const title = (formData.get('title') as string) || 'Audio Meeting Recording';
    const description = (formData.get('description') as string) || 'Ingested meeting audio';

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'No audio file uploaded. Please select a valid audio or video file.' },
        { status: 400 }
      );
    }

    const validationStart = performance.now();
    const validation = validateAudioUpload(file);
    recordTiming(timings, 'validation', validationStart);
    if (!validation.isValid) {
      recordTiming(timings, 'total', totalStart);
      return NextResponse.json({ error: validation.error }, {
        status: 400, headers: { 'Server-Timing': serverTiming(timings) },
      });
    }

    if (!process.env.OPENAI_API_KEY || !process.env.DEEPGRAM_API_KEY) {
      return NextResponse.json({ error: 'OpenAI and Deepgram credentials are required for meeting analysis' }, { status: 503 });
    }
    const readStart = performance.now();
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    recordTiming(timings, 'file_read', readStart);

    // 1. Create initial Meeting DB record
    const meetingStart = performance.now();
    const meeting = await prisma.meeting.create({
      data: {
        title: title || file.name,
        description,
        organizationId,
        status: 'PROCESSING',
      },
    });
    recordTiming(timings, 'meeting_create', meetingStart);

    try {
      // 2. Run Transcription & Diarization Pipeline with format validation, chunking, and retries
      const pipelineResult = await processAndPersistMeetingAudio(meeting.id, buffer, file.name, file.type, timings);

      // Fetch Past Context (Past Active Decisions & Past Open Action Items) for Cross-Meeting Audit
      const contextStart = performance.now();
      const pastActiveDecisions = await prisma.decision.findMany({
        where: {
          originMeeting: { organizationId }, originMeetingId: { not: meeting.id },
          status: { in: ['ACTIVE', 'IN_PROGRESS', 'UNACTED_ALERT'] },
        },
      });

      const pastOpenActionItems = await prisma.actionItem.findMany({
        where: {
          meeting: { organizationId }, meetingId: { not: meeting.id },
          status: { in: ['OPEN', 'IN_PROGRESS'] },
        },
      });

      const pastContextInput = {
        pastDecisions: pastActiveDecisions.map((d) => ({ id: d.id, title: d.title, context: d.context, status: d.status })),
        pastActionItems: pastOpenActionItems.map((a) => ({ id: a.id, title: a.title, status: a.status })),
      };
      recordTiming(timings, 'context_lookup', contextStart);

      // 3. Run LLM Structured Extraction with Owner Inference & Cross-Meeting Audit
      const extractionStart = performance.now();
      const extraction = await runComprehensiveExtraction(pipelineResult.utterances, pastContextInput);
      recordTiming(timings, 'extraction', extractionStart);
      const persistenceStart = performance.now();

      // Update speaker identities with names extracted from conversational context
      if (extraction.speakerIdentities && typeof extraction.speakerIdentities === 'object') {
        for (const [rawLabel, inferredName] of Object.entries(extraction.speakerIdentities)) {
          if (inferredName && typeof inferredName === 'string' && inferredName.trim()) {
            const cleanName = inferredName.trim();
            const matchedOwner = await prisma.owner.findFirst({
              where: {
                organizationId,
                name: { contains: cleanName },
              },
            });
            await prisma.meetingSpeaker.updateMany({
              where: { meetingId: meeting.id, speakerLabel: rawLabel },
              data: {
                speakerLabel: cleanName,
                ...(matchedOwner ? { ownerId: matchedOwner.id } : {}),
              },
            });
          }
        }
      }

      // Store Extracted Decisions in Database
      for (const dec of extraction.decisions) {
        await prisma.decision.create({
          data: {
            originMeetingId: meeting.id,
            title: dec.title,
            context: dec.context,
            rationale: dec.rationale || 'Extracted automatically from diarized transcript.',
            status: 'ACTIVE',
            impactScore: dec.impactScore,
          },
        });
      }

      // Store Extracted Action Items with Owner Inference in Database
      for (const act of extraction.actionItems) {
        await prisma.actionItem.create({
          data: {
            meetingId: meeting.id,
            title: act.title,
            description: `${act.description || 'Assigned task ticket.'}\n\nOwner Inference: ${act.ownerInferenceReasoning}`,
            status: 'OPEN',
            priority: act.priority,
            dueDate: new Date(Date.now() + act.dueDateDaysFromNow * 24 * 60 * 60 * 1000),
          },
        });
      }

      // Process Cross-Meeting Audit Flags (Repeated Decisions & Unacted Past Action Items)
      const audit = extraction.crossMeetingAudit;

      // Flag Repeated / Unresolved Decisions
      for (const repeatedId of audit.repeatedDecisionIds) {
        try {
          await prisma.decision.update({
            where: { id: repeatedId, originMeeting: { organizationId } },
            data: { status: 'UNACTED_ALERT' },
          });

          await prisma.followThroughTracking.upsert({
            where: {
              decisionId_reviewMeetingId: {
                decisionId: repeatedId,
                reviewMeetingId: meeting.id,
              },
            },
            update: {
              statusAtReview: 'UNACTED_ALERT',
              evidenceText: `Repeated Decision Detected: Decision was re-discussed in meeting "${meeting.title}" because work was never resolved.`,
              confidenceScore: 0.93,
              flaggedUnacted: true,
            },
            create: {
              decisionId: repeatedId,
              reviewMeetingId: meeting.id,
              statusAtReview: 'UNACTED_ALERT',
              evidenceText: `Repeated Decision Detected: Decision was re-discussed in meeting "${meeting.title}" because work was never resolved.`,
              confidenceScore: 0.93,
              flaggedUnacted: true,
            },
          });
        } catch (e) {
          // Ignore if mock ID
        }
      }

      // Flag Fulfilled Past Decisions
      for (const fulfilledId of audit.fulfilledDecisionIds) {
        try {
          await prisma.decision.update({
            where: { id: fulfilledId, originMeeting: { organizationId } },
            data: { status: 'FULFILLED' },
          });
        } catch (e) {
          // Ignore if mock ID
        }
      }

      // Update final meeting status
      const updatedMeeting = await prisma.meeting.update({
        where: { id: meeting.id, organizationId },
        data: { status: 'ANALYZED' },
        include: {
          speakers: { include: { owner: true } },
          transcriptUtterances: { orderBy: { sequence: 'asc' } },
          decisions: true,
          actionItems: true,
        },
      });

      recordTiming(timings, 'analysis_persistence', persistenceStart);
      recordTiming(timings, 'total', totalStart);
      return NextResponse.json(
        {
          success: true,
          meeting: updatedMeeting,
          extraction,
          message: 'Audio transcribed, decisions & action items extracted with owner inference and cross-meeting audit.',
        },
        { status: 201, headers: { 'Server-Timing': serverTiming(timings) } }
      );
    } catch (pipelineError: any) {
      await prisma.meeting.update({
        where: { id: meeting.id, organizationId },
        data: {
          status: 'FAILED',
          processingError: pipelineError.message,
        },
      });

      if (pipelineError.message.includes('Unsupported audio format') || pipelineError.message.includes('Unsupported MIME type')) {
        return NextResponse.json({ error: pipelineError.message }, { status: 400 });
      }

      return NextResponse.json(
        { error: 'Transcription & Extraction pipeline failed', details: pipelineError.message },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error('[API POST /api/meetings/upload] Server error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
