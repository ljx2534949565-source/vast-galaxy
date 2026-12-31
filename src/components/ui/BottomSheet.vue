<template>
  <view
    v-if="open"
    class="ui-bottom-sheet-mask"
    :class="[`is-${surface}`, maskClass]"
    :style="{ zIndex: String(zIndex) }"
    @click="onMaskClick"
  >
    <view
      class="ui-bottom-sheet"
      :class="[`is-${surface}`, surface === 'glass' ? 'glass-card' : '', sheetClass]"
      :style="sheetStyle"
      role="dialog"
      aria-modal="true"
      :aria-label="ariaLabel"
      @click.stop
    >
      <view v-if="showHandle" class="ui-bottom-sheet-handle" aria-hidden="true" />
      <slot />
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useBackOverlay, type BackOverlayScope } from '@/utils/backNav';
import { useScrollLock } from '@/utils/scrollLock';

const props = withDefaults(
  defineProps<{
    open: boolean;
    ariaLabel?: string;
    surface?: 'glass' | 'solid';
    showHandle?: boolean;
    zIndex?: number;
    maxWidth?: string;
    maxHeight?: string;
    padding?: string;
    closeOnMask?: boolean;
    maskClass?: string;
    sheetClass?: string;
    overlayId?: string;
    backPriority?: number;
    backScope?: BackOverlayScope;
    lockScroll?: boolean;
    interceptBack?: boolean;
  }>(),
  {
    ariaLabel: '底部抽屉',
    surface: 'glass',
    showHandle: false,
    zIndex: 460,
    maxWidth: '780rpx',
    maxHeight: '78vh',
    padding: '24rpx',
    closeOnMask: true,
    maskClass: '',
    sheetClass: '',
    overlayId: '',
    backPriority: 460,
    backScope: 'page',
    lockScroll: true,
    interceptBack: true
  }
);

const emit = defineEmits<{
  close: [];
}>();

const resolvedOverlayId = props.overlayId || `ui-bottom-sheet-${Math.random().toString(36).slice(2, 8)}`;

const sheetStyle = computed<Record<string, string>>(() => ({
  maxWidth: props.maxWidth,
  maxHeight: props.maxHeight,
  padding: props.padding
}));

function requestClose() {
  emit('close');
}

function onMaskClick() {
  if (props.closeOnMask) requestClose();
}

useBackOverlay(
  () => props.interceptBack && props.open,
  () => requestClose(),
  {
    id: resolvedOverlayId,
    priority: props.backPriority,
    scope: props.backScope
  }
);

useScrollLock(
  () => props.lockScroll && props.open,
  resolvedOverlayId
);
</script>

<style scoped>
.ui-bottom-sheet-mask {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  box-sizing: border-box;
  overscroll-behavior: contain;
  animation: ui-bs-mask-in 180ms ease both;
}

.ui-bottom-sheet-mask.is-glass {
  padding: 20rpx;
  background: rgba(10, 17, 27, 0.34);
}

.ui-bottom-sheet-mask.is-solid {
  padding: 0;
  background: rgba(10, 17, 27, 0.28);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

.ui-bottom-sheet {
  width: 100%;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  overflow: hidden;
  overscroll-behavior: contain;
  animation: ui-bs-in 230ms cubic-bezier(0.22, 1, 0.32, 1) both;
  will-change: transform, opacity;
}

.ui-bottom-sheet.is-glass {
  border-radius: 28rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-strong);
}

.ui-bottom-sheet.is-solid {
  border-radius: 34rpx 34rpx 0 0;
  border: 1rpx solid rgba(15, 23, 42, 0.08);
  border-bottom: 0;
  background: #ffffff;
  box-shadow: 0 -18rpx 48rpx -16rpx rgba(15, 23, 42, 0.22);
  padding-bottom: calc(26rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
}

.ui-bottom-sheet-handle {
  align-self: center;
  width: 72rpx;
  height: 8rpx;
  border-radius: 999rpx;
  background: var(--line);
  margin-bottom: 16rpx;
  flex: 0 0 auto;
}

@keyframes ui-bs-mask-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes ui-bs-in {
  from {
    opacity: 0.72;
    transform: translate3d(0, 100%, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ui-bottom-sheet-mask,
  .ui-bottom-sheet {
    animation: none;
  }
}
</style>

<style>
html.glass-liquid .ui-bottom-sheet.is-glass {
  border-color: var(--glass-edge);
}

html.glass-off .ui-bottom-sheet.is-glass {
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  background: var(--dialog-fill);
  border-color: var(--line);
}

html[data-theme="dark"] .ui-bottom-sheet.is-solid,
html.has-photo.photo-dark .ui-bottom-sheet.is-solid {
  background: #17202e;
  border-color: rgba(176, 200, 230, 0.18);
  box-shadow: 0 -22rpx 56rpx -18rpx rgba(0, 0, 0, 0.56);
}

html[data-theme="dark"] .ui-bottom-sheet.is-solid .ui-bottom-sheet-handle,
html.has-photo.photo-dark .ui-bottom-sheet.is-solid .ui-bottom-sheet-handle {
  background: rgba(176, 200, 230, 0.26);
}

html.is-wide .ui-bottom-sheet-mask.is-solid {
  align-items: center;
  padding: 36rpx;
}

html.is-wide .ui-bottom-sheet-mask.is-solid .ui-bottom-sheet.is-solid {
  max-width: 720rpx;
  border-radius: 30rpx;
  border-bottom: 1rpx solid var(--line);
}

html.is-wide .ui-bottom-sheet-mask.is-solid .ui-bottom-sheet-handle {
  display: none;
}

html.keyboard-open .ui-bottom-sheet-mask {
  padding-bottom: calc(20rpx + var(--keyboard-height, 0px));
}

html.keyboard-open .ui-bottom-sheet-mask > .ui-bottom-sheet {
  max-height: calc(100vh - var(--keyboard-height, 0px) - 80rpx) !important;
}
</style>
