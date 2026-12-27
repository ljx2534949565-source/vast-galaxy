/**
 * 轻量容器级纵向边缘橡皮筋回弹（v6.1.1 重写版）
 *
 * 设计原则：
 * 1. 严格作用域隔离：仅对当前激活的单个 `.page-content` 容器施加 translate3d(0, dy, 0)，
 *    绝不触碰 html / body / 壁纸层 / 底栏 / 全局悬浮球；
 * 2. 零侵入普通滚动：非边缘区域与横向手势全程放行给原生合成器，仅在真正处于橡皮筋拉伸态
 *    且 event.cancelable 时才调用 preventDefault()；
 * 3. 轻触点击保护：未达到纵向拖出阈值前绝不改写样式、绝不拦截点击事件；
 * 4. 松手以纯 GPU transform 弹簧回正，结束后立刻清空内联 transform / transition / will-change，
 *    避免残留合成层破坏毛玻璃采样或 fixed 定位。
 */

export interface BounceDebugSnapshot {
  max: number;
  scroll: number;
  dy: number;
  expected: number;
  over: number;
  edge: '' | 'top' | 'bottom';
  offset: number;
  mode: 'idle' | 'pulling' | 'rebound' | 'disabled';
  at: string;
  speed: number;
  peak: number;
  targets: number;
  startTop: number;
  realTop: number;
  edgeY: number;
}

const EXEMPT_SELECTOR = [
  '.music-orb',
  '.ai-agent-orb-root',
  '.session-mistake-root',
  '.starmap-viewport',
  '.exam-customizer-mask',
  '.reading-word-sheet-mask',
  '.reading-import-mask',
  '.daily-report-mask',
  '.story-theater-mask',
  '.word-ai-mask',
  '.radio-sleep-shield',
  '.ai-mask',
  '.confirm-mask',
  '.bottom-nav',
  '.nav-layer',
  '[data-no-bounce]',
  '[data-horizontal-scroll]',
  'input',
  'textarea',
  'select',
  '.player-slider'
].join(', ');

const AXIS_LOCK_PX = 10;
const PULL_START_PX = 3;
const MAX_PULL_PX = 56;
const REBOUND_MS = 320;
const REBOUND_EASING = 'cubic-bezier(.22, 1.08, .36, 1)';

const debugState: BounceDebugSnapshot = {
  max: 0,
  scroll: 0,
  dy: 0,
  expected: 0,
  over: 0,
  edge: '',
  offset: 0,
  mode: 'idle',
  at: '',
  speed: 0,
  peak: 0,
  targets: 0,
  startTop: 0,
  realTop: 0,
  edgeY: 0
};

let installedCleanup: (() => void) | null = null;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function dampPull(overPx: number): number {
  const abs = Math.abs(overPx);
  if (abs <= 0) return 0;
  const eased = Math.min(MAX_PULL_PX, Math.sqrt(abs) * 3.6);
  return overPx >= 0 ? Number(eased.toFixed(2)) : Number((-eased).toFixed(2));
}

function toElement(node: EventTarget | null): Element | null {
  if (!node || typeof node !== 'object') return null;
  if ('nodeType' in node && (node as Node).nodeType === 1) return node as Element;
  if ('parentElement' in node && (node as Node).parentElement) return (node as Node).parentElement;
  return null;
}

function isExempt(el: Element | null): boolean {
  return !!el && typeof el.closest === 'function' && !!el.closest(EXEMPT_SELECTOR);
}

function isBlockedEnvironment(): boolean {
  if (typeof document === 'undefined') return true;
  const html = document.documentElement;
  if (html.classList.contains('keyboard-open') || html.classList.contains('keyboard-chat')) {
    return true;
  }
  if (document.querySelector('.page.is-turning')) return true;
  if (prefersReducedMotion()) return true;
  return false;
}

function isVerticallyScrollable(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  const oy = style.overflowY;
  if (oy !== 'auto' && oy !== 'scroll' && oy !== 'overlay') return false;
  return el.scrollHeight > el.clientHeight + 2;
}

function findActiveContent(hit: Element | null): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  // 优先取触点所在的 .page-content
  if (hit && typeof hit.closest === 'function') {
    const owned = hit.closest('.page-content') as HTMLElement | null;
    if (owned && isVisibleElement(owned)) return owned;
  }
  // 退回当前激活 tab 面板或单页里的可见 .page-content
  const activeTabContent = document.querySelector<HTMLElement>('.tab-panel.is-on .page-content');
  if (activeTabContent && isVisibleElement(activeTabContent)) return activeTabContent;
  const candidates = document.querySelectorAll<HTMLElement>('.page-content');
  for (const el of candidates) {
    if (isVisibleElement(el)) return el;
  }
  return null;
}

function isVisibleElement(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function findInnerScroller(hit: Element | null, boundary: HTMLElement): HTMLElement | null {
  let node = hit as HTMLElement | null;
  while (node && node !== boundary && node !== document.body && node !== document.documentElement) {
    if (node instanceof HTMLElement && isVerticallyScrollable(node)) return node;
    node = node.parentElement;
  }
  return null;
}

function readWindowScroll(): { scrollTop: number; maxScroll: number } {
  const doc = document.documentElement;
  const body = document.body;
  const scrollTop = Math.max(0, window.scrollY || doc.scrollTop || body.scrollTop || 0);
  const scrollHeight = Math.max(doc.scrollHeight || 0, body.scrollHeight || 0);
  const clientHeight = window.innerHeight || doc.clientHeight || 0;
  return { scrollTop, maxScroll: Math.max(0, scrollHeight - clientHeight) };
}

function readScrollState(scroller: HTMLElement | null): { scrollTop: number; maxScroll: number } {
  if (scroller && isVerticallyScrollable(scroller)) {
    return {
      scrollTop: Math.max(0, scroller.scrollTop),
      maxScroll: Math.max(0, scroller.scrollHeight - scroller.clientHeight)
    };
  }
  return readWindowScroll();
}

function clearInlineStyles(el: HTMLElement | null): void {
  if (!el) return;
  el.style.removeProperty('transform');
  el.style.removeProperty('transition');
  el.style.removeProperty('will-change');
}

export function useContentBounce(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  if (installedCleanup) {
    installedCleanup();
    installedCleanup = null;
  }

  // 先清掉可能遗留的内联样式
  const legacyNodes = document.querySelectorAll<HTMLElement>('.page-content, .page');
  for (const el of legacyNodes) clearInlineStyles(el);

  (window as unknown as { __bounce?: BounceDebugSnapshot }).__bounce = debugState;

  let activeTarget: HTMLElement | null = null;
  let scrollEl: HTMLElement | null = null;
  let tracking = false;
  let axis: '' | 'x' | 'y' = '';
  let pulling = false;
  let edge: '' | 'top' | 'bottom' = '';
  let startX = 0;
  let startY = 0;
  let edgeStartY = 0;
  let lastOffset = 0;
  let reboundTimer: number | null = null;
  let reboundTarget: HTMLElement | null = null;
  let reboundEndHandler: ((event: TransitionEvent) => void) | null = null;

  function stopRebound(clearTarget: boolean): void {
    if (reboundTimer !== null) {
      window.clearTimeout(reboundTimer);
      reboundTimer = null;
    }
    if (reboundTarget && reboundEndHandler) {
      reboundTarget.removeEventListener('transitionend', reboundEndHandler);
    }
    if (clearTarget && reboundTarget) {
      clearInlineStyles(reboundTarget);
    }
    reboundTarget = null;
    reboundEndHandler = null;
  }

  function resetGestureState(): void {
    tracking = false;
    axis = '';
    pulling = false;
    edge = '';
    edgeStartY = 0;
    lastOffset = 0;
    activeTarget = null;
    scrollEl = null;
  }

  function finishPullWithRebound(): void {
    const el = activeTarget;
    const offset = lastOffset;
    if (!el || !pulling || Math.abs(offset) < 0.5) {
      clearInlineStyles(el);
      debugState.mode = 'idle';
      debugState.edge = '';
      debugState.offset = 0;
      resetGestureState();
      return;
    }

    stopRebound(false);
    reboundTarget = el;
    debugState.mode = 'rebound';

    const finalize = () => {
      if (reboundTarget !== el) return;
      stopRebound(true);
      debugState.mode = 'idle';
      debugState.edge = '';
      debugState.offset = 0;
      debugState.over = 0;
    };

    const onEnd = (event: TransitionEvent) => {
      if (event.target !== el || event.propertyName !== 'transform') return;
      finalize();
    };
    reboundEndHandler = onEnd;
    el.addEventListener('transitionend', onEnd);
    el.style.transition = `transform ${REBOUND_MS}ms ${REBOUND_EASING}`;
    el.style.transform = 'translate3d(0, 0, 0)';
    reboundTimer = window.setTimeout(finalize, REBOUND_MS + 60);

    resetGestureState();
  }

  function onTouchStart(event: TouchEvent): void {
    if (!event.touches || event.touches.length !== 1) {
      if (pulling) finishPullWithRebound();
      else resetGestureState();
      return;
    }
    if (isBlockedEnvironment()) {
      resetGestureState();
      return;
    }

    const touch = event.touches[0];
    const targetEl = toElement(event.target);
    const pointEl =
      typeof document.elementFromPoint === 'function'
        ? document.elementFromPoint(touch.clientX, touch.clientY)
        : null;

    if (isExempt(targetEl) || isExempt(pointEl)) {
      resetGestureState();
      return;
    }

    const hit = pointEl || targetEl;
    const container = findActiveContent(hit);
    if (!container) {
      resetGestureState();
      return;
    }

    // 如果有内层垂直滚动容器（且不是外层页面本身），不拦截内层滚动
    const innerScroller = findInnerScroller(hit, container);
    if (innerScroller) {
      resetGestureState();
      return;
    }

    // 如果上一轮回弹尚未结束，先干净停掉
    if (reboundTarget) {
      stopRebound(true);
    }

    activeTarget = container;
    scrollEl = isVerticallyScrollable(container) ? container : null;
    tracking = true;
    axis = '';
    pulling = false;
    edge = '';
    startX = touch.clientX;
    startY = touch.clientY;
    edgeStartY = touch.clientY;
    lastOffset = 0;

    const { scrollTop, maxScroll } = readScrollState(scrollEl);
    debugState.startTop = scrollTop;
    debugState.scroll = scrollTop;
    debugState.max = maxScroll;
    debugState.targets = 1;
    debugState.mode = 'idle';
    debugState.at = container.className;
  }

  function onTouchMove(event: TouchEvent): void {
    if (!tracking || !activeTarget) return;
    if (!event.touches || event.touches.length !== 1 || isBlockedEnvironment()) {
      if (pulling) finishPullWithRebound();
      else resetGestureState();
      return;
    }

    const touch = event.touches[0];
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (!axis) {
      if (absX < AXIS_LOCK_PX && absY < AXIS_LOCK_PX) {
        return;
      }
      if (absX * 1.15 >= absY) {
        // 横向手势：永久放弃本趟手势，绝不干扰左右滑切页与横向滚动
        resetGestureState();
        return;
      }
      axis = 'y';
    }

    const { scrollTop, maxScroll } = readScrollState(scrollEl);
    debugState.scroll = scrollTop;
    debugState.realTop = scrollTop;
    debugState.max = maxScroll;
    debugState.dy = dy;

    if (!pulling) {
      const atTop = scrollTop <= 1 && dy > 0;
      const atBottom = maxScroll > 8 && scrollTop >= maxScroll - 1 && dy < 0;
      if (!atTop && !atBottom) return;

      const over = atTop ? dy : dy;
      if (Math.abs(over) < PULL_START_PX) return;

      pulling = true;
      edge = atTop ? 'top' : 'bottom';
      edgeStartY = touch.clientY;
      activeTarget.style.willChange = 'transform';
      activeTarget.style.transition = 'none';
      debugState.edge = edge;
      debugState.edgeY = edgeStartY;
      debugState.mode = 'pulling';
    }

    const deltaFromEdge = touch.clientY - edgeStartY;
    const pushedBackToZero =
      (edge === 'top' && deltaFromEdge <= 0) ||
      (edge === 'bottom' && deltaFromEdge >= 0);

    if (pushedBackToZero) {
      clearInlineStyles(activeTarget);
      pulling = false;
      edge = '';
      lastOffset = 0;
      debugState.offset = 0;
      debugState.over = 0;
      debugState.edge = '';
      debugState.mode = 'idle';
      // 推回零点后立即放回给原生滚动，绝不卡死
      resetGestureState();
      return;
    }

    if (event.cancelable) {
      event.preventDefault();
    }

    const pull = dampPull(deltaFromEdge);
    lastOffset = pull;
    activeTarget.style.transform = `translate3d(0, ${pull}px, 0)`;

    debugState.over = deltaFromEdge;
    debugState.offset = pull;
    debugState.expected = pull;
    if (Math.abs(pull) > debugState.peak) debugState.peak = Math.abs(pull);
  }

  function onTouchEnd(): void {
    if (!tracking && !pulling) return;
    if (pulling) {
      finishPullWithRebound();
    } else {
      resetGestureState();
    }
  }

  function onTouchCancel(): void {
    onTouchEnd();
  }

  document.addEventListener('touchstart', onTouchStart, { passive: true });
  document.addEventListener('touchmove', onTouchMove, { passive: false });
  document.addEventListener('touchend', onTouchEnd, { passive: true });
  document.addEventListener('touchcancel', onTouchCancel, { passive: true });

  installedCleanup = () => {
    stopRebound(true);
    clearInlineStyles(activeTarget);
    document.removeEventListener('touchstart', onTouchStart);
    document.removeEventListener('touchmove', onTouchMove);
    document.removeEventListener('touchend', onTouchEnd);
    document.removeEventListener('touchcancel', onTouchCancel);
    resetGestureState();
  };
}
