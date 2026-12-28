import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Clock,
  FileText,
  Image as ImageIcon,
  Plus,
  Smile,
  Upload,
  X,
} from 'lucide-react';
import {
  ActiveDropTarget,
  Block,
  BlockType,
  CalloutTone,
  CoverPreset,
  DailyQuote,
  DropPosition,
  Page,
  PageIconName,
  PageViewMode,
  SlashMenuState,
} from '../types';
import {
  formatDailySubtitle,
  formatDailyTitle,
  isPastDate,
} from '../utils/dates';
import { compressCoverImage } from '../utils/coverImage';
import { computePageStats, getChildren } from '../utils/tree';
import {
  COVER_PRESETS,
  getCoverClass,
  PAGE_ICON_OPTIONS,
  PageIcon,
} from './Icons';
import { BlockItem } from './BlockItem';
import { DailyQuoteBanner } from './DailyQuoteBanner';
import { HourlyTimeline } from './HourlyTimeline';

interface PageViewProps {
  page: Page;
  todayKey: string;
  tomorrowKey: string;
  todayPageId: string | null;
  tomorrowPageId: string | null;
  allBlocks: Block[];
  compact?: boolean;
  dailyQuote?: DailyQuote | null;
  quoteLoading?: boolean;
  quoteError?: string | null;
  onRefreshQuote?: () => void;
  activeTimerBlockId: string | null;
  onStartTimer: (block: Block) => void;
  focusBlockId: string | null;
  highlightBlockId: string | null;
  onClearFocus: () => void;
  draggingBlockId: string | null;
  dropTarget: ActiveDropTarget;
  onDragStartBlock: (blockId: string) => void;
  onDragEndBlock: () => void;
  onHoverDropTarget: (target: ActiveDropTarget) => void;
  onDropBlock: (
    sourceId: string,
    targetPageId: string,
    targetBlockId: string | null,
    position: DropPosition | 'end'
  ) => void;
  onUpdatePageTitle: (title: string) => void;
  onSetCover: (cover: CoverPreset | null) => void;
  onSetCoverImage: (coverImage: string | null) => void;
  onSetIcon: (icon: PageIconName | null) => void;
  onUpdateContent: (blockId: string, content: string) => void;
  onUpdateSchedule: (
    blockId: string,
    startTime: string | null,
    endTime: string | null
  ) => void;
  onAddScheduledTask: (
    pageId: string,
    content: string,
    startTime: string,
    endTime: string
  ) => void;
  onToggleCheck: (blockId: string) => void;
  onToggleCollapse: (blockId: string) => void;
  onConvertType: (blockId: string, type: BlockType, nextContent?: string) => void;
  onSetCalloutTone: (blockId: string, tone: CalloutTone) => void;
  onAddAfter: (
    pageId: string,
    afterBlockId: string | null,
    type?: BlockType,
    content?: string,
    explicitParentId?: string | null
  ) => Block;
  onDelete: (blockId: string, silent?: boolean) => void;
  onDuplicate: (blockId: string) => void;
  onIndent: (blockId: string) => void;
  onOutdent: (blockId: string) => void;
  onReorderByDelta: (blockId: string, delta: -1 | 1) => void;
  onMoveToPage: (blockId: string, targetPageId: string) => void;
  backlogPageId?: string | null;
  onMoveToBacklog?: (blockId: string) => void;
  onMoveUnfinishedToTomorrow: (pageId: string) => void;
  onFocusAdjacent: (blockId: string, direction: 'prev' | 'next') => void;
  slashMenu: SlashMenuState | null;
  onOpenSlashMenu: (state: SlashMenuState) => void;
  onCloseSlashMenu: () => void;
  onSlashKeyDown: (e: React.KeyboardEvent) => boolean;
}

export function PageView({
  page,
  todayKey,
  tomorrowKey,
  todayPageId,
  tomorrowPageId,
  allBlocks,
  compact = false,
  dailyQuote = null,
  quoteLoading = false,
  quoteError = null,
  onRefreshQuote,
  activeTimerBlockId,
  onStartTimer,
  focusBlockId,
  highlightBlockId,
  onClearFocus,
  draggingBlockId,
  dropTarget,
  onDragStartBlock,
  onDragEndBlock,
  onHoverDropTarget,
  onDropBlock,
  onUpdatePageTitle,
  onSetCover,
  onSetCoverImage,
  onSetIcon,
  onUpdateContent,
  onUpdateSchedule,
  onAddScheduledTask,
  onToggleCheck,
  onToggleCollapse,
  onConvertType,
  onSetCalloutTone,
  onAddAfter,
  onDelete,
  onDuplicate,
  onIndent,
  onOutdent,
  onReorderByDelta,
  onMoveToPage,
  backlogPageId = null,
  onMoveToBacklog,
  onMoveUnfinishedToTomorrow,
  onFocusAdjacent,
  slashMenu,
  onOpenSlashMenu,
  onCloseSlashMenu,
  onSlashKeyDown,
}: PageViewProps) {
  const [viewMode, setViewMode] = useState<PageViewMode>('document');
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const coverPickerRef = useRef<HTMLDivElement>(null);
  const iconPickerRef = useRef<HTMLDivElement>(null);
  const coverFileInputRef = useRef<HTMLInputElement>(null);

  const hasCover = Boolean(page.cover || page.coverImage);

  const handleCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCoverError(null);
    setCoverUploading(true);
    try {
      const dataUrl = await compressCoverImage(file);
      onSetCoverImage(dataUrl);
      setCoverPickerOpen(false);
    } catch (err) {
      setCoverError(err instanceof Error ? err.message : 'Could not use that image.');
    } finally {
      setCoverUploading(false);
    }
  };

  // Reset hourly view back to document if switching onto a custom non-daily page
  useEffect(() => {
    if (page.kind !== 'daily' && viewMode === 'hourly') {
      setViewMode('document');
    }
  }, [page.id, page.kind, viewMode]);

  useEffect(() => {
    if (!coverPickerOpen && !iconPickerOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        coverPickerOpen &&
        coverPickerRef.current &&
        !coverPickerRef.current.contains(e.target as Node)
      ) {
        setCoverPickerOpen(false);
      }
      if (
        iconPickerOpen &&
        iconPickerRef.current &&
        !iconPickerRef.current.contains(e.target as Node)
      ) {
        setIconPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [coverPickerOpen, iconPickerOpen]);

  const rootBlocks = getChildren(allBlocks, page.id, null);
  const stats = computePageStats(allBlocks, page.id);
  const unfinishedCount = stats.totalTodos - stats.completedTodos;

  const isDaily = page.kind === 'daily' && Boolean(page.dateKey);
  const isTodayPage = isDaily && page.dateKey === todayKey;
  const isTomorrowPage = isDaily && page.dateKey === tomorrowKey;
  const isPastDaily = isDaily && isPastDate(page.dateKey!, todayKey);

  const displayTitle = isDaily
    ? formatDailyTitle(page.dateKey!, todayKey)
    : page.title;

  const isPageDropTarget =
    dropTarget?.kind === 'page' && dropTarget.pageId === page.id;

  const handleCanvasDragOver = (e: React.DragEvent) => {
    if (!draggingBlockId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    onHoverDropTarget({ kind: 'page', pageId: page.id });
  };

  const handleCanvasDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const sourceId =
      draggingBlockId ||
      e.dataTransfer.getData('application/x-daystack-block') ||
      e.dataTransfer.getData('text/plain');
    if (!sourceId) {
      onDragEndBlock();
      return;
    }
    onDropBlock(sourceId, page.id, null, 'end');
    onDragEndBlock();
  };

  const handleBottomCanvasClick = () => {
    const last = rootBlocks[rootBlocks.length - 1];
    if (last && last.content === '' && last.type !== 'divider') {
      return;
    }
    onAddAfter(page.id, last ? last.id : null, 'todo', '');
  };

  const completionPercent =
    stats.totalTodos > 0
      ? Math.round((stats.completedTodos / stats.totalTodos) * 100)
      : 0;

  return (
    <div
      className="h-full overflow-y-auto transition-colors duration-150"
      style={{
        backgroundColor: isPageDropTarget ? 'var(--accent-soft)' : 'var(--canvas)',
      }}
      onDragOver={handleCanvasDragOver}
      onDrop={handleCanvasDrop}
    >
      {/* Hidden file input shared by both Add cover and Change cover pickers */}
      <input
        ref={coverFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleCoverFileChange(e);
        }}
      />

      {/* Optional adaptive cover (preset gradient or custom photo) */}
      {hasCover && (
        <div
          className={`group/cover relative w-full overflow-hidden ${
            compact ? 'h-24' : 'h-32 sm:h-40'
          } ${page.coverImage ? '' : getCoverClass(page.cover)}`}
          style={{ borderBottom: '1px solid var(--hairline)' }}
        >
          {page.coverImage && (
            <>
              <img
                src={page.coverImage}
                alt=""
                className="w-full h-full object-cover object-center select-none"
                draggable={false}
              />
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to top, rgba(7,6,10,0.45) 0%, rgba(7,6,10,0) 55%)',
                }}
              />
            </>
          )}
          <div ref={coverPickerRef}>
            <div className="absolute right-4 bottom-3 flex items-center gap-1.5 opacity-85 hover:opacity-100 group-hover/cover:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
              <button
                type="button"
                onClick={() => {
                  setCoverError(null);
                  setCoverPickerOpen((v) => !v);
                }}
                className="px-2.5 py-1 rounded-md text-[12px] backdrop-blur-sm transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--hairline-strong)',
                  color: 'var(--ink-strong)',
                }}
              >
                Change cover
              </button>
              <button
                type="button"
                onClick={() => {
                  onSetCover(null);
                  setCoverError(null);
                  setCoverPickerOpen(false);
                }}
                aria-label="Remove cover"
                className="p-1 rounded-md backdrop-blur-sm transition-colors"
                style={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--hairline-strong)',
                  color: 'var(--ink-secondary)',
                }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {coverPickerOpen && (
              <div
                className="absolute right-4 bottom-11 z-30 w-[252px] rounded-lg popover-surface p-3 animate-popover"
              >
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                  Covers
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onSetCover(null);
                    setCoverError(null);
                    setCoverPickerOpen(false);
                  }}
                  className="text-[11px] hover:underline"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Remove
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {COVER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onSetCover(preset.id);
                      setCoverError(null);
                      setCoverPickerOpen(false);
                    }}
                    className={`h-11 rounded-md ${preset.className} transition-transform hover:scale-[1.03]`}
                    style={{
                      border:
                        !page.coverImage && page.cover === preset.id
                          ? '2px solid var(--accent)'
                          : '1px solid var(--hairline-strong)',
                    }}
                    title={preset.label}
                    aria-label={`${preset.label} cover`}
                  />
                ))}
              </div>
              <div className="mt-2.5 pt-2.5" style={{ borderTop: '1px solid var(--hairline)' }}>
                <button
                  type="button"
                  disabled={coverUploading}
                  onClick={() => coverFileInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    border: '1px solid var(--hairline-strong)',
                    color: 'var(--ink-strong)',
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{coverUploading ? 'Preparing photo…' : 'Upload photo'}</span>
                </button>
                {coverError && (
                  <p className="mt-1.5 text-[11px]" style={{ color: 'var(--rose-ink)' }}>
                    {coverError}
                  </p>
                )}
              </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Document measure */}
      <div
        className={`mx-auto w-full ${
          compact
            ? 'max-w-[680px] px-5 sm:px-7 pt-6 pb-32'
            : 'max-w-[800px] px-5 sm:px-10 md:px-12 pt-8 pb-36'
        }`}
      >
        <div className="group/header">
          {/* Hover controls above title */}
          <div className="flex items-center gap-1.5 mb-2 min-h-[24px] opacity-80 hover:opacity-100 group-hover/header:opacity-100 transition-opacity duration-150">
            <div className="relative" ref={iconPickerRef}>
              <button
                type="button"
                onClick={() => setIconPickerOpen((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[12px] transition-colors whitespace-nowrap hover:bg-black/5 dark:hover:bg-white/10"
                style={{ color: 'var(--ink-muted)' }}
              >
                <Smile className="w-3.5 h-3.5" />
                {page.icon ? 'Change icon' : 'Add icon'}
              </button>

              {iconPickerOpen && (
                <div className="absolute left-0 top-7 z-30 w-[236px] rounded-lg popover-surface p-3 animate-popover">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                      Page icon
                    </span>
                    {page.icon && (
                      <button
                        type="button"
                        onClick={() => {
                          onSetIcon(null);
                          setIconPickerOpen(false);
                        }}
                        className="text-[11px]"
                        style={{ color: 'var(--ink-secondary)' }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {PAGE_ICON_OPTIONS.map((opt) => (
                      <button
                        key={opt.name}
                        type="button"
                        title={opt.label}
                        aria-label={`${opt.label} icon`}
                        onClick={() => {
                          onSetIcon(opt.name);
                          setIconPickerOpen(false);
                        }}
                        className="w-8 h-8 rounded-md flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                        style={{
                          backgroundColor:
                            page.icon === opt.name ? 'var(--accent-soft)' : 'transparent',
                          color:
                            page.icon === opt.name ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                        }}
                      >
                        <PageIcon name={opt.name} className="w-4 h-4" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {!hasCover && (
              <div className="relative" ref={coverPickerRef}>
                <button
                  type="button"
                  onClick={() => {
                    setCoverError(null);
                    setCoverPickerOpen((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[12px] transition-colors whitespace-nowrap hover:bg-black/5 dark:hover:bg-white/10"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Add cover
                </button>

                {coverPickerOpen && (
                  <div className="absolute left-0 top-7 z-30 w-[252px] rounded-lg popover-surface p-3 animate-popover">
                    <div className="text-[11px] font-medium mb-2" style={{ color: 'var(--ink-secondary)' }}>
                      Covers
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {COVER_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            onSetCover(preset.id);
                            setCoverError(null);
                            setCoverPickerOpen(false);
                          }}
                          className={`h-11 rounded-md ${preset.className} transition-transform hover:scale-[1.03]`}
                          style={{ border: '1px solid var(--hairline-strong)' }}
                          title={preset.label}
                          aria-label={`${preset.label} cover`}
                        />
                      ))}
                    </div>
                    <div className="mt-2.5 pt-2.5" style={{ borderTop: '1px solid var(--hairline)' }}>
                      <button
                        type="button"
                        disabled={coverUploading}
                        onClick={() => coverFileInputRef.current?.click()}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-60"
                        style={{
                          backgroundColor: 'var(--surface-subtle)',
                          border: '1px solid var(--hairline-strong)',
                          color: 'var(--ink-strong)',
                        }}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{coverUploading ? 'Preparing photo…' : 'Upload photo'}</span>
                      </button>
                      {coverError && (
                        <p className="mt-1.5 text-[11px]" style={{ color: 'var(--rose-ink)' }}>
                          {coverError}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Page title row */}
          <div className="flex items-center gap-3 pl-10">
            {page.icon && (
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--hairline)',
                  color: page.icon === 'sun' ? 'var(--saffron)' : page.icon === 'moon' ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                }}
              >
                <PageIcon name={page.icon} className="w-5 h-5" />
              </div>
            )}
            {isDaily ? (
              <h1
                className={`font-display font-bold tracking-[-0.025em] ${
                  compact ? 'text-[28px]' : 'text-[34px] sm:text-[38px]'
                } leading-[1.15]`}
                style={{ color: 'var(--ink-strong)' }}
              >
                {displayTitle}
              </h1>
            ) : (
              <input
                type="text"
                value={page.title}
                onChange={(e) => onUpdatePageTitle(e.target.value)}
                placeholder="Untitled"
                className={`w-full font-display font-bold tracking-[-0.025em] bg-transparent border-0 outline-none focus-visible:outline-none p-0 placeholder:text-[var(--ink-muted)] ${
                  compact ? 'text-[28px]' : 'text-[34px] sm:text-[38px]'
                } leading-[1.15]`}
                style={{ color: 'var(--ink-strong)' }}
              />
            )}
          </div>

          {/* Quiet unboxed metadata + Document/Hourly toggle + bulk move button */}
          <div
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mt-3 pl-10 pb-4"
            style={{ borderBottom: '1px solid var(--hairline)' }}
          >
            <div
              className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]"
              style={{ color: 'var(--ink-secondary)' }}
            >
              {isDaily && page.dateKey && (
                <>
                  <span>{formatDailySubtitle(page.dateKey)}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span className="font-mono-tabular">
                {stats.totalTodos === 0
                  ? 'No tasks yet'
                  : `${stats.completedTodos} of ${stats.totalTodos} done`}
              </span>
              {stats.scheduledTodos > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular" style={{ color: 'var(--accent-ink)' }}>
                    {stats.scheduledTodos} timed
                  </span>
                </>
              )}
              {stats.carriedOver > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular" style={{ color: 'var(--saffron)' }}>
                    {stats.carriedOver} carried over
                  </span>
                </>
              )}
              {isPastDaily && stats.totalTodos > 0 && unfinishedCount === 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span style={{ color: 'var(--emerald-ink)' }}>All complete</span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isDaily && (
                <div
                  className="inline-flex items-center p-0.5 rounded-md border"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    borderColor: 'var(--hairline)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('document')}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11.5px] font-medium transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: viewMode === 'document' ? 'var(--surface)' : 'transparent',
                      color: viewMode === 'document' ? 'var(--ink-strong)' : 'var(--ink-secondary)',
                      boxShadow: viewMode === 'document' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                    }}
                  >
                    <FileText className="w-3 h-3" />
                    <span>Notes</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('hourly')}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11.5px] font-medium transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: viewMode === 'hourly' ? 'var(--surface)' : 'transparent',
                      color: viewMode === 'hourly' ? 'var(--ink-strong)' : 'var(--ink-secondary)',
                      boxShadow: viewMode === 'hourly' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                    }}
                  >
                    <Clock className="w-3 h-3" />
                    <span>Hourly</span>
                  </button>
                </div>
              )}

              {isTodayPage && unfinishedCount > 0 && (
                <button
                  type="button"
                  onClick={() => onMoveUnfinishedToTomorrow(page.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    border: '1px solid var(--hairline)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <span>Move to Tomorrow</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Hairline progress indicator */}
          {stats.totalTodos > 0 && (
            <div className="ml-10 h-[2px] overflow-hidden" style={{ backgroundColor: 'var(--hairline)' }}>
              <div
                className="h-full transition-[width] duration-300 ease-out"
                style={{ width: `${completionPercent}%`, backgroundColor: 'var(--accent)' }}
              />
            </div>
          )}
        </div>

        {/* Daily Swami Vivekananda Quote Banner on Today's page */}
        {isTodayPage && onRefreshQuote && (
          <DailyQuoteBanner
            quote={dailyQuote}
            loading={quoteLoading}
            error={quoteError}
            onRefresh={onRefreshQuote}
          />
        )}

        {/* Hourly Schedule View OR Notion Block Document */}
        {isDaily && viewMode === 'hourly' ? (
          <HourlyTimeline
            pageId={page.id}
            isTodayPage={isTodayPage}
            blocks={allBlocks}
            activeTimerBlockId={activeTimerBlockId}
            onToggleCheck={onToggleCheck}
            onUpdateSchedule={onUpdateSchedule}
            onUpdateContent={onUpdateContent}
            onAddScheduledTask={onAddScheduledTask}
            onDeleteBlock={(id) => onDelete(id)}
            onStartTimer={onStartTimer}
          />
        ) : (
          <>
            <div className="mt-5 space-y-0.5">
              {rootBlocks.length === 0 ? (
                <div className="pl-10 py-10">
                  <p className="text-[14px]" style={{ color: 'var(--ink-secondary)' }}>
                    {isTomorrowPage
                      ? 'Stack tomorrow’s priorities here, or drag tasks over from Today.'
                      : isPastDaily
                      ? 'No completed items recorded for this day.'
                      : 'This page is empty. Start writing or type / for block commands.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => onAddAfter(page.id, null, 'todo', '')}
                    className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      border: '1px solid var(--hairline)',
                      color: 'var(--ink-strong)',
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add first task
                  </button>
                </div>
              ) : (
                rootBlocks.map((block) => (
                  <BlockItem
                    key={block.id}
                    block={block}
                    allBlocks={allBlocks}
                    depth={0}
                    pageId={page.id}
                    todayPageId={todayPageId}
                    tomorrowPageId={tomorrowPageId}
                    backlogPageId={backlogPageId}
                    isTodayPage={isTodayPage}
                    isTomorrowPage={isTomorrowPage}
                    focusBlockId={focusBlockId}
                    highlightBlockId={highlightBlockId}
                    onClearFocus={onClearFocus}
                    draggingBlockId={draggingBlockId}
                    dropTarget={dropTarget}
                    onDragStartBlock={onDragStartBlock}
                    onDragEndBlock={onDragEndBlock}
                    onHoverDropTarget={onHoverDropTarget}
                    onDropBlock={onDropBlock}
                    onUpdateContent={onUpdateContent}
                    onUpdateSchedule={onUpdateSchedule}
                    onStartTimer={onStartTimer}
                    onToggleCheck={onToggleCheck}
                    onToggleCollapse={onToggleCollapse}
                    onConvertType={onConvertType}
                    onSetCalloutTone={onSetCalloutTone}
                    onAddAfter={onAddAfter}
                    onDelete={onDelete}
                    onDuplicate={onDuplicate}
                    onIndent={onIndent}
                    onOutdent={onOutdent}
                    onReorderByDelta={onReorderByDelta}
                    onMoveToPage={onMoveToPage}
                    onMoveToBacklog={onMoveToBacklog}
                    onFocusAdjacent={onFocusAdjacent}
                    slashMenu={slashMenu}
                    onOpenSlashMenu={onOpenSlashMenu}
                    onCloseSlashMenu={onCloseSlashMenu}
                    onSlashKeyDown={onSlashKeyDown}
                  />
                ))
              )}
            </div>

            {rootBlocks.length > 0 && (
              <div className="pl-10 mt-2">
                <button
                  type="button"
                  onClick={handleBottomCanvasClick}
                  className="w-full flex items-center gap-2 py-2 text-left text-[13.5px] transition-colors rounded-md hover:opacity-80"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add task</span>
                </button>
                <div
                  onClick={handleBottomCanvasClick}
                  className="h-24 w-full cursor-text rounded-md transition-colors"
                  style={{
                    border: isPageDropTarget ? '1px dashed var(--accent)' : 'none',
                    backgroundColor: isPageDropTarget ? 'var(--accent-soft)' : 'transparent',
                  }}
                  aria-hidden="true"
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
