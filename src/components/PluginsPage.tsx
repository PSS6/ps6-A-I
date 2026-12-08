import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  pluginCatalog,
  runPluginTool,
  type PlanName,
  type PluginDefinition,
  type PluginResult,
} from '../lib/plugins';
import { hasPlanAccess } from '../lib/storage';

interface PluginsPageProps {
  currentPlan: PlanName;
  onShowPlanLock: (minimum: PlanName, feature: string) => void;
}

function renderInlineMarkdown(line: string): React.ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={i}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={i} className="rounded bg-white/10 px-1 py-0.5 font-mono text-[10px]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

const SafeMarkdownView: React.FC<{ raw: string }> = ({ raw }) => {
  const lines = raw.split(/\r?\n/);
  return (
    <div className="space-y-1 leading-relaxed">
      {lines.map((line, i) => {
        if (line.startsWith('### ')) {
          return (
            <h3 key={i} className="text-sm font-bold">
              {renderInlineMarkdown(line.slice(4))}
            </h3>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h2 key={i} className="text-base font-bold">
              {renderInlineMarkdown(line.slice(3))}
            </h2>
          );
        }
        if (line.startsWith('# ')) {
          return (
            <h1 key={i} className="text-lg font-bold">
              {renderInlineMarkdown(line.slice(2))}
            </h1>
          );
        }
        if (line.startsWith('- ')) {
          return <div key={i}>• {renderInlineMarkdown(line.slice(2))}</div>;
        }
        if (!line.trim()) {
          return <div key={i} className="h-2" />;
        }
        return <div key={i}>{renderInlineMarkdown(line)}</div>;
      })}
    </div>
  );
};

interface PluginCardProps {
  plugin: PluginDefinition;
  index: number;
  unlocked: boolean;
  onLockedClick: () => void;
}

const PluginCard: React.FC<PluginCardProps> = ({ plugin, index, unlocked, onLockedClick }) => {
  const [input, setInput] = useState('');
  const [option, setOption] = useState(plugin.options?.[0]?.[0] || '');
  const [output, setOutput] = useState<PluginResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRun = () => {
    if (!unlocked) {
      onLockedClick();
      return;
    }
    setError(null);
    setOutput(null);
    try {
      const res = runPluginTool(plugin, input, plugin.options ? option : undefined);
      setOutput(res);
    } catch (err) {
      setError(`Plugin error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <motion.article
      className={`plugin-card ${unlocked ? '' : 'is-locked'}`}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.025, 0.25), ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -2 }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="plugin-title-wrap">
          <div className="plugin-icon">{plugin.icon || '✦'}</div>
          <h3>{plugin.name}</h3>
        </div>
        <span className={unlocked ? 'plan-state' : 'plugin-lock'}>
          {unlocked ? '✓ UNLOCKED' : `🔒 ${plugin.minPlan}`}
        </span>
      </div>

      <p>{plugin.desc}</p>

      <textarea
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder={plugin.placeholder}
        aria-label={`${plugin.name} input`}
      />

      {plugin.options && (
        <select
          value={option}
          onChange={(e) => setOption(e.target.value)}
          aria-label={`${plugin.name} option`}
        >
          {plugin.options.map(([val, label]) => (
            <option key={val} value={val}>
              {label}
            </option>
          ))}
        </select>
      )}

      <button type="button" className="btn primary plugin-run" onClick={handleRun}>
        {unlocked ? '▶ Run Plugin' : '🔒 Upgrade to unlock'}
      </button>

      <AnimatePresence mode="wait">
        {error && (
          <motion.pre
            key="error"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
          >
            {error}
          </motion.pre>
        )}

        {output?.text && (
          <motion.pre
            key={`text-${output.text.length}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22 }}
          >
            {output.text}
          </motion.pre>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {output &&
          (output.codeBlock ||
            output.markdownRaw !== undefined ||
            output.imageUrl ||
            output.colors ||
            output.shadow ||
            output.color ||
            output.gradient) && (
            <motion.div
              className="plugin-output-preview"
              initial={{ opacity: 0, y: 8, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            >
              {output.codeBlock && <pre>{output.codeBlock}</pre>}
              {output.markdownRaw !== undefined && <SafeMarkdownView raw={output.markdownRaw} />}
              {output.imageUrl && (
                <img
                  src={output.imageUrl}
                  alt="Generated QR code"
                  loading="lazy"
                  className="mx-auto my-2 block w-[240px] max-w-full rounded-lg bg-white p-2"
                />
              )}
              {output.colors && (
                <div className="grid grid-cols-5 gap-1.5">
                  {output.colors.map((color, idx) => (
                    <div
                      key={idx}
                      className="grid h-[70px] place-items-end justify-items-center rounded-lg pb-1 text-[9px] text-white"
                      style={{ background: color, textShadow: '0 1px 4px #000' }}
                    >
                      {color}
                    </div>
                  ))}
                </div>
              )}
              {output.shadow && (
                <div
                  className="m-3 h-[90px] rounded-2xl bg-[#24243b]"
                  style={{ boxShadow: output.shadow }}
                />
              )}
            </motion.div>
          )}
      </AnimatePresence>

      <div className="plugin-meta">
        {plugin.category.toUpperCase()} · {plugin.minPlan}
      </div>
    </motion.article>
  );
};

export const PluginsPage: React.FC<PluginsPageProps> = ({ currentPlan, onShowPlanLock }) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [filter, setFilter] = useState<'all' | 'unlocked' | 'locked'>('all');

  const unlockedCount = useMemo(
    () => pluginCatalog.filter((x) => hasPlanAccess(currentPlan, x.minPlan)).length,
    [currentPlan]
  );

  const visiblePlugins = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pluginCatalog.filter((p) => {
      const unlocked = hasPlanAccess(currentPlan, p.minPlan);
      return (
        (category === 'all' || p.category === category) &&
        `${p.name} ${p.desc} ${p.category}`.toLowerCase().includes(q) &&
        (filter === 'all' || (filter === 'unlocked' ? unlocked : !unlocked))
      );
    });
  }, [search, category, filter, currentPlan]);

  return (
    <div className="plugin-page">
      <motion.div
        className="plugin-hero"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="text-[10px] font-extrabold tracking-[2px] text-[#ff9eb8]">
          PS6 EXTENSIONS
        </div>
        <h1>🧩 Plugin Marketplace</h1>
        <p>
          18 fresh tools with colorful icons and real browser-side actions. Free includes 7 tools,
          Pro unlocks 6 more, and Developer unlocks all 18.
        </p>
      </motion.div>

      <motion.div
        className="current-plan mb-3.5"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
      >
        <div>
          <strong>{currentPlan}</strong>
          <small>{unlockedCount} of 18 plugins unlocked</small>
        </div>
        <span className="plan-state">{unlockedCount} UNLOCKED</span>
      </motion.div>

      <div className="plugin-toolbar">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search 18 plugins..."
          aria-label="Search plugins"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter by category"
        >
          <option value="all">All categories</option>
          <option value="utilities">Utilities</option>
          <option value="developer">Developer</option>
          <option value="text">Text &amp; Data</option>
          <option value="productivity">Productivity</option>
          <option value="design">Design</option>
        </select>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as 'all' | 'unlocked' | 'locked')}
          aria-label="Filter by lock status"
        >
          <option value="all">All plugins</option>
          <option value="unlocked">Unlocked</option>
          <option value="locked">Locked</option>
        </select>
      </div>

      <div className="plugin-grid">
        {visiblePlugins.length === 0 ? (
          <div className="plugin-empty">No plugins match your filters.</div>
        ) : (
          visiblePlugins.map((plugin, idx) => (
            <PluginCard
              key={plugin.id}
              plugin={plugin}
              index={idx}
              unlocked={hasPlanAccess(currentPlan, plugin.minPlan)}
              onLockedClick={() => onShowPlanLock(plugin.minPlan, plugin.name)}
            />
          ))
        )}
      </div>

      <p className="mt-4 text-[10px] leading-relaxed text-[#92849a]">
        Privacy: plugins run locally unless a tool says it uses an external service. QR Code Maker
        sends the entered text to a public QR service to create the QR image. Do not submit
        passwords, API keys, or private data to it.
      </p>
    </div>
  );
};
