const ALLOWED_AUDIO_EXTENSIONS = ['.mp3', '.wav', '.m4a', '.webm', '.ogg', '.flac', '.aac', '.mp4'];
const ALLOWED_MIME_TYPES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/m4a',
  'audio/x-m4a',
  'audio/webm',
  'audio/ogg',
  'audio/flac',
  'audio/aac',
  'video/mp4',
  'video/webm',
];

export interface AudioValidationResult {
  isValid: boolean;
  error?: string;
}

/**
 * Validates audio upload in client components and server endpoints.
 * Pure function with no Node.js dependencies.
 */
export function validateAudioUpload(file: { name?: string; type?: string; size: number }): AudioValidationResult {
  if (file.size === 0) return { isValid: false, error: 'The recording is empty.' };
  if (file.size > 500 * 1024 * 1024) return { isValid: false, error: 'The recording exceeds the 500 MB limit.' };
  return validateAudioFormat(file.name || 'recording.wav', file.type);
}

/**
 * Validates audio file extension and MIME type.
 * Pure function with no Node.js dependencies.
 */
export function validateAudioFormat(fileName: string, mimeType?: string): AudioValidationResult {
  const lastDot = fileName.lastIndexOf('.');
  const ext = lastDot !== -1 ? fileName.substring(lastDot).toLowerCase() : '';

  if (!ALLOWED_AUDIO_EXTENSIONS.includes(ext)) {
    return {
      isValid: false,
      error: `Unsupported audio format "${ext}". Allowed formats are: ${ALLOWED_AUDIO_EXTENSIONS.join(', ')}`,
    };
  }

  if (mimeType && !ALLOWED_MIME_TYPES.includes(mimeType) && !mimeType.startsWith('audio/') && !mimeType.startsWith('video/')) {
    return {
      isValid: false,
      error: `Unsupported MIME type "${mimeType}". Please upload a valid audio or video file.`,
    };
  }

  return { isValid: true };
}

/**
 * Fallback chunker kept for backward compatibility.
 * Replaced by processAudioWithFfmpeg in serverAudio.ts for Whisper pipeline.
 */
export function chunkAudioBuffer(buffer: Buffer, maxChunkSizeBytes = 20 * 1024 * 1024): Buffer[] {
  if (buffer.length <= maxChunkSizeBytes) {
    return [buffer];
  }

  const chunks: Buffer[] = [];
  let offset = 0;

  while (offset < buffer.length) {
    const chunkSize = Math.min(maxChunkSizeBytes, buffer.length - offset);
    chunks.push(buffer.subarray(offset, offset + chunkSize));
    offset += chunkSize;
  }

  return chunks;
}
