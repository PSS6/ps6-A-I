import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  Download,
  Image as ImageIcon,
  RefreshCw,
  RotateCcw,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  blobToDataUrl,
  deleteImageRecord,
  getImageRecords,
  saveImageRecord,
  type ImageApiSettings,
  type ImageRecord,
} from '../lib/storage';
import {
  ImageGenerationProgress,
  type GenerationPhase,
} from './ImageGenerationProgress';

interface ImageStudioPageProps {
  imageSettings: ImageApiSettings;
  hasServerImageKey: boolean;
  initialPrompt?: string;
  onConsumeInitialPrompt?: () => void;
  onImageModelChange: (model: string) => void;
  onOpenSettings: () => void;
  onNotify: (msg: string) => void;
  onConfirm: (msg: string, action: () => void) => void;
}

interface GeneratedImageState {
  imageUrl: string;
  dataUrl: string | null;
  prompt: string;
  model: string;
  ratio: string;
  size: string;
  jobId?: string;
}

const POLL_INTERVAL_MS = 2500;
const MAX_POLL_DURATION_MS = 180_000;
const MAX_POLL_RETRIES = 3;

const RATIO_OPTIONS: Array<{ value: string; label: string; size: string }> = [
  { value: '1:1', label: 'Square · 1:1', size: '1024x1024' },
  { value: '16:9', label: 'Landscape · 16:9', size: '1792x1024' },
  { value: '9:16', label: 'Portrait · 9:16', size: '1024x1792' },
  { value: '5:4', label: 'Classic · 5:4', size: '1280x1024' },
  { value: '3:2', label: 'Photo · 3:2', size: '1536x1024' },
  { value: '21:9', label: 'Ultrawide · 21:9', size: '1792x1024' },
  { value: '2:3', label: 'Tall · 2:3', size: '1024x1536' },
  { value: '4:5', label: 'Portrait · 4:5', size: '1024x1280' },
  { value: '9:21', label: 'Vertical · 9:21', size: '1024x1792' },
];

const EXAMPLE_PROMPTS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Supercar',
    prompt:
      'Photorealistic futuristic supercar parked on a neon-lit rainy street at night, cinematic reflections, detailed automotive photography',
  },
  {
    label: 'Fantasy world',
    prompt:
      'A fantasy castle on a floating island above clouds at golden sunrise, volumetric lighting, cinematic concept art',
  },
  {
    label: 'Space',
    prompt:
      'A realistic astronaut standing on Mars with Earth glowing in the twilight sky, dramatic 8k cinematic photography',
  },
  {
    label: 'Cyberpunk portrait',
    prompt:
      'Editorial portrait of a cybernetic designer in a sleek Tokyo studio, soft cyan and magenta rim lighting, shallow depth of field',
  },
];

function sizeForRatio(ratio: string): string {
  return RATIO_OPTIONS.find((r) => r.value === ratio)?.size || '1024x1024';
}

function extractImageUrl(payload: Record<string, unknown>): string | null {
  const data = payload.data;
  if (Array.isArray(data) && data.length > 0 && data[0] && typeof data[0] === 'object') {
    const first = data[0] as Record<string, unknown>;
    if (typeof first.url === 'string' && /^https?:\/\//i.test(first.url)) {
      return first.url;
    }
    if (typeof first.b64_json === 'string' && first.b64_json.trim()) {
      const mime = typeof first.mime_type === 'string' ? first.mime_type : 'image/png';
      return `data:${mime};base64,${first.b64_json.trim()}`;
    }
  }
  if (typeof payload.url === 'string' && /^https?:\/\//i.test(payload.url)) {
    return payload.url;
  }
  if (typeof payload.image_url === 'string' && /^https?:\/\//i.test(payload.image_url)) {
    return payload.image_url;
  }
  if (Array.isArray(payload.output) && typeof payload.output[0] === 'string') {
    if (/^https?:\/\//i.test(payload.output[0])) return payload.output[0];
  }
  return null;
}

function extractJobId(payload: Record<string, unknown>): string | null {
  const candidates = [payload.id, payload.job_id, payload.task_id, payload.generation_id];
  for (const c of candidates) {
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

function extractErrorMessage(payload: Record<string, unknown>, fallback: string): string {
  if (payload.error && typeof payload.error === 'object') {
    const m = (payload.error as Record<string, unknown>).message;
    if (typeof m === 'string' && m.trim()) return m.trim();
  }
  if (typeof payload.error === 'string' && payload.error.trim()) return payload.error.trim();
  if (typeof payload.message === 'string' && payload.message.trim()) return payload.message.trim();
  if (typeof payload.reason === 'string' && payload.reason.trim()) return payload.reason.trim();
  return fallback;
}

async function fetchImageBlobSafe(imageUrl: string): Promise<Blob> {
  if (imageUrl.startsWith('data:image/')) {
    const res = await fetch(imageUrl);
    return res.blob();
  }
  try {
    const direct = await fetch(imageUrl, { mode: 'cors', cache: 'no-store' });
    if (direct.ok) {
      const blob = await direct.blob();
      if (blob.type.startsWith('image/')) return blob;
    }
  } catch {
    // Fall through to server-side binary proxy when CDN blocks CORS
  }

  const proxied = await fetch('/api/images/fetch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: imageUrl }),
  });
  const contentType = (proxied.headers.get('content-type') || '').toLowerCase();
  if (!proxied.ok || contentType.includes('application/json')) {
    const err = (await proxied.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(err.error?.message || `Could not download image (HTTP ${proxied.status}).`);
  }
  const blob = await proxied.blob();
  if (!blob.type.startsWith('image/')) {
    throw new Error('Remote response was not a valid image file.');
  }
  return blob;
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

export const ImageStudioPage: React.FC<ImageStudioPageProps> = ({
  imageSettings,
  hasServerImageKey,
  initialPrompt,
  onConsumeInitialPrompt,
  onImageModelChange,
  onOpenSettings,
  onNotify,
  onConfirm,
}) => {
  const [prompt, setPrompt] = useState(initialPrompt || '');
  const [ratio, setRatio] = useState('1:1');
  const [generating, setGenerating] = useState(false);
  const [stageText, setStageText] = useState('');
  const [pollPhase, setPollPhase] = useState<GenerationPhase>('submitting');
  const [pollCount, setPollCount] = useState(0);
  const [jobId, setJobId] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imageLoadError, setImageLoadError] = useState(false);
  const [loadingProxyPreview, setLoadingProxyPreview] = useState(false);
  const [currentImage, setCurrentImage] = useState<GeneratedImageState | null>(null);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [savedCurrent, setSavedCurrent] = useState(false);
  const [gallery, setGallery] = useState<ImageRecord[]>([]);
  const [galleryError, setGalleryError] = useState(false);

  const promptRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  const isConnected = Boolean(imageSettings.apiKey) || hasServerImageKey;
  const selectedSize = sizeForRatio(ratio);

  const clearActiveTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      abortRef.current?.abort();
      clearActiveTimers();
    };
  }, [clearActiveTimers]);

  const loadGallery = useCallback(async () => {
    try {
      const records = await getImageRecords();
      if (isMountedRef.current) {
        setGallery(records);
        setGalleryError(false);
      }
    } catch {
      if (isMountedRef.current) setGalleryError(true);
    }
  }, []);

  useEffect(() => {
    void loadGallery();
  }, [loadGallery]);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      setPrompt(initialPrompt);
      onConsumeInitialPrompt?.();
      promptRef.current?.focus();
    }
  }, [initialPrompt, onConsumeInitialPrompt]);

  const cancelGeneration = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    clearActiveTimers();
    setGenerating(false);
    setStageText('Generation cancelled.');
    setPollPhase('submitting');
    setPollCount(0);
    setProgressPct(0);
  }, [clearActiveTimers]);

  const finishWithImage = useCallback(
    (url: string, meta: { prompt: string; model: string; ratio: string; size: string; jobId?: string }) => {
      const isDataUrl = url.startsWith('data:image/');
      clearActiveTimers();
      setGenerating(false);
      setPollPhase('finalizing');
      setProgressPct(isDataUrl ? 100 : 95);
      setStageText(isDataUrl ? 'Image ready.' : 'Fetching full-resolution image via proxy…');
      setErrorMsg(null);
      setImageLoadError(false);
      setSavedCurrent(false);

      setCurrentImage({
        imageUrl: url,
        dataUrl: isDataUrl ? url : null,
        ...meta,
      });

      if (!isDataUrl) {
        setLoadingProxyPreview(true);
        void fetch('/api/images/fetch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url }),
        })
          .then(async (resp) => {
            const ct = (resp.headers.get('content-type') || '').toLowerCase();
            if (!resp.ok || ct.includes('application/json')) {
              const err = (await resp.json().catch(() => ({}))) as {
                error?: { message?: string };
              };
              throw new Error(err.error?.message || `HTTP ${resp.status}`);
            }
            const blob = await resp.blob();
            return blobToDataUrl(blob);
          })
          .then((dataUrl) => {
            if (!isMountedRef.current) return;
            setProgressPct(100);
            setStageText('Image ready.');
            setCurrentImage((prev) => (prev && prev.imageUrl === url ? { ...prev, dataUrl } : prev));
            setImageLoadError(false);
          })
          .catch(() => {
            // Keep direct URL attempt; if that also fails onError will surface the fallback UI
          })
          .finally(() => {
            if (isMountedRef.current) {
              setProgressPct(100);
              setLoadingProxyPreview(false);
            }
          });
      }
    },
    [clearActiveTimers]
  );

  const failGeneration = useCallback(
    (message: string) => {
      clearActiveTimers();
      setGenerating(false);
      setProgressPct(0);
      setPollPhase('submitting');
      setPollCount(0);
      setStageText('');
      setErrorMsg(message);
    },
    [clearActiveTimers]
  );

  const generateImage = useCallback(
    async (overridePrompt?: string, overrideModel?: string) => {
      if (generating) return;
      const activePrompt = (overridePrompt ?? prompt).trim();
      if (!activePrompt) {
        onNotify('Please describe the image you want to generate.');
        promptRef.current?.focus();
        return;
      }

      if (!isConnected) {
        setErrorMsg(
          'XKiro Image Generation API is not connected. Open Settings → Image Generation API and save your separate XKiro API key.'
        );
        onNotify('Connect your XKiro Image API key in Settings first.');
        return;
      }

      abortRef.current?.abort();
      clearActiveTimers();

      const controller = new AbortController();
      abortRef.current = controller;

      const activeModel = overrideModel || imageSettings.model || 'sensenova/sensenova-u1.5-lite';
      const activeRatio = ratio;
      const activeSize = sizeForRatio(activeRatio);
      const startedAt = Date.now();

      setGenerating(true);
      setErrorMsg(null);
      setImageLoadError(false);
      setJobId(null);
      setElapsedSec(0);
      setPollCount(0);
      setPollPhase('submitting');
      setProgressPct(10);
      setStageText('Submitting generation job to XKiro…');

      timerRef.current = window.setInterval(() => {
        if (!isMountedRef.current) return;
        const sec = Math.floor((Date.now() - startedAt) / 1000);
        setElapsedSec(sec);
        setProgressPct((prev) => {
          if (prev >= 92) return prev;
          // Smooth asymptotic step so the bar keeps breathing naturally during longer renders
          const remaining = 92 - prev;
          const step = Math.max(0.45, Math.min(3.2, remaining * 0.08));
          return Math.min(92, prev + step);
        });
      }, 650);

      const authHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (imageSettings.apiKey) {
        authHeaders['X-Provider-Api-Key'] = imageSettings.apiKey;
      }

      try {
        const createRes = await fetch('/api/images/generations', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            model: activeModel,
            prompt: activePrompt,
            size: activeSize,
            aspect_ratio: activeRatio,
          }),
          signal: controller.signal,
        });

        const rawCreateText = await createRes.text().catch(() => '');
        let createData: Record<string, unknown> = {};
        try {
          createData = rawCreateText ? (JSON.parse(rawCreateText) as Record<string, unknown>) : {};
        } catch {
          createData = {};
        }

        if (!createRes.ok || createData.ok === false || createData.error) {
          const textHint = !Object.keys(createData).length && rawCreateText.trim()
            ? ` — ${rawCreateText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180)}`
            : '';
          throw new Error(
            extractErrorMessage(
              createData,
              `Image request failed (HTTP ${createRes.status})${textHint}.`
            )
          );
        }

        const immediateUrl = extractImageUrl(createData);
        const createdJobId = extractJobId(createData);
        const initialStatus = extractStatus(createData);

        if (createdJobId) {
          setJobId(createdJobId);
        }

        if (immediateUrl) {
          finishWithImage(immediateUrl, {
            prompt: activePrompt,
            model: activeModel,
            ratio: activeRatio,
            size: activeSize,
            jobId: createdJobId || undefined,
          });
          return;
        }

        if (['failed', 'error', 'blocked', 'rejected', 'moderated', 'cancelled', 'canceled'].includes(initialStatus)) {
          throw new Error(
            extractErrorMessage(
              createData,
              `Image generation was ${initialStatus}. Try adjusting your prompt.`
            )
          );
        }

        if (!createdJobId) {
          throw new Error(
            'XKiro did not return an image URL or a job ID. Please check your model ID and API permissions.'
          );
        }

        setPollPhase('queued');
        setProgressPct((prev) => Math.max(prev, 26));
        setStageText('Job queued · Waiting for XKiro renderer…');

        // Poll GET /api/images/generations/{job_id}
        let consecutiveNetErrors = 0;

        const poll = async (): Promise<void> => {
          if (controller.signal.aborted || !isMountedRef.current) return;

          if (Date.now() - startedAt > MAX_POLL_DURATION_MS) {
            failGeneration(
              `Generation timed out after ${Math.round(MAX_POLL_DURATION_MS / 1000)} seconds (Job ${createdJobId}). Please try again.`
            );
            return;
          }

          try {
            const pollHeaders: Record<string, string> = {};
            if (imageSettings.apiKey) {
              pollHeaders['X-Provider-Api-Key'] = imageSettings.apiKey;
            }

            const pollRes = await fetch(
              `/api/images/generations/${encodeURIComponent(createdJobId)}`,
              {
                method: 'GET',
                headers: pollHeaders,
                signal: controller.signal,
              }
            );

            const pollData = (await pollRes.json().catch(() => ({}))) as Record<string, unknown>;
            const effectiveStatus =
              typeof pollData.upstreamStatus === 'number'
                ? pollData.upstreamStatus
                : pollRes.status;

            if (!pollRes.ok || pollData.ok === false || pollData.error) {
              if ([400, 401, 402, 403, 404].includes(effectiveStatus)) {
                failGeneration(
                  extractErrorMessage(pollData, `Polling failed (HTTP ${effectiveStatus}).`)
                );
                return;
              }
              throw new Error(
                extractErrorMessage(pollData, `Temporary server error (HTTP ${effectiveStatus}).`)
              );
            }

            consecutiveNetErrors = 0;
            setPollCount((c) => c + 1);

            const status = extractStatus(pollData);
            const url = extractImageUrl(pollData);

            if (url) {
              finishWithImage(url, {
                prompt: activePrompt,
                model: activeModel,
                ratio: activeRatio,
                size: activeSize,
                jobId: createdJobId,
              });
              return;
            }

            if (['succeeded', 'completed', 'done', 'success'].includes(status)) {
              failGeneration(
                'Generation finished but XKiro returned no image URL (data[0].url was empty).'
              );
              return;
            }

            if (['blocked', 'moderated', 'rejected', 'safety_blocked', 'content_policy_violation'].includes(status)) {
              failGeneration(
                extractErrorMessage(
                  pollData,
                  'This prompt was blocked by the image provider safety filter. Please rephrase and try again.'
                )
              );
              return;
            }

            if (['failed', 'error', 'cancelled', 'canceled', 'expired'].includes(status)) {
              failGeneration(
                extractErrorMessage(
                  pollData,
                  `Image generation ${status}. Please try again.`
                )
              );
              return;
            }

            const isRendering =
              status === 'running' || status === 'processing' || status === 'in_progress';
            const isQueued =
              status === 'queued' || status === 'pending' || status === 'submitted';

            setPollPhase(isRendering ? 'rendering' : isQueued ? 'queued' : 'rendering');

            const readableStatus = isRendering
              ? 'Rendering image pixels…'
              : isQueued
                ? 'Queued on XKiro worker…'
                : status
                  ? `Status: ${status}…`
                  : 'Generating image…';

            setStageText(readableStatus);
            const remoteProgress = Number(pollData.progress);
            if (Number.isFinite(remoteProgress) && remoteProgress > 0 && remoteProgress <= 100) {
              setProgressPct((prev) => Math.max(prev, Math.min(95, remoteProgress)));
            } else if (isRendering) {
              setProgressPct((prev) => Math.max(prev, 48));
            }

            pollTimerRef.current = window.setTimeout(() => {
              void poll();
            }, POLL_INTERVAL_MS);
          } catch (pollErr) {
            if (controller.signal.aborted || !isMountedRef.current) return;
            consecutiveNetErrors += 1;
            if (consecutiveNetErrors > MAX_POLL_RETRIES) {
              const msg =
                pollErr instanceof Error ? pollErr.message : 'Lost connection while polling.';
              failGeneration(`Polling stopped after network error: ${msg}`);
              return;
            }
            setPollPhase('reconnecting');
            setStageText(
              `Reconnecting to job status (retry ${consecutiveNetErrors}/${MAX_POLL_RETRIES})…`
            );
            pollTimerRef.current = window.setTimeout(() => {
              void poll();
            }, POLL_INTERVAL_MS * 1.5);
          }
        };

        pollTimerRef.current = window.setTimeout(() => {
          void poll();
        }, POLL_INTERVAL_MS);
      } catch (err) {
        if (controller.signal.aborted || !isMountedRef.current) return;
        const msg = err instanceof Error ? err.message : 'Failed to start image generation.';
        failGeneration(msg);
      }
    },
    [
      clearActiveTimers,
      failGeneration,
      finishWithImage,
      generating,
      imageSettings.apiKey,
      imageSettings.model,
      isConnected,
      onNotify,
      prompt,
      ratio,
    ]
  );

  const handleDownloadCurrent = async () => {
    if (!currentImage || downloading) return;
    setDownloading(true);
    try {
      const blob = await fetchImageBlobSafe(currentImage.dataUrl || currentImage.imageUrl);
      const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace(/[^a-z0-9]/gi, '');
      triggerBlobDownload(blob, `ps6-ai-image-${Date.now()}.${ext || 'png'}`);
      onNotify('Image download started.');
    } catch (e) {
      onNotify(
        `Download failed: ${e instanceof Error ? e.message : 'Try right-clicking the image and choosing Save image as.'}`
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleSaveCurrent = async () => {
    if (!currentImage || saving) return;
    setSaving(true);
    try {
      let dataUrl = currentImage.dataUrl;
      if (!dataUrl) {
        const blob = await fetchImageBlobSafe(currentImage.imageUrl);
        dataUrl = await blobToDataUrl(blob);
        setCurrentImage((prev) => (prev ? { ...prev, dataUrl } : prev));
      }
      await saveImageRecord({
        id: Date.now(),
        created: Date.now(),
        prompt: currentImage.prompt,
        dataUrl,
        model: currentImage.model,
        ratio: currentImage.ratio,
      });
      setSavedCurrent(true);
      onNotify('Saved to My Gallery.');
      await loadGallery();
    } catch (e) {
      onNotify(`Could not save image: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSaving(false);
    }
  };

  const handleGalleryDownload = async (record: ImageRecord) => {
    try {
      const res = await fetch(record.dataUrl);
      const blob = await res.blob();
      const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
      triggerBlobDownload(blob, `ps6-image-${record.id}.${ext}`);
    } catch (e) {
      onNotify(`Gallery download failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const handleGalleryDelete = (record: ImageRecord) => {
    onConfirm('Delete this saved image from your gallery?', () => {
      void deleteImageRecord(record.id).then(() => loadGallery());
    });
  };

  const handleUseExample = (text: string) => {
    setPrompt(text);
    promptRef.current?.focus();
  };

  return (
    <div className="image-studio">
      {/* Hero Header Panel */}
      <div className="image-hero flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="image-eyebrow">PS6 CREATIVE LAB · XKIRO IMAGE API</div>
          <h1>Image Studio</h1>
          <p>
            Dedicated XKiro text-to-image workspace with async job polling, aspect ratio presets,
            and local gallery history — completely separate from AI Chat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-extrabold tracking-wider ${
              isConnected
                ? 'border-[#2f9e7e] bg-[#123c34]/90 text-[#7df2ca]'
                : 'border-[#7a4557] bg-[#341825]/90 text-[#ff9db8]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isConnected ? 'bg-[#5fe0b4] shadow-[0_0_8px_#5fe0b4]' : 'bg-[#ff6b9f]'
              }`}
            />
            {isConnected ? 'XKIRO CONNECTED' : 'NOT CONNECTED'}
          </span>
          <button
            type="button"
            className="btn inline-flex items-center gap-1.5"
            onClick={onOpenSettings}
          >
            <Settings className="h-3.5 w-3.5" />
            API Settings
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="image-workspace">
        {/* Left Panel: Prompt & Controls */}
        <div className="image-controls flex flex-col">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label htmlFor="imagePrompt" className="!m-0 font-semibold text-[#ffe8f2]">
              Describe the image you want
            </label>
            <span className="text-[10px] text-[#a998b8]">{prompt.length} / 4000</span>
          </div>

          <textarea
            ref={promptRef}
            id="imagePrompt"
            maxLength={4000}
            value={prompt}
            disabled={generating}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                void generateImage();
              }
            }}
            placeholder="A photorealistic cinematic view of a futuristic neon city at sunset, reflections on rain-soaked glass, ultra detailed..."
          />

          <div className="image-control-row">
            <div>
              <label htmlFor="imageModel">Image model</label>
              <select
                id="imageModel"
                value={imageSettings.model}
                disabled={generating}
                onChange={(e) => onImageModelChange(e.target.value)}
              >
                <option value="sensenova/sensenova-u1.5-lite">SenseNova U1.5 Lite · Free</option>
                <option value="openai/gpt-image-2.5">GPT Image 2.5 · Paid / wallet</option>
              </select>
            </div>
            <div>
              <label htmlFor="imageRatio">Aspect ratio ({selectedSize})</label>
              <select
                id="imageRatio"
                value={ratio}
                disabled={generating}
                onChange={(e) => setRatio(e.target.value)}
              >
                {RATIO_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="image-examples">
            <span>Try an idea:</span>
            {EXAMPLE_PROMPTS.map((item) => (
              <button
                key={item.label}
                type="button"
                disabled={generating}
                onClick={() => handleUseExample(item.prompt)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {!isConnected && (
            <div className="mb-3 flex items-start gap-2.5 rounded-xl border border-[#7a4557] bg-[#2e1624]/85 p-3 text-[11px] leading-relaxed text-[#ffc2d4]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff709d]" />
              <div>
                <strong className="block text-white">XKiro Image API key required</strong>
                Add your separate XKiro key in{' '}
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="font-semibold text-[#38d9d2] underline"
                >
                  Settings → Image Generation API
                </button>{' '}
                to start generating.
              </div>
            </div>
          )}

          <div className="mt-auto flex gap-2">
            <button
              type="button"
              className="image-generate inline-flex flex-1 items-center justify-center gap-2 transition-transform active:scale-[0.99] disabled:cursor-wait disabled:opacity-60"
              disabled={generating}
              onClick={() => void generateImage()}
            >
              <Sparkles className="h-4 w-4" />
              {generating ? `Generating… (${elapsedSec}s)` : 'Generate Image'}
            </button>

            {generating && (
              <button
                type="button"
                className="btn inline-flex items-center gap-1 !border-[#874358] !bg-[#341825] !px-3.5 text-[#ffb4c9]"
                onClick={cancelGeneration}
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
            )}
          </div>

          <p className="image-note">
            Tip: Press <kbd className="rounded bg-white/10 px-1 py-0.5">Ctrl</kbd>+
            <kbd className="rounded bg-white/10 px-1 py-0.5">Enter</kbd> to generate. Uses only the
            dedicated XKiro Image Generation API (<code>POST /v1/images/generations</code>) and
            never touches your AI Chat API configuration.
          </p>
        </div>

        {/* Right Panel: Live Preview & Progress Stage */}
        <div className="image-result-panel relative flex flex-col overflow-hidden">
          {/* Slim top Framer Motion progress hairline while polling or finalizing */}
          <AnimatePresence>
            {(generating || (currentImage && loadingProxyPreview && !currentImage.dataUrl)) && (
              <motion.div
                key="top-progress-rail"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2.5px] bg-white/5"
                aria-hidden="true"
              >
                <motion.div
                  className="h-full"
                  initial={{ width: '4%' }}
                  animate={{ width: `${Math.max(4, Math.min(100, progressPct))}%` }}
                  transition={{ type: 'spring', stiffness: 95, damping: 22, mass: 0.75 }}
                  style={{
                    background: 'linear-gradient(90deg, #38d9d2, #8f9bff, #ff4fa3)',
                    boxShadow: '0 0 12px rgba(56, 217, 210, 0.75)',
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>

          <div className="image-result-head">
            <div className="flex items-center gap-2">
              <strong className="text-[#e7f9fb]">Generated result</strong>
              {jobId && (
                <span className="rounded-md border border-white/10 bg-black/30 px-2 py-0.5 font-mono text-[9px] text-[#8fe8e4]">
                  Job: {jobId.slice(0, 18)}
                  {jobId.length > 18 ? '…' : ''}
                </span>
              )}
            </div>
            <span className="!text-[10px]">
              {generating
                ? `Polling · ${elapsedSec}s`
                : errorMsg
                  ? 'Generation failed'
                  : currentImage
                    ? `${currentImage.ratio} · ${currentImage.size}`
                    : 'Ready'}
            </span>
          </div>

          <div className="image-result relative flex-1 !border-[#355f6b]">
            <AnimatePresence mode="wait">
              {generating ? (
                <motion.div
                  key="generating-stage"
                  initial={{ opacity: 0, scale: 0.96, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98, y: -6 }}
                  transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                  className="flex w-full max-w-md flex-col items-center gap-5 p-6 text-center sm:p-8"
                >
                  <div className="studio-orb" aria-hidden="true">
                    <div className="studio-orb-ring-outer" />
                    <div className="studio-orb-ring" />
                    <Sparkles className="h-6 w-6 text-[#8fe8e4]" />
                  </div>
                  <div className="space-y-0.5">
                    <strong className="block text-sm font-semibold tracking-tight text-white">
                      Creating your image
                    </strong>
                    <span className="block text-[11px] text-[#8eb8c2]">
                      Streaming status updates from XKiro Image API
                    </span>
                  </div>
                  <ImageGenerationProgress
                    progress={progressPct}
                    phase={pollPhase}
                    stageText={stageText || 'Generating image…'}
                    elapsedSec={elapsedSec}
                    pollCount={pollCount}
                    modelName={imageSettings.model}
                    ratio={ratio}
                  />
                </motion.div>
              ) : errorMsg ? (
                <motion.div
                  key="error-stage"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  className="flex max-w-md flex-col items-center gap-3 p-8 text-center"
                >
                  <div className="grid h-12 w-12 place-items-center rounded-2xl border border-[#8f445b] bg-[#361724] text-[#ff7da5]">
                    <AlertTriangle className="h-6 w-6" />
                  </div>
                  <strong className="text-sm text-[#ffdce6]">Image generation could not finish</strong>
                  <p className="m-0 text-xs leading-relaxed text-[#e6b8c7]">{errorMsg}</p>
                  <div className="mt-1 flex flex-wrap justify-center gap-2">
                    {imageSettings.model !== 'sensenova/sensenova-u1.5-lite' &&
                      /403|paid|wallet|quota|forbidden|denied/i.test(errorMsg) && (
                        <button
                          type="button"
                          className="btn primary inline-flex items-center gap-1.5"
                          onClick={() => {
                            onImageModelChange('sensenova/sensenova-u1.5-lite');
                            setErrorMsg(null);
                            onNotify('Switched to free model: sensenova/sensenova-u1.5-lite');
                            void generateImage(undefined, 'sensenova/sensenova-u1.5-lite');
                          }}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          Generate with Free Model
                        </button>
                      )}
                    <button
                      type="button"
                      className="btn primary inline-flex items-center gap-1.5"
                      onClick={() => void generateImage()}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Try Again
                    </button>
                    <button type="button" className="btn" onClick={onOpenSettings}>
                      Check API Key
                    </button>
                  </div>
                </motion.div>
              ) : currentImage && loadingProxyPreview && !currentImage.dataUrl ? (
                <motion.div
                  key="proxy-stage"
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className="flex w-full max-w-md flex-col items-center gap-5 p-6 text-center sm:p-8"
                >
                  <div className="studio-orb" aria-hidden="true">
                    <div className="studio-orb-ring-outer" />
                    <div className="studio-orb-ring" />
                    <Sparkles className="h-6 w-6 text-[#8fe8e4]" />
                  </div>
                  <div className="space-y-0.5">
                    <strong className="block text-sm font-semibold tracking-tight text-white">
                      Loading generated image
                    </strong>
                    <span className="block text-[11px] text-[#8eb8c2]">
                      Fetching full-resolution image securely via proxy
                    </span>
                  </div>
                  <ImageGenerationProgress
                    progress={Math.max(95, progressPct)}
                    phase="finalizing"
                    stageText="Downloading full-resolution preview…"
                    elapsedSec={elapsedSec}
                    pollCount={pollCount}
                    modelName={currentImage.model}
                    ratio={currentImage.ratio}
                    isProxyLoading
                  />
                </motion.div>
              ) : currentImage && !imageLoadError ? (
                <motion.img
                  key={currentImage.dataUrl || currentImage.imageUrl}
                  src={currentImage.dataUrl || currentImage.imageUrl}
                  alt={currentImage.prompt}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  initial={{ opacity: 0, scale: 0.985 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                  onError={() => setImageLoadError(true)}
                />
              ) : imageLoadError && currentImage ? (
                <motion.div
                  key="load-error-stage"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="image-placeholder"
                >
                  <AlertTriangle className="h-6 w-6 text-[#f2c47d]" />
                  <strong>Image could not be loaded</strong>
                  <span>
                    The image CDN returned an error or expired link. Try downloading or regenerating.
                  </span>
                  <div className="mt-2 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      className="btn primary inline-flex items-center gap-1.5"
                      onClick={() => void handleDownloadCurrent()}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download Image
                    </button>
                    <button
                      type="button"
                      className="btn inline-flex items-center gap-1.5"
                      onClick={() => void generateImage(currentImage.prompt)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Generate Again
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="idle-stage"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="image-placeholder"
                >
                  <div className="grid h-12 w-12 place-items-center rounded-2xl border border-[#38d9d2]/30 bg-[#122d39] text-[#6ce8e1]">
                    <ImageIcon className="h-6 w-6" />
                  </div>
                  <strong>Your generated image will appear here</strong>
                  <span>
                    Enter a prompt, pick a model and aspect ratio, then press Generate Image.
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {currentImage && !generating && (
            <div className="image-result-actions flex-wrap items-center !justify-between">
              <span className="max-w-[260px] truncate text-[10px] text-[#9fc3cc]" title={currentImage.prompt}>
                {currentImage.prompt}
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn inline-flex items-center gap-1.5"
                  onClick={() => void generateImage(currentImage.prompt)}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Generate Again
                </button>
                <button
                  type="button"
                  className="btn inline-flex items-center gap-1.5"
                  disabled={downloading}
                  onClick={() => void handleDownloadCurrent()}
                >
                  <Download className="h-3.5 w-3.5" />
                  {downloading ? 'Downloading…' : 'Download Image'}
                </button>
                <button
                  type="button"
                  className="btn primary inline-flex items-center gap-1.5"
                  disabled={saving || savedCurrent}
                  onClick={() => void handleSaveCurrent()}
                >
                  {savedCurrent ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Saved
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      {saving ? 'Saving…' : 'Save to Gallery'}
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Gallery History Panel */}
      <div className="image-gallery-head">
        <div>
          <h2>My Gallery</h2>
          <p>Your saved AI creations, stored locally in this browser ({gallery.length}).</p>
        </div>
        <button
          type="button"
          className="btn inline-flex items-center gap-1.5"
          onClick={() => void loadGallery()}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      <div className="image-gallery">
        {galleryError ? (
          <div className="image-gallery-empty">
            Gallery could not be opened in this browser.
          </div>
        ) : gallery.length === 0 ? (
          <div className="image-gallery-empty">
            No saved images yet. Generate an image and press Save to Gallery.
          </div>
        ) : (
          gallery.map((record, idx) => (
            <motion.article
              key={record.id}
              className="gallery-card"
              initial={{ opacity: 0, y: 14, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                duration: 0.28,
                delay: Math.min(idx * 0.04, 0.32),
                ease: [0.16, 1, 0.3, 1],
              }}
            >
              <button
                type="button"
                className="block w-full overflow-hidden border-0 bg-transparent p-0 text-left"
                onClick={() => {
                  setErrorMsg(null);
                  setImageLoadError(false);
                  setSavedCurrent(true);
                  setCurrentImage({
                    imageUrl: record.dataUrl,
                    dataUrl: record.dataUrl,
                    prompt: record.prompt,
                    model: record.model || imageSettings.model,
                    ratio: record.ratio || '1:1',
                    size: sizeForRatio(record.ratio || '1:1'),
                  });
                }}
                title="Preview in main stage"
              >
                <img src={record.dataUrl} alt={record.prompt} loading="lazy" />
              </button>
              <div className="gallery-card-info">
                <p title={record.prompt}>{record.prompt}</p>
                {(record.model || record.ratio) && (
                  <div className="mb-2 text-[9px] text-[#8ea5b5]">
                    {[record.ratio, record.model?.split('/').pop()].filter(Boolean).join(' · ')}
                  </div>
                )}
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    className="btn inline-flex flex-1 items-center justify-center gap-1"
                    onClick={() => void handleGalleryDownload(record)}
                  >
                    <Download className="h-3 w-3" />
                    Download
                  </button>
                  <button
                    type="button"
                    className="btn inline-flex items-center justify-center px-2.5 !border-[#6e3d50] hover:!border-[#ff5c8a]"
                    onClick={() => handleGalleryDelete(record)}
                    aria-label="Delete saved image"
                    title="Delete"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </motion.article>
          ))
        )}
      </div>
    </div>
  );
};
