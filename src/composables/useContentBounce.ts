/**
 * 页面边缘橡皮筋组合式引擎（Phase A3-4b-3 推倒重写）
 *
 * - 纯 GPU 位移：仅写 transform: translate3d(0, Ypx, 0) + 临时 will-change: transform，归位即彻底清空；
 * - 零 fixed 劫持：resolveBounceTargets 仅命中纯内容容器，严禁触碰含底栏/吸顶栏/悬浮球的祖先；
 * - 单帧 rAF 临界阻尼回弹：280–350ms 丝滑归位，回弹中途触摸无缝接管当前位置；
 * - 铁律让权：7px 死区横向永久让权、120Hz 中段零阻塞（零 getBoundingClientRect）、嵌套可滚容器智能让权、
 *   滑块/输入/三颗悬浮球/长按拖拽/弹窗/scrollLock/多指/低动效全让权，卸载与隐藏 100% 清理。
 */

import { getCurrentInstance, onBeforeUnmount, onUnmounted } from 'vue';
import {
  AXIS_DEADZONE_PX,
  BOUNCE_MAX_PULL,
  SCROLLABLE_EPS,
  canEngageEdgeDrag,
  canScrollerConsumeDelta,
  computeReboundOffset,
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
  type ScrollMetrics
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
  mode: 'none' | 'drag' | 'rebound';
  targets: number;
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

function readScrollMetrics(doc: Document = document): ScrollMetrics {
  const viewH = (typeof window !== 'undefined' ? window.innerHeight : 0) || doc.documentElement?.clientHeight || 0;
  let best: ScrollMetrics = {
    scrollTop: Math.max(typeof window !== 'undefined' ? (window.scrollY || 0) : 0, doc.documentElement?.scrollTop || 0, doc.body?.scrollTop || 0),
    clientHeight: viewH,
    scrollHeight: Math.max(doc.documentElement?.scrollHeight || 0, doc.body?.scrollHeight || 0, viewH)
  };
  let bestMax = Math.max(0, best.scrollHeight - best.clientHeight);
  if (typeof doc.querySelector === 'function') {
    for (const sel of SCROLL_HOST_SELECTORS) {
      const el = doc.querySelector<HTMLElement>(sel);
      if (!el) continue;
      const sh = Number(el.scrollHeight) || 0;
      const ch = Number(el.clientHeight) || viewH;
      if (sh - ch > bestMax + 0.5) {
        bestMax = sh - ch;
        best = { scrollTop: Number(el.scrollTop) || 0, clientHeight: ch, scrollHeight: sh };
      }
    }
  }
  return best;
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
  let startX = 0;
  let startY = 0;
  let lastY = 0;
  let startTarget: Element | null = null;
  let currentOffset = 0;
  let virtualPull = 0;
  let lastPainted = Number.NaN;
  let paintRaf = 0;
  let reboundRaf = 0;
  let mode: BounceDebugSnapshot['mode'] = 'none';

  const debug: BounceDebugSnapshot = { edge: '', offset: 0, mode: 'none', targets: 0 };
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
  };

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
    for (const el of targets) el.style?.setProperty('transform', value);
  }

  function schedulePaint(): void {
    if (paintRaf) return;
    if (typeof requestAnimationFrame !== 'function') { applyOffset(currentOffset); return; }
    paintRaf = requestAnimationFrame(() => { paintRaf = 0; applyOffset(currentOffset); });
  }

  function resetHard(): void {
    cancelRafs();
    clearStyles(targets);
    targets = [];
    stylesPrepared = false;
    tracking = false;
    yielded = false;
    axis = null;
    edge = null;
    nativeBlocked = false;
    startTarget = null;
    currentOffset = 0;
    virtualPull = 0;
    lastPainted = Number.NaN;
    mode = 'none';
    syncDebug();
  }

  function commitDragDelta(event: TouchEvent, deltaY: number): void {
    if (!edge) return;
    if (event.cancelable !== false) {
      event.preventDefault();
      nativeBlocked = true;
    }
    const stepped = stepBounceOffset(currentOffset, virtualPull, edge, deltaY, activeMaxPull);
    if (stepped.exited) {
      resetHard();
      yielded = true;
      return;
    }
    currentOffset = stepped.offset;
    virtualPull = stepped.virtualPull;
    mode = 'drag';
    schedulePaint();
    syncDebug();
  }

  function startRebound(): void {
    cancelRafs();
    tracking = false;
    yielded = false;
    axis = null;
    nativeBlocked = false;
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

  function onTouchStart(event: TouchEvent): void {
    if (!event.touches || event.touches.length !== 1) {
      if (currentOffset !== 0) startRebound();
      else tracking = false;
      return;
    }
    if (isGloballyBlocked() || prefersReducedMotion()) { resetHard(); return; }
    const hit = resolveTouchTarget(event);
    if (matchesExempt(hit)) { tracking = false; yielded = true; return; }

    const touch = event.touches[0];
    // 回弹中途再按住：冻结 rAF 并在当前位移无缝接管，绝不闪跳归零
    if (reboundRaf && currentOffset !== 0 && targets.length > 0) {
      cancelRafs();
      edge = currentOffset > 0 ? 'top' : 'bottom';
      virtualPull = invertDampPull(Math.abs(currentOffset), activeMaxPull);
      mode = 'drag';
    } else if (currentOffset !== 0) {
      resetHard();
    }
    startX = touch.clientX;
    startY = lastY = touch.clientY;
    startTarget = hit;
    tracking = true;
    yielded = false;
    axis = null;
    nativeBlocked = false;
    syncDebug();
  }

  function onTouchMove(event: TouchEvent): void {
    if (!tracking || yielded) return;
    if (isGloballyBlocked() || prefersReducedMotion()) { resetHard(); return; }
    if (!event.touches || event.touches.length !== 1) { startRebound(); return; }

    const { clientX: x, clientY: y } = event.touches[0];
    const deltaY = y - lastY;
    lastY = y;

    if (axis === null) {
      const locked = resolveAxisLock(x - startX, y - startY, AXIS_DEADZONE_PX);
      if (!locked) return;
      axis = locked;
      if (axis === 'x') {
        yielded = true;
        tracking = false;
        if (currentOffset !== 0) startRebound();
        return;
      }
      const dy = y - startY;
      if (edge && currentOffset !== 0) { commitDragDelta(event, dy); return; }
      if (!canEngageEdgeDrag(event.cancelable !== false, nativeBlocked) || hasConsumingNestedScroller(startTarget, dy)) {
        yielded = true;
        return;
      }
      const engagement = resolveBounceEngagement(getScrollEdgeState(readScrollMetrics(document)), dy);
      const resolved = engagement ? resolveBounceTargets(document) : [];
      if (!engagement || !resolved.length) { yielded = true; return; }
      targets = resolved;
      edge = engagement.edge;
      activeMaxPull = engagement.maxPull;
      virtualPull = 0;
      currentOffset = 0;
      const sign = edge === 'top' ? 1 : -1;
      commitDragDelta(event, sign * Math.max(0, Math.abs(dy) - AXIS_DEADZONE_PX));
      return;
    }

    if (axis === 'y' && edge) commitDragDelta(event, deltaY);
  }

  function onTouchEnd(): void {
    if (!tracking && currentOffset === 0) return;
    if (!isGloballyBlocked() && currentOffset !== 0) startRebound();
    else resetHard();
  }

  function onTouchCancel(): void {
    if (!isGloballyBlocked() && currentOffset !== 0) startRebound();
    else resetHard();
  }

  const onVisibilityChange = () => { if (document.visibilityState === 'hidden') resetHard(); };
  const passiveCapture: AddEventListenerOptions = { passive: true, capture: true };
  const activeCapture: AddEventListenerOptions = { passive: false, capture: true };

  document.addEventListener('touchstart', onTouchStart, passiveCapture);
  document.addEventListener('touchmove', onTouchMove, activeCapture);
  document.addEventListener('touchend', onTouchEnd, passiveCapture);
  document.addEventListener('touchcancel', onTouchCancel, passiveCapture);
  document.addEventListener('visibilitychange', onVisibilityChange);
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
    document.removeEventListener('visibilitychange', onVisibilityChange);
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
