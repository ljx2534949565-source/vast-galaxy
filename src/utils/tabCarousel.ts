/**
 * 主界面 4 Tab 零闪屏 2.5D 旋转木马纯几何与手势策略模块（Phase A3-4b-4）
 *
 * Android Chromium WebView 零闪屏设计原则：
 * 1. 绝不使用 `transform-style: preserve-3d` 或外层 `perspective` 容器（规避与 backdrop-filter 嵌套闪白/玻璃击穿）；
 * 2. 仅驱动单平面独立透视矩阵 `perspective(1200px) translate3d(tx, 0, 0) rotateY(deg) scale(s)` + 克制 `opacity`；
 * 3. 左右相邻两页以内侧接缝为视觉枢纽（左页 100% 50%、右页 0% 50%），外侧向后微倾（±19deg），自然形成凸面旋转木马；
 * 4. 任何切页（含跨格直达 AI ↔ 音乐）仅激活「离场页 + 入场页」2 张面板，其余面板保持隐藏零重绘；
 * 5. 首尾端（AI 左拉 / 音乐右拉）复用与 A3-4b-3 同源的渐近双曲阻尼，手势方向锁与纵向橡皮筋严格互斥。
 */

export type CarouselDir = 1 | -1;
export type CarouselAxis = 'x' | 'y' | null;

export interface CarouselPose {
  transform: string;
  transformOrigin: string;
  opacity: number;
  zIndex: number;
}

export interface CarouselPair {
  from: number;
  to: number;
  dir: CarouselDir;
  /** 仅包含实际参与转场的面板（最多 2 张；边界阻尼态仅 1 张） */
  liveTabs: number[];
  directJump: boolean;
  blocked: boolean;
}

export interface CarouselCommitRule {
  commitAt: number;
  flickAt: number;
  flickSpeed: number;
}

export const CAROUSEL_PERSPECTIVE_PX = 1200;
/** 峰值旋转角：克制在 ±16° ~ ±22° 零撕裂区间 */
export const CAROUSEL_MAX_ANGLE_DEG = 19;
/** 退场缩放下限：0.90 ~ 1.0 区间 */
export const CAROUSEL_MIN_SCALE = 0.91;
/** 纵深透明度下限：0.68 ~ 1.0 区间 */
export const CAROUSEL_MIN_OPACITY = 0.72;
/** 弧面紧凑系数与末端补推（确保离场页在 p=1 时完全离开视口） */
export const CAROUSEL_SPREAD = 0.96;
export const CAROUSEL_TAIL_PUSH = 0.1;
/** 与全站对齐的物理阻尼曲线 */
export const CAROUSEL_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
/** 点击底栏直达时长（300–360ms） */
export const CAROUSEL_DIRECT_MS = 320;
/** 拖拽松手吸附/回弹时长区间 */
export const CAROUSEL_SETTLE_MIN_MS = 240;
export const CAROUSEL_SETTLE_MAX_MS = 340;
/** 低动效降级淡切时长 */
export const CAROUSEL_REDUCED_MS = 180;
/** 与 useContentBounce 对齐的 6–8px 死区与横向主导比（|dx| > |dy| * 1.15） */
export const CAROUSEL_DEADZONE_PX = 7;
export const CAROUSEL_AXIS_RATIO = 1.15;
export const CAROUSEL_EDGE_GUARD_PX = 28;
/** 首尾边界渐近阻尼最大位移占比与双曲阻力系数 */
export const CAROUSEL_BOUNDARY_MAX_RATIO = 0.18;
export const CAROUSEL_BOUNDARY_K = 0.0055;

export const CAROUSEL_COMMIT_RULE: CarouselCommitRule = {
  commitAt: 0.32,
  flickAt: 0.08,
  flickSpeed: 0.28
};

/** 无条件让权白名单选择器（输入/滑块/横滚/三颗悬浮球/底栏/长按拖拽/弹窗/全屏AI输入栏） */
export const CAROUSEL_EXEMPT_SELECTOR = [
  'input, textarea, select, [contenteditable="true"], [contenteditable=""]',
  '[role="slider"], uni-slider, .uni-slider, .dim-slider, .slider-block, .player-slider',
  '[data-no-tab-swipe], [data-horizontal-scroll], .md-table, .md-pre, .fav-tabs',
  '.music-orb, #global-music-orb-root, .ai-agent-orb-root, #global-ai-orb-root, .aao-orb-anchor, .aao-drawer, .aao-drawer-mask, .session-mistake-root, .mistake-orb-anchor',
  '.bottom-nav, .nav-layer, .composer',
  '.today-sort-list.is-dragging-list, .today-sort-item.is-dragging, .is-dragging',
  '[role="dialog"], [aria-modal="true"], .ui-glass-modal-mask, .ui-bottom-sheet-mask, .daily-report-mask, .story-theater-mask, .ai-mask, .word-ai-mask, .sheet-mask, .session-drawer-mask, .cit-lightbox-mask'
].join(', ');

const round = (n: number, digits = 4): number => {
  const factor = 10 ** digits;
  const val = Math.round(n * factor) / factor;
  return val === 0 ? 0 : val;
};

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

const smootherstep01 = (v: number): number => {
  const t = clamp01(v);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

/**
 * 精确求值 cubic-bezier(0.22, 1, 0.36, 1)，用于单帧 rAF 吸附/直达动画，
 * 避免依赖 CSS transition 导致的打断失步与尾帧重排。
 */
export function evalCarouselEasing(t: number): number {
  const xTarget = clamp01(t);
  if (xTarget === 0 || xTarget === 1) return xTarget;

  const x1 = 0.22;
  const y1 = 1.0;
  const x2 = 0.36;
  const y2 = 1.0;

  const sampleX = (u: number) => ((1 - 3 * x2 + 3 * x1) * u + (3 * x2 - 6 * x1)) * u * u + 3 * x1 * u;
  const sampleDX = (u: number) => (3 * (1 - 3 * x2 + 3 * x1) * u + 2 * (3 * x2 - 6 * x1)) * u + 3 * x1;
  const sampleY = (u: number) => ((1 - 3 * y2 + 3 * y1) * u + (3 * y2 - 6 * y1)) * u * u + 3 * y1 * u;

  let u = xTarget;
  for (let i = 0; i < 6; i += 1) {
    const err = sampleX(u) - xTarget;
    const slope = sampleDX(u);
    if (Math.abs(err) < 1e-6 || Math.abs(slope) < 1e-6) break;
    u = clamp01(u - err / slope);
  }
  return clamp01(sampleY(u));
}

/**
 * 单平面 2.5D 旋转木马摆位计算（零 preserve-3d）：
 * - offset = 0：正对用户（transform 归零、scale=1、opacity=1）；
 * - offset < 0：位于左侧，以内侧右边 100% 50% 为枢纽向外微倾（rotateY < 0）；
 * - offset > 0：位于右侧，以内侧左边 0% 50% 为枢纽向外微倾（rotateY > 0）；
 * - reducedMotion=true：降级为无 3D 旋转的极简柔和透明度过渡。
 */
export function computeCarouselPose(
  offset: number,
  width: number,
  options?: { reducedMotion?: boolean }
): CarouselPose {
  const safeOffset = Number.isFinite(offset) ? Math.max(-1, Math.min(1, offset)) : 0;
  const abs = Math.abs(safeOffset);
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 390;

  if (options?.reducedMotion) {
    const opacity = round(1 - smootherstep01(abs), 4);
    return {
      transform: '',
      transformOrigin: '',
      opacity,
      zIndex: abs < 0.5 ? 20 : 10
    };
  }

  if (abs < 1e-4) {
    return {
      transform: `perspective(${CAROUSEL_PERSPECTIVE_PX}px) translate3d(0px, 0, 0) rotateY(0deg) scale(1)`,
      transformOrigin: '50% 50%',
      opacity: 1,
      zIndex: 20
    };
  }

  // 末端 15% 平滑补推至 1.06 屏宽，彻底把离场页推出视口边缘
  const tailT = clamp01((abs - 0.85) / 0.15);
  const tailSmooth = tailT * tailT * (3 - 2 * tailT);
  const tx = round(safeOffset * safeWidth * (CAROUSEL_SPREAD + CAROUSEL_TAIL_PUSH * tailSmooth), 2);
  const angle = round(safeOffset * CAROUSEL_MAX_ANGLE_DEG, 3);
  const scale = round(1 - (1 - CAROUSEL_MIN_SCALE) * abs, 4);

  // 尾端 3% 提前收敛至 opacity=1，杜绝落定瞬间 Backdrop Root 切换闪动
  const opacityT = clamp01((abs - 0.03) / 0.97);
  const opacity = round(1 - (1 - CAROUSEL_MIN_OPACITY) * smootherstep01(opacityT), 4);

  // 内侧接缝为旋转枢纽：左页锚右缘、右页锚左缘，构成无穿模凸面旋转木马
  const transformOrigin = safeOffset < 0 ? '100% 50%' : '0% 50%';
  const zIndex = 20 - Math.round(abs * 10);

  return {
    transform: `perspective(${CAROUSEL_PERSPECTIVE_PX}px) translate3d(${tx}px, 0, 0) rotateY(${angle}deg) scale(${scale})`,
    transformOrigin,
    opacity,
    zIndex
  };
}

/**
 * 解析参与本次转场的严格 2 面板组合：
 * 无论相邻滑动还是底栏跨格直达（如 AI ↔ 音乐），liveTabs 永不超过 2 项，
 * 非参与的中间 Tab 保持 display:none 零重绘。
 */
export function resolveCarouselPair(
  fromTab: number,
  toTab: number,
  tabOrder: readonly number[]
): CarouselPair | null {
  const fromPos = tabOrder.indexOf(fromTab);
  const toPos = tabOrder.indexOf(toTab);
  if (fromPos < 0 || toPos < 0) return null;
  if (fromTab === toTab) {
    return { from: fromTab, to: toTab, dir: 1, liveTabs: [fromTab], directJump: false, blocked: true };
  }
  const dir: CarouselDir = toPos > fromPos ? 1 : -1;
  const span = Math.abs(toPos - fromPos);
  return {
    from: fromTab,
    to: toTab,
    dir,
    liveTabs: [fromTab, toTab],
    directJump: span > 1,
    blocked: false
  };
}

/**
 * 给定主进度 progress ∈ [0, 1]（0=完全在 from，1=完全落到 to），
 * 计算离场页与入场页各自的归一化位移 offset ∈ [-1, 1]。
 */
export function panelOffsetsForProgress(
  progress: number,
  dir: CarouselDir,
  blocked: boolean
): { fromOffset: number; toOffset: number } {
  const p = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  const fromOffset = round(-dir * p, 4);
  const toOffset = blocked ? dir : round(dir * (1 - p), 4);
  return { fromOffset, toOffset };
}

/**
 * 首尾端渐近阻尼（与 A3-4b-3 bouncePhysics 同款双曲阻力曲线）：
 * 在最左端 AI 向右拉 / 最右端音乐向左拉时返回归一化微倾进度 ∈ [0, CAROUSEL_BOUNDARY_MAX_RATIO)。
 */
export function dampCarouselBoundary(rawSignedDx: number, width: number): number {
  if (!Number.isFinite(rawSignedDx) || rawSignedDx <= 0 || !Number.isFinite(width) || width <= 0) {
    return 0;
  }
  const maxPx = width * CAROUSEL_BOUNDARY_MAX_RATIO;
  const dampedPx = maxPx * (1 - 1 / (1 + rawSignedDx * CAROUSEL_BOUNDARY_K));
  return round(Math.min(CAROUSEL_BOUNDARY_MAX_RATIO, dampedPx / width), 4);
}

/**
 * 共享方向锁判定：
 * - 位移未越过 7px 死区返回 null；
 * - 横向主导（|dx| > |dy| * 1.15）锁定 'x' 交给旋转木马；
 * - 否则锁定 'y' 永久让权给原生滚动与 useContentBounce。
 */
export function resolveCarouselAxis(
  dx: number,
  dy: number,
  deadzone = CAROUSEL_DEADZONE_PX,
  ratio = CAROUSEL_AXIS_RATIO
): CarouselAxis {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < deadzone && absY < deadzone) return null;
  return absX > absY * ratio ? 'x' : 'y';
}

/** 松手吸附判定：过阈值或沿目标方向惯性速甩即翻页 */
export function shouldCommitCarousel(
  progress: number,
  alongSpeed: number,
  rule: CarouselCommitRule = CAROUSEL_COMMIT_RULE
): boolean {
  if (!Number.isFinite(progress) || progress <= 0) return false;
  if (progress >= rule.commitAt) return true;
  return progress >= rule.flickAt && Number.isFinite(alongSpeed) && alongSpeed >= rule.flickSpeed;
}

/** 计算手势松手收尾时长（240–340ms） */
export function carouselSettleMs(remainingProgress: number, reducedMotion = false): number {
  if (reducedMotion) return CAROUSEL_REDUCED_MS;
  const remain = clamp01(Math.abs(remainingProgress));
  return Math.round(CAROUSEL_SETTLE_MIN_MS + (CAROUSEL_SETTLE_MAX_MS - CAROUSEL_SETTLE_MIN_MS) * remain);
}

/** 计算底栏点击直达时长（统一单跳 320ms，低动效 180ms） */
export function carouselDirectMs(reducedMotion = false): number {
  return reducedMotion ? CAROUSEL_REDUCED_MS : CAROUSEL_DIRECT_MS;
}
