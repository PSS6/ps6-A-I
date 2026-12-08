import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  Download,
  FolderArchive,
  HardDriveDownload,
  History,
  Loader2,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import {
  copyToClipboard,
  type HistoryItem,
  type ImageApiSettings,
  type PlanState,
  type XkiroSettings,
} from '../lib/storage';
import { playSuccessChime } from '../lib/sound';

interface LocalUseModalProps {
  open: boolean;
  onClose: () => void;
  historyItems: HistoryItem[];
  settings: XkiroSettings;
  imageSettings: ImageApiSettings;
  plan: PlanState;
  onNotify: (msg: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const INSTALL_CMD = 'npm install && npm run local';

export const LocalUseModal: React.FC<LocalUseModalProps> = ({
  open,
  onClose,
  historyItems,
  settings,
  imageSettings,
  plan,
  onNotify,
}) => {
  const [includeHistory, setIncludeHistory] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [lastDownloadInfo, setLastDownloadInfo] = useState<{
    size: string;
    files: string | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCopyCmd = async () => {
    const ok = await copyToClipboard(INSTALL_CMD);
    if (ok) {
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 2000);
    }
  };

  const handleDownloadZip = async () => {
    if (downloading) return;
    setDownloading(true);
    setError(null);
    try {
      const payload = {
        includeHistory,
        history: includeHistory
          ? historyItems.slice(0, 100).map((item) => ({
              id: item.id,
              title: item.title,
              messages: (item.messages || []).slice(-150).map((m) => ({
                role: m.role,
                text: m.text,
                ...(m.fileName ? { fileName: m.fileName } : {}),
              })),
            }))
          : [],
        preferences: {
          displayName: settings.displayName,
          baseUrl: settings.baseUrl,
          chatModel: settings.chatModel,
          imageModel: imageSettings.model,
          planName: plan.name,
          planPrice: plan.price,
        },
      };

      const res = await fetch('/api/local-export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        let message = `Export failed (HTTP ${res.status}).`;
        try {
          const data = (await res.json()) as { error?: { message?: string } };
          if (data?.error?.message) message = data.error.message;
        } catch {
          // ignore non-json error response
        }
        throw new Error(message);
      }

      const fileCountHeader = res.headers.get('X-Bundle-Files');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ps6-ai-local-bundle.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);

      setLastDownloadInfo({
        size: formatBytes(blob.size),
        files: fileCountHeader,
      });
      playSuccessChime();
      onNotify(
        `PS6 AI local ZIP downloaded (${formatBytes(blob.size)}). Extract and run npm install.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate local ZIP bundle.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="ps6-local-export-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Download PS6 AI for Local Network Use"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={() => {
            if (!downloading) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#03050d]/82 p-4 backdrop-blur-xl"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 24, filter: 'blur(6px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.94, y: 14, filter: 'blur(6px)' }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[540px] rounded-[24px] p-[1.5px] shadow-[0_32px_100px_rgba(0,0,0,0.88)]"
            style={{
              background:
                'conic-gradient(from var(--beam-angle), rgba(77,243,232,0.55), rgba(82,155,255,0.3), rgba(155,118,255,0.42), rgba(255,79,163,0.55), rgba(77,243,232,0.55))',
              animation: 'beam-spin 8s linear infinite',
            }}
          >
            <div className="relative overflow-hidden rounded-[22.5px] bg-[#080c18]/97 p-6 backdrop-blur-2xl sm:p-7">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 -top-24 h-40 bg-gradient-to-b from-[#4df3e8]/14 via-[#529bff]/8 to-transparent blur-2xl"
              />

              <button
                type="button"
                disabled={downloading}
                onClick={onClose}
                aria-label="Close local download modal"
                className="absolute top-4 right-4 z-10 grid h-8 w-8 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-[#8d99b3] transition hover:border-white/25 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>

              {/* Header */}
              <div className="mb-5 flex items-center gap-3.5 pr-8">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-[#4df3e8]/30 bg-gradient-to-br from-[#4df3e8]/20 via-[#529bff]/15 to-[#ff4fa3]/20 text-[#4df3e8] shadow-[0_0_24px_rgba(77,243,232,0.2)]">
                  <HardDriveDownload className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="ps6-gradient-title font-display m-0 text-xl font-bold tracking-tight">
                    Local Use Package (.ZIP)
                  </h2>
                  <p className="m-0 mt-0.5 text-xs text-[#8b98b4]">
                    Full PS6 AI source code optimized for fast offline/LAN hosting.
                  </p>
                </div>
              </div>

              {/* Included Highlights */}
              <div className="mb-4 grid gap-2.5 sm:grid-cols-2">
                <div className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <FolderArchive className="mt-0.5 h-4 w-4 shrink-0 text-[#4df3e8]" />
                  <div>
                    <div className="text-[11px] font-semibold text-white">All Project Files</div>
                    <div className="text-[10px] leading-snug text-[#7e8ba6]">
                      React UI, Express server, styles, assets &amp; configs in one ZIP.
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#ff6bb5]" />
                  <div>
                    <div className="text-[11px] font-semibold text-white">Pre-Wired APIs</div>
                    <div className="text-[10px] leading-snug text-[#7e8ba6]">
                      Chat, Image, Video &amp; Firebase Auth/Firestore routes ready.
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <Wifi className="mt-0.5 h-4 w-4 shrink-0 text-[#66a8ff]" />
                  <div>
                    <div className="text-[11px] font-semibold text-white">LAN Network Ready</div>
                    <div className="text-[10px] leading-snug text-[#7e8ba6]">
                      Auto-prints Wi-Fi IP (`0.0.0.0:3000`) + 1-click `.bat`/`.sh` launchers.
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <Zap className="mt-0.5 h-4 w-4 shrink-0 text-[#b088ff]" />
                  <div>
                    <div className="text-[11px] font-semibold text-white">Speed Optimized</div>
                    <div className="text-[10px] leading-snug text-[#7e8ba6]">
                      Production Vite build + immutable caching for instant load.
                    </div>
                  </div>
                </div>
              </div>

              {/* Include History Snapshot Toggle */}
              <label className="mb-4 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/12 bg-[#050814]/90 px-3.5 py-2.5 transition hover:border-[#4df3e8]/40">
                <span className="flex items-center gap-2.5">
                  <History className="h-4 w-4 text-[#4df3e8]" />
                  <span>
                    <span className="block text-xs font-semibold text-white">
                      Include Chat &amp; Creator History
                    </span>
                    <span className="block text-[10px] text-[#7e8ba6]">
                      Auto-imports {historyItems.length} saved conversation
                      {historyItems.length === 1 ? '' : 's'} &amp; model preferences on first local open.
                    </span>
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={includeHistory}
                  onChange={(e) => setIncludeHistory(e.target.checked)}
                  className="h-4 w-4 accent-[#4df3e8]"
                />
              </label>

              {/* Quick Run Commands */}
              <div className="mb-4 rounded-xl border border-white/10 bg-black/45 p-3">
                <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold tracking-wider text-[#7e8ba6] uppercase">
                  <span className="inline-flex items-center gap-1.5">
                    <Terminal className="h-3.5 w-3.5 text-[#4df3e8]" />
                    Quick Start After Unzip (Node.js 20+)
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyCmd()}
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-[#cbd6ea] transition hover:border-[#4df3e8]/45 hover:text-white"
                  >
                    {copiedCmd ? (
                      <>
                        <Check className="h-3 w-3 text-[#4df3e8]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <code className="block font-mono text-xs text-[#7cf7ef]">{INSTALL_CMD}</code>
              </div>

              {/* Error banner */}
              <AnimatePresence>
                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    className="mb-3 rounded-xl border border-[#ff5c8a]/40 bg-[#321321]/90 px-3 py-2 text-[11px] text-[#ffc4d6]"
                  >
                    {error}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Download CTA */}
              <motion.button
                type="button"
                whileHover={{ y: -1.5, scale: 1.008 }}
                whileTap={{ scale: 0.985 }}
                disabled={downloading}
                onClick={() => void handleDownloadZip()}
                className="btn primary flex w-full items-center justify-center gap-2 !rounded-xl !py-3 !text-xs font-bold"
              >
                {downloading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Building optimized ZIP archive…</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    <span>Download ps6-ai-local-bundle.zip</span>
                  </>
                )}
              </motion.button>

              {lastDownloadInfo && (
                <div className="mt-2.5 text-center text-[11px] text-[#7df7ef]">
                  Ready! Downloaded {lastDownloadInfo.size}
                  {lastDownloadInfo.files ? ` · ${lastDownloadInfo.files} files bundled` : ''}
                </div>
              )}

              {/* Security reminder */}
              <div className="mt-4 flex items-start gap-2 border-t border-white/8 pt-3 text-[10px] leading-relaxed text-[#7c89a6]">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4df3e8]" />
                <span>
                  For your security, private server API keys are not exported inside the ZIP. Copy{' '}
                  <code className="text-[#c6d4ec]">.env.example</code> to{' '}
                  <code className="text-[#c6d4ec]">.env</code> with your XKiro key, or paste it once
                  in <strong>Settings</strong> after starting locally.
                </span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
