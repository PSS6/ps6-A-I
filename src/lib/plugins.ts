export type PlanName = 'Free Plan' | 'Pro Plan' | 'Developer Plan' | 'Enterprise Plan';

export interface PluginDefinition {
  id: string;
  name: string;
  icon: string;
  category: 'productivity' | 'developer' | 'utilities' | 'text' | 'design';
  desc: string;
  minPlan: PlanName;
  placeholder: string;
  kind: string;
  options?: Array<[string, string]>;
}

export interface PluginResult {
  text?: string;
  codeBlock?: string;
  markdownRaw?: string;
  imageUrl?: string;
  color?: string;
  gradient?: string;
  shadow?: string;
  colors?: string[];
}

export const pluginCatalog: PluginDefinition[] = [
  {
    id: 'prompt',
    name: 'AI Prompt Builder',
    icon: '✦',
    category: 'productivity',
    desc: 'Turn a rough idea into a clear, detailed prompt for an AI assistant.',
    minPlan: 'Free Plan',
    placeholder: 'Example: make a modern gaming website for my team',
    kind: 'prompt',
    options: [
      ['website', 'Website'],
      ['image', 'Image'],
      ['game', 'Game'],
      ['general', 'General task'],
    ],
  },
  {
    id: 'html',
    name: 'HTML Starter Kit',
    icon: '🌐',
    category: 'developer',
    desc: 'Generate a clean responsive HTML starter page from a title and description.',
    minPlan: 'Free Plan',
    placeholder:
      'Title: My Portfolio\nDescription: dark portfolio with projects and contact section',
    kind: 'html',
  },
  {
    id: 'calc',
    name: 'Smart Calculator',
    icon: '∑',
    category: 'utilities',
    desc: 'Calculate expressions with brackets, decimals, powers and percentages.',
    minPlan: 'Free Plan',
    placeholder: '(125 * 4) / 2 + 15',
    kind: 'calc',
  },
  {
    id: 'word',
    name: 'Writing Analyzer',
    icon: '📝',
    category: 'text',
    desc: 'Count words, characters, sentences, paragraphs and estimated reading time.',
    minPlan: 'Free Plan',
    placeholder: 'Paste your writing here…',
    kind: 'word',
  },
  {
    id: 'clean',
    name: 'Text Cleaner',
    icon: '🧹',
    category: 'text',
    desc: 'Clean extra spaces, blank lines and messy copied text.',
    minPlan: 'Free Plan',
    placeholder: 'Paste messy text here…',
    kind: 'clean',
    options: [
      ['spaces', 'Fix spacing'],
      ['lines', 'Remove empty lines'],
      ['all', 'Clean all'],
    ],
  },
  {
    id: 'case',
    name: 'Case & Title Studio',
    icon: 'Aa',
    category: 'text',
    desc: 'Convert text into uppercase, lowercase, title case or sentence case.',
    minPlan: 'Free Plan',
    placeholder: 'Enter text…',
    kind: 'case',
    options: [
      ['upper', 'UPPERCASE'],
      ['lower', 'lowercase'],
      ['title', 'Title Case'],
      ['sentence', 'Sentence case'],
    ],
  },
  {
    id: 'slug',
    name: 'SEO Slug Maker',
    icon: '🔗',
    category: 'productivity',
    desc: 'Create clean, shareable URL slugs from titles.',
    minPlan: 'Free Plan',
    placeholder: 'My Awesome New Website',
    kind: 'slug',
  },
  {
    id: 'json',
    name: 'JSON Studio',
    icon: '{ }',
    category: 'developer',
    desc: 'Validate JSON and pretty-print or minify data instantly.',
    minPlan: 'Pro Plan',
    placeholder: '{"project":"PS6 AI","active":true}',
    kind: 'json',
    options: [
      ['pretty', 'Format JSON'],
      ['minify', 'Minify JSON'],
    ],
  },
  {
    id: 'base64',
    name: 'Base64 Lab',
    icon: '🔐',
    category: 'developer',
    desc: 'Encode or decode UTF-8 text using Base64 locally.',
    minPlan: 'Pro Plan',
    placeholder: 'Enter text…',
    kind: 'base64',
    options: [
      ['encode', 'Encode'],
      ['decode', 'Decode'],
    ],
  },
  {
    id: 'url',
    name: 'URL Toolkit',
    icon: '↗',
    category: 'developer',
    desc: 'Encode or decode URL components safely.',
    minPlan: 'Pro Plan',
    placeholder: 'hello world & PS6 AI',
    kind: 'url',
    options: [
      ['encode', 'Encode'],
      ['decode', 'Decode'],
    ],
  },
  {
    id: 'markdown',
    name: 'Markdown Previewer',
    icon: 'M↓',
    category: 'productivity',
    desc: 'Preview headings, bold text, lists and inline code.',
    minPlan: 'Pro Plan',
    placeholder: '# Welcome\nWrite **bold** text and a list:\n- First\n- Second',
    kind: 'markdown',
  },
  {
    id: 'unit',
    name: 'Unit Converter Pro',
    icon: '⚖️',
    category: 'utilities',
    desc: 'Convert distance, weight, volume and temperature values.',
    minPlan: 'Pro Plan',
    placeholder: '12 km mi  |  25 C F  |  5 kg lb',
    kind: 'unit',
  },
  {
    id: 'date',
    name: 'Date & Time Lab',
    icon: '🕒',
    category: 'utilities',
    desc: 'Convert dates and Unix timestamps into local, UTC and ISO formats.',
    minPlan: 'Pro Plan',
    placeholder: 'now  (or 1796500000 or 2026-12-06)',
    kind: 'date',
  },
  {
    id: 'palette',
    name: 'Color Palette Maker',
    icon: '🎨',
    category: 'design',
    desc: 'Create a coordinated five-color palette from a HEX base color.',
    minPlan: 'Developer Plan',
    placeholder: '#7c5cff',
    kind: 'palette',
  },
  {
    id: 'shadow',
    name: 'CSS Shadow Designer',
    icon: '◩',
    category: 'design',
    desc: 'Build a copy-ready CSS box-shadow from simple settings.',
    minPlan: 'Developer Plan',
    placeholder: 'Enter blur amount (example: 24)',
    kind: 'shadow',
    options: [
      ['soft', 'Soft'],
      ['glow', 'Neon glow'],
      ['deep', 'Deep'],
    ],
  },
  {
    id: 'regex',
    name: 'Regex Playground',
    icon: '.*',
    category: 'developer',
    desc: 'Test a regular expression against sample text and list matches.',
    minPlan: 'Developer Plan',
    placeholder: 'Pattern on line 1, flags on line 2, sample text below.',
    kind: 'regex',
  },
  {
    id: 'csv',
    name: 'CSV Data Converter',
    icon: '▦',
    category: 'developer',
    desc: 'Convert CSV rows into a clean JSON array, including quoted cells.',
    minPlan: 'Developer Plan',
    placeholder: 'name,score\nAli,95\nSara,98',
    kind: 'csv',
  },
  {
    id: 'qr',
    name: 'QR Code Creator',
    icon: '▦',
    category: 'utilities',
    desc: 'Create a QR image from text or a URL. Uses an external QR service.',
    minPlan: 'Developer Plan',
    placeholder: 'https://example.com',
    kind: 'qr',
  },
];

function escapeHTML(value: string): string {
  return String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c] || c
  );
}

function encodeBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary);
}

function decodeBase64Utf8(b64: string): string {
  const binary = atob(b64.trim());
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function calcSafe(source: string): string {
  const tokens = source.match(/(?:\d+(?:\.\d*)?|\.\d+)|[()+\-*/%^]/g) || [];
  if (tokens.join('') !== source.replace(/\s+/g, '')) {
    throw new Error('Use only numbers and + - * / % ^ brackets.');
  }
  let i = 0;

  function atom(): number {
    const t = tokens[i++];
    if (t === '+' || t === '-') {
      const v = atom();
      return t === '-' ? -v : v;
    }
    if (t === '(') {
      const v = expr();
      if (tokens[i++] !== ')') throw new Error('Missing closing bracket.');
      return v;
    }
    const n = Number(t);
    if (!Number.isFinite(n)) throw new Error('Invalid number.');
    return n;
  }

  function power(): number {
    let v = atom();
    if (tokens[i] === '^') {
      i++;
      v = Math.pow(v, power());
    }
    return v;
  }

  function term(): number {
    let v = power();
    while (tokens[i] && ['*', '/', '%'].includes(tokens[i])) {
      const op = tokens[i++];
      const r = power();
      if ((op === '/' || op === '%') && r === 0) {
        throw new Error('Cannot divide by zero.');
      }
      v = op === '*' ? v * r : op === '/' ? v / r : v % r;
    }
    return v;
  }

  function expr(): number {
    let v = term();
    while (tokens[i] === '+' || tokens[i] === '-') {
      const op = tokens[i++];
      const r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }

  if (!tokens.length) throw new Error('Enter an expression.');
  const result = expr();
  if (i !== tokens.length || !Number.isFinite(result)) {
    throw new Error('Invalid expression.');
  }
  return Number(result.toPrecision(12)).toString();
}

export function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' && quoted && text[i + 1] === '"') {
      cell += '"';
      i++;
    } else if (c === '"') {
      quoted = !quoted;
    } else if (c === ',' && !quoted) {
      row.push(cell);
      cell = '';
    } else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((x) => x !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += c;
    }
  }
  if (quoted) throw new Error('CSV has an unclosed quote.');
  row.push(cell);
  if (row.some((x) => x !== '')) rows.push(row);
  return rows;
}

export function unitConvert(source: string): string {
  const parts = source.trim().split(/\s+/);
  if (parts.length !== 3) {
    throw new Error('Use: value from to (example: 12 km mi).');
  }
  const value = Number(parts[0]);
  const from = parts[1].toLowerCase();
  const to = parts[2].toLowerCase();
  if (!Number.isFinite(value)) throw new Error('Enter a numeric value.');

  const maps: Record<string, Record<string, number>> = {
    length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, ft: 0.3048, in: 0.0254 },
    weight: { kg: 1, g: 0.001, mg: 0.000001, lb: 0.45359237, oz: 0.028349523125 },
    volume: { l: 1, ml: 0.001, m3: 1000, gal: 3.785411784, cup: 0.2365882365 },
  };

  let result: number;
  const category = Object.keys(maps).find((k) => from in maps[k] && to in maps[k]);
  if (category) {
    result = (value * maps[category][from]) / maps[category][to];
  } else if (['c', 'f', 'k'].includes(from) && ['c', 'f', 'k'].includes(to)) {
    const c = from === 'c' ? value : from === 'f' ? ((value - 32) * 5) / 9 : value - 273.15;
    result = to === 'c' ? c : to === 'f' ? (c * 9) / 5 + 32 : c + 273.15;
  } else {
    throw new Error(
      'Unsupported unit pair. Try m/km/cm/mm/mi/ft/in, kg/g/mg/lb/oz, l/ml/m3/gal/cup, or C/F/K.'
    );
  }
  return `${value} ${parts[1]} = ${Number(result.toPrecision(10))} ${parts[2]}`;
}

export function hexToColor(source: string): { text: string; color: string } {
  let h = source.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(h)) {
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  }
  if (!/^[0-9a-f]{6}$/i.test(h)) {
    throw new Error('Enter a valid HEX color such as #ff4f9a.');
  }
  const n = parseInt(h, 16);
  const r = n >> 16;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const d = max - min;
  const l = (max + min) / 2;
  let hue = 0;
  let sat = 0;
  if (d) {
    sat = d / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case r / 255:
        hue = ((g - b) / 255 / d + (g < b ? 6 : 0)) * 60;
        break;
      case g / 255:
        hue = ((b - r) / 255 / d + 2) * 60;
        break;
      default:
        hue = ((r - g) / 255 / d + 4) * 60;
    }
  }
  return {
    text: `HEX: #${h.toUpperCase()}\nRGB: rgb(${r}, ${g}, ${b})\nHSL: hsl(${Math.round(hue)}, ${Math.round(sat * 100)}%, ${Math.round(l * 100)}%)`,
    color: '#' + h,
  };
}

export function runPluginTool(
  plugin: PluginDefinition,
  value: string,
  option?: string
): PluginResult {
  const v = value;

  switch (plugin.kind) {
    case 'prompt': {
      const task = v.trim();
      if (!task) throw new Error('Describe your idea first.');
      const kind =
        option === 'website'
          ? 'website or web app'
          : option === 'image'
            ? 'image-generation prompt'
            : option === 'game'
              ? 'game concept or playable prototype'
              : 'task';
      return {
        text: `Create a high-quality ${kind} based on this idea:\n\n${task}\n\nRequirements:\n- Make sensible assumptions and state them briefly\n- Use a clean, modern, polished result\n- Include all essential details and edge cases\n- Keep the result practical, complete and ready to use`,
      };
    }
    case 'html': {
      const lines = v.split(/\r?\n/);
      const title = (lines.find((x) => /^title:/i.test(x)) || 'Title: My Website')
        .replace(/^title:/i, '')
        .trim();
      const desc = (
        lines.find((x) => /^description:/i.test(x)) ||
        'Description: A clean responsive landing page'
      )
        .replace(/^description:/i, '')
        .trim();
      const html = `<!doctype html>\n<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHTML(title)}</title><style>*{box-sizing:border-box}body{margin:0;font:16px/1.6 system-ui;background:#0d1020;color:#f6f4ff}main{max-width:900px;margin:12vh auto;padding:32px}h1{font-size:clamp(2.5rem,7vw,5rem);line-height:1.05}p{color:#b9b8ce;max-width:650px}.btn{display:inline-block;margin-top:18px;padding:12px 18px;border-radius:12px;background:linear-gradient(110deg,#9a78ff,#50d8cf);color:#111;text-decoration:none;font-weight:700}</style></head><body><main><h1>${escapeHTML(title)}</h1><p>${escapeHTML(desc)}</p><a class="btn" href="#projects">Explore more</a></main></body></html>`;
      return {
        text: 'HTML starter generated. Copy the code below into your .html file.',
        codeBlock: html,
      };
    }
    case 'clean': {
      if (!v.trim()) throw new Error('Paste some text first.');
      const text =
        option === 'spaces'
          ? v
              .replace(/[ \t]+/g, ' ')
              .replace(/ *\n */g, '\n')
              .trim()
          : option === 'lines'
            ? v
                .split(/\r?\n/)
                .filter((x) => x.trim())
                .join('\n')
            : v
                .split(/\r?\n/)
                .map((x) => x.replace(/[ \t]+/g, ' ').trim())
                .filter(Boolean)
                .join('\n');
      return { text };
    }
    case 'palette': {
      hexToColor(v);
      const hex = v.trim().replace(/^#/, '');
      const fullHex =
        hex.length === 3
          ? hex
              .split('')
              .map((c) => c + c)
              .join('')
          : hex;
      const n = parseInt(fullHex, 16);
      const r = n >> 16;
      const g = (n >> 8) & 255;
      const b = n & 255;
      const rgbToHex = (rv: number, gv: number, bv: number) =>
        '#' +
        [rv, gv, bv]
          .map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0'))
          .join('');
      const colors = [
        rgbToHex(r, g, b),
        rgbToHex(r * 0.78 + 255 * 0.22, g * 0.78 + 255 * 0.22, b * 0.78 + 255 * 0.22),
        rgbToHex(r * 0.55, g * 0.55, b * 0.55),
        rgbToHex((r + g) / 2, (g + b) / 2, (b + r) / 2),
        rgbToHex(255 - r, 255 - g, 255 - b),
      ];
      return { text: 'Palette: ' + colors.join('  '), colors };
    }
    case 'shadow': {
      const blur = Math.max(1, Math.min(80, Number(v) || 24));
      const shadowVal =
        option === 'glow'
          ? `0 0 ${blur}px #8b72ff, 0 0 ${blur * 1.8}px #38d9d2`
          : option === 'deep'
            ? `0 18px ${blur}px rgba(0,0,0,.48)`
            : `0 8px ${blur}px rgba(0,0,0,.22)`;
      return { text: `box-shadow: ${shadowVal};`, shadow: shadowVal };
    }
    case 'date': {
      const raw = v.trim();
      const n = Number(raw);
      const d =
        raw.toLowerCase() === 'now'
          ? new Date()
          : Number.isFinite(n) && raw !== ''
            ? new Date(Math.abs(n) < 1e12 ? n * 1000 : n)
            : new Date(raw);
      if (!raw || Number.isNaN(d.getTime())) {
        throw new Error('Enter now, a Unix timestamp, or a valid date.');
      }
      return {
        text: `Local: ${d.toLocaleString()}\nUTC: ${d.toUTCString()}\nISO: ${d.toISOString()}\nUnix seconds: ${Math.floor(d.getTime() / 1000)}\nUnix milliseconds: ${d.getTime()}`,
      };
    }
    case 'calc':
      return { text: calcSafe(v) };
    case 'word': {
      const words = v.trim() ? v.trim().split(/\s+/).length : 0;
      const paragraphs = v.trim()
        ? v
            .trim()
            .split(/\r?\n\s*\r?\n/)
            .filter((x) => x.trim()).length
        : 0;
      return {
        text: `Words: ${words}\nCharacters: ${v.length}\nCharacters (no spaces): ${v.replace(/\s/g, '').length}\nLines: ${v ? v.split(/\r?\n/).length : 0}\nParagraphs: ${paragraphs}\nSentences: ${(v.match(/[.!?]+/g) || []).length}\nReading time: ${Math.max(1, Math.ceil(words / 200))} min`,
      };
    }
    case 'case': {
      const text =
        option === 'upper'
          ? v.toUpperCase()
          : option === 'lower'
            ? v.toLowerCase()
            : option === 'title'
              ? v.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
              : v.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, (c) => c.toUpperCase());
      return { text };
    }
    case 'slug': {
      const slug = v
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      if (!slug) throw new Error('Enter a title first.');
      return { text: slug };
    }
    case 'json': {
      const obj = JSON.parse(v);
      return { text: option === 'minify' ? JSON.stringify(obj) : JSON.stringify(obj, null, 2) };
    }
    case 'base64':
      return {
        text: option === 'decode' ? decodeBase64Utf8(v) : encodeBase64Utf8(v),
      };
    case 'url':
      return {
        text: option === 'decode' ? decodeURIComponent(v) : encodeURIComponent(v),
      };
    case 'markdown':
      return {
        text: 'Markdown preview rendered below.',
        markdownRaw: v,
      };
    case 'unit':
      return { text: unitConvert(v) };
    case 'regex': {
      const lines = v.split(/\r?\n/);
      if (lines.length < 3) {
        throw new Error('Enter pattern, flags, and sample text on separate lines.');
      }
      const pattern = lines[0];
      const flags = lines[1].trim();
      const text = lines.slice(2).join('\n');
      const re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g');
      const matches = [...text.matchAll(re)];
      return {
        text: matches.length
          ? matches.map((m) => `Match: ${m[0]} · Index: ${m.index}`).join('\n')
          : 'No matches found. The expression is valid.',
      };
    }
    case 'qr': {
      if (!v.trim()) throw new Error('Enter text or a URL.');
      return {
        text: 'QR image generated through the public QR service. Avoid private information.',
        imageUrl:
          'https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=' +
          encodeURIComponent(v.trim()),
      };
    }
    case 'csv': {
      const rows = csvRows(v);
      if (rows.length < 2) {
        throw new Error('CSV needs a header row and at least one data row.');
      }
      const headers = rows[0].map((h, i) => h.trim() || 'column_' + (i + 1));
      const result = rows
        .slice(1)
        .map((row) => Object.fromEntries(headers.map((h, i) => [h, row[i] ?? ''])));
      return { text: JSON.stringify(result, null, 2) };
    }
    default:
      throw new Error('This plugin is not available.');
  }
}
