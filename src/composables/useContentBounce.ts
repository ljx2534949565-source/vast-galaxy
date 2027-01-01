/**
 * 页面边缘橡皮筋组合式引擎（Phase A3-4b-3-fix）
 *
 * 100% 对齐稳定版四大手感场景 + 零底栏劫持 + 现代无回流 rAF 架构：
 * 1. 顶/底边界反复连续拉动永不哑火：触边外拉 3px 抢先 preventDefault 防止高 DPR WebView 吞掉 cancelable，
 *    推回原位后由轻量 jsScroll 接续并支持再次抵边无缝重拉；
 * 2. 高速惯性滑动撞顶墙/撞底墙自动弹性回弹：passive scroll 实测撞边速度，按速度成比例先压后弹再柔和归位，
 *    短页/低速绝不误触；
 * 3. 单帧 rAF 临界阻尼回弹（280–350ms），回弹或撞墙中途手指再次按下瞬间无缝接管当前位置，归位即彻底清空内联样式；
 * 4. 精准挂载点 resolveBounceTargets 严格避开 BottomNav/悬浮球/吸顶栏，零 fixed 劫持、零 getBoundingClientRect 回流。
 */

import { getCurrentInstance, onBeforeUnmount, onUnmounted } from 'vue';
import {
  AXIS_DEADZONE_PX,
  BOUNCE_MAX_PULL,
  FLING_IMPACT_MIN,
  FLING_MIN_SPEED,
  FLING_SAMPLE_WINDOW_MS,
  FLING_WATCH_MS,
  PRE_PREVENT_SLOP_PX,
  SCROLLABLE_EPS,
  WALL_HIT_MIN_SCROLLABLE_PX,
  WALL_HIT_RISE_MS,
  canEngageEdgeDrag,
  canScrollerConsumeDelta,
  computeDecayedSpeed,
  computeReboundOffset,
  computeReleaseVelocity,
  computeWallHitPeak,
  computeWallHitRiseOffset,
  dampPull,
  getScrollEdgeState,
  invertDampPull,
  reboundDurationMs,
  resistPull,
  resolveAxisLock,
  resolveBounceEngagement,
  stepBounceOffset,
  type AxisLock,
  type BounceEdge,
  type EdgeState,
  type ScrollMetrics,
  type VelocitySample
} from '@/utils/bouncePhysics';
import { isScrollLocked } from '@/utils/scrollLock';

export { canEngageEdgeDrag, dampPull, resistPull };

const SCROLL_HOST_SELECTORS = ['uni-page-body', 'uni-page', '#app', 'uni-app'] as const;
const FIXED_CHROME_SELECTOR = '.nav-layer, .bottom-nav, .settings-head, .ai-head, .starmap-header-bar, .player-card';

export const EXEMPT_BOUNCE_SELECTOR = [
  'input, textarea, select, [contenteditable="true"], [contenteditable=""]',
  '[role="slider"], uni-slider, .uni-slider, .dim-slider, .slider-block, .player-slider',
  '.music-orb, #global-music-orb-root, .ai-agent-orb-root, #global-ai-orb-root, .aao-orb-anchor, .aao-drawer, .aao-drawer-mask, .session-mistake-root, .mistake-orb-anchor',
  '.bottom-nav, .nav-layer, .player-card, .composer',
  '.today-sort-list.is-dragging-list, .today-sort-item.is-dragging, .is-dragging',
  '.starmap-viewport, .starmap-page, [data-no-bounce], [data-horizontal-scroll]',
  '[role="dialog"], [aria-modal="true"], .ui-glass-modal-mask, .ui-bottom-sheet-mask, .daily-report-mask, .story-theater-mask, .radio-sleep-shield',
  '.word-ai-mask, .exam-customizer-mask, .exam-lore-mask, .reading-word-sheet-mask, .reading-import-mask, .ai-mask, .confirm-mask, .sheet-mask, .session-drawer-mask, .cit-lightbox-mask'
].join(', ');

export interface BounceDebugSnapshot {
  edge: BounceEdge | '';
  offset: number;
  mode: 'none' | 'drag' | 'rebound' | 'inertia';
  targets: number;
  speed: number;
  peak: number;
}

interface ScrollSnapshot extends ScrollMetrics {
  owner: Window | HTMLElement;
}

interface FlingWatcher {
  edge: BounceEdge;
  launchSpeed: number;
  startedAt: number;
  lastPos: number;
  lastAt: number;
  prevSpeed: number;
  recentSpeed: number;
  token: number;
}

const nowMs = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
const hasLayoutBox = (el: HTMLElement | null): el is HTMLElement =>
  !!el && (typeof el.getClientRects === 'function' ? el.getClientRects().length > 0 : true);

function toElement(node: EventTarget | null): Element | null {
  if (!node || typeof node !== 'object') return null;
  if ('nodeType' in node && (node as Node).nodeType === 1) return node as Element;
  return 'parentElement' in node ? (node as Node).parentElement : null;
}

function matchesExempt(el: Element | null): boolean {
  return !!el && typeof el.closest === 'function' && el.closest(EXEMPT_BOUNCE_SELECTOR) !== null;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isGloballyBlocked(): boolean {
  if (isScrollLocked()) return true;
  if (typeof document === 'undefined') return false;
  const cls = document.documentElement?.classList;
  if (cls && (cls.contains('keyboard-open') || cls.contains('keyboard-chat') || cls.contains('keyboard-ai-full'))) {
    return true;
  }
  if (typeof document.querySelector === 'function') {
    if (document.querySelector('.page.is-turning, .tab-track.is-turning, .today-sort-list.is-dragging-list, .is-dragging')) {
      return true;
    }
  }
  return false;
}

function resolveTouchTarget(event: TouchEvent): Element | null {
  const direct = toElement(event.target);
  if (direct) return direct;
  const p = event.touches?.[0];
  return p && typeof document !== 'undefined' && typeof document.elementFromPoint === 'function'
    ? document.elementFromPoint(p.clientX, p.clientY)
    : null;
}

/** 解析当前页面安全的内容位移节点（绝不命中包含 BottomNav / 吸顶顶栏 / 星图的容器） */
export function resolveBounceTargets(doc: Document = document): HTMLElement[] {
  const firstActive = typeof doc.querySelector === 'function' ? doc.querySelector<HTMLElement>('.tab-panel.is-on') : null;
  let activePanel: HTMLElement | null = hasLayoutBox(firstActive) ? firstActive : null;
  if (!activePanel && typeof doc.querySelectorAll === 'function') {
    activePanel = Array.from(doc.querySelectorAll<HTMLElement>('.tab-panel.is-on'))
      .find((el) => el.classList?.contains('tab-panel') && hasLayoutBox(el)) ?? null;
  }
  if (activePanel) {
    const activeContent = typeof activePanel.querySelector === 'function'
      ? activePanel.querySelector<HTMLElement>('.page-content')
      : null;
    if (hasLayoutBox(activeContent)) return [activeContent];
    const firstChild = activePanel.firstElementChild as HTMLElement | null;
    return hasLayoutBox(firstChild) && !matchesExempt(firstChild) ? [firstChild] : [activePanel];
  }
  if (typeof doc.querySelectorAll !== 'function') return [];
  const contents = Array.from(doc.querySelectorAll<HTMLElement>('.page-content')).filter(hasLayoutBox);
  if (contents.length > 0) return contents;
  return Array.from(doc.querySelectorAll<HTMLElement>('.page')).filter((el) => {
    if (!hasLayoutBox(el) || el.classList?.contains('has-nav') || el.classList?.contains('home-index-page') || el.classList?.contains('starmap-page') || matchesExempt(el)) {
      return false;
    }
    return !(typeof el.querySelector === 'function' && el.querySelector(FIXED_CHROME_SELECTOR));
  });
}

/**
 * 精准测量当前真实滚动宿主：
 * 优先信任 window / documentElement（防止 uni-page / #app 的 scrollTop=0 掩盖真实 window.scrollY）；
 * 仅在根文档不可滚或次级宿主自身发生滚动时才切换至次级宿主。
 */
function readScrollSnapshot(doc: Document = document): ScrollSnapshot {
  const viewH = (typeof window !== 'undefined' ? window.innerHeight : 0) || doc.documentElement?.clientHeight || 0;
  const docTop = Math.max(
    typeof window !== 'undefined' ? (window.scrollY || 0) : 0,
    doc.documentElement?.scrollTop || 0,
    doc.body?.scrollTop || 0
  );
  const docSh = Math.max(doc.documentElement?.scrollHeight || 0, doc.body?.scrollHeight || 0, viewH);
  const docMax = Math.max(0, docSh - viewH);

  let chosen: ScrollSnapshot = {
    owner: window,
    scrollTop: docTop,
    clientHeight: viewH,
    scrollHeight: docSh
  };

  if (typeof doc.querySelector === 'function') {
    let bestSubMax = docMax;
    for (const sel of SCROLL_HOST_SELECTORS) {
      const el = doc.querySelector<HTMLElement>(sel);
      if (!el) continue;
      const sh = Number(el.scrollHeight) || 0;
      const ch = Number(el.clientHeight) || viewH;
      const st = Number(el.scrollTop) || 0;
      const max = Math.max(0, sh - ch);
      if (st > 0 && max > SCROLLABLE_EPS) {
        return { owner: el, scrollTop: st, clientHeight: ch, scrollHeight: sh };
      }
      if (docMax <= SCROLLABLE_EPS && max > bestSubMax) {
        bestSubMax = max;
        chosen = { owner: el, scrollTop: st, clientHeight: ch, scrollHeight: sh };
      }
    }
  }
  return chosen;
}

function applyScrollToHost(owner: Window | HTMLElement, y: number, maxScroll: number): void {
  const clamped = Math.min(Math.max(0, maxScroll), Math.max(0, y));
  if (typeof HTMLElement !== 'undefined' && owner instanceof HTMLElement) {
    if (owner.scrollTop !== clamped) owner.scrollTop = clamped;
  } else if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    if ((window.scrollY || 0) !== clamped) window.scrollTo(0, clamped);
  }
}

/** 检查触点祖先链上的嵌套可滚子容器：若在当前方向未达自身边界则外层让权 */
function hasConsumingNestedScroller(hit: Element | null, dy: number): boolean {
  if (!hit || dy === 0 || typeof window === 'undefined') return false;
  let node = hit as HTMLElement | null;
  while (node && node !== document.body && node !== document.documentElement) {
    if (node.classList?.contains('page-content') || node.classList?.contains('page')) break;
    const sh = Number(node.scrollHeight) || 0;
    const ch = Number(node.clientHeight) || 0;
    if (sh > ch + SCROLLABLE_EPS) {
      let scrollable = (node.tagName || '').toUpperCase() === 'TEXTAREA';
      if (!scrollable && typeof window.getComputedStyle === 'function') {
        try {
          const oy = window.getComputedStyle(node).overflowY;
          scrollable = oy === 'auto' || oy === 'scroll' || oy === 'overlay';
        } catch {
          scrollable = false;
        }
      }
      if (scrollable && canScrollerConsumeDelta({ scrollTop: Number(node.scrollTop) || 0, clientHeight: ch, scrollHeight: sh }, dy)) {
        return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

function clearStyles(list: HTMLElement[]): void {
  for (const el of list) {
    el.style?.removeProperty('transform');
    el.style?.removeProperty('transition');
    el.style?.removeProperty('will-change');
  }
}

let activeDispose: (() => void) | null = null;

/** 挂载边缘橡皮筋（幂等单实例，返回 dispose；在组件 setup 内自动随卸载清理） */
export function useContentBounce(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  activeDispose?.();
  activeDispose = null;

  if (typeof document.querySelectorAll === 'function') {
    clearStyles(Array.from(document.querySelectorAll<HTMLElement>('.page-content, .page')));
  }

  let targets: HTMLElement[] = [];
  let stylesPrepared = false;
  let tracking = false;
  let yielded = false;
  let axis: AxisLock = null;
  let edge: BounceEdge | null = null;
  let activeMaxPull = BOUNCE_MAX_PULL;
  let nativeBlocked = false;
  let caughtFromAnim = false;
  let jsScroll = false;
  let jsScrollAnchorY = 0;
  let jsScrollBase = 0;
  let jsScrollMax = 0;
  let jsScrollOwner: Window | HTMLElement | null = null;
  let startEdgeState: EdgeState = { scrollable: false, atTop: true, atBottom: false };
  let startX = 0;
  let startY = 0;
  let lastY = 0;
  let startTarget: Element | null = null;
  let currentOffset = 0;
  let virtualPull = 0;
  let lastPainted = Number.NaN;
  let paintRaf = 0;
  let reboundRaf = 0;
  let inertiaRaf = 0;
  let mode: BounceDebugSnapshot['mode'] = 'none';
  let fling: FlingWatcher | null = null;
  let flingToken = 0;
  let flingTimer: ReturnType<typeof setTimeout> | 0 = 0;
  const samples: VelocitySample[] = [];

  const debug: BounceDebugSnapshot = { edge: '', offset: 0, mode: 'none', targets: 0, speed: 0, peak: 0 };
  (window as unknown as { __bounce?: BounceDebugSnapshot }).__bounce = debug;

  const syncDebug = () => {
    debug.edge = edge ?? '';
    debug.offset = Math.round(Math.abs(currentOffset) * 10) / 10;
    debug.mode = mode;
    debug.targets = targets.length;
  };

  const cancelRafs = () => {
    if (paintRaf) { cancelAnimationFrame(paintRaf); paintRaf = 0; }
    if (reboundRaf) { cancelAnimationFrame(reboundRaf); reboundRaf = 0; }
    if (inertiaRaf) { cancelAnimationFrame(inertiaRaf); inertiaRaf = 0; }
  };

  const stopFling = () => {
    flingToken += 1;
    fling = null;
    if (flingTimer) {
      clearTimeout(flingTimer);
      flingTimer = 0;
    }
  };

  function pushSample(y: number, eventTs?: number): void {
    const rawT = typeof eventTs === 'number' && Number.isFinite(eventTs) && eventTs > 0 ? eventTs : nowMs();
    const prevT = samples.length ? samples[samples.length - 1].t : 0;
    const t = samples.length && rawT < prevT ? nowMs() : rawT;
    samples.push({ y, t });
    while (samples.length > 2 && t - samples[0].t > FLING_SAMPLE_WINDOW_MS) {
      samples.shift();
    }
  }

  function applyOffset(offset: number): void {
    if (!targets.length) return;
    if (offset === 0) {
      clearStyles(targets);
      stylesPrepared = false;
      lastPainted = 0;
      return;
    }
    if (!stylesPrepared) {
      for (const el of targets) {
        el.style?.setProperty('will-change', 'transform');
        el.style?.removeProperty('transition');
      }
      stylesPrepared = true;
    }
    if (offset === lastPainted) return;
    lastPainted = offset;
    const value = `translate3d(0, ${offset.toFixed(2)}px, 0)`;
    for (const el of targets) el.style?.setProperty('transform', value, 'important');
  }

  function schedulePaint(): void {
    if (paintRaf) return;
    if (typeof requestAnimationFrame !== 'function') { applyOffset(currentOffset); return; }
    paintRaf = requestAnimationFrame(() => { paintRaf = 0; applyOffset(currentOffset); });
  }

  function resetHard(): void {
    stopFling();
    cancelRafs();
    clearStyles(targets);
    targets = [];
    stylesPrepared = false;
    tracking = false;
    yielded = false;
    axis = null;
    edge = null;
    nativeBlocked = false;
    caughtFromAnim = false;
    jsScroll = false;
    jsScrollOwner = null;
    startTarget = null;
    currentOffset = 0;
    virtualPull = 0;
    lastPainted = Number.NaN;
    mode = 'none';
    debug.speed = 0;
    debug.peak = 0;
    syncDebug();
  }

  /** 推回零点时若原生滚动已被 preventDefault 阻断，由 jsScroll 1:1 接管滚动并支持再触边重拉 */
  function handBackToScroll(currentY: number): void {
    cancelRafs();
    clearStyles(targets);
    stylesPrepared = false;
    lastPainted = Number.NaN;
    edge = null;
    currentOffset = 0;
    virtualPull = 0;
    caughtFromAnim = false;
    mode = 'none';

    const snap = readScrollSnapshot(document);
    const maxScroll = Math.max(0, snap.scrollHeight - snap.clientHeight);
    if (nativeBlocked && maxScroll > SCROLLABLE_EPS) {
      jsScroll = true;
      jsScrollAnchorY = currentY;
      jsScrollBase = snap.scrollTop;
      jsScrollMax = maxScroll;
      jsScrollOwner = snap.owner;
    } else {
      jsScroll = false;
      jsScrollOwner = null;
    }
    syncDebug();
  }

  function commitDragDelta(event: TouchEvent, deltaY: number, currentY: number): void {
    if (!edge) return;
    if (event.cancelable !== false) {
      event.preventDefault();
      nativeBlocked = true;
    }
    const stepped = stepBounceOffset(currentOffset, virtualPull, edge, deltaY, activeMaxPull);
    if (stepped.exited) {
      // 刚离死区 offset=0 遇到 1px 轻微回抖时不误判退出，真正向内推过零点才交还滚动
      if (currentOffset === 0 && Math.abs(deltaY) < 2) return;
      handBackToScroll(currentY);
      return;
    }
    currentOffset = stepped.offset;
    virtualPull = stepped.virtualPull;
    mode = 'drag';
    schedulePaint();
    syncDebug();
  }

  function startRebound(): void {
    stopFling();
    cancelRafs();
    tracking = false;
    yielded = false;
    axis = null;
    nativeBlocked = false;
    caughtFromAnim = false;
    jsScroll = false;
    jsScrollOwner = null;
    startTarget = null;
    if (!targets.length || currentOffset === 0 || isGloballyBlocked() || prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      resetHard();
      return;
    }
    const startOffset = currentOffset;
    const duration = reboundDurationMs(Math.abs(startOffset));
    let startedAt = nowMs();
    let firstFrame = true;
    mode = 'rebound';
    syncDebug();

    const step = (ts?: number) => {
      reboundRaf = 0;
      if (isGloballyBlocked() || prefersReducedMotion()) { resetHard(); return; }
      const frameTime = typeof ts === 'number' && Number.isFinite(ts) ? ts : nowMs();
      if (firstFrame) {
        firstFrame = false;
        if (frameTime < startedAt || frameTime - startedAt > 1000) startedAt = frameTime;
      }
      const next = computeReboundOffset(startOffset, Math.max(0, frameTime - startedAt), duration);
      currentOffset = next;
      if (next === 0) { resetHard(); return; }
      applyOffset(next);
      syncDebug();
      reboundRaf = requestAnimationFrame(step);
    };
    reboundRaf = requestAnimationFrame(step);
  }

  /** 高速惯性撞墙动画：先用 135ms 二次缓出顺势压出弹性顶点，再无缝衔接临界阻尼回弹归零 */
  function playWallHit(direction: BounceEdge, peak: number): void {
    stopFling();
    cancelRafs();
    if (peak <= 0 || isGloballyBlocked() || prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      resetHard();
      return;
    }
    const resolved = resolveBounceTargets(document);
    if (!resolved.length) {
      resetHard();
      return;
    }
    targets = resolved;
    edge = direction;
    activeMaxPull = BOUNCE_MAX_PULL;
    currentOffset = 0;
    lastPainted = Number.NaN;
    stylesPrepared = false;
    mode = 'inertia';
    debug.peak = Math.round(peak * 10) / 10;
    syncDebug();

    let startedAt = nowMs();
    let firstFrame = true;
    const rise = (ts?: number) => {
      inertiaRaf = 0;
      if (tracking || isGloballyBlocked() || prefersReducedMotion()) {
        if (!tracking) resetHard();
        return;
      }
      const frameTime = typeof ts === 'number' && Number.isFinite(ts) ? ts : nowMs();
      if (firstFrame) {
        firstFrame = false;
        if (frameTime < startedAt || frameTime - startedAt > 1000) startedAt = frameTime;
      }
      const elapsed = Math.max(0, frameTime - startedAt);
      const next = computeWallHitRiseOffset(direction, peak, elapsed, WALL_HIT_RISE_MS);
      currentOffset = next;
      applyOffset(next);
      syncDebug();
      if (elapsed >= WALL_HIT_RISE_MS) {
        startRebound();
        return;
      }
      inertiaRaf = requestAnimationFrame(rise);
    };
    inertiaRaf = requestAnimationFrame(rise);
  }

  /** passive scroll 监听检测高速惯性是否真正撞上顶墙或底墙（零 getBoundingClientRect） */
  function checkFling(): void {
    if (!fling || tracking) return;
    if (isGloballyBlocked() || prefersReducedMotion()) {
      stopFling();
      return;
    }
    const now = nowMs();
    if (now - fling.startedAt > FLING_WATCH_MS) {
      stopFling();
      return;
    }
    const snap = readScrollSnapshot(document);
    const maxScroll = Math.max(0, snap.scrollHeight - snap.clientHeight);
    if (maxScroll < WALL_HIT_MIN_SCROLLABLE_PX) {
      stopFling();
      return;
    }
    const pos = snap.scrollTop;
    const dt = now - fling.lastAt;
    if (dt >= 8 && dt <= 200) {
      const instant = Math.abs(pos - fling.lastPos) / dt;
      if (instant < 8) {
        fling.prevSpeed = fling.recentSpeed;
        fling.recentSpeed = instant;
      }
    }
    fling.lastPos = pos;
    fling.lastAt = now;

    const edgeState = getScrollEdgeState(snap);
    const hitWall = fling.edge === 'top' ? edgeState.atTop : edgeState.atBottom;
    if (!hitWall) return;

    const measured = Math.max(fling.recentSpeed, fling.prevSpeed);
    const decayed = computeDecayedSpeed(fling.launchSpeed, now - fling.startedAt);
    const impact = Math.min(fling.launchSpeed, measured > 0.02 ? measured : decayed);
    const direction = fling.edge;
    stopFling();
    if (impact < FLING_IMPACT_MIN) return;
    const peak = computeWallHitPeak(impact);
    if (peak > 0) playWallHit(direction, peak);
  }

  function beginFling(speed: number): void {
    stopFling();
    const snap = readScrollSnapshot(document);
    const maxScroll = Math.max(0, snap.scrollHeight - snap.clientHeight);
    if (maxScroll < WALL_HIT_MIN_SCROLLABLE_PX) return;

    const direction: BounceEdge = speed > 0 ? 'bottom' : 'top';
    const token = ++flingToken;
    const now = nowMs();
    fling = {
      edge: direction,
      launchSpeed: Math.abs(speed),
      startedAt: now,
      lastPos: snap.scrollTop,
      lastAt: now,
      prevSpeed: 0,
      recentSpeed: 0,
      token
    };
    debug.speed = Math.round(Math.abs(speed) * 100) / 100;
    flingTimer = globalThis.setTimeout(() => {
      flingTimer = 0;
      if (!fling || fling.token !== token) return;
      checkFling();
      if (fling && fling.token === token) stopFling();
    }, FLING_WATCH_MS);
    checkFling();
  }

  function engageFromEdge(event: TouchEvent, dy: number, initialPullPx: number, currentY: number): boolean {
    if (!canEngageEdgeDrag(event.cancelable !== false, nativeBlocked)) return false;
    if (hasConsumingNestedScroller(startTarget, dy)) return false;
    const engagement = resolveBounceEngagement(getScrollEdgeState(readScrollSnapshot(document)), dy);
    const resolved = engagement ? resolveBounceTargets(document) : [];
    if (!engagement || !resolved.length) return false;
    targets = resolved;
    edge = engagement.edge;
    activeMaxPull = engagement.maxPull;
    virtualPull = 0;
    currentOffset = 0;
    const sign = edge === 'top' ? 1 : -1;
    commitDragDelta(event, sign * Math.max(0, initialPullPx), currentY);
    return true;
  }

  function onTouchStart(event: TouchEvent): void {
    stopFling();
    if (!event.touches || event.touches.length !== 1) {
      if (currentOffset !== 0) startRebound();
      else tracking = false;
      return;
    }
    if (isGloballyBlocked() || prefersReducedMotion()) { resetHard(); return; }
    const hit = resolveTouchTarget(event);
    if (matchesExempt(hit)) {
      if (currentOffset !== 0) startRebound();
      tracking = false;
      yielded = true;
      return;
    }

    const touch = event.touches[0];
    // 回弹或撞墙动画中途再按住：立刻冻结 rAF 并在当前位移无缝接管，绝不闪跳归零
    if ((reboundRaf || inertiaRaf) && currentOffset !== 0 && targets.length > 0) {
      cancelRafs();
      edge = currentOffset > 0 ? 'top' : 'bottom';
      virtualPull = invertDampPull(Math.abs(currentOffset), activeMaxPull);
      caughtFromAnim = true;
      mode = 'drag';
    } else {
      if (currentOffset !== 0 || targets.length > 0) resetHard();
      caughtFromAnim = false;
    }

    startEdgeState = getScrollEdgeState(readScrollSnapshot(document));
    startX = touch.clientX;
    startY = lastY = touch.clientY;
    startTarget = hit;
    tracking = true;
    yielded = false;
    axis = null;
    nativeBlocked = false;
    jsScroll = false;
    jsScrollOwner = null;
    samples.length = 0;
    pushSample(touch.clientY, event.timeStamp);
    syncDebug();
  }

  function onTouchMove(event: TouchEvent): void {
    if (!tracking || yielded) return;
    if (isGloballyBlocked() || prefersReducedMotion()) { resetHard(); return; }
    if (!event.touches || event.touches.length !== 1) { startRebound(); return; }

    const { clientX: x, clientY: y } = event.touches[0];
    const deltaY = y - lastY;
    lastY = y;
    pushSample(y, event.timeStamp);

    const dx = x - startX;
    const dy = y - startY;

    if (axis === null) {
      // 动画中途接管：2px 微位移即刻锁纵向并防原生抢夺，同时横滑仍能干净让权
      if (caughtFromAnim && edge && currentOffset !== 0) {
        const absX = Math.abs(dx);
        const absY = Math.abs(dy);
        if (absX >= AXIS_DEADZONE_PX && absX > absY) {
          axis = 'x';
          yielded = true;
          tracking = false;
          startRebound();
          return;
        }
        if (absY >= 2 && absY >= absX) {
          axis = 'y';
          commitDragDelta(event, dy, y);
          return;
        }
        return;
      }

      // 关键真机修复：已站在顶/底边界且明确向边界外拉 >= 3px 时抢先 preventDefault，
      // 避免高刷高 DPR WebView 在越过 6px 死区前先将 cancelable 置 false 导致第二次下拉哑火。
      const outwardAtStart = (startEdgeState.atTop && dy >= PRE_PREVENT_SLOP_PX)
        || (startEdgeState.scrollable && startEdgeState.atBottom && dy <= -PRE_PREVENT_SLOP_PX);
      if (
        outwardAtStart
        && Math.abs(dy) > Math.abs(dx) * 1.2
        && event.cancelable !== false
        && !hasConsumingNestedScroller(startTarget, dy)
      ) {
        event.preventDefault();
        nativeBlocked = true;
      }

      const locked = resolveAxisLock(dx, dy, AXIS_DEADZONE_PX);
      if (!locked) return;
      axis = locked;
      if (axis === 'x') {
        yielded = true;
        tracking = false;
        if (currentOffset !== 0) startRebound();
        return;
      }

      const engaged = engageFromEdge(event, dy, Math.max(0, Math.abs(dy) - AXIS_DEADZONE_PX), y);
      if (!engaged && !canEngageEdgeDrag(event.cancelable !== false, nativeBlocked)) {
        // 原生合成器已接管中段滚动：不再尝试拖拽接管，继续采集速度供抬手撞墙回弹使用
        return;
      }
      return;
    }

    if (axis !== 'y') return;

    // 推回原位后的轻量 jsScroll 接续：同步滚动并在重新触顶/触底时无缝再次拉出
    if (jsScroll && nativeBlocked && jsScrollOwner) {
      if (event.cancelable !== false) event.preventDefault();
      const targetScroll = jsScrollBase + (jsScrollAnchorY - y);
      const clamped = Math.min(jsScrollMax, Math.max(0, targetScroll));
      applyScrollToHost(jsScrollOwner, clamped, jsScrollMax);
      const atTopAgain = clamped <= 2.5 && deltaY > 0;
      const atBottomAgain = jsScrollMax > SCROLLABLE_EPS && clamped >= jsScrollMax - 2.5 && deltaY < 0;
      if (atTopAgain || atBottomAgain) {
        jsScroll = false;
        engageFromEdge(event, deltaY, Math.abs(deltaY), y);
      } else if (targetScroll !== clamped) {
        jsScrollBase = clamped;
        jsScrollAnchorY = y;
      }
      return;
    }

    if (edge) {
      commitDragDelta(event, deltaY, y);
      return;
    }

    // 尚未触边但事件仍可取消（例如从靠近边界处缓慢滑入顶/底）：实时尝试衔接边界拉伸
    if (canEngageEdgeDrag(event.cancelable !== false, nativeBlocked) && deltaY !== 0) {
      engageFromEdge(event, deltaY, Math.abs(deltaY), y);
    }
  }

  function onTouchEnd(): void {
    const endedAxis = axis;
    const wasJsScroll = jsScroll;
    const wasTracking = tracking;
    tracking = false;
    axis = null;

    if (!wasTracking && currentOffset === 0) return;
    if (isGloballyBlocked()) {
      resetHard();
      return;
    }
    if (currentOffset !== 0) {
      startRebound();
      return;
    }
    if (wasJsScroll) {
      resetHard();
      return;
    }

    const speed = endedAxis === 'y' ? computeReleaseVelocity(samples) : 0;
    const hasFling = endedAxis === 'y' && !prefersReducedMotion() && Math.abs(speed) >= FLING_MIN_SPEED;
    resetHard();
    if (hasFling) {
      beginFling(speed);
    }
  }

  function onTouchCancel(): void {
    stopFling();
    if (!isGloballyBlocked() && currentOffset !== 0) startRebound();
    else resetHard();
  }

  const onScroll = () => { if (fling && !tracking) checkFling(); };
  const onVisibilityChange = () => { if (document.visibilityState === 'hidden') resetHard(); };
  const passiveCapture: AddEventListenerOptions = { passive: true, capture: true };
  const activeCapture: AddEventListenerOptions = { passive: false, capture: true };

  document.addEventListener('touchstart', onTouchStart, passiveCapture);
  document.addEventListener('touchmove', onTouchMove, activeCapture);
  document.addEventListener('touchend', onTouchEnd, passiveCapture);
  document.addEventListener('touchcancel', onTouchCancel, passiveCapture);
  document.addEventListener('scroll', onScroll, passiveCapture);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener?.('scroll', onScroll, { passive: true });
  window.addEventListener?.('pagehide', resetHard);
  window.addEventListener?.('hashchange', resetHard);
  window.addEventListener?.('popstate', resetHard);

  let disposed = false;
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    resetHard();
    document.removeEventListener('touchstart', onTouchStart, true);
    document.removeEventListener('touchmove', onTouchMove, true);
    document.removeEventListener('touchend', onTouchEnd, true);
    document.removeEventListener('touchcancel', onTouchCancel, true);
    document.removeEventListener('scroll', onScroll, true);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener?.('scroll', onScroll);
    window.removeEventListener?.('pagehide', resetHard);
    window.removeEventListener?.('hashchange', resetHard);
    window.removeEventListener?.('popstate', resetHard);
    if (activeDispose === dispose) activeDispose = null;
  };

  activeDispose = dispose;
  if (getCurrentInstance()) {
    onBeforeUnmount(dispose);
    onUnmounted(dispose);
  }
  return dispose;
}
