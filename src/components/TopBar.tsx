import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Columns2,
  Download,
  Flame,
  Moon,
  MoreHorizontal,
  PanelLeft,
  RefreshCw,
  RotateCcw,
  Search,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { Page, ReminderIntervalMinutes, StreakState, ThemeMode } from '../types';
import { formatDailyTitle, formatMonthDay } from '../utils/dates';
import {
  EMPTY_STREAK,
  getLiveStreakStatus,
} from '../utils/streak';
import { LiveClock } from './LiveClock';
import { ReminderMenuContent } from './ReminderPopover';

interface TopBarProps {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  activePage: Page | null;
  activeView: 'page' | 'recap' | 'backlog' | 'completed';
  onToggleRecap: () => void;
  todayKey: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  splitTomorrow: boolean;
  onToggleSplit: () => void;
  onOpenSearch: () => void;
  reminderInterval: ReminderIntervalMinutes;
  onChangeReminderInterval: (val: ReminderIntervalMinutes) => void;
  desktopAlerts: boolean;
  onToggleDesktopAlerts: () => void;
  reminderLoading: boolean;
  onRemindNow: () => void;
  canUndo: boolean;
  onUndo: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onOpenReset: () => void;
  onOpenEndOfDayReview: () => void;
  onRestoreSample: () => void;
  streak?: StreakState;
}

export function TopBar({
  sidebarOpen,
  onToggleSidebar,
  activePage,
  activeView,
  onToggleRecap,
  todayKey,
  theme,
  onToggleTheme,
  splitTomorrow,
  onToggleSplit,
  onOpenSearch,
  reminderInterval,
  onChangeReminderInterval,
  desktopAlerts,
  onToggleDesktopAlerts,
  reminderLoading,
  onRemindNow,
  canUndo,
  onUndo,
  onExportJson,
  onImportJson,
  onOpenReset,
  onOpenEndOfDayReview,
  onRestoreSample,
  streak = EMPTY_STREAK,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const reminderRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const streakStatus = getLiveStreakStatus(streak, Date.now());

  useEffect(() => {
    if (!menuOpen && !reminderOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuOpen && menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (
        reminderOpen &&
        reminderRef.current &&
        !reminderRef.current.contains(e.target as Node)
      ) {
        setReminderOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen, reminderOpen]);

  const breadcrumbTitle = activePage
    ? activePage.kind === 'daily' && activePage.dateKey
      ? formatDailyTitle(activePage.dateKey, todayKey)
      : activePage.title || 'Untitled'
    : 'Today';

  const breadcrumbMeta =
    activePage?.kind === 'daily' && activePage.dateKey
      ? formatMonthDay(activePage.dateKey)
      : null;

  return (
    <header
      className="h-12 px-3 sm:px-4 flex items-center justify-between gap-3 shrink-0 transition-colors"
      style={{
        backgroundColor: 'var(--canvas)',
        borderBottom: '1px solid var(--hairline)',
      }}
    >
      {/* Left: Sidebar toggle + single-line breadcrumb */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
          title={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
          className="w-7 h-7 rounded-md flex items-center justify-center transition-colors shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5 text-[13px] min-w-0">
          <span
            className="hidden sm:inline whitespace-nowrap shrink-0"
            style={{ color: 'var(--ink-muted)' }}
          >
            Safar
          </span>
          <span className="hidden sm:inline" style={{ color: 'var(--ink-muted)' }} aria-hidden="true">
            /
          </span>
          <span className="font-medium truncate" style={{ color: 'var(--ink-strong)' }}>
            {activeView === 'recap'
              ? 'Weekly Recap'
              : activeView === 'backlog'
              ? 'Someday Backlog'
              : activeView === 'completed'
              ? 'Completed'
              : splitTomorrow
              ? 'Today & Tomorrow'
              : breadcrumbTitle}
          </span>
          {activeView === 'page' && !splitTomorrow && breadcrumbMeta && (
            <>
              <span style={{ color: 'var(--ink-muted)' }} aria-hidden="true">
                ·
              </span>
              <span
                className="hidden sm:inline font-mono-tabular text-[12px] whitespace-nowrap shrink-0"
                style={{ color: 'var(--ink-muted)' }}
              >
                {breadcrumbMeta}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Right: Live clock, Streak, Recap, Morning/Night mode, Reminder bell, Split View, Search, More */}
      <div className="flex items-center gap-1.5 shrink-0">
        {activeView === 'page' && (
          <div className="hidden md:block">
            <LiveClock />
          </div>
        )}

        <div
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] font-medium font-mono-tabular whitespace-nowrap shrink-0 border"
          style={{
            backgroundColor: streakStatus.isActive
              ? 'rgba(109, 40, 217, 0.14)'
              : 'transparent',
            borderColor: streakStatus.isActive
              ? 'rgba(139, 92, 246, 0.38)'
              : 'transparent',
            color: streakStatus.isActive ? '#8B5CF6' : 'var(--ink-muted)',
          }}
          title={
            streakStatus.isActive
              ? `${streakStatus.displayCount}-day streak · Best ${streakStatus.best}d`
              : `No active streak · Plan and finish a task to start · Best ${streakStatus.best}d`
          }
          aria-label={
            streakStatus.isActive
              ? `${streakStatus.displayCount} day streak, best ${streakStatus.best} days`
              : '0 day streak'
          }
        >
          <Flame className="w-3.5 h-3.5 shrink-0" />
          <span>{streakStatus.displayCount}d</span>
        </div>

        <button
          type="button"
          onClick={onToggleRecap}
          title="Weekly Recap & Analytics"
          aria-label="Toggle Weekly Recap view"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
          style={{
            backgroundColor: activeView === 'recap' ? 'var(--accent-soft)' : 'transparent',
            color: activeView === 'recap' ? 'var(--accent-ink)' : 'var(--ink-secondary)',
            border: activeView === 'recap' ? '1px solid var(--accent-border)' : '1px solid transparent',
          }}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Recap</span>
        </button>

        {/* Morning / Night theme toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'morning' ? 'Switch to Night mode' : 'Switch to Morning mode'}
          aria-label={theme === 'morning' ? 'Switch to Night mode' : 'Switch to Morning mode'}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
          style={{ color: 'var(--ink-secondary)' }}
        >
          {theme === 'morning' ? (
            <>
              <Sun className="w-3.5 h-3.5" style={{ color: 'var(--saffron)' }} />
              <span className="hidden sm:inline">Morning</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5" style={{ color: 'var(--accent-ink)' }} />
              <span className="hidden sm:inline">Night</span>
            </>
          )}
        </button>

        {/* AI Reminder popover */}
        <div className="relative" ref={reminderRef}>
          <button
            type="button"
            onClick={() => setReminderOpen((v) => !v)}
            aria-label="AI reminders"
            title="AI daily reminders"
            className="w-7 h-7 rounded-md flex items-center justify-center transition-colors shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
            style={{
              color: reminderOpen ? 'var(--accent-ink)' : 'var(--ink-secondary)',
              backgroundColor: reminderOpen ? 'var(--accent-soft)' : 'transparent',
            }}
          >
            <Bell className="w-4 h-4" />
          </button>

          {reminderOpen && (
            <div className="absolute right-0 top-9 z-40 rounded-xl popover-surface animate-popover">
              <ReminderMenuContent
                interval={reminderInterval}
                onChangeInterval={onChangeReminderInterval}
                desktopAlerts={desktopAlerts}
                onToggleDesktopAlerts={onToggleDesktopAlerts}
                loading={reminderLoading}
                onRemindNow={() => {
                  setReminderOpen(false);
                  onRemindNow();
                }}
              />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleSplit}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
          style={{
            backgroundColor: splitTomorrow ? 'var(--accent-soft)' : 'transparent',
            color: splitTomorrow ? 'var(--accent-ink)' : 'var(--ink-secondary)',
            border: splitTomorrow ? '1px solid var(--accent)' : '1px solid transparent',
          }}
        >
          <Columns2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Split View</span>
        </button>

        <button
          type="button"
          onClick={onOpenReset}
          aria-label="Reset tasks or workspace"
          title="Reset tasks or workspace"
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Reset</span>
        </button>

        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Search workspace"
          title="Search (⌘K)"
          className="w-7 h-7 rounded-md flex items-center justify-center transition-colors shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <Search className="w-4 h-4" />
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Workspace options"
            className="w-7 h-7 rounded-md flex items-center justify-center transition-colors shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--ink-secondary)' }}
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-9 z-40 w-[224px] rounded-lg popover-surface py-1.5 text-[12.5px] animate-popover">
              <button
                type="button"
                disabled={!canUndo}
                onClick={() => {
                  onUndo();
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                style={{ color: 'var(--ink-strong)' }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Undo last change</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenEndOfDayReview();
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                style={{ color: 'var(--ink)' }}
              >
                <Moon className="w-3.5 h-3.5" style={{ color: 'var(--accent-ink)' }} />
                <span>End-of-day review</span>
              </button>

              <div className="my-1 h-px" style={{ backgroundColor: 'var(--hairline)' }} />

              <button
                type="button"
                onClick={() => {
                  onExportJson();
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                style={{ color: 'var(--ink)' }}
              >
                <Download className="w-3.5 h-3.5" style={{ color: 'var(--ink-muted)' }} />
                <span>Export JSON backup</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  fileInputRef.current?.click();
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                style={{ color: 'var(--ink)' }}
              >
                <Upload className="w-3.5 h-3.5" style={{ color: 'var(--ink-muted)' }} />
                <span>Import JSON backup</span>
              </button>

              <div className="my-1 h-px" style={{ backgroundColor: 'var(--hairline)' }} />

              <button
                type="button"
                onClick={() => {
                  onRestoreSample();
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                style={{ color: 'var(--ink)' }}
              >
                <RefreshCw className="w-3.5 h-3.5" style={{ color: 'var(--ink-muted)' }} />
                <span>Load sample workspace</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenReset();
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                style={{ color: 'var(--rose-ink)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear to fresh workspace</span>
              </button>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportJson(file);
              e.target.value = '';
            }}
          />
        </div>
      </div>
    </header>
  );
}
