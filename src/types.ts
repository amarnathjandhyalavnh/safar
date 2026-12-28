export type ThemeMode = 'morning' | 'night';

export type PageViewMode = 'document' | 'hourly';

export type BlockType =
  | 'todo'
  | 'text'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'toggle'
  | 'callout'
  | 'bullet'
  | 'quote'
  | 'divider';

export type CalloutTone = 'neutral' | 'blue' | 'amber' | 'green' | 'red';

export type PageKind = 'daily' | 'custom';

export type CoverPreset =
  | 'obsidian'
  | 'dusk'
  | 'pine'
  | 'graphite'
  | 'amber'
  | 'slate';

export type PageIconName =
  | 'calendar'
  | 'sun'
  | 'moon'
  | 'layers'
  | 'target'
  | 'bookmark'
  | 'inbox'
  | 'compass'
  | 'flame'
  | 'clock'
  | 'check-square'
  | 'file-text';

export interface Page {
  id: string;
  title: string;
  kind: PageKind;
  dateKey?: string; // YYYY-MM-DD for daily pages
  icon?: PageIconName | null;
  cover?: CoverPreset | null;
  coverImage?: string | null; // Compressed data URL for user-uploaded cover photo
  parentId: string | null; // For nested custom pages
  isExpanded?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Block {
  id: string;
  pageId: string;
  parentId: string | null;
  order: number;
  type: BlockType;
  content: string;
  checked?: boolean;
  collapsed?: boolean;
  calloutTone?: CalloutTone;
  startTime?: string | null; // 24h "HH:MM", e.g. "08:00"
  endTime?: string | null; // 24h "HH:MM", e.g. "10:00"
  carriedFromDate?: string | null; // YYYY-MM-DD origin stamp when auto-rolled forward
  createdAt: number;
}

export interface DailyQuote {
  dateKey: string;
  quote: string;
  attribution: string;
  theme: string;
  actionNudge: string;
  generatedAt: number;
}

export interface ReminderMessage {
  headline: string;
  message: string;
  nextAction: string;
  generatedAt: number;
}

export type ReminderIntervalMinutes = 0 | 30 | 60 | 120;

export interface ActiveTimer {
  blockId: string;
  label: string;
  totalSeconds: number;
  remainingSeconds: number;
  running: boolean;
  endsAt?: number | null; // timestamp when running
}

export type AnalyticsRange = 'day' | 'week' | 'month' | 'year';

export interface DailyStatEntry {
  planned: number;
  completed: number;
}

export interface WorkspaceSnapshot {
  version: number;
  pages: Page[];
  blocks: Block[];
  activePageId: string;
  splitTomorrow: boolean;
  lastRolloverDate: string;
  theme?: ThemeMode;
  dailyQuote?: DailyQuote | null;
  reminderInterval?: ReminderIntervalMinutes;
  dailyHistory?: Record<string, DailyStatEntry>;
}

export interface UndoEntry {
  pages: Page[];
  blocks: Block[];
  label: string;
}

export interface ToastState {
  id: string;
  message: string;
  canUndo?: boolean;
}

export type DropPosition = 'before' | 'after' | 'inside';

export interface DropTarget {
  kind: 'block';
  blockId: string;
  pageId: string;
  position: DropPosition;
}

export interface PageDropTarget {
  kind: 'page';
  pageId: string;
}

export type ActiveDropTarget = DropTarget | PageDropTarget | null;

export interface SlashMenuState {
  blockId: string;
  pageId: string;
  query: string;
  triggerIndex: number; // character index of '/' inside content
  anchorRect: { top: number; left: number; bottom: number };
}

export interface PageStats {
  totalTodos: number;
  completedTodos: number;
  carriedOver: number;
  scheduledTodos: number;
}
