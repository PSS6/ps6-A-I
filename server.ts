import 'dotenv/config';
import express from 'express';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_BASE_URL = 'https://api.xkiro.com/v1';
const XKIRO_IMAGE_BASE_URL = 'https://api.xkiro.com/v1';
const PORT = Number(process.env.PORT) || 3000;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const JOB_ID_PATTERN = /^[a-zA-Z0-9._-]{1,128}$/;

const DEFAULT_ALLOWED_HOSTS = [
  'api.xkiro.com',
  'api.openai.com',
  'openrouter.ai',
  'api.groq.com',
  'api.together.xyz',
  'api.deepseek.com',
  'api.mistral.ai',
  'api.fireworks.ai',
  'api.perplexity.ai',
];

function getAllowedHosts(): Set<string> {
  const extra = (process.env.ALLOWED_API_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  return new Set([...DEFAULT_ALLOWED_HOSTS, ...extra]);
}

function isBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === 'metadata.google.internal'
  ) {
    return true;
  }
  return net.isIP(lower) !== 0;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^::ffff:/, '');
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (
      normalized.startsWith('fe8') ||
      normalized.startsWith('fe9') ||
      normalized.startsWith('fea') ||
      normalized.startsWith('feb')
    ) {
      return true;
    }
    if (normalized.startsWith('ff')) return true;
    return false;
  }
  return true;
}

async function assertPublicHttpsUrl(rawUrl: unknown): Promise<URL> {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new Error('Image URL is required.');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid image URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Image URL must use https://.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Image URL must not include credentials.');
  }
  if (parsed.port && parsed.port !== '443') {
    throw new Error('Image URL must use standard HTTPS port 443.');
  }
  if (isBlockedHost(parsed.hostname)) {
    throw new Error('Image URL host is not permitted.');
  }
  const records = await dns.lookup(parsed.hostname, { all: true });
  if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
    throw new Error('Image URL resolved to a restricted network address.');
  }
  return parsed;
}

function resolveUpstreamUrl(rawBaseUrl: unknown): string {
  const candidate =
    typeof rawBaseUrl === 'string' && rawBaseUrl.trim() ? rawBaseUrl.trim() : DEFAULT_BASE_URL;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('Invalid API Base URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('API Base URL must use https://.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('API Base URL must not include embedded credentials.');
  }
  if (parsed.port && parsed.port !== '443') {
    throw new Error('API Base URL must use standard HTTPS port 443.');
  }
  if (isBlockedHost(parsed.hostname)) {
    throw new Error('API Base URL host is not permitted.');
  }

  const allowed = getAllowedHosts();
  if (!allowed.has(parsed.hostname.toLowerCase())) {
    throw new Error(
      `API host "${parsed.hostname}" is not in the server allowlist. Use https://api.xkiro.com/v1 or add the host to ALLOWED_API_HOSTS.`
    );
  }

  let pathname = parsed.pathname.replace(/\/+$/, '');
  if (!/\/v1$/i.test(pathname)) {
    pathname += '/v1';
  }

  return `${parsed.origin}${pathname}/chat/completions`;
}

function extractBearerToken(headerValue: string | undefined): string {
  if (!headerValue) return '';
  const match = headerValue.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

function extractClientApiKey(req: express.Request): string {
  const custom = req.headers['x-provider-api-key'];
  if (typeof custom === 'string' && custom.trim()) {
    return custom.trim();
  }
  return extractBearerToken(req.headers.authorization);
}

function parseUpstreamError(status: number, text: string, model?: string): string {
  let rawMessage = '';
  try {
    const parsed = JSON.parse(text) as {
      error?: { message?: string; code?: string; type?: string };
      message?: string;
      detail?: string;
    };
    rawMessage = parsed.error?.message || parsed.message || parsed.detail || '';
  } catch {
    const cleaned = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleaned) rawMessage = cleaned.slice(0, 260);
  }

  const detail = rawMessage || `HTTP ${status}`;

  if (status === 401) {
    return `Invalid or disabled XKiro API key (${detail}).`;
  }
  if (status === 403) {
    const isPaidImageModel = model && model !== 'sensenova/sensenova-u1.5-lite';
    if (isPaidImageModel) {
      return `Access denied for paid model "${model}" (HTTP 403: ${detail}). Switch to the free "sensenova/sensenova-u1.5-lite" model or top up your XKiro wallet.`;
    }
    return `XKiro blocked this request (HTTP 403: ${detail}). Check that your API key has Image Generation access on XKiro.`;
  }
  if (status === 402 || status === 429) {
    return `Insufficient quota or rate limit reached (${detail}).`;
  }
  return `XKiro API error (HTTP ${status}): ${detail}`;
}

function resolveImageApiKey(req: express.Request): string {
  return (
    extractClientApiKey(req) ||
    process.env.XKIRO_IMAGE_API_KEY?.trim() ||
    process.env.XKIRO_API_KEY?.trim() ||
    ''
  );
}

// =========================================================================
// ZERO-DEPENDENCY PKZIP BUILDER (Deflate compression via built-in node:zlib)
// =========================================================================
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeCrc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

interface ZipEntryInput {
  name: string;
  data: Buffer;
}

function createZipBuffer(entries: ZipEntryInput[]): Buffer {
  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanName = entry.name.replace(/\\/g, '/').replace(/^\/+/, '');
    const nameBuf = Buffer.from(cleanName, 'utf8');
    const raw = entry.data;
    const crc = computeCrc32(raw);

    // Skip deflate for already-compressed formats or tiny files for speed
    const isCompressedExt = /\.(png|jpg|jpeg|webp|gif|zip|gz|woff2|mp4|webm|mp3)$/i.test(cleanName);
    const shouldDeflate = !isCompressedExt && raw.length > 64;
    const payload = shouldDeflate ? zlib.deflateRawSync(raw, { level: 6 }) : raw;
    const method = shouldDeflate ? 8 : 0;

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, payload);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

const EXPORT_ROOT_FILES = [
  'server.ts',
  'index.html',
  'tsconfig.json',
  'vite.config.ts',
  'metadata.json',
  '.env.example',
  '.gitignore',
  'firebase-applet-config.json',
  'firebase-blueprint.json',
  'firestore.rules',
];

const EXPORT_ROOT_DIRS = ['src', 'public'];
const MAX_EXPORT_SINGLE_FILE_BYTES = 15 * 1024 * 1024;
const MAX_EXPORT_TOTAL_BYTES = 45 * 1024 * 1024;

function isForbiddenExportName(name: string): boolean {
  const lower = name.toLowerCase();
  if (lower === '.env' || (lower.startsWith('.env.') && lower !== '.env.example')) return true;
  if (lower === 'node_modules' || lower === 'dist' || lower === '.git' || lower === '.aistudio') {
    return true;
  }
  if (lower.endsWith('.pem') || lower.endsWith('.key') || lower.includes('service-account')) {
    return true;
  }
  return false;
}

function collectProjectExportEntries(rootDir: string): ZipEntryInput[] {
  const entries: ZipEntryInput[] = [];
  const rootPrefix = rootDir.endsWith(path.sep) ? rootDir : `${rootDir}${path.sep}`;
  let totalBytes = 0;

  const pushFile = (absPath: string, zipRelPath: string) => {
    const resolved = path.resolve(absPath);
    if (!resolved.startsWith(rootPrefix)) return;
    const baseName = path.basename(resolved);
    if (isForbiddenExportName(baseName)) return;
    const stat = fs.lstatSync(resolved);
    if (!stat.isFile() || stat.isSymbolicLink()) return;
    if (stat.size > MAX_EXPORT_SINGLE_FILE_BYTES) return;
    if (totalBytes + stat.size > MAX_EXPORT_TOTAL_BYTES) return;
    const data = fs.readFileSync(resolved);
    totalBytes += data.length;
    entries.push({ name: `ps6-ai-local/${zipRelPath}`, data });
  };

  for (const fileName of EXPORT_ROOT_FILES) {
    const full = path.join(rootDir, fileName);
    if (fs.existsSync(full)) {
      pushFile(full, fileName);
    }
  }

  // Export package.json with an extra optimized "local" script for instant LAN hosting
  const pkgPath = path.join(rootDir, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
        name?: string;
        scripts?: Record<string, string>;
        [key: string]: unknown;
      };
      const localPkg = {
        ...pkg,
        name: 'ps6-ai-local',
        scripts: {
          ...(pkg.scripts || {}),
          local: 'vite build && tsx server.ts',
          'local:prod': 'vite build && NODE_ENV=production tsx server.ts',
        },
      };
      entries.push({
        name: 'ps6-ai-local/package.json',
        data: Buffer.from(`${JSON.stringify(localPkg, null, 2)}\n`, 'utf8'),
      });
    } catch {
      pushFile(pkgPath, 'package.json');
    }
  }

  const walkDir = (dirAbs: string, relBase: string) => {
    const resolvedDir = path.resolve(dirAbs);
    if (!resolvedDir.startsWith(rootPrefix)) return;
    const items = fs.readdirSync(resolvedDir, { withFileTypes: true });
    for (const item of items) {
      if (item.isSymbolicLink() || isForbiddenExportName(item.name)) continue;
      const childAbs = path.join(resolvedDir, item.name);
      const childRel = `${relBase}/${item.name}`;
      if (item.isDirectory()) {
        walkDir(childAbs, childRel);
      } else if (item.isFile()) {
        pushFile(childAbs, childRel);
      }
    }
  };

  for (const dirName of EXPORT_ROOT_DIRS) {
    const dirAbs = path.join(rootDir, dirName);
    if (fs.existsSync(dirAbs) && fs.lstatSync(dirAbs).isDirectory()) {
      walkDir(dirAbs, dirName);
    }
  }

  return entries;
}

function getLanIpv4Addresses(): string[] {
  const ifaces = os.networkInterfaces();
  const out: string[] = [];
  for (const list of Object.values(ifaces)) {
    if (!list) continue;
    for (const addr of list) {
      if (addr.family === 'IPv4' && !addr.internal) {
        out.push(addr.address);
      }
    }
  }
  return out;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/config', (_req, res) => {
    const hasChatKey = Boolean(process.env.XKIRO_API_KEY?.trim());
    const hasDedicatedImageKey = Boolean(process.env.XKIRO_IMAGE_API_KEY?.trim());
    res.json({
      hasServerKey: hasChatKey,
      hasServerImageKey: hasDedicatedImageKey || hasChatKey,
      usingSharedServerKey: !hasDedicatedImageKey && hasChatKey,
    });
  });

  // =========================================================================
  // EXISTING CHAT PROXY (Strictly separate from Image Studio API key)
  // =========================================================================
  app.post('/api/chat/completions', async (req, res) => {
    const clientKey = extractClientApiKey(req);
    const apiKey = clientKey || process.env.XKIRO_API_KEY?.trim() || '';

    if (!apiKey) {
      res.status(401).json({
        error: {
          message: 'API key missing. Add your XKIRO API key in Settings or set XKIRO_API_KEY.',
        },
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: { message: 'Invalid JSON request body.' } });
      return;
    }

    let upstreamUrl: string;
    try {
      upstreamUrl = resolveUpstreamUrl(body.baseUrl);
    } catch (err) {
      res.status(400).json({
        error: { message: err instanceof Error ? err.message : 'Invalid Base URL.' },
      });
      return;
    }

    const model = typeof body.model === 'string' ? body.model.trim() : '';
    if (!model || model.length > 200) {
      res.status(400).json({ error: { message: 'A valid chat model ID is required.' } });
      return;
    }

    if (!Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > 200) {
      res.status(400).json({ error: { message: 'Messages must be a non-empty array.' } });
      return;
    }

    const sanitizedMessages: Array<{ role: string; content: string }> = [];
    for (const item of body.messages) {
      if (!item || typeof item !== 'object') {
        res.status(400).json({ error: { message: 'Invalid message entry.' } });
        return;
      }
      const role = (item as Record<string, unknown>).role;
      const content = (item as Record<string, unknown>).content;
      if (
        (role !== 'system' && role !== 'user' && role !== 'assistant') ||
        typeof content !== 'string'
      ) {
        res
          .status(400)
          .json({ error: { message: 'Each message must have valid role and content.' } });
        return;
      }
      sanitizedMessages.push({ role, content });
    }

    const rawMaxTokens = Number(body.max_tokens);
    const maxTokens = Number.isFinite(rawMaxTokens)
      ? Math.max(1, Math.min(16384, Math.floor(rawMaxTokens)))
      : 4096;
    const stream = body.stream === true;

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });

    try {
      const upstream = await fetch(upstreamUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          ...(stream ? { Accept: 'text/event-stream' } : { Accept: 'application/json' }),
        },
        body: JSON.stringify({
          model,
          messages: sanitizedMessages,
          max_tokens: maxTokens,
          stream,
        }),
        redirect: 'error',
        signal: controller.signal,
      });

      if (!upstream.ok) {
        const text = await upstream.text().catch(() => '');
        let message = `Upstream API error (HTTP ${upstream.status})`;
        try {
          const parsed = JSON.parse(text) as { error?: { message?: string }; message?: string };
          message = parsed.error?.message || parsed.message || message;
        } catch {
          if (text.trim()) message = text.trim().slice(0, 400);
        }
        res.status(upstream.status).json({ error: { message } });
        return;
      }

      const contentType = upstream.headers.get('content-type') || '';
      if (stream && upstream.body && contentType.includes('text/event-stream')) {
        res.status(200);
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders?.();

        const reader = upstream.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            res.write(Buffer.from(value));
          }
        }
        res.end();
        return;
      }

      const jsonText = await upstream.text();
      res
        .status(upstream.status)
        .setHeader('Content-Type', contentType || 'application/json; charset=utf-8')
        .send(jsonText);
    } catch (err) {
      if (controller.signal.aborted) {
        return;
      }
      const message =
        err instanceof Error ? err.message : 'Could not reach the upstream AI provider.';
      if (!res.headersSent) {
        res.status(502).json({ error: { message: `Proxy error: ${message}` } });
      } else {
        res.end();
      }
    }
  });

  // =========================================================================
  // DEDICATED XKIRO IMAGE STUDIO API PROXY
  // Strictly isolated from chat API key (uses client Bearer or XKIRO_IMAGE_API_KEY)
  // =========================================================================
  app.post('/api/images/test', async (req, res) => {
    const imageApiKey = resolveImageApiKey(req);

    if (!imageApiKey) {
      res.status(401).json({
        connected: false,
        error: {
          message:
            'Image Generation API key is missing. Paste your XKiro Image API key in Settings.',
        },
      });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      // Probe GET /images/generations/connection-check:
      // XKiro verifies Bearer auth first (401/403 on bad key, 404/400 when authenticated)
      // without triggering or billing a real image generation job.
      const upstream = await fetch(`${XKIRO_IMAGE_BASE_URL}/images/generations/connection-check`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${imageApiKey}`,
          Accept: 'application/json',
          'User-Agent': 'PS6-AI/1.0',
        },
        redirect: 'error',
        signal: controller.signal,
      });

      const text = await upstream.text().catch(() => '');
      if (upstream.status === 401 || upstream.status === 403 || upstream.status === 402 || upstream.status === 429) {
        res.status(200).json({
          connected: false,
          upstreamStatus: upstream.status,
          error: { message: parseUpstreamError(upstream.status, text) },
        });
        return;
      }

      if (upstream.ok || upstream.status === 404 || upstream.status === 400) {
        res.json({
          connected: true,
          provider: 'XKiro',
          endpoint: `${XKIRO_IMAGE_BASE_URL}/images/generations`,
        });
        return;
      }

      res.status(200).json({
        connected: false,
        upstreamStatus: upstream.status,
        error: { message: parseUpstreamError(upstream.status, text) },
      });
    } catch (err) {
      const message =
        err instanceof Error && err.name === 'AbortError'
          ? 'Connection test timed out after 15 seconds.'
          : err instanceof Error
            ? err.message
            : 'Network error while testing XKiro Image API.';
      if (!res.headersSent) {
        res.status(502).json({ connected: false, error: { message } });
      }
    } finally {
      clearTimeout(timeout);
    }
  });

  app.post('/api/images/generations', async (req, res) => {
    const imageApiKey = resolveImageApiKey(req);

    if (!imageApiKey) {
      res.status(401).json({
        error: {
          message:
            'Image Generation API key is missing. Open Settings → Image Generation API and save your XKiro key.',
        },
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: { message: 'Invalid JSON request body.' } });
      return;
    }

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt || prompt.length > 4000) {
      res
        .status(400)
        .json({ error: { message: 'Please enter an image prompt (1–4000 characters).' } });
      return;
    }

    const model =
      typeof body.model === 'string' && body.model.trim()
        ? body.model.trim()
        : 'sensenova/sensenova-u1.5-lite';
    if (model.length > 150) {
      res.status(400).json({ error: { message: 'Invalid image model ID.' } });
      return;
    }

    const size = typeof body.size === 'string' ? body.size.trim() : '';
    const aspectRatio = typeof body.aspect_ratio === 'string' ? body.aspect_ratio.trim() : '';

    // Official XKiro POST /v1/images/generations payload uses model, prompt, n, size
    const primaryPayload: Record<string, unknown> = {
      model,
      prompt,
      n: 1,
      ...(size ? { size } : {}),
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    const postToXkiro = async (reqPayload: Record<string, unknown>) =>
      fetch(`${XKIRO_IMAGE_BASE_URL}/images/generations`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${imageApiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'PS6-AI/1.0',
        },
        body: JSON.stringify(reqPayload),
        redirect: 'error',
        signal: controller.signal,
      });

    try {
      let upstream = await postToXkiro(primaryPayload);
      let text = await upstream.text().catch(() => '');

      // Retry with aspect_ratio (or minimal payload) if a model rejects size
      if (upstream.status === 400 && size && /size|dimension|invalid|unknown/i.test(text)) {
        const fallbackPayload: Record<string, unknown> = aspectRatio
          ? { model, prompt, aspect_ratio: aspectRatio }
          : { model, prompt };
        upstream = await postToXkiro(fallbackPayload);
        text = await upstream.text().catch(() => '');
      }

      if (!upstream.ok) {
        // Return HTTP 200 with ok:false + upstreamStatus so hosting gateways never strip 403/401 JSON details
        res.status(200).json({
          ok: false,
          upstreamStatus: upstream.status,
          error: { message: parseUpstreamError(upstream.status, text, model) },
        });
        return;
      }

      res
        .status(upstream.status)
        .setHeader(
          'Content-Type',
          upstream.headers.get('content-type') || 'application/json; charset=utf-8'
        )
        .send(text);
    } catch (err) {
      if (controller.signal.aborted && res.writableEnded) return;
      const message =
        err instanceof Error && err.name === 'AbortError'
          ? 'Image generation request timed out. Please try again.'
          : err instanceof Error
            ? `Network error: ${err.message}`
            : 'Could not reach XKiro Image API.';
      if (!res.headersSent) {
        res.status(502).json({ error: { message } });
      }
    } finally {
      clearTimeout(timeout);
    }
  });

  app.get('/api/images/generations/:jobId', async (req, res) => {
    const imageApiKey = resolveImageApiKey(req);

    if (!imageApiKey) {
      res.status(401).json({
        error: { message: 'Image Generation API key is missing.' },
      });
      return;
    }

    const jobId = String(req.params.jobId || '').trim();
    if (!JOB_ID_PATTERN.test(jobId)) {
      res.status(400).json({ error: { message: 'Invalid image generation job ID.' } });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      const upstream = await fetch(
        `${XKIRO_IMAGE_BASE_URL}/images/generations/${encodeURIComponent(jobId)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${imageApiKey}`,
            Accept: 'application/json',
            'User-Agent': 'PS6-AI/1.0',
          },
          redirect: 'error',
          signal: controller.signal,
        }
      );

      const text = await upstream.text().catch(() => '');
      if (!upstream.ok) {
        res.status(200).json({
          ok: false,
          upstreamStatus: upstream.status,
          error: { message: parseUpstreamError(upstream.status, text) },
        });
        return;
      }

      res
        .status(upstream.status)
        .setHeader(
          'Content-Type',
          upstream.headers.get('content-type') || 'application/json; charset=utf-8'
        )
        .send(text);
    } catch (err) {
      if (controller.signal.aborted && res.writableEnded) return;
      const message =
        err instanceof Error && err.name === 'AbortError'
          ? 'Polling timed out while checking image status.'
          : err instanceof Error
            ? `Network error while polling: ${err.message}`
            : 'Could not poll XKiro Image API.';
      if (!res.headersSent) {
        res.status(502).json({ error: { message } });
      }
    } finally {
      clearTimeout(timeout);
    }
  });

  function detectImageMime(buffer: Buffer, headerMime: string): string | null {
    const cleanHeader = headerMime.split(';')[0].trim().toLowerCase();
    if (cleanHeader.startsWith('image/')) return cleanHeader;
    if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
      return 'image/png';
    }
    if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return 'image/jpeg';
    }
    if (
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    ) {
      return 'image/webp';
    }
    if (buffer.length >= 6 && (buffer.toString('ascii', 0, 6) === 'GIF87a' || buffer.toString('ascii', 0, 6) === 'GIF89a')) {
      return 'image/gif';
    }
    return null;
  }

  // Safe image binary proxy so Preview, Download & Save to Gallery work even when CDNs block browser CORS/CORP
  app.post('/api/images/fetch', async (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    let currentUrl: URL;
    try {
      currentUrl = await assertPublicHttpsUrl(body?.url);
    } catch (err) {
      res.status(400).json({
        error: { message: err instanceof Error ? err.message : 'Invalid image URL.' },
      });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      let upstream: globalThis.Response | null = null;
      const maxRedirects = 3;

      for (let hop = 0; hop <= maxRedirects; hop++) {
        const resp = await fetch(currentUrl.toString(), {
          method: 'GET',
          headers: {
            Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8',
            'User-Agent': 'PS6-AI/1.0',
          },
          redirect: 'manual',
          signal: controller.signal,
        });

        if (resp.status >= 300 && resp.status < 400) {
          const location = resp.headers.get('location');
          if (!location || hop === maxRedirects) {
            res.status(502).json({ error: { message: 'Image host redirected too many times.' } });
            return;
          }
          const nextAbsolute = new URL(location, currentUrl).toString();
          currentUrl = await assertPublicHttpsUrl(nextAbsolute);
          continue;
        }

        upstream = resp;
        break;
      }

      if (!upstream) {
        res.status(502).json({ error: { message: 'Could not reach image host.' } });
        return;
      }

      if (!upstream.ok) {
        res.status(200).json({
          ok: false,
          error: { message: `Image host returned HTTP ${upstream.status}.` },
        });
        return;
      }

      const declaredLength = Number(upstream.headers.get('content-length') || 0);
      if (declaredLength > MAX_IMAGE_BYTES) {
        res.status(413).json({ error: { message: 'Image exceeds the 20 MB download limit.' } });
        return;
      }

      const chunks: Buffer[] = [];
      let total = 0;
      if (upstream.body) {
        const reader = upstream.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            total += value.byteLength;
            if (total > MAX_IMAGE_BYTES) {
              controller.abort();
              res.status(413).json({ error: { message: 'Image exceeds the 20 MB download limit.' } });
              return;
            }
            chunks.push(Buffer.from(value));
          }
        }
      }

      const buffer = Buffer.concat(chunks);
      const headerMime = (upstream.headers.get('content-type') || '').toLowerCase();
      const detectedMime = detectImageMime(buffer, headerMime);
      if (!detectedMime) {
        res.status(415).json({ error: { message: 'Remote URL did not return a valid image.' } });
        return;
      }

      res
        .status(200)
        .setHeader('Content-Type', detectedMime)
        .setHeader('Cache-Control', 'no-store')
        .send(buffer);
    } catch (err) {
      if (controller.signal.aborted && res.writableEnded) return;
      const message =
        err instanceof Error ? err.message : 'Failed to fetch image from host.';
      if (!res.headersSent) {
        res.status(502).json({ error: { message } });
      }
    } finally {
      clearTimeout(timeout);
    }
  });

  // =========================================================================
  // LOCAL NETWORK FULL-PROJECT ZIP EXPORTER (No private secrets ever included)
  // =========================================================================
  app.post('/api/local-export', (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
        includeHistory?: unknown;
        history?: unknown;
        preferences?: unknown;
      };

      const entries = collectProjectExportEntries(__dirname);

      // Sanitize optional chat & creator history snapshot (explicitly strips any secret fields)
      const includeHistory = body.includeHistory !== false;
      const safeHistory: Array<{
        id: number;
        title: string;
        messages: Array<{ role: 'user' | 'assistant'; text: string; fileName?: string }>;
      }> = [];

      if (includeHistory && Array.isArray(body.history)) {
        for (const rawItem of body.history.slice(0, 100)) {
          if (!rawItem || typeof rawItem !== 'object') continue;
          const item = rawItem as Record<string, unknown>;
          const id = Number(item.id);
          const title = typeof item.title === 'string' ? item.title.slice(0, 200) : 'Saved Chat';
          const rawMessages = Array.isArray(item.messages) ? item.messages : [];
          const messages = rawMessages
            .slice(-150)
            .map((m) => {
              if (!m || typeof m !== 'object') return null;
              const msg = m as Record<string, unknown>;
              const role = msg.role === 'assistant' ? 'assistant' : 'user';
              const text = typeof msg.text === 'string' ? msg.text.slice(0, 50_000) : '';
              const fileName =
                typeof msg.fileName === 'string' && msg.fileName.trim()
                  ? msg.fileName.slice(0, 200)
                  : undefined;
              return fileName ? { role, text, fileName } : { role, text };
            })
            .filter(
              (m): m is { role: 'user' | 'assistant'; text: string; fileName?: string } =>
                m !== null
            );
          safeHistory.push({
            id: Number.isFinite(id) && id > 0 ? id : Date.now(),
            title,
            messages,
          });
        }
      }

      const rawPrefs =
        body.preferences && typeof body.preferences === 'object'
          ? (body.preferences as Record<string, unknown>)
          : {};

      const seedPayload = {
        exportedAt: new Date().toISOString(),
        app: 'PS6 AI — Beyond Intelligence',
        preferences: {
          displayName:
            typeof rawPrefs.displayName === 'string' ? rawPrefs.displayName.slice(0, 80) : undefined,
          baseUrl: typeof rawPrefs.baseUrl === 'string' ? rawPrefs.baseUrl.slice(0, 200) : undefined,
          chatModel:
            typeof rawPrefs.chatModel === 'string' ? rawPrefs.chatModel.slice(0, 120) : undefined,
          imageModel:
            typeof rawPrefs.imageModel === 'string' ? rawPrefs.imageModel.slice(0, 120) : undefined,
          planName:
            typeof rawPrefs.planName === 'string' ? rawPrefs.planName.slice(0, 40) : undefined,
          planPrice:
            typeof rawPrefs.planPrice === 'string' ? rawPrefs.planPrice.slice(0, 40) : undefined,
        },
        history: safeHistory,
      };

      const seedJson = Buffer.from(`${JSON.stringify(seedPayload, null, 2)}\n`, 'utf8');
      entries.push({ name: 'ps6-ai-local/public/local-seed.json', data: seedJson });
      entries.push({ name: 'ps6-ai-local/local-history-backup.json', data: seedJson });

      const readme = `# PS6 AI — Local Network & Offline Bundle

Everything you need to run **PS6 AI** locally on your PC, Mac, or Linux machine and share it over your Wi-Fi / LAN network.

## Requirements
- **Node.js 20 or newer** (https://nodejs.org)

## Quick Start (3 Steps)
1. **Configure API Keys (optional before launch)**
   Copy \`.env.example\` to \`.env\` and paste your \`XKIRO_API_KEY\` (and optionally \`XKIRO_IMAGE_API_KEY\`).
   *(You can also skip this file and enter your key directly inside the **Settings** page after launch.)*

2. **Install dependencies**
   \`\`\`bash
   npm install
   \`\`\`

3. **Build & Run (Speed-Optimized for LAN)**
   \`\`\`bash
   npm run local:prod
   \`\`\`
   *(Or on Windows, double-click **start-local.bat**. On Mac/Linux, run \`./start-local.sh\`.)*

## Access on Local Network (Phones / Other PCs on same Wi-Fi)
When the server starts, it prints both:
- \`http://localhost:3000\` (this machine)
- \`http://<YOUR-LAN-IP>:3000\` (any device on the same Wi-Fi / LAN)

## Included History Backup
- \`public/local-seed.json\` automatically imports your exported chat & creator history (${safeHistory.length} conversation${safeHistory.length === 1 ? '' : 's'}) and model preferences the first time you open the app locally.
- \`local-history-backup.json\` is a standalone readable backup copy in the root folder.

## Security Note
Private server API keys are intentionally excluded from this ZIP export. All API routes (\`/api/chat/completions\`, \`/api/images/generations\`, \`/api/images/fetch\`, \`/api/config\`) and Firebase client configs are already wired and ready.
`;

      const startBat = `@echo off
title PS6 AI - Local Network Server
echo.
echo  ========================================
echo   PS6 AI - Beyond Intelligence (Local)
echo  ========================================
echo.
if not exist node_modules (
  echo [1/3] Installing dependencies...
  call npm install
  if errorlevel 1 (
    echo npm install failed. Make sure Node.js 20+ is installed.
    pause
    exit /b 1
  )
)
echo [2/3] Building speed-optimized production bundle...
call npm run build
if errorlevel 1 (
  echo Build failed.
  pause
  exit /b 1
)
echo [3/3] Starting PS6 AI on your local network...
set NODE_ENV=production
call npx tsx server.ts
pause
`;

      const startSh = `#!/usr/bin/env bash
set -e
echo ""
echo "========================================"
echo "  PS6 AI - Beyond Intelligence (Local)"
echo "========================================"
echo ""
if [ ! -d "node_modules" ]; then
  echo "[1/3] Installing dependencies..."
  npm install
fi
echo "[2/3] Building speed-optimized production bundle..."
npm run build
echo "[3/3] Starting PS6 AI on your local network..."
NODE_ENV=production npx tsx server.ts
`;

      entries.push({ name: 'ps6-ai-local/README-LOCAL.md', data: Buffer.from(readme, 'utf8') });
      entries.push({ name: 'ps6-ai-local/start-local.bat', data: Buffer.from(startBat, 'utf8') });
      entries.push({ name: 'ps6-ai-local/start-local.sh', data: Buffer.from(startSh, 'utf8') });

      const zipBuffer = createZipBuffer(entries);
      res
        .status(200)
        .setHeader('Content-Type', 'application/zip')
        .setHeader('Content-Disposition', 'attachment; filename="ps6-ai-local-bundle.zip"')
        .setHeader('Content-Length', String(zipBuffer.length))
        .setHeader('X-Bundle-Files', String(entries.length))
        .setHeader('Cache-Control', 'no-store')
        .send(zipBuffer);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to build local ZIP bundle.';
      res.status(500).json({ error: { message } });
    }
  });

  const isProduction = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    // Speed-optimized static serving: immutable cache for hashed Vite assets
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
        etag: true,
      })
    );
    app.use(express.static(distDir, { etag: true, maxAge: '10m' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PS6 AI server listening on http://localhost:${PORT}`);
    const lanIps = getLanIpv4Addresses();
    for (const ip of lanIps) {
      console.log(`  LAN Network URL: http://${ip}:${PORT}`);
    }
  });
}

void startServer();
