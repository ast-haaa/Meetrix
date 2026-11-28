import { validateAudioFormat, chunkAudioBuffer, withRetry } from './audioUtils';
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

  // 2. Audio Chanking for large files (> 25MB OpenAI Limit)
  const audioChunks = chunkAudioBuffer(audioBuffer);
  const transcriptionStart = performance.now();
  const allWhisperSegments: WhisperSegment[] = [];
  let totalDurationSeconds = 0;
  let timeOffsetSeconds = 0;

  for (let i = 0; i < audioChunks.length; i++) {
    const chunk = audioChunks[i];
    console.log(`[Whisper Pipeline] Processing chunk ${i + 1}/${audioChunks.length}...`);

    const chunkResult = await withRetry(async () => {
      const formData = new FormData();
      const blob = new Blob([new Uint8Array(chunk)], { type: mimeType || 'audio/mp3' });
      formData.append('file', blob, `chunk_${i}_${fileName}`);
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
        throw new Error(`Whisper API HTTP ${res.status}: ${errText}`);
      }

      return await res.json();
    });

    const chunkSegments = (chunkResult.segments || []).map((seg: any) => ({
      start: (seg.start || 0) + timeOffsetSeconds,
      end: (seg.end || 0) + timeOffsetSeconds,
      text: seg.text || '',
    }));

    allWhisperSegments.push(...chunkSegments);
    const chunkDuration = chunkResult.duration || 60;
    totalDurationSeconds += chunkDuration;
    timeOffsetSeconds += chunkDuration;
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
            'Content-Type': mimeType || 'audio/mp3',
          },
          body: new Uint8Array(audioBuffer),
        });

        if (!res.ok) throw new Error(`Deepgram HTTP ${res.status}`);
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
  } catch {
    throw new Error('Speaker diarization failed.');
  }
  if (!diarizationSegments.length && allWhisperSegments.length) throw new Error('Speaker diarization returned no timestamps.');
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

  for (const utt of result.utterances) {
    if (!speakerMap[utt.speakerLabel]) {
      const speaker = await prisma.meetingSpeaker.upsert({
        where: {
          meetingId_speakerLabel: {
            meetingId,
            speakerLabel: utt.speakerLabel,
          },
        },
        update: {},
        create: {
          meetingId,
          speakerLabel: utt.speakerLabel,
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
