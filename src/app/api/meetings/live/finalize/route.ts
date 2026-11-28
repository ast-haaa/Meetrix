import { getWorkspaceSession } from '@/lib/workspaceSession';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { runComprehensiveExtraction } from '@/lib/ai/extractor';
import { processAndPersistMeetingAudio } from '@/lib/ai/whisperService';
import { validateAudioUpload } from '@/lib/ai/audioUtils';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'path';

export async function POST(req: NextRequest) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const formData = await req.formData();
    const meetingId = formData.get('meetingId') as string;
    const fullAudioFile = formData.get('fullAudioFile');

    if (!meetingId) {
      return NextResponse.json({ error: 'Missing meetingId parameter' }, { status: 400 });
    }

    const meeting = await prisma.meeting.findUnique({
      where: { id: meetingId, organizationId },
      include: {
        transcriptUtterances: { orderBy: { sequence: 'asc' } },
        speakers: { include: { owner: true } },
      },
    });

    if (!meeting) {
      return NextResponse.json({ error: 'Meeting not found' }, { status: 404 });
    }

    if (!(fullAudioFile instanceof File)) return NextResponse.json({ error: 'Recording required' }, { status: 400 });
    const validation = validateAudioUpload(fullAudioFile);
    if (!validation.isValid) return NextResponse.json({ error: validation.error }, { status: 400 });
    if (!process.env.OPENAI_API_KEY || !process.env.DEEPGRAM_API_KEY) {
      return NextResponse.json({ error: 'OpenAI and Deepgram credentials are required for live analysis' }, { status: 503 });
    }
    const buffer = Buffer.from(await fullAudioFile.arrayBuffer());
    const pipeline = await processAndPersistMeetingAudio(meeting.id, buffer, fullAudioFile.name, fullAudioFile.type);
    const extension = fullAudioFile.type.includes('mp4') ? 'mp4' : fullAudioFile.type.includes('mp3') ? 'mp3'
      : fullAudioFile.type.includes('wav') ? 'wav' : 'webm';
    const fileName = `live-${meeting.id}.${extension}`;
    const directory = path.join(process.cwd(), 'private-audio');
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, fileName), buffer);
    const savedAudioUrl = '/api/meetings/audio?file=' + fileName;

    // Step 3: Trigger Decision & Action-Item Extraction Pipeline (Same as Upload Flow)
    const pastActiveDecisions = await prisma.decision.findMany({
      where: { originMeeting: { organizationId }, originMeetingId: { not: meeting.id }, status: { in: ['ACTIVE', 'IN_PROGRESS', 'UNACTED_ALERT'] } },
    });

    const pastOpenActionItems = await prisma.actionItem.findMany({
      where: { meeting: { organizationId }, meetingId: { not: meeting.id }, status: { in: ['OPEN', 'IN_PROGRESS'] } },
    });

    const pastContextInput = {
      pastDecisions: pastActiveDecisions.map(d => ({ id: d.id, title: d.title, context: d.context, status: d.status })),
      pastActionItems: pastOpenActionItems.map(a => ({ id: a.id, title: a.title, assigneeName: a.assigneeId || undefined, status: a.status })),
    };

    const extraction = await runComprehensiveExtraction(pipeline.utterances, pastContextInput);

    // Save Extracted Decisions
    for (const dec of extraction.decisions) {
      await prisma.decision.create({
        data: {
          originMeetingId: meeting.id,
          title: dec.title,
          context: dec.context,
          rationale: dec.rationale || 'Extracted automatically from finalized live meeting transcript.',
          status: 'ACTIVE',
          impactScore: dec.impactScore,
        },
      });
    }

    // Save Extracted Action Items with Owner Inference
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

    // Cross-Meeting Audit Flags (Unacted decisions & fulfilled tracking)
    for (const repeatedId of extraction.crossMeetingAudit.repeatedDecisionIds) {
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
            evidenceText: `Repeated Decision: Flagged during live meeting "${meeting.title}" analysis.`,
            confidenceScore: 0.94,
            flaggedUnacted: true,
          },
          create: {
            decisionId: repeatedId,
            reviewMeetingId: meeting.id,
            statusAtReview: 'UNACTED_ALERT',
            evidenceText: `Repeated Decision: Flagged during live meeting "${meeting.title}" analysis.`,
            confidenceScore: 0.94,
            flaggedUnacted: true,
          },
        });
      } catch {}
    }

    // Step 4: Finalize Meeting State to ANALYZED
    const updatedMeeting = await prisma.meeting.update({
      where: { id: meeting.id, organizationId },
      data: {
        status: 'ANALYZED',
        audioUrl: savedAudioUrl,
        durationSeconds: pipeline.durationSeconds,
      },
      include: {
        speakers: { include: { owner: true } },
        transcriptUtterances: { orderBy: { sequence: 'asc' } },
        decisions: true,
        actionItems: true,
      },
    });

    return NextResponse.json({
      success: true,
      meeting: updatedMeeting,
      extraction,
      message: 'Full diarization merged, decisions & action items extracted, meeting finalized.',
    }, { status: 200 });
  } catch (error) {
    console.error('[API POST /api/meetings/live/finalize] Error:', error);
    return NextResponse.json({ error: 'Failed to finalize live meeting' }, { status: 500 });
  }
}
