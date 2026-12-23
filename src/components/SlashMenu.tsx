import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  ChevronRight,
  Heading1,
  Heading2,
  Heading3,
  List,
  MessageSquare,
  Minus,
  Quote,
  Type,
} from 'lucide-react';
import { BlockType, SlashMenuState } from '../types';

export interface SlashCommandOption {
  type: BlockType;
  label: string;
  description: string;
  shortcut: string;
  keywords: string[];
  icon: typeof Type;
}

export const SLASH_COMMANDS: SlashCommandOption[] = [
  {
    type: 'todo',
    label: 'To-do list',
    description: 'Track tasks with a slide-to-complete bar',
    shortcut: '[ ]',
    keywords: ['todo', 'task', 'slide', 'complete', 'done'],
    icon: CheckSquare,
  },
  {
    type: 'text',
    label: 'Text',
    description: 'Plain writing block',
    shortcut: '',
    keywords: ['text', 'paragraph', 'plain', 'note'],
    icon: Type,
  },
  {
    type: 'h1',
    label: 'Heading 1',
    description: 'Large section heading',
    shortcut: '#',
    keywords: ['h1', 'heading', 'title', 'big'],
    icon: Heading1,
  },
  {
    type: 'h2',
    label: 'Heading 2',
    description: 'Medium section heading',
    shortcut: '##',
    keywords: ['h2', 'heading', 'subheading', 'medium'],
    icon: Heading2,
  },
  {
    type: 'h3',
    label: 'Heading 3',
    description: 'Small section heading',
    shortcut: '###',
    keywords: ['h3', 'heading', 'small'],
    icon: Heading3,
  },
  {
    type: 'toggle',
    label: 'Toggle list',
    description: 'Collapsible block with nested items',
    shortcut: '>',
    keywords: ['toggle', 'collapse', 'expand', 'fold', 'nested'],
    icon: ChevronRight,
  },
  {
    type: 'callout',
    label: 'Callout',
    description: 'Highlight an important focus note',
    shortcut: '',
    keywords: ['callout', 'note', 'banner', 'highlight', 'tip'],
    icon: MessageSquare,
  },
  {
    type: 'bullet',
    label: 'Bulleted list',
    description: 'Simple bulleted item',
    shortcut: '-',
    keywords: ['bullet', 'list', 'ul', 'dot'],
    icon: List,
  },
  {
    type: 'quote',
    label: 'Quote',
    description: 'Capture a reminder or principle',
    shortcut: '"',
    keywords: ['quote', 'blockquote', 'cite'],
    icon: Quote,
  },
  {
    type: 'divider',
    label: 'Divider',
    description: 'Subtle horizontal section line',
    shortcut: '---',
    keywords: ['divider', 'line', 'hr', 'separator'],
    icon: Minus,
  },
];

export function filterSlashCommands(query: string): SlashCommandOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return SLASH_COMMANDS;
  return SLASH_COMMANDS.filter(
    (cmd) =>
      cmd.label.toLowerCase().includes(q) ||
      cmd.description.toLowerCase().includes(q) ||
      cmd.keywords.some((k) => k.includes(q))
  );
}

interface SlashMenuProps {
  menu: SlashMenuState;
  activeIndex: number;
  onSelect: (type: BlockType) => void;
  onHoverIndex: (index: number) => void;
  onClose: () => void;
}

export function SlashMenu({
  menu,
  activeIndex,
  onSelect,
  onHoverIndex,
  onClose,
}: SlashMenuProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const filtered = useMemo(() => filterSlashCommands(menu.query), [menu.query]);

  const [position, setPosition] = useState<{ top: number; left: number }>({
    top: menu.anchorRect.bottom + 6,
    left: menu.anchorRect.left,
  });

  useEffect(() => {
    const menuWidth = 280;
    const estHeight = Math.min(340, filtered.length * 48 + 44);
    const spaceBelow = window.innerHeight - menu.anchorRect.bottom;
    const top =
      spaceBelow < estHeight && menu.anchorRect.top > estHeight
        ? menu.anchorRect.top - estHeight - 6
        : Math.min(window.innerHeight - estHeight - 12, menu.anchorRect.bottom + 6);
    const left = Math.max(
      12,
      Math.min(menu.anchorRect.left, window.innerWidth - menuWidth - 12)
    );
    setPosition({ top, left });
  }, [menu.anchorRect, filtered.length]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onClose]);

  useEffect(() => {
    const activeEl = containerRef.current?.querySelector(
      `[data-slash-idx="${activeIndex}"]`
    ) as HTMLElement | null;
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  return (
    <div
      ref={containerRef}
      style={{ top: position.top, left: position.left }}
      className="fixed z-50 w-[280px] max-h-[340px] overflow-y-auto rounded-lg popover-surface py-1.5 animate-popover"
      role="listbox"
      aria-label="Block types"
    >
      <div
        className="px-3 py-1.5 text-[11px] font-medium flex items-center justify-between"
        style={{ color: 'var(--ink-secondary)' }}
      >
        <span>Basic blocks</span>
        {menu.query && (
          <span
            className="font-mono-tabular truncate max-w-[110px]"
            style={{ color: 'var(--ink-muted)' }}
          >
            /{menu.query}
          </span>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="px-3 py-4 text-xs" style={{ color: 'var(--ink-muted)' }}>
          No matching block type
        </div>
      ) : (
        filtered.map((item, idx) => {
          const Icon = item.icon;
          const selected = idx === activeIndex;
          return (
            <button
              key={item.type}
              type="button"
              role="option"
              aria-selected={selected}
              data-slash-idx={idx}
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(item.type);
              }}
              onMouseEnter={() => onHoverIndex(idx)}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left transition-colors"
              style={{
                backgroundColor: selected ? 'var(--active-item)' : 'transparent',
                color: selected ? 'var(--ink-strong)' : 'var(--ink)',
              }}
            >
              <div
                className="w-8 h-8 rounded-md flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  border: '1px solid var(--hairline)',
                  color: 'var(--ink-secondary)',
                }}
              >
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium leading-tight truncate">
                  {item.label}
                </div>
                <div
                  className="text-[11px] leading-tight mt-0.5 truncate"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  {item.description}
                </div>
              </div>
              {item.shortcut && (
                <span
                  className="text-[11px] font-mono-tabular shrink-0"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  {item.shortcut}
                </span>
              )}
            </button>
          );
        })
      )}
    </div>
  );
}
