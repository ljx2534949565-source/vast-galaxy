/**
 * 引用计数底层滚动锁（防止多层弹窗/抽屉叠加关闭时过早解锁或永久锁死页面滚动）。
 *
 * - 维护具名唯一 ID 的锁集合 Set<string>；
 * - 锁计数 0 -> 1：记录 window.scrollY 并给 document.documentElement 挂 .overlay-scroll-locked；
 * - 锁计数归 0：移除 .overlay-scroll-locked 并在不跳动前提下保持原滚动位置；
 * - 提供 Vue 组合式 useScrollLock，在 onBeforeUnmount / onUnmounted 自动兜底释放。
 */
import { getCurrentInstance, onBeforeUnmount, onUnmounted, watch, type Ref } from 'vue';

const LOCK_CLASS = 'overlay-scroll-locked';
const SCROLL_TOP_VAR = '--scroll-lock-top';

const activeLocks = new Set<string>();
let savedScrollY = 0;

function applyDomLock(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const root = document.documentElement;
  if (!root) return;
  savedScrollY = Math.max(0, window.scrollY || root.scrollTop || 0);
  root.style.setProperty(SCROLL_TOP_VAR, `-${savedScrollY}px`);
  root.classList.add(LOCK_CLASS);
}

function releaseDomLock(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const root = document.documentElement;
  if (!root) return;
  root.classList.remove(LOCK_CLASS);
  root.style.removeProperty(SCROLL_TOP_VAR);
  const restoreY = savedScrollY;
  savedScrollY = 0;
  if (restoreY > 0 && typeof window.scrollTo === 'function') {
    const currentY = window.scrollY || root.scrollTop || 0;
    if (Math.abs(currentY - restoreY) > 1) {
      window.scrollTo(0, restoreY);
    }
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
