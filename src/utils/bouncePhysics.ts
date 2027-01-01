/**
 * 边缘橡皮筋纯物理与手势策略模块（Phase A3-4b-3）
 * 零 DOM 副作用、零全局可变状态：双曲渐近阻尼、临界阻尼回弹、方向锁与边界/嵌套让权判定。
 */

export type BounceEdge = 'top' | 'bottom';
export type AxisLock = 'x' | 'y' | null;

export interface ScrollMetrics {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
}

export interface EdgeState {
  scrollable: boolean;
  atTop: boolean;
  atBottom: boolean;
}

export interface BounceEngagement {
  edge: BounceEdge;
  maxPull: number;
}

export interface BounceStepResult {
  offset: number;
  virtualPull: number;
  exited: boolean;
}

export const BOUNCE_MAX_PULL = 76;       // 可滚页单向最大拉距（64–84px 甜点区间）
export const BOUNCE_SHORT_MAX_PULL = 26; // 短页仅顶部克制微阻尼，底部完全静默防露白
export const BOUNCE_RESIST_K = 0.0072;   // 初始跟手率 M*k ≈ 0.55，平滑递增无硬截断
export const AXIS_DEADZONE_PX = 7;       // 6–8px 方向判定死区
export const TOP_EDGE_EPS = 0.5;
export const BOTTOM_EDGE_EPS = 1.5;
export const SCROLLABLE_EPS = 1.5;
export const REBOUND_MIN_MS = 280;
export const REBOUND_MAX_MS = 350;       // 280–360ms 临界阻尼回弹区间
export const REBOUND_OMEGA = 7.0;
export const SETTLE_EPS_PX = 0.15;

const REBOUND_END_FACTOR = (1 + REBOUND_OMEGA) * Math.exp(-REBOUND_OMEGA);

/** 渐近双曲阻尼曲线：offset = maxPull * (1 - 1 / (1 + pull * k)) */
export function dampPull(pull: number, maxPull = BOUNCE_MAX_PULL, k = BOUNCE_RESIST_K): number {
  if (!Number.isFinite(pull) || pull <= 0 || !Number.isFinite(maxPull) || maxPull <= 0 || k <= 0) return 0;
  return Math.min(maxPull, Math.max(0, maxPull * (1 - 1 / (1 + pull * k))));
}

/** dampPull 解析反函数：用于回弹中途无缝接管与回推反手再拉零跳变 */
export function invertDampPull(offset: number, maxPull = BOUNCE_MAX_PULL, k = BOUNCE_RESIST_K): number {
  if (!Number.isFinite(offset) || offset <= 0 || !Number.isFinite(maxPull) || maxPull <= 0 || k <= 0) return 0;
  const safe = Math.min(offset, maxPull * 0.995);
  return safe / (k * (maxPull - safe));
}

export function resistPull(over: number, maxPull = BOUNCE_MAX_PULL): number {
  return dampPull(over, maxPull, BOUNCE_RESIST_K);
}

/** 方向锁与死区：死区内返回 null；离开死区横向占优则锁定 x 永久让权 */
export function resolveAxisLock(dx: number, dy: number, deadzone = AXIS_DEADZONE_PX): AxisLock {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < deadzone && absY < deadzone) return null;
  return absX > absY ? 'x' : 'y';
}

/** 精确判定滚顶/滚底与可滚态（顶 <= 0.5px，底 scrollTop + clientHeight >= scrollHeight - 1.5px） */
export function getScrollEdgeState(metrics: ScrollMetrics): EdgeState {
  const scrollTop = Math.max(0, Number(metrics.scrollTop) || 0);
  const clientHeight = Math.max(0, Number(metrics.clientHeight) || 0);
  const scrollHeight = Math.max(0, Number(metrics.scrollHeight) || 0);
  const scrollable = scrollHeight - clientHeight > SCROLLABLE_EPS;
  return {
    scrollable,
    atTop: scrollTop <= TOP_EDGE_EPS,
    atBottom: scrollable && scrollTop + clientHeight >= scrollHeight - BOTTOM_EDGE_EPS
  };
}

/** 根据边界状态与纵向位移决定是否接入橡皮筋及拉距上限 */
export function resolveBounceEngagement(edgeState: EdgeState, dy: number): BounceEngagement | null {
  if (!Number.isFinite(dy) || dy === 0) return null;
  if (dy > 0 && edgeState.atTop) {
    return { edge: 'top', maxPull: edgeState.scrollable ? BOUNCE_MAX_PULL : BOUNCE_SHORT_MAX_PULL };
  }
  if (dy < 0 && edgeState.scrollable && edgeState.atBottom) {
    return { edge: 'bottom', maxPull: BOUNCE_MAX_PULL };
  }
  return null;
}

/** 仅在合成器尚未接管原生滚动（cancelable）或已阻断原生滚动时允许接管 */
export function canEngageEdgeDrag(cancelable: boolean, isNativeBlocked: boolean): boolean {
  return cancelable || isNativeBlocked;
}

/** 嵌套可滚子容器在当前方向未达自身边界时返回 true（外层必须让权） */
export function canScrollerConsumeDelta(metrics: ScrollMetrics, dy: number): boolean {
  if (!Number.isFinite(dy) || dy === 0) return false;
  const state = getScrollEdgeState(metrics);
  return state.scrollable && (dy > 0 ? !state.atTop : !state.atBottom);
}

/** 临界阻尼弹簧归一化衰减系数：t=0 -> 1，t=1 -> 0，严格单调无过冲 */
export function reboundDecay(progress: number): number {
  if (!Number.isFinite(progress) || progress <= 0) return 1;
  if (progress >= 1) return 0;
  const raw = (1 + REBOUND_OMEGA * progress) * Math.exp(-REBOUND_OMEGA * progress);
  return Math.max(0, (raw - REBOUND_END_FACTOR) / (1 - REBOUND_END_FACTOR));
}

export function reboundDurationMs(absOffset: number): number {
  if (!Number.isFinite(absOffset) || absOffset <= 0) return REBOUND_MIN_MS;
  const ratio = Math.min(1, Math.max(0, absOffset / BOUNCE_MAX_PULL));
  return Math.round(REBOUND_MIN_MS + ratio * (REBOUND_MAX_MS - REBOUND_MIN_MS));
}

export function computeReboundOffset(startOffset: number, elapsedMs: number, durationMs: number): number {
  if (!Number.isFinite(startOffset) || startOffset === 0) return 0;
  if (!Number.isFinite(durationMs) || durationMs <= 0 || elapsedMs >= durationMs) return 0;
  const next = startOffset * reboundDecay(Math.max(0, elapsedMs) / durationMs);
  return Math.abs(next) < SETTLE_EPS_PX ? 0 : next;
}

/** 单步拖拽演进：外拉走渐近阻尼，回推 1:1 跟手并反算 virtualPull，推过零点立刻退出 */
export function stepBounceOffset(
  currentOffset: number,
  virtualPull: number,
  edge: BounceEdge,
  deltaY: number,
  maxPull = BOUNCE_MAX_PULL,
  k = BOUNCE_RESIST_K
): BounceStepResult {
  const sign = edge === 'top' ? 1 : -1;
  const outward = sign * deltaY;
  if (outward >= 0) {
    const nextPull = Math.max(0, virtualPull + outward);
    const nextAbs = dampPull(nextPull, maxPull, k);
    return { offset: nextAbs > 0 ? sign * nextAbs : 0, virtualPull: nextPull, exited: false };
  }
  const nextAbs = Math.abs(currentOffset) + outward;
  if (nextAbs <= 0) return { offset: 0, virtualPull: 0, exited: true };
  return { offset: sign * nextAbs, virtualPull: invertDampPull(nextAbs, maxPull, k), exited: false };
}
