import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronRight,
  Clock,
  Copy,
  GripVertical,
  Inbox,
  Indent,
  Info,
  Outdent,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ActiveDropTarget,
  Block,
  BlockType,
  CalloutTone,
  DropPosition,
  SlashMenuState,
} from '../types';
import {
  formatMonthDay,
  formatTime12h,
  formatTimeRange,
  minutesToTimeStr,
  parseTimeToMinutes,
} from '../utils/dates';
import { getChildTodoProgress, getChildren, getBlockLabel } from '../utils/tree';
import { CALLOUT_TONES, getCalloutToneStyle } from './Icons';
import { SLASH_COMMANDS } from './SlashMenu';
import TimeWheel from './TimeWheel';
import SlideCommit from './SlideCommit';

export interface BlockItemProps {
  block: Block;
  allBlocks: Block[];
  depth: number;
  pageId: string;
  todayPageId: string | null;
  tomorrowPageId: string | null;
  backlogPageId?: string | null;
  isTodayPage: boolean;
  isTomorrowPage: boolean;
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
    position: DropPosition
  ) => void;
  onUpdateContent: (blockId: string, content: string) => void;
  onUpdateSchedule: (
    blockId: string,
    startTime: string | null,
    endTime: string | null
  ) => void;
  onStartTimer: (block: Block) => void;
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
  onMoveToBacklog?: (blockId: string) => void;
  onFocusAdjacent: (blockId: string, direction: 'prev' | 'next') => void;
  slashMenu: SlashMenuState | null;
  onOpenSlashMenu: (state: SlashMenuState) => void;
  onCloseSlashMenu: () => void;
  onSlashKeyDown: (e: React.KeyboardEvent) => boolean;
}

const MAX_INDENT_VISUAL = 5;

function getPlaceholder(type: BlockType): string {
  switch (type) {
    case 'h1':
      return 'Heading 1';
    case 'h2':
      return 'Heading 2';
    case 'h3':
      return 'Heading 3';
    case 'todo':
      return 'To-do';
    case 'toggle':
      return 'Toggle';
    case 'callout':
      return 'Callout note...';
    case 'quote':
      return 'Write a quote...';
    case 'bullet':
      return 'List item';
    default:
      return "Type '/' for commands";
  }
}

export function BlockItem(props: BlockItemProps) {
  const {
    block,
    allBlocks,
    depth,
    pageId,
    todayPageId,
    tomorrowPageId,
    backlogPageId,
    isTodayPage,
    isTomorrowPage,
    focusBlockId,
    highlightBlockId,
    onClearFocus,
    draggingBlockId,
    dropTarget,
    onDragStartBlock,
    onDragEndBlock,
    onHoverDropTarget,
    onDropBlock,
    onUpdateContent,
    onUpdateSchedule,
    onStartTimer,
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
    onMoveToBacklog,
    onFocusAdjacent,
    slashMenu,
    onOpenSlashMenu,
    onCloseSlashMenu,
    onSlashKeyDown,
  } = props;

  const rowRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const timePopoverRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [turnIntoOpen, setTurnIntoOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [dragArmed, setDragArmed] = useState(false);
  const [draftStart, setDraftStart] = useState(block.startTime || '08:00');
  const [draftEnd, setDraftEnd] = useState(block.endTime || '09:00');
  const [timeField, setTimeField] = useState<'start' | 'end'>('start');

  useEffect(() => {
    if (timeOpen) {
      setDraftStart(block.startTime || '08:00');
      setDraftEnd(block.endTime || '09:00');
      setTimeField('start');
    }
  }, [timeOpen, block.startTime, block.endTime]);

  const children = getChildren(allBlocks, pageId, block.id);
  const hasChildren = children.length > 0;
  const childProgress =
    block.type === 'toggle' && hasChildren
      ? getChildTodoProgress(allBlocks, block.id)
      : null;

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${el.scrollHeight}px`;
  }, [block.content, block.type]);

  useEffect(() => {
    const handleResize = () => {
      const el = textareaRef.current;
      if (!el) return;
      el.style.height = '0px';
      el.style.height = `${el.scrollHeight}px`;
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (focusBlockId === block.id && textareaRef.current) {
      const el = textareaRef.current;
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len);
      onClearFocus();
    }
  }, [focusBlockId, block.id, onClearFocus]);

  useEffect(() => {
    if (!menuOpen && !timeOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuOpen && menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setTurnIntoOpen(false);
      }
      if (
        timeOpen &&
        timePopoverRef.current &&
        !timePopoverRef.current.contains(e.target as Node)
      ) {
        setTimeOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen, timeOpen]);

  const isSlashActive = slashMenu?.blockId === block.id;
  const isDragging = draggingBlockId === block.id;
  const isDropOnMe =
    dropTarget?.kind === 'block' &&
    dropTarget.blockId === block.id &&
    dropTarget.pageId === pageId;
  const dropPos = isDropOnMe ? dropTarget.position : null;
  const isHighlighted = highlightBlockId === block.id;

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const cursor = e.target.selectionStart ?? val.length;

    if (val === '---' && block.type === 'text') {
      onConvertType(block.id, 'divider', '');
      onAddAfter(pageId, block.id, 'todo', '');
      onCloseSlashMenu();
      return;
    }

    if (block.type === 'text') {
      if (val === '[] ' || val === '[ ] ') {
        onConvertType(block.id, 'todo', '');
        onCloseSlashMenu();
        return;
      }
      if (val === '# ') {
        onConvertType(block.id, 'h1', '');
        onCloseSlashMenu();
        return;
      }
      if (val === '## ') {
        onConvertType(block.id, 'h2', '');
        onCloseSlashMenu();
        return;
      }
      if (val === '### ') {
        onConvertType(block.id, 'h3', '');
        onCloseSlashMenu();
        return;
      }
      if (val === '- ' || val === '* ') {
        onConvertType(block.id, 'bullet', '');
        onCloseSlashMenu();
        return;
      }
      if (val === '> ') {
        onConvertType(block.id, 'toggle', '');
        onCloseSlashMenu();
        return;
      }
      if (val === '" ') {
        onConvertType(block.id, 'quote', '');
        onCloseSlashMenu();
        return;
      }
    }

    onUpdateContent(block.id, val);

    const beforeCursor = val.slice(0, cursor);
    const match = beforeCursor.match(/(?:^|\s)\/([^\s/]*)$/);
    if (match && textareaRef.current) {
      const rect = textareaRef.current.getBoundingClientRect();
      const triggerIndex = cursor - match[1].length - 1;
      onOpenSlashMenu({
        blockId: block.id,
        pageId,
        query: match[1],
        triggerIndex,
        anchorRect: { top: rect.top, left: rect.left, bottom: rect.bottom },
      });
    } else if (isSlashActive) {
      onCloseSlashMenu();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (isSlashActive && onSlashKeyDown(e)) return;

    if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) onOutdent(block.id);
      else onIndent(block.id);
      return;
    }

    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      onReorderByDelta(block.id, e.key === 'ArrowUp' ? -1 : 1);
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const nextType: BlockType =
        block.type === 'todo' || block.type === 'bullet' ? block.type : 'text';
      if (block.type === 'toggle' && !block.collapsed && hasChildren) {
        onAddAfter(pageId, block.id, 'todo', '', block.id);
      } else {
        onAddAfter(pageId, block.id, nextType, '');
      }
      return;
    }

    if (e.key === 'Backspace' && block.content === '') {
      e.preventDefault();
      if (block.type !== 'text' && block.type !== 'todo') {
        onConvertType(block.id, 'text', '');
      } else if (block.parentId) {
        onOutdent(block.id);
      } else {
        onFocusAdjacent(block.id, 'prev');
        onDelete(block.id, true);
      }
      return;
    }

    if (e.key === 'ArrowUp' && !e.shiftKey) {
      const el = textareaRef.current;
      if (el && el.selectionStart === 0 && el.selectionEnd === 0) {
        e.preventDefault();
        onFocusAdjacent(block.id, 'prev');
      }
      return;
    }

    if (e.key === 'ArrowDown' && !e.shiftKey) {
      const el = textareaRef.current;
      if (el && el.selectionStart === el.value.length) {
        e.preventDefault();
        onFocusAdjacent(block.id, 'next');
      }
    }
  };

  const handleDragStart = (e: React.DragEvent) => {
    e.stopPropagation();
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', block.id);
    e.dataTransfer.setData('application/x-daystack-block', block.id);
    onDragStartBlock(block.id);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!draggingBlockId || draggingBlockId === block.id) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';

    const rect = rowRef.current?.getBoundingClientRect();
    if (!rect) return;
    const relY = (e.clientY - rect.top) / Math.max(rect.height, 1);
    const relX = e.clientX - rect.left;

    let position: DropPosition;
    if (block.type !== 'divider' && relX > 52 && relY > 0.25 && relY < 0.78) {
      position = 'inside';
    } else if (relY < 0.5) {
      position = 'before';
    } else {
      position = 'after';
    }

    onHoverDropTarget({ kind: 'block', blockId: block.id, pageId, position });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const sourceId =
      draggingBlockId ||
      e.dataTransfer.getData('application/x-daystack-block') ||
      e.dataTransfer.getData('text/plain');
    if (!sourceId || sourceId === block.id) {
      onDragEndBlock();
      return;
    }
    onDropBlock(sourceId, pageId, block.id, dropPos || 'after');
    onDragEndBlock();
  };

  const handleOpenPlusMenu = () => {
    if (block.type === 'divider') {
      onAddAfter(pageId, block.id, 'todo', '');
      return;
    }
    const created = onAddAfter(
      pageId,
      block.id,
      'text',
      '',
      block.type === 'toggle' && !block.collapsed ? block.id : undefined
    );
    const rect = rowRef.current?.getBoundingClientRect();
    if (rect) {
      onOpenSlashMenu({
        blockId: created.id,
        pageId,
        query: '',
        triggerIndex: 0,
        anchorRect: { top: rect.bottom, left: rect.left + 44, bottom: rect.bottom + 24 },
      });
    }
  };

  const applySchedule = (start: string, end: string) => {
    const s = parseTimeToMinutes(start);
    const e = parseTimeToMinutes(end);
    if (s !== null && e !== null && e <= s) {
      onUpdateSchedule(block.id, start, minutesToTimeStr(Math.min(23 * 60 + 59, s + 60)));
    } else {
      onUpdateSchedule(block.id, start, end);
    }
    setTimeOpen(false);
  };

  const textStyleClass = (() => {
    switch (block.type) {
      case 'h1':
        return 'font-display text-[26px] font-bold tracking-[-0.02em] leading-[1.25]';
      case 'h2':
        return 'font-display text-[20px] font-semibold tracking-[-0.015em] leading-[1.3]';
      case 'h3':
        return 'font-display text-[16px] font-semibold tracking-[-0.01em] leading-[1.35]';
      case 'quote':
        return 'font-quote text-[15.5px] italic leading-[1.6]';
      case 'toggle':
        return 'text-[15px] font-medium leading-[1.55]';
      case 'callout':
        return 'text-[14.5px] leading-[1.6]';
      case 'todo':
        return 'text-[15px] leading-[1.55]';
      default:
        return 'text-[15px] leading-[1.6]';
    }
  })();

  const textColor = (() => {
    if (block.type === 'todo' && block.checked) return 'var(--ink-secondary)';
    if (block.type === 'h1' || block.type === 'h2') return 'var(--ink-strong)';
    if (block.type === 'quote') return 'var(--ink-secondary)';
    return 'var(--ink)';
  })();

  const spacingClass = (() => {
    switch (block.type) {
      case 'h1':
        return 'pt-5 pb-1';
      case 'h2':
        return 'pt-4 pb-0.5';
      case 'h3':
        return 'pt-2.5 pb-0.5';
      case 'divider':
        return 'py-2';
      case 'callout':
      case 'quote':
        return 'py-1';
      default:
        return 'py-[3px]';
    }
  })();

  const calloutStyle = getCalloutToneStyle(block.calloutTone);
  const clampedIndent = Math.min(depth, MAX_INDENT_VISUAL) * 24;

  return (
    <div style={{ marginLeft: depth > 0 ? clampedIndent : 0 }}>
      <div
        ref={rowRef}
        draggable={dragArmed}
        onDragStart={handleDragStart}
        onDragEnd={() => {
          setDragArmed(false);
          onDragEndBlock();
        }}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className={`group/block relative flex items-start rounded-md transition-opacity duration-150 ${spacingClass} ${
          isDragging ? 'opacity-35' : 'opacity-100'
        } ${isHighlighted ? 'animate-block-highlight' : ''}`}
        style={{
          boxShadow: dropPos === 'inside' ? 'inset 0 0 0 1px var(--accent)' : 'none',
          backgroundColor: dropPos === 'inside' ? 'var(--accent-soft)' : undefined,
        }}
      >
        {dropPos === 'before' && (
          <div
            className="pointer-events-none absolute -top-[1px] left-10 right-0 h-[2px] rounded-full z-20"
            style={{ backgroundColor: 'var(--accent)' }}
          />
        )}
        {dropPos === 'after' && (
          <div
            className="pointer-events-none absolute -bottom-[1px] left-10 right-0 h-[2px] rounded-full z-20"
            style={{ backgroundColor: 'var(--accent)' }}
          />
        )}

        {/* Left Notion gutter (+ and drag handle) */}
        <div
          className={`flex items-center gap-0.5 pr-1.5 shrink-0 select-none transition-opacity duration-150 ${
            menuOpen ? 'opacity-100' : 'opacity-0 group-hover/block:opacity-100 focus-within:opacity-100'
          } ${
            block.type === 'h1'
              ? 'mt-1.5'
              : block.type === 'h2'
              ? 'mt-0.5'
              : block.type === 'divider'
              ? 'mt-0'
              : block.type === 'callout'
              ? 'mt-2.5'
              : 'mt-[3px]'
          }`}
        >
          <button
            type="button"
            tabIndex={-1}
            onClick={handleOpenPlusMenu}
            title="Add block below"
            aria-label="Add block below"
            className="w-5 h-5 rounded flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--ink-muted)' }}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={() => setDragArmed(true)}
            onMouseUp={() => setDragArmed(false)}
            onMouseLeave={() => {
              if (!isDragging) setDragArmed(false);
            }}
            onClick={() => {
              setMenuOpen((v) => !v);
              setTurnIntoOpen(false);
            }}
            title="Drag to move · Click for options"
            aria-label="Block options and drag handle"
            className="w-4 h-5 rounded flex items-center justify-center cursor-grab active:cursor-grabbing transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--ink-muted)' }}
          >
            <GripVertical className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Block body */}
        <div className="flex-1 min-w-0">
          {block.type === 'divider' ? (
            <div className="py-2">
              <div className="h-px w-full" style={{ backgroundColor: 'var(--hairline-strong)' }} />
            </div>
          ) : block.type === 'callout' ? (
            <div
              className={`flex items-start gap-3 px-4 py-3 rounded-lg border ${calloutStyle.surface} ${calloutStyle.border}`}
            >
              <Info className={`w-4 h-4 mt-[3px] shrink-0 ${calloutStyle.iconColor}`} />
              <textarea
                ref={textareaRef}
                rows={1}
                value={block.content}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                placeholder={getPlaceholder(block.type)}
                style={{ color: textColor }}
                className={`w-full resize-none bg-transparent border-0 outline-none focus-visible:outline-none p-0 placeholder:text-[var(--ink-muted)] ${textStyleClass}`}
              />
            </div>
          ) : block.type === 'quote' ? (
            <div
              className="px-4 py-2.5 rounded-lg border"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                borderColor: 'var(--hairline)',
              }}
            >
              <textarea
                ref={textareaRef}
                rows={1}
                value={block.content}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                placeholder={getPlaceholder(block.type)}
                style={{ color: textColor }}
                className={`w-full resize-none bg-transparent border-0 outline-none focus-visible:outline-none p-0 placeholder:text-[var(--ink-muted)] ${textStyleClass}`}
              />
            </div>
          ) : (
            <div className="flex items-start gap-2.5 min-w-0">
              {block.type === 'toggle' && (
                <button
                  type="button"
                  aria-expanded={!block.collapsed}
                  aria-label={block.collapsed ? 'Expand toggle' : 'Collapse toggle'}
                  onClick={() => onToggleCollapse(block.id)}
                  className="mt-[3px] w-5 h-5 -ml-0.5 rounded shrink-0 flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  <ChevronRight
                    className={`w-4 h-4 transition-transform duration-150 ${
                      block.collapsed ? 'rotate-0' : 'rotate-90'
                    }`}
                  />
                </button>
              )}

              {block.type === 'bullet' && (
                <span
                  aria-hidden="true"
                  className="mt-[10px] w-1.5 h-1.5 rounded-full shrink-0 ml-1"
                  style={{ backgroundColor: 'var(--ink-secondary)' }}
                />
              )}

              {/* Editable textarea + quiet unboxed inline metadata */}
              <div className="flex-1 min-w-0">
                <div
                  className={`flex gap-2 ${
                    block.type === 'todo'
                      ? 'flex-wrap sm:flex-nowrap items-start sm:items-center'
                      : 'items-start'
                  }`}
                >
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={block.content}
                    onChange={handleChange}
                    onKeyDown={handleKeyDown}
                    placeholder={getPlaceholder(block.type)}
                    style={{ color: textColor }}
                    className={`${
                      block.type === 'todo' ? 'flex-1 min-w-[160px]' : 'w-full'
                    } resize-none bg-transparent border-0 outline-none focus-visible:outline-none p-0 placeholder:text-[var(--ink-muted)] ${textStyleClass}`}
                  />

                  {/* Subtle right-side actions & SlideCommit completion bar for todos */}
                  {block.type === 'todo' && (
                    <div className="relative flex items-center gap-1.5 shrink-0 ml-auto">
                      <div
                        className={`flex items-center gap-0.5 transition-opacity duration-150 ${
                          timeOpen
                            ? 'opacity-100'
                            : 'opacity-70 sm:opacity-0 sm:group-hover/block:opacity-100 focus-within:opacity-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setTimeOpen((v) => !v)}
                          title="Set hourly time block"
                          aria-label="Set hourly time block"
                          className="w-6 h-6 rounded flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                          style={{ color: block.startTime ? 'var(--accent-ink)' : 'var(--ink-muted)' }}
                        >
                          <Clock className="w-3.5 h-3.5" />
                        </button>

                        {!block.checked && (
                          <button
                            type="button"
                            onClick={() => onStartTimer(block)}
                            title="Start focus timer"
                            aria-label="Start focus timer"
                            className="w-6 h-6 rounded flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                            style={{ color: 'var(--ink-muted)' }}
                          >
                            <Play className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {onMoveToBacklog &&
                          backlogPageId &&
                          pageId !== backlogPageId &&
                          !block.checked &&
                          Boolean(block.carriedFromDate) && (
                            <button
                              type="button"
                              onClick={() => onMoveToBacklog(block.id)}
                              title="Send missed task to Someday Backlog"
                              aria-label="Send to Someday Backlog"
                              className="w-6 h-6 rounded flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                              style={{ color: 'var(--saffron)' }}
                            >
                              <Inbox className="w-3.5 h-3.5" />
                            </button>
                          )}
                      </div>

                      {block.content.trim().length > 0 && (
                        <SlideCommit
                          label="Slide"
                          doneLabel="Done"
                          completed={Boolean(block.checked)}
                          persistDone
                          onConfirm={() => {
                            if (!block.checked) onToggleCheck(block.id);
                          }}
                          onUndo={() => {
                            if (block.checked) onToggleCheck(block.id);
                          }}
                          trackColor="var(--surface-subtle)"
                          handleColor="var(--accent)"
                          handleIconColor="#FFFFFF"
                          labelColor="var(--ink-muted)"
                          successColor="#22c55e"
                          dangerColor="#e5484d"
                          width={104}
                          height={24}
                          radius={12}
                          speed={58}
                          returnBounce={0.32}
                          landingDip={0.03}
                          ariaLabel={
                            block.checked
                              ? `Task completed: ${block.content}. Click or slide left to undo.`
                              : `Slide to complete: ${block.content}`
                          }
                        />
                      )}

                      {timeOpen && (
                        <div
                          ref={timePopoverRef}
                          className="absolute right-0 top-7 z-40 w-[264px] rounded-xl popover-surface p-3 space-y-2.5 animate-popover"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11.5px] font-semibold" style={{ color: 'var(--ink-strong)' }}>
                              Hourly slot
                            </span>
                            <span className="text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                              {formatTime12h(draftStart)} – {formatTime12h(draftEnd)}
                            </span>
                          </div>

                          <div
                            className="grid grid-cols-2 gap-1 p-0.5 rounded-lg border"
                            style={{
                              backgroundColor: 'var(--canvas)',
                              borderColor: 'var(--hairline)',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => setTimeField('start')}
                              className="py-1 rounded-md text-[11.5px] font-medium tabular-nums transition-colors"
                              style={{
                                backgroundColor: timeField === 'start' ? 'var(--accent)' : 'transparent',
                                color: timeField === 'start' ? '#FFFFFF' : 'var(--ink-secondary)',
                              }}
                            >
                              From {formatTime12h(draftStart)}
                            </button>
                            <button
                              type="button"
                              onClick={() => setTimeField('end')}
                              className="py-1 rounded-md text-[11.5px] font-medium tabular-nums transition-colors"
                              style={{
                                backgroundColor: timeField === 'end' ? 'var(--accent)' : 'transparent',
                                color: timeField === 'end' ? '#FFFFFF' : 'var(--ink-secondary)',
                              }}
                            >
                              To {formatTime12h(draftEnd)}
                            </button>
                          </div>

                          <div className="flex justify-center">
                            <TimeWheel
                              key={timeField}
                              value={timeField === 'start' ? draftStart : draftEnd}
                              format="12h"
                              minuteStep={5}
                              visibleRows={3}
                              rowHeight={34}
                              fontSize={18}
                              surfaceColor="var(--surface-subtle)"
                              selectionColor="var(--accent-soft)"
                              inkColor="var(--ink-strong)"
                              ariaLabel={timeField === 'start' ? 'Start time' : 'End time'}
                              onChange={(val) => {
                                if (timeField === 'start') setDraftStart(val);
                                else setDraftEnd(val);
                              }}
                            />
                          </div>

                          <div className="flex items-center gap-1">
                            {[30, 60, 120].map((mins) => (
                              <button
                                key={mins}
                                type="button"
                                onClick={() => {
                                  const s = parseTimeToMinutes(draftStart) ?? 480;
                                  setDraftEnd(minutesToTimeStr(Math.min(23 * 60 + 59, s + mins)));
                                }}
                                className="flex-1 py-0.5 rounded font-mono-tabular text-[11px] hover:bg-black/5 dark:hover:bg-white/10"
                                style={{
                                  border: '1px solid var(--hairline)',
                                  color: 'var(--ink-secondary)',
                                }}
                              >
                                +{mins >= 60 ? `${mins / 60}h` : `${mins}m`}
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center justify-between pt-1">
                            {block.startTime ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateSchedule(block.id, null, null);
                                  setTimeOpen(false);
                                }}
                                className="text-[11.5px]"
                                style={{ color: 'var(--rose-ink)' }}
                              >
                                Clear
                              </button>
                            ) : (
                              <span />
                            )}
                            <button
                              type="button"
                              onClick={() => applySchedule(draftStart, draftEnd)}
                              className="px-2.5 py-1 rounded text-[11.5px] font-medium text-white"
                              style={{ backgroundColor: 'var(--accent)' }}
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Quiet unboxed inline metadata (no pills!) */}
                {((block.type === 'todo' &&
                  (block.startTime || (block.carriedFromDate && !block.checked))) ||
                  (block.type === 'toggle' &&
                    block.collapsed &&
                    childProgress &&
                    childProgress.total > 0)) && (
                  <div
                    className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] mt-0.5 font-mono-tabular"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {block.type === 'todo' && block.startTime && (
                      <button
                        type="button"
                        onClick={() => setTimeOpen(true)}
                        className="hover:underline underline-offset-2"
                        style={{ color: block.checked ? 'var(--ink-muted)' : 'var(--accent-ink)' }}
                      >
                        {formatTimeRange(block.startTime, block.endTime)}
                      </button>
                    )}
                    {block.type === 'todo' &&
                      block.startTime &&
                      block.carriedFromDate &&
                      !block.checked && <span aria-hidden="true">·</span>}
                    {block.type === 'todo' && block.carriedFromDate && !block.checked && (
                      <span style={{ color: 'var(--saffron)' }}>
                        Carried from {formatMonthDay(block.carriedFromDate)}
                      </span>
                    )}
                    {block.type === 'toggle' &&
                      block.collapsed &&
                      childProgress &&
                      childProgress.total > 0 && (
                        <span>
                          {childProgress.done}/{childProgress.total} done
                        </span>
                      )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Context menu popover */}
        {menuOpen && (
          <div
            ref={menuRef}
            className="absolute left-0 top-7 z-40 w-[216px] rounded-lg popover-surface py-1.5 text-[12.5px] animate-popover"
          >
            <button
              type="button"
              onClick={() => setTurnIntoOpen((v) => !v)}
              className="w-full flex items-center justify-between px-3 py-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
              style={{ color: 'var(--ink-strong)' }}
            >
              <span>Turn into</span>
              <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {getBlockLabel(block.type)}
              </span>
            </button>

            {turnIntoOpen && (
              <div
                className="mx-1.5 my-1 py-1 rounded-md border"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--hairline)',
                }}
              >
                {SLASH_COMMANDS.map((opt) => {
                  const Icon = opt.icon;
                  const active = opt.type === block.type;
                  return (
                    <button
                      key={opt.type}
                      type="button"
                      onClick={() => {
                        onConvertType(block.id, opt.type);
                        setMenuOpen(false);
                        setTurnIntoOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left text-[12px] transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                      style={{
                        color: active ? 'var(--accent-ink)' : 'var(--ink)',
                        backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      }}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {block.type === 'callout' && (
              <div
                className="px-3 py-2 mt-1"
                style={{ borderTop: '1px solid var(--hairline)' }}
              >
                <div className="text-[11px] mb-1.5" style={{ color: 'var(--ink-muted)' }}>
                  Surface tone
                </div>
                <div className="flex items-center gap-2">
                  {CALLOUT_TONES.map((tone) => (
                    <button
                      key={tone.id}
                      type="button"
                      title={tone.label}
                      aria-label={`${tone.label} tone`}
                      onClick={() => {
                        onSetCalloutTone(block.id, tone.id);
                        setMenuOpen(false);
                      }}
                      className={`w-5 h-5 rounded-full ${tone.swatch} transition-transform hover:scale-110 ${
                        (block.calloutTone || 'neutral') === tone.id
                          ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--surface)]'
                          : ''
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="my-1 h-px" style={{ backgroundColor: 'var(--hairline)' }} />

            <button
              type="button"
              onClick={() => {
                onIndent(block.id);
                setMenuOpen(false);
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
              style={{ color: 'var(--ink)' }}
            >
              <Indent className="w-3.5 h-3.5" style={{ color: 'var(--ink-muted)' }} />
              <span>Indent</span>
              <span className="ml-auto text-[11px] font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
                Tab
              </span>
            </button>

            {block.parentId && (
              <button
                type="button"
                onClick={() => {
                  onOutdent(block.id);
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                style={{ color: 'var(--ink)' }}
              >
                <Outdent className="w-3.5 h-3.5" style={{ color: 'var(--ink-muted)' }} />
                <span>Outdent</span>
                <span className="ml-auto text-[11px] font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
                  ⇧Tab
                </span>
              </button>
            )}

            {tomorrowPageId && !isTomorrowPage && (
              <button
                type="button"
                onClick={() => {
                  onMoveToPage(block.id, tomorrowPageId);
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                style={{ color: 'var(--ink)' }}
              >
                <ArrowRight className="w-3.5 h-3.5" style={{ color: 'var(--ink-muted)' }} />
                <span>Move to Tomorrow</span>
              </button>
            )}

            {todayPageId && !isTodayPage && (
              <button
                type="button"
                onClick={() => {
                  onMoveToPage(block.id, todayPageId);
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                style={{ color: 'var(--ink)' }}
              >
                <ArrowRight className="w-3.5 h-3.5" style={{ color: 'var(--ink-muted)' }} />
                <span>Move to Today</span>
              </button>
            )}

            {onMoveToBacklog && backlogPageId && pageId !== backlogPageId && block.type === 'todo' && (
              <button
                type="button"
                onClick={() => {
                  onMoveToBacklog(block.id);
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                style={{ color: 'var(--ink)' }}
              >
                <Inbox className="w-3.5 h-3.5" style={{ color: 'var(--accent-ink)' }} />
                <span>Move to Someday Backlog</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onDuplicate(block.id);
                setMenuOpen(false);
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
              style={{ color: 'var(--ink)' }}
            >
              <Copy className="w-3.5 h-3.5" style={{ color: 'var(--ink-muted)' }} />
              <span>Duplicate</span>
            </button>

            <div className="my-1 h-px" style={{ backgroundColor: 'var(--hairline)' }} />

            <button
              type="button"
              onClick={() => {
                onDelete(block.id);
                setMenuOpen(false);
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
              style={{ color: 'var(--rose-ink)' }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        )}
      </div>

      {hasChildren && !(block.type === 'toggle' && block.collapsed) && (
        <div className="space-y-0.5">
          {children.map((child) => (
            <BlockItem key={child.id} {...props} block={child} depth={depth + 1} />
          ))}
        </div>
      )}

      {block.type === 'toggle' && !block.collapsed && !hasChildren && (
        <div style={{ marginLeft: 28 }}>
          <button
            type="button"
            onClick={() => onAddAfter(pageId, block.id, 'todo', '', block.id)}
            className="text-[12.5px] px-2 py-1 rounded hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            style={{ color: 'var(--ink-muted)' }}
          >
            + Add nested item
          </button>
        </div>
      )}
    </div>
  );
}
