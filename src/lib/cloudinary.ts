export const CLOUDINARY_CLOUD_NAME = 'itmlbrih';
export const CLOUDINARY_UPLOAD_PRESET = 'socialx_video_preset';
export const CLOUDINARY_VIDEO_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/video/upload`;
export const CLOUDINARY_IMAGE_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;

export interface CloudinaryUploadResult {
  secure_url: string;
  public_id: string;
  resource_type: 'video' | 'image';
  format?: string;
  duration?: number;
  bytes?: number;
  width?: number;
  height?: number;
}

const CLOUDINARY_RES_HOST = 'res.cloudinary.com';
const CHUNK_FALLBACK_THRESHOLD_BYTES = 12 * 1024 * 1024; // 12 MB fallback only when direct upload hits network error
const CHUNK_FALLBACK_SIZE_BYTES = 6 * 1024 * 1024; // 6 MB resilient chunks for mobile 4G recovery

/**
 * Checks that a URL is a well-formed HTTPS URL suitable for video playback and Firebase persistence.
 */
export function isValidHttpsVideoUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname) && parsed.pathname.length > 1;
  } catch {
    return false;
  }
}

/**
 * Verifies that a URL is a valid Cloudinary HTTPS video delivery URL.
 */
export function isValidCloudinaryVideoUrl(url: string): boolean {
  if (!isValidHttpsVideoUrl(url)) return false;
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.hostname.toLowerCase().endsWith(CLOUDINARY_RES_HOST) &&
      parsed.pathname.includes('/video/upload/')
    );
  } catch {
    return false;
  }
}

function isCanceledError(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return err.name === 'AbortError' || msg.includes('canceled') || msg.includes('cancelled') || msg.includes('aborted');
}

function isRetryableNetworkError(err: unknown, status?: number): boolean {
  if (typeof status === 'number') {
    return status === 408 || status === 423 || status === 429 || status >= 500;
  }
  if (!(err instanceof Error)) return true;
  const msg = err.message.toLowerCase();
  if (msg.includes('canceled') || msg.includes('cancelled')) return false;
  if (
    msg.includes('upload preset') ||
    msg.includes('preset not found') ||
    msg.includes('invalid api') ||
    msg.includes('unauthorized') ||
    msg.includes('file size too large') ||
    msg.includes('empty') ||
    msg.includes('unsupported')
  ) {
    return false;
  }
  return (
    msg.includes('network') ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('failed to fetch') ||
    msg.includes('load failed') ||
    msg.includes('connection') ||
    msg.includes('unreadable response') ||
    msg.includes('http 5') ||
    msg.includes('http 429') ||
    msg.includes('http 423') ||
    msg.includes('http 408')
  );
}

/**
 * Pauses gracefully when the browser reports offline state (common during VoLTE 4G handoffs).
 */
async function waitForOnline(signal?: AbortSignal, timeoutMs = 15000): Promise<void> {
  if (signal?.aborted) {
    throw new Error('Upload canceled.');
  }
  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    return;
  }
  if (typeof window === 'undefined') return;

  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', handleOnline);
      signal?.removeEventListener('abort', handleAbort);
    };
    const handleOnline = () => {
      cleanup();
      resolve();
    };
    const handleAbort = () => {
      cleanup();
      reject(new Error('Upload canceled.'));
    };
    const timer = window.setTimeout(() => {
      cleanup();
      resolve();
    }, timeoutMs);
    window.addEventListener('online', handleOnline, { once: true });
    signal?.addEventListener('abort', handleAbort, { once: true });
  });
}

function probeVideoElementLoadable(url: string, timeoutMs = 7000, signal?: AbortSignal): Promise<boolean> {
  if (typeof document === 'undefined' || !isValidHttpsVideoUrl(url)) {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(false);
      return;
    }
    const video = document.createElement('video');
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      video.onloadedmetadata = null;
      video.oncanplay = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
      resolve(ok);
    };
    const onAbort = () => finish(false);
    const timer = window.setTimeout(() => finish(false), timeoutMs);
    signal?.addEventListener('abort', onAbort, { once: true });
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.onloadedmetadata = () => finish(true);
    video.oncanplay = () => finish(true);
    video.onerror = () => finish(false);
    video.src = url;
  });
}

/**
 * Verifies a Cloudinary/HTTPS video URL responds and has finished processing before splitting or publishing.
 */
export async function verifyVideoUrlReachable(
  url: string,
  options?: {
    signal?: AbortSignal;
    retries?: number;
    onStatus?: (msg: string) => void;
  }
): Promise<boolean> {
  const trimmed = (url || '').trim();
  if (!isValidHttpsVideoUrl(trimmed)) return false;

  const maxRetries = options?.retries ?? 3;
  const delays = [1200, 2500, 4000];

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    if (options?.signal?.aborted) {
      throw new Error('Upload canceled.');
    }
    if (attempt > 0) {
      options?.onStatus?.(`Waiting for video processing... (${attempt}/${maxRetries})`);
      await waitForOnline(options?.signal, 10000);
      await sleepMs(delays[Math.min(attempt - 1, delays.length - 1)], options?.signal);
    }

    const reqController = new AbortController();
    const onOuterAbort = () => reqController.abort();
    options?.signal?.addEventListener('abort', onOuterAbort, { once: true });
    const reqTimer = window.setTimeout(() => reqController.abort(), 7000);

    try {
      let res = await fetch(trimmed, {
        method: 'HEAD',
        cache: 'no-store',
        signal: reqController.signal,
      });

      if (res.status === 405 || res.status === 403 || res.status === 400) {
        res = await fetch(trimmed, {
          method: 'GET',
          headers: { Range: 'bytes=0-1' },
          cache: 'no-store',
          signal: reqController.signal,
        });
      }

      if (res.status === 200 || res.status === 206 || res.status === 304) {
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (contentType && (contentType.includes('text/html') || contentType.includes('application/json'))) {
          continue;
        }
        return true;
      }

      // Non-retryable permanent errors (e.g., 401/410)
      if (res.status === 401 || res.status === 410) {
        return false;
      }
      // 423 (processing), 404 (CDN propagation), 429, 5xx -> retry loop
    } catch (err) {
      if (options?.signal?.aborted) {
        throw new Error('Upload canceled.');
      }
      // If fetch fails due to CORS/proxy, fall back to a real <video> metadata probe
      const loadable = await probeVideoElementLoadable(trimmed, 7000, options?.signal);
      if (loadable) return true;
      if (attempt === maxRetries && err) {
        return false;
      }
    } finally {
      window.clearTimeout(reqTimer);
      options?.signal?.removeEventListener('abort', onOuterAbort);
    }
  }

  // Final safety check via video element metadata before declaring unreachable
  return probeVideoElementLoadable(trimmed, 7000, options?.signal);
}

interface CloudinaryApiResponse {
  secure_url?: unknown;
  public_id?: unknown;
  resource_type?: unknown;
  format?: unknown;
  duration?: unknown;
  bytes?: unknown;
  width?: unknown;
  height?: unknown;
  error?: { message?: string };
}

function uploadToCloudinaryEndpoint(
  endpoint: string,
  expectedType: 'video' | 'image',
  file: File,
  onProgress?: (percent: number) => void,
  options?: { signal?: AbortSignal }
): Promise<CloudinaryUploadResult> {
  if (!file || file.size <= 0) {
    return Promise.reject(
      new Error('Selected file appears to be empty. Please choose another file.')
    );
  }
  if (options?.signal?.aborted) {
    return Promise.reject(new Error('Upload canceled.'));
  }

  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint, true);
    xhr.timeout = expectedType === 'video' ? 15 * 60 * 1000 : 2 * 60 * 1000;

    const cleanupAbort = () => {
      if (options?.signal) {
        options.signal.removeEventListener('abort', handleAbort);
      }
    };

    const handleAbort = () => {
      xhr.abort();
    };

    if (options?.signal) {
      options.signal.addEventListener('abort', handleAbort, { once: true });
    }

    xhr.upload.onprogress = (event) => {
      if (onProgress && event.lengthComputable && event.total > 0) {
        const pct = Math.min(99, Math.max(0, Math.round((event.loaded / event.total) * 100)));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      cleanupAbort();
      let data: CloudinaryApiResponse = {};
      try {
        data = JSON.parse(xhr.responseText || '{}') as CloudinaryApiResponse;
      } catch {
        reject(
          new Error(
            `Cloudinary returned an unreadable response (HTTP ${xhr.status}). Please try again.`
          )
        );
        return;
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        const detail =
          data.error && typeof data.error.message === 'string' && data.error.message.trim()
            ? data.error.message.trim()
            : `HTTP ${xhr.status}`;
        reject(new Error(`Cloudinary upload failed: ${detail}`));
        return;
      }

      const secureUrl = typeof data.secure_url === 'string' ? data.secure_url.trim() : '';
      const publicId = typeof data.public_id === 'string' ? data.public_id.trim() : '';

      if (!secureUrl.startsWith('https://') || !publicId) {
        reject(
          new Error(
            'Cloudinary upload response was missing secure_url or public_id. Please try again.'
          )
        );
        return;
      }

      onProgress?.(100);
      resolve({
        secure_url: secureUrl,
        public_id: publicId,
        resource_type: data.resource_type === 'image' ? 'image' : expectedType,
        format: typeof data.format === 'string' ? data.format : undefined,
        duration: typeof data.duration === 'number' ? data.duration : undefined,
        bytes: typeof data.bytes === 'number' ? data.bytes : undefined,
        width: typeof data.width === 'number' ? data.width : undefined,
        height: typeof data.height === 'number' ? data.height : undefined,
      });
    };

    xhr.onerror = () => {
      cleanupAbort();
      reject(
        new Error(
          'Network error while uploading to Cloudinary. Check your internet connection and try again.'
        )
      );
    };

    xhr.ontimeout = () => {
      cleanupAbort();
      reject(
        new Error(
          'Cloudinary upload timed out. Try a smaller video or paste an external Media URL.'
        )
      );
    };

    xhr.onabort = () => {
      cleanupAbort();
      reject(new Error('Upload canceled.'));
    };

    try {
      xhr.send(formData);
    } catch (err) {
      cleanupAbort();
      reject(
        new Error(
          err instanceof Error
            ? `Could not start Cloudinary upload: ${err.message}`
            : 'Could not start Cloudinary upload.'
        )
      );
    }
  });
}

export const CLOUDINARY_CHUNK_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB per chunk
export const CLOUDINARY_FREE_MAX_BYTES = 100 * 1024 * 1024; // 100 MB standard single-file limit
export const CLOUDINARY_CHUNK_THRESHOLD_BYTES = 20 * 1024 * 1024; // auto-chunk videos > 20 MB

type SocialxChunkedUploader = (
  file: File,
  chunkSize: number,
  onProgress: (percent: number) => void
) => Promise<string | { secure_url?: string; url?: string; public_id?: string }>;

declare global {
  interface Window {
    uploadSocialxChunked?: SocialxChunkedUploader;
  }
}

function parseCloudinaryResponse(
  rawText: string,
  status: number,
  expectedType: 'video' | 'image'
): CloudinaryUploadResult {
  let data: CloudinaryApiResponse = {};
  try {
    data = JSON.parse(rawText || '{}') as CloudinaryApiResponse;
  } catch {
    throw new Error(
      `Cloudinary returned an unreadable response (HTTP ${status}). Please try again.`
    );
  }

  if (status < 200 || status >= 300) {
    const detail =
      data.error && typeof data.error.message === 'string' && data.error.message.trim()
        ? data.error.message.trim()
        : `HTTP ${status}`;
    throw new Error(`Cloudinary upload failed: ${detail}`);
  }

  const secureUrl = typeof data.secure_url === 'string' ? data.secure_url.trim() : '';
  const publicId = typeof data.public_id === 'string' ? data.public_id.trim() : '';

  if (!secureUrl.startsWith('https://') || !publicId) {
    throw new Error(
      'Cloudinary upload response was missing secure_url or public_id. Please try again.'
    );
  }

  return {
    secure_url: secureUrl,
    public_id: publicId,
    resource_type: data.resource_type === 'image' ? 'image' : expectedType,
    format: typeof data.format === 'string' ? data.format : undefined,
    duration: typeof data.duration === 'number' ? data.duration : undefined,
    bytes: typeof data.bytes === 'number' ? data.bytes : undefined,
    width: typeof data.width === 'number' ? data.width : undefined,
    height: typeof data.height === 'number' ? data.height : undefined,
  };
}

function uploadVideoChunk(
  chunk: Blob,
  fileName: string,
  start: number,
  end: number,
  totalSize: number,
  uploadId: string,
  onLoadedBytes?: (loadedInChunk: number) => void,
  signal?: AbortSignal
): Promise<{ status: number; responseText: string }> {
  if (signal?.aborted) {
    return Promise.reject(new Error('Upload canceled.'));
  }

  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('file', chunk, fileName);
    formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', CLOUDINARY_VIDEO_UPLOAD_URL, true);
    xhr.setRequestHeader('X-Unique-Upload-Id', uploadId);
    xhr.setRequestHeader('Content-Range', `bytes ${start}-${end - 1}/${totalSize}`);
    xhr.timeout = 5 * 60 * 1000;

    const handleAbort = () => {
      xhr.abort();
    };
    const cleanupAbort = () => {
      signal?.removeEventListener('abort', handleAbort);
    };
    signal?.addEventListener('abort', handleAbort, { once: true });

    xhr.upload.onprogress = (event) => {
      if (onLoadedBytes && event.lengthComputable) {
        onLoadedBytes(Math.min(chunk.size, event.loaded));
      }
    };

    xhr.onload = () => {
      cleanupAbort();
      resolve({ status: xhr.status, responseText: xhr.responseText || '{}' });
    };

    xhr.onerror = () => {
      cleanupAbort();
      reject(
        new Error(
          'Network error while uploading video chunk. Check your connection and try again.'
        )
      );
    };

    xhr.ontimeout = () => {
      cleanupAbort();
      reject(
        new Error('Video chunk upload timed out. Try a smaller file or paste a Media URL.')
      );
    };

    xhr.onabort = () => {
      cleanupAbort();
      reject(new Error('Upload canceled.'));
    };

    try {
      xhr.send(formData);
    } catch (err) {
      cleanupAbort();
      reject(
        new Error(
          err instanceof Error
            ? `Could not start chunk upload: ${err.message}`
            : 'Could not start chunk upload.'
        )
      );
    }
  });
}

/**
 * Uploads large video files to Cloudinary in chunks using
 * X-Unique-Upload-Id and Content-Range headers with per-chunk retry,
 * offline recovery wait, real-time progress, and cancel support.
 */
export async function uploadLargeVideoChunkedToCloudinary(
  file: File,
  onProgress?: (percent: number) => void,
  options?: { signal?: AbortSignal; chunkSize?: number; onStatus?: (stage: string) => void }
): Promise<CloudinaryUploadResult> {
  if (!file || file.size <= 0) {
    throw new Error('Selected file appears to be empty. Please choose another file.');
  }
  const chunkSize = options?.chunkSize ?? CLOUDINARY_CHUNK_SIZE_BYTES;
  const totalChunks = Math.max(1, Math.ceil(file.size / chunkSize));
  const uploadId = `ux_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const retryDelays = [1500, 3000, 6000];
  let start = 0;
  let chunkIndex = 0;
  let lastStatus = 0;
  let lastResponseText = '{}';

  while (start < file.size) {
    if (options?.signal?.aborted) {
      throw new Error('Upload canceled.');
    }
    const end = Math.min(start + chunkSize, file.size);
    const chunk = file.slice(start, end);
    const chunkStart = start;
    chunkIndex += 1;

    let chunkResult: { status: number; responseText: string } | null = null;
    let lastChunkErr: unknown = null;

    for (let attempt = 0; attempt <= 2; attempt += 1) {
      if (options?.signal?.aborted) {
        throw new Error('Upload canceled.');
      }
      if (attempt > 0) {
        options?.onStatus?.(`Retrying part ${chunkIndex}/${totalChunks} (${attempt + 1}/3)...`);
        await waitForOnline(options?.signal, 15000);
        await sleepMs(retryDelays[Math.min(attempt - 1, retryDelays.length - 1)], options?.signal);
      } else {
        options?.onStatus?.(
          totalChunks > 1
            ? `Uploading part ${chunkIndex}/${totalChunks}...`
            : 'Uploading video...'
        );
      }

      try {
        const res = await uploadVideoChunk(
          chunk,
          file.name,
          chunkStart,
          end,
          file.size,
          uploadId,
          (loadedInChunk) => {
            if (onProgress) {
              const pct = Math.min(
                99,
                Math.max(0, Math.round(((chunkStart + loadedInChunk) / file.size) * 100))
              );
              onProgress(pct);
            }
          },
          options?.signal
        );

        if (res.status < 200 || res.status >= 300) {
          let detail = `HTTP ${res.status}`;
          try {
            const errJson = JSON.parse(res.responseText || '{}') as CloudinaryApiResponse;
            if (errJson.error && typeof errJson.error.message === 'string' && errJson.error.message.trim()) {
              detail = errJson.error.message.trim();
            }
          } catch {
            // keep HTTP status detail
          }
          const chunkErr = new Error(`Chunk upload failed: ${detail}`);
          if (isRetryableNetworkError(chunkErr, res.status) && attempt < 2) {
            lastChunkErr = chunkErr;
            continue;
          }
          throw chunkErr;
        }

        chunkResult = res;
        break;
      } catch (err) {
        if (isCanceledError(err, options?.signal)) {
          throw new Error('Upload canceled.');
        }
        lastChunkErr = err;
        if (!isRetryableNetworkError(err) || attempt >= 2) {
          throw err;
        }
      }
    }

    if (!chunkResult) {
      throw lastChunkErr instanceof Error
        ? lastChunkErr
        : new Error('Network error while uploading video chunk. Please try again.');
    }

    lastStatus = chunkResult.status;
    lastResponseText = chunkResult.responseText;
    start = end;
    onProgress?.(Math.min(99, Math.round((start / file.size) * 100)));
  }

  const finalResult = parseCloudinaryResponse(lastResponseText, lastStatus, 'video');
  onProgress?.(100);
  return finalResult;
}

export async function uploadVideoToCloudinary(
  file: File,
  onProgress?: (percent: number) => void,
  options?: { signal?: AbortSignal; onStatus?: (stage: string) => void }
): Promise<CloudinaryUploadResult> {
  const retryDelays = [1500, 3000, 6000];
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= 2; attempt += 1) {
    if (options?.signal?.aborted) {
      throw new Error('Upload canceled.');
    }
    if (attempt > 0) {
      options?.onStatus?.(`Retrying upload (${attempt + 1}/3)...`);
      await waitForOnline(options?.signal, 15000);
      await sleepMs(retryDelays[Math.min(attempt - 1, retryDelays.length - 1)], options?.signal);
    }

    try {
      const result = await uploadToCloudinaryEndpoint(
        CLOUDINARY_VIDEO_UPLOAD_URL,
        'video',
        file,
        onProgress,
        { signal: options?.signal }
      );
      return result;
    } catch (err) {
      if (isCanceledError(err, options?.signal)) {
        throw new Error('Upload canceled.');
      }
      lastError = err;
      if (!isRetryableNetworkError(err)) {
        throw err;
      }
    }
  }

  // Automatic resilient fallback to 6 MB chunked upload only after direct upload retries fail on large files
  if (file.size >= CHUNK_FALLBACK_THRESHOLD_BYTES && isRetryableNetworkError(lastError)) {
    options?.onStatus?.('Network unstable — switching to resilient upload...');
    await waitForOnline(options?.signal, 15000);
    return uploadLargeVideoChunkedToCloudinary(file, onProgress, {
      signal: options?.signal,
      chunkSize: CHUNK_FALLBACK_SIZE_BYTES,
      onStatus: options?.onStatus,
    });
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Network error while uploading to Cloudinary. Check your internet connection and try again.');
}

/**
 * Generates a compact JPEG data URL thumbnail (max 120px) so an active upload
 * card keeps its preview thumbnail across page reloads in localStorage.
 */
export function captureMediaThumbnailDataUrl(
  file: File,
  kind: 'video' | 'image'
): Promise<string> {
  if (typeof document === 'undefined' || !file) return Promise.resolve('');
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    let settled = false;
    const finish = (dataUrl: string) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(objectUrl);
      resolve(dataUrl);
    };
    const timer = window.setTimeout(() => finish(''), 2500);

    const drawToDataUrl = (source: HTMLVideoElement | HTMLImageElement, w: number, h: number) => {
      window.clearTimeout(timer);
      if (!w || !h) {
        finish('');
        return;
      }
      try {
        const maxSide = 120;
        const scale = Math.min(1, maxSide / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish('');
          return;
        }
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL('image/jpeg', 0.62));
      } catch {
        finish('');
      }
    };

    if (kind === 'image') {
      const img = new Image();
      img.onload = () => drawToDataUrl(img, img.naturalWidth, img.naturalHeight);
      img.onerror = () => {
        window.clearTimeout(timer);
        finish('');
      };
      img.src = objectUrl;
      return;
    }

    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      try {
        const targetTime =
          Number.isFinite(video.duration) && video.duration > 0.2 ? 0.1 : 0;
        video.currentTime = targetTime;
      } catch {
        drawToDataUrl(video, video.videoWidth, video.videoHeight);
      }
    };
    video.onseeked = () => drawToDataUrl(video, video.videoWidth, video.videoHeight);
    video.onerror = () => {
      window.clearTimeout(timer);
      finish('');
    };
    video.src = objectUrl;
  });
}

export function uploadImageToCloudinary(
  file: File,
  onProgress?: (percent: number) => void,
  options?: { signal?: AbortSignal }
): Promise<CloudinaryUploadResult> {
  return uploadToCloudinaryEndpoint(
    CLOUDINARY_IMAGE_UPLOAD_URL,
    'image',
    file,
    onProgress,
    options
  );
}

export function deriveCloudinaryVideoPosterUrl(secureUrl: string): string {
  const trimmed = (secureUrl || '').trim();
  if (!trimmed.includes('res.cloudinary.com') || !trimmed.includes('/video/upload/')) {
    return '';
  }
  const withFrame = trimmed.replace('/video/upload/', '/video/upload/so_0/');
  return withFrame.replace(/\.(mp4|mov|webm|m4v|3gp|mkv|avi|ogv|ogg)(\?.*)?$/i, '.jpg$2');
}

export const MAX_VIDEO_DURATION_SEC = 60;
export const VIDEO_SEGMENT_DURATION_SEC = 60;
export const MAX_AUTO_SEGMENTS = 1;

export interface UploadedVideoSegment {
  id: string; // e.g., seg_001
  videoId: string;
  segmentNumber: number; // 1-based ordered index
  totalSegments: number;
  mediaURL: string;
  cloudinaryPublicId: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  bytes: number | null;
  format: string;
  storedAsAsset: boolean;
}

export interface SegmentedCloudinaryUploadResult {
  original: CloudinaryUploadResult;
  videoId: string;
  durationSec: number | null;
  segmentDurationSec: number;
  segments: UploadedVideoSegment[];
  segmentationStatus: 'complete' | 'single' | 'partial' | 'none';
}

export function formatSegmentDocId(segmentNumber: number): string {
  return `seg_${String(Math.max(1, Math.floor(segmentNumber))).padStart(3, '0')}`;
}

export function buildCloudinarySegmentSourceUrl(
  originalSecureUrl: string,
  startSec: number,
  durationSec: number
): string {
  const trimmed = (originalSecureUrl || '').trim();
  if (!trimmed.includes('res.cloudinary.com') || !trimmed.includes('/video/upload/')) {
    return trimmed;
  }
  const start = Math.max(0, Number(startSec.toFixed(2)));
  const dur = Math.max(0.5, Number(durationSec.toFixed(2)));
  const startToken = Number.isInteger(start) ? String(start) : start.toFixed(2);
  const durToken = Number.isInteger(dur) ? String(dur) : dur.toFixed(2);
  return trimmed.replace('/video/upload/', `/video/upload/so_${startToken},du_${durToken}/`);
}

export function probeVideoDurationSec(file: File): Promise<number | null> {
  if (typeof document === 'undefined' || !file) return Promise.resolve(null);
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    let settled = false;
    const finish = (val: number | null) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(null), 4000);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const d = v.duration;
      finish(Number.isFinite(d) && d > 0 ? d : null);
    };
    v.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };
    v.src = url;
  });
}

function buildSegmentRanges(
  totalDurationSec: number,
  segmentDurationSec = VIDEO_SEGMENT_DURATION_SEC
): Array<{ segmentNumber: number; startSec: number; endSec: number; durationSec: number }> {
  const safeTotal = Math.max(0.5, totalDurationSec);
  const safeStep = VIDEO_SEGMENT_DURATION_SEC === segmentDurationSec
    ? 30
    : Math.max(5, Math.min(300, Math.round(segmentDurationSec)));

  const ranges: Array<{ segmentNumber: number; startSec: number; endSec: number; durationSec: number }> = [];
  let start = 0;
  let index = 1;

  while (start < safeTotal && index <= MAX_AUTO_SEGMENTS) {
    const remaining = safeTotal - start;
    // Every full segment is strictly 30.00 seconds; only the final partial tail is shorter.
    const isFullSegment = remaining >= safeStep;
    const dur = isFullSegment ? safeStep : Number(remaining.toFixed(2));
    if (dur < 0.1 && ranges.length > 0) {
      break;
    }
    const end = isFullSegment ? start + safeStep : Number(safeTotal.toFixed(2));
    ranges.push({
      segmentNumber: index,
      startSec: Number(start.toFixed(2)),
      endSec: end,
      durationSec: isFullSegment ? safeStep : Math.max(0.1, dur),
    });
    start = end;
    index += 1;
  }

  return ranges;
}

function sleepMs(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Upload canceled.'));
      return;
    }
    const id = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(id);
      reject(new Error('Upload canceled.'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function postRemoteSegmentToCloudinary(
  segmentSourceUrl: string,
  meta: {
    videoId: string;
    segmentNumber: number;
    totalSegments: number;
    originalPublicId: string;
    startSec: number;
    endSec: number;
    durationSec: number;
  },
  signal?: AbortSignal,
  includeMetadata = true,
  attempt = 0,
  onStatus?: (msg: string) => void
): Promise<CloudinaryUploadResult> {
  if (signal?.aborted) {
    throw new Error('Upload canceled.');
  }

  const maxAttempts = 3;
  const retryDelays = [1200, 2500, 4500];

  const formData = new FormData();
  formData.append('file', segmentSourceUrl);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

  if (includeMetadata) {
    const padded = String(meta.segmentNumber).padStart(3, '0');
    formData.append(
      'tags',
      `socialx_segment,${meta.videoId},seg_${padded}`
    );
    formData.append(
      'context',
      `video_id=${meta.videoId}|segment_number=${meta.segmentNumber}|total_segments=${meta.totalSegments}|original_public_id=${meta.originalPublicId}|start_sec=${meta.startSec}|end_sec=${meta.endSec}|duration_sec=${meta.durationSec}`
    );
  }

  let res: Response;
  try {
    res = await fetch(CLOUDINARY_VIDEO_UPLOAD_URL, {
      method: 'POST',
      body: formData,
      signal,
    });
  } catch (networkErr) {
    if (signal?.aborted) {
      throw new Error('Upload canceled.');
    }
    if (attempt < maxAttempts - 1) {
      onStatus?.(`Retrying segment ${meta.segmentNumber}/${meta.totalSegments} (${attempt + 2}/${maxAttempts})...`);
      await waitForOnline(signal, 12000);
      await sleepMs(retryDelays[Math.min(attempt, retryDelays.length - 1)], signal);
      return postRemoteSegmentToCloudinary(
        segmentSourceUrl,
        meta,
        signal,
        includeMetadata,
        attempt + 1,
        onStatus
      );
    }
    throw networkErr;
  }

  const rawText = await res.text();
  if (!res.ok && includeMetadata) {
    const lower = rawText.toLowerCase();
    if (
      lower.includes('context') ||
      lower.includes('tags') ||
      lower.includes('not allowed') ||
      lower.includes('unsigned')
    ) {
      return postRemoteSegmentToCloudinary(segmentSourceUrl, meta, signal, false, attempt, onStatus);
    }
  }

  if (!res.ok && isRetryableNetworkError(null, res.status) && attempt < maxAttempts - 1) {
    onStatus?.(`Retrying segment ${meta.segmentNumber}/${meta.totalSegments} (${attempt + 2}/${maxAttempts})...`);
    await waitForOnline(signal, 12000);
    await sleepMs(retryDelays[Math.min(attempt, retryDelays.length - 1)], signal);
    return postRemoteSegmentToCloudinary(
      segmentSourceUrl,
      meta,
      signal,
      includeMetadata,
      attempt + 1,
      onStatus
    );
  }

  return parseCloudinaryResponse(rawText, res.status, 'video');
}

/**
 * Uploads ONE complete original video (up to 60 seconds) directly to Cloudinary.
 * STRICT RULE: Never splits, cuts, divides, trims, or automatically segments videos.
 * Always keeps the video as a single file and returns a single verified Cloudinary URL.
 */
export async function uploadVideoWithSegmentsToCloudinary(
  file: File,
  options: {
    videoId: string;
    segmentDurationSec?: number;
    onProgress?: (percent: number, stage?: string) => void;
    signal?: AbortSignal;
  }
): Promise<SegmentedCloudinaryUploadResult> {
  const safeVideoId = options.videoId.trim().slice(0, 120);
  let lastMappedPct = 0;

  // Validate full video duration BEFORE uploading (max 60 seconds; tiny 0.5s buffer for container rounding)
  options.onProgress?.(0, 'Checking video duration...');
  const probedDuration = await probeVideoDurationSec(file);
  if (probedDuration !== null && probedDuration > MAX_VIDEO_DURATION_SEC + 0.5) {
    throw new Error(
      `Videos must be 60 seconds or shorter (${Math.round(probedDuration)}s selected). One video = one complete video up to 1 minute.`
    );
  }

  options.onProgress?.(2, 'Uploading full video...');
  const original = await uploadVideoToCloudinary(
    file,
    (pct) => {
      lastMappedPct = Math.min(88, Math.round(pct * 0.88));
      options.onProgress?.(lastMappedPct, `Uploading full video... ${pct}%`);
    },
    {
      signal: options.signal,
      onStatus: (stage) => options.onProgress?.(lastMappedPct, stage),
    }
  );

  // Verify the single original Cloudinary video URL is well-formed and reachable
  if (!isValidCloudinaryVideoUrl(original.secure_url)) {
    throw new Error('Cloudinary returned an invalid video URL. Please retry the upload.');
  }

  options.onProgress?.(90, 'Verifying video...');
  const originalReady = await verifyVideoUrlReachable(original.secure_url, {
    signal: options.signal,
    retries: 3,
    onStatus: (msg) => options.onProgress?.(90, msg),
  });

  if (!originalReady) {
    throw new Error(
      'Uploaded video could not be verified on Cloudinary CDN yet. Please wait a moment and retry.'
    );
  }

  const rawDuration =
    typeof original.duration === 'number' && Number.isFinite(original.duration) && original.duration > 0
      ? original.duration
      : probedDuration;

  const totalDurationSec =
    rawDuration && rawDuration > 0 ? Math.round(rawDuration) : null;

  options.onProgress?.(94, 'Full video ready.');
  return {
    original,
    videoId: safeVideoId,
    durationSec: totalDurationSec,
    segmentDurationSec: MAX_VIDEO_DURATION_SEC,
    segments: [],
    segmentationStatus: 'single',
  };
}


