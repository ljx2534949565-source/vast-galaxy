<template>
  <GlassModal
    :open="modelValue"
    :aria-label="title"
    :z-index="999"
    max-width="620rpx"
    padding="40rpx 34rpx 30rpx"
    mask-class="dialog-mask"
    panel-class="dialog"
    :overlay-id="overlayId"
    :back-priority="999"
    back-scope="global"
    @close="cancel"
  >
    <view class="dialog-title">{{ title }}</view>
    <view v-if="content" class="dialog-body">{{ content }}</view>
    <view class="dialog-actions">
      <button v-if="!single" class="dialog-button ghost" @click="cancel"><text class="btn-text">{{ cancelText }}</text></button>
      <button class="dialog-button" :class="[danger ? 'danger' : 'confirm', { 'is-long': confirmText.length > 6 }]" @click="confirm"><text class="btn-text">{{ confirmText }}</text></button>
    </view>
  </GlassModal>
</template>

<script setup lang="ts">
import GlassModal from '@/components/ui/GlassModal.vue';

withDefaults(
  defineProps<{
    modelValue: boolean;
    title: string;
    content?: string;
    confirmText?: string;
    cancelText?: string;
    danger?: boolean;
    single?: boolean;
  }>(),
  { content: '', confirmText: '确定', cancelText: '取消', danger: false, single: false }
);

const emit = defineEmits<{ 'update:modelValue': [boolean]; confirm: []; cancel: [] }>();

const overlayId = `confirm-dialog-${Math.random().toString(36).slice(2, 8)}`;

function cancel() {
  emit('update:modelValue', false);
  emit('cancel');
}
function confirm() {
  emit('update:modelValue', false);
  emit('confirm');
}
</script>

<style scoped>
.dialog-title { color: var(--text); font-size: 33rpx; font-weight: 750; letter-spacing: .5rpx; }
.dialog-body { margin-top: 20rpx; color: var(--text-secondary); font-size: 25rpx; line-height: 1.7; }
.dialog-actions { display: flex; gap: 16rpx; margin-top: 34rpx; align-items: stretch; }
.dialog-button {
  flex: 1;
  min-height: 84rpx;
  height: auto;
  margin: 0;
  padding: 16rpx 12rpx;
  border-radius: 22rpx;
  border: 1rpx solid transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.btn-text { font-size: 27rpx; font-weight: 700; line-height: 1.35; text-align: center; word-break: break-word; }
/* 长文案（如「从 Vast Galaxy 里卸载」）自动缩小字号，保证整句显示不被截断 */
.dialog-button.is-long .btn-text { font-size: 23rpx; }
.dialog-button::after { border: 0; }
.dialog-button:active { transform: scale(.96); }
.dialog-button.ghost { background: var(--surface-soft); border-color: var(--line); color: var(--text-secondary); }
.dialog-button.confirm { background: linear-gradient(135deg, var(--accent), var(--accent-2)); color: var(--accent-contrast); box-shadow: 8rpx 12rpx 24rpx var(--glow); }
.dialog-button.danger { background: linear-gradient(135deg, #d9556d, #ef8496); color: #fff; box-shadow: 8rpx 12rpx 24rpx rgba(220, 113, 135, .3); }
</style>
