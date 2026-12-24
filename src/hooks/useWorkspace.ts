import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActiveTimer,
  Block,
  BlockType,
  CalloutTone,
  CoverPreset,
  DailyQuote,
  DailyStatEntry,
  Page,
  PageIconName,
  ReminderIntervalMinutes,
  ReminderMessage,
  ThemeMode,
  ToastState,
  UndoEntry,
  WorkspaceSnapshot,
} from '../types';
import {
  addDays,
  formatCurrentClockTime,
  formatDailyTitle,
  formatTimeRange,
  getCurrentMinutesNow,
  getDurationMinutes,
  getTimeOfDay,
  getTodayKey,
  parseTimeToMinutes,
} from '../utils/dates';
import {
  getClientFallbackQuote,
  getClientFallbackReminder,
} from '../utils/fallbacks';
import {
  BACKLOG_PAGE_ID,
  createEmptyWorkspace,
  createSeedWorkspace,
  loadWorkspace,
  saveWorkspace,
  STORAGE_VERSION,
  validateImportPayload,
} from '../utils/storage';
import {
  createEmptyBlock,
  createId,
  deleteBlockSubtree,
  duplicateBlockSubtree,
  ensureDailyPage,
  indentBlock,
  insertBlockAfter,
  moveBlockToTarget,
  moveUnfinishedTodosBetweenPages,
  outdentBlock,
  reorderSiblingByDelta,
  runAutoRollover,
} from '../utils/tree';

const MAX_UNDO = 30;

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.75);
  } catch {
    // Audio playback may be blocked until user interaction
  }
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown> | null> {
  try {
    const text = await res.text();
    if (!text) return null;
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function useWorkspace() {
  const initialRef = useRef<{ snapshot: WorkspaceSnapshot; autoMovedCount: number } | null>(null);
  if (!initialRef.current) {
    initialRef.current = loadWorkspace();
  }

  const [todayKey, setTodayKey] = useState<string>(() => getTodayKey());
  const [pages, setPages] = useState<Page[]>(() => initialRef.current!.snapshot.pages);
  const [blocks, setBlocks] = useState<Block[]>(() => initialRef.current!.snapshot.blocks);
  const [activePageId, setActivePageId] = useState<string>(
    () => initialRef.current!.snapshot.activePageId
  );
  const [splitTomorrow, setSplitTomorrow] = useState<boolean>(
    () => initialRef.current!.snapshot.splitTomorrow
  );
  const [theme, setTheme] = useState<ThemeMode>(
    () => initialRef.current!.snapshot.theme || 'night'
  );
  const [dailyQuote, setDailyQuote] = useState<DailyQuote | null>(
    () => initialRef.current!.snapshot.dailyQuote ?? null
  );
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const [reminderInterval, setReminderInterval] = useState<ReminderIntervalMinutes>(
    () => initialRef.current!.snapshot.reminderInterval ?? 60
  );
  const [dailyHistory, setDailyHistory] = useState<Record<string, DailyStatEntry>>(
    () => initialRef.current!.snapshot.dailyHistory ?? {}
  );
  const [reminder, setReminder] = useState<ReminderMessage | null>(null);
  const [reminderLoading, setReminderLoading] = useState(false);
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [reminderVisible, setReminderVisible] = useState(false);
  const [desktopAlerts, setDesktopAlerts] = useState<boolean>(() => {
    try {
      return typeof Notification !== 'undefined' && Notification.permission === 'granted' && localStorage.getItem('safar.desktopAlerts') === '1';
    } catch {
      return false;
    }
  });

  const [activeTimer, setActiveTimer] = useState<ActiveTimer | null>(null);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [toast, setToast] = useState<ToastState | null>(() =>
    initialRef.current!.autoMovedCount > 0
      ? {
          id: createId('toast'),
          message: `Moved ${initialRef.current!.autoMovedCount} unfinished task${
            initialRef.current!.autoMovedCount === 1 ? '' : 's'
          } into Today`,
          canUndo: false,
        }
      : null
  );
  const [focusBlockId, setFocusBlockId] = useState<string | null>(null);
  const [highlightBlockId, setHighlightBlockId] = useState<string | null>(null);

  const pagesRef = useRef(pages);
  const blocksRef = useRef(blocks);
  const dailyQuoteRef = useRef(dailyQuote);
  pagesRef.current = pages;
  blocksRef.current = blocks;
  dailyQuoteRef.current = dailyQuote;

  const toastTimerRef = useRef<number | null>(null);
  const quoteRequestedForDateRef = useRef<string | null>(null);

  // Sync Morning (light) / Night (dark) theme onto <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'night') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'night' ? '#07060A' : '#F8F7FA');
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'night' ? 'morning' : 'night'));
  }, []);

  const showToast = useCallback((message: string, canUndo = false) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: createId('toast'), message, canUndo });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5000);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const pushUndo = useCallback((label: string) => {
    const entry: UndoEntry = {
      pages: pagesRef.current,
      blocks: blocksRef.current,
      label,
    };
    setUndoStack((prev) => [...prev.slice(-(MAX_UNDO - 1)), entry]);
  }, []);

  const undo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setPages(last.pages);
      setBlocks(last.blocks);
      showToast(`Undid ${last.label.toLowerCase()}`, false);
      return prev.slice(0, -1);
    });
  }, [showToast]);

  // Persist to localStorage
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveWorkspace({
        version: STORAGE_VERSION,
        pages,
        blocks,
        activePageId,
        splitTomorrow,
        lastRolloverDate: todayKey,
        theme,
        dailyQuote,
        reminderInterval,
        dailyHistory,
      });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [pages, blocks, activePageId, splitTomorrow, todayKey, theme, dailyQuote, reminderInterval, dailyHistory]);

  const tomorrowKey = useMemo(() => addDays(todayKey, 1), [todayKey]);

  const todayPage = useMemo(
    () => pages.find((p) => p.kind === 'daily' && p.dateKey === todayKey) || null,
    [pages, todayKey]
  );

  const tomorrowPage = useMemo(
    () => pages.find((p) => p.kind === 'daily' && p.dateKey === tomorrowKey) || null,
    [pages, tomorrowKey]
  );

  // Guarantee the dedicated Someday Backlog page always exists even for older saved workspaces
  useEffect(() => {
    if (!pages.some((p) => p.id === BACKLOG_PAGE_ID)) {
      const now = Date.now();
      setPages((prev) =>
        prev.some((p) => p.id === BACKLOG_PAGE_ID)
          ? prev
          : [
              ...prev,
              {
                id: BACKLOG_PAGE_ID,
                title: 'Someday Backlog',
                kind: 'custom',
                icon: 'inbox',
                cover: null,
                parentId: null,
                isExpanded: true,
                createdAt: now,
                updatedAt: now,
              },
            ]
      );
    }
  }, [pages]);

  const backlogItems = useMemo(
    () => blocks.filter((b) => b.pageId === BACKLOG_PAGE_ID && b.type === 'todo'),
    [blocks]
  );

  const backlogCount = useMemo(
    () => backlogItems.filter((b) => !b.checked).length,
    [backlogItems]
  );

  const activePage = useMemo(
    () => pages.find((p) => p.id === activePageId) || todayPage || pages[0] || null,
    [pages, activePageId, todayPage]
  );

  // Keep today's live completion stats mirrored into dailyHistory
  useEffect(() => {
    if (!todayPage) return;
    const todayTodos = blocks.filter((b) => b.pageId === todayPage.id && b.type === 'todo');
    const planned = todayTodos.length;
    const completed = todayTodos.filter((b) => b.checked).length;
    setDailyHistory((prev) => {
      const existing = prev[todayKey];
      if (existing && existing.planned === planned && existing.completed === completed) {
        return prev;
      }
      return { ...prev, [todayKey]: { planned, completed } };
    });
  }, [blocks, todayPage, todayKey]);

  // Fetch Daily Swami Vivekananda Quote from Gemini backend route
  const fetchDailyQuote = useCallback(
    async (force = false) => {
      const targetToday = pagesRef.current.find(
        (p) => p.kind === 'daily' && p.dateKey === todayKey
      );
      const pendingTasks = targetToday
        ? blocksRef.current
            .filter(
              (b) =>
                b.pageId === targetToday.id &&
                b.type === 'todo' &&
                !b.checked &&
                b.content.trim()
            )
            .map((b) =>
              b.startTime
                ? `${formatTimeRange(b.startTime, b.endTime)}: ${b.content.trim()}`
                : b.content.trim()
            )
            .slice(0, 15)
        : [];

      if (!force && quoteRequestedForDateRef.current === todayKey) return;
      quoteRequestedForDateRef.current = todayKey;

      const isStaticHost =
        typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io');
      if (isStaticHost) {
        setDailyQuote(
          getClientFallbackQuote(
            pendingTasks,
            todayKey,
            dailyQuoteRef.current?.quote || ''
          )
        );
        setQuoteLoading(false);
        return;
      }

      setQuoteLoading(true);
      setQuoteError(null);
      try {
        const res = await fetch('/api/quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tasks: pendingTasks,
            timeOfDay: getTimeOfDay(),
            dateKey: todayKey,
            previousQuote: dailyQuoteRef.current?.quote || '',
            force,
          }),
        });
        const data = await parseJsonSafe(res);
        if (!res.ok || !data || typeof data.quote !== 'string') {
          setDailyQuote(
            getClientFallbackQuote(
              pendingTasks,
              todayKey,
              dailyQuoteRef.current?.quote || ''
            )
          );
          return;
        }
        setDailyQuote({
          dateKey: todayKey,
          quote: data.quote,
          attribution:
            typeof data.attribution === 'string' ? data.attribution : 'Swami Vivekananda',
          theme: typeof data.theme === 'string' ? data.theme : 'Daily strength',
          actionNudge: typeof data.actionNudge === 'string' ? data.actionNudge : '',
          generatedAt: typeof data.generatedAt === 'number' ? data.generatedAt : Date.now(),
        });
      } catch {
        setDailyQuote(
          getClientFallbackQuote(
            pendingTasks,
            todayKey,
            dailyQuoteRef.current?.quote || ''
          )
        );
      } finally {
        setQuoteLoading(false);
      }
    },
    [todayKey]
  );

  // Auto-generate today's quote once per day when missing or stale
  useEffect(() => {
    if (!dailyQuote || dailyQuote.dateKey !== todayKey) {
      void fetchDailyQuote(false);
    }
  }, [todayKey, dailyQuote, fetchDailyQuote]);

  // AI Reminder trigger
  const triggerReminder = useCallback(
    async (showAsBanner = true) => {
      const targetToday = pagesRef.current.find(
        (p) => p.kind === 'daily' && p.dateKey === todayKey
      );
      const todayTodos = targetToday
        ? blocksRef.current.filter(
            (b) => b.pageId === targetToday.id && b.type === 'todo' && b.content.trim()
          )
        : [];
      const pending = todayTodos.filter((b) => !b.checked);
      const completedCount = todayTodos.length - pending.length;

      const nowMins = getCurrentMinutesNow();
      const scheduled = pending
        .filter((b) => parseTimeToMinutes(b.startTime) !== null)
        .sort(
          (a, b) =>
            (parseTimeToMinutes(a.startTime) ?? 0) -
            (parseTimeToMinutes(b.startTime) ?? 0)
        );

      const currentBlock = scheduled.find((b) => {
        const s = parseTimeToMinutes(b.startTime);
        const e = parseTimeToMinutes(b.endTime) ?? (s !== null ? s + 60 : null);
        return s !== null && e !== null && nowMins >= s && nowMins < e;
      });
      const upcomingBlock = scheduled.find((b) => {
        const s = parseTimeToMinutes(b.startTime);
        return s !== null && s > nowMins;
      });

      const isStaticHost =
        typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io');
      const activeLabelStatic = currentBlock
        ? `${formatTimeRange(currentBlock.startTime, currentBlock.endTime)} — ${currentBlock.content}`
        : '';
      const nextLabelStatic = upcomingBlock
        ? `${formatTimeRange(upcomingBlock.startTime, upcomingBlock.endTime)} — ${upcomingBlock.content}`
        : '';
      const taskLabelsStatic = pending.map((b) =>
        b.startTime
          ? `${formatTimeRange(b.startTime, b.endTime)} — ${b.content.trim()}`
          : b.content.trim()
      );
      if (isStaticHost) {
        setReminder(
          getClientFallbackReminder(
            taskLabelsStatic,
            completedCount,
            todayTodos.length,
            activeLabelStatic,
            nextLabelStatic
          )
        );
        setReminderVisible(true);
        return;
      }

      setReminderLoading(true);
      setReminderError(null);
      if (showAsBanner) setReminderVisible(true);

      try {
        const res = await fetch('/api/reminder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tasks: pending.map((b) =>
              b.startTime
                ? `${formatTimeRange(b.startTime, b.endTime)} — ${b.content.trim()}`
                : b.content.trim()
            ),
            completedCount,
            totalCount: todayTodos.length,
            currentTime: formatCurrentClockTime(),
            activeBlock: currentBlock
              ? `${formatTimeRange(currentBlock.startTime, currentBlock.endTime)} — ${currentBlock.content}`
              : '',
            nextBlock: upcomingBlock
              ? `${formatTimeRange(upcomingBlock.startTime, upcomingBlock.endTime)} — ${upcomingBlock.content}`
              : '',
          }),
        });
        const data = await parseJsonSafe(res);
        const activeLabel = currentBlock
          ? `${formatTimeRange(currentBlock.startTime, currentBlock.endTime)} — ${currentBlock.content}`
          : '';
        const nextLabel = upcomingBlock
          ? `${formatTimeRange(upcomingBlock.startTime, upcomingBlock.endTime)} — ${upcomingBlock.content}`
          : '';
        const taskLabels = pending.map((b) =>
          b.startTime
            ? `${formatTimeRange(b.startTime, b.endTime)} — ${b.content.trim()}`
            : b.content.trim()
        );
        if (!res.ok || !data || typeof data.headline !== 'string' || typeof data.message !== 'string') {
          const fallbackMsg = getClientFallbackReminder(
            taskLabels,
            completedCount,
            todayTodos.length,
            activeLabel,
            nextLabel
          );
          setReminder(fallbackMsg);
          setReminderVisible(true);
          return;
        }
        const msg: ReminderMessage = {
          headline: data.headline,
          message: data.message,
          nextAction: typeof data.nextAction === 'string' ? data.nextAction : '',
          generatedAt: typeof data.generatedAt === 'number' ? data.generatedAt : Date.now(),
        };
        setReminder(msg);
        setReminderVisible(true);

        if (desktopAlerts && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            new Notification(`Safar · ${msg.headline}`, {
              body: msg.message,
            });
          } catch {
            // Safe fallback inside iframe environments
          }
        }
      } catch {
        const activeLabel = currentBlock
          ? `${formatTimeRange(currentBlock.startTime, currentBlock.endTime)} — ${currentBlock.content}`
          : '';
        const nextLabel = upcomingBlock
          ? `${formatTimeRange(upcomingBlock.startTime, upcomingBlock.endTime)} — ${upcomingBlock.content}`
          : '';
        const taskLabels = pending.map((b) =>
          b.startTime
            ? `${formatTimeRange(b.startTime, b.endTime)} — ${b.content.trim()}`
            : b.content.trim()
        );
        setReminder(
          getClientFallbackReminder(
            taskLabels,
            completedCount,
            todayTodos.length,
            activeLabel,
            nextLabel
          )
        );
        setReminderVisible(true);
      } finally {
        setReminderLoading(false);
      }
    },
    [todayKey, desktopAlerts]
  );

  const toggleDesktopAlerts = useCallback(async () => {
    if (desktopAlerts) {
      setDesktopAlerts(false);
      try {
        localStorage.setItem('safar.desktopAlerts', '0');
      } catch {
        // ignore
      }
      showToast('Desktop notifications turned off', false);
      return;
    }
    if (typeof Notification === 'undefined') {
      showToast('Desktop notifications are not supported here — in-app reminders stay active', false);
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        setDesktopAlerts(true);
        localStorage.setItem('safar.desktopAlerts', '1');
        showToast('Desktop reminders enabled', false);
      } else {
        showToast('Permission not granted — in-app reminders stay active', false);
      }
    } catch {
      showToast('In-app reminders stay active', false);
    }
  }, [desktopAlerts, showToast]);

  // Scheduled periodic AI reminders (only when user keeps interval > 0)
  useEffect(() => {
    if (reminderInterval === 0) return;
    const ms = reminderInterval * 60 * 1000;
    const timer = window.setInterval(() => {
      void triggerReminder(true);
    }, ms);
    return () => window.clearInterval(timer);
  }, [reminderInterval, triggerReminder]);

  // Live Countdown Timer ticker (side effects safely outside state updater)
  const completedTimerRef = useRef<string | null>(null);
  useEffect(() => {
    if (!activeTimer || !activeTimer.running) return;
    const interval = window.setInterval(() => {
      setActiveTimer((prev) => {
        if (!prev || !prev.running) return prev;
        const remaining = prev.endsAt
          ? Math.max(0, Math.round((prev.endsAt - Date.now()) / 1000))
          : Math.max(0, prev.remainingSeconds - 1);
        if (remaining <= 0) {
          return {
            ...prev,
            remainingSeconds: 0,
            running: false,
            endsAt: null,
          };
        }
        return { ...prev, remainingSeconds: remaining };
      });
    }, 500);
    return () => window.clearInterval(interval);
  }, [activeTimer?.running, activeTimer?.endsAt]);

  useEffect(() => {
    if (!activeTimer || activeTimer.running || activeTimer.remainingSeconds > 0) {
      if (activeTimer && activeTimer.remainingSeconds > 0) {
        completedTimerRef.current = null;
      }
      return;
    }
    const key = `${activeTimer.blockId}:${activeTimer.totalSeconds}`;
    if (completedTimerRef.current === key) return;
    completedTimerRef.current = key;
    playGentleChime();
    showToast(`Timer finished: ${activeTimer.label}`, false);
    if (desktopAlerts && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification('Safar · Time block complete', { body: activeTimer.label });
      } catch {
        // ignore iframe restrictions
      }
    }
  }, [activeTimer, showToast, desktopAlerts]);

  const startBlockTimer = useCallback((block: Block) => {
    const label = block.content.trim() || 'Focus session';
    let durationMinutes = getDurationMinutes(block.startTime, block.endTime);

    // If the task is happening right now, count down to its exact endTime!
    const nowMins = getCurrentMinutesNow();
    const s = parseTimeToMinutes(block.startTime);
    const e = parseTimeToMinutes(block.endTime);
    if (s !== null && e !== null && nowMins >= s && nowMins < e) {
      durationMinutes = Math.max(1, Math.round(e - nowMins));
    }

    const totalSeconds = durationMinutes * 60;
    setActiveTimer({
      blockId: block.id,
      label,
      totalSeconds,
      remainingSeconds: totalSeconds,
      running: true,
      endsAt: Date.now() + totalSeconds * 1000,
    });
  }, []);

  const startCustomTimer = useCallback(
    (blockId: string, label: string, minutes: number) => {
      const totalSeconds = Math.max(60, Math.round(minutes * 60));
      setActiveTimer({
        blockId,
        label: label.trim() || 'Focus session',
        totalSeconds,
        remainingSeconds: totalSeconds,
        running: true,
        endsAt: Date.now() + totalSeconds * 1000,
      });
    },
    []
  );

  const toggleTimerPause = useCallback(() => {
    setActiveTimer((prev) => {
      if (!prev) return null;
      if (prev.running) {
        const remaining = prev.endsAt
          ? Math.max(0, Math.round((prev.endsAt - Date.now()) / 1000))
          : prev.remainingSeconds;
        return { ...prev, running: false, remainingSeconds: remaining, endsAt: null };
      }
      const nextRemaining = prev.remainingSeconds > 0 ? prev.remainingSeconds : prev.totalSeconds;
      return {
        ...prev,
        running: true,
        remainingSeconds: nextRemaining,
        endsAt: Date.now() + nextRemaining * 1000,
      };
    });
  }, []);

  const resetTimer = useCallback(() => {
    setActiveTimer((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        running: false,
        remainingSeconds: prev.totalSeconds,
        endsAt: null,
      };
    });
  }, []);

  const stopTimer = useCallback(() => {
    setActiveTimer(null);
  }, []);

  // Watch for exact midnight rollover (11:59:59 PM -> 12:00:00 AM) to roll tasks & swap quote
  useEffect(() => {
    const checkDateRollover = () => {
      const current = getTodayKey();
      if (current === todayKey) return;
      const prevPages = pagesRef.current;
      const prevBlocks = blocksRef.current;
      // Archive previous day's marked/completed totals before rollover moves unfinished items
      const oldTodayPage = prevPages.find((p) => p.kind === 'daily' && p.dateKey === todayKey);
      if (oldTodayPage) {
        const oldTodos = prevBlocks.filter(
          (b) => b.pageId === oldTodayPage.id && b.type === 'todo'
        );
        const planned = oldTodos.length;
        const completed = oldTodos.filter((b) => b.checked).length;
        setDailyHistory((prev) => ({
          ...prev,
          [todayKey]: {
            planned: Math.max(prev[todayKey]?.planned ?? 0, planned),
            completed: Math.max(prev[todayKey]?.completed ?? 0, completed),
          },
        }));
      }
      const result = runAutoRollover(prevPages, prevBlocks, current);
      const ensuredToday = ensureDailyPage(result.pages, current);
      const tmrwKey = addDays(current, 1);
      const ensuredTomorrow = ensureDailyPage(ensuredToday.pages, tmrwKey);

      setTodayKey(current);
      setPages(ensuredTomorrow.pages);
      setBlocks(result.blocks);
      setActivePageId(ensuredToday.page.id);
      quoteRequestedForDateRef.current = null;

      if (result.movedCount > 0) {
        setUndoStack((prev) => [
          ...prev.slice(-(MAX_UNDO - 1)),
          { pages: prevPages, blocks: prevBlocks, label: 'auto rollover' },
        ]);
        showToast(
          `New day · Moved ${result.movedCount} unfinished task${
            result.movedCount === 1 ? '' : 's'
          } into Today`,
          true
        );
      } else {
        showToast('New day started · Generating today’s quote', false);
      }
    };

    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      0,
      0,
      0,
      150
    );
    const msUntilMidnight = Math.max(500, nextMidnight.getTime() - now.getTime());
    const exactTimer = window.setTimeout(checkDateRollover, msUntilMidnight);
    const safetyInterval = window.setInterval(checkDateRollover, 5000);

    return () => {
      window.clearTimeout(exactTimer);
      window.clearInterval(safetyInterval);
    };
  }, [todayKey, showToast]);

  const clearFocusRequest = useCallback(() => setFocusBlockId(null), []);

  useEffect(() => {
    if (!highlightBlockId) return;
    const t = window.setTimeout(() => setHighlightBlockId(null), 1600);
    return () => window.clearTimeout(t);
  }, [highlightBlockId]);

  // Page operations
  const openOrCreateDailyPage = useCallback((dateKey: string) => {
    const ensured = ensureDailyPage(pagesRef.current, dateKey);
    if (ensured.created) {
      setPages(ensured.pages);
    }
    setActivePageId(ensured.page.id);
    return ensured.page;
  }, []);

  const createCustomPage = useCallback(
    (parentId: string | null = null, title = 'Untitled') => {
      const newPage: Page = {
        id: createId('page'),
        title,
        kind: 'custom',
        icon: 'file-text',
        cover: null,
        parentId,
        isExpanded: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      const firstBlock = createEmptyBlock(newPage.id, 'todo', '');
      setPages((prev) =>
        prev
          .map((p) => (p.id === parentId ? { ...p, isExpanded: true } : p))
          .concat(newPage)
      );
      setBlocks((prev) => [...prev, firstBlock]);
      setActivePageId(newPage.id);
      setFocusBlockId(firstBlock.id);
      return newPage;
    },
    []
  );

  const updatePage = useCallback(
    (
      pageId: string,
      patch: Partial<Pick<Page, 'title' | 'icon' | 'cover' | 'isExpanded'>>
    ) => {
      setPages((prev) =>
        prev.map((p) =>
          p.id === pageId ? { ...p, ...patch, updatedAt: Date.now() } : p
        )
      );
    },
    []
  );

  const deleteCustomPage = useCallback(
    (pageId: string) => {
      const target = pagesRef.current.find((p) => p.id === pageId);
      if (!target || target.kind === 'daily') return;
      pushUndo(`delete "${target.title || 'Untitled'}"`);

      const toDelete = new Set<string>([pageId]);
      let added = true;
      while (added) {
        added = false;
        for (const p of pagesRef.current) {
          if (p.parentId && toDelete.has(p.parentId) && !toDelete.has(p.id)) {
            toDelete.add(p.id);
            added = true;
          }
        }
      }

      const nextPages = pagesRef.current.filter((p) => !toDelete.has(p.id));
      const nextBlocks = blocksRef.current.filter((b) => !toDelete.has(b.pageId));
      setPages(nextPages);
      setBlocks(nextBlocks);

      if (toDelete.has(activePageId)) {
        const fallback =
          nextPages.find((p) => p.kind === 'daily' && p.dateKey === todayKey) ||
          nextPages[0];
        if (fallback) setActivePageId(fallback.id);
      }
      showToast(`Deleted "${target.title || 'Untitled'}"`, true);
    },
    [activePageId, pushUndo, showToast, todayKey]
  );

  // Block operations
  const updateBlock = useCallback((blockId: string, patch: Partial<Block>) => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, ...patch } : b))
    );
  }, []);

  const updateBlockSchedule = useCallback(
    (blockId: string, startTime: string | null, endTime: string | null) => {
      setBlocks((prev) =>
        prev.map((b) => (b.id === blockId ? { ...b, startTime, endTime } : b))
      );
    },
    []
  );

  const addScheduledTask = useCallback(
    (pageId: string, content: string, startTime: string, endTime: string): Block => {
      const created: Block = {
        ...createEmptyBlock(pageId, 'todo', content),
        startTime,
        endTime,
      };
      setBlocks((prev) => insertBlockAfter(prev, pageId, null, created, null));
      return created;
    },
    []
  );

  const toggleTodoChecked = useCallback((blockId: string) => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, checked: !b.checked } : b))
    );
  }, []);

  const toggleCollapse = useCallback((blockId: string) => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, collapsed: !b.collapsed } : b))
    );
  }, []);

  const convertBlockType = useCallback(
    (blockId: string, nextType: BlockType, nextContent?: string) => {
      setBlocks((prev) =>
        prev.map((b) => {
          if (b.id !== blockId) return b;
          return {
            ...b,
            type: nextType,
            content:
              nextContent !== undefined
                ? nextContent
                : nextType === 'divider'
                ? ''
                : b.content,
            checked: nextType === 'todo' ? Boolean(b.checked) : undefined,
            collapsed: nextType === 'toggle' ? Boolean(b.collapsed) : undefined,
            calloutTone:
              nextType === 'callout' ? b.calloutTone || 'neutral' : undefined,
          };
        })
      );
      if (nextType !== 'divider') {
        setFocusBlockId(blockId);
      }
    },
    []
  );

  const setCalloutTone = useCallback((blockId: string, tone: CalloutTone) => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, calloutTone: tone } : b))
    );
  }, []);

  const addBlockAfter = useCallback(
    (
      pageId: string,
      afterBlockId: string | null,
      type: BlockType = 'todo',
      content = '',
      explicitParentId?: string | null
    ): Block => {
      const created = createEmptyBlock(pageId, type, content);
      setBlocks((prev) =>
        insertBlockAfter(prev, pageId, afterBlockId, created, explicitParentId)
      );
      if (type !== 'divider') {
        setFocusBlockId(created.id);
      }
      return created;
    },
    []
  );

  const deleteBlock = useCallback(
    (blockId: string, silent = false) => {
      const target = blocksRef.current.find((b) => b.id === blockId);
      if (!target) return;
      if (!silent) pushUndo('delete block');
      setBlocks((prev) => deleteBlockSubtree(prev, blockId));
      if (activeTimer?.blockId === blockId) {
        setActiveTimer(null);
      }
      if (!silent) showToast('Block deleted', true);
    },
    [pushUndo, showToast, activeTimer?.blockId]
  );

  const duplicateBlock = useCallback((blockId: string) => {
    setBlocks((prev) => {
      const res = duplicateBlockSubtree(prev, blockId);
      setFocusBlockId(res.newRootId);
      return res.blocks;
    });
  }, []);

  const indent = useCallback((blockId: string) => {
    setBlocks((prev) => indentBlock(prev, blockId));
    setFocusBlockId(blockId);
  }, []);

  const outdent = useCallback((blockId: string) => {
    setBlocks((prev) => outdentBlock(prev, blockId));
    setFocusBlockId(blockId);
  }, []);

  const reorderByDelta = useCallback((blockId: string, delta: -1 | 1) => {
    setBlocks((prev) => reorderSiblingByDelta(prev, blockId, delta));
    setFocusBlockId(blockId);
  }, []);

  const moveBlock = useCallback(
    (
      sourceId: string,
      targetPageId: string,
      targetBlockId: string | null,
      position: 'before' | 'after' | 'inside' | 'end' | 'start'
    ) => {
      const source = blocksRef.current.find((b) => b.id === sourceId);
      if (!source) return;
      const crossPage = source.pageId !== targetPageId;
      if (crossPage) pushUndo('move task');
      setBlocks((prev) =>
        moveBlockToTarget(prev, sourceId, targetPageId, targetBlockId, position, {
          clearCarriedFrom: crossPage,
        })
      );
      if (crossPage) {
        const destPage = pagesRef.current.find((p) => p.id === targetPageId);
        const destLabel = destPage
          ? destPage.kind === 'daily' && destPage.dateKey
            ? formatDailyTitle(destPage.dateKey, todayKey)
            : destPage.title || 'Untitled'
          : 'page';
        showToast(`Moved to ${destLabel}`, true);
      }
    },
    [pushUndo, showToast, todayKey]
  );

  const moveUnfinishedToTomorrow = useCallback(
    (fromPageId: string) => {
      const ensured = ensureDailyPage(pagesRef.current, tomorrowKey);
      const result = moveUnfinishedTodosBetweenPages(
        blocksRef.current,
        fromPageId,
        ensured.page.id
      );
      if (result.movedCount === 0) {
        showToast('No unfinished tasks to move', false);
        return;
      }
      pushUndo('move tasks to Tomorrow');
      if (ensured.created) setPages(ensured.pages);
      setBlocks(result.blocks);
      showToast(
        `Moved ${result.movedCount} unfinished task${
          result.movedCount === 1 ? '' : 's'
        } to Tomorrow`,
        true
      );
    },
    [pushUndo, showToast, tomorrowKey]
  );

  const addBacklogTask = useCallback(
    (content: string) => {
      const trimmed = content.trim();
      if (!trimmed) return;
      const now = Date.now();
      setPages((prev) =>
        prev.some((p) => p.id === BACKLOG_PAGE_ID)
          ? prev
          : [
              ...prev,
              {
                id: BACKLOG_PAGE_ID,
                title: 'Someday Backlog',
                kind: 'custom',
                icon: 'inbox',
                cover: null,
                parentId: null,
                isExpanded: true,
                createdAt: now,
                updatedAt: now,
              },
            ]
      );
      setBlocks((prev) => {
        const existing = prev.filter((b) => b.pageId === BACKLOG_PAGE_ID);
        const maxOrder = existing.reduce((m, b) => Math.max(m, b.order), -1);
        const block: Block = {
          ...createEmptyBlock(BACKLOG_PAGE_ID, 'todo', trimmed),
          order: maxOrder + 1,
          carriedFromDate: null,
        };
        return [...prev, block];
      });
      showToast('Added to Someday Backlog', false);
    },
    [showToast]
  );

  const moveBlockToBacklog = useCallback(
    (sourceId: string) => {
      const source = blocksRef.current.find((b) => b.id === sourceId);
      if (!source || source.pageId === BACKLOG_PAGE_ID) return;
      pushUndo('move to Someday Backlog');
      const now = Date.now();
      const originPage = pagesRef.current.find((p) => p.id === source.pageId);
      const stampDate =
        source.carriedFromDate ||
        (originPage?.kind === 'daily' && originPage.dateKey ? originPage.dateKey : todayKey);
      setPages((prev) =>
        prev.some((p) => p.id === BACKLOG_PAGE_ID)
          ? prev
          : [
              ...prev,
              {
                id: BACKLOG_PAGE_ID,
                title: 'Someday Backlog',
                kind: 'custom',
                icon: 'inbox',
                cover: null,
                parentId: null,
                isExpanded: true,
                createdAt: now,
                updatedAt: now,
              },
            ]
      );
      setBlocks((prev) =>
        moveBlockToTarget(prev, sourceId, BACKLOG_PAGE_ID, null, 'end', {
          clearCarriedFrom: false,
        }).map((b) =>
          b.id === sourceId
            ? {
                ...b,
                checked: false,
                startTime: null,
                endTime: null,
                carriedFromDate: stampDate,
              }
            : b
        )
      );
      showToast('Moved to Someday Backlog', true);
    },
    [pushUndo, showToast, todayKey]
  );

  const moveBacklogToDay = useCallback(
    (blockId: string, target: 'today' | 'tomorrow') => {
      const targetKey = target === 'today' ? todayKey : tomorrowKey;
      const ensured = ensureDailyPage(pagesRef.current, targetKey);
      if (ensured.created) setPages(ensured.pages);
      pushUndo(`push to ${target === 'today' ? 'Today' : 'Tomorrow'}`);
      setBlocks((prev) =>
        moveBlockToTarget(prev, blockId, ensured.page.id, null, 'end', {
          clearCarriedFrom: true,
        })
      );
      showToast(`Pushed to ${target === 'today' ? 'Today' : 'Tomorrow'}`, true);
    },
    [pushUndo, showToast, todayKey, tomorrowKey]
  );

  const jumpToBlock = useCallback((pageId: string, blockId: string) => {
    setActivePageId(pageId);
    setHighlightBlockId(blockId);
    setFocusBlockId(blockId);
  }, []);

  const focusBlock = useCallback((blockId: string) => {
    setFocusBlockId(blockId);
  }, []);

  const exportWorkspaceJson = useCallback(() => {
    const payload: WorkspaceSnapshot = {
      version: STORAGE_VERSION,
      pages: pagesRef.current,
      blocks: blocksRef.current,
      activePageId,
      splitTomorrow,
      lastRolloverDate: todayKey,
      theme,
      dailyQuote,
      reminderInterval,
      dailyHistory,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `safar-backup-${todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup exported as JSON', false);
  }, [activePageId, splitTomorrow, todayKey, theme, dailyQuote, reminderInterval, dailyHistory, showToast]);

  const importWorkspaceJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const raw = JSON.parse(text);
        const validated = validateImportPayload(raw);
        if (!validated) {
          showToast('Could not read backup file', false);
          return;
        }
        pushUndo('import backup');
        setPages(validated.pages);
        setBlocks(validated.blocks);
        setActivePageId(validated.activePageId);
        setSplitTomorrow(validated.splitTomorrow);
        if (validated.theme) setTheme(validated.theme);
        if (validated.dailyQuote !== undefined) setDailyQuote(validated.dailyQuote);
        if (validated.reminderInterval !== undefined) setReminderInterval(validated.reminderInterval);
        if (validated.dailyHistory) setDailyHistory(validated.dailyHistory);
        showToast('Workspace backup restored', true);
      } catch {
        showToast('Invalid JSON backup file', false);
      }
    },
    [pushUndo, showToast]
  );

  const startFreshWorkspace = useCallback(() => {
    pushUndo('clear workspace');
    const fresh = createEmptyWorkspace();
    setPages(fresh.pages);
    setBlocks(fresh.blocks);
    setActivePageId(fresh.activePageId);
    setDailyHistory({});
    setSplitTomorrow(false);
    setActiveTimer(null);
    showToast('Cleared to a fresh workspace', true);
  }, [pushUndo, showToast]);

  const restoreSampleWorkspace = useCallback(() => {
    pushUndo('load sample workspace');
    const seed = createSeedWorkspace();
    setPages(seed.pages);
    setBlocks(seed.blocks);
    setActivePageId(seed.activePageId);
    setDailyHistory(seed.dailyHistory || {});
    setSplitTomorrow(false);
    showToast('Sample workspace loaded', true);
  }, [pushUndo, showToast]);

  const setPageCover = useCallback(
    (pageId: string, cover: CoverPreset | null) => {
      updatePage(pageId, { cover });
    },
    [updatePage]
  );

  const setPageIcon = useCallback(
    (pageId: string, icon: PageIconName | null) => {
      updatePage(pageId, { icon });
    },
    [updatePage]
  );

  return {
    todayKey,
    tomorrowKey,
    pages,
    blocks,
    activePage,
    activePageId,
    setActivePageId,
    todayPage,
    tomorrowPage,
    backlogPageId: BACKLOG_PAGE_ID,
    backlogItems,
    backlogCount,
    splitTomorrow,
    setSplitTomorrow,
    theme,
    setTheme,
    toggleTheme,
    dailyQuote,
    quoteLoading,
    quoteError,
    fetchDailyQuote,
    reminder,
    reminderLoading,
    reminderError,
    reminderVisible,
    setReminderVisible,
    reminderInterval,
    setReminderInterval,
    dailyHistory,
    triggerReminder,
    desktopAlerts,
    toggleDesktopAlerts,
    activeTimer,
    startBlockTimer,
    startCustomTimer,
    toggleTimerPause,
    resetTimer,
    stopTimer,
    toast,
    dismissToast,
    canUndo: undoStack.length > 0,
    undo,
    focusBlockId,
    clearFocusRequest,
    highlightBlockId,
    openOrCreateDailyPage,
    createCustomPage,
    updatePage,
    setPageCover,
    setPageIcon,
    deleteCustomPage,
    updateBlock,
    updateBlockSchedule,
    addScheduledTask,
    toggleTodoChecked,
    toggleCollapse,
    convertBlockType,
    setCalloutTone,
    addBlockAfter,
    deleteBlock,
    duplicateBlock,
    indent,
    outdent,
    reorderByDelta,
    moveBlock,
    moveBlockToBacklog,
    addBacklogTask,
    moveBacklogToDay,
    moveUnfinishedToTomorrow,
    jumpToBlock,
    focusBlock,
    exportWorkspaceJson,
    importWorkspaceJson,
    startFreshWorkspace,
    restoreSampleWorkspace,
  };
}
