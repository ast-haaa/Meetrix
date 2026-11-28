import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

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

export interface AudioChunk {
  buffer: Buffer;
  index: number;
  startTimeOffset: number; // in seconds
  duration: number;        // in seconds
  sizeBytes: number;
  fileName: string;
}

export interface ProcessedAudioResult {
  chunks: AudioChunk[];
  fullAudioBuffer: Buffer;
  mimeType: string;
  totalDurationSeconds: number;
  cleanup: () => Promise<void>;
}

export function validateAudioUpload(file: { name?: string; type?: string; size: number }): AudioValidationResult {
  if (file.size === 0) return { isValid: false, error: 'The recording is empty.' };
  if (file.size > 500 * 1024 * 1024) return { isValid: false, error: 'The recording exceeds the 500 MB limit.' };
  return validateAudioFormat(file.name || 'recording.wav', file.type);
}

/**
 * Validates audio file extension and MIME type.
 */
export function validateAudioFormat(fileName: string, mimeType?: string): AudioValidationResult {
  const ext = fileName.substring(fileName.lastIndexOf('.')).toLowerCase();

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
 * Robust cross-platform binary finder for ffmpeg and ffprobe.
 * Supports Windows, Linux, macOS, WinGet paths, and explicit environment overrides.
 */
export function findBinary(name: 'ffmpeg' | 'ffprobe'): string {
  const envVar = process.env[name.toUpperCase() + '_PATH'];
  if (envVar && fs.existsSync(envVar)) return envVar;

  try {
    const probeCmd = process.platform === 'win32' ? `where.exe ${name}` : `which ${name}`;
    const out = execFileSync(process.platform === 'win32' ? 'where.exe' : 'which', [name], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim().split(/\r?\n/)[0];
    if (out && fs.existsSync(out)) return out;
  } catch {
    // Continue to fallback search
  }

  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || '', 'AppData', 'Local');
    const wingetDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
    if (fs.existsSync(wingetDir)) {
      const walk = (dir: string, depth = 0): string | null => {
        if (depth > 5) return null;
        try {
          for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isFile() && entry.name.toLowerCase() === `${name}.exe`.toLowerCase()) return full;
            if (entry.isDirectory()) {
              const found = walk(full, depth + 1);
              if (found) return found;
            }
          }
        } catch {
          // ignore inaccessible directories
        }
        return null;
      };
      const found = walk(wingetDir);
      if (found) return found;
    }

    const standardWinPaths = [
      `C:\\Program Files\\ffmpeg\\bin\\${name}.exe`,
      `C:\\ffmpeg\\bin\\${name}.exe`,
      `C:\\ProgramData\\chocolatey\\bin\\${name}.exe`,
    ];
    for (const p of standardWinPaths) {
      if (fs.existsSync(p)) return p;
    }
  } else {
    const standardUnixPaths = [
      `/usr/bin/${name}`,
      `/usr/local/bin/${name}`,
      `/opt/homebrew/bin/${name}`,
    ];
    for (const p of standardUnixPaths) {
      if (fs.existsSync(p)) return p;
    }
  }

  return name;
}

/**
 * Validates an audio file chunk using FFprobe and FFmpeg null-sink decoding.
 */
export function validateChunkWithFfmpeg(filePath: string): { valid: boolean; duration: number } {
  const ffprobe = findBinary('ffprobe');
  const ffmpeg = findBinary('ffmpeg');

  let duration = 0;
  try {
    const probeOut = execFileSync(ffprobe, [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      filePath,
    ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

    duration = parseFloat(probeOut);
    if (isNaN(duration) || duration <= 0) {
      throw new Error(`Invalid duration reported by ffprobe: ${probeOut}`);
    }
  } catch (err: any) {
    throw new Error(`FFprobe audio validation failed for ${path.basename(filePath)}: ${err.message}`);
  }

  try {
    execFileSync(ffmpeg, [
      '-v', 'error',
      '-i', filePath,
      '-f', 'null',
      '-',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err: any) {
    throw new Error(`FFmpeg decoding validation failed for ${path.basename(filePath)}: ${err.message}`);
  }

  return { valid: true, duration };
}

const MAX_SAFE_CHUNK_BYTES = 24 * 1024 * 1024; // 24 MB safe Whisper limit (OpenAI limit is 25 MB)

/**
 * Converts uploaded video or audio into compressed mono MP3 (16 kHz, 64 kbps).
 * If the resulting audio exceeds 24 MB, performs duration-aware segmentation so every chunk
 * is independently decodable and below 24 MB with valid MP3 headers.
 */
export async function processAudioWithFfmpeg(
  inputBuffer: Buffer,
  fileName: string,
  options: { maxChunkSizeBytes?: number } = {},
): Promise<ProcessedAudioResult> {
  const maxChunkBytes = options.maxChunkSizeBytes || MAX_SAFE_CHUNK_BYTES;
  const ffmpeg = findBinary('ffmpeg');

  const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'meetrix-audio-'));
  const ext = path.extname(fileName) || '.bin';
  const inputPath = path.join(tempDir, `input_${Date.now()}${ext}`);
  const convertedPath = path.join(tempDir, 'converted.mp3');

  const cleanup = async () => {
    try {
      await fs.promises.rm(tempDir, { recursive: true, force: true });
    } catch (err) {
      console.warn('[Audio Chunker] Failed to clean up temp dir:', tempDir, err);
    }
  };

  try {
    await fs.promises.writeFile(inputPath, inputBuffer);

    console.log(`[Audio Chunker] Converting ${fileName} (${(inputBuffer.length / (1024 * 1024)).toFixed(2)} MB) to mono MP3 at 16 kHz, 64 kbps...`);

    // Convert to 16 kHz mono 64 kbps MP3, stripping video if present
    execFileSync(ffmpeg, [
      '-y',
      '-i', inputPath,
      '-vn',
      '-acodec', 'libmp3lame',
      '-ac', '1',
      '-ar', '16000',
      '-b:a', '64k',
      convertedPath,
    ], { stdio: ['ignore', 'pipe', 'pipe'] });

    const convertedStats = await fs.promises.stat(convertedPath);
    console.log(`[Audio Chunker] Converted audio size: ${(convertedStats.size / (1024 * 1024)).toFixed(2)} MB`);

    // Validate converted MP3
    const { duration: totalDurationSeconds } = validateChunkWithFfmpeg(convertedPath);
    const fullAudioBuffer = await fs.promises.readFile(convertedPath);

    const chunks: AudioChunk[] = [];

    if (convertedStats.size <= maxChunkBytes) {
      // Audio fits in a single chunk below 24 MB
      console.log(`[Audio Chunker] Audio is under 24 MB threshold. Processing as single independent chunk.`);
      chunks.push({
        buffer: fullAudioBuffer,
        index: 0,
        startTimeOffset: 0,
        duration: totalDurationSeconds,
        sizeBytes: fullAudioBuffer.length,
        fileName: 'chunk_000.mp3',
      });
    } else {
      // Audio exceeds chunk size threshold: calculate duration-aware segment length
      // At 64 kbps mono MP3, bit rate is 8,000 bytes/sec. We use an 80% safety margin.
      const bytesPerSec = 8000;
      const targetChunkBytes = Math.floor(maxChunkBytes * 0.8);
      const segmentDurationSeconds = Math.max(30, Math.floor(targetChunkBytes / bytesPerSec));

      console.log(`[Audio Chunker] Converted audio (${(convertedStats.size / (1024 * 1024)).toFixed(2)} MB) exceeds threshold. Segmenting into ${segmentDurationSeconds}s duration-aware MP3 chunks...`);

      const segmentPattern = path.join(tempDir, 'chunk_%03d.mp3');
      execFileSync(ffmpeg, [
        '-y',
        '-i', convertedPath,
        '-f', 'segment',
        '-segment_time', String(segmentDurationSeconds),
        '-c', 'copy',
        segmentPattern,
      ], { stdio: ['ignore', 'pipe', 'pipe'] });

      const files = (await fs.promises.readdir(tempDir))
        .filter((f) => f.startsWith('chunk_') && f.endsWith('.mp3'))
        .sort();

      let currentOffset = 0;
      for (let i = 0; i < files.length; i++) {
        const chunkFileName = files[i];
        const chunkPath = path.join(tempDir, chunkFileName);
        const { duration: chunkDuration } = validateChunkWithFfmpeg(chunkPath);
        const chunkStat = await fs.promises.stat(chunkPath);

        if (chunkStat.size > maxChunkBytes) {
          throw new Error(`Segmented chunk ${chunkFileName} (${(chunkStat.size / (1024 * 1024)).toFixed(2)} MB) exceeds 24 MB limit.`);
        }

        const chunkBuf = await fs.promises.readFile(chunkPath);
        chunks.push({
          buffer: chunkBuf,
          index: i,
          startTimeOffset: currentOffset,
          duration: chunkDuration,
          sizeBytes: chunkStat.size,
          fileName: chunkFileName,
        });

        console.log(`[Audio Chunker] Chunk ${i + 1}/${files.length} (${chunkFileName}): offset=${currentOffset.toFixed(2)}s, duration=${chunkDuration.toFixed(2)}s, size=${(chunkStat.size / 1024).toFixed(1)} KB - VALID`);
        currentOffset += chunkDuration;
      }
    }

    return {
      chunks,
      fullAudioBuffer,
      mimeType: 'audio/mp3',
      totalDurationSeconds,
      cleanup,
    };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

/**
 * Checks if an error is a permanent, non-retryable client error (e.g. HTTP 400 decoding failure).
 */
export function isPermanentError(err: any): boolean {
  if (!err) return false;
  const msg = typeof err === 'string' ? err : err.message || '';
  if (
    /HTTP 400/i.test(msg) ||
    /could not be decoded/i.test(msg) ||
    /format is not supported/i.test(msg) ||
    /invalid_request_error/i.test(msg) ||
    /unsupported audio format/i.test(msg)
  ) {
    return true;
  }
  if (err.status === 400 || err.statusCode === 400) {
    return true;
  }
  return false;
}

/**
 * Retries an async function with exponential backoff for resilience against rate limits or temporary API outages.
 * Does NOT retry permanent HTTP 400 decoding errors.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 3,
  initialDelayMs = 1000
): Promise<T> {
  let attempt = 0;
  let delay = initialDelayMs;

  while (true) {
    try {
      attempt++;
      return await fn();
    } catch (err: any) {
      if (isPermanentError(err)) {
        console.error(`[API Retry] Permanent error encountered (HTTP 400 / decoding error), aborting retry: ${err.message}`);
        throw err;
      }

      if (attempt > maxRetries) {
        console.error(`[API Retry] Failed after ${maxRetries} attempts:`, err.message);
        throw err;
      }

      console.warn(`[API Retry] Attempt ${attempt} failed: ${err.message}. Retrying in ${delay}ms...`);
      await new Promise((res) => setTimeout(res, delay));
      delay *= 2; // Exponential backoff multiplier
    }
  }
}

/**
 * Fallback chunker kept for backward compatibility.
 * Replaced by processAudioWithFfmpeg for Whisper pipeline.
 */
export function chunkAudioBuffer(buffer: Buffer, maxChunkSizeBytes = 20 * 1024 * 1024): Buffer[] {
  if (buffer.length <= maxChunkSizeBytes) {
    return [buffer];
  }

  console.log(`[Audio Chunker] Raw chunking ${buffer.length} bytes into ${maxChunkSizeBytes} byte segments (fallback)...`);
  const chunks: Buffer[] = [];
  let offset = 0;

  while (offset < buffer.length) {
    const chunkSize = Math.min(maxChunkSizeBytes, buffer.length - offset);
    chunks.push(buffer.subarray(offset, offset + chunkSize));
    offset += chunkSize;
  }

  return chunks;
}
