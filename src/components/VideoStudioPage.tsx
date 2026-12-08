import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  BookmarkPlus,
  Captions,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Settings,
  Sparkles,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  copyToClipboard,
  DEFAULT_IMAGE_MODEL,
  DEFAULT_VIDEO_MODEL,
  DEFAULT_XKIRO_BASE,
  deleteVideoProject,
  loadVideoProjects,
  normalizeXkiroBase,
  saveVideoProject,
  type ImageApiSettings,
  type VideoProject,
  type VideoScene,
  type XkiroSettings,
} from '../lib/storage';
import { exportFramesToWebm, generateSceneImageFrame } from '../lib/videoRenderer';

interface VideoStudioPageProps {
  settings: XkiroSettings;
  imageSettings: ImageApiSettings;
  hasServerKey: boolean;
  hasServerImageKey: boolean;
  onOpenSettings: () => void;
  onSendToImageStudio: (prompt: string) => void;
  onNotify: (msg: string) => void;
  onConfirm: (msg: string, action: () => void) => void;
}

const STYLE_OPTIONS = [
  'Cinematic',
  'YouTube Short / Reel',
  'Commercial Product Ad',
  'Anime',
  'Documentary',
  'Sci-Fi Trailer',
];

const RATIO_OPTIONS = [
  { value: '16:9', label: 'Widescreen · 16:9' },
  { value: '9:16', label: 'Vertical Reel · 9:16' },
  { value: '1:1', label: 'Square · 1:1' },
];

const DURATION_OPTIONS = [
  { value: '12s', label: '12s (3 frames · Fast)', sceneCount: 3, perScene: 4 },
  { value: '20s', label: '20s (5 frames)', sceneCount: 5, perScene: 4 },
  { value: '28s', label: '28s (7 frames)', sceneCount: 7, perScene: 4 },
];

const LANGUAGE_OPTIONS = ['English', 'Roman Urdu', 'Urdu', 'Hindi'];

const EXAMPLE_IDEAS = [
  {
    label: 'Neon Supercar',
    prompt:
      'A sleek electric hypercar drifting through rain-soaked neon Tokyo streets at midnight, glowing reflections, dramatic close-ups and aerial reveal.',
  },
  {
    label: 'Mars Sunrise',
    prompt:
      'An astronaut standing on a red Mars cliff watching a golden sunrise with Earth glowing in the twilight sky, cinematic sci-fi film.',
  },
  {
    label: 'Northern Pakistan',
    prompt:
      'Cinematic drone flight over snowy Hunza valley peaks at golden hour, turquoise glacial lake reflections, dramatic clouds.',
  },
  {
    label: 'Luxury Coffee Ad',
    prompt:
      'Slow-motion luxury espresso pour in a warm sunlit cafe, floating roasted coffee beans, rich golden crema, macro studio lighting.',
  },
];

type FrameStatusMap = Record<
  number,
  { state: 'idle' | 'rendering' | 'done' | 'error'; message?: string }
>;

function parseStoryboardJson(
  raw: string,
  meta: {
    prompt: string;
    model: string;
    style: string;
    ratio: string;
    duration: string;
    language: string;
    sceneCount: number;
    perScene: number;
  }
): VideoProject {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const candidate =
    firstBrace !== -1 && lastBrace > firstBrace ? cleaned.slice(firstBrace, lastBrace + 1) : cleaned;

  try {
    const parsed = JSON.parse(candidate) as Record<string, unknown>;
    const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
    const scenes: VideoScene[] = rawScenes
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .slice(0, meta.sceneCount)
      .map((s, idx) => {
        const dur = Math.max(3, Math.min(8, Number(s.durationSec || s.duration || meta.perScene) || meta.perScene));
        return {
          sceneNumber: idx + 1,
          timeRange: String(s.timeRange || s.timestamp || `${idx * dur}s–${(idx + 1) * dur}s`),
          durationSec: dur,
          title: String(s.title || `Frame ${idx + 1}`),
          visualPrompt: String(s.visualPrompt || s.visual || s.prompt || meta.prompt),
          voiceover: String(s.voiceover || s.narration || s.script || ''),
          camera: String(s.camera || 'Smooth cinematic tracking shot'),
          lighting: String(s.lighting || 'Volumetric dramatic lighting'),
          transition: String(s.transition || 'Crossfade'),
          audioCue: String(s.audioCue || s.sfx || 'Ambient swell'),
        };
      });

    if (scenes.length > 0) {
      return {
        id: Date.now(),
        created: Date.now(),
        prompt: meta.prompt,
        model: meta.model,
        style: meta.style,
        ratio: meta.ratio,
        duration: meta.duration,
        language: meta.language,
        title: String(parsed.title || 'Untitled Frame Video'),
        hook: String(parsed.hook || scenes[0]?.voiceover || ''),
        musicMood: String(parsed.musicMood || 'Cinematic atmospheric synth'),
        scenes,
        rawText: raw,
      };
    }
  } catch {
    // Fallback to synthesized multi-angle prompts if JSON parsing fails
  }

  const angles = [
    'wide establishing cinematic shot',
    'dramatic dynamic mid-shot with motion blur',
    'ultra-detailed macro close-up hero shot',
    'sweeping aerial drone perspective',
    'epic golden-hour finale shot',
  ];

  const fallbackScenes: VideoScene[] = Array.from({ length: meta.sceneCount }, (_, idx) => ({
    sceneNumber: idx + 1,
    timeRange: `${idx * meta.perScene}s–${(idx + 1) * meta.perScene}s`,
    durationSec: meta.perScene,
    title: `Scene ${idx + 1}`,
    visualPrompt: `${meta.prompt}, ${meta.style} style, ${angles[idx % angles.length]}, 8k ultra detailed, rich lighting`,
    voiceover: '',
    camera: angles[idx % angles.length],
    lighting: 'Cinematic volumetric lighting',
    transition: 'Crossfade',
    audioCue: 'Cinematic underscore',
  }));

  return {
    id: Date.now(),
    created: Date.now(),
    prompt: meta.prompt,
    model: meta.model,
    style: meta.style,
    ratio: meta.ratio,
    duration: meta.duration,
    language: meta.language,
    title: meta.prompt.slice(0, 60) + (meta.prompt.length > 60 ? '…' : ''),
    hook: '',
    musicMood: 'Cinematic underscore',
    scenes: fallbackScenes,
    rawText: raw,
  };
}

function projectToMarkdown(project: VideoProject): string {
  const lines = [
    `# ${project.title}`,
    '',
    `- **Director Model:** \`${project.model}\``,
    `- **Style:** ${project.style} · **Aspect Ratio:** ${project.ratio} · **Duration:** ${project.duration}`,
    `- **Music Mood:** ${project.musicMood}`,
    '',
    '## Visual Frames & Script',
    '',
  ];
  for (const s of project.scenes) {
    lines.push(
      `### Frame ${s.sceneNumber}: ${s.title} (${s.timeRange})`,
      `- **Visual Prompt:** ${s.visualPrompt}`,
      `- **Voiceover:** ${s.voiceover || '_(Visual shot)_'}`,
      `- **Camera:** ${s.camera} · **Lighting:** ${s.lighting}`,
      ''
    );
  }
  return lines.join('\n');
}

function kenBurnsVariant(idx: number) {
  const mode = idx % 4;
  if (mode === 0) {
    return {
      initial: { scale: 1.02, x: '1.5%', y: '0%' },
      animate: { scale: 1.13, x: '-1.5%', y: '0%' },
    };
  }
  if (mode === 1) {
    return {
      initial: { scale: 1.13, x: '-1.5%', y: '0%' },
      animate: { scale: 1.03, x: '1.5%', y: '0%' },
    };
  }
  if (mode === 2) {
    return {
      initial: { scale: 1.04, x: '0%', y: '1.5%' },
      animate: { scale: 1.13, x: '0%', y: '-1.5%' },
    };
  }
  return {
    initial: { scale: 1.12, x: '0%', y: '-1.2%' },
    animate: { scale: 1.03, x: '0%', y: '1.2%' },
  };
}

export const VideoStudioPage: React.FC<VideoStudioPageProps> = ({
  settings,
  imageSettings,
  hasServerKey,
  hasServerImageKey,
  onOpenSettings,
  onSendToImageStudio,
  onNotify,
  onConfirm,
}) => {
  const [prompt, setPrompt] = useState('');
  const [directorModel, setDirectorModel] = useState(DEFAULT_VIDEO_MODEL);
  const [frameModel, setFrameModel] = useState(DEFAULT_IMAGE_MODEL);
  const [style, setStyle] = useState(STYLE_OPTIONS[0]);
  const [ratio, setRatio] = useState('16:9');
  const [duration, setDuration] = useState('12s');
  const [language, setLanguage] = useState('English');

  const [busy, setBusy] = useState(false);
  const [stageLabel, setStageLabel] = useState('');
  const [overallPct, setOverallPct] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [frameStatus, setFrameStatus] = useState<FrameStatusMap>({});

  const [project, setProject] = useState<VideoProject | null>(null);
  const [savedCurrent, setSavedCurrent] = useState(false);
  const [savedProjects, setSavedProjects] = useState<VideoProject[]>(() => loadVideoProjects());

  // Video player state
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [sceneProgress, setSceneProgress] = useState(0);
  const [showCaptions, setShowCaptions] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(true);

  // WebM video exporter state
  const [exporting, setExporting] = useState(false);
  const [exportPct, setExportPct] = useState(0);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);
  const promptRef = useRef<HTMLTextAreaElement | null>(null);

  const chatApiKey = settings.apiKey || imageSettings.apiKey || '';
  const imageApiKey = imageSettings.apiKey || settings.apiKey || '';
  const isConnected = Boolean(chatApiKey || imageApiKey || hasServerKey || hasServerImageKey);

  const stopClock = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopClock();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [stopClock]);

  // Speak active scene dialogue/voiceover aloud during playback
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    if (!playing || !voiceEnabled || !project) return;
    const scene = project.scenes[activeSceneIdx];
    const line = scene?.voiceover?.trim();
    if (!line) return;
    try {
      const utter = new SpeechSynthesisUtterance(line);
      utter.rate = 0.98;
      utter.pitch = 1.02;
      if (project.language === 'Urdu') utter.lang = 'ur-PK';
      else if (project.language === 'Hindi') utter.lang = 'hi-IN';
      else utter.lang = 'en-US';
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on unsupported browsers
    }
  }, [playing, voiceEnabled, activeSceneIdx, project]);

  const markCopied = useCallback(
    (key: string, label?: string) => {
      setCopiedKey(key);
      if (label) onNotify(label);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    },
    [onNotify]
  );

  // Smooth real-time frame video playback loop
  useEffect(() => {
    if (!playing || !project || project.scenes.length === 0) return;
    const activeScene = project.scenes[activeSceneIdx] || project.scenes[0];
    const durationMs = Math.max(2500, (activeScene.durationSec || 4) * 1000);
    const tickMs = 60;
    const step = (tickMs / durationMs) * 100;

    const id = window.setInterval(() => {
      setSceneProgress((prev) => {
        if (prev + step >= 100) {
          setActiveSceneIdx((idx) => (idx + 1) % project.scenes.length);
          return 0;
        }
        return prev + step;
      });
    }, tickMs);

    return () => window.clearInterval(id);
  }, [playing, project, activeSceneIdx]);

  const readyFrameCount = useMemo(
    () => (project ? project.scenes.filter((s) => Boolean(s.imageDataUrl)).length : 0),
    [project]
  );

  const cancelAll = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    stopClock();
    setBusy(false);
    setStageLabel('Cancelled.');
  }, [stopClock]);

  const renderFramesForProject = useCallback(
    async (
      targetProject: VideoProject,
      controller: AbortController,
      onlyMissing: boolean,
      basePct = 20
    ) => {
      const total = targetProject.scenes.length;
      const span = 100 - basePct;
      let successCount = targetProject.scenes.filter((s) => Boolean(s.imageDataUrl)).length;
      let firstError: string | null = null;

      for (let i = 0; i < total; i++) {
        if (controller.signal.aborted) return;
        const scene = targetProject.scenes[i];
        if (onlyMissing && scene.imageDataUrl) {
          setFrameStatus((prev) => ({ ...prev, [scene.sceneNumber]: { state: 'done' } }));
          continue;
        }

        const frameStartPct = basePct + (i / total) * span;
        setActiveSceneIdx(i);
        setOverallPct(Math.round(frameStartPct));
        setStageLabel(`Rendering visual frame ${i + 1} of ${total} (${frameModel.split('/').pop()})…`);
        setFrameStatus((prev) => ({
          ...prev,
          [scene.sceneNumber]: { state: 'rendering', message: 'Submitting…' },
        }));

        try {
          const styledPrompt = `${scene.visualPrompt}. Style: ${targetProject.style}, ${scene.camera}, ${scene.lighting}, cinematic film still, high detail, no text overlays, no watermarks.`;
          const dataUrl = await generateSceneImageFrame({
            prompt: styledPrompt,
            model: frameModel,
            ratio: targetProject.ratio,
            apiKey: imageApiKey,
            signal: controller.signal,
            onStatus: (st) => {
              setStageLabel(`Frame ${i + 1}/${total}: ${st}`);
              setFrameStatus((prev) => ({
                ...prev,
                [scene.sceneNumber]: { state: 'rendering', message: st },
              }));
            },
          });

          if (controller.signal.aborted) return;
          successCount += 1;

          setProject((prev) => {
            if (!prev || prev.id !== targetProject.id) return prev;
            return {
              ...prev,
              scenes: prev.scenes.map((s) =>
                s.sceneNumber === scene.sceneNumber ? { ...s, imageDataUrl: dataUrl } : s
              ),
            };
          });
          setFrameStatus((prev) => ({
            ...prev,
            [scene.sceneNumber]: { state: 'done' },
          }));
          setOverallPct(Math.round(basePct + ((i + 1) / total) * span));
        } catch (err) {
          if (controller.signal.aborted) return;
          const msg = err instanceof Error ? err.message : 'Frame failed.';
          if (!firstError) firstError = msg;
          setFrameStatus((prev) => ({
            ...prev,
            [scene.sceneNumber]: { state: 'error', message: msg },
          }));
        }
      }

      if (!controller.signal.aborted) {
        setOverallPct(100);
        if (successCount > 0) {
          setActiveSceneIdx(0);
          setSceneProgress(0);
          setPlaying(true);
          setStageLabel(`Frame video ready (${successCount}/${total} frames rendered).`);
          onNotify(`Frame video ready! Playing ${successCount} generated visual frames.`);
        } else if (firstError) {
          setErrorMsg(`Storyboard created, but frame rendering failed: ${firstError}`);
        }
      }
    },
    [frameModel, imageApiKey, onNotify]
  );

  const handleGenerateFrameVideo = useCallback(async () => {
    if (busy) return;
    const trimmed = prompt.trim();
    if (!trimmed) {
      onNotify('Please describe the video you want to create.');
      promptRef.current?.focus();
      return;
    }
    if (!isConnected) {
      setErrorMsg('XKiro API key not connected. Open Settings and save your XKiro API key first.');
      onNotify('Connect your XKiro API key in Settings first.');
      return;
    }

    abortRef.current?.abort();
    stopClock();
    const controller = new AbortController();
    abortRef.current = controller;

    const durCfg = DURATION_OPTIONS.find((d) => d.value === duration) || DURATION_OPTIONS[0];
    const startedAt = Date.now();
    const targetDirector = directorModel.trim() || DEFAULT_VIDEO_MODEL;

    setBusy(true);
    setPlaying(false);
    setErrorMsg(null);
    setProject(null);
    setFrameStatus({});
    setSavedCurrent(false);
    setElapsedSec(0);
    setOverallPct(8);
    setStageLabel(`Planning ${durCfg.sceneCount} visual frames with ${targetDirector}…`);

    timerRef.current = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);

    try {
      let baseUrl = DEFAULT_XKIRO_BASE;
      try {
        baseUrl = normalizeXkiroBase(settings.baseUrl || DEFAULT_XKIRO_BASE);
      } catch {
        baseUrl = DEFAULT_XKIRO_BASE;
      }

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (chatApiKey) headers['X-Provider-Api-Key'] = chatApiKey;

      const systemPrompt = [
        'You are a film director creating visual frame-by-frame prompts for an AI image-to-video generator.',
        'Return ONLY a valid JSON object (no markdown fences, no text outside JSON) with this exact shape:',
        '{',
        '  "title": "short compelling title",',
        '  "hook": "short opening line",',
        '  "musicMood": "music mood and tempo",',
        '  "scenes": [',
        '    {',
        '      "sceneNumber": 1,',
        '      "timeRange": "0s-4s",',
        '      "durationSec": 4,',
        '      "title": "short beat title",',
        '      "visualPrompt": "vivid photorealistic single-frame description in English with consistent main subject, colors, environment, no text on screen",',
        '      "voiceover": "short 1-sentence subtitle in requested language",',
        '      "camera": "lens & framing (e.g. wide angle drone shot)",',
        '      "lighting": "lighting & color mood",',
        '      "transition": "Crossfade",',
        '      "audioCue": "sound effect cue"',
        '    }',
        '  ]',
        '}',
      ].join('\n');

      const userPrompt = [
        `Video idea: ${trimmed}`,
        `Visual style: ${style}`,
        `Aspect ratio: ${ratio}`,
        `Exact number of frames: ${durCfg.sceneCount} (${durCfg.perScene}s each)`,
        `Subtitle / voiceover language: ${language}`,
        'IMPORTANT: Keep the SAME main character/object and consistent visual world across all frames so they play together like a real continuous video.',
      ].join('\n');

      const res = await fetch('/api/chat/completions', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          baseUrl,
          model: targetDirector,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          stream: false,
          temperature: 0.65,
        }),
        signal: controller.signal,
      });

      const data = (await res.json().catch(() => ({}))) as {
        choices?: Array<{ message?: { content?: string } }>;
        error?: { message?: string };
        message?: string;
      };

      if (!res.ok || data.error) {
        throw new Error(
          data.error?.message || data.message || `Storyboard request failed (HTTP ${res.status}).`
        );
      }

      const content = data.choices?.[0]?.message?.content || '';
      const built = parseStoryboardJson(content, {
        prompt: trimmed,
        model: targetDirector,
        style,
        ratio,
        duration,
        language,
        sceneCount: durCfg.sceneCount,
        perScene: durCfg.perScene,
      });

      setProject(built);
      setActiveSceneIdx(0);
      setOverallPct(20);

      // Immediately generate REAL visual AI image frames for every scene!
      await renderFramesForProject(built, controller, false, 20);
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : 'Failed to generate frame video.';
      setErrorMsg(msg);
      setOverallPct(0);
    } finally {
      stopClock();
      setBusy(false);
    }
  }, [
    busy,
    chatApiKey,
    directorModel,
    duration,
    isConnected,
    language,
    onNotify,
    prompt,
    ratio,
    renderFramesForProject,
    settings.baseUrl,
    stopClock,
    style,
  ]);

  const handleRenderSingleFrame = useCallback(
    async (scene: VideoScene) => {
      if (!project || busy) return;
      const controller = new AbortController();
      abortRef.current = controller;

      setFrameStatus((prev) => ({
        ...prev,
        [scene.sceneNumber]: { state: 'rendering', message: 'Submitting…' },
      }));

      try {
        const styledPrompt = `${scene.visualPrompt}. Style: ${project.style}, ${scene.camera}, ${scene.lighting}, cinematic film still, high detail, no text overlays.`;
        const dataUrl = await generateSceneImageFrame({
          prompt: styledPrompt,
          model: frameModel,
          ratio: project.ratio,
          apiKey: imageApiKey,
          signal: controller.signal,
          onStatus: (st) => {
            setFrameStatus((prev) => ({
              ...prev,
              [scene.sceneNumber]: { state: 'rendering', message: st },
            }));
          },
        });

        setProject((prev) => {
          if (!prev || prev.id !== project.id) return prev;
          return {
            ...prev,
            scenes: prev.scenes.map((s) =>
              s.sceneNumber === scene.sceneNumber ? { ...s, imageDataUrl: dataUrl } : s
            ),
          };
        });
        setFrameStatus((prev) => ({ ...prev, [scene.sceneNumber]: { state: 'done' } }));
        onNotify(`Frame ${scene.sceneNumber} regenerated.`);
      } catch (err) {
        if (controller.signal.aborted) return;
        const msg = err instanceof Error ? err.message : 'Frame generation failed.';
        setFrameStatus((prev) => ({
          ...prev,
          [scene.sceneNumber]: { state: 'error', message: msg },
        }));
        onNotify(`Frame ${scene.sceneNumber} failed: ${msg}`);
      }
    },
    [busy, frameModel, imageApiKey, onNotify, project]
  );

  const handleRenderMissingFrames = useCallback(async () => {
    if (!project || busy) return;
    abortRef.current?.abort();
    stopClock();
    const controller = new AbortController();
    abortRef.current = controller;
    const startedAt = Date.now();

    setBusy(true);
    setPlaying(false);
    setErrorMsg(null);
    setElapsedSec(0);
    timerRef.current = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);

    try {
      await renderFramesForProject(project, controller, true, 5);
    } finally {
      stopClock();
      setBusy(false);
    }
  }, [busy, project, renderFramesForProject, stopClock]);

  const handleExportVideo = async () => {
    if (!project || exporting || readyFrameCount === 0) return;
    setExporting(true);
    setExportPct(1);
    setPlaying(false);
    try {
      const blob = await exportFramesToWebm({
        scenes: project.scenes,
        ratio: project.ratio,
        includeCaptions: showCaptions,
        onProgress: (p) => setExportPct(p),
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ps6-ai-video-${project.id}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      onNotify('Video (.webm) downloaded!');
    } catch (err) {
      onNotify(`Video export failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setExporting(false);
      setExportPct(0);
    }
  };

  const handleSaveProject = () => {
    if (!project) return;
    const next = saveVideoProject(project);
    setSavedProjects(next);
    setSavedCurrent(true);
    onNotify('Video project saved.');
  };

  const handleDeleteProject = (id: number) => {
    onConfirm('Delete this saved video project?', () => {
      const next = deleteVideoProject(id);
      setSavedProjects(next);
      onNotify('Deleted.');
    });
  };

  const activeScene = useMemo(() => {
    if (!project || project.scenes.length === 0) return null;
    return project.scenes[activeSceneIdx] || project.scenes[0];
  }, [project, activeSceneIdx]);

  const stageRatioClass =
    (project?.ratio || ratio) === '9:16'
      ? 'ratio-9-16'
      : (project?.ratio || ratio) === '1:1'
        ? 'ratio-1-1'
        : 'ratio-16-9';

  const kb = kenBurnsVariant(activeSceneIdx);
  const activeFrameStatus = activeScene ? frameStatus[activeScene.sceneNumber] : undefined;

  return (
    <div className="image-studio">
      {/* Hero Header */}
      <div className="image-hero flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="image-eyebrow !text-[#8ef6ef]">
            PS6 AI FRAME VIDEO ENGINE · QWEN 3.5 + XKIRO FRAMES
          </div>
          <h1>Video Studio</h1>
          <p>
            Automatically directs scenes with <code>qwen/qwen3.5-plus:free</code>, renders{' '}
            <strong>real AI visual image frames</strong> for every scene, plays them with smooth
            Ken Burns camera motion, and exports a downloadable <code>.webm</code> video file.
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
            {isConnected ? 'XKIRO READY' : 'NOT CONNECTED'}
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
        {/* Left Controls Panel */}
        <div className="image-controls flex flex-col">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label htmlFor="videoPrompt" className="!m-0 font-semibold text-[#ece7ff]">
              Describe your video
            </label>
            <span className="text-[10px] text-[#a998b8]">{prompt.length} / 2000</span>
          </div>

          <textarea
            ref={promptRef}
            id="videoPrompt"
            maxLength={2000}
            value={prompt}
            disabled={busy}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                void handleGenerateFrameVideo();
              }
            }}
            placeholder="A futuristic neon supercar drifting through rainy Tokyo streets at midnight, glowing cyan reflections, cinematic 8k..."
          />

          <div className="image-control-row">
            <div>
              <label htmlFor="videoDirectorModel">Director model</label>
              <input
                id="videoDirectorModel"
                type="text"
                value={directorModel}
                disabled={busy}
                onChange={(e) => setDirectorModel(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#0c1122] px-2.5 py-2 font-mono text-[10px] text-[#8ef6ef] outline-none focus:border-[#54f7ec]"
              />
            </div>
            <div>
              <label htmlFor="videoFrameModel">Frame renderer</label>
              <select
                id="videoFrameModel"
                value={frameModel}
                disabled={busy}
                onChange={(e) => setFrameModel(e.target.value)}
              >
                <option value="sensenova/sensenova-u1.5-lite">SenseNova U1.5 · Free</option>
                <option value="openai/gpt-image-2.5">GPT Image 2.5 · Paid</option>
              </select>
            </div>
          </div>

          <div className="image-control-row">
            <div>
              <label htmlFor="videoStyle">Video style</label>
              <select
                id="videoStyle"
                value={style}
                disabled={busy}
                onChange={(e) => setStyle(e.target.value)}
              >
                {STYLE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="videoRatio">Aspect ratio</label>
              <select
                id="videoRatio"
                value={ratio}
                disabled={busy}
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

          <div className="image-control-row">
            <div>
              <label htmlFor="videoDuration">Length &amp; frames</label>
              <select
                id="videoDuration"
                value={duration}
                disabled={busy}
                onChange={(e) => setDuration(e.target.value)}
              >
                {DURATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="videoLang">Subtitle language</label>
              <select
                id="videoLang"
                value={language}
                disabled={busy}
                onChange={(e) => setLanguage(e.target.value)}
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="image-examples">
            <span>Try an idea:</span>
            {EXAMPLE_IDEAS.map((item) => (
              <button
                key={item.label}
                type="button"
                disabled={busy}
                onClick={() => {
                  setPrompt(item.prompt);
                  promptRef.current?.focus();
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="mt-auto flex gap-2">
            <button
              type="button"
              className="image-generate inline-flex flex-1 items-center justify-center gap-2 transition-transform active:scale-[0.99] disabled:cursor-wait disabled:opacity-60"
              disabled={busy}
              onClick={() => void handleGenerateFrameVideo()}
            >
              <Clapperboard className="h-4 w-4" />
              {busy ? `Building Video… (${elapsedSec}s)` : 'Generate Frame Video'}
            </button>

            {busy && (
              <button
                type="button"
                className="btn inline-flex items-center gap-1 !border-[#874358] !bg-[#341825] !px-3.5 text-[#ffb4c9]"
                onClick={cancelAll}
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
            )}
          </div>

          <p className="image-note">
            Creates real visual frames one by one and stitches them into a smooth animated video
            player with one-click <code>.webm</code> download.
          </p>
        </div>

        {/* Right Preview Stage: REAL Visual Frame Video Player */}
        <div className="image-result-panel relative flex flex-col overflow-hidden">
          {/* Slim top Framer Motion progress bar */}
          <AnimatePresence>
            {(busy || exporting) && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[3px] bg-white/5"
              >
                <motion.div
                  className="h-full"
                  initial={{ width: '4%' }}
                  animate={{ width: `${exporting ? exportPct : overallPct}%` }}
                  transition={{ type: 'spring', stiffness: 95, damping: 22 }}
                  style={{
                    background: 'linear-gradient(90deg, #54f7ec, #4da3ff, #9b76ff, #ff4fa3)',
                    boxShadow: '0 0 14px rgba(84, 247, 236, 0.8)',
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>

          <div className="image-result-head">
            <div className="flex items-center gap-2">
              <strong className="text-[#e7f4ff]">Frame Video Player</strong>
              {project && (
                <span className="rounded-md border border-white/10 bg-black/30 px-2 py-0.5 font-mono text-[9px] text-[#8ef6ef]">
                  {readyFrameCount}/{project.scenes.length} frames ready
                </span>
              )}
            </div>
            <span className="!text-[10px]">
              {exporting
                ? `Exporting .webm · ${exportPct}%`
                : busy
                  ? `Rendering · ${overallPct}% (${elapsedSec}s)`
                  : project
                    ? `${project.ratio} · ${project.style}`
                    : 'Ready'}
            </span>
          </div>

          <div className="image-result relative !flex flex-1 flex-col items-center justify-center !border-[#355270] !p-4">
            {busy && !project ? (
              <motion.div
                key="planning-stage"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex w-full max-w-md flex-col items-center gap-4 p-6 text-center"
              >
                <div className="studio-orb" aria-hidden="true">
                  <div className="studio-orb-ring-outer" />
                  <div className="studio-orb-ring" />
                  <Film className="h-6 w-6 text-[#8ef6ef]" />
                </div>
                <div>
                  <strong className="block text-sm text-white">Directing visual scenes…</strong>
                  <span className="mt-1 block text-xs text-[#a7cce0]">{stageLabel}</span>
                </div>
                <div className="relative h-2.5 w-full overflow-hidden rounded-full border border-white/15 bg-[#08111c] p-[2px]">
                  <motion.div
                    className="relative h-full overflow-hidden rounded-full"
                    animate={{ width: `${Math.max(8, overallPct)}%` }}
                    transition={{ type: 'spring', stiffness: 95, damping: 22 }}
                    style={{
                      background:
                        'linear-gradient(90deg, #54f7ec 0%, #4da3ff 40%, #9b76ff 72%, #ff4fa3 100%)',
                    }}
                  >
                    <motion.div
                      className="absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/55 to-transparent"
                      initial={{ x: '-120%' }}
                      animate={{ x: '260%' }}
                      transition={{ repeat: Infinity, duration: 1.4, ease: 'easeInOut' }}
                    />
                  </motion.div>
                </div>
              </motion.div>
            ) : errorMsg && !project ? (
              <div className="flex max-w-md flex-col items-center gap-3 p-6 text-center">
                <div className="grid h-12 w-12 place-items-center rounded-2xl border border-[#8f445b] bg-[#361724] text-[#ff7da5]">
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <strong className="text-sm text-[#ffdce6]">Video generation failed</strong>
                <p className="m-0 text-xs leading-relaxed text-[#e6b8c7]">{errorMsg}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => void handleGenerateFrameVideo()}
                  >
                    Try Again
                  </button>
                  <button type="button" className="btn" onClick={onOpenSettings}>
                    Check API Key
                  </button>
                </div>
              </div>
            ) : project && activeScene ? (
              <div className="flex w-full flex-col gap-3">
                {/* Live Status Bar while frames are rendering */}
                {busy && (
                  <div className="rounded-xl border border-[#54f7ec]/30 bg-[#0a1b2a]/90 px-3.5 py-2">
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <span className="flex items-center gap-2 truncate text-[#d5f4f8]">
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#54f7ec]" />
                        <span className="truncate">{stageLabel}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-[#8ef6ef]">
                        {overallPct}%
                      </span>
                    </div>
                    <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <motion.div
                        className="relative h-full overflow-hidden rounded-full"
                        animate={{ width: `${Math.max(8, overallPct)}%` }}
                        transition={{ type: 'spring', stiffness: 95, damping: 22 }}
                        style={{
                          background:
                            'linear-gradient(90deg, #54f7ec 0%, #4da3ff 45%, #9b76ff 75%, #ff4fa3 100%)',
                        }}
                      >
                        <motion.div
                          className="absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/60 to-transparent"
                          initial={{ x: '-120%' }}
                          animate={{ x: '260%' }}
                          transition={{ repeat: Infinity, duration: 1.35, ease: 'easeInOut' }}
                        />
                      </motion.div>
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <div className="flex items-center gap-2 rounded-xl border border-[#8f445b] bg-[#361724]/90 px-3 py-2 text-[11px] text-[#ffdce6]">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[#ff7da5]" />
                    <span className="flex-1">{errorMsg}</span>
                  </div>
                )}

                {/* REAL Visual Cinema Viewport with Ken Burns Motion */}
                <div className={`video-stage-frame ${stageRatioClass}`}>
                  <AnimatePresence mode="wait">
                    {activeScene.imageDataUrl ? (
                      <motion.div
                        key={`img-${project.id}-${activeScene.sceneNumber}`}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.45, ease: 'easeInOut' }}
                        className="absolute inset-0 overflow-hidden"
                      >
                        <motion.img
                          key={`kb-${project.id}-${activeScene.sceneNumber}-${playing ? 'play' : 'pause'}`}
                          src={activeScene.imageDataUrl}
                          alt={activeScene.title}
                          initial={kb.initial}
                          animate={playing ? kb.animate : { scale: 1.04, x: '0%', y: '0%' }}
                          transition={
                            playing
                              ? {
                                  duration: Math.max(2.5, activeScene.durationSec || 4),
                                  ease: 'linear',
                                }
                              : { duration: 0.35 }
                          }
                          className="h-full w-full object-cover select-none"
                        />

                        {/* Subtle top & bottom cinema gradients */}
                        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/55 to-transparent" />
                        {showCaptions && activeScene.voiceover && (
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
                        )}
                      </motion.div>
                    ) : (
                      <motion.div
                        key={`pending-${project.id}-${activeScene.sceneNumber}`}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#0e1b2e] to-[#1a1330] p-6 text-center"
                      >
                        {activeFrameStatus?.state === 'error' ? (
                          <>
                            <AlertTriangle className="h-7 w-7 text-[#ff7da5]" />
                            <strong className="text-xs text-[#ffdce6]">
                              Frame {activeScene.sceneNumber} failed
                            </strong>
                            <span className="max-w-xs text-[11px] text-[#e6b8c7]">
                              {activeFrameStatus.message}
                            </span>
                            <button
                              type="button"
                              className="btn primary inline-flex items-center gap-1.5 !py-1.5 !text-[11px]"
                              disabled={busy}
                              onClick={() => void handleRenderSingleFrame(activeScene)}
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              Retry Frame {activeScene.sceneNumber}
                            </button>
                          </>
                        ) : (
                          <>
                            <div className="studio-orb !h-14 !w-14" aria-hidden="true">
                              <div className="studio-orb-ring-outer" />
                              <div className="studio-orb-ring" />
                              <ImageIcon className="h-5 w-5 text-[#8ef6ef]" />
                            </div>
                            <strong className="text-xs text-white">
                              {activeFrameStatus?.state === 'rendering'
                                ? `Rendering Frame ${activeScene.sceneNumber}…`
                                : `Frame ${activeScene.sceneNumber} queued`}
                            </strong>
                            <span className="max-w-xs text-[11px] text-[#9ec6d6]">
                              {activeFrameStatus?.message || 'Waiting for XKiro image renderer…'}
                            </span>
                          </>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Minimal HUD corner badge */}
                  <div className="pointer-events-none absolute top-3 left-3 z-10 flex items-center gap-2">
                    <span className="rounded-full border border-white/20 bg-black/50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#8ef6ef] backdrop-blur-md">
                      FRAME {activeScene.sceneNumber}/{project.scenes.length} · {activeScene.timeRange}
                    </span>
                  </div>

                  {/* Optional bottom subtitle caption */}
                  {showCaptions && activeScene.imageDataUrl && activeScene.voiceover && (
                    <div className="pointer-events-none absolute inset-x-4 bottom-4 z-10 text-center">
                      <span className="inline-block rounded-lg bg-black/50 px-3 py-1 text-xs font-semibold leading-snug text-white shadow-lg backdrop-blur-sm sm:text-sm">
                        {activeScene.voiceover}
                      </span>
                    </div>
                  )}

                  {/* Per-frame playback progress hairline */}
                  <div className="absolute inset-x-0 bottom-0 z-10 h-1 bg-white/15">
                    <div
                      className="h-full bg-gradient-to-r from-[#54f7ec] via-[#5ca8ff] to-[#ff4fa3] transition-[width] duration-75"
                      style={{ width: `${playing ? sceneProgress : 100}%` }}
                    />
                  </div>
                </div>

                {/* Clickable Visual Filmstrip Timeline */}
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-7">
                  {project.scenes.map((scene, idx) => {
                    const st = frameStatus[scene.sceneNumber]?.state;
                    const active = idx === activeSceneIdx;
                    return (
                      <button
                        key={scene.sceneNumber}
                        type="button"
                        onClick={() => {
                          setActiveSceneIdx(idx);
                          setSceneProgress(0);
                        }}
                        className={`video-filmstrip-thumb group relative aspect-video overflow-hidden rounded-lg border bg-[#0b1324] p-0 transition ${
                          active
                            ? 'border-[#54f7ec] ring-2 ring-[#54f7ec]/40'
                            : 'border-white/15 opacity-80 hover:opacity-100'
                        }`}
                        title={`Frame ${scene.sceneNumber}: ${scene.title}`}
                      >
                        {scene.imageDataUrl ? (
                          <img
                            src={scene.imageDataUrl}
                            alt={scene.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="grid h-full w-full place-items-center text-[10px] text-[#8fb2c9]">
                            {st === 'rendering' ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#54f7ec]" />
                            ) : st === 'error' ? (
                              <AlertTriangle className="h-3.5 w-3.5 text-[#ff7da5]" />
                            ) : (
                              <span>#{scene.sceneNumber}</span>
                            )}
                          </div>
                        )}
                        <span className="absolute right-1 bottom-0.5 rounded bg-black/70 px-1 font-mono text-[8px] font-bold text-white">
                          {scene.sceneNumber}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Transport Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0b1322]/90 px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      className="btn !px-2 !py-1.5"
                      onClick={() => {
                        setSceneProgress(0);
                        setActiveSceneIdx(
                          (i) => (i - 1 + project.scenes.length) % project.scenes.length
                        );
                      }}
                      aria-label="Previous frame"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className="btn primary inline-flex items-center gap-1.5 !px-3.5 !py-1.5"
                      disabled={readyFrameCount === 0}
                      onClick={() => setPlaying((p) => !p)}
                    >
                      {playing ? (
                        <>
                          <Pause className="h-3.5 w-3.5" />
                          Pause
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 fill-current" />
                          Play Video
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      className="btn !px-2 !py-1.5"
                      onClick={() => {
                        setSceneProgress(0);
                        setActiveSceneIdx((i) => (i + 1) % project.scenes.length);
                      }}
                      aria-label="Next frame"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      className={`btn inline-flex items-center gap-1 !px-2.5 !py-1.5 !text-[10px] ${
                        voiceEnabled ? '!border-[#9b76ff]/60 !text-[#d7ccff]' : ''
                      }`}
                      onClick={() => setVoiceEnabled((v) => !v)}
                      title="Toggle spoken voiceover during preview"
                    >
                      {voiceEnabled ? (
                        <Volume2 className="h-3.5 w-3.5" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5" />
                      )}
                      {voiceEnabled ? 'Voice On' : 'Voice Off'}
                    </button>

                    <button
                      type="button"
                      className={`btn inline-flex items-center gap-1 !px-2.5 !py-1.5 !text-[10px] ${
                        showCaptions ? '!border-[#54f7ec]/50 !text-[#8ef6ef]' : ''
                      }`}
                      onClick={() => setShowCaptions((c) => !c)}
                      title="Toggle subtitle captions"
                    >
                      <Captions className="h-3.5 w-3.5" />
                      {showCaptions ? 'Captions On' : 'Captions Off'}
                    </button>

                    {!busy && readyFrameCount < project.scenes.length && (
                      <button
                        type="button"
                        className="btn inline-flex items-center gap-1 !border-[#9b76ff]/60 !px-2.5 !py-1.5 !text-[10px] !text-[#d7ccff]"
                        onClick={() => void handleRenderMissingFrames()}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Render Missing ({project.scenes.length - readyFrameCount})
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="image-placeholder">
                <div className="grid h-12 w-12 place-items-center rounded-2xl border border-[#54f7ec]/35 bg-[#112636] text-[#8ef6ef]">
                  <Video className="h-6 w-6" />
                </div>
                <strong>Your AI frame video will play here</strong>
                <span>
                  Describe a video idea and click <b>Generate Frame Video</b> — PS6 AI will generate
                  real visual image frames, animate them smoothly, and let you export a{' '}
                  <code>.webm</code> video file.
                </span>
              </div>
            )}
          </div>

          {project && (
            <div className="image-result-actions flex-wrap items-center !justify-between">
              <span className="max-w-[200px] truncate text-xs font-semibold text-white">
                {project.title}
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn primary inline-flex items-center gap-1.5"
                  disabled={exporting || readyFrameCount === 0}
                  onClick={() => void handleExportVideo()}
                >
                  {exporting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Exporting {exportPct}%…
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5" />
                      Download Video (.webm)
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="btn inline-flex items-center gap-1.5"
                  onClick={async () => {
                    const ok = await copyToClipboard(projectToMarkdown(project));
                    if (ok) markCopied('script', 'Script copied.');
                  }}
                >
                  {copiedKey === 'script' ? (
                    <Check className="h-3.5 w-3.5 text-[#5fe0b4]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copy Script
                </button>
                <button
                  type="button"
                  className="btn inline-flex items-center gap-1.5"
                  disabled={savedCurrent}
                  onClick={handleSaveProject}
                >
                  {savedCurrent ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Saved
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      Save
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Individual Frame Cards */}
      {project && project.scenes.length > 0 && (
        <div className="mt-6">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="m-0 text-base font-bold text-white">Generated Frames</h2>
              <p className="m-0 mt-0.5 text-xs text-[var(--muted)]">
                Click any frame to jump to it in the player, or regenerate individual frames.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {project.scenes.map((scene, idx) => {
              const st = frameStatus[scene.sceneNumber];
              const isSelected = idx === activeSceneIdx;
              return (
                <article
                  key={`${project.id}-f-${scene.sceneNumber}`}
                  onClick={() => {
                    setActiveSceneIdx(idx);
                    setSceneProgress(0);
                  }}
                  className={`flex cursor-pointer flex-col overflow-hidden rounded-2xl border transition ${
                    isSelected
                      ? 'border-[#54f7ec]/65 bg-[#102436]/90 shadow-[0_0_24px_rgba(84,247,236,0.12)]'
                      : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                  }`}
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-[#070c18]">
                    {scene.imageDataUrl ? (
                      <img
                        src={scene.imageDataUrl}
                        alt={scene.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-3 text-center text-[11px] text-[#8eb3c7]">
                        {st?.state === 'rendering' ? (
                          <>
                            <Loader2 className="h-5 w-5 animate-spin text-[#54f7ec]" />
                            <span>{st.message || 'Rendering…'}</span>
                          </>
                        ) : st?.state === 'error' ? (
                          <>
                            <AlertTriangle className="h-5 w-5 text-[#ff7da5]" />
                            <span className="line-clamp-2 text-[10px] text-[#f4b7c8]">
                              {st.message}
                            </span>
                          </>
                        ) : (
                          <>
                            <ImageIcon className="h-5 w-5 opacity-50" />
                            <span>Pending frame</span>
                          </>
                        )}
                      </div>
                    )}
                    <span className="absolute top-2 left-2 rounded-md bg-black/65 px-2 py-0.5 font-mono text-[9px] font-bold text-[#8ef6ef] backdrop-blur">
                      Frame {scene.sceneNumber} · {scene.timeRange}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-3.5">
                    <strong className="mb-1 text-xs text-white">{scene.title}</strong>
                    <p className="m-0 mb-2 line-clamp-2 text-[11px] leading-relaxed text-[#b9d2e0]">
                      {scene.visualPrompt}
                    </p>
                    {scene.voiceover && (
                      <p className="m-0 mb-3 line-clamp-2 text-[10px] italic text-[#dfd3ff]">
                        &ldquo;{scene.voiceover}&rdquo;
                      </p>
                    )}

                    <div
                      className="mt-auto flex flex-wrap gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="btn inline-flex items-center gap-1 !px-2.5 !py-1 !text-[10px]"
                        disabled={busy || st?.state === 'rendering'}
                        onClick={() => void handleRenderSingleFrame(scene)}
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${st?.state === 'rendering' ? 'animate-spin' : ''}`}
                        />
                        {scene.imageDataUrl ? 'Regenerate' : 'Render Frame'}
                      </button>
                      <button
                        type="button"
                        className="btn inline-flex items-center gap-1 !px-2.5 !py-1 !text-[10px]"
                        onClick={() => onSendToImageStudio(scene.visualPrompt)}
                      >
                        <ImageIcon className="h-3 w-3 text-[#54f7ec]" />
                        Edit in Image Studio
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Saved Video Projects */}
      <div className="image-gallery-head mt-8">
        <div>
          <h2>Saved Video Projects</h2>
          <p>Stored locally in this browser ({savedProjects.length}).</p>
        </div>
      </div>

      {savedProjects.length === 0 ? (
        <div className="image-gallery-empty">
          No saved video projects yet. Generate a frame video and click Save.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {savedProjects.map((item) => {
            const thumb = item.scenes.find((s) => s.imageDataUrl)?.imageDataUrl;
            const count = item.scenes.filter((s) => s.imageDataUrl).length;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]"
              >
                {thumb && (
                  <img
                    src={thumb}
                    alt={item.title}
                    className="aspect-video w-full object-cover"
                    loading="lazy"
                  />
                )}
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <strong className="block truncate text-xs text-white">{item.title}</strong>
                    <p className="m-0 mt-1 line-clamp-2 text-[11px] text-[var(--muted)]">
                      {item.prompt}
                    </p>
                    <div className="mt-2 font-mono text-[9px] text-[#8ea5b5]">
                      {count}/{item.scenes.length} frames · {item.ratio} · {item.style}
                    </div>
                  </div>
                  <div className="mt-3 flex gap-1.5">
                    <button
                      type="button"
                      className="btn flex-1 !py-1.5 !text-[11px]"
                      onClick={() => {
                        setProject(item);
                        setActiveSceneIdx(0);
                        setSceneProgress(0);
                        setPlaying(count > 0);
                        setSavedCurrent(true);
                        setErrorMsg(null);
                        setFrameStatus({});
                      }}
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      className="btn !border-[#6e3d50] !px-2.5 hover:!border-[#ff5c8a]"
                      onClick={() => handleDeleteProject(item.id)}
                      aria-label="Delete saved video project"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
