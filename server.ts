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
const MODEL_CANDIDATES = ['gemini-helium', 'gemini-3.5-flash-lite'] as const;
const RATE_LIMIT_COOLDOWN_MS = 15 * 60 * 1000;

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

const modelCooldownUntil = new Map<string, number>();
const dailyQuoteCache = new Map<string, QuotePayload>();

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
      const response = await ai.interactions.create({
        model,
        store: false,
        generation_config: { thinking_level: 'low' },
        system_instruction: params.system_instruction,
        input: params.input,
        response_format: params.response_format,
      });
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
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeTasks(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === 'string')
    .map((s) => s.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, 15);
}

function parseModelJson<T>(rawText: string): T | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // Handle occasional fenced JSON blocks defensively
    const match = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (match?.[1]) {
      try {
        return JSON.parse(match[1].trim()) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  if (origin) {
    const cleanOrigin = origin.replace(/\/+$/, '');
    const isLocalDev = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanOrigin);
    if (allowedOrigins.includes('*') || allowedOrigins.includes(cleanOrigin) || isLocalDev) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: '64kb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.post('/api/quote', async (req: Request, res: Response) => {
  const tasks = sanitizeTasks(req.body?.tasks);
  const timeOfDay =
    typeof req.body?.timeOfDay === 'string' &&
    ['morning', 'afternoon', 'evening', 'night'].includes(req.body.timeOfDay)
      ? req.body.timeOfDay
      : 'morning';
  const dateKey =
    typeof req.body?.dateKey === 'string' ? req.body.dateKey.slice(0, 20) : '';
  const previousQuote =
    typeof req.body?.previousQuote === 'string'
      ? req.body.previousQuote.trim().slice(0, 240)
      : '';
  const force = Boolean(req.body?.force);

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
    if (dateKey && !force) dailyQuoteCache.set(dateKey, fallback);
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
      if (dateKey) dailyQuoteCache.set(dateKey, fallback);
      res.json(fallback);
      return;
    }

    const payload: QuotePayload = {
      quote: String(parsed.quote).trim().replace(/^[“"]+|[”"]+$/g, ''),
      attribution: String(parsed.attribution || 'Swami Vivekananda').trim(),
      theme: String(parsed.theme || 'Daily strength').trim(),
      actionNudge: String(parsed.actionNudge).trim(),
      generatedAt: Date.now(),
    };
    if (dateKey) dailyQuoteCache.set(dateKey, payload);
    res.json(payload);
  } catch (err) {
    if (!isRateLimitError(err)) {
      console.warn('[api/quote] fallback used:', err instanceof Error ? err.message : err);
    }
    const fallback = buildFallbackQuote(tasks, dateKey, previousQuote);
    if (dateKey && !force) dailyQuoteCache.set(dateKey, fallback);
    res.json(fallback);
  }
});

app.post('/api/reminder', async (req: Request, res: Response) => {
  const tasks = sanitizeTasks(req.body?.tasks);
  const completedCount = Number.isFinite(Number(req.body?.completedCount))
    ? Math.max(0, Math.min(200, Number(req.body.completedCount)))
    : 0;
  const totalCount = Number.isFinite(Number(req.body?.totalCount))
    ? Math.max(0, Math.min(200, Number(req.body.totalCount)))
    : tasks.length + completedCount;
  const currentTime =
    typeof req.body?.currentTime === 'string'
      ? req.body.currentTime.slice(0, 32)
      : '';
  const activeBlock =
    typeof req.body?.activeBlock === 'string'
      ? req.body.activeBlock.trim().slice(0, 120)
      : '';
  const nextBlock =
    typeof req.body?.nextBlock === 'string'
      ? req.body.nextBlock.trim().slice(0, 120)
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
  if (err?.type === 'entity.parse.failed' || err?.status === 400) {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }
  console.error('[server] unhandled error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');
  const hasDistIndex = fs.existsSync(path.join(distDir, 'index.html'));

  const serveStatic = () => {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  };

  const httpServer = http.createServer(app);
  const disableHmr = process.env.DISABLE_HMR === 'true';

  if (!isProd) {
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
    app.get('*', (_req: Request, res: Response) => {
      res.status(503).send('Build output not found. Run npm run build first.');
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Safar server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
