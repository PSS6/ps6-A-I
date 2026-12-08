import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Eye, EyeOff, CheckCircle2, XCircle, Sparkles, ShieldCheck } from 'lucide-react';
import {
  DEFAULT_CHAT_MODEL,
  DEFAULT_IMAGE_MODEL,
  normalizeXkiroBase,
  XKIRO_IMAGE_BASE_URL,
  type ImageApiSettings,
  type XkiroSettings,
} from '../lib/storage';

interface SettingsPageProps {
  settings: XkiroSettings;
  hasServerKey: boolean;
  onSaveSettings: (next: XkiroSettings, showNotice?: boolean) => void;
  onRemoveKey: () => void;
  imageSettings: ImageApiSettings;
  hasServerImageKey: boolean;
  onSaveImageSettings: (next: ImageApiSettings, showNotice?: boolean) => void;
  onRemoveImageKey: () => void;
  onNotify: (msg: string) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  hasServerKey,
  onSaveSettings,
  onRemoveKey,
  imageSettings,
  hasServerImageKey,
  onSaveImageSettings,
  onRemoveImageKey,
  onNotify,
}) => {
  // Existing AI Chat settings (kept completely separate)
  const [displayName, setDisplayName] = useState(settings.displayName);
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [chatModel, setChatModel] = useState(settings.chatModel);
  const [statusLine, setStatusLine] = useState('');
  const [testing, setTesting] = useState(false);

  // Separate XKiro Image Generation API settings
  const [imageApiKey, setImageApiKey] = useState(imageSettings.apiKey);
  const [showImageKey, setShowImageKey] = useState(false);
  const [imageModel, setImageModel] = useState(imageSettings.model);
  const [imageTesting, setImageTesting] = useState(false);
  const [imageStatusDetail, setImageStatusDetail] = useState('');

  useEffect(() => {
    setDisplayName(settings.displayName);
    setBaseUrl(settings.baseUrl);
    setApiKey(settings.apiKey);
    setChatModel(settings.chatModel);
    setStatusLine(
      settings.apiKey
        ? `● ${settings.displayName || 'XKIRO AI'} key saved · ${settings.chatModel}`
        : hasServerKey
          ? `● ${settings.displayName || 'XKIRO AI'} server key configured · ${settings.chatModel}`
          : '● Chat API not connected — add your API key'
    );
  }, [settings, hasServerKey]);

  useEffect(() => {
    setImageApiKey(imageSettings.apiKey);
    setImageModel(imageSettings.model);
  }, [imageSettings]);

  const isImageConnected =
    Boolean(imageSettings.apiKey && imageSettings.verified) ||
    Boolean(imageSettings.apiKey) ||
    hasServerImageKey;

  const commitChatSettings = (showNotice = true): XkiroSettings | null => {
    try {
      const key = apiKey.trim() || settings.apiKey;
      if (!key && !hasServerKey) {
        onNotify('Paste your Chat API key first.');
        return null;
      }
      const next: XkiroSettings = {
        apiKey: key,
        baseUrl: normalizeXkiroBase(baseUrl),
        displayName: displayName.trim() || 'XKIRO AI',
        chatModel: chatModel.trim() || DEFAULT_CHAT_MODEL,
        imageModel: settings.imageModel,
      };
      setBaseUrl(next.baseUrl);
      onSaveSettings(next, showNotice);
      setStatusLine(`● Settings saved · ${next.displayName}`);
      return next;
    } catch (e) {
      onNotify(e instanceof Error ? e.message : String(e));
      return null;
    }
  };

  const handleTestChat = async () => {
    const saved = commitChatSettings(false);
    if (!saved) return;
    setTesting(true);
    setStatusLine('Testing chat connection…');
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (saved.apiKey) {
        headers['X-Provider-Api-Key'] = saved.apiKey;
      }
      const r = await fetch('/api/chat/completions', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          baseUrl: saved.baseUrl,
          model: saved.chatModel,
          messages: [{ role: 'user', content: 'Reply with only OK.' }],
          max_tokens: 8,
          stream: false,
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        throw new Error(data.error?.message || data.message || `HTTP ${r.status}`);
      }
      setStatusLine(`● Connected · ${data.model || saved.chatModel}`);
      onNotify('Chat API connection successful.');
    } catch (e) {
      setStatusLine(`Connection failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setTesting(false);
    }
  };

  const handleRemoveChatKey = () => {
    setApiKey('');
    onRemoveKey();
    setStatusLine('● Chat API key removed.');
  };

  // --- Separate XKiro Image Generation API handlers ---
  const handleSaveImageKey = (showNotice = true): ImageApiSettings | null => {
    const trimmedKey = imageApiKey.trim();
    if (!trimmedKey && !hasServerImageKey) {
      onNotify('Paste your XKiro Image Generation API key first.');
      setImageStatusDetail('Enter a valid XKiro API key to connect Image Studio.');
      return null;
    }
    const next: ImageApiSettings = {
      provider: 'XKiro',
      apiKey: trimmedKey,
      model: imageModel.trim() || DEFAULT_IMAGE_MODEL,
      verified: trimmedKey === imageSettings.apiKey ? imageSettings.verified : false,
    };
    onSaveImageSettings(next, showNotice);
    setImageStatusDetail(
      trimmedKey
        ? `XKiro Image API key saved separately (${next.model}). Click Test Connection to verify.`
        : `Using server-side XKIRO_IMAGE_API_KEY (${next.model}).`
    );
    return next;
  };

  const handleTestImageConnection = async () => {
    const trimmedKey = imageApiKey.trim();
    if (!trimmedKey && !hasServerImageKey) {
      onNotify('Paste your XKiro Image API key first.');
      setImageStatusDetail('No XKiro Image API key provided.');
      return;
    }

    setImageTesting(true);
    setImageStatusDetail('Testing XKiro Image Generation API connection…');

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (trimmedKey) {
        headers['X-Provider-Api-Key'] = trimmedKey;
      }

      const r = await fetch('/api/images/test', {
        method: 'POST',
        headers,
      });
      const data = (await r.json().catch(() => ({}))) as {
        connected?: boolean;
        error?: { message?: string };
      };

      if (!r.ok || !data.connected) {
        const errMsg = data.error?.message || `Connection failed (HTTP ${r.status})`;
        if (trimmedKey) {
          onSaveImageSettings(
            {
              provider: 'XKiro',
              apiKey: trimmedKey,
              model: imageModel.trim() || DEFAULT_IMAGE_MODEL,
              verified: false,
            },
            false
          );
        }
        setImageStatusDetail(errMsg);
        onNotify(`Image API test failed: ${errMsg}`);
        return;
      }

      onSaveImageSettings(
        {
          provider: 'XKiro',
          apiKey: trimmedKey,
          model: imageModel.trim() || DEFAULT_IMAGE_MODEL,
          verified: true,
        },
        false
      );
      setImageStatusDetail(
        `Verified · Connected to XKiro (${XKIRO_IMAGE_BASE_URL}/images/generations)`
      );
      onNotify('XKiro Image Generation API connected successfully.');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Network error during connection test.';
      setImageStatusDetail(`Connection error: ${msg}`);
      onNotify(`Image API connection error: ${msg}`);
    } finally {
      setImageTesting(false);
    }
  };

  const handleRemoveImageKey = () => {
    setImageApiKey('');
    setShowImageKey(false);
    onRemoveImageKey();
    setImageStatusDetail(
      hasServerImageKey
        ? 'Browser key removed. Server secret XKIRO_IMAGE_API_KEY is still active.'
        : 'XKiro Image Generation API key removed. Chat API key was not affected.'
    );
    onNotify('XKiro Image API key removed.');
  };

  return (
    <div className="panel-page">
      <h1>Settings</h1>

      {/* 1. Existing AI Chat API Settings — preserved untouched */}
      <motion.div
        className="setting rounded-xl border border-[var(--line)] p-[18px]"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <strong className="text-sm text-white">AI Chat API</strong>
          <span className="text-[10px] tracking-wider text-[#c5a5c4]">CHAT ONLY</span>
        </div>

        <label htmlFor="xkiroDisplayName">Provider Display Name</label>
        <input
          id="xkiroDisplayName"
          type="text"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="XKIRO AI"
        />

        <label htmlFor="xkiroBaseUrl" className="mt-3.5">
          API Base URL
        </label>
        <input
          id="xkiroBaseUrl"
          type="url"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          placeholder="https://api.xkiro.com/v1"
        />

        <label htmlFor="xkiroKey" className="mt-3.5">
          Chat API Key
        </label>
        <input
          id="xkiroKey"
          type="password"
          autoComplete="off"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="Paste your Chat API key (sk-xt-…)"
        />

        <label htmlFor="xkiroChatModel" className="mt-3.5">
          Chat Model ID
        </label>
        <input
          id="xkiroChatModel"
          type="text"
          value={chatModel}
          onChange={(e) => setChatModel(e.target.value)}
          placeholder="qwen/qwen3.6-max-preview:free"
        />
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
          <span className="text-[var(--muted)]">Quick models:</span>
          {[
            'qwen/qwen3.5-plus:free',
            'qwen/qwen3.6-max-preview:free',
            'qwen/qwen3.6-plus:free',
            'qwen/qwen3.8-max:free',
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setChatModel(preset)}
              className={`rounded-full border px-2 py-0.5 transition ${
                chatModel === preset
                  ? 'border-[#38d9d2] bg-[#14373f] text-[#8fe8e4]'
                  : 'border-[#554057] bg-[#16172a] text-[#cbbfd0] hover:border-[#ff659e]'
              }`}
            >
              {preset}
            </button>
          ))}
        </div>

        <p>
          Chat endpoint: <code>/chat/completions</code>. Used strictly for AI Chat — never shared
          with or overwritten by Image Studio settings.
        </p>

        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn primary" onClick={() => commitChatSettings(true)}>
            Save Chat Settings
          </button>
          <button
            type="button"
            className="btn"
            disabled={testing}
            onClick={() => void handleTestChat()}
          >
            {testing ? 'Testing…' : 'Test Connection'}
          </button>
          <button type="button" className="btn" onClick={handleRemoveChatKey}>
            Remove Key
          </button>
        </div>

        <div className="mt-3 text-xs text-[var(--muted)]">{statusLine}</div>
      </motion.div>

      {/* 2. Separate Image Generation API Section (XKiro Exclusive) */}
      <motion.div
        className="setting rounded-2xl border border-[#38d9d2]/40 p-5 shadow-lg"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.11, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-[#38d9d2] to-[#ff4fa3] text-[#0c111e]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <strong className="block text-sm text-white">Image Generation API</strong>
              <span className="text-[10px] text-[#9ec8cf]">
                Exclusively connected to Image Studio · Stored separately
              </span>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-extrabold tracking-wider ${
              isImageConnected
                ? 'border-[#2f9e7e] bg-[#123c34] text-[#7df2ca]'
                : 'border-[#7a4557] bg-[#341825] text-[#ff9db8]'
            }`}
          >
            {isImageConnected ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                CONNECTED
              </>
            ) : (
              <>
                <XCircle className="h-3.5 w-3.5" />
                NOT CONNECTED
              </>
            )}
          </span>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="imageApiProvider">Provider</label>
            <input
              id="imageApiProvider"
              type="text"
              value="XKiro"
              readOnly
              className="!cursor-default !border-[#345966] !bg-[#0c1824] !text-[#8fe8e4] font-semibold"
            />
          </div>

          <div>
            <label htmlFor="xkiroImageModel">Default Image Model</label>
            <select
              id="xkiroImageModel"
              value={imageModel}
              onChange={(e) => setImageModel(e.target.value)}
              className="w-full rounded-lg border border-[#345966] bg-[#0c1824] px-3 py-[11px] text-xs text-white outline-none focus:border-[#38d9d2]"
            >
              <option value="sensenova/sensenova-u1.5-lite">
                sensenova/sensenova-u1.5-lite (Default · Free)
              </option>
              <option value="openai/gpt-image-2.5">openai/gpt-image-2.5 (Paid / Wallet)</option>
            </select>
          </div>
        </div>

        <label htmlFor="xkiroImageKey" className="mt-3.5">
          XKiro Image API Key
        </label>
        <div className="relative flex items-center">
          <input
            id="xkiroImageKey"
            type={showImageKey ? 'text' : 'password'}
            autoComplete="off"
            value={imageApiKey}
            onChange={(e) => setImageApiKey(e.target.value)}
            placeholder="Paste your separate XKiro Image API key (sk-xt-…)"
            className="!pr-11"
          />
          <button
            type="button"
            onClick={() => setShowImageKey((prev) => !prev)}
            className="absolute right-2.5 grid h-7 w-7 place-items-center rounded-md text-[#b5a4b5] hover:bg-white/10 hover:text-white"
            aria-label={showImageKey ? 'Hide API key' : 'Show API key'}
            title={showImageKey ? 'Hide API key' : 'Show API key'}
          >
            {showImageKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>

        <p>
          Base URL: <code>{XKIRO_IMAGE_BASE_URL}</code> · Endpoint:{' '}
          <code>POST /images/generations</code> (with async polling on{' '}
          <code>GET /images/generations/&#123;job_id&#125;</code>).
          {hasServerImageKey && !imageSettings.apiKey
            ? ' Currently connected using your server-side XKiro API key secret — paste a key above only if you want a separate key for Image Studio.'
            : ' Stored separately from your Chat API key so you can use a dedicated key or reuse your single XKiro key.'}
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn primary"
            onClick={() => handleSaveImageKey(true)}
          >
            Save API Key
          </button>
          <button
            type="button"
            className="btn"
            disabled={imageTesting}
            onClick={() => void handleTestImageConnection()}
          >
            {imageTesting ? 'Testing…' : 'Test Connection'}
          </button>
          <button
            type="button"
            className="btn !border-[#7a4557] hover:!border-[#ff5c8a]"
            onClick={handleRemoveImageKey}
          >
            Remove API Key
          </button>
        </div>

        <AnimatePresence mode="wait">
          {imageStatusDetail && (
            <motion.div
              key={imageStatusDetail}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="mt-3 rounded-lg border border-white/10 bg-[#0b1420]/80 px-3 py-2 text-[11px] leading-relaxed text-[#cce9ee]"
            >
              {imageStatusDetail}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* 3. Security & Architecture Note */}
      <motion.div
        className="setting"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#f1ca91]">
          <ShieldCheck className="h-4 w-4" />
          <span>Security &amp; Backend Proxy Note</span>
        </div>
        <p className="!text-[#f1ca91]">
          Requests are routed through this app&apos;s built-in Express backend proxy to avoid
          browser CORS errors and prevent logging keys. Keys saved in Settings are stored in your
          browser&apos;s local storage; for public production deployments, set{' '}
          <code>XKIRO_IMAGE_API_KEY</code> (and <code>XKIRO_API_KEY</code>) as server-side
          environment secrets so no API key ever resides in the browser.
        </p>
        <p>
          Current PKT time is added automatically to chat requests using your device clock
          converted to Asia/Karachi.
        </p>
        <p>
          <a
            href="https://docs.xkiro.com/api/chat-completions/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Chat API docs
          </a>{' '}
          ·{' '}
          <a
            href="https://docs.xkiro.com/api/images/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Image API docs
          </a>
        </p>
      </motion.div>
    </div>
  );
};
