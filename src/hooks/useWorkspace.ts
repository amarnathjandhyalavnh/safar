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
  StreakState,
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
  isPastDate,
  parseTimeToMinutes,
} from '../utils/dates';
import { fetchApiJson } from '../utils/api';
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
  applyStreakCompletion,
  EMPTY_STREAK,
} from '../utils/streak';
import {
  collectUnfinishedRootTodos,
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
  setBlockPriority,
} from '../utils/tree';

export interface EndOfDayReviewState {
  mode: 'midnight' | 'manual';
  fromDateKey: string;
  targetLabel: 'Today' | 'Tomorrow';
  targetDateKey: string;
  taskIds: string[];
  subtaskCounts: Record<string, number>;
}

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
  const [streak, setStreak] = useState<StreakState>(
    () => initialRef.current!.snapshot.streak ?? { ...EMPTY_STREAK }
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
  const [pendingReview, setPendingReview] = useState<EndOfDayReviewState | null>(null);
  const [priorityPromptBlockId, setPriorityPromptBlockId] = useState<string | null>(null);
  const [streakCelebration, setStreakCelebration] = useState<{
    id: string;
    count: number;
    event: 'started' | 'extended';
  } | null>(null);

  const dismissStreakCelebration = useCallback(() => {
    setStreakCelebration(null);
  }, []);

  const pagesRef = useRef(pages);
  const blocksRef = useRef(blocks);
  const dailyQuoteRef = useRef(dailyQuote);
  const streakRef = useRef(streak);
  const pendingPriorityIdsRef = useRef<Set<string>>(new Set());
  pagesRef.current = pages;
  blocksRef.current = blocks;
  dailyQuoteRef.current = dailyQuote;
  streakRef.current = streak;

  const toastTimerRef = useRef<number | null>(null);
  const quoteRequestedForDateRef = useRef<string | null>(null);
  const quotaWarnedRef = useRef(false);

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
      streak: streakRef.current,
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
      if (last.streak) {
        setStreak(last.streak);
      }
      showToast(`Undid ${last.label.toLowerCase()}`, false);
      return prev.slice(0, -1);
    });
  }, [showToast]);

  // Persist to localStorage
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const result = saveWorkspace({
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
        streak,
      });
      if (!result.ok && result.quotaExceeded && !quotaWarnedRef.current) {
        quotaWarnedRef.current = true;
        showToast(
          'Storage is full — remove a custom cover photo or export a backup',
          false
        );
      } else if (result.ok) {
        quotaWarnedRef.current = false;
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [
    pages,
    blocks,
    activePageId,
    splitTomorrow,
    todayKey,
    theme,
    dailyQuote,
    reminderInterval,
    dailyHistory,
    streak,
    showToast,
  ]);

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

  const completedTodos = useMemo(
    () => blocks.filter((b) => b.type === 'todo' && Boolean(b.checked)),
    [blocks]
  );

  const completedCount = completedTodos.length;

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

      setQuoteLoading(true);
      setQuoteError(null);
      try {
        const { ok, data } = await fetchApiJson('/api/quote', {
          tasks: pendingTasks,
          timeOfDay: getTimeOfDay(),
          dateKey: todayKey,
          previousQuote: dailyQuoteRef.current?.quote || '',
          force,
        });
        if (!ok || !data || typeof data.quote !== 'string') {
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

      setReminderLoading(true);
      setReminderError(null);
      if (showAsBanner) setReminderVisible(true);

      try {
        const { ok, data } = await fetchApiJson('/api/reminder', {
          tasks: taskLabels,
          completedCount,
          totalCount: todayTodos.length,
          currentTime: formatCurrentClockTime(),
          activeBlock: activeLabel,
          nextBlock: nextLabel,
        });
        if (!ok || !data || typeof data.headline !== 'string' || typeof data.message !== 'string') {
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
      const pastDailyPageIds = prevPages
        .filter((p) => p.kind === 'daily' && p.dateKey && p.dateKey < current)
        .sort((a, b) => (a.dateKey || '').localeCompare(b.dateKey || ''))
        .map((p) => p.id);
      const unfinishedEntries = collectUnfinishedRootTodos(prevBlocks, pastDailyPageIds);

      const ensuredToday = ensureDailyPage(prevPages, current);
      const tmrwKey = addDays(current, 1);
      const ensuredTomorrow = ensureDailyPage(ensuredToday.pages, tmrwKey);

      setTodayKey(current);
      setPages(ensuredTomorrow.pages);
      setActivePageId(ensuredToday.page.id);
      quoteRequestedForDateRef.current = null;

      if (unfinishedEntries.length > 0) {
        const subtaskCounts: Record<string, number> = {};
        for (const entry of unfinishedEntries) {
          subtaskCounts[entry.block.id] = entry.subtaskCount;
        }
        setPendingReview({
          mode: 'midnight',
          fromDateKey: todayKey,
          targetLabel: 'Today',
          targetDateKey: current,
          taskIds: unfinishedEntries.map((e) => e.block.id),
          subtaskCounts,
        });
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
      patch: Partial<Pick<Page, 'title' | 'icon' | 'cover' | 'coverImage' | 'isExpanded'>>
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

  const isPastDailyPageId = useCallback(
    (pageId: string): boolean => {
      const target = pagesRef.current.find((p) => p.id === pageId);
      return Boolean(
        target &&
          target.kind === 'daily' &&
          target.dateKey &&
          isPastDate(target.dateKey, todayKey)
      );
    },
    [todayKey]
  );

  const isBlockOnPastDailyPage = useCallback(
    (blockId: string): boolean => {
      const target = blocksRef.current.find((b) => b.id === blockId);
      return Boolean(target && isPastDailyPageId(target.pageId));
    },
    [isPastDailyPageId]
  );

  // Block operations
  const updateBlock = useCallback(
    (blockId: string, patch: Partial<Block>) => {
      if (isBlockOnPastDailyPage(blockId)) {
        showToast('Past days are locked — edit tasks on Today or an upcoming day.', false);
        return;
      }
      const existing = blocksRef.current.find((b) => b.id === blockId);
      if (
        existing &&
        existing.type === 'todo' &&
        !existing.checked &&
        existing.pageId !== BACKLOG_PAGE_ID &&
        existing.content.trim() === '' &&
        typeof patch.content === 'string' &&
        patch.content.trim().length > 0
      ) {
        pendingPriorityIdsRef.current.add(blockId);
      }
      setBlocks((prev) =>
        prev.map((b) => (b.id === blockId ? { ...b, ...patch } : b))
      );
    },
    [isBlockOnPastDailyPage, showToast]
  );

  const updateBlockSchedule = useCallback(
    (blockId: string, startTime: string | null, endTime: string | null) => {
      if (isBlockOnPastDailyPage(blockId)) {
        showToast('Past days are locked — schedule tasks on Today or an upcoming day.', false);
        return;
      }
      setBlocks((prev) =>
        prev.map((b) => (b.id === blockId ? { ...b, startTime, endTime } : b))
      );
    },
    [isBlockOnPastDailyPage, showToast]
  );

  const addScheduledTask = useCallback(
    (pageId: string, content: string, startTime: string, endTime: string): Block => {
      const created: Block = {
        ...createEmptyBlock(pageId, 'todo', content),
        startTime,
        endTime,
      };
      if (isPastDailyPageId(pageId)) {
        showToast('Past days are locked — schedule tasks on Today or an upcoming day.', false);
        return created;
      }
      setBlocks((prev) => insertBlockAfter(prev, pageId, null, created, null));
      if (content.trim().length > 0) {
        setPriorityPromptBlockId(created.id);
      }
      return created;
    },
    [isPastDailyPageId, showToast]
  );

  const notifyTaskCreated = useCallback(
    (blockId: string): boolean => {
      if (!pendingPriorityIdsRef.current.has(blockId)) return false;
      const target = blocksRef.current.find((b) => b.id === blockId);
      if (!target || target.type !== 'todo' || target.checked) {
        pendingPriorityIdsRef.current.delete(blockId);
        return false;
      }
      if (isPastDailyPageId(target.pageId)) {
        pendingPriorityIdsRef.current.delete(blockId);
        return false;
      }
      if (!target.content.trim()) return false;
      pendingPriorityIdsRef.current.delete(blockId);
      setPriorityPromptBlockId(blockId);
      return true;
    },
    [isPastDailyPageId]
  );

  const answerPriorityPrompt = useCallback(
    (isPriority: boolean) => {
      const targetId = priorityPromptBlockId;
      setPriorityPromptBlockId(null);
      if (!targetId) return;
      pendingPriorityIdsRef.current.delete(targetId);
      if (!isPriority) return;
      const target = blocksRef.current.find((b) => b.id === targetId);
      if (!target || isPastDailyPageId(target.pageId)) return;
      pushUndo('set priority task');
      setBlocks((prev) => setBlockPriority(prev, targetId, true));
      setHighlightBlockId(targetId);
      const label = target.content.trim();
      const short = label.length > 32 ? `${label.slice(0, 32)}…` : label || 'Task';
      showToast(`"${short}" pinned to top as Priority`, true);
    },
    [priorityPromptBlockId, isPastDailyPageId, pushUndo, showToast]
  );

  const toggleBlockPriority = useCallback(
    (blockId: string) => {
      const target = blocksRef.current.find((b) => b.id === blockId);
      if (!target || target.type !== 'todo') return;
      if (isPastDailyPageId(target.pageId)) {
        showToast('Past days are locked — cannot change priority on past tasks.', false);
        return;
      }
      const nextPriority = !target.isPriority;
      pushUndo(nextPriority ? 'set priority task' : 'remove priority');
      setBlocks((prev) => setBlockPriority(prev, blockId, nextPriority));
      if (nextPriority) {
        setHighlightBlockId(blockId);
      }
      const label = target.content.trim();
      const short = label.length > 32 ? `${label.slice(0, 32)}…` : label || 'Task';
      showToast(
        nextPriority ? `"${short}" pinned to top as Priority` : `Removed priority from "${short}"`,
        true
      );
    },
    [isPastDailyPageId, pushUndo, showToast]
  );

  const toggleTodoChecked = useCallback(
    (blockId: string) => {
      const target = blocksRef.current.find((b) => b.id === blockId);
      if (!target || target.type !== 'todo') return;
      if (isPastDailyPageId(target.pageId)) {
        showToast('Past days are locked — past history cannot be modified.', false);
        return;
      }
      const completing = !target.checked;
      pushUndo(completing ? 'complete task' : 'restore task');
      const now = Date.now();
      setBlocks((prev) =>
        prev.map((b) =>
          b.id === blockId
            ? {
                ...b,
                checked: completing,
                completedAt: completing ? now : null,
                completedDateKey: completing ? todayKey : null,
              }
            : b
        )
      );
      const label = target.content.trim();
      const short = label.length > 36 ? `${label.slice(0, 36)}…` : label || 'Task';
      if (completing) {
        const result = applyStreakCompletion(streakRef.current, now, todayKey);
        setStreak(result.streak);
        if (result.event === 'started' || result.event === 'extended') {
          setStreakCelebration({
            id: createId('streak'),
            count: result.streak.count,
            event: result.event,
          });
        }
        const streakSuffix =
          result.event === 'started'
            ? ` · Day 1 streak started!`
            : result.event === 'extended'
            ? ` · Day ${result.streak.count} streak!`
            : '';
        showToast(`Completed "${short}"${streakSuffix}`, true);
      } else {
        showToast(`Restored "${short}"`, true);
      }
    },
    [isPastDailyPageId, pushUndo, showToast, todayKey]
  );

  const toggleCollapse = useCallback((blockId: string) => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, collapsed: !b.collapsed } : b))
    );
  }, []);

  const convertBlockType = useCallback(
    (blockId: string, nextType: BlockType, nextContent?: string) => {
      if (isBlockOnPastDailyPage(blockId)) {
        showToast('Past days are locked — plan tasks on Today or an upcoming day.', false);
        return;
      }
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
            completedAt: nextType === 'todo' && b.checked ? b.completedAt ?? null : null,
            completedDateKey:
              nextType === 'todo' && b.checked ? b.completedDateKey ?? null : null,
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
    [isBlockOnPastDailyPage, showToast]
  );

  const setCalloutTone = useCallback(
    (blockId: string, tone: CalloutTone) => {
      if (isBlockOnPastDailyPage(blockId)) {
        showToast('Past days are locked — past notes are read-only.', false);
        return;
      }
      setBlocks((prev) =>
        prev.map((b) => (b.id === blockId ? { ...b, calloutTone: tone } : b))
      );
    },
    [isBlockOnPastDailyPage, showToast]
  );

  const addBlockAfter = useCallback(
    (
      pageId: string,
      afterBlockId: string | null,
      type: BlockType = 'todo',
      content = '',
      explicitParentId?: string | null
    ): Block => {
      const created = createEmptyBlock(pageId, type, content);
      if (isPastDailyPageId(pageId)) {
        showToast('Past days are locked — add tasks on Today or an upcoming day.', false);
        return created;
      }
      setBlocks((prev) =>
        insertBlockAfter(prev, pageId, afterBlockId, created, explicitParentId)
      );
      if (type === 'todo') {
        if (content.trim().length > 0) {
          setPriorityPromptBlockId(created.id);
        } else {
          pendingPriorityIdsRef.current.add(created.id);
        }
      }
      if (type !== 'divider') {
        setFocusBlockId(created.id);
      }
      return created;
    },
    [isPastDailyPageId, showToast]
  );

  const deleteBlock = useCallback(
    (blockId: string, silent = false) => {
      const target = blocksRef.current.find((b) => b.id === blockId);
      if (!target) return;
      if (isPastDailyPageId(target.pageId)) {
        showToast('Past days are locked — move leftover tasks to Someday Backlog instead.', false);
        return;
      }
      if (!silent) pushUndo('delete block');
      setBlocks((prev) => deleteBlockSubtree(prev, blockId));
      if (activeTimer?.blockId === blockId) {
        setActiveTimer(null);
      }
      if (!silent) showToast('Block deleted', true);
    },
    [isPastDailyPageId, pushUndo, showToast, activeTimer?.blockId]
  );

  const duplicateBlock = useCallback(
    (blockId: string) => {
      if (isBlockOnPastDailyPage(blockId)) {
        showToast('Past days are locked — cannot duplicate tasks in past days.', false);
        return;
      }
      setBlocks((prev) => {
        const res = duplicateBlockSubtree(prev, blockId);
        setFocusBlockId(res.newRootId);
        return res.blocks;
      });
    },
    [isBlockOnPastDailyPage, showToast]
  );

  const indent = useCallback(
    (blockId: string) => {
      if (isBlockOnPastDailyPage(blockId)) return;
      setBlocks((prev) => indentBlock(prev, blockId));
      setFocusBlockId(blockId);
    },
    [isBlockOnPastDailyPage]
  );

  const outdent = useCallback(
    (blockId: string) => {
      if (isBlockOnPastDailyPage(blockId)) return;
      setBlocks((prev) => outdentBlock(prev, blockId));
      setFocusBlockId(blockId);
    },
    [isBlockOnPastDailyPage]
  );

  const reorderByDelta = useCallback(
    (blockId: string, delta: -1 | 1) => {
      if (isBlockOnPastDailyPage(blockId)) return;
      setBlocks((prev) => reorderSiblingByDelta(prev, blockId, delta));
      setFocusBlockId(blockId);
    },
    [isBlockOnPastDailyPage]
  );

  const moveBlock = useCallback(
    (
      sourceId: string,
      targetPageId: string,
      targetBlockId: string | null,
      position: 'before' | 'after' | 'inside' | 'end' | 'start'
    ) => {
      const source = blocksRef.current.find((b) => b.id === sourceId);
      if (!source) return;
      if (isPastDailyPageId(targetPageId)) {
        showToast('Past days are locked — move tasks to Today, Tomorrow, or an upcoming day.', false);
        return;
      }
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
    [isPastDailyPageId, pushUndo, showToast, todayKey]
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
      const block: Block = {
        ...createEmptyBlock(BACKLOG_PAGE_ID, 'todo', trimmed),
        order: 0,
        carriedFromDate: null,
      };
      setBlocks((prev) => {
        const existing = prev.filter((b) => b.pageId === BACKLOG_PAGE_ID);
        const maxOrder = existing.reduce((m, b) => Math.max(m, b.order), -1);
        return [...prev, { ...block, order: maxOrder + 1 }];
      });
      setPriorityPromptBlockId(block.id);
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

  const moveUnfinishedToBacklog = useCallback(
    (fromPageId: string) => {
      const entries = collectUnfinishedRootTodos(blocksRef.current, [fromPageId]);
      if (entries.length === 0) {
        showToast('No leftover tasks to move', false);
        return;
      }
      pushUndo('move leftover tasks to Someday Backlog');
      const now = Date.now();
      const originPage = pagesRef.current.find((p) => p.id === fromPageId);
      const fallbackStamp =
        originPage?.kind === 'daily' && originPage.dateKey
          ? originPage.dateKey
          : todayKey;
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
      let nextBlocks = [...blocksRef.current];
      for (const { block } of entries) {
        const stampDate = block.carriedFromDate || fallbackStamp;
        nextBlocks = moveBlockToTarget(
          nextBlocks,
          block.id,
          BACKLOG_PAGE_ID,
          null,
          'end',
          { clearCarriedFrom: false }
        ).map((b) =>
          b.id === block.id
            ? {
                ...b,
                checked: false,
                completedAt: null,
                completedDateKey: null,
                startTime: null,
                endTime: null,
                carriedFromDate: stampDate,
              }
            : b
        );
      }
      setBlocks(nextBlocks);
      showToast(
        `Sent ${entries.length} leftover task${
          entries.length === 1 ? '' : 's'
        } to Someday Backlog`,
        true
      );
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

  const reviewTasks = useMemo(() => {
    if (!pendingReview) return [];
    const blockMap = new Map(blocks.map((b) => [b.id, b]));
    return pendingReview.taskIds
      .map((id) => blockMap.get(id))
      .filter((b): b is Block => Boolean(b && !b.checked))
      .map((b) => ({
        id: b.id,
        content: b.content,
        timeRange: b.startTime ? formatTimeRange(b.startTime, b.endTime) : '',
        subtaskCount: pendingReview.subtaskCounts[b.id] ?? 0,
      }));
  }, [pendingReview, blocks]);

  const applyReviewChoices = useCallback(
    (choices: Record<string, 'target' | 'backlog'>) => {
      if (!pendingReview) return;
      const liveBlockMap = new Map(blocksRef.current.map((b) => [b.id, b]));
      const activeIds = pendingReview.taskIds.filter((id) => {
        const b = liveBlockMap.get(id);
        return Boolean(b && !b.checked);
      });
      if (activeIds.length === 0) {
        setPendingReview(null);
        return;
      }

      pushUndo('end-of-day task review');
      const ensuredTarget = ensureDailyPage(pagesRef.current, pendingReview.targetDateKey);
      let nextPages = ensuredTarget.pages;
      const now = Date.now();
      if (!nextPages.some((p) => p.id === BACKLOG_PAGE_ID)) {
        nextPages = [
          ...nextPages,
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
        ];
      }

      let nextBlocks = [...blocksRef.current];
      let targetCount = 0;
      let backlogCount = 0;

      for (const id of activeIds) {
        const currentBlock = nextBlocks.find((b) => b.id === id);
        if (!currentBlock) continue;
        const destination = choices[id] ?? 'target';

        if (destination === 'backlog') {
          const originPage = nextPages.find((p) => p.id === currentBlock.pageId);
          const stampDate =
            currentBlock.carriedFromDate ||
            (originPage?.kind === 'daily' && originPage.dateKey
              ? originPage.dateKey
              : pendingReview.fromDateKey);
          nextBlocks = moveBlockToTarget(nextBlocks, id, BACKLOG_PAGE_ID, null, 'end', {
            clearCarriedFrom: false,
          }).map((b) =>
            b.id === id
              ? {
                  ...b,
                  checked: false,
                  completedAt: null,
                  completedDateKey: null,
                  startTime: null,
                  endTime: null,
                  carriedFromDate: stampDate,
                }
              : b
          );
          backlogCount += 1;
        } else {
          const markDate =
            pendingReview.mode === 'midnight'
              ? currentBlock.carriedFromDate || pendingReview.fromDateKey
              : null;
          nextBlocks = moveBlockToTarget(
            nextBlocks,
            id,
            ensuredTarget.page.id,
            null,
            'end',
            pendingReview.mode === 'midnight'
              ? { markCarriedFrom: markDate }
              : { clearCarriedFrom: true }
          );
          targetCount += 1;
        }
      }

      setPages(nextPages);
      setBlocks(nextBlocks);
      setPendingReview(null);

      const parts: string[] = [];
      if (targetCount > 0) parts.push(`${targetCount} to ${pendingReview.targetLabel}`);
      if (backlogCount > 0) parts.push(`${backlogCount} to Someday Backlog`);
      showToast(`Moved ${parts.join(' · ')}`, true);
    },
    [pendingReview, pushUndo, showToast]
  );

  const pushAllReviewToBacklog = useCallback(() => {
    if (!pendingReview) return;
    const allBacklog: Record<string, 'target' | 'backlog'> = {};
    for (const id of pendingReview.taskIds) allBacklog[id] = 'backlog';
    applyReviewChoices(allBacklog);
  }, [pendingReview, applyReviewChoices]);

  const pushAllReviewToTarget = useCallback(() => {
    if (!pendingReview) return;
    const allTarget: Record<string, 'target' | 'backlog'> = {};
    for (const id of pendingReview.taskIds) allTarget[id] = 'target';
    applyReviewChoices(allTarget);
  }, [pendingReview, applyReviewChoices]);

  const openEndOfDayReview = useCallback(() => {
    const pastDailyPages = pagesRef.current
      .filter((p) => p.kind === 'daily' && p.dateKey && p.dateKey < todayKey)
      .sort((a, b) => (a.dateKey || '').localeCompare(b.dateKey || ''));
    const pastEntries = collectUnfinishedRootTodos(
      blocksRef.current,
      pastDailyPages.map((p) => p.id)
    );
    if (pastEntries.length > 0) {
      const subtaskCounts: Record<string, number> = {};
      for (const entry of pastEntries) {
        subtaskCounts[entry.block.id] = entry.subtaskCount;
      }
      const lastPastKey =
        pastDailyPages[pastDailyPages.length - 1]?.dateKey || addDays(todayKey, -1);
      setPendingReview({
        mode: 'midnight',
        fromDateKey: lastPastKey,
        targetLabel: 'Today',
        targetDateKey: todayKey,
        taskIds: pastEntries.map((e) => e.block.id),
        subtaskCounts,
      });
      return;
    }

    const currentToday = pagesRef.current.find(
      (p) => p.kind === 'daily' && p.dateKey === todayKey
    );
    if (!currentToday) {
      showToast('No unfinished tasks to review', false);
      return;
    }
    const todayEntries = collectUnfinishedRootTodos(blocksRef.current, [currentToday.id]);
    if (todayEntries.length === 0) {
      showToast('All tasks are done — nothing left to roll over', false);
      return;
    }
    const subtaskCounts: Record<string, number> = {};
    for (const entry of todayEntries) {
      subtaskCounts[entry.block.id] = entry.subtaskCount;
    }
    setPendingReview({
      mode: 'manual',
      fromDateKey: todayKey,
      targetLabel: 'Tomorrow',
      targetDateKey: tomorrowKey,
      taskIds: todayEntries.map((e) => e.block.id),
      subtaskCounts,
    });
  }, [todayKey, tomorrowKey, showToast]);

  const dismissReview = useCallback(() => {
    setPendingReview((prev) => {
      if (prev?.mode === 'midnight') {
        showToast('Unfinished tasks kept safe — open End-of-day review from ⋯ menu anytime', false);
      }
      return null;
    });
  }, [showToast]);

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
      streak,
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
  }, [activePageId, splitTomorrow, todayKey, theme, dailyQuote, reminderInterval, dailyHistory, streak, showToast]);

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
        if (validated.streak) setStreak(validated.streak);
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
    setStreak({ ...EMPTY_STREAK });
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
    setStreak(seed.streak || { ...EMPTY_STREAK });
    setSplitTomorrow(false);
    showToast('Sample workspace loaded', true);
  }, [pushUndo, showToast]);

  const clearTodayTasks = useCallback(() => {
    const target = pagesRef.current.find((p) => p.kind === 'daily' && p.dateKey === todayKey);
    if (!target) return;
    const removedIds = new Set(
      blocksRef.current.filter((b) => b.pageId === target.id).map((b) => b.id)
    );
    if (removedIds.size === 0) {
      showToast("Today's list is already empty", false);
      return;
    }
    pushUndo("clear today's tasks");
    setBlocks((prev) => prev.filter((b) => b.pageId !== target.id));
    setDailyHistory((prev) => ({
      ...prev,
      [todayKey]: { planned: 0, completed: 0 },
    }));
    if (activeTimer && removedIds.has(activeTimer.blockId)) {
      setActiveTimer(null);
    }
    showToast("Cleared today's tasks", true);
  }, [todayKey, pushUndo, showToast, activeTimer]);

  const setPageCover = useCallback(
    (pageId: string, cover: CoverPreset | null) => {
      updatePage(pageId, { cover, coverImage: null });
    },
    [updatePage]
  );

  const setPageCoverImage = useCallback(
    (pageId: string, coverImage: string | null) => {
      updatePage(pageId, { cover: null, coverImage });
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
    completedTodos,
    completedCount,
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
    streak,
    streakCelebration,
    dismissStreakCelebration,
    priorityPromptBlock:
      priorityPromptBlockId
        ? blocks.find((b) => b.id === priorityPromptBlockId) ?? null
        : null,
    answerPriorityPrompt,
    toggleBlockPriority,
    notifyTaskCreated,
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
    showToast,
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
    setPageCoverImage,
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
    moveUnfinishedToBacklog,
    addBacklogTask,
    moveBacklogToDay,
    moveUnfinishedToTomorrow,
    pendingReview,
    reviewTasks,
    openEndOfDayReview,
    applyReviewChoices,
    pushAllReviewToBacklog,
    pushAllReviewToTarget,
    dismissReview,
    jumpToBlock,
    focusBlock,
    exportWorkspaceJson,
    importWorkspaceJson,
    clearTodayTasks,
    startFreshWorkspace,
    restoreSampleWorkspace,
  };
}
