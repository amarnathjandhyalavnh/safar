import 'dotenv/config';
import express from 'express';
import http from 'http';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT || 3000);
const MODEL_CANDIDATES = ['gemini-helium', 'gemini-3.5-flash-lite'];
const RATE_LIMIT_COOLDOWN_MS = 15 * 60 * 1000;
const MAX_QUOTE_CACHE_ENTRIES = 60;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 40;

const modelCooldownUntil = new Map();
const dailyQuoteCache = new Map();
const requestLog = new Map();

const VIVEKANANDA_QUOTES = [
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
    quote: 'You cannot believe in God until you believe in yourself.',
    attribution: 'Swami Vivekananda',
    theme: 'Self-belief',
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
  {
    quote: 'Talk to yourself once in a day, otherwise you may miss meeting an intelligent person in this world.',
    attribution: 'Swami Vivekananda',
    theme: 'Daily clarity',
  },
  {
    quote: 'In a day, when you don’t come across any problems, you can be sure that you are travelling in a wrong path.',
    attribution: 'Swami Vivekananda',
    theme: 'Embrace friction',
  },
  {
    quote: 'The great secret of true success, of true happiness, is this: the man or woman who asks for no return.',
    attribution: 'Swami Vivekananda',
    theme: 'Relentless effort',
  },
  {
    quote: 'Condemn none: if you can stretch out a helping hand, do so. If not, fold your hands and let them go their own way.',
    attribution: 'Swami Vivekananda',
    theme: 'Clear mind',
  },
  {
    quote: 'Never think there is anything impossible for the soul. It is the greatest heresy to think so.',
    attribution: 'Swami Vivekananda',
    theme: 'Limitless will',
  },
  {
    quote: 'Truth can be stated in a thousand different ways, yet each one can be true.',
    attribution: 'Swami Vivekananda',
    theme: 'Broad clarity',
  },
  {
    quote: 'Anything that makes you weak physically, intellectually, and spiritually, reject it as poison.',
    attribution: 'Swami Vivekananda',
    theme: 'Protect your energy',
  },
  {
    quote: 'Do one thing at a time, and while doing it put your whole soul into it to the exclusion of all else.',
    attribution: 'Swami Vivekananda',
    theme: 'Deep focus',
  },
];

function stripControlChars(input) {
  return String(input).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
}

function sanitizeDateKey(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : '';
}

function sanitizeTasks(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => typeof item === 'string')
    .map((s) => stripControlChars(s).slice(0, 120))
    .filter(Boolean)
    .slice(0, 15);
}

function cacheDailyQuote(dateKey, payload) {
  if (!dateKey) return;
  if (dailyQuoteCache.has(dateKey)) {
    dailyQuoteCache.delete(dateKey);
  } else if (dailyQuoteCache.size >= MAX_QUOTE_CACHE_ENTRIES) {
    const oldestKey = dailyQuoteCache.keys().next().value;
    if (oldestKey) dailyQuoteCache.delete(oldestKey);
  }
  dailyQuoteCache.set(dateKey, payload);
}

function isRateLimitError(err) {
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

function buildFallbackQuote(tasks, dateKey, previousQuote) {
  const prevLower = previousQuote.trim().toLowerCase();
  const pool = VIVEKANANDA_QUOTES.filter(
    (item) => item.quote.trim().toLowerCase() !== prevLower
  );
  const candidates = pool.length > 0 ? pool : VIVEKANANDA_QUOTES;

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

function buildFallbackReminder(tasks, completedCount, totalCount, activeBlock, nextBlock) {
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

function parseModelJson(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    const match = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (match?.[1]) {
      try {
        return JSON.parse(match[1].trim());
      } catch {
        return null;
      }
    }
    return null;
  }
}

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

async function createInteractionWithFallback(ai, params) {
  const now = Date.now();
  let lastError = null;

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

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  const origin = req.headers.origin;
  if (origin) {
    const cleanOrigin = origin.replace(/\/+$/, '');
    const isLocalDev = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanOrigin);
    if (allowedOrigins.includes('*') || allowedOrigins.includes(cleanOrigin) || isLocalDev) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Accept');
      res.setHeader('Access-Control-Max-Age', '86400');
    }
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: '64kb' }));

function rateLimitApi(req, res, next) {
  const now = Date.now();
  if (requestLog.size > 500) {
    for (const [ip, entry] of requestLog) {
      if (entry.resetAt <= now) requestLog.delete(ip);
    }
  }
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const current = requestLog.get(clientIp);
  if (!current || current.resetAt <= now) {
    requestLog.set(clientIp, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    next();
    return;
  }
  if (current.count >= RATE_LIMIT_MAX_REQUESTS) {
    res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
    return;
  }
  current.count += 1;
  next();
}

app.get('/', (_req, res) => {
  res.json({
    ok: true,
    service: 'safar-api',
    endpoints: ['/api/health', '/api/quote', '/api/reminder'],
  });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, uptime: Math.round(process.uptime()) });
});

app.post('/api/quote', rateLimitApi, async (req, res) => {
  const tasks = sanitizeTasks(req.body?.tasks);
  const timeOfDay =
    typeof req.body?.timeOfDay === 'string' &&
    ['morning', 'afternoon', 'evening', 'night'].includes(req.body.timeOfDay)
      ? req.body.timeOfDay
      : 'morning';
  const dateKey = sanitizeDateKey(req.body?.dateKey);
  const previousQuote =
    typeof req.body?.previousQuote === 'string'
      ? stripControlChars(req.body.previousQuote).slice(0, 240)
      : '';
  const force = Boolean(req.body?.force);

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
        'Prefer genuine, electrifying Swami Vivekananda quotes. If crafting an original line instead of a verified quote, clearly attribute it as "Inspired by Swami Vivekananda". ' +
        'Tone: bold, blazing, direct, zero fluff, zero clichés.',
      input:
        `Date: ${dateKey || 'today'} (${timeOfDay}).\n` +
        `Here are the user's pending tasks for today that MUST get done:\n${taskSummary}\n` +
        avoidRepeatNote +
        '\nReturn a JSON object with:\n' +
        '- quote: A single powerful Swami Vivekananda quote (or reflection in his fearless spirit, under 28 words, without surrounding quotation marks).\n' +
        '- attribution: Either "Swami Vivekananda" (only if quoting an authentic line) or "Inspired by Swami Vivekananda".\n' +
        '- theme: A crisp 2-3 word theme.\n' +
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

    const parsed = parseModelJson(interaction.output_text ?? '');
    if (!parsed || !parsed.quote || !parsed.actionNudge) {
      const fallback = buildFallbackQuote(tasks, dateKey, previousQuote);
      if (dateKey) cacheDailyQuote(dateKey, fallback);
      res.json(fallback);
      return;
    }

    const payload = {
      quote: stripControlChars(parsed.quote).replace(/^[“"]+|[”"]+$/g, '').slice(0, 280),
      attribution: stripControlChars(parsed.attribution || 'Swami Vivekananda').slice(0, 80),
      theme: stripControlChars(parsed.theme || 'Daily strength').slice(0, 60),
      actionNudge: stripControlChars(parsed.actionNudge).slice(0, 180),
      generatedAt: Date.now(),
    };
    if (dateKey) cacheDailyQuote(dateKey, payload);
    res.json(payload);
  } catch (err) {
    if (!isRateLimitError(err)) {
      console.warn('[api/quote] fallback used:', err instanceof Error ? err.message : err);
    }
    const fallback = buildFallbackQuote(tasks, dateKey, previousQuote);
    if (dateKey && !force) cacheDailyQuote(dateKey, fallback);
    res.json(fallback);
  }
});

app.post('/api/reminder', rateLimitApi, async (req, res) => {
  const tasks = sanitizeTasks(req.body?.tasks);
  const completedCount = Number.isFinite(Number(req.body?.completedCount))
    ? Math.max(0, Math.min(500, Math.round(Number(req.body.completedCount))))
    : 0;
  const rawTotal = Number.isFinite(Number(req.body?.totalCount))
    ? Math.max(0, Math.min(500, Math.round(Number(req.body.totalCount))))
    : tasks.length + completedCount;
  const totalCount = Math.max(completedCount, rawTotal);
  const currentTime =
    typeof req.body?.currentTime === 'string'
      ? stripControlChars(req.body.currentTime).slice(0, 32)
      : '';
  const activeBlock =
    typeof req.body?.activeBlock === 'string'
      ? stripControlChars(req.body.activeBlock).slice(0, 120)
      : '';
  const nextBlock =
    typeof req.body?.nextBlock === 'string'
      ? stripControlChars(req.body.nextBlock).slice(0, 120)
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

    const parsed = parseModelJson(interaction.output_text ?? '');
    if (!parsed || !parsed.headline || !parsed.message) {
      res.json(buildFallbackReminder(tasks, completedCount, totalCount, activeBlock, nextBlock));
      return;
    }

    res.json({
      headline: stripControlChars(parsed.headline).slice(0, 120),
      message: stripControlChars(parsed.message).slice(0, 400),
      nextAction: stripControlChars(parsed.nextAction || '').slice(0, 160),
      generatedAt: Date.now(),
    });
  } catch (err) {
    if (!isRateLimitError(err)) {
      console.warn('[api/reminder] fallback used:', err instanceof Error ? err.message : err);
    }
    res.json(buildFallbackReminder(tasks, completedCount, totalCount, activeBlock, nextBlock));
  }
});

app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.get('*', (_req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.parse.failed' || err?.status === 400) {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }
  console.error('[server] unhandled error:', err instanceof Error ? err.message : err);
  res.status(500).json({ error: 'Internal server error.' });
});

const httpServer = http.createServer(app);

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Safar API listening on port ${PORT}`);
});

function shutdown(signal) {
  console.log(`[server] ${signal} received, closing HTTP server...`);
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
