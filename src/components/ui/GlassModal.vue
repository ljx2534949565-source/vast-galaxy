<template>
  <view
    v-if="open"
    class="ui-glass-modal-mask"
    :class="[maskClass, { 'is-soft18': maskBlur === 'soft18' }]"
    :style="{ zIndex: String(zIndex) }"
    @click="onMaskClick"
  >
    <view
      class="ui-glass-modal-card"
      :class="[panelClass, { 'is-flex-layout': layout === 'flex', 'has-wide-max': !!wideMaxWidth }]"
      :style="cardStyle"
      role="dialog"
      aria-modal="true"
      :aria-label="ariaLabel"
      @click.stop
    >
      <view v-if="glowBar" class="ui-glass-modal-glow" aria-hidden="true" />
      <view v-if="title" class="ui-glass-modal-head">
        <view class="ui-glass-modal-title">{{ title }}</view>
        <button
          v-if="showClose"
          class="icon-button ui-glass-modal-close"
          :aria-label="closeAriaLabel"
          @click="requestClose"
        >
          <AppIcon name="close" :size="21" />
        </button>
      </view>
      <slot />
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { useBackOverlay, type BackOverlayScope } from '@/utils/backNav';
import { useScrollLock } from '@/utils/scrollLock';

const props = withDefaults(
  defineProps<{
    open: boolean;
    title?: string;
    showClose?: boolean;
    closeAriaLabel?: string;
    ariaLabel?: string;
    zIndex?: number;
    maxWidth?: string;
    wideMaxWidth?: string;
    maxHeight?: string;
    padding?: string;
    layout?: 'scroll' | 'flex';
    gap?: string;
    maskBlur?: 'default' | 'soft18';
    glowBar?: boolean;
    closeOnMask?: boolean;
    maskClass?: string;
    panelClass?: string;
    overlayId?: string;
    backPriority?: number;
    backScope?: BackOverlayScope;
    lockScroll?: boolean;
    interceptBack?: boolean;
  }>(),
  {
    title: '',
    showClose: true,
    closeAriaLabel: '关闭',
    ariaLabel: '弹窗',
    zIndex: 900,
    maxWidth: '660rpx',
    wideMaxWidth: '',
    maxHeight: '86vh',
    padding: '32rpx 30rpx 28rpx',
    layout: 'scroll',
    gap: '',
    maskBlur: 'default',
    glowBar: false,
    closeOnMask: true,
    maskClass: '',
    panelClass: '',
    overlayId: '',
    backPriority: 900,
    backScope: 'global',
    lockScroll: true,
    interceptBack: true
  }
);

const emit = defineEmits<{
  close: [];
}>();

const resolvedOverlayId = props.overlayId || `ui-glass-modal-${Math.random().toString(36).slice(2, 8)}`;

const cardStyle = computed<Record<string, string>>(() => {
  const style: Record<string, string> = {
    maxWidth: props.maxWidth,
    maxHeight: props.maxHeight,
    padding: props.padding
  };
  if (props.gap) style.gap = props.gap;
  if (props.wideMaxWidth) style['--ui-gm-wide-max-width'] = props.wideMaxWidth;
  return style;
});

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
.ui-glass-modal-mask {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40rpx 34rpx;
  box-sizing: border-box;
  overscroll-behavior: contain;
  background: var(--dialog-mask);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  animation: ui-gm-mask-in 180ms ease both;
}

.ui-glass-modal-mask.is-soft18 {
  -webkit-backdrop-filter: blur(18px) saturate(150%);
  backdrop-filter: blur(18px) saturate(150%);
}

.ui-glass-modal-card {
  position: relative;
  width: 100%;
  box-sizing: border-box;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  border-radius: 32rpx;
  border: 1rpx solid var(--line);
  background:
    linear-gradient(158deg, var(--surface-strong), var(--surface) 72%) padding-box,
    linear-gradient(140deg, var(--glass-sheen), rgba(255, 255, 255, 0.05) 46%, var(--glass-refract)) border-box;
  -webkit-backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  box-shadow: 0 34rpx 70rpx -30rpx var(--shadow-dark), inset 0 2rpx 0 var(--glass-sheen);
  animation: ui-gm-card-in 230ms cubic-bezier(0.22, 1, 0.32, 1) both;
  will-change: transform, opacity;
}

.ui-glass-modal-card.is-flex-layout {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.ui-glass-modal-glow {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 8rpx;
  background: var(--accent-track);
  opacity: 0.92;
  pointer-events: none;
}

.ui-glass-modal-head {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  flex: 0 0 auto;
}

.ui-glass-modal-title {
  flex: 1;
  min-width: 0;
  color: var(--text);
  font-size: 36rpx;
  font-weight: 750;
  letter-spacing: 1rpx;
}

.ui-glass-modal-close {
  flex: 0 0 auto;
  margin: 0;
}

@keyframes ui-gm-mask-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes ui-gm-card-in {
  from {
    opacity: 0;
    transform: translate3d(0, 24rpx, 0) scale(0.95);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ui-glass-modal-mask,
  .ui-glass-modal-card {
    animation: none;
  }
}
</style>

<style>
html.is-wide .ui-glass-modal-card.has-wide-max {
  max-width: var(--ui-gm-wide-max-width) !important;
}

html.glass-liquid .ui-glass-modal-card {
  border-color: var(--glass-edge);
  box-shadow:
    0 34rpx 70rpx -30rpx var(--shadow-dark),
    inset 0 2rpx 0 var(--glass-sheen),
    inset 0 -1rpx 0 rgba(255, 255, 255, 0.16);
}

html.glass-off .ui-glass-modal-mask {
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

html.glass-off .ui-glass-modal-card {
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  background: var(--dialog-fill);
  border-color: var(--line);
}

html.keyboard-open .ui-glass-modal-mask {
  padding-bottom: calc(40rpx + var(--keyboard-height, 0px));
}

html.keyboard-open .ui-glass-modal-mask > .ui-glass-modal-card {
  max-height: calc(100vh - var(--keyboard-height, 0px) - 80rpx) !important;
}
</style>
