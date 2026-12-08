import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { Download, Play, Trash2 } from 'lucide-react';
import type { PlanName } from '../lib/plugins';
import { hasPlanAccess } from '../lib/storage';

export type EditorLang = 'html' | 'css' | 'js';

export interface EditorCode {
  html: string;
  css: string;
  js: string;
}

interface CodeStudioPageProps {
  editorLang: EditorLang;
  setEditorLang: (lang: EditorLang) => void;
  editorCode: EditorCode;
  setEditorCode: React.Dispatch<React.SetStateAction<EditorCode>>;
  runTick: number;
  onRun: () => void;
  currentPlan: PlanName;
  onShowPlanLock: (minimum: PlanName, feature: string) => void;
  onConfirm: (msg: string, action: () => void) => void;
}

export function buildStudioDocument(code: EditorCode): string {
  const html =
    code.html || '<!DOCTYPE html><html><head></head><body><h1>PS6 Preview</h1></body></html>';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  if (code.css) {
    const s = doc.createElement('style');
    s.textContent = code.css;
    doc.head.appendChild(s);
  }
  if (code.js) {
    const s = doc.createElement('script');
    s.textContent = code.js.replace(/<\/script/gi, '<\\/script');
    doc.body.appendChild(s);
  }
  return '<!DOCTYPE html>' + doc.documentElement.outerHTML;
}

export const CodeStudioPage: React.FC<CodeStudioPageProps> = ({
  editorLang,
  setEditorLang,
  editorCode,
  setEditorCode,
  runTick,
  onRun,
  currentPlan,
  onShowPlanLock,
  onConfirm,
}) => {
  const srcDoc = useMemo(() => buildStudioDocument(editorCode), [editorCode, runTick]);

  const handleClear = () => {
    onConfirm('Clear all code?', () => {
      setEditorCode({ html: '', css: '', js: '' });
    });
  };

  const handleDownload = () => {
    if (!hasPlanAccess(currentPlan, 'Developer Plan')) {
      onShowPlanLock('Developer Plan', 'HTML export / download');
      return;
    }
    const blob = new Blob([buildStudioDocument(editorCode)], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ps6-website.html';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] p-2.5">
        <strong className="px-2 text-xs">Code Studio</strong>
        <button
          type="button"
          className="btn primary inline-flex items-center gap-1.5"
          onClick={onRun}
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>Run Preview</span>
        </button>
        <button
          type="button"
          className="btn inline-flex items-center gap-1.5"
          onClick={handleClear}
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Clear</span>
        </button>
        <button
          type="button"
          className="btn inline-flex items-center gap-1.5"
          onClick={handleDownload}
        >
          <Download className="h-3.5 w-3.5" />
          <span>Download HTML</span>
        </button>
      </div>

      <div className="editor-layout">
        <div className="editor-pane">
          <div className="editor-tabs">
            {(['html', 'css', 'js'] as EditorLang[]).map((lang) => {
              const isActive = editorLang === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  className={`relative overflow-hidden ${isActive ? 'active' : ''}`}
                  onClick={() => setEditorLang(lang)}
                >
                  {isActive && (
                    <motion.span
                      layoutId="studio-tab-active"
                      className="editor-tab-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    />
                  )}
                  <span className="relative z-10">{lang.toUpperCase()}</span>
                </button>
              );
            })}
          </div>
          <textarea
            className="editor"
            spellCheck={false}
            value={editorCode[editorLang]}
            onChange={(e) =>
              setEditorCode((prev) => ({
                ...prev,
                [editorLang]: e.target.value,
              }))
            }
            placeholder={`Write ${editorLang.toUpperCase()} here...`}
          />
        </div>

        <div className="preview-pane">
          <div className="preview-title">Live Preview</div>
          <iframe
            key={runTick}
            className="preview-frame"
            title="Code Studio Live Preview"
            sandbox="allow-scripts allow-forms"
            srcDoc={srcDoc}
          />
        </div>
      </div>
    </div>
  );
};
