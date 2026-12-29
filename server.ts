import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const MODEL_CANDIDATES = ['gemini-helium', 'gemini-3.5-flash-lite'] as const;
const RATE_LIMIT_COOLDOWN_MS = 15 * 60 * 1000;
const GEMINI_TIMEOUT_MS = 12 * 1000;

interface QuotePayload {
  quote: string;
  attribution: string;
  theme: string;
  actionNudge: string;
  generatedAt: number;
}

interface ReminderPayload {
  headline: string;
  message: string;
  nextAction: string;
  generatedAt: number;
}

function parseBoundedInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

const modelCooldownUntil = new Map<string, number>();
const dailyQuoteCache = new Map<string, QuotePayload>();
const MAX_QUOTE_CACHE_ENTRIES = 60;
const RATE_LIMIT_WINDOW_MS = parseBoundedInt(process.env.RATE_LIMIT_WINDOW_MS, 60 * 1000, 10_000, 3_600_000);
const RATE_LIMIT_MAX_REQUESTS = parseBoundedInt(process.env.RATE_LIMIT_MAX_REQUESTS, 30, 1, 500);
const MAX_RATE_LIMIT_ENTRIES = 5000;
const requestLog = new Map<string, { count: number; resetAt: number }>();

let cachedAiKey = '';
let cachedAiClient: GoogleGenAI | null = null;

function cacheDailyQuote(dateKey: string, payload: QuotePayload) {
  if (!dateKey) return;
  if (dailyQuoteCache.has(dateKey)) {
    dailyQuoteCache.delete(dateKey);
  } else if (dailyQuoteCache.size >= MAX_QUOTE_CACHE_ENTRIES) {
    const oldestKey = dailyQuoteCache.keys().next().value;
    if (oldestKey) dailyQuoteCache.delete(oldestKey);
  }
  dailyQuoteCache.set(dateKey, payload);
}

function stripControlChars(input: string): string {
  return input.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
}

function sanitizeDateKey(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : '';
}

const VIVEKANANDA_QUOTES: Array<{
  quote: string;
  attribution: string;
  theme: string;
}> = [
  {
    quote: 'Arise, awake, and stop not till the goal is reached.',
    attribution: 'Swami Vivekananda',
    theme: 'Unstoppable drive',
  },
  {
    quote: 'Strength is life, weakness is death.',
    attribution: 'Swami Vivekananda',
    theme: 'Pure strength',
  },
  {
    quote: 'All power is within you; you can do anything and everything.',
    attribution: 'Swami Vivekananda',
    theme: 'All power within',
  },
  {
    quote: 'Take up one idea. Make that one idea your life—think of it, dream of it, live on that idea.',
    attribution: 'Swami Vivekananda',
    theme: 'Laser focus',
  },
  {
    quote: 'Stand up, be bold, be strong. Take the whole responsibility on your own shoulders.',
    attribution: 'Swami Vivekananda',
    theme: 'Own the day',
  },
  {
    quote: 'The great secret of true success, of true happiness, is this: the man or woman who asks for no return.',
    attribution: 'Swami Vivekananda',
    theme: 'Relentless effort',
  },
  {
    quote: 'You cannot believe in God until you believe in yourself.',
    attribution: 'Swami Vivekananda',
    theme: 'Self-belief',
  },
  {
    quote: 'In a day, when you don’t come across any problems, you can be sure that you are travelling in a wrong path.',
    attribution: 'Swami Vivekananda',
    theme: 'Embrace friction',
  },
  {
    quote: 'Condemn none: if you can stretch out a helping hand, do so. If not, fold your hands and let them go their own way.',
    attribution: 'Swami Vivekananda',
    theme: 'Clear mind',
  },
  {
    quote: 'Talk to yourself once in a day, otherwise you may miss meeting an intelligent person in this world.',
    attribution: 'Swami Vivekananda',
    theme: 'Daily clarity',
  },
  {
    quote: 'Be fearless. Everything is easy when you are fearless; nothing is impossible.',
    attribution: 'Swami Vivekananda',
    theme: 'Fearless resolve',
  },
  {
    quote: 'We are what our thoughts have made us; so take care about what you think.',
    attribution: 'Swami Vivekananda',
    theme: 'Master your focus',
  },
];

function isRateLimitError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const lower = raw.toLowerCase();
  return (
    lower.includes('429') ||
    lower.includes('rate limit') ||
    lower.includes('too_many_requests') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota')
  );
}

function buildFallbackQuote(
  tasks: string[],
  dateKey: string,
  previousQuote: string
): QuotePayload {
  const prevLower = previousQuote.trim().toLowerCase();
  const pool = VIVEKANANDA_QUOTES.filter(
    (item) => item.quote.trim().toLowerCase() !== prevLower
  );
  const candidates = pool.length > 0 ? pool : VIVEKANANDA_QUOTES;

  // Deterministic rotation by date when no previousQuote is specified; advance otherwise
  let seed = 0;
  const keyStr = `${dateKey}:${previousQuote}`;
  for (let i = 0; i < keyStr.length; i++) {
    seed = (seed * 31 + keyStr.charCodeAt(i)) >>> 0;
  }
  const picked = candidates[seed % candidates.length];

  const firstTask = tasks[0]?.replace(/\s+/g, ' ').trim();
  const actionNudge = firstTask
    ? `Attack "${firstTask.slice(0, 64)}" right now—zero excuses.`
    : 'Lock in your top task and execute it before the day slips away.';

  return {
    quote: picked.quote,
    attribution: picked.attribution,
    theme: picked.theme,
    actionNudge,
    generatedAt: Date.now(),
  };
}

function buildFallbackReminder(
  tasks: string[],
  completedCount: number,
  totalCount: number,
  activeBlock: string,
  nextBlock: string
): ReminderPayload {
  if (tasks.length === 0) {
    return {
      headline: 'All clear for today',
      message: `You completed ${completedCount} of ${totalCount} tasks. Rest well or plan tomorrow's first move.`,
      nextAction: 'Sketch tomorrow’s top priority before wrapping up.',
      generatedAt: Date.now(),
    };
  }

  const target = activeBlock || nextBlock || tasks[0];
  const shortTarget = target.slice(0, 72);
  const headline = activeBlock ? 'Stay locked on your slot' : 'Time to move forward';
  const message = activeBlock
    ? `${shortTarget} is on the clock now (${completedCount}/${totalCount} done today). Give it your undivided focus.`
    : `You have ${tasks.length} pending task${tasks.length === 1 ? '' : 's'} left (${completedCount}/${totalCount} done). Next up: ${shortTarget}.`;
  const nextAction = `Start "${shortTarget.slice(0, 48)}" and push it across the line.`;

  return {
    headline,
    message,
    nextAction,
    generatedAt: Date.now(),
  };
}

interface JsonInteractionRequest {
  system_instruction: string;
  input: string;
  response_format: {
    type: 'text';
    mime_type: 'application/json';
    schema: Record<string, unknown>;
  };
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Upstream AI request timed out')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function createInteractionWithFallback(
  ai: GoogleGenAI,
  params: JsonInteractionRequest
): Promise<{ output_text?: string }> {
  const now = Date.now();
  let lastError: unknown = null;

  for (const model of MODEL_CANDIDATES) {
    const cooldownEnd = modelCooldownUntil.get(model) ?? 0;
    if (cooldownEnd > now) continue;

    try {
      const response = await withTimeout(
        ai.interactions.create({
          model,
          store: false,
          generation_config: { thinking_level: 'low' },
          system_instruction: params.system_instruction,
          input: params.input,
          response_format: params.response_format,
        }),
        GEMINI_TIMEOUT_MS
      );
      return { output_text: response.output_text };
    } catch (err) {
      lastError = err;
      if (isRateLimitError(err)) {
        modelCooldownUntil.set(model, Date.now() + RATE_LIMIT_COOLDOWN_MS);
        continue;
      }
      throw err;
    }
  }

  throw lastError ?? new Error('Rate limit reached');
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    cachedAiKey = '';
    cachedAiClient = null;
    return null;
  }
  if (cachedAiClient && cachedAiKey === apiKey) {
    return cachedAiClient;
  }
  cachedAiKey = apiKey;
  cachedAiClient = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  return cachedAiClient;
}

function sanitizeTasks(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === 'string')
    .map((s) => stripControlChars(s).slice(0, 120))
    .filter(Boolean)
    .slice(0, 15);
}

function sanitizeBoundedCount(raw: unknown, fallback: number, max = 500): number {
  if (typeof raw !== 'number' && typeof raw !== 'string') return fallback;
  if (typeof raw === 'string' && !raw.trim()) return fallback;
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(max, Math.round(num)));
}

function getPlainBody(req: Request): Record<string, unknown> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }
  return {};
}

function parseModelJson<T>(rawText: string): T | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  const parseCandidate = (text: string): T | null => {
    try {
      const parsed: unknown = JSON.parse(text);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as T)
        : null;
    } catch {
      return null;
    }
  };
  const direct = parseCandidate(trimmed);
  if (direct) return direct;
  // Handle occasional fenced JSON blocks defensively
  const match = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (match?.[1]) {
    return parseCandidate(match[1].trim());
  }
  return null;
}

function normalizeOrigin(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  if (trimmed === '*') {
    if (IS_PRODUCTION) {
      console.warn('[server] Ignoring wildcard "*" in CORS_ORIGINS in production.');
    }
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (IS_PRODUCTION && parsed.protocol !== 'https:') {
      console.warn(`[server] Ignoring non-HTTPS CORS origin in production: ${parsed.origin}`);
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

const app = express();
app.disable('x-powered-by');
// Render places a single load balancer proxy hop in front of the Node service.
// Using hop count 1 reads the proxy-appended IP and avoids trusting spoofed leftmost X-Forwarded-For values.
app.set('trust proxy', 1);

const allowedOrigins = new Set(
  (process.env.CORS_ORIGINS || '')
    .split(',')
    .map(normalizeOrigin)
    .filter((origin): origin is string => Boolean(origin))
);

app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  const rawOrigin = req.headers.origin;
  let originAllowed = true;
  if (rawOrigin) {
    res.setHeader('Vary', 'Origin');
    let cleanOrigin = '';
    try {
      cleanOrigin = new URL(rawOrigin).origin;
    } catch {
      cleanOrigin = '';
    }
    const isLocalDev =
      !IS_PRODUCTION && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanOrigin);
    originAllowed = Boolean(cleanOrigin) && (allowedOrigins.has(cleanOrigin) || isLocalDev);
    if (originAllowed) {
      res.setHeader('Access-Control-Allow-Origin', cleanOrigin);
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Accept');
      res.setHeader('Access-Control-Max-Age', '86400');
    }
  }
  if (req.method === 'OPTIONS') {
    res.status(originAllowed ? 204 : 403).end();
    return;
  }
  next();
});

app.use(express.json({ limit: '64kb' }));

function rateLimitApi(req: Request, res: Response, next: NextFunction) {
  const now = Date.now();
  // Prune expired buckets and cap map size so memory stays bounded under burst traffic
  if (requestLog.size > MAX_RATE_LIMIT_ENTRIES) {
    for (const [ip, entry] of requestLog) {
      if (entry.resetAt <= now) requestLog.delete(ip);
    }
    if (requestLog.size >= MAX_RATE_LIMIT_ENTRIES) {
      const oldestKey = requestLog.keys().next().value;
      if (oldestKey) requestLog.delete(oldestKey);
    }
  }
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  let current = requestLog.get(clientIp);
  if (!current || current.resetAt <= now) {
    current = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
    requestLog.set(clientIp, current);
  }

  const resetSeconds = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
  res.setHeader('RateLimit-Limit', String(RATE_LIMIT_MAX_REQUESTS));
  res.setHeader('RateLimit-Reset', String(resetSeconds));

  if (current.count >= RATE_LIMIT_MAX_REQUESTS) {
    res.setHeader('RateLimit-Remaining', '0');
    res.setHeader('Retry-After', String(resetSeconds));
    res.status(429).json({
      error: 'Too many requests. Please wait a moment.',
      retryAfterSeconds: resetSeconds,
    });
    return;
  }

  current.count += 1;
  res.setHeader('RateLimit-Remaining', String(Math.max(0, RATE_LIMIT_MAX_REQUESTS - current.count)));
  next();
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, uptime: Math.round(process.uptime()) });
});

app.post('/api/quote', rateLimitApi, async (req: Request, res: Response) => {
  const body = getPlainBody(req);
  const tasks = sanitizeTasks(body.tasks);
  const timeOfDay =
    typeof body.timeOfDay === 'string' &&
    ['morning', 'afternoon', 'evening', 'night'].includes(body.timeOfDay)
      ? body.timeOfDay
      : 'morning';
  const dateKey = sanitizeDateKey(body.dateKey);
  const previousQuote =
    typeof body.previousQuote === 'string'
      ? stripControlChars(body.previousQuote).slice(0, 240)
      : '';
  const force = Boolean(body.force);

  // Serve cached quote for automatic same-day loads so quota isn't wasted across reloads/tabs
  if (!force && dateKey) {
    const cached = dailyQuoteCache.get(dateKey);
    if (cached && cached.quote.toLowerCase() !== previousQuote.toLowerCase()) {
      res.json(cached);
      return;
    }
  }

  const ai = getAiClient();
  if (!ai) {
    const fallback = buildFallbackQuote(tasks, dateKey, previousQuote);
    if (dateKey && !force) cacheDailyQuote(dateKey, fallback);
    res.json(fallback);
    return;
  }

  const taskSummary =
    tasks.length > 0
      ? tasks.map((t, i) => `${i + 1}. ${t}`).join('\n')
      : 'No tasks listed yet — focus on attacking the day with total clarity and resolve.';

  const avoidRepeatNote = previousQuote
    ? `\nDo NOT repeat or paraphrase this previous quote: "${previousQuote}". Pick a clearly different teaching or quote by Swami Vivekananda.\n`
    : '';

  try {
    const interaction = await createInteractionWithFallback(ai, {
      system_instruction:
        'You ignite unstoppable daily resolve through the fierce, fearless teachings of Swami Vivekananda (strength, fire, willpower, relentless focus, self-belief, action without excuses). ' +
        'Prefer genuine, electrifying Swami Vivekananda quotes (such as "Arise, awake, and stop not till the goal is reached", "Take up one idea. Make that one idea your life", "All power is within you; you can do anything and everything", "Strength is life, weakness is death", "You cannot believe in God until you believe in yourself", "The great secret of true success is to be fearless", "Stand up, be bold, be strong. Take the whole responsibility on your own shoulders"). If crafting an original line instead of a verified quote, clearly attribute it as "Inspired by Swami Vivekananda". ' +
        'Tone: bold, blazing, direct, zero fluff, zero clichés.',
      input:
        `Date: ${dateKey || 'today'} (${timeOfDay}).\n` +
        `Here are the user's pending tasks for today that MUST get done:\n${taskSummary}\n` +
        avoidRepeatNote +
        '\nReturn a JSON object with:\n' +
        '- quote: A single powerful Swami Vivekananda quote (or reflection in his fearless spirit, under 28 words, without surrounding quotation marks).\n' +
        '- attribution: Either "Swami Vivekananda" (only if quoting an authentic line) or "Inspired by Swami Vivekananda".\n' +
        '- theme: A crisp 2-3 word theme (e.g., "Relentless drive", "Fearless resolve", "All power within").\n' +
        '- actionNudge: One punchy sentence (under 20 words) daring them to knock out one of today’s listed tasks right now.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            quote: { type: 'string' },
            attribution: { type: 'string' },
            theme: { type: 'string' },
            actionNudge: { type: 'string' },
          },
          required: ['quote', 'attribution', 'theme', 'actionNudge'],
        },
      },
    });

    const parsed = parseModelJson<{
      quote?: string;
      attribution?: string;
      theme?: string;
      actionNudge?: string;
    }>(interaction.output_text ?? '');

    if (!parsed || !parsed.quote || !parsed.actionNudge) {
      const fallback = buildFallbackQuote(tasks, dateKey, previousQuote);
      if (dateKey) cacheDailyQuote(dateKey, fallback);
      res.json(fallback);
      return;
    }

    const payload: QuotePayload = {
      quote: stripControlChars(String(parsed.quote)).replace(/^[“"]+|[”"]+$/g, '').slice(0, 280),
      attribution: stripControlChars(String(parsed.attribution || 'Swami Vivekananda')).slice(0, 80),
      theme: stripControlChars(String(parsed.theme || 'Daily strength')).slice(0, 60),
      actionNudge: stripControlChars(String(parsed.actionNudge)).slice(0, 180),
      generatedAt: Date.now(),
    };
    if (dateKey) cacheDailyQuote(dateKey, payload);
    res.json(payload);
  } catch (err) {
    if (!isRateLimitError(err)) {
      console.warn('[api/quote] fallback used:', err instanceof Error ? err.message : 'Upstream error');
    }
    const fallback = buildFallbackQuote(tasks, dateKey, previousQuote);
    if (dateKey && !force) cacheDailyQuote(dateKey, fallback);
    res.json(fallback);
  }
});

app.post('/api/reminder', rateLimitApi, async (req: Request, res: Response) => {
  const body = getPlainBody(req);
  const tasks = sanitizeTasks(body.tasks);
  const completedCount = sanitizeBoundedCount(body.completedCount, 0);
  const rawTotal = sanitizeBoundedCount(body.totalCount, tasks.length + completedCount);
  const totalCount = Math.max(completedCount, rawTotal);
  const currentTime =
    typeof body.currentTime === 'string'
      ? stripControlChars(body.currentTime).slice(0, 32)
      : '';
  const activeBlock =
    typeof body.activeBlock === 'string'
      ? stripControlChars(body.activeBlock).slice(0, 120)
      : '';
  const nextBlock =
    typeof body.nextBlock === 'string'
      ? stripControlChars(body.nextBlock).slice(0, 120)
      : '';

  const ai = getAiClient();
  if (!ai) {
    res.json(buildFallbackReminder(tasks, completedCount, totalCount, activeBlock, nextBlock));
    return;
  }

  const contextLines = [
    `Current local time: ${currentTime || 'now'}`,
    `Progress today: ${completedCount} of ${totalCount} tasks completed`,
    activeBlock ? `Scheduled right now: ${activeBlock}` : 'No hourly block active right now',
    nextBlock ? `Coming up next: ${nextBlock}` : '',
    tasks.length > 0
      ? `Remaining tasks:\n${tasks.map((t, i) => `${i + 1}. ${t}`).join('\n')}`
      : 'All tasks are complete!',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const interaction = await createInteractionWithFallback(ai, {
      system_instruction:
        'You are the calm, encouraging daily companion inside Safar (a personal hourly task planner). ' +
        'Remind the user clearly of what matters right now with warm discipline inspired by Swami Vivekananda’s emphasis on focus and steady action. Be brief and human.',
      input:
        `${contextLines}\n\n` +
        'Return a JSON object with:\n' +
        '- headline: Short energetic 3-6 word check-in title.\n' +
        '- message: 1-2 brief sentences reminding them what is due right now or next.\n' +
        '- nextAction: One concrete immediate step (under 14 words).',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string' },
            message: { type: 'string' },
            nextAction: { type: 'string' },
          },
          required: ['headline', 'message', 'nextAction'],
        },
      },
    });

    const parsed = parseModelJson<{
      headline?: string;
      message?: string;
      nextAction?: string;
    }>(interaction.output_text ?? '');

    if (!parsed || !parsed.headline || !parsed.message) {
      res.json(buildFallbackReminder(tasks, completedCount, totalCount, activeBlock, nextBlock));
      return;
    }

    res.json({
      headline: String(parsed.headline).trim(),
      message: String(parsed.message).trim(),
      nextAction: String(parsed.nextAction || '').trim(),
      generatedAt: Date.now(),
    });
  } catch (err) {
    if (!isRateLimitError(err)) {
      console.warn('[api/reminder] fallback used:', err instanceof Error ? err.message : err);
    }
    res.json(buildFallbackReminder(tasks, completedCount, totalCount, activeBlock, nextBlock));
  }
});

// Return JSON 404 for any unmatched /api/* routes instead of SPA index.html
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

// Error handler for malformed JSON bodies or unexpected Express errors
app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.type === 'entity.too.large') {
    res.status(413).json({ error: 'Request body is too large.' });
    return;
  }
  if (err?.type === 'entity.parse.failed' || err?.status === 400) {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }
  console.error('[server] unhandled error:', err instanceof Error ? err.message : 'Unknown error');
  res.status(500).json({ error: 'Internal server error.' });
});

async function startServer() {
  const distDir = path.resolve(__dirname, 'dist');
  const hasDistIndex = fs.existsSync(path.join(distDir, 'index.html'));

  const serveStatic = () => {
    app.use(express.static(distDir, { dotfiles: 'ignore', index: 'index.html' }));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  };

  const httpServer = http.createServer(app);
  const disableHmr = process.env.DISABLE_HMR === 'true';

  if (!IS_PRODUCTION) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: disableHmr ? false : true,
          ws: disableHmr ? false : { server: httpServer },
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (err) {
      if (hasDistIndex) {
        console.warn('[server] Vite unavailable, serving built dist/:', err);
        serveStatic();
      } else {
        throw err;
      }
    }
  } else if (hasDistIndex) {
    serveStatic();
  } else {
    app.get('/', (_req: Request, res: Response) => {
      res.json({
        ok: true,
        service: 'safar-api',
        endpoints: ['/api/health', '/api/quote', '/api/reminder'],
      });
    });
    app.get('*', (_req: Request, res: Response) => {
      res.status(404).json({ error: 'Not found.' });
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Safar server listening on http://localhost:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`[server] ${signal} received, closing HTTP server...`);
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
