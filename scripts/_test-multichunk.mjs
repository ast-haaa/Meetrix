import fs from 'node:fs';
process.loadEnvFile('E:/Desktop/meetrix/ai_saas/.env');

import { processAudioWithFfmpeg } from '../src/lib/ai/audioUtils.ts';
import { withRetry } from '../src/lib/ai/audioUtils.ts';

async function testMultiChunkWhisper() {
  console.log('=== Testing Multi-Chunk Duration-Aware Segmentation with Whisper ===');
  const filePath = 'C:/Users/ASTHA/Downloads/meetrix_demo-1.mp4';
  const buffer = fs.readFileSync(filePath);

  // Force maxChunkSizeBytes small (1 MB) to force multi-chunk segmentation
  const processed = await processAudioWithFfmpeg(buffer, 'meetrix_demo-1.mp4', { maxChunkSizeBytes: 1024 * 1024 });

  try {
    console.log(`Created ${processed.chunks.length} chunks. Verifying all chunks transcribe on OpenAI Whisper...`);
    const apiKey = process.env.OPENAI_API_KEY;

    for (let i = 0; i < processed.chunks.length; i++) {
      const chunk = processed.chunks[i];
      console.log(`Sending Chunk ${i + 1}/${processed.chunks.length} (${(chunk.sizeBytes / 1024).toFixed(1)} KB, offset: ${chunk.startTimeOffset.toFixed(2)}s)...`);

      const res = await withRetry(async () => {
        const formData = new FormData();
        const blob = new Blob([new Uint8Array(chunk.buffer)], { type: 'audio/mp3' });
        formData.append('file', blob, `chunk_${i}.mp3`);
        formData.append('model', 'whisper-1');
        formData.append('response_format', 'verbose_json');

        const apiRes = await fetch('https://api.openai.com/v1/audio/transcriptions', {
          signal: AbortSignal.timeout(90_000),
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}` },
          body: formData,
        });

        if (!apiRes.ok) {
          const text = await apiRes.text();
          const err = new Error(`Whisper HTTP ${apiRes.status}: ${text}`);
          err.status = apiRes.status;
          throw err;
        }
        return await apiRes.json();
      });

      console.log(`✓ Chunk ${i + 1} transcribed successfully! Text snippet: "${(res.text || '').slice(0, 80)}..."`);
    }

    console.log('✓ ALL CHUNKS TRANSCRIBED WITHOUT DECODING ERRORS (No HTTP 400)!');
  } finally {
    await processed.cleanup();
    console.log('✓ Cleaned up temporary files.');
  }
}

testMultiChunkWhisper().catch(err => {
  console.error('Multi-chunk test failed:', err);
  process.exit(1);
});
