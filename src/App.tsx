import React, { useCallback, useEffect, useState } from 'react';
import {
  ActiveDropTarget,
  BlockType,
  DropPosition,
  SlashMenuState,
} from './types';
import { formatDailyTitle, formatMonthDay } from './utils/dates';
import { getVisibleOrderedBlocks } from './utils/tree';
import { useWorkspace } from './hooks/useWorkspace';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { PageView } from './components/PageView';
import { RecapView } from './components/RecapView';
import { BacklogView } from './components/BacklogView';
import { CompletedView } from './components/CompletedView';
import { SlashMenu, filterSlashCommands } from './components/SlashMenu';
import { SearchModal } from './components/SearchModal';
import { ResetModal } from './components/ResetModal';
import { MidnightReviewModal } from './components/MidnightReviewModal';
import { PriorityPromptModal } from './components/PriorityPromptModal';
import { StreakBlazeCelebration } from './components/StreakBlazeCelebration';
import { ReminderBanner } from './components/ReminderPopover';
import { TimerBar } from './components/TimerBar';
import { Toast } from './components/Toast';

export default function App() {
  const ws = useWorkspace();

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [activeView, setActiveView] = useState<'page' | 'recap' | 'backlog' | 'completed'>('page');

  const [draggingBlockId, setDraggingBlockId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<ActiveDropTarget>(null);

  const [slashMenu, setSlashMenu] = useState<SlashMenuState | null>(null);
  const [slashActiveIndex, setSlashActiveIndex] = useState(0);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
        if (tag !== 'input' && tag !== 'textarea' && ws.canUndo) {
          e.preventDefault();
          ws.undo();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [ws.canUndo, ws.undo]);

  const handleOpenSlashMenu = useCallback((state: SlashMenuState) => {
    setSlashMenu((prev) => {
      if (!prev || prev.query !== state.query || prev.blockId !== state.blockId) {
        setSlashActiveIndex(0);
      }
      return state;
    });
  }, []);

  const handleCloseSlashMenu = useCallback(() => {
    setSlashMenu(null);
    setSlashActiveIndex(0);
  }, []);

  const handleSelectSlashCommand = useCallback(
    (type: BlockType) => {
      if (!slashMenu) return;
      const target = ws.blocks.find((b) => b.id === slashMenu.blockId);
      if (!target) {
        handleCloseSlashMenu();
        return;
      }

      const before = target.content.slice(0, slashMenu.triggerIndex);
      const afterRaw = target.content.slice(
        slashMenu.triggerIndex + 1 + slashMenu.query.length
      );
      const cleaned = (before + afterRaw).replace(/\s{2,}/g, ' ').trimStart();

      ws.convertBlockType(target.id, type, type === 'divider' ? '' : cleaned);
      if (type === 'divider') {
        ws.addBlockAfter(target.pageId, target.id, 'todo', '');
      }
      handleCloseSlashMenu();
    },
    [slashMenu, ws, handleCloseSlashMenu]
  );

  const handleSlashKeyDown = useCallback(
    (e: React.KeyboardEvent): boolean => {
      if (!slashMenu) return false;
      const filtered = filterSlashCommands(slashMenu.query);
      if (e.key === 'Escape') {
        e.preventDefault();
        handleCloseSlashMenu();
        return true;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (filtered.length > 0) {
          setSlashActiveIndex((i) => (i + 1) % filtered.length);
        }
        return true;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (filtered.length > 0) {
          setSlashActiveIndex((i) => (i - 1 + filtered.length) % filtered.length);
        }
        return true;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        if (filtered[slashActiveIndex]) {
          e.preventDefault();
          handleSelectSlashCommand(filtered[slashActiveIndex].type);
          return true;
        }
      }
      return false;
    },
    [slashMenu, slashActiveIndex, handleCloseSlashMenu, handleSelectSlashCommand]
  );

  const handleDragStartBlock = useCallback((blockId: string) => {
    setDraggingBlockId(blockId);
  }, []);

  const handleDragEndBlock = useCallback(() => {
    setDraggingBlockId(null);
    setDropTarget(null);
  }, []);

  const handleDropBlock = useCallback(
    (
      sourceId: string,
      targetPageId: string,
      targetBlockId: string | null,
      position: DropPosition | 'end'
    ) => {
      ws.moveBlock(sourceId, targetPageId, targetBlockId, position);
      setDraggingBlockId(null);
      setDropTarget(null);
    },
    [ws]
  );

  const handleDropBlockOnPage = useCallback(
    (sourceId: string, targetPageId: string) => {
      ws.moveBlock(sourceId, targetPageId, null, 'end');
      setDraggingBlockId(null);
      setDropTarget(null);
    },
    [ws]
  );

  const handleFocusAdjacent = useCallback(
    (blockId: string, direction: 'prev' | 'next') => {
      const current = ws.blocks.find((b) => b.id === blockId);
      if (!current) return;
      const visible = getVisibleOrderedBlocks(ws.blocks, current.pageId).filter(
        (b) => b.type !== 'divider'
      );
      const idx = visible.findIndex((b) => b.id === blockId);
      if (idx < 0) return;
      const target = direction === 'prev' ? visible[idx - 1] : visible[idx + 1];
      if (target) {
        ws.focusBlock(target.id);
      }
    },
    [ws.blocks, ws.focusBlock]
  );

  const showSplit = ws.splitTomorrow && Boolean(ws.todayPage) && Boolean(ws.tomorrowPage);

  return (
    <div
      className="h-screen w-screen overflow-hidden flex transition-colors"
      style={{ backgroundColor: 'var(--canvas)', color: 'var(--ink)' }}
    >
      <Sidebar
        open={sidebarOpen}
        onCloseMobile={() => {
          if (window.innerWidth < 768) setSidebarOpen(false);
        }}
        pages={ws.pages}
        blocks={ws.blocks}
        activePageId={ws.activePageId}
        activeView={activeView}
        onOpenRecap={() => {
          ws.setSplitTomorrow(false);
          setActiveView('recap');
        }}
        backlogPageId={ws.backlogPageId}
        backlogCount={ws.backlogCount}
        onOpenBacklog={() => {
          ws.setSplitTomorrow(false);
          setActiveView('backlog');
        }}
        completedCount={ws.completedCount}
        onOpenCompleted={() => {
          ws.setSplitTomorrow(false);
          setActiveView('completed');
        }}
        todayKey={ws.todayKey}
        tomorrowKey={ws.tomorrowKey}
        theme={ws.theme}
        onToggleTheme={ws.toggleTheme}
        draggingBlockId={draggingBlockId}
        dropTarget={dropTarget}
        onHoverDropTarget={setDropTarget}
        onDropBlockOnPage={handleDropBlockOnPage}
        onSelectPage={(pageId) => {
          ws.setSplitTomorrow(false);
          setActiveView('page');
          ws.setActivePageId(pageId);
        }}
        onOpenDailyDate={(dateKey) => {
          ws.setSplitTomorrow(false);
          setActiveView('page');
          ws.openOrCreateDailyPage(dateKey);
        }}
        onCreateCustomPage={(parentId) => {
          ws.setSplitTomorrow(false);
          setActiveView('page');
          ws.createCustomPage(parentId ?? null, '');
        }}
        onTogglePageExpand={(pageId) => {
          const p = ws.pages.find((x) => x.id === pageId);
          if (p) ws.updatePage(pageId, { isExpanded: p.isExpanded === false });
        }}
        onDeleteCustomPage={ws.deleteCustomPage}
        onOpenSearch={() => setSearchOpen(true)}
      />

      <div className="flex-1 min-w-0 flex flex-col h-full">
        <TopBar
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => setSidebarOpen((v) => !v)}
          activePage={ws.activePage}
          activeView={activeView}
          onToggleRecap={() => {
            ws.setSplitTomorrow(false);
            setActiveView((v) => (v === 'recap' ? 'page' : 'recap'));
          }}
          todayKey={ws.todayKey}
          theme={ws.theme}
          onToggleTheme={ws.toggleTheme}
          splitTomorrow={activeView === 'page' && showSplit}
          onToggleSplit={() => {
            setActiveView('page');
            ws.setSplitTomorrow((v) => !v);
          }}
          onOpenSearch={() => setSearchOpen(true)}
          reminderInterval={ws.reminderInterval}
          onChangeReminderInterval={ws.setReminderInterval}
          desktopAlerts={ws.desktopAlerts}
          onToggleDesktopAlerts={ws.toggleDesktopAlerts}
          reminderLoading={ws.reminderLoading}
          onRemindNow={() => void ws.triggerReminder(true)}
          canUndo={ws.canUndo}
          onUndo={ws.undo}
          onExportJson={ws.exportWorkspaceJson}
          onImportJson={ws.importWorkspaceJson}
          onOpenReset={() => setResetModalOpen(true)}
          onOpenEndOfDayReview={ws.openEndOfDayReview}
          onRestoreSample={ws.restoreSampleWorkspace}
          streak={ws.streak}
        />

        <main className="flex-1 min-h-0 flex">
          {activeView === 'recap' ? (
            <div className="flex-1 min-w-0 min-h-0 h-full overflow-hidden">
              <RecapView
                todayKey={ws.todayKey}
                pages={ws.pages}
                blocks={ws.blocks}
                dailyHistory={ws.dailyHistory}
                onOpenDailyDate={(dateKey) => {
                  ws.setSplitTomorrow(false);
                  setActiveView('page');
                  ws.openOrCreateDailyPage(dateKey);
                }}
              />
            </div>
          ) : activeView === 'backlog' ? (
            <div className="flex-1 min-w-0 min-h-0 h-full overflow-hidden">
              <BacklogView
                items={ws.backlogItems}
                todayKey={ws.todayKey}
                onAddTask={ws.addBacklogTask}
                onUpdateContent={(id, content) => ws.updateBlock(id, { content })}
                onPushToDay={ws.moveBacklogToDay}
                onDelete={(id) => ws.deleteBlock(id)}
              />
            </div>
          ) : activeView === 'completed' ? (
            <div className="flex-1 min-w-0 min-h-0 h-full overflow-hidden">
              <CompletedView
                items={ws.completedTodos}
                pages={ws.pages}
                todayKey={ws.todayKey}
                onRestore={ws.toggleTodoChecked}
                onDelete={(id) => ws.deleteBlock(id)}
              />
            </div>
          ) : showSplit && ws.todayPage && ws.tomorrowPage ? (
            <div className="flex-1 min-w-0 grid grid-cols-1 lg:grid-cols-2 h-full">
              <div
                className="min-w-0 min-h-0 h-full overflow-hidden border-b lg:border-b-0 lg:border-r"
                style={{ borderColor: 'var(--hairline)' }}
              >
                <PageView
                  page={ws.todayPage}
                  todayKey={ws.todayKey}
                  tomorrowKey={ws.tomorrowKey}
                  todayPageId={ws.todayPage.id}
                  tomorrowPageId={ws.tomorrowPage.id}
                  allBlocks={ws.blocks}
                  compact
                  dailyQuote={ws.dailyQuote}
                  quoteLoading={ws.quoteLoading}
                  quoteError={ws.quoteError}
                  onRefreshQuote={() => void ws.fetchDailyQuote(true)}
                  activeTimerBlockId={ws.activeTimer?.blockId ?? null}
                  onStartTimer={ws.startBlockTimer}
                  focusBlockId={ws.focusBlockId}
                  highlightBlockId={ws.highlightBlockId}
                  onClearFocus={ws.clearFocusRequest}
                  draggingBlockId={draggingBlockId}
                  dropTarget={dropTarget}
                  onDragStartBlock={handleDragStartBlock}
                  onDragEndBlock={handleDragEndBlock}
                  onHoverDropTarget={setDropTarget}
                  onDropBlock={handleDropBlock}
                  onUpdatePageTitle={(title) => ws.updatePage(ws.todayPage!.id, { title })}
                  onSetCover={(cover) => ws.setPageCover(ws.todayPage!.id, cover)}
                  onSetCoverImage={(img) => ws.setPageCoverImage(ws.todayPage!.id, img)}
                  onSetIcon={(icon) => ws.setPageIcon(ws.todayPage!.id, icon)}
                  onUpdateContent={(id, content) => ws.updateBlock(id, { content })}
                  onUpdateSchedule={ws.updateBlockSchedule}
                  onAddScheduledTask={ws.addScheduledTask}
                  onToggleCheck={ws.toggleTodoChecked}
                  onToggleCollapse={ws.toggleCollapse}
                  onConvertType={ws.convertBlockType}
                  onSetCalloutTone={ws.setCalloutTone}
                  onAddAfter={ws.addBlockAfter}
                  onDelete={ws.deleteBlock}
                  onDuplicate={ws.duplicateBlock}
                  onIndent={ws.indent}
                  onOutdent={ws.outdent}
                  onReorderByDelta={ws.reorderByDelta}
                  onMoveToPage={(blockId, destId) =>
                    ws.moveBlock(blockId, destId, null, 'end')
                  }
                  backlogPageId={ws.backlogPageId}
                  onMoveToBacklog={ws.moveBlockToBacklog}
                  onTogglePriority={ws.toggleBlockPriority}
                  onNotifyTaskCreated={ws.notifyTaskCreated}
                  onMoveUnfinishedToTomorrow={ws.moveUnfinishedToTomorrow}
                  onFocusAdjacent={handleFocusAdjacent}
                  slashMenu={slashMenu}
                  onOpenSlashMenu={handleOpenSlashMenu}
                  onCloseSlashMenu={handleCloseSlashMenu}
                  onSlashKeyDown={handleSlashKeyDown}
                  onNotify={(msg) => ws.showToast(msg, false)}
                  onOpenCompleted={() => {
                    ws.setSplitTomorrow(false);
                    setActiveView('completed');
                  }}
                />
              </div>

              <div
                className="min-w-0 min-h-0 h-full overflow-hidden"
                style={{ borderColor: 'var(--hairline)' }}
              >
                <PageView
                  page={ws.tomorrowPage}
                  todayKey={ws.todayKey}
                  tomorrowKey={ws.tomorrowKey}
                  todayPageId={ws.todayPage.id}
                  tomorrowPageId={ws.tomorrowPage.id}
                  allBlocks={ws.blocks}
                  compact
                  activeTimerBlockId={ws.activeTimer?.blockId ?? null}
                  onStartTimer={ws.startBlockTimer}
                  focusBlockId={ws.focusBlockId}
                  highlightBlockId={ws.highlightBlockId}
                  onClearFocus={ws.clearFocusRequest}
                  draggingBlockId={draggingBlockId}
                  dropTarget={dropTarget}
                  onDragStartBlock={handleDragStartBlock}
                  onDragEndBlock={handleDragEndBlock}
                  onHoverDropTarget={setDropTarget}
                  onDropBlock={handleDropBlock}
                  onUpdatePageTitle={(title) => ws.updatePage(ws.tomorrowPage!.id, { title })}
                  onSetCover={(cover) => ws.setPageCover(ws.tomorrowPage!.id, cover)}
                  onSetCoverImage={(img) => ws.setPageCoverImage(ws.tomorrowPage!.id, img)}
                  onSetIcon={(icon) => ws.setPageIcon(ws.tomorrowPage!.id, icon)}
                  onUpdateContent={(id, content) => ws.updateBlock(id, { content })}
                  onUpdateSchedule={ws.updateBlockSchedule}
                  onAddScheduledTask={ws.addScheduledTask}
                  onToggleCheck={ws.toggleTodoChecked}
                  onToggleCollapse={ws.toggleCollapse}
                  onConvertType={ws.convertBlockType}
                  onSetCalloutTone={ws.setCalloutTone}
                  onAddAfter={ws.addBlockAfter}
                  onDelete={ws.deleteBlock}
                  onDuplicate={ws.duplicateBlock}
                  onIndent={ws.indent}
                  onOutdent={ws.outdent}
                  onReorderByDelta={ws.reorderByDelta}
                  onMoveToPage={(blockId, destId) =>
                    ws.moveBlock(blockId, destId, null, 'end')
                  }
                  backlogPageId={ws.backlogPageId}
                  onMoveToBacklog={ws.moveBlockToBacklog}
                  onTogglePriority={ws.toggleBlockPriority}
                  onNotifyTaskCreated={ws.notifyTaskCreated}
                  onMoveUnfinishedToTomorrow={ws.moveUnfinishedToTomorrow}
                  onFocusAdjacent={handleFocusAdjacent}
                  slashMenu={slashMenu}
                  onOpenSlashMenu={handleOpenSlashMenu}
                  onCloseSlashMenu={handleCloseSlashMenu}
                  onSlashKeyDown={handleSlashKeyDown}
                  onNotify={(msg) => ws.showToast(msg, false)}
                  onOpenCompleted={() => {
                    ws.setSplitTomorrow(false);
                    setActiveView('completed');
                  }}
                />
              </div>
            </div>
          ) : (
            ws.activePage && (
              <div className="flex-1 min-w-0 min-h-0 h-full overflow-hidden">
                <PageView
                  page={ws.activePage}
                  todayKey={ws.todayKey}
                  tomorrowKey={ws.tomorrowKey}
                  todayPageId={ws.todayPage?.id ?? null}
                  tomorrowPageId={ws.tomorrowPage?.id ?? null}
                  allBlocks={ws.blocks}
                  dailyHistory={ws.dailyHistory}
                  backlogItems={ws.backlogItems}
                  streak={ws.streak}
                  dailyQuote={ws.dailyQuote}
                  quoteLoading={ws.quoteLoading}
                  quoteError={ws.quoteError}
                  onRefreshQuote={() => void ws.fetchDailyQuote(true)}
                  activeTimerBlockId={ws.activeTimer?.blockId ?? null}
                  onStartTimer={ws.startBlockTimer}
                  focusBlockId={ws.focusBlockId}
                  highlightBlockId={ws.highlightBlockId}
                  onClearFocus={ws.clearFocusRequest}
                  draggingBlockId={draggingBlockId}
                  dropTarget={dropTarget}
                  onDragStartBlock={handleDragStartBlock}
                  onDragEndBlock={handleDragEndBlock}
                  onHoverDropTarget={setDropTarget}
                  onDropBlock={handleDropBlock}
                  onUpdatePageTitle={(title) => ws.updatePage(ws.activePage!.id, { title })}
                  onSetCover={(cover) => ws.setPageCover(ws.activePage!.id, cover)}
                  onSetCoverImage={(img) => ws.setPageCoverImage(ws.activePage!.id, img)}
                  onSetIcon={(icon) => ws.setPageIcon(ws.activePage!.id, icon)}
                  onUpdateContent={(id, content) => ws.updateBlock(id, { content })}
                  onUpdateSchedule={ws.updateBlockSchedule}
                  onAddScheduledTask={ws.addScheduledTask}
                  onToggleCheck={ws.toggleTodoChecked}
                  onToggleCollapse={ws.toggleCollapse}
                  onConvertType={ws.convertBlockType}
                  onSetCalloutTone={ws.setCalloutTone}
                  onAddAfter={ws.addBlockAfter}
                  onDelete={ws.deleteBlock}
                  onDuplicate={ws.duplicateBlock}
                  onIndent={ws.indent}
                  onOutdent={ws.outdent}
                  onReorderByDelta={ws.reorderByDelta}
                  onMoveToPage={(blockId, destId) =>
                    ws.moveBlock(blockId, destId, null, 'end')
                  }
                  backlogPageId={ws.backlogPageId}
                  onMoveToBacklog={ws.moveBlockToBacklog}
                  onTogglePriority={ws.toggleBlockPriority}
                  onNotifyTaskCreated={ws.notifyTaskCreated}
                  onMoveUnfinishedToTomorrow={ws.moveUnfinishedToTomorrow}
                  onMoveUnfinishedToBacklog={ws.moveUnfinishedToBacklog}
                  onFocusAdjacent={handleFocusAdjacent}
                  slashMenu={slashMenu}
                  onOpenSlashMenu={handleOpenSlashMenu}
                  onCloseSlashMenu={handleCloseSlashMenu}
                  onSlashKeyDown={handleSlashKeyDown}
                  onNotify={(msg) => ws.showToast(msg, false)}
                  onOpenCompleted={() => {
                    ws.setSplitTomorrow(false);
                    setActiveView('completed');
                  }}
                  onOpenBacklog={() => {
                    ws.setSplitTomorrow(false);
                    setActiveView('backlog');
                  }}
                  onOpenToday={() => {
                    ws.setSplitTomorrow(false);
                    setActiveView('page');
                    ws.openOrCreateDailyPage(ws.todayKey);
                  }}
                />
              </div>
            )
          )}
        </main>
      </div>

      {slashMenu && (
        <SlashMenu
          menu={slashMenu}
          activeIndex={slashActiveIndex}
          onSelect={handleSelectSlashCommand}
          onHoverIndex={setSlashActiveIndex}
          onClose={handleCloseSlashMenu}
        />
      )}

      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        pages={ws.pages}
        blocks={ws.blocks}
        todayKey={ws.todayKey}
        onSelectPage={(pageId) => {
          ws.setSplitTomorrow(false);
          if (pageId === ws.backlogPageId) {
            setActiveView('backlog');
          } else {
            setActiveView('page');
            ws.setActivePageId(pageId);
          }
        }}
        onJumpToBlock={(pageId, blockId) => {
          ws.setSplitTomorrow(false);
          if (pageId === ws.backlogPageId) {
            setActiveView('backlog');
          } else {
            setActiveView('page');
            ws.jumpToBlock(pageId, blockId);
          }
        }}
      />

      <ResetModal
        open={resetModalOpen}
        todayTaskCount={
          ws.todayPage
            ? ws.blocks.filter((b) => b.pageId === ws.todayPage!.id).length
            : 0
        }
        totalTaskCount={ws.blocks.filter((b) => b.type === 'todo').length}
        onClose={() => setResetModalOpen(false)}
        onClearToday={ws.clearTodayTasks}
        onResetAll={ws.startFreshWorkspace}
      />

      <MidnightReviewModal
        open={Boolean(ws.pendingReview && ws.reviewTasks.length > 0)}
        mode={ws.pendingReview?.mode ?? 'midnight'}
        sourceDateLabel={
          ws.pendingReview
            ? `${formatDailyTitle(ws.pendingReview.fromDateKey, ws.todayKey)} · ${formatMonthDay(
                ws.pendingReview.fromDateKey
              )}`
            : ''
        }
        targetLabel={ws.pendingReview?.targetLabel ?? 'Today'}
        tasks={ws.reviewTasks}
        onApplyChoices={ws.applyReviewChoices}
        onPushAllToBacklog={ws.pushAllReviewToBacklog}
        onPushAllToTarget={ws.pushAllReviewToTarget}
        onClose={ws.dismissReview}
      />

      <PriorityPromptModal
        task={ws.priorityPromptBlock}
        onConfirm={() => ws.answerPriorityPrompt(true)}
        onDecline={() => ws.answerPriorityPrompt(false)}
      />

      <StreakBlazeCelebration
        celebration={ws.streakCelebration}
        onDone={ws.dismissStreakCelebration}
      />

      <ReminderBanner
        visible={ws.reminderVisible}
        reminder={ws.reminder}
        loading={ws.reminderLoading}
        error={ws.reminderError}
        onRefresh={() => void ws.triggerReminder(true)}
        onDismiss={() => ws.setReminderVisible(false)}
      />

      <TimerBar
        timer={ws.activeTimer}
        onTogglePause={ws.toggleTimerPause}
        onReset={ws.resetTimer}
        onStop={ws.stopTimer}
      />

      <Toast
        toast={ws.toast}
        canUndo={ws.canUndo}
        onUndo={ws.undo}
        onDismiss={ws.dismissToast}
      />
    </div>
  );
}
