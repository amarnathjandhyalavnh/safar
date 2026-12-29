import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Inbox,
  Lock,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { ActiveDropTarget, Block, Page, ThemeMode } from '../types';
import {
  addDays,
  formatDailyTitle,
  formatMonthDay,
  isPastDate,
} from '../utils/dates';
import { computePageStats } from '../utils/tree';
import BranchedMenu, { BranchedMenuItem } from './BranchedMenu';
import ElectricLogo from './ElectricLogo';
import { PageIcon } from './Icons';

interface SidebarProps {
  open: boolean;
  onCloseMobile: () => void;
  pages: Page[];
  blocks: Block[];
  activePageId: string;
  activeView: 'page' | 'recap' | 'backlog' | 'completed';
  onOpenRecap: () => void;
  backlogPageId: string;
  backlogCount: number;
  onOpenBacklog: () => void;
  completedCount: number;
  onOpenCompleted: () => void;
  todayKey: string;
  tomorrowKey: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  draggingBlockId: string | null;
  dropTarget: ActiveDropTarget;
  onHoverDropTarget: (target: ActiveDropTarget) => void;
  onDropBlockOnPage: (sourceBlockId: string, targetPageId: string) => void;
  onSelectPage: (pageId: string) => void;
  onOpenDailyDate: (dateKey: string) => void;
  onCreateCustomPage: (parentId?: string | null) => void;
  onTogglePageExpand: (pageId: string) => void;
  onDeleteCustomPage: (pageId: string) => void;
  onOpenSearch: () => void;
}

export function Sidebar({
  open,
  onCloseMobile,
  pages,
  blocks,
  activePageId,
  activeView,
  onOpenRecap,
  backlogPageId,
  backlogCount,
  onOpenBacklog,
  completedCount,
  onOpenCompleted,
  todayKey,
  tomorrowKey,
  theme,
  onToggleTheme,
  draggingBlockId,
  dropTarget,
  onHoverDropTarget,
  onDropBlockOnPage,
  onSelectPage,
  onOpenDailyDate,
  onCreateCustomPage,
  onTogglePageExpand,
  onDeleteCustomPage,
  onOpenSearch,
}: SidebarProps) {
  const [customDateOpen, setCustomDateOpen] = useState(false);
  const [pickedDate, setPickedDate] = useState(() => addDays(todayKey, 2));

  const todayPage = useMemo(
    () => pages.find((p) => p.kind === 'daily' && p.dateKey === todayKey) || null,
    [pages, todayKey]
  );
  const tomorrowPage = useMemo(
    () => pages.find((p) => p.kind === 'daily' && p.dateKey === tomorrowKey) || null,
    [pages, tomorrowKey]
  );

  const otherDailyPages = useMemo(
    () =>
      pages
        .filter(
          (p) =>
            p.kind === 'daily' &&
            p.dateKey &&
            p.dateKey !== todayKey &&
            p.dateKey !== tomorrowKey
        )
        .sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || '')),
    [pages, todayKey, tomorrowKey]
  );

  const customPagesByParent = useMemo(() => {
    const map = new Map<string | null, Page[]>();
    for (const p of pages) {
      if (p.kind !== 'custom' || p.id === backlogPageId) continue;
      const key = p.parentId && pages.some((x) => x.id === p.parentId) ? p.parentId : null;
      const arr = map.get(key) || [];
      arr.push(p);
      map.set(key, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => a.createdAt - b.createdAt);
    }
    return map;
  }, [pages, backlogPageId]);

  const isPastDailyPage = (pageId: string) => {
    const p = pages.find((x) => x.id === pageId);
    return Boolean(p && p.kind === 'daily' && p.dateKey && isPastDate(p.dateKey, todayKey));
  };

  const handleDragOverPage = (e: React.DragEvent, pageId: string) => {
    if (!draggingBlockId) return;
    if (isPastDailyPage(pageId)) {
      e.dataTransfer.dropEffect = 'none';
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    onHoverDropTarget({ kind: 'page', pageId });
  };

  const handleDropOnPage = (e: React.DragEvent, pageId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (isPastDailyPage(pageId)) {
      onHoverDropTarget(null);
      return;
    }
    const sourceId =
      draggingBlockId ||
      e.dataTransfer.getData('application/x-daystack-block') ||
      e.dataTransfer.getData('text/plain');
    if (sourceId) {
      onDropBlockOnPage(sourceId, pageId);
    }
    onHoverDropTarget(null);
  };

  const isDropHighlight = (pageId: string) =>
    Boolean(draggingBlockId) &&
    dropTarget?.kind === 'page' &&
    dropTarget.pageId === pageId;

  const buildBranchItems = useMemo(() => {
    const mapPageToItem = (page: Page, depth = 0): BranchedMenuItem => {
      const stats = computePageStats(blocks, page.id);
      const openCount = stats.totalTodos - stats.completedTodos;
      const directKids = customPagesByParent.get(page.id) || [];

      // Flatten deeper levels smoothly into the branch list so every nested page remains connected and reachable
      const collectedChildren: BranchedMenuItem[] = [];
      const collectKids = (parentList: Page[], level: number) => {
        for (const kid of parentList) {
          collectedChildren.push(mapPageToItem(kid, level));
          const grandKids = customPagesByParent.get(kid.id) || [];
          if (grandKids.length > 0 && level < 4) {
            collectKids(grandKids, level + 1);
          }
        }
      };
      if (depth === 0 && directKids.length > 0) {
        collectKids(directKids, 1);
      }

      return {
        value: page.id,
        label: page.title || 'Untitled',
        icon: (
          <PageIcon
            name={page.icon}
            className="w-3.5 h-3.5 shrink-0 text-[var(--ink-muted)]"
          />
        ),
        badge:
          openCount > 0 ? (
            <span
              className="font-mono-tabular text-[11px] pr-1"
              style={{ color: 'var(--ink-muted)' }}
            >
              {openCount}
            </span>
          ) : undefined,
        actions: (
          <>
            <button
              type="button"
              title="Add sub-page"
              aria-label={`Add sub-page inside ${page.title || 'Untitled'}`}
              onClick={(e) => {
                e.stopPropagation();
                onCreateCustomPage(page.id);
              }}
              className="w-5 h-5 rounded flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
              style={{ color: 'var(--ink-secondary)' }}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Delete page"
              aria-label={`Delete ${page.title || 'Untitled'}`}
              onClick={(e) => {
                e.stopPropagation();
                onDeleteCustomPage(page.id);
              }}
              className="w-5 h-5 rounded flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
              style={{ color: 'var(--rose-ink)' }}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </>
        ),
        isDropTarget: isDropHighlight(page.id),
        onDragOver: (e) => handleDragOverPage(e, page.id),
        onDrop: (e) => handleDropOnPage(e, page.id),
        children: collectedChildren.length > 0 ? collectedChildren : undefined,
      };
    };

    const roots = customPagesByParent.get(null) || [];
    return roots.map((r) => mapPageToItem(r, 0));
  }, [
    customPagesByParent,
    blocks,
    draggingBlockId,
    dropTarget,
    onCreateCustomPage,
    onDeleteCustomPage,
  ]);

  const defaultOpenBranches = useMemo(
    () =>
      buildBranchItems
        .map((item, idx) => (item.children && item.children.length > 0 ? idx : -1))
        .filter((i) => i >= 0),
    [buildBranchItems]
  );

  const todayStats = todayPage ? computePageStats(blocks, todayPage.id) : null;
  const tomorrowStats = tomorrowPage ? computePageStats(blocks, tomorrowPage.id) : null;
  const rootCustomPages = customPagesByParent.get(null) || [];

  const sidebarBody = (
    <aside
      className="h-full w-[248px] shrink-0 flex flex-col select-none transition-colors"
      style={{
        backgroundColor: 'var(--sidebar)',
        borderRight: '1px solid var(--hairline)',
      }}
      aria-label="Workspace navigation"
    >
      {/* Workspace brand row */}
      <div
        className="h-12 px-3.5 flex items-center justify-between shrink-0"
        style={{ borderBottom: '1px solid var(--hairline)' }}
      >
        <button
          type="button"
          onClick={() => {
            if (todayPage) onSelectPage(todayPage.id);
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 font-display font-semibold text-[15.5px] tracking-[-0.01em] whitespace-nowrap shrink-0"
          style={{ color: 'var(--ink-strong)' }}
        >
          <ElectricLogo
            src={`${import.meta.env.BASE_URL}assets/aistudio/safar-logo-192.webp`}
            alt="Safar S Emblem"
            color="#ecc7ff"
            glowColor="#7c3aed"
            scale={0.72}
            strands={4}
            bend={0.6}
            crackle={1.5}
            arcs={1}
            speed={2.5}
            interactive
            className="w-8 h-8"
          />
          <span>Safar</span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="md:hidden p-1 rounded hover:bg-black/5 dark:hover:bg-white/10"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Quick search button */}
      <div className="px-2.5 pt-2.5 pb-1.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            onOpenSearch();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[13px] transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
          style={{
            backgroundColor: 'var(--canvas)',
            border: '1px solid var(--hairline)',
            color: 'var(--ink-secondary)',
          }}
        >
          <span className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5" />
            <span>Search</span>
          </span>
          <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            ⌘K
          </span>
        </button>
      </div>

      {/* Scrollable navigation sections */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-2 space-y-5">
        {/* Primary daily focus links */}
        <div className="space-y-0.5">
          {todayPage && (
            <button
              type="button"
              onClick={() => {
                onSelectPage(todayPage.id);
                onCloseMobile();
              }}
              onDragOver={(e) => handleDragOverPage(e, todayPage.id)}
              onDrop={(e) => handleDropOnPage(e, todayPage.id)}
              style={{
                backgroundColor: isDropHighlight(todayPage.id)
                  ? 'var(--accent-soft)'
                  : activeView === 'page' && activePageId === todayPage.id
                  ? 'var(--active-item)'
                  : 'transparent',
                color:
                  (activeView === 'page' && activePageId === todayPage.id) ||
                  isDropHighlight(todayPage.id)
                    ? 'var(--ink-strong)'
                    : 'var(--ink)',
                boxShadow: isDropHighlight(todayPage.id)
                  ? 'inset 0 0 0 1px var(--accent)'
                  : 'none',
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-[6px] rounded-md text-[13.5px] transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.05] ${
                activeView === 'page' && activePageId === todayPage.id ? 'font-medium' : ''
              }`}
            >
              <Sun className="w-4 h-4 shrink-0" style={{ color: 'var(--saffron)' }} />
              <span className="flex-1 text-left truncate">Today</span>
              {todayStats && todayStats.totalTodos - todayStats.completedTodos > 0 && (
                <span
                  className="font-mono-tabular text-[11px]"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  {todayStats.totalTodos - todayStats.completedTodos}
                </span>
              )}
            </button>
          )}

          {tomorrowPage && (
            <button
              type="button"
              onClick={() => {
                onSelectPage(tomorrowPage.id);
                onCloseMobile();
              }}
              onDragOver={(e) => handleDragOverPage(e, tomorrowPage.id)}
              onDrop={(e) => handleDropOnPage(e, tomorrowPage.id)}
              style={{
                backgroundColor: isDropHighlight(tomorrowPage.id)
                  ? 'var(--accent-soft)'
                  : activeView === 'page' && activePageId === tomorrowPage.id
                  ? 'var(--active-item)'
                  : 'transparent',
                color:
                  (activeView === 'page' && activePageId === tomorrowPage.id) ||
                  isDropHighlight(tomorrowPage.id)
                    ? 'var(--ink-strong)'
                    : 'var(--ink)',
                boxShadow: isDropHighlight(tomorrowPage.id)
                  ? 'inset 0 0 0 1px var(--accent)'
                  : 'none',
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-[6px] rounded-md text-[13.5px] transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.05] ${
                activeView === 'page' && activePageId === tomorrowPage.id ? 'font-medium' : ''
              }`}
            >
              <Moon className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-ink)' }} />
              <span className="flex-1 text-left truncate">Tomorrow</span>
              {tomorrowStats && tomorrowStats.totalTodos - tomorrowStats.completedTodos > 0 && (
                <span
                  className="font-mono-tabular text-[11px]"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  {tomorrowStats.totalTodos - tomorrowStats.completedTodos}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onOpenBacklog();
              onCloseMobile();
            }}
            onDragOver={(e) => handleDragOverPage(e, backlogPageId)}
            onDrop={(e) => handleDropOnPage(e, backlogPageId)}
            style={{
              backgroundColor: isDropHighlight(backlogPageId)
                ? 'var(--accent-soft)'
                : activeView === 'backlog'
                ? 'var(--active-item)'
                : 'transparent',
              color:
                activeView === 'backlog' || isDropHighlight(backlogPageId)
                  ? 'var(--ink-strong)'
                  : 'var(--ink)',
              boxShadow: isDropHighlight(backlogPageId)
                ? 'inset 0 0 0 1px var(--accent)'
                : 'none',
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-[6px] rounded-md text-[13.5px] transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.05] ${
              activeView === 'backlog' ? 'font-medium' : ''
            }`}
          >
            <Inbox className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-ink)' }} />
            <span className="flex-1 text-left truncate">Someday Backlog</span>
            {backlogCount > 0 && (
              <span
                className="font-mono-tabular text-[11px]"
                style={{ color: 'var(--ink-secondary)' }}
              >
                {backlogCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenCompleted();
              onCloseMobile();
            }}
            style={{
              backgroundColor: activeView === 'completed' ? 'var(--active-item)' : 'transparent',
              color: activeView === 'completed' ? 'var(--ink-strong)' : 'var(--ink)',
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-[6px] rounded-md text-[13.5px] transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.05] ${
              activeView === 'completed' ? 'font-medium' : ''
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--emerald-ink)' }} />
            <span className="flex-1 text-left truncate">Completed</span>
            {completedCount > 0 && (
              <span
                className="font-mono-tabular text-[11px]"
                style={{ color: 'var(--ink-secondary)' }}
              >
                {completedCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenRecap();
              onCloseMobile();
            }}
            style={{
              backgroundColor: activeView === 'recap' ? 'var(--active-item)' : 'transparent',
              color: activeView === 'recap' ? 'var(--ink-strong)' : 'var(--ink)',
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-[6px] rounded-md text-[13.5px] transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.05] ${
              activeView === 'recap' ? 'font-medium' : ''
            }`}
          >
            <BarChart3 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-ink)' }} />
            <span className="flex-1 text-left truncate">Weekly Recap</span>
          </button>
        </div>

        {/* Daily Log section */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1">
            <span className="text-[11.5px] font-medium" style={{ color: 'var(--ink-muted)' }}>
              Daily Pages
            </span>
            <button
              type="button"
              title="Open another day"
              aria-label="Open another day"
              onClick={() => setCustomDateOpen((v) => !v)}
              className="w-5 h-5 rounded flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
              style={{ color: 'var(--ink-muted)' }}
            >
              <CalendarPlus className="w-3.5 h-3.5" />
            </button>
          </div>

          {customDateOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (pickedDate) {
                  onOpenDailyDate(pickedDate);
                  setCustomDateOpen(false);
                  onCloseMobile();
                }
              }}
              className="px-2 py-2 mb-1.5 rounded-md space-y-2"
              style={{
                backgroundColor: 'var(--canvas)',
                border: '1px solid var(--hairline)',
              }}
            >
              <input
                type="date"
                value={pickedDate}
                onChange={(e) => setPickedDate(e.target.value)}
                className="w-full px-2 py-1 rounded text-[12px] font-mono-tabular outline-none"
                style={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--hairline)',
                  color: 'var(--ink-strong)',
                }}
              />
              {pickedDate && isPastDate(pickedDate, todayKey) && (
                <p
                  className="flex items-center gap-1 text-[11px] leading-snug"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>Past day — opens read-only history</span>
                </p>
              )}
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setCustomDateOpen(false)}
                  className="px-2 py-1 text-[11.5px]"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded text-[11.5px] font-medium text-white"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  {pickedDate && isPastDate(pickedDate, todayKey) ? 'View history' : 'Plan day'}
                </button>
              </div>
            </form>
          )}

          <div className="space-y-0.5">
            {otherDailyPages.map((page) => {
              const active = activeView === 'page' && activePageId === page.id;
              const stats = computePageStats(blocks, page.id);
              const isPast = Boolean(page.dateKey && isPastDate(page.dateKey, todayKey));
              const label = page.dateKey
                ? formatDailyTitle(page.dateKey, todayKey)
                : page.title;
              const subDate = page.dateKey ? formatMonthDay(page.dateKey) : '';

              return (
                <button
                  key={page.id}
                  type="button"
                  title={isPast ? `${label} (read-only history)` : label}
                  onClick={() => {
                    onSelectPage(page.id);
                    onCloseMobile();
                  }}
                  onDragOver={(e) => handleDragOverPage(e, page.id)}
                  onDrop={(e) => handleDropOnPage(e, page.id)}
                  style={{
                    backgroundColor: isDropHighlight(page.id)
                      ? 'var(--accent-soft)'
                      : active
                      ? 'var(--active-item)'
                      : 'transparent',
                    color:
                      active || isDropHighlight(page.id)
                        ? 'var(--ink-strong)'
                        : 'var(--ink-secondary)',
                    boxShadow: isDropHighlight(page.id)
                      ? 'inset 0 0 0 1px var(--accent)'
                      : 'none',
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-[5px] rounded-md text-[13px] transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.05] ${
                    active ? 'font-medium' : ''
                  }`}
                >
                  {isPast ? (
                    <Lock
                      className="w-3.5 h-3.5 shrink-0 opacity-75"
                      style={{ color: 'var(--ink-muted)' }}
                    />
                  ) : (
                    <Calendar
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: 'var(--ink-muted)' }}
                    />
                  )}
                  <span className="truncate flex-1 text-left">{label}</span>
                  <span
                    className="font-mono-tabular text-[11px] shrink-0"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {stats.totalTodos > 0
                      ? `${stats.completedTodos}/${stats.totalTodos}`
                      : subDate}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Pages section */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1">
            <span className="text-[11.5px] font-medium" style={{ color: 'var(--ink-muted)' }}>
              Pages
            </span>
            <button
              type="button"
              title="New page"
              aria-label="Create new page"
              onClick={() => onCreateCustomPage(null)}
              className="w-5 h-5 rounded flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
              style={{ color: 'var(--ink-muted)' }}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-0.5">
            {rootCustomPages.length === 0 ? (
              <button
                type="button"
                onClick={() => onCreateCustomPage(null)}
                className="w-full px-2.5 py-1.5 text-left text-[12.5px] rounded-md hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                style={{ color: 'var(--ink-muted)' }}
              >
                + Add a page
              </button>
            ) : (
              <BranchedMenu
                items={buildBranchItems}
                defaultOpen={defaultOpenBranches}
                activeValue={activeView === 'page' ? activePageId : undefined}
                onSelect={(value) => {
                  onSelectPage(value);
                  onCloseMobile();
                }}
                color="var(--ink-secondary)"
                accentColor="var(--ink-strong)"
                lineColor={theme === 'night' ? '#4c1d95' : '#9c94ad'}
                width="100%"
                rowHeight={34}
                indent={28}
                trunk={12}
                radius={9}
                lineWidth={1.5}
                fontSize={13}
                drawDuration={400}
                foldDuration={300}
              />
            )}
          </div>
        </div>
      </nav>

      {/* Bottom bar: New page + Morning/Night mode toggle */}
      <div
        className="px-3 py-2.5 shrink-0 flex items-center justify-between gap-2"
        style={{ borderTop: '1px solid var(--hairline)' }}
      >
        <button
          type="button"
          onClick={() => onCreateCustomPage(null)}
          className="flex items-center gap-1.5 text-[12.5px] transition-colors whitespace-nowrap hover:opacity-80"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New page</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'morning' ? 'Switch to Night mode' : 'Switch to Morning mode'}
          aria-label={theme === 'morning' ? 'Switch to Night mode' : 'Switch to Morning mode'}
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0"
          style={{
            backgroundColor: 'var(--canvas)',
            border: '1px solid var(--hairline)',
            color: 'var(--ink-secondary)',
          }}
        >
          {theme === 'morning' ? (
            <>
              <Sun className="w-3.5 h-3.5" style={{ color: 'var(--saffron)' }} />
              <span>Morning</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5" style={{ color: 'var(--accent-ink)' }} />
              <span>Night</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );

  return (
    <>
      {open && <div className="hidden md:block h-full shrink-0">{sidebarBody}</div>}

      {open && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <div
            className="fixed inset-0 backdrop-blur-[1px]"
            style={{ backgroundColor: 'var(--overlay)' }}
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full">{sidebarBody}</div>
        </div>
      )}
    </>
  );
}
