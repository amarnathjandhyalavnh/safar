import { DailyQuote, ReminderMessage } from '../types';
import { pickNonRepeatingQuote } from './quotes';

export function getClientFallbackQuote(
  tasks: string[],
  dateKey: string,
  previousQuote: string
): DailyQuote {
  const picked = pickNonRepeatingQuote(dateKey, previousQuote);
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
