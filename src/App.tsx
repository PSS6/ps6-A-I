/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Clock,
  Cloud,
  Code2,
  Command,
  Crown,
  Film,
  FolderKanban,
  HardDriveDownload,
  Image as ImageIcon,
  LogIn,
  LogOut,
  MessageSquareText,
  Plus,
  Puzzle,
  Search,
  Settings,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ChatPage } from './components/ChatPage';
import { CodeStudioPage, type EditorCode, type EditorLang } from './components/CodeStudioPage';
import { ImageStudioPage } from './components/ImageStudioPage';
import { LocalUseModal } from './components/LocalUseModal';
import { LoginModal } from './components/LoginModal';
import { WelcomeSequence } from './components/WelcomeSequence';
import { PluginsPage } from './components/PluginsPage';
import { PricingPage } from './components/PricingPage';
import { SettingsPage } from './components/SettingsPage';
import { VideoStudioPage } from './components/VideoStudioPage';
import { ConfirmDialog, ToastContainer, type ToastItem } from './components/Toast';
import { PS6Logo } from './components/PS6Logo';
import { SpotlightBackdrop } from './components/SpotlightBackdrop';
import {
  clearCloudHistory,
  deleteCloudConversation,
  loadCloudHistory,
  logoutUser,
  saveCloudConversation,
  subscribeAuth,
} from './lib/firebase';
import type { PlanName } from './lib/plugins';
import {
  attachGlobalUiSounds,
  isSoundEnabled,
  playDeletePop,
  playSelectTakk,
  setSoundEnabled,
} from './lib/sound';
import {
  bootstrapLocalSeedIfPresent,
  clearAllHistory,
  clearImageApiKey,
  clearXkiroApiKey,
  deleteHistoryItem,
  getStoredPlan,
  hasPlanAccess,
  loadHistory,
  loadImageApiSettings,
  loadXkiroSettings,
  persistImageApiSettings,
  persistXkiroSettings,
  setStoredPlan,
  type ChatMessage,
  type HistoryItem,
  type ImageApiSettings,
  type PlanState,
  type XkiroSettings,
} from './lib/storage';

type PageId =
  | 'chat'
  | 'history'
  | 'projects'
  | 'plugins'
  | 'pricing'
  | 'images'
  | 'video'
  | 'code'
  | 'settings';

const NAV_SECTIONS: Array<{
  label: string;
  items: Array<{ id: PageId; label: string; icon: typeof MessageSquareText }>;
}> = [
  {
    label: 'Workspace',
    items: [
      { id: 'chat', label: 'AI Chat', icon: MessageSquareText },
      { id: 'history', label: 'History', icon: Clock },
      { id: 'projects', label: 'Projects', icon: FolderKanban },
      { id: 'plugins', label: 'Plugins', icon: Puzzle },
      { id: 'pricing', label: 'Pricing Plans', icon: Crown },
    ],
  },
  {
    label: 'Create',
    items: [
      { id: 'images', label: 'Image Studio', icon: ImageIcon },
      { id: 'video', label: 'Video Studio', icon: Film },
      { id: 'code', label: 'Code Studio', icon: Code2 },
    ],
  },
  {
    label: 'System',
    items: [{ id: 'settings', label: 'Settings', icon: Settings }],
  },
];

const PAGE_META: Record<PageId, { title: string; icon: typeof MessageSquareText }> = {
  chat: { title: 'AI Chat', icon: MessageSquareText },
  history: { title: 'History', icon: Clock },
  projects: { title: 'Projects', icon: FolderKanban },
  plugins: { title: 'Plugins', icon: Puzzle },
  pricing: { title: 'Pricing Plans', icon: Crown },
  images: { title: 'Image Studio', icon: ImageIcon },
  video: { title: 'Video Studio', icon: Film },
  code: { title: 'Code Studio', icon: Code2 },
  settings: { title: 'Settings', icon: Settings },
};

function buildPreviewHtml(lang: string, code: string): string {
  if (lang === 'html' || lang === 'htm') {
    return code;
  }
  if (lang === 'css') {
    return `<!doctype html><html><head><meta charset="utf-8"><style>${code}</style></head><body><main><h1>CSS Live Preview</h1><p>Your CSS is active in this preview.</p><button>Sample Button</button></main></body></html>`;
  }
  const safe = code.replace(/<\/script/gi, '<\\/script');
  const script =
    '<scr' +
    'ipt>const out=document.getElementById("output");const log=console.log;console.log=(...args)=>{out.textContent+=args.join(" ")+"\\n";log(...args)};try{' +
    safe +
    '}catch(e){out.textContent+="Error: "+e.message}</scr' +
    'ipt>';
  return `<!doctype html><html><head><meta charset="utf-8"></head><body><h2>JavaScript Preview</h2><pre id="output"></pre>${script}</body></html>`;
}

function mergeHistoryLists(cloud: HistoryItem[], local: HistoryItem[]): HistoryItem[] {
  const byId = new Map<number, HistoryItem>();
  for (const item of local) {
    byId.set(item.id, item);
  }
  for (const item of cloud) {
    byId.set(item.id, item);
  }
  return Array.from(byId.values())
    .sort((a, b) => b.id - a.id)
    .slice(0, 50);
}

const LOGIN_DISMISSED_KEY = 'ps6_login_dismissed_v1';

export default function App() {
  const [page, setPage] = useState<PageId>('chat');
  const [settings, setSettings] = useState<XkiroSettings>(() => loadXkiroSettings());
  const [hasServerKey, setHasServerKey] = useState(false);
  const [imageSettings, setImageSettings] = useState<ImageApiSettings>(() =>
    loadImageApiSettings()
  );
  const [hasServerImageKey, setHasServerImageKey] = useState(false);
  const [pendingImagePrompt, setPendingImagePrompt] = useState<string | undefined>(undefined);
  const [plan, setPlan] = useState<PlanState>(() => getStoredPlan());
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [pktTime, setPktTime] = useState('');
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [user, setUser] = useState<User | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [localExportOpen, setLocalExportOpen] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [welcomeIntro, setWelcomeIntro] = useState<{ open: boolean; userName?: string; toast?: string }>({
    open: false,
  });

  useEffect(() => attachGlobalUiSounds(), []);

  useEffect(() => {
    void bootstrapLocalSeedIfPresent().then((seeded) => {
      if (!seeded) return;
      setSettings(loadXkiroSettings());
      setImageSettings(loadImageApiSettings());
      if (seeded.history.length > 0) {
        setHistoryItems(seeded.history);
      }
    });
  }, []);

  useEffect(() => {
    let promptTimer: number | undefined;
    const unsub = subscribeAuth((nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        setLoginOpen(false);
        setCloudSyncing(true);
        const local = loadHistory();
        void loadCloudHistory(nextUser.uid)
          .then((cloud) => setHistoryItems(mergeHistoryLists(cloud, local)))
          .catch(() => setHistoryItems(local))
          .finally(() => setCloudSyncing(false));
      } else {
        setHistoryItems(loadHistory());
        try {
          if (!sessionStorage.getItem(LOGIN_DISMISSED_KEY)) {
            promptTimer = window.setTimeout(() => setLoginOpen(true), 380);
          }
        } catch {
          // ignore sessionStorage restrictions
        }
      }
    });
    return () => {
      if (promptTimer) window.clearTimeout(promptTimer);
      unsub();
    };
  }, []);

  useEffect(() => {
    const updateClock = () => {
      try {
        setPktTime(
          new Intl.DateTimeFormat('en-US', {
            timeZone: 'Asia/Karachi',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          }).format(new Date())
        );
      } catch {
        setPktTime('');
      }
    };
    updateClock();
    const id = window.setInterval(updateClock, 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
        setCmdQuery('');
      } else if (e.key === 'Escape' && cmdOpen) {
        setCmdOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cmdOpen]);

  useEffect(() => {
    fetch('/api/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { hasServerKey?: boolean; hasServerImageKey?: boolean } | null) => {
        if (data?.hasServerKey) setHasServerKey(true);
        if (data?.hasServerImageKey) setHasServerImageKey(true);
      })
      .catch(() => {
        // ignore if config endpoint is unavailable
      });
  }, []);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>(() => loadHistory());

  const [editorLang, setEditorLang] = useState<EditorLang>('html');
  const [editorCode, setEditorCode] = useState<EditorCode>({ html: '', css: '', js: '' });
  const [studioRunTick, setStudioRunTick] = useState(0);

  const [previewDoc, setPreviewDoc] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<{
    message: string;
    action: () => void;
  } | null>(null);

  const notify = useCallback((message: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const handleFinishWelcome = useCallback(() => {
    setWelcomeIntro((prev) => {
      if (prev.toast) {
        window.setTimeout(() => notify(prev.toast as string), 120);
      }
      return { open: false };
    });
  }, [notify]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const askConfirm = useCallback((message: string, action: () => void) => {
    setConfirmState({ message, action });
  }, []);

  const showPlanLock = useCallback(
    (minimum: PlanName, feature: string) => {
      notify(
        `${feature} requires ${minimum}. Select the plan on Pricing Plans to unlock it.`
      );
      setPage('pricing');
    },
    [notify]
  );

  const showPage = useCallback(
    (next: string) => {
      const target = next as PageId;
      if (
        target === 'images' &&
        imageSettings.model === 'openai/gpt-image-2.5' &&
        !hasPlanAccess(plan.name, 'Pro Plan')
      ) {
        showPlanLock('Pro Plan', 'GPT Image 2.5 generation');
        return;
      }
      if (target === 'history') {
        const local = loadHistory();
        if (user) {
          setCloudSyncing(true);
          void loadCloudHistory(user.uid)
            .then((cloud) => setHistoryItems(mergeHistoryLists(cloud, local)))
            .catch(() => setHistoryItems(local))
            .finally(() => setCloudSyncing(false));
        } else {
          setHistoryItems(local);
        }
      }
      setPage(target);
    },
    [plan.name, imageSettings.model, showPlanLock, user]
  );

  const handleNewChat = () => {
    setMessages([]);
    setPage('chat');
  };

  const handleSelectPlan = (name: PlanName, price: string) => {
    const updated = setStoredPlan(name, price);
    setPlan(updated);
    if (name === 'Free Plan') {
      notify('Free Plan selected. Paid features are now locked.');
    } else {
      notify(
        `${name} demo activated for 30 days. No payment was taken; this does not create a real subscription.`
      );
    }
  };

  const handleSaveSettings = (next: XkiroSettings, showNotice = true) => {
    persistXkiroSettings(next);
    setSettings(next);
    if (showNotice) notify('Chat API settings saved.');
  };

  const handleRemoveKey = () => {
    clearXkiroApiKey();
    setSettings((prev) => ({ ...prev, apiKey: '' }));
  };

  const handleSaveImageSettings = (next: ImageApiSettings, showNotice = true) => {
    persistImageApiSettings(next);
    setImageSettings(next);
    if (showNotice) notify('XKiro Image Generation API settings saved.');
  };

  const handleRemoveImageKey = () => {
    clearImageApiKey();
    setImageSettings((prev) => ({ ...prev, apiKey: '', verified: false }));
  };

  const handleImageModelChange = (model: string) => {
    if (model === 'openai/gpt-image-2.5' && !hasPlanAccess(plan.name, 'Pro Plan')) {
      showPlanLock('Pro Plan', 'GPT Image 2.5 generation');
      return;
    }
    const next: ImageApiSettings = { ...imageSettings, model };
    setImageSettings(next);
    persistImageApiSettings(next);
  };

  const handlePreviewCode = (lang: string, code: string) => {
    setPreviewDoc(buildPreviewHtml(lang, code));
  };

  const handleOpenInStudio = (lang: string, code: string) => {
    if (lang === 'html' || lang === 'htm') {
      setEditorLang('html');
      setEditorCode((prev) => ({ ...prev, html: code }));
    } else if (lang === 'css') {
      setEditorLang('css');
      setEditorCode((prev) => ({ ...prev, css: code }));
    } else {
      setEditorLang('js');
      setEditorCode((prev) => ({ ...prev, js: code }));
    }
    setStudioRunTick((t) => t + 1);
    setPage('code');
  };

  const handleOpenHistoryItem = (item: HistoryItem) => {
    const restored: ChatMessage[] = (item.messages || []).map((m, idx) => ({
      id: `hist-${item.id}-${idx}`,
      role: m.role,
      text: m.text,
      fileName: m.fileName,
    }));
    setMessages(restored);
    setPage('chat');
  };

  const handleConversationSaved = useCallback(
    (item: HistoryItem) => {
      setHistoryItems((prev) => [item, ...prev.filter((x) => x.id !== item.id)].slice(0, 50));
      if (user) {
        void saveCloudConversation(user.uid, item).catch(() => {
          // keep local copy if cloud save fails
        });
      }
    },
    [user]
  );

  const handleDeleteHistoryItem = (item: HistoryItem) => {
    askConfirm(`Delete "${item.title}" from your chat history?`, () => {
      deleteHistoryItem(item.id);
      setHistoryItems((prev) => prev.filter((x) => x.id !== item.id));
      playDeletePop();
      if (user) {
        void deleteCloudConversation(user.uid, item.id).catch(() => {
          notify('Removed locally; could not delete from cloud.');
        });
      }
      notify('Conversation deleted.');
    });
  };

  const handleClearAllHistory = () => {
    askConfirm('Delete all saved conversations from your history? This cannot be undone.', () => {
      clearAllHistory();
      setHistoryItems([]);
      playDeletePop();
      if (user) {
        void clearCloudHistory(user.uid).catch(() => {
          notify('Cleared local history; cloud clear failed.');
        });
      }
      notify('All conversation history cleared.');
    });
  };

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundEnabled(next);
    setSoundOn(next);
    if (next) {
      playSelectTakk();
      notify('UI sounds on (hover tik · select takk).');
    } else {
      notify('UI sounds muted.');
    }
  };

  const handleDismissLogin = () => {
    try {
      sessionStorage.setItem(LOGIN_DISMISSED_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setLoginOpen(false);
  };

  const handleLogout = () => {
    askConfirm('Sign out of your PS6 AI account?', () => {
      void logoutUser()
        .then(() => {
          notify('Signed out. Local workspace remains available.');
        })
        .catch(() => {
          notify('Could not sign out. Please try again.');
        });
    });
  };

  const userDisplayName =
    user?.displayName || user?.email?.split('@')[0] || 'PS6 Member';
  const userInitial = userDisplayName.charAt(0).toUpperCase() || 'P';

  const statusText = settings.apiKey
    ? `${settings.displayName || 'XKIRO AI'} · Key saved`
    : hasServerKey
      ? `${settings.displayName || 'XKIRO AI'} · Connected`
      : 'Chat API not connected';

  const ActiveHeaderIcon = PAGE_META[page].icon;

  const allCommands = [
    { id: 'new-chat', label: 'Start New Chat', hint: 'Clear thread', icon: Plus, run: () => handleNewChat() },
    {
      id: 'local-use',
      label: 'Local Use — Download Full ZIP',
      hint: 'Offline / LAN',
      icon: HardDriveDownload,
      run: () => setLocalExportOpen(true),
    },
    {
      id: 'toggle-sound',
      label: soundOn ? 'Mute UI Sounds (tik / takk)' : 'Enable UI Sounds (tik / takk)',
      hint: 'Audio',
      icon: soundOn ? VolumeX : Volume2,
      run: () => handleToggleSound(),
    },
    user
      ? { id: 'logout', label: 'Sign Out', hint: userDisplayName, icon: LogOut, run: () => handleLogout() }
      : { id: 'login', label: 'Sign In / Create Account', hint: 'Cloud Sync', icon: LogIn, run: () => setLoginOpen(true) },
    ...NAV_SECTIONS.flatMap((s) =>
      s.items.map((item) => ({
        id: item.id,
        label: item.label,
        hint: s.label,
        icon: item.icon,
        run: () => showPage(item.id),
      }))
    ),
  ].filter((c) => c.label.toLowerCase().includes(cmdQuery.trim().toLowerCase()));

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        className="app"
        initial={false}
        animate={
          welcomeIntro.open
            ? { scale: 0.965, opacity: 0.3, filter: 'blur(8px)' }
            : { scale: 1, opacity: 1, filter: 'blur(0px)' }
        }
        transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* Interactive cursor spotlight + architectural dot grid + aurora orbs */}
        <SpotlightBackdrop />

        <aside className="sidebar">
          <div className="brand">
            <div className="logo">
              <PS6Logo size={40} animated />
            </div>
            <div>
              <strong className="font-display tracking-wider text-white">PS6 AI</strong>
              <small className="tracking-[0.18em] text-[#70819e]">BEYOND INTELLIGENCE</small>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setCmdOpen(true);
              setCmdQuery('');
            }}
            className="mb-2 flex w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-[#8b95ad] transition hover:border-[#4df3e8]/35 hover:bg-white/[0.06] hover:text-white"
          >
            <span className="inline-flex items-center gap-2">
              <Search className="h-3.5 w-3.5 text-[#5c6b86]" />
              <span>Quick jump…</span>
            </span>
            <kbd className="inline-flex items-center gap-0.5 rounded-md border border-white/10 bg-black/40 px-1.5 py-0.5 font-mono text-[9px] text-[#9fb0cc]">
              <Command className="h-2.5 w-2.5" />K
            </kbd>
          </button>

          {NAV_SECTIONS.map((section) => (
            <div key={section.label}>
              <div className="nav-label">{section.label}</div>
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = page === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`nav ${isActive ? 'active' : ''}`}
                    onClick={() => showPage(item.id)}
                    title={item.label}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="ps6-nav-active"
                        className="nav-active-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      />
                    )}
                    <Icon className="nav-icon" />
                    <span className="nav-text">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}

          <div className="mt-auto space-y-2 pt-3">
            {user ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.035] p-2.5 backdrop-blur-md">
                <div className="flex min-w-0 items-center gap-2.5">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={userDisplayName}
                      referrerPolicy="no-referrer"
                      className="h-8 w-8 shrink-0 rounded-lg border border-white/15 object-cover"
                    />
                  ) : (
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#4df3e8] via-[#6e7bff] to-[#ff4fa3] font-display text-xs font-bold text-[#070a14]">
                      {userInitial}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-semibold text-white">
                      {userDisplayName}
                    </div>
                    <div className="truncate text-[10px] text-[#7c88a3]">
                      {user.email || 'Cloud synced'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-[#9fb0cc] transition hover:border-[#ff5a92]/45 hover:bg-[#ff5a92]/15 hover:text-[#ff8fb6]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setLoginOpen(true)}
                className="group flex w-full items-center justify-between gap-2 rounded-xl border border-[#4df3e8]/30 bg-gradient-to-r from-[#4df3e8]/12 via-[#6e7bff]/12 to-[#ff4fa3]/12 px-3 py-2.5 text-left transition hover:border-[#4df3e8]/60 hover:from-[#4df3e8]/20 hover:to-[#ff4fa3]/20"
              >
                <span className="flex items-center gap-2">
                  <LogIn className="h-3.5 w-3.5 text-[#4df3e8]" />
                  <span className="text-[11px] font-semibold text-white">Sign In</span>
                </span>
                <span className="text-[10px] text-[#9beee8] transition group-hover:translate-x-0.5">
                  Sync →
                </span>
              </motion.button>
            )}

            <button
              type="button"
              onClick={() => showPage('settings')}
              className="side-status !mt-0 w-full text-left"
            >
              <div className="flex items-center gap-2 font-medium text-[#e7edf8]">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    settings.apiKey || hasServerKey
                      ? 'bg-[#4df3e8] shadow-[0_0_8px_#4df3e8]'
                      : 'bg-[#ff6b9f]'
                  }`}
                />
                <span className="truncate text-[11px]">{statusText}</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] text-[#7c88a3]">
                <span>{plan.name}</span>
                <span className="font-mono text-[#7fdad4]">v6.2</span>
              </div>
            </button>
          </div>
        </aside>

        <main className="main">
          <header className="topbar">
            <AnimatePresence mode="wait" initial={false}>
              <motion.h3
                key={page}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="font-display"
              >
                <ActiveHeaderIcon className="h-4 w-4 text-[#4df3e8]" />
                <span>{PAGE_META[page].title}</span>
              </motion.h3>
            </AnimatePresence>

            <div className="flex items-center gap-2">
              {pktTime && (
                <span className="hidden rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-1 font-mono text-[10px] tabular-nums text-[#8ea1be] md:inline-flex">
                  {pktTime} PKT
                </span>
              )}
              <span className="model-tag hidden xl:inline-flex">
                {settings.chatModel.split('/').pop()}
              </span>
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => setLocalExportOpen(true)}
                title="Download complete PS6 AI project & history as a ZIP for local network use"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#4df3e8]/30 bg-gradient-to-r from-[#4df3e8]/12 via-[#529bff]/10 to-[#ff4fa3]/12 px-2.5 py-1.5 text-[11px] font-semibold text-[#dffcf9] transition hover:border-[#4df3e8]/65 hover:from-[#4df3e8]/22 hover:to-[#ff4fa3]/20 hover:text-white"
              >
                <HardDriveDownload className="h-3.5 w-3.5 text-[#4df3e8]" />
                <span>Local Use</span>
              </motion.button>
              <button
                type="button"
                data-no-sound="true"
                onClick={handleToggleSound}
                title={soundOn ? 'Mute UI sounds (tik / takk)' : 'Enable UI sounds (tik / takk)'}
                aria-label={soundOn ? 'Mute UI sounds' : 'Enable UI sounds'}
                className={`grid h-8 w-8 place-items-center rounded-xl border transition ${
                  soundOn
                    ? 'border-[#4df3e8]/30 bg-[#4df3e8]/10 text-[#4df3e8] hover:border-[#4df3e8]/55 hover:bg-[#4df3e8]/18'
                    : 'border-white/10 bg-white/[0.03] text-[#7c88a3] hover:border-white/20 hover:text-white'
                }`}
              >
                {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              </button>
              {user ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  title={`Signed in as ${user.email || userDisplayName} — click to sign out`}
                  className="hidden items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-[#e7edf8] transition hover:border-[#ff5a92]/40 hover:bg-[#ff5a92]/10 sm:inline-flex"
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={userDisplayName}
                      referrerPolicy="no-referrer"
                      className="h-5 w-5 rounded-md object-cover"
                    />
                  ) : (
                    <span className="grid h-5 w-5 place-items-center rounded-md bg-gradient-to-br from-[#4df3e8] to-[#ff4fa3] text-[10px] font-bold text-[#070a14]">
                      {userInitial}
                    </span>
                  )}
                  <span className="max-w-[92px] truncate">{userDisplayName.split(' ')[0]}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setLoginOpen(true)}
                  className="btn hidden items-center gap-1.5 !px-3 !py-1.5 sm:inline-flex"
                >
                  <LogIn className="h-3.5 w-3.5 text-[#4df3e8]" />
                  <span>Sign In</span>
                </button>
              )}
              <button
                type="button"
                className="btn primary inline-flex items-center gap-1.5 !px-3 !py-1.5"
                onClick={handleNewChat}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Chat</span>
              </button>
            </div>
          </header>

          <div className="content">
            <AnimatePresence mode="wait" initial={false}>
              <motion.section
                key={page}
                className="page"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                {page === 'chat' && (
                  <ChatPage
                    messages={messages}
                    setMessages={setMessages}
                    settings={settings}
                    hasServerKey={hasServerKey}
                    currentPlan={plan.name}
                    onShowPage={showPage}
                    onShowPlanLock={showPlanLock}
                    onPreviewCode={handlePreviewCode}
                    onOpenInStudio={handleOpenInStudio}
                    onConversationSaved={handleConversationSaved}
                    onNotify={notify}
                  />
                )}

                {page === 'history' && (
                  <div className="panel-page">
                    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <h1 className="!mb-0">History</h1>
                          {user && (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-[#4df3e8]/30 bg-[#4df3e8]/10 px-2 py-0.5 text-[10px] font-semibold text-[#7df7ef]">
                              <Cloud className="h-3 w-3" />
                              {cloudSyncing ? 'Syncing…' : 'Cloud synced'}
                            </span>
                          )}
                        </div>
                        <p className="mt-1">
                          {user
                            ? 'Conversations are backed up to your account and available across devices.'
                            : 'Recent conversations saved locally. Sign in to sync your history in the cloud.'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {!user && (
                          <button
                            type="button"
                            className="btn inline-flex items-center gap-1.5"
                            onClick={() => setLoginOpen(true)}
                          >
                            <LogIn className="h-3.5 w-3.5 text-[#4df3e8]" />
                            Sign In to Sync
                          </button>
                        )}
                        {historyItems.length > 0 && (
                          <button
                            type="button"
                            onClick={handleClearAllHistory}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#ff5a92]/35 bg-[#ff5a92]/10 px-3 py-2 text-xs font-semibold text-[#ff95b9] transition hover:border-[#ff5a92]/65 hover:bg-[#ff5a92]/20 hover:text-white"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Clear All
                          </button>
                        )}
                      </div>
                    </div>
                    <div>
                      {historyItems.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center text-sm text-[var(--muted)]">
                          No saved conversations yet. Start a chat to build your history.
                        </div>
                      ) : (
                        <AnimatePresence mode="popLayout" initial={false}>
                          {historyItems.map((item, idx) => (
                            <motion.div
                              key={item.id}
                              layout
                              className="history-item"
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, x: 28, scale: 0.96 }}
                              transition={{
                                duration: 0.22,
                                delay: Math.min(idx * 0.03, 0.24),
                                ease: [0.16, 1, 0.3, 1],
                              }}
                            >
                              <div className="min-w-0">
                                <div className="truncate font-medium text-white">{item.title}</div>
                                <div className="mt-0.5 text-[11px] text-[var(--muted)]">
                                  {item.messages?.length || 0} messages
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <button
                                  type="button"
                                  className="btn inline-flex items-center gap-1.5"
                                  onClick={() => handleOpenHistoryItem(item)}
                                >
                                  Open
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteHistoryItem(item)}
                                  title="Delete conversation"
                                  aria-label={`Delete ${item.title}`}
                                  className="grid h-9 w-9 place-items-center rounded-xl border border-white/12 bg-white/[0.03] text-[#9aa8c4] transition hover:border-[#ff5a92]/55 hover:bg-[#ff5a92]/18 hover:text-[#ff95b9]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </motion.div>
                          ))}
                        </AnimatePresence>
                      )}
                    </div>
                  </div>
                )}

                {page === 'projects' && (
                  <div className="panel-page">
                    <h1>Projects</h1>
                    <p className="mb-6">Build, preview, and export web creations or visual assets.</p>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      <motion.div
                        whileHover={{ y: -4 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                        className="flex flex-col justify-between rounded-2xl border border-white/12 bg-white/[0.035] p-6 backdrop-blur-xl"
                      >
                        <div>
                          <div className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-[#ff6b8b] to-[#7d64ee] text-white">
                            <Code2 className="h-5 w-5" />
                          </div>
                          <h2 className="m-0 text-lg font-bold text-white">Code Studio</h2>
                          <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                            Write HTML, CSS, and JavaScript with instant live sandboxed preview and
                            single-file export.
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn primary mt-5 inline-flex w-fit items-center gap-2"
                          onClick={() => showPage('code')}
                        >
                          Open Code Studio
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </motion.div>

                      <motion.div
                        whileHover={{ y: -4 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                        className="flex flex-col justify-between rounded-2xl border border-white/12 bg-white/[0.035] p-6 backdrop-blur-xl"
                      >
                        <div>
                          <div className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-[#38d9d2] to-[#ff4fa3] text-[#0b0e19]">
                            <ImageIcon className="h-5 w-5" />
                          </div>
                          <h2 className="m-0 text-lg font-bold text-white">Image Studio</h2>
                          <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                            Generate artwork and concept images with XKiro async polling and save
                            favorites to your local gallery.
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn mt-5 inline-flex w-fit items-center gap-2"
                          onClick={() => showPage('images')}
                        >
                          Open Image Studio
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </motion.div>

                      <motion.div
                        whileHover={{ y: -4 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                        className="flex flex-col justify-between rounded-2xl border border-white/12 bg-white/[0.035] p-6 backdrop-blur-xl"
                      >
                        <div>
                          <div className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-[#4da3ff] to-[#9b76ff] text-white">
                            <Film className="h-5 w-5" />
                          </div>
                          <h2 className="m-0 text-lg font-bold text-white">Video Studio</h2>
                          <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                            Direct full video scripts, storyboards, voiceovers &amp; camera cues
                            with Qwen 3.5 Plus and send frames to Image Studio.
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn mt-5 inline-flex w-fit items-center gap-2"
                          onClick={() => showPage('video')}
                        >
                          Open Video Studio
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </motion.div>
                    </div>
                  </div>
                )}

                {page === 'code' && (
                  <CodeStudioPage
                    editorLang={editorLang}
                    setEditorLang={setEditorLang}
                    editorCode={editorCode}
                    setEditorCode={setEditorCode}
                    runTick={studioRunTick}
                    onRun={() => setStudioRunTick((t) => t + 1)}
                    currentPlan={plan.name}
                    onShowPlanLock={showPlanLock}
                    onConfirm={askConfirm}
                  />
                )}

                {page === 'pricing' && (
                  <PricingPage plan={plan} onSelectPlan={handleSelectPlan} />
                )}

                {page === 'plugins' && (
                  <PluginsPage currentPlan={plan.name} onShowPlanLock={showPlanLock} />
                )}

                {page === 'images' && (
                  <ImageStudioPage
                    imageSettings={imageSettings}
                    hasServerImageKey={hasServerImageKey}
                    initialPrompt={pendingImagePrompt}
                    onConsumeInitialPrompt={() => setPendingImagePrompt(undefined)}
                    onImageModelChange={handleImageModelChange}
                    onOpenSettings={() => showPage('settings')}
                    onNotify={notify}
                    onConfirm={askConfirm}
                  />
                )}

                {page === 'video' && (
                  <VideoStudioPage
                    settings={settings}
                    imageSettings={imageSettings}
                    hasServerKey={hasServerKey}
                    hasServerImageKey={hasServerImageKey}
                    onOpenSettings={() => showPage('settings')}
                    onSendToImageStudio={(scenePrompt) => {
                      setPendingImagePrompt(scenePrompt);
                      showPage('images');
                      notify('Scene prompt loaded in Image Studio.');
                    }}
                    onNotify={notify}
                    onConfirm={askConfirm}
                  />
                )}

                {page === 'settings' && (
                  <SettingsPage
                    settings={settings}
                    hasServerKey={hasServerKey}
                    onSaveSettings={handleSaveSettings}
                    onRemoveKey={handleRemoveKey}
                    imageSettings={imageSettings}
                    hasServerImageKey={hasServerImageKey}
                    onSaveImageSettings={handleSaveImageSettings}
                    onRemoveImageKey={handleRemoveImageKey}
                    onNotify={notify}
                  />
                )}
              </motion.section>
            </AnimatePresence>
          </div>
        </main>

        <AnimatePresence>
          {previewDoc !== null && (
            <motion.div
              className="preview-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Live Code Preview"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
            >
              <motion.div
                className="preview-box"
                initial={{ opacity: 0, scale: 0.94, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              >
                <div className="preview-modal-head">
                  <strong>Live Code Preview</strong>
                  <button
                    type="button"
                    className="btn inline-flex items-center gap-1.5"
                    onClick={() => setPreviewDoc(null)}
                  >
                    <X className="h-3.5 w-3.5" />
                    Close
                  </button>
                </div>
                <iframe
                  title="Live Code Preview"
                  sandbox="allow-scripts allow-forms allow-modals"
                  srcDoc={previewDoc}
                />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {cmdOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={() => setCmdOpen(false)}
              className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-[14vh] backdrop-blur-md"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: -10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: -8 }}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md overflow-hidden rounded-2xl border border-white/15 bg-[#0a0e1b]/95 shadow-[0_32px_90px_rgba(0,0,0,0.85)]"
              >
                <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-3">
                  <Search className="h-4 w-4 text-[#4df3e8]" />
                  <input
                    autoFocus
                    value={cmdQuery}
                    onChange={(e) => setCmdQuery(e.target.value)}
                    placeholder="Jump to studio, chat, plugins, settings…"
                    className="w-full border-0 bg-transparent text-sm text-white placeholder-[#6d7a94] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setCmdOpen(false)}
                    className="rounded-md p-1 text-[#7b88a3] hover:bg-white/10 hover:text-white"
                    aria-label="Close command palette"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto p-2">
                  {allCommands.length === 0 ? (
                    <div className="px-3 py-6 text-center text-xs text-[#7c88a3]">
                      No matching commands.
                    </div>
                  ) : (
                    allCommands.map((cmd) => {
                      const Icon = cmd.icon;
                      return (
                        <button
                          key={cmd.id}
                          type="button"
                          onClick={() => {
                            cmd.run();
                            setCmdOpen(false);
                          }}
                          className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-xs text-[#dde5f4] transition hover:bg-white/[0.07] hover:text-white"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <Icon className="h-4 w-4 text-[#4df3e8]" />
                            <span className="font-medium">{cmd.label}</span>
                          </span>
                          <span className="font-mono text-[10px] text-[#6d7a94]">{cmd.hint}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

      </motion.div>

      <LoginModal
        open={loginOpen}
        canDismiss
        onClose={handleDismissLogin}
        onSuccess={(label, userName) => {
          try {
            sessionStorage.setItem(LOGIN_DISMISSED_KEY, '1');
          } catch {
            // ignore storage errors
          }
          setLoginOpen(false);
          setWelcomeIntro({ open: true, userName, toast: label });
        }}
      />

      <LocalUseModal
        open={localExportOpen}
        onClose={() => setLocalExportOpen(false)}
        historyItems={historyItems}
        settings={settings}
        imageSettings={imageSettings}
        plan={plan}
        onNotify={notify}
      />

      <WelcomeSequence
        open={welcomeIntro.open}
        userName={welcomeIntro.userName}
        onComplete={handleFinishWelcome}
      />

      <ConfirmDialog
        message={confirmState?.message || null}
        onConfirm={() => {
          const fn = confirmState?.action;
          setConfirmState(null);
          fn?.();
        }}
        onCancel={() => setConfirmState(null)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </MotionConfig>
  );
}
