import { Block, DailyStatEntry, Page, WorkspaceSnapshot } from '../types';
import { isValidCoverDataUrl } from './coverImage';
import { addDays, getTodayKey } from './dates';
import { EMPTY_STREAK, sanitizeStreak } from './streak';
import { createDailyPage, runAutoRollover } from './tree';

function createSeedDailyHistory(todayKey: string): Record<string, DailyStatEntry> {
  const history: Record<string, DailyStatEntry> = {};
  // Deterministic gentle growth curve across the past 364 days
  for (let i = 1; i <= 364; i++) {
    const dk = addDays(todayKey, -i);
    const wave = Math.sin(i * 0.55) + Math.cos(i * 0.23);
    const progressFactor = 1 - i / 500; // slightly higher output in recent months
    const planned = Math.max(3, Math.round(5 + wave * 1.4 + progressFactor * 2));
    const baseRate = i <= 7 ? 0.78 : i <= 14 ? 0.66 : i <= 30 ? 0.72 : 0.62 + progressFactor * 0.14;
    const jitter = ((i * 17) % 19 - 9) * 0.014;
    const isRestDay = i > 7 && i % 9 === 0;
    const completed = isRestDay
      ? 0
      : Math.max(0, Math.min(planned, Math.round(planned * (baseRate + jitter))));
    history[dk] = { planned, completed };
  }
  // Align Yesterday with the actual seeded Yesterday page (3 completed, 1 rolled over)
  history[addDays(todayKey, -1)] = { planned: 4, completed: 3 };
  return history;
}

function sanitizeDailyHistory(raw: unknown): Record<string, DailyStatEntry> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, DailyStatEntry> = {};
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!dateRe.test(key) || !val || typeof val !== 'object') continue;
    const entry = val as Partial<DailyStatEntry>;
    const planned = Number.isFinite(entry.planned) ? Math.max(0, Math.round(entry.planned as number)) : 0;
    const completed = Number.isFinite(entry.completed)
      ? Math.max(0, Math.min(planned || Number.MAX_SAFE_INTEGER, Math.round(entry.completed as number)))
      : 0;
    if (planned > 0 || completed > 0) {
      out[key] = { planned: Math.max(planned, completed), completed };
    }
  }
  return out;
}

export const STORAGE_KEY = 'safar.workspace.v1';
const LEGACY_STORAGE_KEY = 'daystack.workspace.v1';
const CORRUPT_BACKUP_KEY = 'safar.workspace.corrupt_backup';
const MIGRATION_BACKUP_KEY = 'safar.workspace.pre_v2_backup';
export const STORAGE_VERSION = 2;
export const BACKLOG_PAGE_ID = 'page_backlog';

export interface SaveWorkspaceResult {
  ok: boolean;
  quotaExceeded?: boolean;
}

function createBacklogPage(): Page {
  const now = Date.now();
  return {
    id: BACKLOG_PAGE_ID,
    title: 'Someday Backlog',
    kind: 'custom',
    icon: 'inbox',
    cover: null,
    coverImage: null,
    parentId: null,
    isExpanded: true,
    createdAt: now,
    updatedAt: now,
  };
}

export function createSeedWorkspace(): WorkspaceSnapshot {
  const todayKey = getTodayKey();
  const yesterdayKey = addDays(todayKey, -1);
  const tomorrowKey = addDays(todayKey, 1);
  const now = Date.now();

  const yesterdayPage: Page = {
    ...createDailyPage(yesterdayKey),
    createdAt: now - 86400000,
    updatedAt: now - 3600000,
  };

  const todayPage: Page = {
    ...createDailyPage(todayKey),
    icon: 'sun',
    cover: 'amber',
    createdAt: now - 1800000,
    updatedAt: now,
  };

  const tomorrowPage: Page = {
    ...createDailyPage(tomorrowKey),
    icon: 'moon',
    cover: 'slate',
    createdAt: now - 900000,
    updatedAt: now,
  };

  const backlogPage: Page = {
    id: 'page_backlog',
    title: 'Someday Backlog',
    kind: 'custom',
    icon: 'inbox',
    cover: null,
    parentId: null,
    isExpanded: true,
    createdAt: now - 172800000,
    updatedAt: now - 7200000,
  };

  const weeklyPage: Page = {
    id: 'page_weekly',
    title: 'Weekly Focus',
    kind: 'custom',
    icon: 'target',
    cover: 'graphite',
    parentId: null,
    isExpanded: true,
    createdAt: now - 172800000,
    updatedAt: now - 7200000,
  };

  const readingPage: Page = {
    id: 'page_reading',
    title: 'Notes & References',
    kind: 'custom',
    icon: 'bookmark',
    cover: null,
    parentId: 'page_weekly',
    createdAt: now - 120000000,
    updatedAt: now - 7200000,
  };

  const blocks: Block[] = [
    // Yesterday — completed history log
    {
      id: 'y_1',
      pageId: yesterdayPage.id,
      parentId: null,
      order: 0,
      type: 'h2',
      content: 'Completed',
      createdAt: now - 86000000,
    },
    {
      id: 'y_2',
      pageId: yesterdayPage.id,
      parentId: null,
      order: 1,
      type: 'todo',
      content: 'Finalize Q1 roadmap outline and share with the team',
      checked: true,
      startTime: '09:00',
      endTime: '11:00',
      completedAt: now - 86400000 + 3600000,
      completedDateKey: yesterdayKey,
      createdAt: now - 85000000,
    },
    {
      id: 'y_3',
      pageId: yesterdayPage.id,
      parentId: null,
      order: 2,
      type: 'todo',
      content: 'Reply to vendor pricing revisions',
      checked: true,
      startTime: '14:00',
      endTime: '15:00',
      completedAt: now - 86400000 + 18000000,
      completedDateKey: yesterdayKey,
      createdAt: now - 84000000,
    },
    {
      id: 'y_4',
      pageId: yesterdayPage.id,
      parentId: null,
      order: 3,
      type: 'todo',
      content: 'Clean up inbox and archive resolved threads',
      checked: true,
      startTime: '17:00',
      endTime: '17:30',
      completedAt: now - 86400000 + 28800000,
      completedDateKey: yesterdayKey,
      createdAt: now - 83000000,
    },
    {
      id: 'y_5',
      pageId: yesterdayPage.id,
      parentId: null,
      order: 4,
      type: 'callout',
      calloutTone: 'neutral',
      content: 'Any unfinished items from previous days automatically roll into Today so nothing gets left behind.',
      createdAt: now - 82000000,
    },

    // Today — realistic hourly time-blocked daily workspace
    {
      id: 't_h1',
      pageId: todayPage.id,
      parentId: null,
      order: 0,
      type: 'h2',
      content: 'Morning Hours',
      createdAt: now - 1600000,
    },
    {
      id: 't_todo_gym',
      pageId: todayPage.id,
      parentId: null,
      order: 1,
      type: 'todo',
      content: 'Gym — strength training & mobility',
      checked: false,
      startTime: '08:00',
      endTime: '10:00',
      createdAt: now - 1550000,
    },
    {
      id: 't_todo_1',
      pageId: todayPage.id,
      parentId: null,
      order: 2,
      type: 'todo',
      content: 'Review pull request for notification preferences',
      checked: false,
      startTime: '10:30',
      endTime: '12:00',
      carriedFromDate: yesterdayKey,
      createdAt: now - 1500000,
    },
    {
      id: 't_todo_1_sub1',
      pageId: todayPage.id,
      parentId: 't_todo_1',
      order: 0,
      type: 'todo',
      content: 'Check keyboard focus order in settings drawer',
      checked: true,
      completedAt: now - 2400000,
      completedDateKey: todayKey,
      createdAt: now - 1490000,
    },
    {
      id: 't_todo_1_sub2',
      pageId: todayPage.id,
      parentId: 't_todo_1',
      order: 1,
      type: 'todo',
      content: 'Confirm email digest toggle persists on refresh',
      checked: false,
      createdAt: now - 1480000,
    },
    {
      id: 't_div',
      pageId: todayPage.id,
      parentId: null,
      order: 3,
      type: 'divider',
      content: '',
      createdAt: now - 1200000,
    },
    {
      id: 't_h2',
      pageId: todayPage.id,
      parentId: null,
      order: 4,
      type: 'h2',
      content: 'Afternoon & Evening',
      createdAt: now - 1100000,
    },
    {
      id: 't_todo_2',
      pageId: todayPage.id,
      parentId: null,
      order: 5,
      type: 'todo',
      content: 'Draft release notes summary for Friday demo',
      checked: false,
      startTime: '13:30',
      endTime: '15:00',
      carriedFromDate: yesterdayKey,
      createdAt: now - 1400000,
    },
    {
      id: 't_todo_3',
      pageId: todayPage.id,
      parentId: null,
      order: 6,
      type: 'todo',
      content: 'Sync with design on mobile spacing tweaks',
      checked: true,
      startTime: '15:30',
      endTime: '16:15',
      completedAt: now - 900000,
      completedDateKey: todayKey,
      createdAt: now - 1300000,
    },
    {
      id: 't_toggle',
      pageId: todayPage.id,
      parentId: null,
      order: 7,
      type: 'toggle',
      collapsed: false,
      content: 'Evening errands & personal checklist',
      createdAt: now - 1000000,
    },
    {
      id: 't_toggle_sub1',
      pageId: todayPage.id,
      parentId: 't_toggle',
      order: 0,
      type: 'todo',
      content: 'Pick up coffee beans on the way back',
      checked: false,
      createdAt: now - 990000,
    },
    {
      id: 't_toggle_sub2',
      pageId: todayPage.id,
      parentId: 't_toggle',
      order: 1,
      type: 'todo',
      content: '30-minute walk and journal reflection',
      checked: false,
      createdAt: now - 980000,
    },
    {
      id: 't_todo_4',
      pageId: todayPage.id,
      parentId: null,
      order: 8,
      type: 'todo',
      content: 'Open Split View and stack Tomorrow’s hourly blocks',
      checked: false,
      startTime: '20:30',
      endTime: '21:00',
      createdAt: now - 900000,
    },

    // Tomorrow — night-before stacked queue
    {
      id: 'tm_h1',
      pageId: tomorrowPage.id,
      parentId: null,
      order: 0,
      type: 'h2',
      content: 'Tomorrow’s Hours',
      createdAt: now - 800000,
    },
    {
      id: 'tm_todo_gym',
      pageId: tomorrowPage.id,
      parentId: null,
      order: 1,
      type: 'todo',
      content: 'Morning run & stretch',
      checked: false,
      startTime: '07:00',
      endTime: '08:00',
      createdAt: now - 795000,
    },
    {
      id: 'tm_todo_1',
      pageId: tomorrowPage.id,
      parentId: null,
      order: 2,
      type: 'todo',
      content: 'Usability walkthrough on the new sign-in flow',
      checked: false,
      startTime: '09:30',
      endTime: '11:30',
      createdAt: now - 790000,
    },
    {
      id: 'tm_todo_2',
      pageId: tomorrowPage.id,
      parentId: null,
      order: 3,
      type: 'todo',
      content: 'Audit analytics dashboard queries before weekly sync',
      checked: false,
      startTime: '14:00',
      endTime: '15:30',
      createdAt: now - 780000,
    },
    {
      id: 'tm_callout',
      pageId: tomorrowPage.id,
      parentId: null,
      order: 4,
      type: 'callout',
      calloutTone: 'amber',
      content: 'Switch to Hourly view at the top of any day to plan exact time slots and launch the live countdown timer.',
      createdAt: now - 770000,
    },

    // Custom Page: Someday Backlog
    {
      id: 'bl_1',
      pageId: backlogPage.id,
      parentId: null,
      order: 0,
      type: 'text',
      content: 'Parking lot for tasks that do not belong to a specific hour yet. Drag any item onto Today or Tomorrow when ready.',
      createdAt: now - 170000000,
    },
    {
      id: 'bl_2',
      pageId: backlogPage.id,
      parentId: null,
      order: 1,
      type: 'todo',
      content: 'Reorganize desk cable routing',
      checked: false,
      createdAt: now - 169000000,
    },
    {
      id: 'bl_3',
      pageId: backlogPage.id,
      parentId: null,
      order: 2,
      type: 'todo',
      content: 'Export and back up quarterly photo archive',
      checked: false,
      createdAt: now - 168000000,
    },

    // Custom Page: Weekly Focus
    {
      id: 'wk_1',
      pageId: weeklyPage.id,
      parentId: null,
      order: 0,
      type: 'quote',
      content: 'Arise, awake, and stop not till the goal is reached.',
      createdAt: now - 165000000,
    },
    {
      id: 'wk_2',
      pageId: weeklyPage.id,
      parentId: null,
      order: 1,
      type: 'bullet',
      content: 'Protect 8:00 AM – 10:00 AM daily for training and stillness',
      createdAt: now - 164000000,
    },
    {
      id: 'wk_3',
      pageId: weeklyPage.id,
      parentId: null,
      order: 2,
      type: 'bullet',
      content: 'Ship onboarding milestone with zero regressions',
      createdAt: now - 163000000,
    },
    {
      id: 'wk_4',
      pageId: weeklyPage.id,
      parentId: null,
      order: 3,
      type: 'bullet',
      content: 'Close every evening with a 5-minute Tomorrow hourly review',
      createdAt: now - 162000000,
    },

    // Nested Custom Page: Notes & References
    {
      id: 'rd_1',
      pageId: readingPage.id,
      parentId: null,
      order: 0,
      type: 'text',
      content: 'Quick reference shortcuts nested beneath Weekly Focus.',
      createdAt: now - 110000000,
    },
    {
      id: 'rd_2',
      pageId: readingPage.id,
      parentId: null,
      order: 1,
      type: 'toggle',
      collapsed: false,
      content: 'Keyboard & markdown shortcuts',
      createdAt: now - 109000000,
    },
    {
      id: 'rd_3',
      pageId: readingPage.id,
      parentId: 'rd_2',
      order: 0,
      type: 'bullet',
      content: 'Type [ ] followed by space to create a task',
      createdAt: now - 108000000,
    },
    {
      id: 'rd_4',
      pageId: readingPage.id,
      parentId: 'rd_2',
      order: 1,
      type: 'bullet',
      content: 'Click the clock icon on any task to assign start & end hours',
      createdAt: now - 107000000,
    },
    {
      id: 'rd_5',
      pageId: readingPage.id,
      parentId: 'rd_2',
      order: 2,
      type: 'bullet',
      content: 'Type Tab / Shift+Tab to nest or outdent any block',
      createdAt: now - 106000000,
    },
    {
      id: 'rd_6',
      pageId: readingPage.id,
      parentId: 'rd_2',
      order: 3,
      type: 'bullet',
      content: 'Type / anywhere to open the block command menu',
      createdAt: now - 105000000,
    },
  ];

  return {
    version: STORAGE_VERSION,
    pages: [yesterdayPage, todayPage, tomorrowPage, weeklyPage, readingPage, backlogPage],
    blocks,
    activePageId: todayPage.id,
    splitTomorrow: false,
    lastRolloverDate: todayKey,
    theme: 'night',
    dailyQuote: null,
    reminderInterval: 60,
    dailyHistory: createSeedDailyHistory(todayKey),
    streak: { ...EMPTY_STREAK },
  };
}

export function createEmptyWorkspace(): WorkspaceSnapshot {
  const todayKey = getTodayKey();
  const tomorrowKey = addDays(todayKey, 1);
  const todayPage: Page = {
    ...createDailyPage(todayKey),
    icon: 'sun',
  };
  const tomorrowPage: Page = {
    ...createDailyPage(tomorrowKey),
    icon: 'moon',
  };
  const backlogPage: Page = {
    id: BACKLOG_PAGE_ID,
    title: 'Someday Backlog',
    kind: 'custom',
    icon: 'inbox',
    cover: null,
    parentId: null,
    isExpanded: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  return {
    version: STORAGE_VERSION,
    pages: [todayPage, tomorrowPage, backlogPage],
    blocks: [
      {
        id: 'empty_first',
        pageId: todayPage.id,
        parentId: null,
        order: 0,
        type: 'todo',
        content: '',
        checked: false,
        createdAt: Date.now(),
      },
    ],
    activePageId: todayPage.id,
    splitTomorrow: false,
    lastRolloverDate: todayKey,
    theme: 'night',
    dailyQuote: null,
    reminderInterval: 60,
    dailyHistory: {},
    streak: { ...EMPTY_STREAK },
  };
}

const VALID_BLOCK_TYPES = new Set<Block['type']>([
  'todo',
  'text',
  'h1',
  'h2',
  'h3',
  'toggle',
  'callout',
  'bullet',
  'quote',
  'divider',
]);

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function sanitizeTime(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!TIME_RE.test(trimmed)) return null;
  return trimmed;
}

function sanitizeWorkspaceEntities(
  rawPages: unknown[],
  rawBlocks: unknown[]
): { pages: Page[]; blocks: Block[] } {
  const pages: Page[] = [];
  const seenPageIds = new Set<string>();

  for (const item of rawPages) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Partial<Page>;
    if (typeof p.id !== 'string' || !p.id.trim() || seenPageIds.has(p.id)) continue;
    const kind: Page['kind'] = p.kind === 'daily' ? 'daily' : 'custom';
    if (kind === 'daily' && typeof p.dateKey !== 'string') continue;
    seenPageIds.add(p.id);
    pages.push({
      id: p.id,
      title: typeof p.title === 'string' ? p.title : kind === 'daily' ? p.dateKey || '' : 'Untitled',
      kind,
      dateKey: kind === 'daily' ? p.dateKey : undefined,
      icon: typeof p.icon === 'string' ? p.icon : null,
      cover: typeof p.cover === 'string' ? p.cover : null,
      coverImage: isValidCoverDataUrl(p.coverImage) ? p.coverImage : null,
      parentId: typeof p.parentId === 'string' ? p.parentId : null,
      isExpanded: p.isExpanded !== false,
      createdAt: Number.isFinite(p.createdAt) ? (p.createdAt as number) : Date.now(),
      updatedAt: Number.isFinite(p.updatedAt) ? (p.updatedAt as number) : Date.now(),
    });
  }

  // Break invalid or circular page parentId chains
  const pageMap = new Map(pages.map((p) => [p.id, p]));
  for (const p of pages) {
    if (!p.parentId || !pageMap.has(p.parentId) || p.parentId === p.id) {
      p.parentId = null;
      continue;
    }
    const visited = new Set<string>([p.id]);
    let curr: string | null = p.parentId;
    while (curr) {
      if (visited.has(curr)) {
        p.parentId = null;
        break;
      }
      visited.add(curr);
      curr = pageMap.get(curr)?.parentId ?? null;
    }
  }

  const blocks: Block[] = [];
  const seenBlockIds = new Set<string>();
  for (const item of rawBlocks) {
    if (!item || typeof item !== 'object') continue;
    const b = item as Partial<Block>;
    if (
      typeof b.id !== 'string' ||
      !b.id.trim() ||
      seenBlockIds.has(b.id) ||
      typeof b.pageId !== 'string' ||
      !seenPageIds.has(b.pageId)
    ) {
      continue;
    }
    seenBlockIds.add(b.id);
    const type: Block['type'] =
      typeof b.type === 'string' && VALID_BLOCK_TYPES.has(b.type as Block['type'])
        ? (b.type as Block['type'])
        : 'text';
    blocks.push({
      id: b.id,
      pageId: b.pageId,
      parentId: typeof b.parentId === 'string' ? b.parentId : null,
      order: Number.isFinite(b.order) ? (b.order as number) : blocks.length,
      type,
      content: typeof b.content === 'string' ? b.content : '',
      checked: type === 'todo' ? Boolean(b.checked) : undefined,
      collapsed: type === 'toggle' ? Boolean(b.collapsed) : undefined,
      calloutTone:
        type === 'callout' &&
        (b.calloutTone === 'neutral' ||
          b.calloutTone === 'blue' ||
          b.calloutTone === 'amber' ||
          b.calloutTone === 'green' ||
          b.calloutTone === 'red')
          ? b.calloutTone
          : type === 'callout'
          ? 'neutral'
          : undefined,
      startTime: sanitizeTime(b.startTime),
      endTime: sanitizeTime(b.endTime),
      carriedFromDate: typeof b.carriedFromDate === 'string' ? b.carriedFromDate : null,
      completedAt:
        type === 'todo' && b.checked && typeof b.completedAt === 'number' && Number.isFinite(b.completedAt)
          ? b.completedAt
          : null,
      completedDateKey:
        type === 'todo' && b.checked && typeof b.completedDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.completedDateKey)
          ? b.completedDateKey
          : null,
      isPriority: type === 'todo' ? Boolean(b.isPriority) : undefined,
      createdAt: Number.isFinite(b.createdAt) ? (b.createdAt as number) : Date.now(),
    });
  }

  // Break dangling or circular block parentId chains (or cross-page parent links)
  const blockMap = new Map(blocks.map((b) => [b.id, b]));
  for (const b of blocks) {
    if (!b.parentId) continue;
    const parent = blockMap.get(b.parentId);
    if (!parent || parent.pageId !== b.pageId || parent.id === b.id) {
      b.parentId = null;
      continue;
    }
    const visited = new Set<string>([b.id]);
    let curr: string | null = b.parentId;
    while (curr) {
      if (visited.has(curr)) {
        b.parentId = null;
        break;
      }
      visited.add(curr);
      curr = blockMap.get(curr)?.parentId ?? null;
    }
  }

  return { pages, blocks };
}

function sanitizeDailyQuote(raw: unknown): WorkspaceSnapshot['dailyQuote'] {
  if (!raw || typeof raw !== 'object') return null;
  const q = raw as Partial<NonNullable<WorkspaceSnapshot['dailyQuote']>>;
  if (typeof q.quote !== 'string' || !q.quote.trim() || typeof q.dateKey !== 'string') {
    return null;
  }
  return {
    dateKey: q.dateKey,
    quote: q.quote,
    attribution: typeof q.attribution === 'string' ? q.attribution : 'Swami Vivekananda',
    theme: typeof q.theme === 'string' ? q.theme : 'Daily strength',
    actionNudge: typeof q.actionNudge === 'string' ? q.actionNudge : '',
    generatedAt: Number.isFinite(q.generatedAt) ? (q.generatedAt as number) : Date.now(),
  };
}

export function loadWorkspace(): {
  snapshot: WorkspaceSnapshot;
  autoMovedCount: number;
} {
  const todayKey = getTodayKey();
  let raw: string | null = null;
  let fromLegacyKey = false;
  try {
    const primaryRaw = localStorage.getItem(STORAGE_KEY);
    if (primaryRaw) {
      raw = primaryRaw;
    } else {
      const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        raw = legacyRaw;
        fromLegacyKey = true;
      }
    }

    if (!raw) {
      const seed = createSeedWorkspace();
      saveWorkspace(seed);
      return { snapshot: seed, autoMovedCount: 0 };
    }

    const parsed = JSON.parse(raw) as Partial<WorkspaceSnapshot>;
    if (!Array.isArray(parsed.pages) || !Array.isArray(parsed.blocks)) {
      try {
        localStorage.setItem(CORRUPT_BACKUP_KEY, raw);
      } catch {
        // Ignore backup write failures
      }
      const seed = createSeedWorkspace();
      saveWorkspace(seed);
      return { snapshot: seed, autoMovedCount: 0 };
    }

    const needsMigrationBackup =
      fromLegacyKey ||
      (typeof parsed.version === 'number' && parsed.version < STORAGE_VERSION) ||
      typeof parsed.version !== 'number';
    if (needsMigrationBackup) {
      try {
        localStorage.setItem(MIGRATION_BACKUP_KEY, raw);
      } catch {
        // Ignore backup write failures
      }
    }

    const sanitized = sanitizeWorkspaceEntities(parsed.pages, parsed.blocks);
    let pages = sanitized.pages;
    let blocks = sanitized.blocks;

    if (pages.length === 0) {
      try {
        localStorage.setItem(CORRUPT_BACKUP_KEY, raw);
      } catch {
        // Ignore backup write failures
      }
      const seed = createSeedWorkspace();
      saveWorkspace(seed);
      return { snapshot: seed, autoMovedCount: 0 };
    }

    const tomorrowKey = addDays(todayKey, 1);
    if (!pages.some((p) => p.kind === 'daily' && p.dateKey === todayKey)) {
      pages = [...pages, createDailyPage(todayKey)];
    }
    if (!pages.some((p) => p.kind === 'daily' && p.dateKey === tomorrowKey)) {
      pages = [...pages, createDailyPage(tomorrowKey)];
    }
    if (!pages.some((p) => p.id === BACKLOG_PAGE_ID)) {
      pages = [...pages, createBacklogPage()];
    }

    const rollover = runAutoRollover(pages, blocks, todayKey);
    pages = rollover.pages;
    blocks = rollover.blocks;

    const todayPage = pages.find((p) => p.kind === 'daily' && p.dateKey === todayKey)!;
    const activeValid =
      parsed.activePageId && pages.some((p) => p.id === parsed.activePageId);

    const theme =
      parsed.theme === 'morning' || parsed.theme === 'night' ? parsed.theme : 'night';
    const reminderInterval =
      parsed.reminderInterval === 0 ||
      parsed.reminderInterval === 30 ||
      parsed.reminderInterval === 60 ||
      parsed.reminderInterval === 120
        ? parsed.reminderInterval
        : 60;

    const snapshot: WorkspaceSnapshot = {
      version: STORAGE_VERSION,
      pages,
      blocks,
      activePageId: activeValid ? parsed.activePageId! : todayPage.id,
      splitTomorrow: Boolean(parsed.splitTomorrow),
      lastRolloverDate: todayKey,
      theme,
      dailyQuote: sanitizeDailyQuote(parsed.dailyQuote),
      reminderInterval,
      dailyHistory: sanitizeDailyHistory(parsed.dailyHistory),
      streak: sanitizeStreak(parsed.streak),
    };

    if (needsMigrationBackup || rollover.movedCount > 0 || parsed.lastRolloverDate !== todayKey) {
      saveWorkspace(snapshot);
    }

    return { snapshot, autoMovedCount: rollover.movedCount };
  } catch {
    if (raw) {
      try {
        localStorage.setItem(CORRUPT_BACKUP_KEY, raw);
      } catch {
        // Ignore backup write failures
      }
    }
    const seed = createSeedWorkspace();
    return { snapshot: seed, autoMovedCount: 0 };
  }
}

export function saveWorkspace(snapshot: WorkspaceSnapshot): SaveWorkspaceResult {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    return { ok: true };
  } catch (err) {
    const quotaExceeded =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014);
    return { ok: false, quotaExceeded };
  }
}

export function validateImportPayload(data: unknown): WorkspaceSnapshot | null {
  if (!data || typeof data !== 'object') return null;
  const candidate = data as Partial<WorkspaceSnapshot>;
  if (!Array.isArray(candidate.pages) || !Array.isArray(candidate.blocks)) return null;
  if (candidate.pages.length === 0) return null;

  const { pages: validPages, blocks: validBlocks } = sanitizeWorkspaceEntities(
    candidate.pages,
    candidate.blocks
  );
  if (validPages.length === 0) return null;

  const withBacklog = validPages.some((p) => p.id === BACKLOG_PAGE_ID)
    ? validPages
    : [...validPages, createBacklogPage()];

  const todayKey = getTodayKey();
  const rollover = runAutoRollover(withBacklog, validBlocks, todayKey);
  const todayPage =
    rollover.pages.find((p) => p.kind === 'daily' && p.dateKey === todayKey) ||
    rollover.pages[0];

  return {
    version: STORAGE_VERSION,
    pages: rollover.pages,
    blocks: rollover.blocks,
    activePageId:
      candidate.activePageId &&
      rollover.pages.some((p) => p.id === candidate.activePageId)
        ? candidate.activePageId
        : todayPage.id,
    splitTomorrow: Boolean(candidate.splitTomorrow),
    lastRolloverDate: todayKey,
    theme: candidate.theme === 'morning' ? 'morning' : 'night',
    dailyQuote: sanitizeDailyQuote(candidate.dailyQuote),
    reminderInterval:
      candidate.reminderInterval === 0 ||
      candidate.reminderInterval === 30 ||
      candidate.reminderInterval === 60 ||
      candidate.reminderInterval === 120
        ? candidate.reminderInterval
        : 60,
    dailyHistory: sanitizeDailyHistory(candidate.dailyHistory),
    streak: sanitizeStreak(candidate.streak),
  };
}
