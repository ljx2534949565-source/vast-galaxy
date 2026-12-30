/**
 * 引用计数底层滚动锁（防止多层弹窗/抽屉叠加关闭时过早解锁或永久锁死页面滚动）。
 *
 * 零跳顶设计（v6.2.5）：
 * - 严禁对 html / body 施加 `overflow: hidden` 或 `position: fixed; top: 0`，
 *   避免 Android WebView / Chromium 在打开点词抽屉等半屏浮层时重排把底层正文归零跳回顶部；
 * - 锁计数 0 -> 1：挂 .overlay-scroll-locked（仅禁止边缘 overscroll 传导）并挂载事件级滚动穿透拦截器，
 *   精准放行浮层内部自身可滚容器（如 .rws-scroll / .ecm-scroll / textarea）且在其滚到顶/底边时拦截穿透；
 * - 锁计数归 0：摘除监听与类名，全程底层文档流与 scrollTop 纹丝不动；
 * - 提供 Vue 组合式 useScrollLock，在 onBeforeUnmount / onUnmounted 自动兜底释放。
 */
import { getCurrentInstance, onBeforeUnmount, onUnmounted, watch, type Ref } from 'vue';

const LOCK_CLASS = 'overlay-scroll-locked';
const PAGE_HOST_TAGS = new Set(['HTML', 'BODY', 'UNI-APP', 'UNI-PAGE', 'UNI-PAGE-WRAPPER', 'UNI-PAGE-BODY']);

const activeLocks = new Set<string>();
let domListenersAttached = false;
let lastTouchX = 0;
let lastTouchY = 0;

function toElement(target: EventTarget | null): HTMLElement | null {
  if (!target || typeof target !== 'object') return null;
  if ('nodeType' in target && (target as Node).nodeType === 1) return target as HTMLElement;
  if ('parentElement' in target && (target as Node).parentElement) {
    return (target as Node).parentElement;
  }
  return null;
}

function isPageScrollHost(el: HTMLElement): boolean {
  const tag = (el.tagName || '').toUpperCase();
  if (PAGE_HOST_TAGS.has(tag)) return true;
  if (el.id === 'app') return true;
  if (el.classList?.contains('page') || el.classList?.contains('page-content')) return true;
  return false;
}

function isScrollableOverflow(value: string | undefined): boolean {
  return value === 'auto' || value === 'scroll' || value === 'overlay';
}

/**
 * 判断本次滑动/滚轮是否落在浮层内部可滚子容器内，且在该方向上仍有可滚余量：
 * - 返回 true：放行给浮层内部滚动容器；
 * - 返回 false：阻止默认行为，杜绝滚动穿透到底层阅读页或主页面。
 */
export function canScrollInsideOverlay(
  target: EventTarget | null,
  deltaY: number,
  deltaX = 0
): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  let node = toElement(target);
  const horizontalIntent = Math.abs(deltaX) > Math.abs(deltaY) * 1.2;

  while (node && node !== document.body && node !== document.documentElement) {
    if (isPageScrollHost(node)) return false;

    const style = typeof window.getComputedStyle === 'function'
      ? window.getComputedStyle(node)
      : null;

    if (horizontalIntent) {
      const canScrollX = node.scrollWidth > node.clientWidth + 1
        && (!style || isScrollableOverflow(style.overflowX));
      if (canScrollX) {
        if (deltaX < 0 && node.scrollLeft > 0) return true;
        if (deltaX > 0 && node.scrollLeft + node.clientWidth < node.scrollWidth - 1) return true;
      }
    } else {
      const isTextControl = node.tagName === 'TEXTAREA';
      const canScrollY = node.scrollHeight > node.clientHeight + 1
        && (isTextControl || !style || isScrollableOverflow(style.overflowY));
      if (canScrollY) {
        if (deltaY < 0 && node.scrollTop > 0) return true;
        if (deltaY > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 1) return true;
        // 落在可滚容器内但已抵顶/抵底，继续尝试阻断穿透
        return false;
      }
    }

    node = node.parentElement;
  }
  return false;
}

function onLockTouchStart(event: TouchEvent): void {
  const touch = event.touches?.[0];
  if (!touch) return;
  lastTouchX = touch.clientX;
  lastTouchY = touch.clientY;
}

function onLockTouchMove(event: TouchEvent): void {
  if (activeLocks.size === 0 || !event.cancelable) return;
  const touch = event.touches?.[0];
  if (!touch) return;
  const dx = lastTouchX - touch.clientX;
  const dy = lastTouchY - touch.clientY;
  lastTouchX = touch.clientX;
  lastTouchY = touch.clientY;
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
  if (!canScrollInsideOverlay(event.target, dy, dx)) {
    event.preventDefault();
  }
}

function onLockWheel(event: WheelEvent): void {
  if (activeLocks.size === 0 || !event.cancelable) return;
  if (!canScrollInsideOverlay(event.target, event.deltaY, event.deltaX)) {
    event.preventDefault();
  }
}

function applyDomLock(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const root = document.documentElement;
  if (root) {
    root.classList.add(LOCK_CLASS);
  }
  if (!domListenersAttached && typeof document.addEventListener === 'function') {
    document.addEventListener('touchstart', onLockTouchStart, { passive: true, capture: true });
    document.addEventListener('touchmove', onLockTouchMove, { passive: false, capture: true });
    document.addEventListener('wheel', onLockWheel, { passive: false, capture: true });
    domListenersAttached = true;
  }
}

function releaseDomLock(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const root = document.documentElement;
  if (root) {
    root.classList.remove(LOCK_CLASS);
  }
  if (domListenersAttached && typeof document.removeEventListener === 'function') {
    document.removeEventListener('touchstart', onLockTouchStart, true);
    document.removeEventListener('touchmove', onLockTouchMove, true);
    document.removeEventListener('wheel', onLockWheel, true);
    domListenersAttached = false;
  }
}

/** 获取指定 id 的滚动锁；重复获取同一 id 幂等，返回幂等释放函数 */
export function acquireScrollLock(id: string): () => void {
  const cleanId = String(id ?? '').trim();
  if (!cleanId) return () => {};

  const wasEmpty = activeLocks.size === 0;
  activeLocks.add(cleanId);
  if (wasEmpty) {
    applyDomLock();
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    releaseScrollLock(cleanId);
  };
}

/** 释放指定 id 的滚动锁；当所有锁归零时恢复页面滚动 */
export function releaseScrollLock(id: string): void {
  const cleanId = String(id ?? '').trim();
  if (!cleanId) return;
  if (!activeLocks.has(cleanId)) return;

  activeLocks.delete(cleanId);
  if (activeLocks.size === 0) {
    releaseDomLock();
  }
}

/** 当前是否处于底层滚动锁定态 */
export function isScrollLocked(): boolean {
  return activeLocks.size > 0;
}

/** Vue 组合式封装：随开关状态自动加/解锁，组件卸载自动释放防泄漏 */
export function useScrollLock(
  isOpen: Ref<boolean> | (() => boolean),
  id: string
): void {
  const cleanId = String(id ?? '').trim();
  if (!cleanId) return;

  const stopWatch = watch(
    isOpen,
    (open) => {
      if (open) {
        acquireScrollLock(cleanId);
      } else {
        releaseScrollLock(cleanId);
      }
    },
    { immediate: true }
  );

  const cleanup = () => {
    stopWatch();
    releaseScrollLock(cleanId);
  };

  if (getCurrentInstance()) {
    onBeforeUnmount(cleanup);
    onUnmounted(cleanup);
  }
}
