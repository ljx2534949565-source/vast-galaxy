/**
 * 边缘橡皮筋纯物理与手势策略模块（Phase A3-4b-3-fix）
 * 零 DOM 副作用、零全局可变状态：
 * - 双曲渐近阻尼与反函数（丝滑渐近无硬墙、回弹/撞墙中途无缝接管）
 * - 高速惯性撞墙速度采样、衰减估算与冲击深度映射（100% 恢复稳定版撞墙弹回）
 * - 临界阻尼单帧 rAF 回弹模型（280–350ms 无过冲抖动）
 * - 方向锁与 DPR 浮点兼容的顶/底边界与嵌套可滚子容器让权判定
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

export interface VelocitySample {
  y: number;
  t: number;
}

export const BOUNCE_MAX_PULL = 76;            // 可滚页单向最大拉距（64–84px 甜点区间）
export const BOUNCE_SHORT_MAX_PULL = 26;      // 短页仅顶部克制微阻尼，底部完全静默防露白
export const BOUNCE_RESIST_K = 0.0072;        // 初始跟手率 M*k ≈ 0.55，平滑递增无硬截断
export const AXIS_DEADZONE_PX = 6;            // 6–8px 方向判定死区
export const PRE_PREVENT_SLOP_PX = 3;         // 触边外拉抢先防 cancelable=false 阈值（早于高 DPR WebView ~5.3px slop）
export const TOP_EDGE_EPS = 2.5;              // 兼容 2x/3x DPR 滚动浮点残留（与稳定版 3px 齐平）
export const BOTTOM_EDGE_EPS = 2.5;
export const SCROLLABLE_EPS = 3;
export const REBOUND_MIN_MS = 280;
export const REBOUND_MAX_MS = 350;            // 280–360ms 临界阻尼回弹区间
export const REBOUND_OMEGA = 7.0;
export const SETTLE_EPS_PX = 0.15;

// 高速惯性撞墙回弹参数（对齐稳定版并升级为双曲平滑限幅）
export const FLING_SAMPLE_WINDOW_MS = 140;
export const FLING_MIN_DT_MS = 10;
export const FLING_MAX_DT_MS = 220;
export const FLING_MIN_SPEED = 0.28;          // 抬手最低有效惯性速度（px/ms）
export const FLING_IMPACT_MIN = 0.14;         // 撞墙最低触发速度（px/ms）
export const FLING_WATCH_MS = 1600;           // 惯性观察最长窗口（ms）
export const FLING_TAU = 260;                 // 安卓惯性减速指数时间常数（ms）
export const WALL_HIT_MIN_SCROLLABLE_PX = 24; // 低于此可滚距离视为短页，绝不误触发撞墙弹回
export const WALL_HIT_MIN_PX = 14;
export const WALL_HIT_MAX_PX = 68;
export const WALL_HIT_GAIN = 90;
export const WALL_HIT_RISE_MS = 135;          // 撞墙瞬间先压出的弹性起跳耗时（ms）

const REBOUND_END_FACTOR = (1 + REBOUND_OMEGA) * Math.exp(-REBOUND_OMEGA);

/** 渐近双曲阻尼曲线：offset = maxPull * (1 - 1 / (1 + pull * k)) */
export function dampPull(pull: number, maxPull = BOUNCE_MAX_PULL, k = BOUNCE_RESIST_K): number {
  if (!Number.isFinite(pull) || pull <= 0 || !Number.isFinite(maxPull) || maxPull <= 0 || k <= 0) return 0;
  return Math.min(maxPull, Math.max(0, maxPull * (1 - 1 / (1 + pull * k))));
}

/** dampPull 解析反函数：用于回弹/撞墙中途无缝接管与回推反手再拉零跳变 */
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

/** 精确判定滚顶/滚底与可滚态（兼容高 DPR 浮点残留，顶 <= 2.5px，底 >= scrollHeight - 2.5px） */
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

/**
 * 抬手瞬时速度（px/ms）：
 * 正数 = 手指上滑（内容向下朝底部撞去），负数 = 手指下滑（内容向上朝顶部撞去）。
 */
export function computeReleaseVelocity(samples: readonly VelocitySample[]): number {
  if (!samples || samples.length < 2) return 0;
  const first = samples[0];
  const last = samples[samples.length - 1];
  const dt = last.t - first.t;
  if (!Number.isFinite(dt) || dt < FLING_MIN_DT_MS || dt > FLING_MAX_DT_MS) return 0;
  const velocity = (first.y - last.y) / dt;
  return Number.isFinite(velocity) ? velocity : 0;
}

/** 惯性指数衰减兜底速度（px/ms） */
export function computeDecayedSpeed(launchSpeed: number, elapsedMs: number, tau = FLING_TAU): number {
  if (!Number.isFinite(launchSpeed) || tau <= 0) return 0;
  return Math.abs(launchSpeed) * Math.exp(-Math.max(0, elapsedMs) / tau);
}

/** 按撞墙瞬时速度计算平滑限幅的冲击顶点（px），低速返回 0 不误触 */
export function computeWallHitPeak(impactSpeed: number): number {
  if (!Number.isFinite(impactSpeed) || impactSpeed < FLING_IMPACT_MIN) return 0;
  const scaled = dampPull(impactSpeed * WALL_HIT_GAIN, WALL_HIT_MAX_PX, 0.012);
  return Math.min(WALL_HIT_MAX_PX, Math.max(WALL_HIT_MIN_PX, scaled));
}

/** 撞墙起跳阶段（先压出再回弹）：二次缓出 1 - (1 - t)^2 */
export function computeWallHitRiseOffset(
  edge: BounceEdge,
  peak: number,
  elapsedMs: number,
  durationMs = WALL_HIT_RISE_MS
): number {
  if (!Number.isFinite(peak) || peak <= 0) return 0;
  const t = durationMs > 0 ? Math.min(1, Math.max(0, elapsedMs / durationMs)) : 1;
  const eased = 1 - (1 - t) * (1 - t);
  const sign = edge === 'top' ? 1 : -1;
  return sign * peak * eased;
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

/** 单步拖拽演进：外拉走渐近阻尼，回推 1:1 跟手并反算 virtualPull，推过零点标记 exited */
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
