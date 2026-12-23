import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';

export interface BranchedMenuItem {
  value?: string;
  label: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  isDropTarget?: boolean;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
  children?: BranchedMenuItem[];
}

export interface BranchedMenuProps {
  items: BranchedMenuItem[];
  defaultOpen?: number[];
  defaultActive?: string;
  activeValue?: string;
  onSelect?: (value: string, item: BranchedMenuItem) => void;
  color?: string;
  accentColor?: string;
  lineColor?: string;
  width?: number | string;
  rowHeight?: number;
  indent?: number;
  trunk?: number;
  radius?: number;
  lineWidth?: number;
  fontSize?: number;
  drawDuration?: number;
  foldDuration?: number;
  className?: string;
}

export default function BranchedMenu({
  items,
  defaultOpen = [],
  defaultActive,
  activeValue,
  onSelect,
  color = 'var(--ink-secondary)',
  accentColor = 'var(--ink-strong)',
  lineColor = '#3f3f46',
  width = '100%',
  rowHeight = 34,
  indent = 26,
  trunk = 14,
  radius = 10,
  lineWidth = 1.5,
  fontSize = 13,
  drawDuration = 400,
  foldDuration = 300,
  className = '',
}: BranchedMenuProps) {
  const [openSet, setOpenSet] = useState<Set<number>>(() => new Set(defaultOpen));
  const [internalActive, setInternalActive] = useState<string | undefined>(defaultActive);

  // Automatically expand any parent branch whose child is currently active
  const currentActive = activeValue !== undefined ? activeValue : internalActive;

  useEffect(() => {
    if (!currentActive) return;
    setOpenSet((prev) => {
      let changed = false;
      const next = new Set(prev);
      items.forEach((item, idx) => {
        if (item.children?.some((c) => c.value === currentActive)) {
          if (!next.has(idx)) {
            next.add(idx);
            changed = true;
          }
        }
      });
      return changed ? next : prev;
    });
  }, [currentActive, items]);

  const toggleBranch = (idx: number) => {
    setOpenSet((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleItemClick = (item: BranchedMenuItem, idx?: number) => {
    if (item.value) {
      setInternalActive(item.value);
      onSelect?.(item.value, item);
    } else if (idx !== undefined && item.children && item.children.length > 0) {
      toggleBranch(idx);
    }
  };

  const safeRadius = Math.min(radius, indent - trunk, rowHeight / 2 - 2);

  return (
    <div
      className={`select-none ${className}`}
      style={{ width, fontSize }}
      role="tree"
    >
      {items.map((item, idx) => {
        const hasChildren = Boolean(item.children && item.children.length > 0);
        const isOpen = hasChildren && openSet.has(idx);
        const isActive = Boolean(item.value && currentActive === item.value);

        return (
          <div key={item.value || `${item.label}-${idx}`} role="treeitem" aria-expanded={hasChildren ? isOpen : undefined}>
            {/* Parent row */}
            <div
              onDragOver={item.onDragOver}
              onDrop={item.onDrop}
              className="group relative flex items-center gap-1 rounded-md px-1.5 transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
              style={{
                height: rowHeight,
                backgroundColor: item.isDropTarget
                  ? 'var(--accent-soft)'
                  : isActive
                  ? 'var(--active-item)'
                  : 'transparent',
                color: item.isDropTarget || isActive ? accentColor : color,
                boxShadow: item.isDropTarget ? 'inset 0 0 0 1px var(--accent)' : 'none',
                fontWeight: isActive ? 500 : 400,
              }}
            >
              {hasChildren ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleBranch(idx);
                  }}
                  aria-label={isOpen ? `Collapse ${item.label}` : `Expand ${item.label}`}
                  className="w-4 h-4 rounded flex items-center justify-center shrink-0 transition-transform hover:bg-black/5 dark:hover:bg-white/10"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <ChevronRight
                    className="w-3.5 h-3.5 transition-transform"
                    style={{
                      transform: isOpen ? 'rotate(90deg)' : 'rotate(0deg)',
                      transitionDuration: `${foldDuration}ms`,
                    }}
                  />
                </button>
              ) : (
                <span className="w-4 shrink-0" />
              )}

              <button
                type="button"
                onClick={() => handleItemClick(item, idx)}
                className="flex items-center gap-2 min-w-0 flex-1 text-left h-full"
              >
                {item.icon && <span className="shrink-0 flex items-center">{item.icon}</span>}
                <span className="truncate">{item.label || 'Untitled'}</span>
              </button>

              {item.badge && (
                <span className="shrink-0 group-hover:hidden">{item.badge}</span>
              )}
              {item.actions && (
                <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                  {item.actions}
                </div>
              )}
            </div>

            {/* Connected SVG branched children */}
            {hasChildren && item.children && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateRows: isOpen ? '1fr' : '0fr',
                  opacity: isOpen ? 1 : 0,
                  transition: `grid-template-rows ${foldDuration}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${Math.round(
                    foldDuration * 0.85
                  )}ms ease`,
                }}
              >
                <div className="overflow-hidden relative">
                  <div className="relative">
                    {item.children.map((child, cIdx) => {
                      const isLast = cIdx === item.children!.length - 1;
                      const childActive = Boolean(child.value && currentActive === child.value);
                      const branchMidY = rowHeight / 2;

                      // Smooth curved connector path from vertical trunk into this child row
                      const branchPath = `M ${trunk} 0 L ${trunk} ${Math.max(
                        0,
                        branchMidY - safeRadius
                      )} Q ${trunk} ${branchMidY} ${trunk + safeRadius} ${branchMidY} L ${
                        indent - 2
                      } ${branchMidY}`;

                      return (
                        <div
                          key={child.value || `${child.label}-${cIdx}`}
                          className="relative flex items-center"
                          style={{ height: rowHeight, paddingLeft: indent }}
                          onDragOver={child.onDragOver}
                          onDrop={child.onDrop}
                        >
                          {/* Curved trunk & branch SVG connector */}
                          <svg
                            aria-hidden="true"
                            className="pointer-events-none absolute left-0 top-0 h-full overflow-visible"
                            width={indent}
                            height={rowHeight}
                            viewBox={`0 0 ${indent} ${rowHeight}`}
                          >
                            {/* Continuing vertical trunk line for non-last siblings */}
                            {!isLast && (
                              <line
                                x1={trunk}
                                y1={0}
                                x2={trunk}
                                y2={rowHeight}
                                stroke={lineColor}
                                strokeWidth={lineWidth}
                                strokeLinecap="round"
                              />
                            )}
                            {/* Curved L-branch connector into this child */}
                            <path
                              d={branchPath}
                              fill="none"
                              stroke={childActive ? accentColor : lineColor}
                              strokeWidth={childActive ? lineWidth + 0.35 : lineWidth}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              style={{
                                strokeDasharray: 80,
                                strokeDashoffset: isOpen ? 0 : 80,
                                transition: `stroke-dashoffset ${drawDuration}ms cubic-bezier(0.22, 1, 0.36, 1) ${
                                  cIdx * 45
                                }ms, stroke 180ms ease`,
                              }}
                            />
                          </svg>

                          {/* Child row button */}
                          <div
                            className="group flex items-center gap-1.5 flex-1 min-w-0 rounded-md px-2 h-[calc(100%-4px)] transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
                            style={{
                              backgroundColor: child.isDropTarget
                                ? 'var(--accent-soft)'
                                : childActive
                                ? 'var(--active-item)'
                                : 'transparent',
                              color: child.isDropTarget || childActive ? accentColor : color,
                              boxShadow: child.isDropTarget
                                ? 'inset 0 0 0 1px var(--accent)'
                                : 'none',
                              fontWeight: childActive ? 500 : 400,
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => handleItemClick(child)}
                              className="flex items-center gap-2 min-w-0 flex-1 text-left h-full"
                            >
                              {child.icon && (
                                <span className="shrink-0 flex items-center">{child.icon}</span>
                              )}
                              <span className="truncate">{child.label || 'Untitled'}</span>
                            </button>

                            {child.badge && (
                              <span className="shrink-0 group-hover:hidden">{child.badge}</span>
                            )}
                            {child.actions && (
                              <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                                {child.actions}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
