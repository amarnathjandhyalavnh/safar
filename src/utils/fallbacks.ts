import { DailyQuote, ReminderMessage } from '../types';

const VIVEKANANDA_ARCHIVE: Array<{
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
    quote:
      'Take up one idea. Make that one idea your life—think of it, dream of it, live on that idea.',
    attribution: 'Swami Vivekananda',
    theme: 'Laser focus',
  },
  {
    quote:
      'Stand up, be bold, be strong. Take the whole responsibility on your own shoulders.',
    attribution: 'Swami Vivekananda',
    theme: 'Own the day',
  },
  {
    quote:
      'The great secret of true success, of true happiness, is this: the man or woman who asks for no return.',
    attribution: 'Swami Vivekananda',
    theme: 'Relentless effort',
  },
  {
    quote: 'You cannot believe in God until you believe in yourself.',
    attribution: 'Swami Vivekananda',
    theme: 'Self-belief',
  },
  {
    quote:
      'In a day, when you don’t come across any problems, you can be sure that you are travelling in a wrong path.',
    attribution: 'Swami Vivekananda',
    theme: 'Embrace friction',
  },
  {
    quote:
      'Be fearless. Everything is easy when you are fearless; nothing is impossible.',
    attribution: 'Swami Vivekananda',
    theme: 'Fearless resolve',
  },
  {
    quote: 'We are what our thoughts have made us; so take care about what you think.',
    attribution: 'Swami Vivekananda',
    theme: 'Master your focus',
  },
  {
    quote:
      'Talk to yourself once in a day, otherwise you may miss meeting an intelligent person in this world.',
    attribution: 'Swami Vivekananda',
    theme: 'Daily clarity',
  },
];

export function getClientFallbackQuote(
  tasks: string[],
  dateKey: string,
  previousQuote: string
): DailyQuote {
  const prevLower = previousQuote.trim().toLowerCase();
  const pool = VIVEKANANDA_ARCHIVE.filter(
    (entry) => entry.quote.trim().toLowerCase() !== prevLower
  );
  const candidates = pool.length > 0 ? pool : VIVEKANANDA_ARCHIVE;

  let seed = 0;
  const key = `${dateKey}:${previousQuote}`;
  for (let i = 0; i < key.length; i++) {
    seed = (seed * 31 + key.charCodeAt(i)) >>> 0;
  }
  const picked = candidates[seed % candidates.length];
  const firstTask = tasks[0]?.replace(/\s+/g, ' ').trim();
  const actionNudge = firstTask
    ? `Attack "${firstTask.slice(0, 64)}" right now—zero excuses.`
    : 'Lock in your top task and execute it before the day slips away.';

  return {
    dateKey,
    quote: picked.quote,
    attribution: picked.attribution,
    theme: picked.theme,
    actionNudge,
    generatedAt: Date.now(),
  };
}

export function getClientFallbackReminder(
  tasks: string[],
  completedCount: number,
  totalCount: number,
  activeBlock: string,
  nextBlock: string
): ReminderMessage {
  if (tasks.length === 0) {
    return {
      headline: 'All clear for today',
      message: `You completed ${completedCount} of ${totalCount} tasks. Rest well or plan tomorrow’s first move.`,
      nextAction: 'Sketch tomorrow’s top priority before wrapping up.',
      generatedAt: Date.now(),
    };
  }
  const target = activeBlock || nextBlock || tasks[0];
  const shortTarget = target.slice(0, 72);
  return {
    headline: activeBlock ? 'Stay locked on your slot' : 'Time to move forward',
    message: activeBlock
      ? `${shortTarget} is on the clock now (${completedCount}/${totalCount} done today). Give it your undivided focus.`
      : `You have ${tasks.length} pending task${tasks.length === 1 ? '' : 's'} left (${completedCount}/${totalCount} done). Next up: ${shortTarget}.`,
    nextAction: `Start "${shortTarget.slice(0, 48)}" and push it across the line.`,
    generatedAt: Date.now(),
  };
}
