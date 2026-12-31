import {
  normalizeHomeEntryOrder,
  type HomeEntryKey,
  type HomeEntryVisibility
} from './storage/settingsStorage';

export interface DragItemRect {
  top: number;
  height: number;
}

/**
 * 根据完整顺序与当前可见开关，返回应展示的有序入口 Key 列表。
 * 始终先归一化完整顺序，确保不会出现重复或非法 Key。
 */
export function resolveVisibleHomeEntryOrder(
  fullOrder: readonly string[] | undefined,
  visibility: HomeEntryVisibility
): HomeEntryKey[] {
  return normalizeHomeEntryOrder(fullOrder).filter((key) => visibility[key] !== false);
}

/**
 * 将当前可见卡片中 `fromIndex` 拖拽落位到 `toIndex`，并写回完整 12 项顺序。
 * 隐藏项严格留在自身原位槽位，待用户在设置页重新开启时可按原相对顺位恢复、不丢失不错乱。
 */
export function reorderVisibleHomeEntries(
  fullOrder: readonly string[] | undefined,
  visibleKeys: readonly HomeEntryKey[],
  fromIndex: number,
  toIndex: number
): HomeEntryKey[] {
  const normalizedFull = normalizeHomeEntryOrder(fullOrder);
  if (
    visibleKeys.length < 2
    || !Number.isInteger(fromIndex)
    || !Number.isInteger(toIndex)
    || fromIndex === toIndex
    || fromIndex < 0
    || toIndex < 0
    || fromIndex >= visibleKeys.length
    || toIndex >= visibleKeys.length
  ) {
    return normalizedFull;
  }

  const nextVisible = [...visibleKeys];
  const [moved] = nextVisible.splice(fromIndex, 1);
  nextVisible.splice(toIndex, 0, moved);

  const visibleSet = new Set<HomeEntryKey>(visibleKeys);
  let cursor = 0;
  return normalizeHomeEntryOrder(
    normalizedFull.map((key) => {
      if (!visibleSet.has(key)) return key;
      const replacement = nextVisible[cursor];
      cursor += 1;
      return replacement ?? key;
    })
  );
}

/**
 * 根据拖拽起始快照矩形和纵向位移，计算当前应插入的目标索引（纯函数，适配不等高卡片）。
 * 比较被拖卡片中心点与其余卡片中线，单调无抖动。
 */
export function computeDragTargetIndex(
  rects: ReadonlyArray<DragItemRect>,
  dragIndex: number,
  deltaY: number
): number {
  const count = rects.length;
  if (count < 2 || dragIndex < 0 || dragIndex >= count || !Number.isFinite(deltaY)) {
    return Math.max(0, Math.min(count - 1, dragIndex));
  }
  const dragged = rects[dragIndex];
  const dragCenter = dragged.top + dragged.height / 2 + deltaY;
  let target = dragIndex;

  if (deltaY > 0) {
    for (let i = dragIndex + 1; i < count; i += 1) {
      const mid = rects[i].top + rects[i].height / 2;
      if (dragCenter > mid) {
        target = i;
      } else {
        break;
      }
    }
  } else if (deltaY < 0) {
    for (let i = dragIndex - 1; i >= 0; i -= 1) {
      const mid = rects[i].top + rects[i].height / 2;
      if (dragCenter < mid) {
        target = i;
      } else {
        break;
      }
    }
  }
  return target;
}

/**
 * 计算拖拽预览时，第 `index` 张非拖拽卡片应通过纯 GPU `translate3d(0, Y, 0)` 让位的像素偏移。
 * `dragSpan = dragged.height + gap`，保证不等高卡片也能像素级对齐落位零跳动。
 */
export function computeSiblingShiftY(
  index: number,
  dragIndex: number,
  targetIndex: number,
  dragSpan: number
): number {
  if (index === dragIndex || dragIndex === targetIndex || !Number.isFinite(dragSpan) || dragSpan <= 0) {
    return 0;
  }
  if (targetIndex > dragIndex && index > dragIndex && index <= targetIndex) {
    return -dragSpan;
  }
  if (targetIndex < dragIndex && index >= targetIndex && index < dragIndex) {
    return dragSpan;
  }
  return 0;
}

/**
 * 计算松手瞬间，被拖拽卡片从起始位置平滑落到目标槽位所需的最终 `translateY`（px）。
 */
export function computeSettleDeltaY(
  rects: ReadonlyArray<DragItemRect>,
  dragIndex: number,
  targetIndex: number
): number {
  const count = rects.length;
  if (
    count < 2
    || dragIndex < 0
    || dragIndex >= count
    || targetIndex < 0
    || targetIndex >= count
    || dragIndex === targetIndex
  ) {
    return 0;
  }
  const dragged = rects[dragIndex];
  const target = rects[targetIndex];
  if (targetIndex > dragIndex) {
    return target.top + target.height - dragged.height - dragged.top;
  }
  return target.top - dragged.top;
}
