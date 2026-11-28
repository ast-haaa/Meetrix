import { validateAudioFormat } from './audioUtils';
import { processAudioWithFfmpeg, withRetry } from './serverAudio';
import { mergeTranscriptionWithDiarization, WhisperSegment, DiarizationSegment, MergedUtterance } from './diarization';
import { prisma } from '@/lib/db/prisma';
import { recordTiming, type PipelineTimings } from './pipelineTiming';

export interface TranscriptionPipelineResult {
  text: string;
  durationSeconds: number;
  utterances: MergedUtterance[];
}

export async function runTranscriptionAndDiarizationPipeline(
  audioBuffer: Buffer,
  fileName: string,
  mimeType?: string,
  timings: PipelineTimings = {},
): Promise<TranscriptionPipelineResult> {
  // 1. Audio Format & MIME Type Validation
  const formatValidation = validateAudioFormat(fileName, mimeType);
  if (!formatValidation.isValid) {
    throw new Error(formatValidation.error);
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OpenAI credentials are required for transcription.');

  // 2. Audio Processing: Convert to 16kHz mono MP3 (64kbps) & segment with FFmpeg if > 24MB
  const processed = await processAudioWithFfmpeg(audioBuffer, fileName);

  try {
    const { chunks: audioChunks, fullAudioBuffer, totalDurationSeconds } = processed;
    const transcriptionStart = performance.now();
    const allWhisperSegments: WhisperSegment[] = [];

    for (let i = 0; i < audioChunks.length; i++) {
      const chunk = audioChunks[i];
      console.log(`[Whisper Pipeline] Processing chunk ${i + 1}/${audioChunks.length} (${(chunk.sizeBytes / (1024 * 1024)).toFixed(2)} MB, offset: ${chunk.startTimeOffset.toFixed(2)}s, duration: ${chunk.duration.toFixed(2)}s)...`);

      const chunkResult = await withRetry(async () => {
        const formData = new FormData();
        const blob = new Blob([new Uint8Array(chunk.buffer)], { type: 'audio/mp3' });
        formData.append('file', blob, `chunk_${i}.mp3`);
        formData.append('model', 'whisper-1');
        formData.append('response_format', 'verbose_json');

        const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
          signal: AbortSignal.timeout(90_000),
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
          },
          body: formData,
        });

        if (!res.ok) {
          const errText = await res.text();
          const error: any = new Error(`Whisper API HTTP ${res.status}: ${errText}`);
          error.status = res.status;
          throw error;
        }

        return await res.json();
      });

      const chunkSegments = (chunkResult.segments || []).map((seg: any) => ({
        start: (seg.start || 0) + chunk.startTimeOffset,
        end: (seg.end || 0) + chunk.startTimeOffset,
        text: seg.text || '',
      }));

      allWhisperSegments.push(...chunkSegments);
    }

    recordTiming(timings, 'transcription', transcriptionStart);
    const diarizationStart = performance.now();

    // 3. PyAnnote / Deepgram Speaker Diarization Interfacing
    const diarizationSegments: DiarizationSegment[] = [];
    try {
      const deepgramKey = process.env.DEEPGRAM_API_KEY;
      if (deepgramKey) {
        console.log('[Diarization API] Calling Deepgram API with speaker diarization enabled...');
        const diarRes = await withRetry(async () => {
          const res = await fetch('https://api.deepgram.com/v1/listen?diarize=true&punctuate=true', {
            signal: AbortSignal.timeout(90_000),
            method: 'POST',
            headers: {
              Authorization: `Token ${deepgramKey}`,
              'Content-Type': 'audio/mp3',
            },
            body: new Uint8Array(fullAudioBuffer),
          });

          if (!res.ok) {
            const errText = await res.text();
            const error: any = new Error(`Deepgram HTTP ${res.status}: ${errText}`);
            error.status = res.status;
            throw error;
          }
          return await res.json();
        });

        const words = diarRes.results?.channels?.[0]?.alternatives?.[0]?.words || [];
        for (const w of words) {
          diarizationSegments.push({
            speaker: `SPEAKER_${String(w.speaker).padStart(2, '0')}`,
            start: w.start || 0,
            end: w.end || 0,
          });
        }
      }
    } catch (err: any) {
      console.warn('[Diarization API] Deepgram call encountered error:', err.message);
      throw new Error('Speaker diarization failed.');
    }

    if (!diarizationSegments.length && allWhisperSegments.length) {
      throw new Error('Speaker diarization returned no timestamps.');
    }

    recordTiming(timings, 'diarization', diarizationStart);

    // 4. Merge Transcription + Diarization into clean speaker-labeled transcript
    const alignmentStart = performance.now();
    const mergedUtterances = mergeTranscriptionWithDiarization(allWhisperSegments, diarizationSegments);
    const fullText = mergedUtterances.map((u) => `${u.speakerLabel}: "${u.text}"`).join('\n');

    recordTiming(timings, 'alignment', alignmentStart);
    return {
      text: fullText,
      durationSeconds: Math.round(totalDurationSeconds),
      utterances: mergedUtterances,
    };
  } finally {
    // 5. Always clean up temporary audio files
    await processed.cleanup();
  }
}

/**
 * Convenience wrapper for API routes to process audio upload and persist meeting & speaker transcript to database.
 */
export async function processAndPersistMeetingAudio(
  meetingId: string,
  audioBuffer: Buffer,
  fileName: string,
  mimeType?: string,
  timings: PipelineTimings = {},
) {
  // 1. Run pipeline
  const result = await runTranscriptionAndDiarizationPipeline(audioBuffer, fileName, mimeType, timings);

  // 2. Persist to Prisma database
  const persistenceStart = performance.now();
  const speakerMap: { [label: string]: string } = {};

  // Automatically match speakers to organization team member profiles
  const meetingRecord = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: { organizationId: true },
  });

  const orgOwners = meetingRecord?.organizationId
    ? await prisma.owner.findMany({ where: { organizationId: meetingRecord.organizationId } })
    : [];

  const resolveOwnerId = (speakerLabel: string): string | null => {
    const cleanLabel = speakerLabel.toLowerCase();
    for (const owner of orgOwners) {
      const ownerName = owner.name.toLowerCase();
      if (cleanLabel.includes(ownerName)) return owner.id;
      const firstName = ownerName.split(' ')[0];
      if (firstName.length >= 3 && cleanLabel.includes(firstName)) return owner.id;
    }
    return null;
  };

  for (const utt of result.utterances) {
    if (!speakerMap[utt.speakerLabel]) {
      const matchedOwnerId = resolveOwnerId(utt.speakerLabel);
      const speaker = await prisma.meetingSpeaker.upsert({
        where: {
          meetingId_speakerLabel: {
            meetingId,
            speakerLabel: utt.speakerLabel,
          },
        },
        update: {
          ...(matchedOwnerId ? { ownerId: matchedOwnerId } : {}),
        },
        create: {
          meetingId,
          speakerLabel: utt.speakerLabel,
          ownerId: matchedOwnerId,
        },
      });
      speakerMap[utt.speakerLabel] = speaker.id;
    }
  }

  // Store transcript utterances
  await prisma.transcriptUtterance.deleteMany({ where: { meetingId } });

  await prisma.transcriptUtterance.createMany({
    data: result.utterances.map((u, idx) => ({
      meetingId,
      speakerId: speakerMap[u.speakerLabel] || null,
      startTime: u.startTime,
      endTime: u.endTime,
      text: u.text,
      sequence: idx + 1,
    })),
  });

  // Update meeting status & duration
  await prisma.meeting.update({
    where: { id: meetingId },
    data: {
      status: 'TRANSCRIBED',
      durationSeconds: result.durationSeconds,
    },
  });

  recordTiming(timings, 'transcript_persistence', persistenceStart);
  return result;
}
