<template>
  <view v-if="sources.length > 0" class="chat-sources-box" :class="`is-${variant}`">
    <text class="chat-sources-head">参考来源（{{ sources.length }}）</text>
    <view class="chat-sources-list">
      <button
        v-for="(src, sIdx) in sources"
        :key="`${msgId}_src_${sIdx}`"
        class="chat-source-chip"
        @click.stop="emit('open-source', src)"
        @touchstart.stop
      >
        <text class="chat-source-title">{{ src.title || src.url || '参考链接' }}</text>
        <text v-if="src.url" class="chat-source-host">{{ formatSourceHost(src.url) }}</text>
      </button>
    </view>
  </view>
</template>

<script setup lang="ts">
import type { AiRuntimeSource } from '@/stores/aiRuntime';
import { formatSourceHost } from '@/utils/chatHelpers';

withDefaults(
  defineProps<{
    msgId: string;
    sources: AiRuntimeSource[];
    variant?: 'panel' | 'orb';
  }>(),
  {
    variant: 'panel'
  }
);

const emit = defineEmits<{
  'open-source': [source: AiRuntimeSource];
}>();
</script>

<style scoped>
.chat-sources-box {
  display: flex;
  flex-direction: column;
  border: 1rpx solid var(--line);
}
.chat-sources-box.is-panel {
  width: calc(100% - 60rpx);
  margin: 4rpx 0 0 60rpx;
  padding: 12rpx 14rpx;
  border-radius: 16rpx;
  background: var(--surface-soft);
  gap: 8rpx;
}
.chat-sources-box.is-orb {
  max-width: 92%;
  padding: 10rpx 12rpx;
  border-radius: 14rpx;
  background: var(--surface);
  gap: 6rpx;
}
.chat-sources-head {
  color: var(--text-secondary);
  font-size: 18rpx;
  font-weight: 720;
}
.chat-sources-box.is-orb .chat-sources-head {
  font-size: 17rpx;
}
.chat-sources-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx;
}
.chat-sources-box.is-orb .chat-sources-list {
  gap: 6rpx;
}
.chat-source-chip {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2rpx;
  max-width: 100%;
  margin: 0;
  padding: 8rpx 14rpx;
  border-radius: 12rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  text-align: left;
  line-height: 1.35;
}
.chat-sources-box.is-orb .chat-source-chip {
  padding: 6rpx 12rpx;
  border-radius: 10rpx;
  background: var(--surface-soft);
  line-height: 1.3;
}
.chat-source-chip::after { border: 0; }
.chat-source-chip:active { opacity: 0.8; }
.chat-source-title {
  font-size: 19rpx;
  font-weight: 660;
  max-width: 420rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chat-sources-box.is-orb .chat-source-title {
  font-size: 18rpx;
  max-width: 340rpx;
}
.chat-source-host {
  font-size: 16rpx;
  color: var(--accent-ink);
  opacity: 0.88;
}
.chat-sources-box.is-orb .chat-source-host {
  font-size: 15rpx;
}
</style>

<style>
html.glass-off .chat-sources-box.is-panel {
  background: var(--surface-strong);
}
</style>
