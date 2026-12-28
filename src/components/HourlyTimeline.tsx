import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Block } from '../types';
import {
  formatCountdown,
  formatHourLabel,
  formatTime12h,
  formatTimeRange,
  getCurrentMinutesNow,
  getDurationMinutes,
  minutesToTimeStr,
  parseTimeToMinutes,
} from '../utils/dates';
import TimeWheel from './TimeWheel';
import SlideCommit from './SlideCommit';

interface HourlyTimelineProps {
  pageId: string;
  isTodayPage: boolean;
  blocks: Block[];
  activeTimerBlockId: string | null;
  onToggleCheck: (blockId: string) => void;
  onUpdateSchedule: (
    blockId: string,
    startTime: string | null,
    endTime: string | null
  ) => void;
  onUpdateContent: (blockId: string, content: string) => void;
  onAddScheduledTask: (
    pageId: string,
    content: string,
    startTime: string,
    endTime: string
  ) => void;
  onDeleteBlock: (blockId: string) => void;
  onStartTimer: (block: Block) => void;
}

const START_HOUR = 6;
const END_HOUR = 23;
const HOUR_HEIGHT = 60; // px per hour

export function HourlyTimeline({
  pageId,
  isTodayPage,
  blocks,
  activeTimerBlockId,
  onToggleCheck,
  onUpdateSchedule,
  onUpdateContent,
  onAddScheduledTask,
  onDeleteBlock,
  onStartTimer,
}: HourlyTimelineProps) {
  const [nowMins, setNowMins] = useState(() => getCurrentMinutesNow());
  const [addingHour, setAddingHour] = useState<number | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newStart, setNewStart] = useState('08:00');
  const [newEnd, setNewEnd] = useState('09:00');
  const [newWheelField, setNewWheelField] = useState<'start' | 'end'>('start');
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [editStart, setEditStart] = useState('08:00');
  const [editEnd, setEditEnd] = useState('09:00');
  const [editWheelField, setEditWheelField] = useState<'start' | 'end'>('start');

  useEffect(() => {
    const t = window.setInterval(() => setNowMins(getCurrentMinutesNow()), 15000);
    return () => window.clearInterval(t);
  }, []);

  const pageTodos = useMemo(
    () => blocks.filter((b) => b.pageId === pageId && b.type === 'todo'),
    [blocks, pageId]
  );

  const scheduledBlocks = useMemo(
    () =>
      pageTodos
        .filter((b) => parseTimeToMinutes(b.startTime) !== null)
        .sort(
          (a, b) =>
            (parseTimeToMinutes(a.startTime) ?? 0) -
            (parseTimeToMinutes(b.startTime) ?? 0)
        ),
    [pageTodos]
  );

  const unscheduledBlocks = useMemo(
    () => pageTodos.filter((b) => parseTimeToMinutes(b.startTime) === null && !b.checked),
    [pageTodos]
  );

  const activeNowBlock = useMemo(() => {
    if (!isTodayPage) return null;
    return (
      scheduledBlocks.find((b) => {
        if (b.checked) return false;
        const s = parseTimeToMinutes(b.startTime);
        const e = parseTimeToMinutes(b.endTime) ?? (s !== null ? s + 60 : null);
        return s !== null && e !== null && nowMins >= s && nowMins < e;
      }) || null
    );
  }, [isTodayPage, scheduledBlocks, nowMins]);

  const hours = useMemo(() => {
    const list: number[] = [];
    for (let h = START_HOUR; h <= END_HOUR; h++) list.push(h);
    return list;
  }, []);

  const totalHeight = hours.length * HOUR_HEIGHT;
  const nowOffsetPx =
    isTodayPage && nowMins >= START_HOUR * 60 && nowMins <= (END_HOUR + 1) * 60
      ? ((nowMins - START_HOUR * 60) / 60) * HOUR_HEIGHT
      : null;

  const openAddAtHour = (hour: number) => {
    const start = `${String(hour).padStart(2, '0')}:00`;
    const end = `${String(Math.min(23, hour + 1)).padStart(2, '0')}:00`;
    setAddingHour(hour);
    setNewTitle('');
    setNewStart(start);
    setNewEnd(end);
    setNewWheelField('start');
  };

  const handleSaveNew = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    const s = parseTimeToMinutes(newStart);
    const eMins = parseTimeToMinutes(newEnd);
    const finalEnd =
      s !== null && (eMins === null || eMins <= s)
        ? minutesToTimeStr(Math.min(23 * 60 + 59, s + 60))
        : newEnd;
    onAddScheduledTask(pageId, trimmed, newStart, finalEnd);
    setAddingHour(null);
    setNewTitle('');
  };

  // Compute side-by-side columns so overlapping hourly tasks never hide each other
  const blockLayouts = useMemo(() => {
    const items = scheduledBlocks
      .map((b) => {
        const s = parseTimeToMinutes(b.startTime);
        if (s === null) return null;
        const dur = Math.max(30, getDurationMinutes(b.startTime, b.endTime));
        const start = Math.max(START_HOUR * 60, s);
        const end = Math.min((END_HOUR + 1) * 60, start + dur);
        return { block: b, start, end, dur };
      })
      .filter((x): x is { block: Block; start: number; end: number; dur: number } => Boolean(x))
      .sort((a, b) => a.start - b.start || b.end - a.end);

    const layout = new Map<string, { col: number; totalCols: number; start: number; dur: number }>();
    let cluster: typeof items = [];
    let clusterEnd = -1;

    const flush = () => {
      if (cluster.length === 0) return;
      const colEnds: number[] = [];
      const placed: { id: string; col: number; start: number; dur: number }[] = [];
      for (const item of cluster) {
        let col = colEnds.findIndex((e) => e <= item.start);
        if (col === -1) {
          col = colEnds.length;
          colEnds.push(item.end);
        } else {
          colEnds[col] = item.end;
        }
        placed.push({ id: item.block.id, col, start: item.start, dur: item.dur });
      }
      const totalCols = Math.max(1, colEnds.length);
      for (const p of placed) {
        layout.set(p.id, { col: p.col, totalCols, start: p.start, dur: p.dur });
      }
      cluster = [];
      clusterEnd = -1;
    };

    for (const item of items) {
      if (cluster.length > 0 && item.start >= clusterEnd) {
        flush();
      }
      cluster.push(item);
      clusterEnd = Math.max(clusterEnd, item.end);
    }
    flush();
    return layout;
  }, [scheduledBlocks]);

  const openEdit = (b: Block) => {
    setEditingBlockId(b.id);
    setEditStart(b.startTime || '08:00');
    setEditEnd(b.endTime || '09:00');
    setEditWheelField('start');
  };

  const saveEdit = (blockId: string) => {
    const s = parseTimeToMinutes(editStart);
    const e = parseTimeToMinutes(editEnd);
    if (s !== null && e !== null && e <= s) {
      onUpdateSchedule(blockId, editStart, minutesToTimeStr(Math.min(23 * 60 + 59, s + 60)));
    } else {
      onUpdateSchedule(blockId, editStart, editEnd);
    }
    setEditingBlockId(null);
  };

  const quickScheduleUnscheduled = (b: Block) => {
    const suggestedStartMins = Math.max(
      START_HOUR * 60,
      Math.ceil(nowMins / 30) * 30
    );
    const start = minutesToTimeStr(Math.min(22 * 60, suggestedStartMins));
    const end = minutesToTimeStr(Math.min(23 * 60 + 59, suggestedStartMins + 60));
    onUpdateSchedule(b.id, start, end);
  };

  return (
    <div className="ml-10 mt-5 space-y-5">
      {/* Live "Now" focus highlight when inside an active hourly block */}
      {activeNowBlock && (
        <div
          className="rounded-xl px-4 py-3.5 border flex flex-wrap items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--accent)',
          }}
        >
          <div className="min-w-0">
            <div
              className="text-[11.5px] font-medium font-mono-tabular"
              style={{ color: 'var(--accent-ink)' }}
            >
              Right now · {formatTimeRange(activeNowBlock.startTime, activeNowBlock.endTime)}
            </div>
            <div
              className="text-[15px] font-semibold mt-0.5 truncate"
              style={{ color: 'var(--ink-strong)' }}
            >
              {activeNowBlock.content}
            </div>
            {parseTimeToMinutes(activeNowBlock.endTime) !== null && (
              <div
                className="text-[12px] font-mono-tabular mt-0.5"
                style={{ color: 'var(--ink-secondary)' }}
              >
                {formatCountdown(
                  Math.max(0, ((parseTimeToMinutes(activeNowBlock.endTime) || 0) - nowMins) * 60)
                )}{' '}
                left in this block
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onStartTimer(activeNowBlock)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12.5px] font-medium text-white shrink-0 transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <Play className="w-3.5 h-3.5" />
            <span>
              {activeTimerBlockId === activeNowBlock.id ? 'Restart timer' : 'Start timer'}
            </span>
          </button>
        </div>
      )}

      {/* Quick schedule form header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[12.5px]" style={{ color: 'var(--ink-secondary)' }}>
          Click any hour to block time (e.g. 8:00 AM – 10:00 AM Gym)
        </div>
        <button
          type="button"
          onClick={() => openAddAtHour(Math.max(START_HOUR, Math.min(END_HOUR - 1, Math.floor(nowMins / 60))))}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap"
          style={{
            color: 'var(--ink-strong)',
            backgroundColor: 'var(--surface-subtle)',
            border: '1px solid var(--hairline)',
          }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add time block</span>
        </button>
      </div>

      {/* Inline add form */}
      {addingHour !== null && (
        <form
          onSubmit={handleSaveNew}
          className="rounded-xl p-3.5 border space-y-3 animate-popover"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--hairline-strong)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-semibold" style={{ color: 'var(--ink-strong)' }}>
              New hourly block
            </span>
            <button
              type="button"
              onClick={() => setAddingHour(null)}
              style={{ color: 'var(--ink-muted)' }}
              aria-label="Cancel new time block"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <input
            type="text"
            autoFocus
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="What are you doing? (e.g. Gym, Deep work, Reading)"
            className="w-full px-3 py-2 rounded-md text-[13.5px] outline-none"
            style={{
              backgroundColor: 'var(--canvas)',
              border: '1px solid var(--hairline-strong)',
              color: 'var(--ink-strong)',
            }}
          />
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex items-center p-0.5 rounded-lg border"
              style={{
                backgroundColor: 'var(--canvas)',
                borderColor: 'var(--hairline)',
              }}
            >
              <button
                type="button"
                onClick={() => setNewWheelField('start')}
                className="px-2.5 py-1 rounded-md text-[12px] font-medium tabular-nums transition-colors"
                style={{
                  backgroundColor: newWheelField === 'start' ? 'var(--accent)' : 'transparent',
                  color: newWheelField === 'start' ? '#FFFFFF' : 'var(--ink-secondary)',
                }}
              >
                From {formatTime12h(newStart)}
              </button>
              <button
                type="button"
                onClick={() => setNewWheelField('end')}
                className="px-2.5 py-1 rounded-md text-[12px] font-medium tabular-nums transition-colors"
                style={{
                  backgroundColor: newWheelField === 'end' ? 'var(--accent)' : 'transparent',
                  color: newWheelField === 'end' ? '#FFFFFF' : 'var(--ink-secondary)',
                }}
              >
                To {formatTime12h(newEnd)}
              </button>
            </div>

            <div className="flex items-center gap-1">
              {[30, 60, 120].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    const s = parseTimeToMinutes(newStart) ?? 480;
                    setNewEnd(minutesToTimeStr(Math.min(23 * 60 + 59, s + mins)));
                  }}
                  className="px-2 py-1 rounded text-[11px] tabular-nums hover:bg-black/5 dark:hover:bg-white/10"
                  style={{
                    border: '1px solid var(--hairline)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  +{mins >= 60 ? `${mins / 60}h` : `${mins}m`}
                </button>
              ))}
            </div>

            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAddingHour(null)}
                className="px-2.5 py-1 text-[12px]"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1 rounded-md text-[12px] font-medium text-white"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                Schedule
              </button>
            </div>
          </div>

          <div className="flex justify-center pt-1">
            <TimeWheel
              key={newWheelField}
              value={newWheelField === 'start' ? newStart : newEnd}
              format="12h"
              minuteStep={5}
              visibleRows={3}
              rowHeight={34}
              fontSize={18}
              surfaceColor="var(--surface-subtle)"
              selectionColor="var(--accent-soft)"
              inkColor="var(--ink-strong)"
              ariaLabel={newWheelField === 'start' ? 'Start time' : 'End time'}
              onChange={(val) => {
                if (newWheelField === 'start') setNewStart(val);
                else setNewEnd(val);
              }}
            />
          </div>
        </form>
      )}

      {/* Hourly grid canvas */}
      <div
        className="relative rounded-xl border"
        style={{
          height: totalHeight,
          borderColor: 'var(--hairline)',
          backgroundColor: 'var(--canvas)',
        }}
      >
        {/* Hour rows */}
        {hours.map((hour, idx) => (
          <div
            key={hour}
            style={{
              position: 'absolute',
              top: idx * HOUR_HEIGHT,
              left: 0,
              right: 0,
              height: HOUR_HEIGHT,
              borderTop: idx === 0 ? 'none' : '1px solid var(--hairline)',
            }}
            className="flex group/hour"
          >
            <div
              className="w-[62px] sm:w-[70px] shrink-0 pr-3 pt-1.5 text-right font-mono-tabular text-[11px] select-none"
              style={{ color: 'var(--ink-muted)' }}
            >
              {formatHourLabel(hour)}
            </div>
            <button
              type="button"
              onClick={() => openAddAtHour(hour)}
              aria-label={`Schedule task at ${formatHourLabel(hour)}`}
              className="flex-1 text-left px-3 transition-colors hover:bg-black/[0.025] dark:hover:bg-white/[0.025]"
            >
              <span
                className="opacity-0 group-hover/hour:opacity-100 text-[11.5px] transition-opacity"
                style={{ color: 'var(--ink-muted)' }}
              >
                + Block {formatHourLabel(hour)}
              </span>
            </button>
          </div>
        ))}

        {/* Live current time line */}
        {nowOffsetPx !== null && (
          <div
            className="pointer-events-none absolute left-[56px] sm:left-[64px] right-0 z-20 flex items-center"
            style={{ top: nowOffsetPx }}
          >
            <div
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: 'var(--saffron)' }}
            />
            <div
              className="h-[1.5px] flex-1"
              style={{ backgroundColor: 'var(--saffron)' }}
            />
          </div>
        )}

        {/* Scheduled task blocks positioned by time + overlap lane */}
        {scheduledBlocks.map((b) => {
          const placed = blockLayouts.get(b.id);
          if (!placed) return null;
          const durationMins = placed.dur;
          const top = ((placed.start - START_HOUR * 60) / 60) * HOUR_HEIGHT + 2;
          const height = Math.max(
            38,
            Math.min(
              totalHeight - top - 4,
              (durationMins / 60) * HOUR_HEIGHT - 4
            )
          );
          const isNow = activeNowBlock?.id === b.id;
          const isTimerActive = activeTimerBlockId === b.id;
          const isEditing = editingBlockId === b.id;
          const gapPx = placed.totalCols > 1 ? 6 : 0;
          const colWidthPct = 100 / placed.totalCols;

          return (
            <div
              key={b.id}
              style={{
                position: 'absolute',
                top,
                height: isEditing ? 'auto' : height,
                minHeight: height,
                left: isEditing
                  ? '74px'
                  : `calc(74px + (100% - 84px) * ${placed.col / placed.totalCols})`,
                width: isEditing
                  ? 'calc(100% - 84px)'
                  : `calc((100% - 84px) * ${colWidthPct / 100} - ${gapPx}px)`,
                backgroundColor: b.checked
                  ? 'var(--surface-subtle)'
                  : isNow
                  ? 'var(--accent-soft)'
                  : 'var(--surface)',
                borderColor: b.checked
                  ? 'var(--hairline)'
                  : isNow || isTimerActive
                  ? 'var(--accent)'
                  : 'var(--hairline-strong)',
                zIndex: isEditing ? 35 : 10,
                boxShadow: isEditing ? 'var(--shadow-popover)' : 'none',
              }}
              className={`group/slot rounded-lg border px-3 py-2 flex flex-col justify-between transition-colors ${
                isEditing ? 'overflow-visible' : 'overflow-hidden'
              }`}
            >
              {isEditing ? (
                <div className="space-y-2 py-0.5">
                  <input
                    type="text"
                    value={b.content}
                    onChange={(e) => onUpdateContent(b.id, e.target.value)}
                    className="w-full text-[13px] font-medium bg-transparent outline-none"
                    style={{ color: 'var(--ink-strong)' }}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      className="inline-flex items-center p-0.5 rounded-lg border"
                      style={{
                        backgroundColor: 'var(--canvas)',
                        borderColor: 'var(--hairline)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setEditWheelField('start')}
                        className="px-2 py-0.5 rounded text-[11.5px] font-medium tabular-nums"
                        style={{
                          backgroundColor: editWheelField === 'start' ? 'var(--accent)' : 'transparent',
                          color: editWheelField === 'start' ? '#FFFFFF' : 'var(--ink-secondary)',
                        }}
                      >
                        From {formatTime12h(editStart)}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditWheelField('end')}
                        className="px-2 py-0.5 rounded text-[11.5px] font-medium tabular-nums"
                        style={{
                          backgroundColor: editWheelField === 'end' ? 'var(--accent)' : 'transparent',
                          color: editWheelField === 'end' ? '#FFFFFF' : 'var(--ink-secondary)',
                        }}
                      >
                        To {formatTime12h(editEnd)}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => saveEdit(b.id)}
                      className="px-2.5 py-0.5 rounded text-[11.5px] font-medium text-white"
                      style={{ backgroundColor: 'var(--accent)' }}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateSchedule(b.id, null, null);
                        setEditingBlockId(null);
                      }}
                      className="px-1.5 py-0.5 text-[11.5px]"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      Unschedule
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingBlockId(null)}
                      className="ml-auto text-[11.5px]"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      Close
                    </button>
                  </div>
                  <div className="flex justify-center pt-1">
                    <TimeWheel
                      key={`${b.id}-${editWheelField}`}
                      value={editWheelField === 'start' ? editStart : editEnd}
                      format="12h"
                      minuteStep={5}
                      visibleRows={3}
                      rowHeight={32}
                      fontSize={17}
                      surfaceColor="var(--surface-subtle)"
                      selectionColor="var(--accent-soft)"
                      inkColor="var(--ink-strong)"
                      ariaLabel={editWheelField === 'start' ? 'Start time' : 'End time'}
                      onChange={(val) => {
                        if (editWheelField === 'start') setEditStart(val);
                        else setEditEnd(val);
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 h-full min-w-0">
                  <div
                    onClick={() => openEdit(b)}
                    className="flex-1 min-w-0 cursor-pointer"
                  >
                    <div
                      className="text-[13.5px] font-medium truncate"
                      style={{ color: b.checked ? 'var(--ink-secondary)' : 'var(--ink-strong)' }}
                    >
                      {b.content || 'Untitled task'}
                    </div>
                    <div
                      className="font-mono-tabular text-[11px] mt-0.5 flex items-center gap-1.5"
                      style={{ color: isNow ? 'var(--accent-ink)' : 'var(--ink-muted)' }}
                    >
                      <span>{formatTimeRange(b.startTime, b.endTime)}</span>
                      {durationMins > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {durationMins >= 60
                              ? `${Math.round((durationMins / 60) * 10) / 10}h`
                              : `${durationMins}m`}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {b.content.trim().length > 0 && (
                    <SlideCommit
                      label=""
                      doneLabel="Done"
                      completed={Boolean(b.checked)}
                      persistDone
                      onConfirm={() => {
                        if (!b.checked) onToggleCheck(b.id);
                      }}
                      onUndo={() => {
                        if (b.checked) onToggleCheck(b.id);
                      }}
                      trackColor="var(--canvas)"
                      handleColor="var(--accent)"
                      handleIconColor="#FFFFFF"
                      labelColor="var(--ink-secondary)"
                      successColor="#22c55e"
                      dangerColor="#e5484d"
                      width={64}
                      height={22}
                      radius={11}
                      speed={58}
                      returnBounce={0.32}
                      landingDip={0.03}
                      ariaLabel={
                        b.checked
                          ? `Task completed: ${b.content}. Press Enter to undo.`
                          : `Slide to complete: ${b.content}`
                      }
                    />
                  )}

                  <div className="flex items-center gap-1 shrink-0 opacity-80 sm:opacity-0 sm:group-hover/slot:opacity-100 focus-within:opacity-100 transition-opacity">
                    {!b.checked && (
                      <button
                        type="button"
                        onClick={() => onStartTimer(b)}
                        title="Start timer for this block"
                        aria-label={`Start timer for ${b.content}`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11.5px] font-medium transition-colors"
                        style={{
                          backgroundColor: 'var(--accent)',
                          color: '#FFFFFF',
                        }}
                      >
                        <Play className="w-3 h-3" />
                        <span className="hidden sm:inline">Timer</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(b)}
                      title="Edit hours"
                      aria-label="Edit block hours"
                      className="w-6 h-6 rounded flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      <Clock className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteBlock(b.id)}
                      title="Delete task"
                      aria-label="Delete task"
                      className="w-6 h-6 rounded flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                      style={{ color: 'var(--rose-ink)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Unscheduled tasks tray */}
      {unscheduledBlocks.length > 0 && (
        <div
          className="pt-4 space-y-2"
          style={{ borderTop: '1px solid var(--hairline)' }}
        >
          <div className="text-[12px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
            Unscheduled tasks ({unscheduledBlocks.length})
          </div>
          <div className="space-y-1.5">
            {unscheduledBlocks.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--hairline)',
                }}
              >
                <span className="text-[13.5px] truncate" style={{ color: 'var(--ink)' }}>
                  {b.content || 'Untitled task'}
                </span>
                <button
                  type="button"
                  onClick={() => quickScheduleUnscheduled(b)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11.5px] font-medium shrink-0 whitespace-nowrap transition-colors"
                  style={{
                    color: 'var(--accent-ink)',
                    backgroundColor: 'var(--accent-soft)',
                  }}
                >
                  <Clock className="w-3 h-3" />
                  <span>Assign hour</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
