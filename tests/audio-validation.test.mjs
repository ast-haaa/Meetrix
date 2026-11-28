import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateAudioUpload } from '../src/lib/ai/audioUtils.ts';

test('rejects an empty recording', () => {
  assert.equal(validateAudioUpload(new File([], 'recording.wav')).isValid, false);
});

test('rejects a non-audio file', () => {
  assert.equal(validateAudioUpload(new File(['text'], 'notes.txt', { type: 'text/plain' })).isValid, false);
});

test('rejects an oversized recording without allocating a large buffer', () => {
  assert.equal(validateAudioUpload({ name: 'voice.wav', type: 'audio/wav', size: 500 * 1024 * 1024 + 1 }).isValid, false);
});

test('accepts WAV metadata and rejects a conflicting MIME type', () => {
  assert.equal(validateAudioUpload(new File(['data'], 'voice.wav', { type: 'audio/wav' })).isValid, true);
  assert.equal(validateAudioUpload(new File(['data'], 'voice.wav', { type: 'text/plain' })).isValid, false);
});
