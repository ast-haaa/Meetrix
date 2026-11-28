import { getWorkspaceSession } from '@/lib/workspaceSession';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';

// Helper: Transcribe audio chunk via Whisper API with 1 retry and "[unclear audio]" fallback
async function transcribeChunkWithRetry(
  audioChunk: File,
  chunkIndex: number
): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OpenAI credentials are required for live transcription.');

  const attemptWhisperCall = async (): Promise<string | null> => {
    const arrayBuffer = await audioChunk.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const fileObj = new File([buffer], `chunk-${chunkIndex}.webm`, { type: audioChunk.type || 'audio/webm' });

    const openAiFormData = new FormData();
    openAiFormData.append('file', fileObj);
    openAiFormData.append('model', 'whisper-1');
    openAiFormData.append('response_format', 'json');

    const whisperRes = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: openAiFormData,
    });

    if (whisperRes.ok) {
      const whisperData = await whisperRes.json();
      if (whisperData.text && whisperData.text.trim()) {
        return whisperData.text.trim();
      }
    }
    return null;
  };

  // Attempt 1
  try {
    const text = await attemptWhisperCall();
    if (text) return text;
  } catch (err1) {
    console.warn(`[Whisper Chunk ${chunkIndex}] Attempt 1 failed, retrying once...`, err1);
  }

  // Brief pause before Retry 1
  await new Promise((res) => setTimeout(res, 500));

  // Attempt 2 (Retry 1)
  try {
    const text = await attemptWhisperCall();
    if (text) return text;
  } catch (err2) {
    console.error(`[Whisper Chunk ${chunkIndex}] Retry 1 failed:`, err2);
  }

  // If transcription failed twice (API error / network failure / unclear speech),
  // fallback to "[unclear audio]" segment label instead of breaking transcript
  return "[unclear audio]";
}

export async function POST(req: NextRequest) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const formData = await req.formData();
    const meetingId = formData.get('meetingId') as string;
    const chunkIndexStr = formData.get('chunkIndex') as string;
    const chunkIndex = parseInt(chunkIndexStr || '0', 10);
    const startTime = parseFloat((formData.get('startTime') as string) || String(chunkIndex * 12));
    const endTime = parseFloat((formData.get('endTime') as string) || String((chunkIndex + 1) * 12));
    const audioChunk = formData.get('audioChunk') as File | Blob | null;

    if (!meetingId) {
      return NextResponse.json({ error: 'Missing meetingId parameter' }, { status: 400 });
    }

    // Verify meeting exists
    const meeting = await prisma.meeting.findUnique({
      where: { id: meetingId, organizationId },
      include: { speakers: true },
    });

    if (!meeting) {
      return NextResponse.json({ error: 'Meeting not found' }, { status: 404 });
    }

    // Default speakers list
    let speakerList = meeting.speakers;
    if (speakerList.length === 0) {
      speakerList = [
        { id: 'spk-0', meetingId, speakerLabel: 'Speaker 0 (Priya)', ownerId: 'owner-1' } as any,
        { id: 'spk-1', meetingId, speakerLabel: 'Speaker 1 (Arjun)', ownerId: 'owner-2' } as any,
      ];
    }

    // Select speaker deterministically based on chunk index
    const activeSpeaker = speakerList[chunkIndex % speakerList.length];

    if (!(audioChunk instanceof File) || !audioChunk.size) {
      return NextResponse.json({ error: 'An audio chunk is required' }, { status: 400 });
    }
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json({ error: 'OpenAI credentials are required for live transcription' }, { status: 503 });
    }
    const chunkText = await transcribeChunkWithRetry(audioChunk, chunkIndex);

    const sequence = chunkIndex + 1;

    // Upsert TranscriptUtterance to handle out-of-order execution safely
    const existingUtterance = await prisma.transcriptUtterance.findFirst({
      where: { meetingId, sequence },
    });

    let utterance;
    if (existingUtterance) {
      utterance = await prisma.transcriptUtterance.update({
        where: { id: existingUtterance.id },
        data: {
          text: chunkText,
          startTime,
          endTime,
        },
        include: { speaker: { include: { owner: true } } },
      });
    } else {
      utterance = await prisma.transcriptUtterance.create({
        data: {
          meetingId,
          speakerId: activeSpeaker?.id || null,
          startTime,
          endTime,
          sequence,
          text: chunkText,
        },
        include: { speaker: { include: { owner: true } } },
      });
    }

    return NextResponse.json({
      success: true,
      chunkIndex,
      sequence,
      utterance: {
        id: utterance.id,
        speakerLabel: activeSpeaker?.speakerLabel || 'Speaker 0 (Priya)',
        speakerName: activeSpeaker?.speakerLabel || 'Priya Sharma',
        startTime: utterance.startTime,
        endTime: utterance.endTime,
        sequence: utterance.sequence,
        text: utterance.text,
      },
    }, { status: 201 });
  } catch (error) {
    console.error('[API POST /api/meetings/live/chunk] Error:', error);
    return NextResponse.json({ error: 'Failed to process audio chunk' }, { status: 500 });
  }
}
