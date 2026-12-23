import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckSquare, FileText, Search, Square } from 'lucide-react';
import { Block, Page } from '../types';
import { formatDailyTitle, formatMonthDay, formatTimeRange } from '../utils/dates';
import { PageIcon } from './Icons';

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
  pages: Page[];
  blocks: Block[];
  todayKey: string;
  onSelectPage: (pageId: string) => void;
  onJumpToBlock: (pageId: string, blockId: string) => void;
}

type SearchResult =
  | { kind: 'page'; id: string; page: Page; label: string; meta: string }
  | { kind: 'block'; id: string; page: Page; block: Block; pageLabel: string };

export function SearchModal({
  open,
  onClose,
  pages,
  blocks,
  todayKey,
  onSelectPage,
  onJumpToBlock,
}: SearchModalProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const results = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    const pageMap = new Map(pages.map((p) => [p.id, p]));
    const pageLabel = (p: Page) =>
      p.kind === 'daily' && p.dateKey
        ? formatDailyTitle(p.dateKey, todayKey)
        : p.title || 'Untitled';

    const list: SearchResult[] = [];

    for (const p of pages) {
      const label = pageLabel(p);
      const meta =
        p.kind === 'daily' && p.dateKey ? formatMonthDay(p.dateKey) : 'Page';
      if (!q || label.toLowerCase().includes(q) || meta.toLowerCase().includes(q)) {
        list.push({ kind: 'page', id: `p_${p.id}`, page: p, label, meta });
      }
    }

    if (q) {
      for (const b of blocks) {
        if (!b.content.trim()) continue;
        if (b.content.toLowerCase().includes(q)) {
          const p = pageMap.get(b.pageId);
          if (!p) continue;
          list.push({
            kind: 'block',
            id: `b_${b.id}`,
            page: p,
            block: b,
            pageLabel: pageLabel(p),
          });
        }
      }
    }

    return list.slice(0, 24);
  }, [query, pages, blocks, todayKey]);

  useEffect(() => {
    if (selectedIndex >= results.length) {
      setSelectedIndex(0);
    }
  }, [results.length, selectedIndex]);

  if (!open) return null;

  const choose = (item: SearchResult) => {
    if (item.kind === 'page') {
      onSelectPage(item.page.id);
    } else {
      onJumpToBlock(item.page.id, item.block.id);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 backdrop-blur-[2px]"
      style={{ backgroundColor: 'var(--overlay)' }}
      onMouseDown={onClose}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[560px] rounded-xl popover-surface overflow-hidden animate-popover"
        role="dialog"
        aria-modal="true"
        aria-label="Search workspace"
      >
        <div
          className="flex items-center gap-3 px-4 py-3"
          style={{ borderBottom: '1px solid var(--hairline)' }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--ink-muted)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => (results.length ? (i + 1) % results.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) =>
                  results.length ? (i - 1 + results.length) % results.length : 0
                );
              } else if (e.key === 'Enter' && results[selectedIndex]) {
                e.preventDefault();
                choose(results[selectedIndex]);
              }
            }}
            placeholder="Search pages and tasks across all days..."
            className="w-full bg-transparent border-0 outline-none focus-visible:outline-none text-[14.5px]"
            style={{ color: 'var(--ink-strong)' }}
          />
          <button
            type="button"
            onClick={onClose}
            className="font-mono-tabular text-[11px] px-1.5 py-0.5 rounded shrink-0"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              color: 'var(--ink-secondary)',
            }}
          >
            Esc
          </button>
        </div>

        <div className="max-h-[360px] overflow-y-auto py-1.5">
          {results.length === 0 ? (
            <div className="px-4 py-8 text-center text-[13px]" style={{ color: 'var(--ink-muted)' }}>
              No matching pages or tasks found.
            </div>
          ) : (
            results.map((item, idx) => {
              const selected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => choose(item)}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors"
                  style={{
                    backgroundColor: selected ? 'var(--active-item)' : 'transparent',
                  }}
                >
                  {item.kind === 'page' ? (
                    <>
                      <PageIcon
                        name={item.page.icon}
                        className="w-4 h-4 shrink-0 text-[var(--ink-secondary)]"
                      />
                      <span
                        className="text-[13.5px] font-medium truncate flex-1"
                        style={{ color: 'var(--ink-strong)' }}
                      >
                        {item.label}
                      </span>
                      <span
                        className="font-mono-tabular text-[11.5px] shrink-0"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        {item.meta}
                      </span>
                    </>
                  ) : (
                    <>
                      {item.block.type === 'todo' ? (
                        item.block.checked ? (
                          <CheckSquare className="w-4 h-4 shrink-0 text-[var(--accent)]" />
                        ) : (
                          <Square className="w-4 h-4 shrink-0 text-[var(--ink-muted)]" />
                        )
                      ) : (
                        <FileText className="w-4 h-4 shrink-0 text-[var(--ink-muted)]" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-[13.5px] truncate"
                          style={{ color: 'var(--ink-strong)' }}
                        >
                          {item.block.content}
                        </div>
                        <div
                          className="text-[11.5px] truncate font-mono-tabular"
                          style={{ color: 'var(--ink-muted)' }}
                        >
                          {item.pageLabel}
                          {item.block.startTime
                            ? ` · ${formatTimeRange(item.block.startTime, item.block.endTime)}`
                            : ''}
                        </div>
                      </div>
                    </>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
