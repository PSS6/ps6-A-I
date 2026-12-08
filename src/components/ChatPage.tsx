import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUp,
  ArrowUpRight,
  Code2,
  Film,
  Globe,
  Image as ImageIcon,
  Lightbulb,
  Mic,
  Paperclip,
  Puzzle,
  Sparkles,
} from 'lucide-react';
import type { PlanName } from '../lib/plugins';
import {
  copyToClipboard,
  getPakistanLiveContext,
  hasPlanAccess,
  normalizeXkiroBase,
  PS6_SYSTEM_INSTRUCTION,
  saveHistoryConversation,
  type ChatMessage,
  type HistoryItem,
  type XkiroSettings,
} from '../lib/storage';
import { PS6Logo } from './PS6Logo';

type ToolName = 'file' | 'code' | 'calculator';

interface ChatPageProps {
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  settings: XkiroSettings;
  hasServerKey: boolean;
  currentPlan: PlanName;
  onShowPage: (page: string) => void;
  onShowPlanLock: (minimum: PlanName, feature: string) => void;
  onPreviewCode: (lang: string, code: string) => void;
  onOpenInStudio: (lang: string, code: string) => void;
  onConversationSaved?: (item: HistoryItem) => void;
  onNotify: (msg: string) => void;
}

interface ParsedPiece {
  type: 'text' | 'code';
  content: string;
  lang?: string;
}

function parseAnswerPieces(text: string): ParsedPiece[] {
  const pieces = String(text || '').split(/```([\w+-]*)\n([\s\S]*?)```/g);
  const out: ParsedPiece[] = [];
  for (let i = 0; i < pieces.length; ) {
    if (i % 3 === 0) {
      if (pieces[i]) {
        out.push({ type: 'text', content: pieces[i] });
      }
      i++;
    } else {
      let lang = (pieces[i] || 'code').toLowerCase();
      const code = pieces[i + 1] || '';
      if (lang === 'code') {
        if (/<!doctype html|<html|<body|<div[ >]/i.test(code)) lang = 'html';
        else if (/(^|\n)\s*[.#]?[\w-]+\s*\{[\s\S]*?:[\s\S]*?;/m.test(code)) lang = 'css';
        else if (/console\.log|function\s+\w+|const\s+\w+|let\s+\w+|=>/.test(code)) lang = 'js';
      }
      out.push({ type: 'code', content: code, lang });
      i += 2;
    }
  }
  return out;
}

async function readAttachment(file: File | null): Promise<string> {
  if (!file) return '';
  if (
    file.type.startsWith('text/') ||
    /\.(txt|js|html|css|json|py|lua|md|csv|xml|log)$/i.test(file.name)
  ) {
    return `\n\n[Attached file: ${file.name}]\n${(await file.text()).slice(0, 120000)}`;
  }
  if (file.type === 'application/pdf') {
    return `\n\n[PDF attached: ${file.name}. This browser-only build cannot extract PDF text automatically. Please paste the relevant text into your message.]`;
  }
  if (file.type.startsWith('image/')) {
    return `\n\n[Image attached: ${file.name}. Please describe the image in text in this browser-only build.]`;
  }
  return `\n\n[Attached file: ${file.name}]`;
}

export const ChatPage: React.FC<ChatPageProps> = ({
  messages,
  setMessages,
  settings,
  hasServerKey,
  currentPlan,
  onShowPage,
  onShowPlanLock,
  onPreviewCode,
  onOpenInStudio,
  onConversationSaved,
  onNotify,
}) => {
  const [prompt, setPrompt] = useState('');
  const [thinkingMode, setThinkingMode] = useState<'fast' | 'balanced' | 'deep'>('balanced');
  const [activeTools, setActiveTools] = useState<Record<ToolName, boolean>>({
    file: false,
    code: false,
    calculator: false,
  });
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const messagesRef = useRef<HTMLDivElement | null>(null);
  const promptRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
    }
  }, [messages]);

  const suggest = (text: string) => {
    setPrompt(text);
    promptRef.current?.focus();
  };

  const toggleTool = (name: ToolName) => {
    const required: PlanName =
      name === 'file' ? 'Pro Plan' : name === 'code' ? 'Developer Plan' : 'Free Plan';
    if (!activeTools[name] && !hasPlanAccess(currentPlan, required)) {
      onShowPlanLock(required, name === 'file' ? 'File Analysis' : 'Code Tool');
      return;
    }
    setActiveTools((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  const openFilePicker = () => {
    if (!hasPlanAccess(currentPlan, 'Pro Plan')) {
      onShowPlanLock('Pro Plan', 'File uploads and file analysis');
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) {
      onNotify('File limit is 10 MB.');
      e.target.value = '';
      return;
    }
    setAttachedFile(f);
  };

  const removeFile = () => {
    setAttachedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const voiceInput = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        start: () => void;
      };
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) {
      onNotify('Voice input is not supported in this browser.');
      return;
    }
    const r = new Rec();
    r.lang = 'en-US';
    r.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setPrompt((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    r.onerror = () => onNotify('Voice input could not start.');
    r.start();
  };

  const featureGateForPrompt = (
    text: string,
    file: File | null
  ): { blocked: boolean; required?: PlanName; message?: string } => {
    if (file && activeTools.file && !hasPlanAccess(currentPlan, 'Pro Plan')) {
      return { blocked: true, required: 'Pro Plan', message: 'File analysis is a Pro feature.' };
    }
    if (thinkingMode === 'deep' && !hasPlanAccess(currentPlan, 'Developer Plan')) {
      return {
        blocked: true,
        required: 'Developer Plan',
        message: 'Deep response mode is a Developer feature.',
      };
    }
    if (
      /complete website|full website|debug this entire|build a full app|full app/i.test(text) &&
      !hasPlanAccess(currentPlan, 'Developer Plan')
    ) {
      return {
        blocked: true,
        required: 'Developer Plan',
        message: 'Complete website generation and full-project debugging require Developer.',
      };
    }
    return { blocked: false };
  };

  const sendMessage = async () => {
    if (busy) return;
    const trimmed = prompt.trim();
    const file = attachedFile;
    if (!trimmed && !file) return;

    if (!settings.apiKey && !hasServerKey) {
      onShowPage('settings');
      onNotify('Add your XKIRO API key in Settings first.');
      return;
    }

    const access = featureGateForPrompt(trimmed, file);
    if (access.blocked && access.required && access.message) {
      const noticeText = access.message;
      const requiredPlan = access.required;
      setMessages((prev) => [
        ...prev,
        {
          id: `notice-${Date.now()}`,
          role: 'notice',
          text: noticeText,
          requiredPlan,
        },
      ]);
      return;
    }

    const visible = trimmed || 'Please inspect this attachment.';
    const fileName = file?.name || '';
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: visible,
      fileName: fileName || undefined,
    };
    const assistantId = `asst-${Date.now() + 1}`;
    const assistantPlaceholder: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      text: '',
      statusText: 'Understanding request…',
      streaming: true,
    };

    const convoBefore = messages.filter(
      (m): m is ChatMessage & { role: 'user' | 'assistant' } =>
        m.role === 'user' || m.role === 'assistant'
    );
    const updatedHistory = [...convoBefore, { role: 'user' as const, text: visible, fileName }];

    setPrompt('');
    removeFile();
    setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);
    setBusy(true);

    const updateAssistant = (patch: Partial<ChatMessage>) => {
      setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, ...patch } : m)));
    };

    try {
      let attachmentText = '';
      if (file && activeTools.file) {
        attachmentText = await readAttachment(file);
      }

      const apiHistory = updatedHistory.map((m, i) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content:
          String(m.text || '') +
          (i === updatedHistory.length - 1 && m.role === 'user' ? attachmentText : ''),
      }));

      const styleInstruction =
        thinkingMode === 'deep'
          ? 'Give a thorough, carefully checked answer with assumptions, steps and edge cases.'
          : thinkingMode === 'fast'
            ? 'Prioritize speed and clarity. Answer directly and concisely.'
            : 'Give a balanced, useful answer without unnecessary filler.';

      const system = `${PS6_SYSTEM_INSTRUCTION}\n\n${styleInstruction}\n\n${getPakistanLiveContext()}`;
      updateAssistant({ statusText: `Connecting to ${settings.displayName || 'XKIRO AI'}…` });

      const base = normalizeXkiroBase(settings.baseUrl);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      };
      if (settings.apiKey) {
        headers['X-Provider-Api-Key'] = settings.apiKey;
      }

      const response = await fetch('/api/chat/completions', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          baseUrl: base,
          model: settings.chatModel,
          messages: [{ role: 'system', content: system }, ...apiHistory],
          max_tokens: 4096,
          stream: true,
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error?.message || err.message || `XKIRO API error ${response.status}`);
      }

      let fullText = '';
      const respContentType = response.headers.get('content-type') || '';
      if (
        response.body &&
        response.body.getReader &&
        respContentType.includes('text/event-stream')
      ) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let done = false;
        let paintQueued = false;

        const schedulePaint = () => {
          if (!paintQueued) {
            paintQueued = true;
            requestAnimationFrame(() => {
              updateAssistant({ text: fullText });
              paintQueued = false;
            });
          }
        };

        while (!done) {
          const part = await reader.read();
          done = part.done;
          buffer += decoder.decode(part.value || new Uint8Array(), { stream: !done });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || '';
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === '[DONE]') continue;
            let packet: {
              error?: { message?: string };
              choices?: Array<{
                delta?: { content?: string | Array<{ text?: string }> };
              }>;
            };
            try {
              packet = JSON.parse(payload);
            } catch {
              continue;
            }
            if (packet.error) {
              throw new Error(packet.error.message || 'XKIRO streaming error');
            }
            const delta = packet.choices?.[0]?.delta?.content;
            if (typeof delta === 'string') {
              fullText += delta;
              schedulePaint();
            } else if (Array.isArray(delta)) {
              const partText = delta.map((x) => x.text || '').join('');
              if (partText) {
                fullText += partText;
                schedulePaint();
              }
            }
          }
        }
        if (buffer.startsWith('data:')) {
          const payload = buffer.slice(5).trim();
          if (payload && payload !== '[DONE]') {
            try {
              const packet = JSON.parse(payload);
              const delta = packet.choices?.[0]?.delta?.content;
              if (typeof delta === 'string') fullText += delta;
              else if (Array.isArray(delta)) {
                fullText += delta.map((x: { text?: string }) => x.text || '').join('');
              }
            } catch {
              // ignore trailing incomplete frame
            }
          }
        }
      } else {
        const data = await response.json();
        const answer = data.choices?.[0]?.message?.content;
        fullText =
          typeof answer === 'string'
            ? answer
            : Array.isArray(answer)
              ? answer.map((x: { text?: string }) => x.text || '').join('\n')
              : '';
      }

      if (!fullText.trim()) {
        throw new Error(
          'XKIRO returned an empty response. Check that your selected chat model supports streaming.'
        );
      }

      updateAssistant({
        text: fullText,
        streaming: false,
        statusText: undefined,
        citations: [],
        searchQueries: [],
      });

      const savedItem = saveHistoryConversation([
        ...updatedHistory.map((m) => ({
          role: m.role,
          text: m.text,
          ...(m.fileName ? { fileName: m.fileName } : {}),
        })),
        { role: 'assistant', text: fullText },
      ]);
      if (savedItem) {
        onConversationSaved?.(savedItem);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      updateAssistant({
        text: `Connection failed: ${msg}`,
        statusText: 'Request failed',
        streaming: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    const ok = await copyToClipboard(text);
    setCopiedId(ok ? id : null);
    if (!ok) onNotify('Copy failed.');
    else setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  return (
    <div className="chat">
      <div className="messages" ref={messagesRef}>
        {messages.length === 0 ? (
          <motion.div
            className="welcome"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
          >
            <motion.div
              className="welcome-logo-wrap"
              initial={{ scale: 0.78, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 300, damping: 22 }}
            >
              <div className="welcome-logo-glow" aria-hidden="true" />
              <div className="welcome-orbit-a" aria-hidden="true" />
              <div className="welcome-orbit-b" aria-hidden="true" />
              <div className="welcome-logo">
                <PS6Logo size={76} animated />
              </div>
            </motion.div>

            <motion.h1
              className="ps6-gradient-title font-display !text-[clamp(2.25rem,4.5vw,3.35rem)] !font-bold !leading-[1.06] !tracking-[-0.04em]"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            >
              What will you create?
            </motion.h1>

            <motion.p
              className="mx-auto mt-3 max-w-lg text-[14px] leading-relaxed text-[#8b96b0]"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
            >
              Real-time AI chat with PKT clock sync, live HTML previews, XKiro Image Studio, Frame
              Video Studio, and 18 instant tools.
            </motion.p>

            <div className="ps6-suggest-grid">
              {[
                {
                  icon: Globe,
                  accent: 'from-[#4df3e8]/25 to-[#529bff]/15 text-[#67f5ec]',
                  title: 'Build a landing page',
                  sub: 'Modern responsive HTML + CSS website',
                  text: 'Build a sleek dark-mode HTML landing page for a futuristic tech brand.',
                },
                {
                  icon: Code2,
                  accent: 'from-[#529bff]/25 to-[#9b76ff]/15 text-[#8cc2ff]',
                  title: 'Write interactive code',
                  sub: 'Clean JavaScript app with live preview',
                  text: 'Write a modern interactive JavaScript calculator with animations.',
                },
                {
                  icon: Sparkles,
                  accent: 'from-[#9b76ff]/25 to-[#ff4fa3]/15 text-[#c8b2ff]',
                  title: 'Brainstorm a product',
                  sub: 'Naming, pitch deck & launch roadmap',
                  text: 'Give me 5 innovative AI startup ideas with target audience and MVP steps.',
                },
                {
                  icon: Lightbulb,
                  accent: 'from-[#ff4fa3]/25 to-[#ff8b66]/15 text-[#ff93c6]',
                  title: 'Explain simply',
                  sub: 'Clear breakdown in plain language',
                  text: 'Explain how modern AI language models work in simple everyday words.',
                },
              ].map((s, idx) => {
                const Icon = s.icon;
                return (
                  <motion.button
                    key={s.title}
                    type="button"
                    className="ps6-suggest-card group"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.985 }}
                    transition={{
                      duration: 0.34,
                      delay: 0.18 + idx * 0.055,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    onClick={() => suggest(s.text)}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className={`grid h-8 w-8 place-items-center rounded-xl border border-white/10 bg-gradient-to-br ${s.accent}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <ArrowUpRight className="h-4 w-4 text-[#5f6b85] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#4df3e8]" />
                    </div>
                    <span className="mt-2 text-[13.5px] font-semibold text-white">{s.title}</span>
                    <span className="text-[11.5px] text-[#838fa9]">{s.sub}</span>
                  </motion.button>
                );
              })}
            </div>

            {/* Quick Studio Launch Strip */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.42, ease: [0.16, 1, 0.3, 1] }}
              className="mt-5 flex flex-wrap items-center justify-center gap-2"
            >
              {[
                { id: 'images' as const, label: 'Image Studio', icon: ImageIcon, color: 'text-[#4df3e8]' },
                { id: 'video' as const, label: 'Video Studio', icon: Film, color: 'text-[#a892ff]' },
                { id: 'code' as const, label: 'Code Studio', icon: Code2, color: 'text-[#6cb4ff]' },
                { id: 'plugins' as const, label: '18 Plugins', icon: Puzzle, color: 'text-[#ff7ab8]' },
              ].map((hub) => {
                const HubIcon = hub.icon;
                return (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => onShowPage(hub.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11px] font-medium text-[#b5c0d6] transition hover:-translate-y-0.5 hover:border-white/25 hover:bg-white/[0.07] hover:text-white"
                  >
                    <HubIcon className={`h-3.5 w-3.5 ${hub.color}`} />
                    <span>{hub.label}</span>
                  </button>
                );
              })}
            </motion.div>
          </motion.div>
        ) : (
          messages.map((m) => {
            if (m.role === 'notice') {
              return (
                <motion.div
                  key={m.id}
                  className="feature-lock"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                >
                  <span>
                    {m.text} Choose {m.requiredPlan} on Pricing Plans.
                  </span>
                  <button type="button" className="btn" onClick={() => onShowPage('pricing')}>
                    View plans
                  </button>
                </motion.div>
              );
            }

            if (m.role === 'user') {
              return (
                <motion.div
                  key={m.id}
                  className="message is-user"
                  initial={{ opacity: 0, y: 12, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="message-body">
                    <div className="user-text">
                      {m.text}
                      {m.fileName ? `\n📎 ${m.fileName}` : ''}
                    </div>
                  </div>
                </motion.div>
              );
            }

            const pieces = m.streaming ? null : parseAnswerPieces(m.text);

            return (
              <motion.div
                key={m.id}
                className="message is-assistant"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              >
                <div className="avatar">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="message-body">
                  {m.statusText && (
                    <div className="think-status">
                      {m.streaming && (
                        <span className="think-wave" aria-hidden="true">
                          <span />
                          <span />
                          <span />
                        </span>
                      )}
                      <span>{m.statusText}</span>
                    </div>
                  )}

                  {m.streaming ? (
                    <div className="answer-text">{m.text}</div>
                  ) : (
                    <>
                      {pieces?.map((piece, idx) =>
                        piece.type === 'text' ? (
                          <div key={idx} className="answer-text">
                            {piece.content}
                          </div>
                        ) : (
                          <div key={idx} className="code-card">
                            <div className="code-head">
                              <span className="code-language">
                                {(piece.lang || 'code').toUpperCase()}
                              </span>
                              <div className="code-actions">
                                <button
                                  type="button"
                                  onClick={() => handleCopy(`${m.id}-code-${idx}`, piece.content)}
                                >
                                  {copiedId === `${m.id}-code-${idx}` ? '✓ Copied' : 'Copy'}
                                </button>
                                {['html', 'htm', 'css', 'js', 'javascript'].includes(
                                  piece.lang || ''
                                ) && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onPreviewCode(piece.lang || 'html', piece.content)
                                    }
                                  >
                                    ▶ Preview
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenInStudio(piece.lang || 'html', piece.content)
                                  }
                                >
                                  Open in Studio
                                </button>
                              </div>
                            </div>
                            <pre className="code-content">{piece.content}</pre>
                          </div>
                        )
                      )}

                      {(m.citations?.length || m.searchQueries?.length) ? (
                        <div className="sources">
                          <strong>🌐 Web sources</strong>
                          {m.citations?.map((s, idx) => (
                            <a
                              key={idx}
                              className="source-link"
                              href={s.url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              ↗ {s.title || s.url}
                            </a>
                          ))}
                          {m.searchQueries?.length ? (
                            <div className="mt-2 text-[10px] text-[#91a6c8]">
                              Google searches: {m.searchQueries.join(' · ')}
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                      {m.text && !m.statusText && (
                        <div className="message-actions">
                          <button type="button" onClick={() => handleCopy(m.id, m.text)}>
                            {copiedId === m.id ? '✓ Copied' : 'Copy Answer'}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </motion.div>
            );
          })
        )}
      </div>

      <motion.div
        className="composer-wrap"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="composer">
          <textarea
            ref={promptRef}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            placeholder="Message PS6 AI..."
            rows={2}
          />
          <div className="think-tools">
            <span className="think-label">Thinking</span>
            <select
              value={thinkingMode}
              onChange={(e) => setThinkingMode(e.target.value as 'fast' | 'balanced' | 'deep')}
              aria-label="Thinking mode"
            >
              <option value="fast">Quick</option>
              <option value="balanced">Standard</option>
              <option value="deep">Detailed</option>
            </select>
            <span className="think-label">Tools</span>
            <button
              type="button"
              className="tool-chip"
              disabled
              title="Live web search is not connected in this XKIRO setup"
            >
              Web Search · Offline
            </button>
            <button
              type="button"
              className={`tool-chip ${activeTools.file ? 'active' : ''}`}
              onClick={() => toggleTool('file')}
            >
              File Analysis
            </button>
            <button
              type="button"
              className={`tool-chip ${activeTools.code ? 'active' : ''}`}
              onClick={() => toggleTool('code')}
            >
              Code Tool
            </button>
            <button
              type="button"
              className={`tool-chip ${activeTools.calculator ? 'active' : ''}`}
              onClick={() => toggleTool('calculator')}
            >
              Calculator
            </button>
          </div>

          <AnimatePresence>
            {attachedFile && (
              <motion.div
                className="file-chip"
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: 0.16 }}
              >
                <Paperclip className="h-3.5 w-3.5 shrink-0" />
                <span>{attachedFile.name}</span>
                <button type="button" onClick={removeFile} aria-label="Remove attached file">
                  ✕
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="composer-bottom">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn inline-flex items-center gap-1.5"
                onClick={openFilePicker}
              >
                <Paperclip className="h-3.5 w-3.5" />
                Attach file
              </button>
              <input
                ref={fileInputRef}
                type="file"
                hidden
                accept=".txt,.js,.html,.css,.json,.py,.lua,.md,.csv,.xml,.log,.pdf,.png,.jpg,.jpeg,.webp"
                onChange={handleFileChange}
              />
              <button
                type="button"
                className="btn inline-flex items-center gap-1.5"
                onClick={voiceInput}
              >
                <Mic className="h-3.5 w-3.5" />
                Voice
              </button>
            </div>
            <button
              type="button"
              className="send inline-flex items-center gap-1.5"
              disabled={busy}
              onClick={() => void sendMessage()}
            >
              {busy ? 'Generating…' : 'Send'}
              {!busy && <ArrowUp className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
        <div className="hint">XKIRO Chat · File Analysis · Voice · Code Preview</div>
      </motion.div>
    </div>
  );
};
