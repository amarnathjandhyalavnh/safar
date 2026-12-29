import { Block, BlockType, Page, PageStats } from '../types';

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 10)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getChildren(
  blocks: Block[],
  pageId: string,
  parentId: string | null
): Block[] {
  return blocks
    .filter((b) => b.pageId === pageId && b.parentId === parentId)
    .sort((a, b) => a.order - b.order);
}

export function getDescendantIds(blocks: Block[], rootId: string): Set<string> {
  const result = new Set<string>();
  const stack = [rootId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const block of blocks) {
      if (block.parentId === current && !result.has(block.id)) {
        result.add(block.id);
        stack.push(block.id);
      }
    }
  }
  return result;
}

export function getSubtreeIds(blocks: Block[], rootId: string): Set<string> {
  const ids = getDescendantIds(blocks, rootId);
  ids.add(rootId);
  return ids;
}

export function getVisibleOrderedBlocks(blocks: Block[], pageId: string): Block[] {
  const result: Block[] = [];
  const visit = (parentId: string | null) => {
    const kids = getChildren(blocks, pageId, parentId);
    for (const kid of kids) {
      result.push(kid);
      if (kid.type === 'toggle' && kid.collapsed) {
        continue;
      }
      visit(kid.id);
    }
  };
  visit(null);
  return result;
}

export function normalizeSiblingOrders(
  blocks: Block[],
  pageId: string,
  parentId: string | null
): Block[] {
  const siblings = getChildren(blocks, pageId, parentId);
  const orderMap = new Map<string, number>();
  siblings.forEach((b, idx) => orderMap.set(b.id, idx));
  return blocks.map((b) =>
    orderMap.has(b.id) ? { ...b, order: orderMap.get(b.id)! } : b
  );
}

export function computePageStats(blocks: Block[], pageId: string): PageStats {
  let totalTodos = 0;
  let completedTodos = 0;
  let carriedOver = 0;
  let scheduledTodos = 0;
  for (const b of blocks) {
    if (b.pageId !== pageId || b.type !== 'todo') continue;
    totalTodos += 1;
    if (b.checked) completedTodos += 1;
    if (b.carriedFromDate && !b.checked) carriedOver += 1;
    if (b.startTime) scheduledTodos += 1;
  }
  return { totalTodos, completedTodos, carriedOver, scheduledTodos };
}

export function getChildTodoProgress(
  blocks: Block[],
  parentId: string
): { total: number; done: number } {
  const desc = getDescendantIds(blocks, parentId);
  let total = 0;
  let done = 0;
  for (const b of blocks) {
    if (desc.has(b.id) && b.type === 'todo') {
      total += 1;
      if (b.checked) done += 1;
    }
  }
  return { total, done };
}

export function insertBlockAfter(
  blocks: Block[],
  pageId: string,
  afterBlockId: string | null,
  newBlock: Omit<Block, 'order' | 'pageId' | 'parentId'>,
  explicitParentId?: string | null
): Block[] {
  let parentId: string | null = explicitParentId ?? null;
  let insertIndex = 0;

  if (afterBlockId) {
    const ref = blocks.find((b) => b.id === afterBlockId);
    if (ref) {
      if (explicitParentId !== undefined) {
        parentId = explicitParentId;
        insertIndex = 0;
      } else {
        parentId = ref.parentId;
        const siblings = getChildren(blocks, pageId, parentId);
        const refIdx = siblings.findIndex((s) => s.id === afterBlockId);
        insertIndex = refIdx >= 0 ? refIdx + 1 : siblings.length;
      }
    }
  } else {
    const siblings = getChildren(blocks, pageId, parentId);
    insertIndex = siblings.length;
  }

  const created: Block = {
    ...newBlock,
    pageId,
    parentId,
    order: insertIndex,
  };

  const shifted = blocks.map((b) => {
    if (b.pageId === pageId && b.parentId === parentId && b.order >= insertIndex) {
      return { ...b, order: b.order + 1 };
    }
    return b;
  });

  return normalizeSiblingOrders([...shifted, created], pageId, parentId);
}

export function moveBlockToTarget(
  blocks: Block[],
  sourceId: string,
  targetPageId: string,
  targetBlockId: string | null,
  position: 'before' | 'after' | 'inside' | 'end' | 'start',
  options?: { clearCarriedFrom?: boolean; markCarriedFrom?: string | null }
): Block[] {
  const source = blocks.find((b) => b.id === sourceId);
  if (!source) return blocks;

  const descendants = getDescendantIds(blocks, sourceId);
  if (targetBlockId && (targetBlockId === sourceId || descendants.has(targetBlockId))) {
    return blocks;
  }

  const sourcePageId = source.pageId;
  const oldParentId = source.parentId;

  let newParentId: string | null = null;
  let insertIndex = 0;

  if (position === 'end') {
    newParentId = null;
    const rootKids = getChildren(blocks, targetPageId, null).filter((b) => b.id !== sourceId);
    insertIndex = rootKids.length;
  } else if (position === 'start') {
    newParentId = null;
    insertIndex = 0;
  } else if (targetBlockId) {
    const target = blocks.find((b) => b.id === targetBlockId);
    if (!target) return blocks;

    if (position === 'inside') {
      newParentId = target.id;
      const kids = getChildren(blocks, targetPageId, target.id).filter((b) => b.id !== sourceId);
      insertIndex = kids.length;
    } else {
      newParentId = target.parentId;
      const siblings = getChildren(blocks, targetPageId, newParentId).filter(
        (b) => b.id !== sourceId
      );
      const tIdx = siblings.findIndex((s) => s.id === targetBlockId);
      insertIndex = tIdx < 0 ? siblings.length : position === 'before' ? tIdx : tIdx + 1;
    }
  }

  const updatedBlocks = blocks.map((b) => {
    if (b.id === sourceId) {
      let carriedFromDate = b.carriedFromDate;
      if (options?.clearCarriedFrom) carriedFromDate = null;
      if (options?.markCarriedFrom !== undefined) carriedFromDate = options.markCarriedFrom;
      return {
        ...b,
        pageId: targetPageId,
        parentId: newParentId,
        order: insertIndex - 0.5,
        carriedFromDate,
      };
    }
    if (descendants.has(b.id)) {
      return {
        ...b,
        pageId: targetPageId,
        ...(options?.clearCarriedFrom ? { carriedFromDate: null } : {}),
      };
    }
    if (position === 'inside' && b.id === targetBlockId && b.type === 'toggle' && b.collapsed) {
      return { ...b, collapsed: false };
    }
    return b;
  });

  // Shift siblings at target position so ordering is deterministic before normalizing
  const targetSiblings = getChildren(updatedBlocks, targetPageId, newParentId).filter(
    (b) => b.id !== sourceId
  );
  const reordered = new Map<string, number>();
  let cursor = 0;
  for (let i = 0; i <= targetSiblings.length; i++) {
    if (i === insertIndex) {
      reordered.set(sourceId, cursor++);
    }
    if (i < targetSiblings.length) {
      reordered.set(targetSiblings[i].id, cursor++);
    }
  }

  let result = updatedBlocks.map((b) =>
    reordered.has(b.id) ? { ...b, order: reordered.get(b.id)! } : b
  );

  if (sourcePageId !== targetPageId || oldParentId !== newParentId) {
    result = normalizeSiblingOrders(result, sourcePageId, oldParentId);
  }
  result = normalizeSiblingOrders(result, targetPageId, newParentId);
  return result;
}

export function indentBlock(blocks: Block[], blockId: string): Block[] {
  const block = blocks.find((b) => b.id === blockId);
  if (!block) return blocks;
  const siblings = getChildren(blocks, block.pageId, block.parentId);
  const idx = siblings.findIndex((s) => s.id === blockId);
  if (idx <= 0) return blocks;
  const prevSibling = siblings[idx - 1];
  if (prevSibling.type === 'divider') return blocks;
  return moveBlockToTarget(blocks, blockId, block.pageId, prevSibling.id, 'inside');
}

export function outdentBlock(blocks: Block[], blockId: string): Block[] {
  const block = blocks.find((b) => b.id === blockId);
  if (!block || !block.parentId) return blocks;
  const parent = blocks.find((b) => b.id === block.parentId);
  if (!parent) return blocks;
  return moveBlockToTarget(blocks, blockId, block.pageId, parent.id, 'after');
}

export function reorderSiblingByDelta(
  blocks: Block[],
  blockId: string,
  delta: -1 | 1
): Block[] {
  const block = blocks.find((b) => b.id === blockId);
  if (!block) return blocks;
  const siblings = getChildren(blocks, block.pageId, block.parentId);
  const idx = siblings.findIndex((s) => s.id === blockId);
  const targetIdx = idx + delta;
  if (targetIdx < 0 || targetIdx >= siblings.length) return blocks;
  const target = siblings[targetIdx];
  return moveBlockToTarget(
    blocks,
    blockId,
    block.pageId,
    target.id,
    delta < 0 ? 'before' : 'after'
  );
}

export function deleteBlockSubtree(blocks: Block[], blockId: string): Block[] {
  const target = blocks.find((b) => b.id === blockId);
  if (!target) return blocks;
  const toRemove = getSubtreeIds(blocks, blockId);
  const remaining = blocks.filter((b) => !toRemove.has(b.id));
  return normalizeSiblingOrders(remaining, target.pageId, target.parentId);
}

/**
 * Sets or clears a task's priority flag. When promoted to priority, the task
 * moves to the very top of its sibling stack so all priority tasks sit cleanly
 * above regular tasks.
 */
export function setBlockPriority(
  blocks: Block[],
  blockId: string,
  isPriority: boolean
): Block[] {
  const target = blocks.find((b) => b.id === blockId);
  if (!target || target.type !== 'todo') return blocks;

  if (!isPriority) {
    return blocks.map((b) => (b.id === blockId ? { ...b, isPriority: false } : b));
  }

  const updated = blocks.map((b) => (b.id === blockId ? { ...b, isPriority: true } : b));
  const siblings = getChildren(updated, target.pageId, target.parentId);
  const targetItem = siblings.find((b) => b.id === blockId);
  if (!targetItem) return updated;

  const otherPriority = siblings.filter((b) => b.id !== blockId && b.isPriority);
  const nonPriority = siblings.filter((b) => b.id !== blockId && !b.isPriority);
  const ordered = [targetItem, ...otherPriority, ...nonPriority];
  const orderMap = new Map<string, number>();
  ordered.forEach((b, idx) => orderMap.set(b.id, idx));

  return updated.map((b) => (orderMap.has(b.id) ? { ...b, order: orderMap.get(b.id)! } : b));
}

export function duplicateBlockSubtree(
  blocks: Block[],
  blockId: string
): { blocks: Block[]; newRootId: string } {
  const root = blocks.find((b) => b.id === blockId);
  if (!root) return { blocks, newRootId: blockId };

  const idMap = new Map<string, string>();
  const clones: Block[] = [];

  const cloneRecursive = (orig: Block, newParentId: string | null, overrideOrder?: number) => {
    const newId = createId('blk');
    idMap.set(orig.id, newId);
    clones.push({
      ...orig,
      id: newId,
      parentId: newParentId,
      order: overrideOrder !== undefined ? overrideOrder : orig.order,
      createdAt: Date.now(),
    });
    const children = getChildren(blocks, orig.pageId, orig.id);
    children.forEach((child) => cloneRecursive(child, newId));
  };

  const siblings = getChildren(blocks, root.pageId, root.parentId);
  const rootIdx = siblings.findIndex((s) => s.id === root.id);
  cloneRecursive(root, root.parentId, rootIdx + 0.5);

  const combined = [...blocks, ...clones];
  const normalized = normalizeSiblingOrders(combined, root.pageId, root.parentId);
  return { blocks: normalized, newRootId: idMap.get(root.id)! };
}

export function createDailyPage(dateKey: string): Page {
  const now = Date.now();
  return {
    id: `day_${dateKey}`,
    title: dateKey,
    kind: 'daily',
    dateKey,
    icon: null,
    cover: null,
    parentId: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function ensureDailyPage(
  pages: Page[],
  dateKey: string
): { pages: Page[]; page: Page; created: boolean } {
  const existing = pages.find((p) => p.kind === 'daily' && p.dateKey === dateKey);
  if (existing) return { pages, page: existing, created: false };
  const page = createDailyPage(dateKey);
  return { pages: [...pages, page], page, created: true };
}

/**
 * Automatically rolls over unchecked top-level (or orphan-parent) todo blocks
 * from daily pages strictly before `todayKey` into Today's stack, keeping their
 * nested child subtrees intact and stamping `carriedFromDate`.
 */
export function runAutoRollover(
  pages: Page[],
  blocks: Block[],
  todayKey: string
): { pages: Page[]; blocks: Block[]; movedCount: number } {
  const pastDailyPages = pages
    .filter((p) => p.kind === 'daily' && p.dateKey && p.dateKey < todayKey)
    .sort((a, b) => (a.dateKey || '').localeCompare(b.dateKey || ''));

  if (pastDailyPages.length === 0) {
    return { pages, blocks, movedCount: 0 };
  }

  // Collect unchecked todo roots from past daily pages.
  // Skip todos whose ancestor is ALSO an unchecked todo being rolled over (moves with parent).
  const pastPageMap = new Map(pastDailyPages.map((p) => [p.id, p]));
  const uncheckedByPage = new Set(
    blocks
      .filter((b) => pastPageMap.has(b.pageId) && b.type === 'todo' && !b.checked)
      .map((b) => b.id)
  );

  if (uncheckedByPage.size === 0) {
    return { pages, blocks, movedCount: 0 };
  }

  const blockMap = new Map(blocks.map((b) => [b.id, b]));
  const hasUncheckedAncestor = (b: Block): boolean => {
    let curr = b.parentId ? blockMap.get(b.parentId) : undefined;
    while (curr) {
      if (uncheckedByPage.has(curr.id)) return true;
      curr = curr.parentId ? blockMap.get(curr.parentId) : undefined;
    }
    return false;
  };

  const rootsToMove: { block: Block; originDate: string }[] = [];
  for (const page of pastDailyPages) {
    // Walk all blocks in page deterministically (including collapsed toggles)
    const walk = (parentId: string | null) => {
      const kids = getChildren(blocks, page.id, parentId);
      for (const kid of kids) {
        if (uncheckedByPage.has(kid.id) && !hasUncheckedAncestor(kid)) {
          rootsToMove.push({ block: kid, originDate: page.dateKey! });
        } else {
          walk(kid.id);
        }
      }
    };
    walk(null);
  }

  if (rootsToMove.length === 0) {
    return { pages, blocks, movedCount: 0 };
  }

  const ensured = ensureDailyPage(pages, todayKey);
  const nextPages = ensured.pages;
  const todayPageId = ensured.page.id;
  let nextBlocks = [...blocks];

  // Shift existing Today top-level blocks down so carried-over items sit cleanly at top of Today's stack
  const shift = rootsToMove.length;
  nextBlocks = nextBlocks.map((b) =>
    b.pageId === todayPageId && b.parentId === null ? { ...b, order: b.order + shift } : b
  );

  const affectedParents = new Set<string>();
  rootsToMove.forEach(({ block, originDate }, index) => {
    const subIds = getSubtreeIds(nextBlocks, block.id);
    affectedParents.add(`${block.pageId}::${block.parentId ?? 'root'}`);
    nextBlocks = nextBlocks.map((b) => {
      if (b.id === block.id) {
        return {
          ...b,
          pageId: todayPageId,
          parentId: null,
          order: index,
          carriedFromDate: b.carriedFromDate || originDate,
        };
      }
      if (subIds.has(b.id)) {
        return {
          ...b,
          pageId: todayPageId,
        };
      }
      return b;
    });
  });

  // Normalize old sibling groups and Today's root
  for (const key of affectedParents) {
    const [pId, par] = key.split('::');
    nextBlocks = normalizeSiblingOrders(nextBlocks, pId, par === 'root' ? null : par);
  }
  nextBlocks = normalizeSiblingOrders(nextBlocks, todayPageId, null);

  return {
    pages: nextPages,
    blocks: nextBlocks,
    movedCount: rootsToMove.length,
  };
}

/**
 * Bulk moves all unchecked todo blocks (and their nested children) from one page
 * to another target page (e.g. Today -> Tomorrow night-before planning).
 */
export function moveUnfinishedTodosBetweenPages(
  blocks: Block[],
  fromPageId: string,
  toPageId: string
): { blocks: Block[]; movedCount: number } {
  if (fromPageId === toPageId) return { blocks, movedCount: 0 };

  const uncheckedIds = new Set(
    blocks
      .filter((b) => b.pageId === fromPageId && b.type === 'todo' && !b.checked)
      .map((b) => b.id)
  );
  if (uncheckedIds.size === 0) return { blocks, movedCount: 0 };

  const blockMap = new Map(blocks.map((b) => [b.id, b]));
  const hasUncheckedAncestor = (b: Block): boolean => {
    let curr = b.parentId ? blockMap.get(b.parentId) : undefined;
    while (curr) {
      if (uncheckedIds.has(curr.id)) return true;
      curr = curr.parentId ? blockMap.get(curr.parentId) : undefined;
    }
    return false;
  };

  const rootsToMove: Block[] = [];
  const walk = (parentId: string | null) => {
    const kids = getChildren(blocks, fromPageId, parentId);
    for (const kid of kids) {
      if (uncheckedIds.has(kid.id) && !hasUncheckedAncestor(kid)) {
        rootsToMove.push(kid);
      } else {
        walk(kid.id);
      }
    }
  };
  walk(null);

  if (rootsToMove.length === 0) return { blocks, movedCount: 0 };

  let nextBlocks = [...blocks];
  for (const root of rootsToMove) {
    nextBlocks = moveBlockToTarget(nextBlocks, root.id, toPageId, null, 'end', {
      clearCarriedFrom: true,
    });
  }
  return { blocks: nextBlocks, movedCount: rootsToMove.length };
}

export interface UnfinishedRootTodoEntry {
  block: Block;
  originPageId: string;
  subtaskCount: number;
}

/**
 * Collects unchecked root-level todo blocks across one or more pages (skipping
 * todos whose ancestor is also an unchecked todo being collected, so nested
 * subtasks stay attached to their parent).
 */
export function collectUnfinishedRootTodos(
  blocks: Block[],
  pageIds: string[]
): UnfinishedRootTodoEntry[] {
  if (pageIds.length === 0) return [];
  const pageIdSet = new Set(pageIds);
  const uncheckedIds = new Set(
    blocks
      .filter((b) => pageIdSet.has(b.pageId) && b.type === 'todo' && !b.checked)
      .map((b) => b.id)
  );
  if (uncheckedIds.size === 0) return [];

  const blockMap = new Map(blocks.map((b) => [b.id, b]));
  const hasUncheckedAncestor = (b: Block): boolean => {
    let curr = b.parentId ? blockMap.get(b.parentId) : undefined;
    while (curr) {
      if (uncheckedIds.has(curr.id)) return true;
      curr = curr.parentId ? blockMap.get(curr.parentId) : undefined;
    }
    return false;
  };

  const entries: UnfinishedRootTodoEntry[] = [];
  for (const pageId of pageIds) {
    const walk = (parentId: string | null) => {
      const kids = getChildren(blocks, pageId, parentId);
      for (const kid of kids) {
        if (uncheckedIds.has(kid.id) && !hasUncheckedAncestor(kid)) {
          const desc = getDescendantIds(blocks, kid.id);
          let subtaskCount = 0;
          for (const dId of desc) {
            const d = blockMap.get(dId);
            if (d && d.type === 'todo' && !d.checked) subtaskCount += 1;
          }
          entries.push({ block: kid, originPageId: pageId, subtaskCount });
        } else {
          walk(kid.id);
        }
      }
    };
    walk(null);
  }
  return entries;
}

export function getBlockLabel(type: BlockType): string {
  switch (type) {
    case 'todo':
      return 'Task';
    case 'text':
      return 'Text';
    case 'h1':
      return 'Heading 1';
    case 'h2':
      return 'Heading 2';
    case 'h3':
      return 'Heading 3';
    case 'toggle':
      return 'Toggle list';
    case 'callout':
      return 'Callout';
    case 'bullet':
      return 'Bulleted list';
    case 'quote':
      return 'Quote';
    case 'divider':
      return 'Divider';
  }
}

export function createEmptyBlock(
  pageId: string,
  type: BlockType = 'todo',
  content = ''
): Block {
  return {
    id: createId('blk'),
    pageId,
    parentId: null,
    order: 0,
    type,
    content,
    checked: type === 'todo' ? false : undefined,
    collapsed: type === 'toggle' ? false : undefined,
    calloutTone: type === 'callout' ? 'neutral' : undefined,
    createdAt: Date.now(),
  };
}
