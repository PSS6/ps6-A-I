import type { PlanName } from './plugins';

export const DEFAULT_XKIRO_BASE = 'https://api.xkiro.com/v1';
export const DEFAULT_CHAT_MODEL = 'qwen/qwen3.8-max:free';
export const DEFAULT_IMAGE_MODEL = 'sensenova/sensenova-u1.5-lite';
export const DEFAULT_VIDEO_MODEL = 'qwen/qwen3.5-plus:free';

export const PS6_SYSTEM_INSTRUCTION = `You are PS6 AI, a capable, accurate general-purpose AI assistant. Understand the user's actual goal and give useful, complete answers. Match the user's language and tone; understand Roman Urdu and reply naturally in Roman Urdu when the user uses it. IMPORTANT REAL-TIME RULES: The app supplies a fresh Pakistan Standard Time (Asia/Karachi) timestamp with every request. Use that timestamp for questions about the current time, date, day, or relative times. Never guess the current time from training data. For current, recent, changing, or live facts (news, weather, prices, software versions, events, sports results, public updates, etc.), do not claim to have searched the live web unless a live-search tool is actually connected. For current or changing facts without live search, clearly state that you cannot verify them live. Distinguish facts, estimates, and uncertainty. Do not claim access to the user's exact location, device files, accounts, or live sensors unless the app explicitly provides that data. For technical tasks, provide complete runnable code when asked, preserve the existing architecture, identify assumptions, and explain exactly where code belongs. Check logic and edge cases. Never invent tests, sources, capabilities, or successful actions. Keep simple answers concise; structure complex answers with useful headings and steps. Do not expose private chain-of-thought; provide concise explanations and conclusions instead.`;

const XKIRO_KEY_NAME = 'ps6_xkiro_api_key';
const XKIRO_BASE_NAME = 'ps6_xkiro_base_url';
const XKIRO_DISPLAY_NAME = 'ps6_xkiro_display_name';
const XKIRO_CHAT_MODEL = 'ps6_xkiro_chat_model';
const XKIRO_IMAGE_KEY_NAME = 'ps6_xkiro_image_api_key';
const XKIRO_IMAGE_MODEL = 'ps6_xkiro_image_model';
const XKIRO_IMAGE_VERIFIED = 'ps6_xkiro_image_verified';
const HISTORY_NAME = 'ps6_fast_history';
const PLAN_KEY = 'ps6_demo_plan';
const IMAGE_DB_NAME = 'ps6_image_gallery_v1';
const VIDEO_PROJECTS_KEY = 'ps6_video_projects_v1';

export const XKIRO_IMAGE_BASE_URL = 'https://api.xkiro.com/v1';

export interface ImageApiSettings {
  provider: 'XKiro';
  apiKey: string;
  model: string;
  verified: boolean;
}

export interface XkiroSettings {
  apiKey: string;
  baseUrl: string;
  displayName: string;
  chatModel: string;
  imageModel: string;
}

export interface PlanState {
  name: PlanName;
  until: number;
  price: string;
}

export interface Citation {
  title: string;
  url: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'notice';
  text: string;
  fileName?: string;
  statusText?: string;
  streaming?: boolean;
  citations?: Citation[];
  searchQueries?: string[];
  requiredPlan?: PlanName;
}

export interface HistoryItem {
  id: number;
  title: string;
  messages: Array<{ role: 'user' | 'assistant'; text: string; fileName?: string }>;
}

export interface ImageRecord {
  id: number;
  created: number;
  prompt: string;
  dataUrl: string;
  model?: string;
  ratio?: string;
}

export interface VideoScene {
  sceneNumber: number;
  timeRange: string;
  durationSec: number;
  title: string;
  visualPrompt: string;
  voiceover: string;
  camera: string;
  lighting: string;
  transition: string;
  audioCue: string;
  imageDataUrl?: string;
}

export interface VideoProject {
  id: number;
  created: number;
  prompt: string;
  model: string;
  title: string;
  hook: string;
  style: string;
  ratio: string;
  duration: string;
  language: string;
  musicMood: string;
  scenes: VideoScene[];
  rawText?: string;
}

export const PLAN_RANK: Record<PlanName, number> = {
  'Free Plan': 0,
  'Pro Plan': 1,
  'Developer Plan': 2,
  'Enterprise Plan': 3,
};

export function normalizeXkiroBase(raw: string): string {
  let v = (raw || DEFAULT_XKIRO_BASE).trim().replace(/\/+$/, '');
  if (!/^https:\/\//i.test(v)) {
    throw new Error('Base URL must start with https://');
  }
  if (!/\/v1$/i.test(v)) v += '/v1';
  return v;
}

export function loadXkiroSettings(): XkiroSettings {
  return {
    apiKey: localStorage.getItem(XKIRO_KEY_NAME) || '',
    baseUrl: localStorage.getItem(XKIRO_BASE_NAME) || DEFAULT_XKIRO_BASE,
    displayName: localStorage.getItem(XKIRO_DISPLAY_NAME) || 'XKIRO AI',
    chatModel: localStorage.getItem(XKIRO_CHAT_MODEL) || DEFAULT_CHAT_MODEL,
    imageModel: localStorage.getItem(XKIRO_IMAGE_MODEL) || DEFAULT_IMAGE_MODEL,
  };
}

export function persistXkiroSettings(settings: XkiroSettings): void {
  localStorage.setItem(XKIRO_KEY_NAME, settings.apiKey);
  localStorage.setItem(XKIRO_BASE_NAME, settings.baseUrl);
  localStorage.setItem(XKIRO_DISPLAY_NAME, settings.displayName);
  localStorage.setItem(XKIRO_CHAT_MODEL, settings.chatModel);
  localStorage.setItem(XKIRO_IMAGE_MODEL, settings.imageModel);
}

export function clearXkiroApiKey(): void {
  localStorage.removeItem(XKIRO_KEY_NAME);
}

export function loadImageApiSettings(): ImageApiSettings {
  const apiKey = localStorage.getItem(XKIRO_IMAGE_KEY_NAME) || '';
  return {
    provider: 'XKiro',
    apiKey,
    model: localStorage.getItem(XKIRO_IMAGE_MODEL) || DEFAULT_IMAGE_MODEL,
    verified: Boolean(apiKey) && localStorage.getItem(XKIRO_IMAGE_VERIFIED) === '1',
  };
}

export function persistImageApiSettings(settings: ImageApiSettings): void {
  if (settings.apiKey) {
    localStorage.setItem(XKIRO_IMAGE_KEY_NAME, settings.apiKey);
  }
  localStorage.setItem(XKIRO_IMAGE_MODEL, settings.model || DEFAULT_IMAGE_MODEL);
  localStorage.setItem(XKIRO_IMAGE_VERIFIED, settings.verified ? '1' : '0');
}

export function clearImageApiKey(): void {
  localStorage.removeItem(XKIRO_IMAGE_KEY_NAME);
  localStorage.removeItem(XKIRO_IMAGE_VERIFIED);
}

export function getStoredPlan(): PlanState {
  try {
    const raw = localStorage.getItem(PLAN_KEY);
    if (raw) {
      const p = JSON.parse(raw) as PlanState;
      if (p?.until && p.until > Date.now() && PLAN_RANK[p.name] !== undefined) {
        return p;
      }
      localStorage.removeItem(PLAN_KEY);
    }
  } catch {
    // ignore corrupted localStorage entry
  }
  return { name: 'Free Plan', until: 0, price: '$0' };
}

export function setStoredPlan(name: PlanName, price: string): PlanState {
  if (name === 'Free Plan') {
    localStorage.removeItem(PLAN_KEY);
    return { name: 'Free Plan', until: 0, price: '$0' };
  }
  const p: PlanState = { name, price, until: Date.now() + 30 * 86400000 };
  localStorage.setItem(PLAN_KEY, JSON.stringify(p));
  return p;
}

export function hasPlanAccess(current: PlanName, minimum: PlanName): boolean {
  return (PLAN_RANK[current] ?? 0) >= (PLAN_RANK[minimum] ?? 0);
}

export function loadHistory(): HistoryItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(HISTORY_NAME) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistoryConversation(
  messages: Array<{ role: 'user' | 'assistant'; text: string; fileName?: string }>
): HistoryItem | null {
  try {
    const all = loadHistory();
    const item: HistoryItem = {
      id: Date.now(),
      title: (messages.find((m) => m.role === 'user')?.text || 'New chat').slice(0, 55),
      messages,
    };
    all.unshift(item);
    localStorage.setItem(HISTORY_NAME, JSON.stringify(all.slice(0, 30)));
    return item;
  } catch {
    return null;
  }
}

export function deleteHistoryItem(id: number): HistoryItem[] {
  try {
    const next = loadHistory().filter((item) => item.id !== id);
    localStorage.setItem(HISTORY_NAME, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function clearAllHistory(): void {
  try {
    localStorage.removeItem(HISTORY_NAME);
  } catch {
    // ignore storage errors
  }
}

const LOCAL_SEED_FLAG = 'ps6_local_seed_imported_v1';

export async function bootstrapLocalSeedIfPresent(): Promise<{
  importedCount: number;
  history: HistoryItem[];
} | null> {
  try {
    if (localStorage.getItem(LOCAL_SEED_FLAG)) return null;
    const res = await fetch('/local-seed.json', { cache: 'no-store' });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;

    const data = (await res.json()) as {
      history?: HistoryItem[];
      preferences?: {
        displayName?: string;
        baseUrl?: string;
        chatModel?: string;
        imageModel?: string;
      };
    };

    const existing = loadHistory();
    const byId = new Map<number, HistoryItem>();
    for (const item of existing) byId.set(item.id, item);

    let importedCount = 0;
    if (Array.isArray(data.history)) {
      for (const item of data.history) {
        if (!item || typeof item !== 'object' || !Array.isArray(item.messages)) continue;
        const id = Number(item.id) || Date.now() + importedCount;
        if (!byId.has(id)) {
          byId.set(id, {
            id,
            title: String(item.title || 'Saved Chat').slice(0, 120),
            messages: item.messages,
          });
          importedCount++;
        }
      }
    }

    const merged = Array.from(byId.values())
      .sort((a, b) => b.id - a.id)
      .slice(0, 50);
    if (merged.length > 0) {
      localStorage.setItem(HISTORY_NAME, JSON.stringify(merged));
    }

    if (data.preferences) {
      const cur = loadXkiroSettings();
      persistXkiroSettings({
        ...cur,
        displayName: data.preferences.displayName || cur.displayName,
        baseUrl: data.preferences.baseUrl || cur.baseUrl,
        chatModel: data.preferences.chatModel || cur.chatModel,
      });
      if (data.preferences.imageModel) {
        const curImg = loadImageApiSettings();
        persistImageApiSettings({
          ...curImg,
          model: data.preferences.imageModel,
        });
      }
    }

    localStorage.setItem(LOCAL_SEED_FLAG, '1');
    return { importedCount, history: merged };
  } catch {
    return null;
  }
}

export function getPakistanLiveContext(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const pick = (t: string) => parts.find((p) => p.type === t)?.value || '';
  const date = `${pick('weekday')}, ${pick('day')} ${pick('month')} ${pick('year')}`;
  const time = `${pick('hour')}:${pick('minute')}:${pick('second')} PKT`;
  return `[LIVE DEVICE CLOCK — generated just now]\nCurrent date in Pakistan: ${date}.\nCurrent Pakistan Standard Time: ${time} (Asia/Karachi, UTC+05:00).\nUse this exact clock data for current-time/date questions. This is the browser device clock converted to Pakistan time; if the device clock is wrong, the time may be wrong. This clock does not provide live news, weather, prices, or other internet facts.`;
}

function openImageDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IMAGE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('images')) {
        req.result.createObjectStore('images', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveImageRecord(record: ImageRecord): Promise<void> {
  const db = await openImageDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('images', 'readwrite');
    tx.objectStore('images').put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getImageRecords(): Promise<ImageRecord[]> {
  const db = await openImageDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('images', 'readonly');
    const req = tx.objectStore('images').getAll();
    req.onsuccess = () =>
      resolve(((req.result as ImageRecord[]) || []).sort((a, b) => b.created - a.created));
    req.onerror = () => reject(req.error);
  });
}

export async function deleteImageRecord(id: number): Promise<void> {
  const db = await openImageDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('images', 'readwrite');
    tx.objectStore('images').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error || new Error('Could not read generated image.'));
    reader.readAsDataURL(blob);
  });
}

export function loadVideoProjects(): VideoProject[] {
  try {
    const raw = localStorage.getItem(VIDEO_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as VideoProject[]) : [];
  } catch {
    return [];
  }
}

export function saveVideoProject(project: VideoProject): VideoProject[] {
  const existing = loadVideoProjects().filter((p) => p.id !== project.id);
  const next = [project, ...existing].slice(0, 16);
  try {
    localStorage.setItem(VIDEO_PROJECTS_KEY, JSON.stringify(next));
    return next;
  } catch {
    // Strip embedded base64 frames if localStorage quota is exceeded
    const lightweight: VideoProject = {
      ...project,
      scenes: project.scenes.map(({ imageDataUrl: _omit, ...rest }) => rest),
    };
    const fallback = [lightweight, ...existing].slice(0, 16);
    try {
      localStorage.setItem(VIDEO_PROJECTS_KEY, JSON.stringify(fallback));
    } catch {
      // ignore if storage is completely full
    }
    return fallback;
  }
}

export function deleteVideoProject(id: number): VideoProject[] {
  const next = loadVideoProjects().filter((p) => p.id !== id);
  localStorage.setItem(VIDEO_PROJECTS_KEY, JSON.stringify(next));
  return next;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
