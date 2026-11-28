import fs from 'node:fs';
process.loadEnvFile('E:/Desktop/meetrix/ai_saas/.env');

import { runTranscriptionAndDiarizationPipeline } from '../src/lib/ai/whisperService.ts';
import { runComprehensiveExtraction } from '../src/lib/ai/extractor.ts';

async function main() {
  console.log('=== Meetrix Real API Pipeline Test ===');
  const filePath = 'C:/Users/ASTHA/Downloads/meetrix_demo-1.mp4';
  if (!fs.existsSync(filePath)) {
    throw new Error('Test file not found: ' + filePath);
  }

  const buffer = fs.readFileSync(filePath);
  console.log(`Original file: ${filePath}`);
  console.log(`Original size: ${(buffer.length / (1024 * 1024)).toFixed(2)} MB`);

  console.log('\n[1/3] Running FFmpeg compression, Whisper transcription & Deepgram diarization...');
  const t0 = Date.now();
  const transcriptResult = await runTranscriptionAndDiarizationPipeline(buffer, 'meetrix_demo-1.mp4', 'video/mp4');
  const t1 = Date.now();
  console.log(`✓ Transcription & Diarization finished in ${((t1 - t0) / 1000).toFixed(1)}s`);
  console.log(`  Duration: ${transcriptResult.durationSeconds}s (~${(transcriptResult.durationSeconds / 60).toFixed(1)} min)`);
  console.log(`  Utterances count: ${transcriptResult.utterances.length}`);

  console.log('\nSample Utterances:');
  for (const u of transcriptResult.utterances.slice(0, 4)) {
    console.log(`  [${u.startTime.toFixed(1)}s - ${u.endTime.toFixed(1)}s] ${u.speakerLabel}: "${u.text}"`);
  }

  console.log('\n[2/3] Running LLM Structured Extraction (Decisions & Action Items with Owner Inference)...');
  const extraction = await runComprehensiveExtraction(transcriptResult.utterances);
  const t2 = Date.now();
  console.log(`✓ Extraction finished in ${((t2 - t1) / 1000).toFixed(1)}s`);

  console.log('\nExtracted Decisions:');
  for (const d of extraction.decisions) {
    console.log(`  • [Impact: ${d.impactScore}/5] ${d.title} (Rationale: ${d.rationale})`);
  }

  console.log('\nExtracted Action Items:');
  for (const a of extraction.actionItems) {
    console.log(`  • [${a.priority}] ${a.title} -> Assignee: ${a.inferredOwnerName} (Due: +${a.dueDateDaysFromNow}d)`);
    console.log(`    Reasoning: ${a.ownerInferenceReasoning}`);
  }

  console.log(`\n=== All Pipeline Stages Succeeded! Total time: ${((t2 - t0) / 1000).toFixed(1)}s ===`);
}

main().catch(err => {
  console.error('\n❌ Pipeline Test Error:', err);
  process.exit(1);
});
