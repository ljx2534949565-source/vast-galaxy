import { nextTick, ref } from 'vue';

export interface UseChatScrollOptions {
  /** 当前聊天视口是否处于激活态（非激活时不触碰任何滚动容器） */
  isActive: () => boolean;
  /** 返回当前滚动宿主距离底部的像素差 */
  getDistanceFromBottom: () => number;
  /** 执行滚到底部 */
  scrollHostToBottom: (smooth: boolean) => void;
  /** 是否要求 ResizeObserver 必须检测到非零高度变化才触发滚底（全屏防 display:none 坍缩跳底） */
  requireHeightDelta?: boolean;
  /** 滚底后再补一帧 rAF 校底（适合内部独立滚动容器如半屏抽屉） */
  rafFollowUp?: boolean;
  /** 脱离底部的判定阈值（px） */
  detachThresholdPx?: number;
  /** 重新吸附底部的判定阈值（px） */
  attachThresholdPx?: number;
  /** 点击「回到底部」平滑滚动后的自动跟随锁定时长（ms） */
  smoothLockMs?: number;
  /** 点击「回到底部」按钮防抖时长（ms） */
  tapDebounceMs?: number;
  /** 时间源（便于单测注入确定性时钟） */
  now?: () => number;
}

/**
 * 全屏 AI 与半屏悬浮球共享的流式自动跟随 / 防抖滚底状态机。
 * 核心契约：
 * 1. 流式输出期间用户手指下拉画面（dy > 4）或滚轮上滚（deltaY < 0）立即同步锁死 autoFollow = false，零抖动；
 * 2. 点击「回到底部 ↓」平滑滚底并锁定 smoothLock 窗口，防止滚动中间帧误判回落；
 * 3. ResizeObserver 严格受 isActive && autoFollow && !draggingUp 三重门控。
 */
export function useChatScroll(options: UseChatScrollOptions) {
  const detachThreshold = options.detachThresholdPx ?? 48;
  const attachThreshold = options.attachThresholdPx ?? 24;
  const smoothLockMs = options.smoothLockMs ?? 450;
  const tapDebounceMs = options.tapDebounceMs ?? 260;
  const nowFn = options.now ?? (() => Date.now());

  const autoFollow = ref(true);

  let touchStartY = 0;
  let draggingUp = false;
  let smoothLockUntil = 0;
  let lastTapAt = 0;
  let resizeObserver: ResizeObserver | null = null;
  let lastObservedHeight = 0;

  function isDraggingUp(): boolean {
    return draggingUp;
  }

  function resetDragging(): void {
    draggingUp = false;
  }

  function onTouchStart(ev: { touches?: ArrayLike<{ clientY: number }> }): void {
    if (!options.isActive()) return;
    const t = ev.touches?.[0];
    if (!t) return;
    touchStartY = t.clientY;
    draggingUp = false;
  }

  function onTouchMove(ev: { touches?: ArrayLike<{ clientY: number }> }): void {
    if (!options.isActive()) return;
    const t = ev.touches?.[0];
    if (!t) return;
    const dy = t.clientY - touchStartY;
    // 手指向下拉动画面 = 向上翻看历史消息：立即同步关闭自动滚底，阻断流式拽回与抖动
    if (dy > 4) {
      draggingUp = true;
      autoFollow.value = false;
    } else if (dy < -6) {
      draggingUp = false;
    }
  }

  function onTouchEnd(): void {
    draggingUp = false;
  }

  function onWheel(ev: { deltaY: number }): void {
    if (!options.isActive()) return;
    if (ev.deltaY < 0) {
      draggingUp = true;
      autoFollow.value = false;
    } else if (ev.deltaY > 0) {
      draggingUp = false;
    }
  }

  function updateFromScroll(): void {
    if (!options.isActive()) return;
    if (nowFn() < smoothLockUntil) return;
    const dist = options.getDistanceFromBottom();
    if (draggingUp || dist > detachThreshold) {
      autoFollow.value = false;
    } else if (dist <= attachThreshold && !draggingUp) {
      autoFollow.value = true;
    }
  }

  function scrollNow(smooth = false): void {
    if (!options.isActive()) return;
    if (smooth) {
      smoothLockUntil = nowFn() + smoothLockMs;
    }
    options.scrollHostToBottom(smooth);
  }

  function onTapScrollBottom(): void {
    if (!options.isActive()) return;
    const now = nowFn();
    if (now - lastTapAt < tapDebounceMs) return;
    lastTapAt = now;
    draggingUp = false;
    autoFollow.value = true;
    scrollNow(true);
  }

  async function scrollToEnd(force = true, smooth = false): Promise<void> {
    if (force) {
      draggingUp = false;
      autoFollow.value = true;
    }
    if (!options.isActive()) return;
    if (!autoFollow.value || draggingUp) return;
    await nextTick();
    if (!options.isActive() || !autoFollow.value || draggingUp) return;
    scrollNow(smooth);
    if (
      options.rafFollowUp
      && !smooth
      && typeof window !== 'undefined'
      && typeof window.requestAnimationFrame === 'function'
    ) {
      window.requestAnimationFrame(() => {
        if (!options.isActive() || !autoFollow.value || draggingUp) return;
        scrollNow(false);
      });
    }
  }

  function disconnectResizeObserver(): void {
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    lastObservedHeight = 0;
  }

  function bindResizeObserver(targets: Array<HTMLElement | null | undefined>): void {
    disconnectResizeObserver();
    if (typeof ResizeObserver === 'undefined' || !options.isActive()) return;
    const valid = targets.filter((el): el is HTMLElement => Boolean(el));
    if (valid.length === 0) return;

    const primary = valid[0];
    if (options.requireHeightDelta) {
      lastObservedHeight = Math.round(primary.getBoundingClientRect().height || 0);
    }

    resizeObserver = new ResizeObserver((entries) => {
      if (!options.isActive() || !autoFollow.value || draggingUp) return;
      if (options.requireHeightDelta) {
        const entry = entries[0];
        const nextHeight = Math.round(entry?.contentRect?.height ?? primary.getBoundingClientRect().height ?? 0);
        // display:none 坍缩到 0 或首次 observe 无高度变化时，绝不触发滚底
        if (nextHeight <= 0) {
          lastObservedHeight = 0;
          return;
        }
        const prevHeight = lastObservedHeight;
        lastObservedHeight = nextHeight;
        if (prevHeight <= 0 || Math.abs(nextHeight - prevHeight) <= 1) return;
      }
      scrollNow(false);
    });

    for (const el of valid) {
      resizeObserver.observe(el);
    }
  }

  return {
    autoFollow,
    isDraggingUp,
    resetDragging,
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onWheel,
    updateFromScroll,
    scrollNow,
    onTapScrollBottom,
    scrollToEnd,
    bindResizeObserver,
    disconnectResizeObserver
  };
}
