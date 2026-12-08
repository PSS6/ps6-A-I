import { blobToDataUrl, type VideoScene } from './storage';

const POLL_INTERVAL_MS = 2400;
const MAX_FRAME_POLL_MS = 120_000;

export function imageSizeForVideoRatio(ratio: string): string {
  if (ratio === '9:16') return '1024x1792';
  if (ratio === '1:1') return '1024x1024';
  return '1792x1024';
}

export function canvasDimensionsForRatio(ratio: string): { width: number; height: number } {
  if (ratio === '9:16') return { width: 720, height: 1280 };
  if (ratio === '1:1') return { width: 960, height: 960 };
  return { width: 1280, height: 720 };
}

function extractImageUrl(payload: Record<string, unknown>): string | null {
  const data = payload.data;
  if (Array.isArray(data) && data.length > 0 && data[0] && typeof data[0] === 'object') {
    const first = data[0] as Record<string, unknown>;
    if (typeof first.url === 'string' && /^https?:\/\//i.test(first.url)) return first.url;
    if (typeof first.b64_json === 'string' && first.b64_json.trim()) {
      const mime = typeof first.mime_type === 'string' ? first.mime_type : 'image/png';
      return `data:${mime};base64,${first.b64_json.trim()}`;
    }
  }
  if (typeof payload.url === 'string' && /^https?:\/\//i.test(payload.url)) return payload.url;
  if (typeof payload.image_url === 'string' && /^https?:\/\//i.test(payload.image_url)) {
    return payload.image_url;
  }
  if (Array.isArray(payload.output) && typeof payload.output[0] === 'string') {
    if (/^https?:\/\//i.test(payload.output[0])) return payload.output[0];
  }
  return null;
}

function extractJobId(payload: Record<string, unknown>): string | null {
  for (const c of [payload.id, payload.job_id, payload.task_id, payload.generation_id]) {
    if (typeof c === 'string' && c.trim()) return c.trim();
  }
  if (payload.data && !Array.isArray(payload.data) && typeof payload.data === 'object') {
    const nested = (payload.data as Record<string, unknown>).id;
    if (typeof nested === 'string' && nested.trim()) return nested.trim();
  }
  return null;
}

function extractStatus(payload: Record<string, unknown>): string {
  const raw = payload.status ?? payload.state ?? '';
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function extractError(payload: Record<string, unknown>, fallback: string): string {
  if (payload.error && typeof payload.error === 'object') {
    const m = (payload.error as Record<string, unknown>).message;
    if (typeof m === 'string' && m.trim()) return m.trim();
  }
  if (typeof payload.error === 'string' && payload.error.trim()) return payload.error.trim();
  if (typeof payload.message === 'string' && payload.message.trim()) return payload.message.trim();
  return fallback;
}

function sleepAbortable(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const id = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(id);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function resolveToCorsSafeDataUrl(url: string, signal: AbortSignal): Promise<string> {
  if (url.startsWith('data:image/')) return url;
  const resp = await fetch('/api/images/fetch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
    signal,
  });
  const ct = (resp.headers.get('content-type') || '').toLowerCase();
  if (!resp.ok || ct.includes('application/json')) {
    const err = (await resp.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(err.error?.message || `Failed to load frame image (HTTP ${resp.status}).`);
  }
  const blob = await resp.blob();
  return blobToDataUrl(blob);
}

/**
 * Generates a single real AI image frame using XKiro Image API + async polling,
 * returning a CORS-safe data URL suitable for both <img> playback and <canvas> WebM export.
 */
export async function generateSceneImageFrame(opts: {
  prompt: string;
  model: string;
  ratio: string;
  apiKey: string;
  signal: AbortSignal;
  onStatus?: (status: string) => void;
}): Promise<string> {
  const { prompt, model, ratio, apiKey, signal, onStatus } = opts;
  const size = imageSizeForVideoRatio(ratio);

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) headers['X-Provider-Api-Key'] = apiKey;

  onStatus?.('Submitting frame job…');
  const createRes = await fetch('/api/images/generations', {
    method: 'POST',
    headers,
    body: JSON.stringify({ model, prompt, size, aspect_ratio: ratio }),
    signal,
  });

  const createData = (await createRes.json().catch(() => ({}))) as Record<string, unknown>;
  if (!createRes.ok || createData.ok === false || createData.error) {
    throw new Error(extractError(createData, `Frame request failed (HTTP ${createRes.status}).`));
  }

  const immediateUrl = extractImageUrl(createData);
  if (immediateUrl) {
    onStatus?.('Downloading frame…');
    return resolveToCorsSafeDataUrl(immediateUrl, signal);
  }

  const jobId = extractJobId(createData);
  if (!jobId) {
    throw new Error('Image API did not return a frame URL or job ID.');
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt < MAX_FRAME_POLL_MS) {
    await sleepAbortable(POLL_INTERVAL_MS, signal);

    const pollHeaders: Record<string, string> = {};
    if (apiKey) pollHeaders['X-Provider-Api-Key'] = apiKey;

    const pollRes = await fetch(`/api/images/generations/${encodeURIComponent(jobId)}`, {
      method: 'GET',
      headers: pollHeaders,
      signal,
    });
    const pollData = (await pollRes.json().catch(() => ({}))) as Record<string, unknown>;
    const effectiveStatus =
      typeof pollData.upstreamStatus === 'number' ? pollData.upstreamStatus : pollRes.status;

    if (!pollRes.ok || pollData.ok === false || pollData.error) {
      if ([400, 401, 402, 403, 404].includes(effectiveStatus)) {
        throw new Error(extractError(pollData, `Frame failed (HTTP ${effectiveStatus}).`));
      }
      continue;
    }

    const url = extractImageUrl(pollData);
    if (url) {
      onStatus?.('Downloading frame…');
      return resolveToCorsSafeDataUrl(url, signal);
    }

    const status = extractStatus(pollData);
    if (['blocked', 'moderated', 'rejected', 'safety_blocked', 'content_policy_violation'].includes(status)) {
      throw new Error(extractError(pollData, 'Frame prompt was blocked by safety filter.'));
    }
    if (['failed', 'error', 'cancelled', 'canceled', 'expired'].includes(status)) {
      throw new Error(extractError(pollData, `Frame generation ${status}.`));
    }
    onStatus?.(
      status === 'running' || status === 'processing' || status === 'in_progress'
        ? 'Rendering frame pixels…'
        : 'Queued on XKiro worker…'
    );
  }

  throw new Error('Frame generation timed out.');
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode generated frame image.'));
    img.src = src;
  });
}

function drawCoverWithKenBurns(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cw: number,
  ch: number,
  t: number,
  sceneIdx: number,
  alpha: number
) {
  ctx.save();
  ctx.globalAlpha = alpha;

  const imgRatio = img.width / img.height;
  const canvasRatio = cw / ch;
  let baseW = cw;
  let baseH = ch;
  if (imgRatio > canvasRatio) {
    baseH = ch;
    baseW = ch * imgRatio;
  } else {
    baseW = cw;
    baseH = cw / imgRatio;
  }

  // Smooth alternating Ken Burns pan & zoom presets
  const ease = t * t * (3 - 2 * t);
  const mode = sceneIdx % 4;
  let scale = 1.04 + ease * 0.1;
  let offsetX = 0;
  let offsetY = 0;

  if (mode === 0) {
    scale = 1.02 + ease * 0.12;
    offsetX = (0.5 - ease) * cw * 0.04;
  } else if (mode === 1) {
    scale = 1.14 - ease * 0.11;
    offsetX = (ease - 0.5) * cw * 0.04;
  } else if (mode === 2) {
    scale = 1.05 + ease * 0.1;
    offsetY = (0.5 - ease) * ch * 0.035;
  } else {
    scale = 1.12 - ease * 0.08;
    offsetY = (ease - 0.5) * ch * 0.035;
  }

  const drawW = baseW * scale;
  const drawH = baseH * scale;
  const x = (cw - drawW) / 2 + offsetX;
  const y = (ch - drawH) / 2 + offsetY;

  ctx.drawImage(img, x, y, drawW, drawH);
  ctx.restore();
}

function drawCaptionOverlay(
  ctx: CanvasRenderingContext2D,
  text: string,
  cw: number,
  ch: number,
  alpha: number
) {
  if (!text.trim()) return;
  ctx.save();
  ctx.globalAlpha = alpha;

  // Soft bottom cinema vignette for readability
  const grad = ctx.createLinearGradient(0, ch * 0.72, 0, ch);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(4,7,16,0.78)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, ch * 0.72, cw, ch * 0.28);

  const fontSize = Math.round(Math.max(20, Math.min(34, cw * 0.025)));
  ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';

  const maxWidth = cw * 0.84;
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  const visibleLines = lines.slice(0, 3);
  const lineHeight = fontSize * 1.32;
  const startY = ch - Math.round(ch * 0.055) - (visibleLines.length - 1) * lineHeight;

  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#ffffff';
  visibleLines.forEach((l, i) => {
    ctx.fillText(l, cw / 2, startY + i * lineHeight);
  });

  ctx.restore();
}

/**
 * Renders generated AI image frames into a real downloadable .webm video using
 * HTML5 Canvas + MediaRecorder with smooth Ken Burns camera motion & crossfades.
 */
export async function exportFramesToWebm(opts: {
  scenes: VideoScene[];
  ratio: string;
  includeCaptions: boolean;
  onProgress?: (pct: number) => void;
}): Promise<Blob> {
  const readyScenes = opts.scenes.filter((s) => Boolean(s.imageDataUrl));
  if (readyScenes.length === 0) {
    throw new Error('Generate at least one visual frame before exporting video.');
  }
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Your browser does not support video recording (MediaRecorder).');
  }

  const { width, height } = canvasDimensionsForRatio(opts.ratio);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize video canvas.');

  const loadedImages = await Promise.all(
    readyScenes.map((s) => loadHtmlImage(s.imageDataUrl as string))
  );

  const mimeCandidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

  const fps = 30;
  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 4_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType }));
    };
    recorder.onerror = () => {
      reject(new Error('Video recording failed.'));
    };
  });

  const crossfadeSec = 0.65;
  const durations = readyScenes.map((s) => Math.max(2.5, Math.min(8, s.durationSec || 4)));
  const starts: number[] = [];
  let cursor = 0;
  for (let i = 0; i < durations.length; i++) {
    starts.push(cursor);
    cursor += durations[i] - (i < durations.length - 1 ? crossfadeSec : 0);
  }
  const totalSec = Math.max(2.5, cursor);

  recorder.start(200);
  const startWall = performance.now();

  await new Promise<void>((resolve) => {
    const drawTick = () => {
      const elapsedSec = (performance.now() - startWall) / 1000;
      const clampedSec = Math.min(elapsedSec, totalSec);

      ctx.fillStyle = '#060812';
      ctx.fillRect(0, 0, width, height);

      for (let i = 0; i < readyScenes.length; i++) {
        const sStart = starts[i];
        const sDur = durations[i];
        const sEnd = sStart + sDur;
        if (clampedSec < sStart || clampedSec > sEnd) continue;

        const localT = (clampedSec - sStart) / sDur;
        let alpha = 1;
        if (i > 0 && clampedSec - sStart < crossfadeSec) {
          alpha = (clampedSec - sStart) / crossfadeSec;
        }
        drawCoverWithKenBurns(ctx, loadedImages[i], width, height, localT, i, alpha);

        if (opts.includeCaptions && readyScenes[i].voiceover) {
          drawCaptionOverlay(ctx, readyScenes[i].voiceover, width, height, alpha);
        }
      }

      opts.onProgress?.(Math.min(99, Math.round((clampedSec / totalSec) * 100)));

      if (elapsedSec >= totalSec) {
        resolve();
        return;
      }
      window.setTimeout(drawTick, Math.round(1000 / fps));
    };

    drawTick();
  });

  recorder.stop();
  stream.getTracks().forEach((t) => t.stop());
  opts.onProgress?.(100);
  return donePromise;
}
