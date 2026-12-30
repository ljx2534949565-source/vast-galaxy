<template>
  <GlassModal
    :open="open"
    :aria-label="mode === 'export' ? '导出备份' : '导入备份'"
    :z-index="350"
    max-width="700px"
    max-height="84vh"
    padding="28rpx"
    mask-class="modal-mask"
    panel-class="backup-modal"
    overlay-id="words-panel-backup-modal"
    :back-priority="350"
    back-scope="page"
    @close="emit('close')"
  >
    <view class="modal-head">
      <view class="top-title">{{ mode === 'export' ? '导出备份' : '导入备份' }}</view>
      <button class="icon-button" aria-label="关闭" @click="emit('close')"><AppIcon name="close" :size="21" /></button>
    </view>
    <view class="modal-tip">
      {{ mode === 'export' ? '已生成 JSON。可复制保存；H5 同时下载文件。' : '粘贴完整 JSON 后导入，现有学习数据将被替换。' }}
    </view>
    <textarea
      :value="modelValue"
      class="backup-textarea"
      :readonly="mode === 'export'"
      placeholder="粘贴 Vast Galaxy JSON 备份"
      maxlength="-1"
      @input="onInput"
    />
    <button v-if="mode === 'export'" class="primary-button" @click="emit('copy')">复制 JSON</button>
    <button v-else class="primary-button" :disabled="!modelValue.trim()" @click="emit('confirm-import')">确认导入</button>
  </GlassModal>
</template>

<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue';
import GlassModal from '@/components/ui/GlassModal.vue';

defineProps<{
  open: boolean;
  mode: 'export' | 'import';
  modelValue: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
  close: [];
  copy: [];
  'confirm-import': [];
}>();

function onInput(ev: { detail?: { value?: string }; target?: { value?: string } | null }) {
  emit('update:modelValue', String(ev.detail?.value ?? ev.target?.value ?? ''));
}
</script>

<style scoped>
.modal-head { display: flex; align-items: center; justify-content: space-between; }
.modal-tip { margin: 24rpx 0 16rpx; color: var(--text-secondary); font-size: 23rpx; line-height: 1.6; }
.backup-textarea {
  width: 100%;
  height: 330rpx;
  margin-bottom: 20rpx;
  padding: 20rpx;
  border: 1rpx solid var(--line);
  border-radius: 18rpx;
  background: var(--surface-soft);
  color: var(--text);
  font-size: 21rpx;
}
</style>
