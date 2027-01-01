<template>
  <view v-if="activeMessage" class="cheer-banner-layer" aria-live="polite" aria-atomic="true">
    <view
      class="cheer-banner-pill"
      :class="[`is-${activeMessage.tone}`, { 'is-visible': visible }]"
    >
      <view class="cheer-dot" aria-hidden="true" />
      <text v-if="activeMessage.persona" class="cheer-persona">✦ {{ activeMessage.persona }}</text>
      <text class="cheer-tag">{{ activeMessage.tag }}</text>
      <text class="cheer-text">{{ activeMessage.text }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import type { CheerMessage } from '@/utils/cheer';

const props = defineProps<{
  message: CheerMessage | null;
}>();

const AUTO_HIDE_MS = 2300;
const EXIT_UNMOUNT_MS = 260;

const activeMessage = ref<CheerMessage | null>(null);
const visible = ref(false);

let hideTimer: ReturnType<typeof setTimeout> | null = null;
let unmountTimer: ReturnType<typeof setTimeout> | null = null;
let rafId = 0;

function clearTimers() {
  if (hideTimer !== null) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
  if (unmountTimer !== null) {
    clearTimeout(unmountTimer);
    unmountTimer = null;
  }
  if (rafId && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
    window.cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

function showMessage(msg: CheerMessage) {
  const wasMounted = activeMessage.value !== null && visible.value;
  clearTimers();
  activeMessage.value = msg;

  if (wasMounted) {
    visible.value = true;
  } else if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    visible.value = false;
    rafId = window.requestAnimationFrame(() => {
      rafId = 0;
      if (activeMessage.value?.id === msg.id) {
        visible.value = true;
      }
    });
  } else {
    visible.value = true;
  }

  hideTimer = setTimeout(() => {
    hideTimer = null;
    visible.value = false;
    unmountTimer = setTimeout(() => {
      unmountTimer = null;
      if (!visible.value) {
        activeMessage.value = null;
      }
    }, EXIT_UNMOUNT_MS);
  }, AUTO_HIDE_MS);
}

watch(
  () => props.message?.id ?? null,
  (nextId) => {
    if (nextId !== null && props.message) {
      showMessage(props.message);
    }
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  clearTimers();
});
</script>

<style scoped>
/* 固定顶部安全区下方，强制全链路 pointer-events: none，绝不阻塞答题手速 */
.cheer-banner-layer {
  position: fixed;
  left: 0;
  right: 0;
  top: calc(max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)) + 16rpx);
  z-index: 310;
  display: flex;
  justify-content: center;
  padding: 0 28rpx;
  pointer-events: none !important;
}
.cheer-banner-layer * {
  pointer-events: none !important;
}

.cheer-banner-pill {
  max-width: 660rpx;
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
  padding: 12rpx 20rpx 12rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.28);
  background:
    linear-gradient(145deg, var(--surface-strong), var(--surface) 76%) padding-box,
    linear-gradient(140deg, var(--glass-sheen), rgba(255, 255, 255, 0.08) 46%, var(--glass-refract)) border-box;
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  box-shadow:
    0 14rpx 32rpx -14rpx var(--shadow-dark),
    inset 0 1rpx 0 var(--glass-sheen);
  opacity: 0;
  transform: translate3d(0, -18rpx, 0) scale(0.96);
  transition: transform 220ms cubic-bezier(0.22, 1, 0.32, 1), opacity 220ms ease;
  will-change: transform, opacity;
}

.cheer-banner-pill.is-visible {
  opacity: 1;
  transform: translate3d(0, 0, 0) scale(1);
}

.cheer-banner-pill.is-accent {
  border-color: rgba(var(--accent-rgb), 0.34);
}
.cheer-banner-pill.is-success {
  border-color: rgba(22, 136, 95, 0.36);
}
.cheer-banner-pill.is-warm {
  border-color: rgba(183, 120, 34, 0.38);
}

.cheer-dot {
  flex: 0 0 auto;
  width: 12rpx;
  height: 12rpx;
  border-radius: 50%;
  background: var(--accent);
}
.cheer-banner-pill.is-success .cheer-dot {
  background: var(--success);
}
.cheer-banner-pill.is-warm .cheer-dot {
  background: var(--warning);
}

.cheer-persona {
  flex: 0 0 auto;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  font-size: 19rpx;
  font-weight: 760;
  line-height: 1.3;
  letter-spacing: 0.3rpx;
  color: var(--accent-contrast);
  background: var(--accent-gradient);
}

.cheer-tag {
  flex: 0 0 auto;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  font-size: 19rpx;
  font-weight: 760;
  line-height: 1.3;
  letter-spacing: 0.4rpx;
  color: var(--accent-ink);
  background: rgba(var(--accent-rgb), 0.14);
}
.cheer-banner-pill.is-success .cheer-tag {
  color: var(--success);
  background: rgba(22, 136, 95, 0.14);
}
.cheer-banner-pill.is-warm .cheer-tag {
  color: var(--warning);
  background: rgba(183, 120, 34, 0.14);
}

.cheer-text {
  min-width: 0;
  color: var(--text);
  font-size: 23rpx;
  font-weight: 620;
  line-height: 1.38;
  word-break: break-word;
}

@media (prefers-reduced-motion: reduce) {
  .cheer-banner-pill {
    transition: none;
  }
}
</style>

<style>
html[data-theme="dark"] .cheer-banner-pill.is-success,
html.has-photo.photo-dark .cheer-banner-pill.is-success {
  border-color: rgba(101, 216, 173, 0.40);
}
html[data-theme="dark"] .cheer-banner-pill.is-success .cheer-tag,
html.has-photo.photo-dark .cheer-banner-pill.is-success .cheer-tag {
  background: rgba(101, 216, 173, 0.18);
}
html[data-theme="dark"] .cheer-banner-pill.is-warm,
html.has-photo.photo-dark .cheer-banner-pill.is-warm {
  border-color: rgba(239, 189, 107, 0.42);
}
html[data-theme="dark"] .cheer-banner-pill.is-warm .cheer-tag,
html.has-photo.photo-dark .cheer-banner-pill.is-warm .cheer-tag {
  background: rgba(239, 189, 107, 0.18);
}
html.glass-liquid .cheer-banner-pill {
  border-color: var(--glass-edge);
}
html.glass-off .cheer-banner-pill {
  background: var(--dialog-fill);
  border-color: var(--line);
}
html.glass-off .cheer-banner-pill.is-accent {
  border-color: rgba(var(--accent-rgb), 0.36);
}
html.glass-off .cheer-banner-pill.is-success {
  border-color: rgba(22, 136, 95, 0.40);
}
html.glass-off .cheer-banner-pill.is-warm {
  border-color: rgba(183, 120, 34, 0.42);
}
</style>
