<template>
  <view v-if="receipts.length > 0" class="chat-receipt-list" :class="`is-${variant}`">
    <view
      v-for="rc in receipts"
      :key="rc.id"
      class="chat-receipt-card"
      :class="{
        'is-write': rc.group === 'write' && rc.ok,
        'is-fail': !rc.ok,
        'is-undone': rc.undone,
        'is-clickable': isReceiptClickable(rc)
      }"
      @click="emit('click-receipt', rc)"
    >
      <view class="chat-receipt-main">
        <AppIcon
          v-if="receiptDisplay(rc).showReadIcon"
          class="chat-receipt-icon"
          name="check"
          :size="variant === 'orb' ? 12 : 13"
        />
        <text v-if="receiptDisplay(rc).tag" class="chat-receipt-tag">{{ receiptDisplay(rc).tag }}</text>
        <text class="chat-receipt-text">{{ receiptDisplay(rc).text }}</text>
        <text v-if="isReceiptClickable(rc)" class="chat-receipt-jump" aria-hidden="true">›</text>
      </view>
      <button
        v-if="rc.group === 'write' && rc.ok && rc.undoPayload"
        class="chat-receipt-undo-btn"
        :disabled="rc.undone"
        @click.stop="emit('undo-receipt', rc.id)"
      >{{ rc.undone ? '已撤销' : '撤销' }}</button>
    </view>
  </view>
</template>

<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue';
import type { AiChatReceiptItem } from '@/stores/aiRuntime';
import { isReceiptClickable, receiptDisplay } from '@/utils/chatHelpers';

withDefaults(
  defineProps<{
    receipts: AiChatReceiptItem[];
    variant?: 'panel' | 'orb';
  }>(),
  {
    variant: 'panel'
  }
);

const emit = defineEmits<{
  'click-receipt': [receipt: AiChatReceiptItem];
  'undo-receipt': [receiptId: string];
}>();
</script>

<style scoped>
.chat-receipt-list {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.chat-receipt-list.is-panel {
  width: calc(100% - 60rpx);
  margin: 2rpx 0 0 60rpx;
}
.chat-receipt-list.is-orb {
  width: 100%;
  align-items: flex-start;
  gap: 7rpx;
}
.chat-receipt-card {
  max-width: 92%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding: 10rpx 14rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  transition: transform 120ms ease;
}
.chat-receipt-list.is-orb .chat-receipt-card {
  max-width: 88%;
  border-radius: 16rpx;
}
.chat-receipt-card.is-write {
  border-color: rgba(22, 136, 95, 0.34);
  background: rgba(22, 136, 95, 0.10);
}
.chat-receipt-card.is-fail {
  border-color: rgba(215, 76, 100, 0.34);
  background: rgba(215, 76, 100, 0.08);
}
.chat-receipt-card.is-undone {
  opacity: 0.68;
  border-color: var(--line);
  background: var(--surface-soft);
}
.chat-receipt-card.is-clickable {
  cursor: pointer;
}
.chat-receipt-card.is-clickable:active {
  transform: scale(0.985);
}
.chat-receipt-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6rpx;
}
.chat-receipt-icon {
  color: var(--accent-ink);
  flex: 0 0 auto;
}
.chat-receipt-tag {
  padding: 1rpx 8rpx;
  border-radius: 6rpx;
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 18rpx;
  font-weight: 740;
}
.chat-receipt-card.is-write .chat-receipt-tag {
  background: rgba(22, 136, 95, 0.20);
  color: var(--success);
}
.chat-receipt-card.is-fail .chat-receipt-tag {
  background: rgba(215, 76, 100, 0.18);
  color: var(--danger);
}
.chat-receipt-text {
  color: var(--text);
  font-size: 20rpx;
  line-height: 1.4;
}
.chat-receipt-jump {
  color: var(--success);
  font-size: 24rpx;
  font-weight: 760;
  margin-left: 2rpx;
  opacity: 0.85;
}
.chat-receipt-list.is-orb .chat-receipt-jump {
  font-size: 22rpx;
}
.chat-receipt-undo-btn {
  flex: 0 0 auto;
  margin: 0;
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(22, 136, 95, 0.42);
  background: var(--surface);
  color: var(--success);
  font-size: 19rpx;
  font-weight: 720;
  line-height: 1.25;
}
.chat-receipt-undo-btn::after { border: 0; }
.chat-receipt-undo-btn[disabled] {
  opacity: 0.52;
  border-color: var(--line);
  color: var(--text-secondary);
}
</style>
