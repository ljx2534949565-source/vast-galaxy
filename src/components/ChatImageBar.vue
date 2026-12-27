<template>
  <view v-if="items.length > 0" class="cib-wrap">
    <view class="cib-thumbs" data-horizontal-scroll>
      <view v-for="(item, idx) in items" :key="item.key" class="cib-thumb">
        <img class="cib-thumb-img" :src="item.dataUrl" alt="待发送图片" @click.stop="previewSrc = item.dataUrl" />
        <button class="cib-thumb-del" aria-label="移除这张图片" @click.stop="$emit('remove', idx)">
          <AppIcon name="close" :size="11" />
        </button>
      </view>
    </view>
    <view class="cib-presets" data-horizontal-scroll>
      <button class="cib-preset" @click="$emit('preset', 'explain')">📷 拍题精讲</button>
      <button class="cib-preset" @click="$emit('preset', 'scan_words')">🔍 拍照扫词入库</button>
      <button class="cib-preset" @click="$emit('preset', 'transcribe_exam')">📄 转录进真题工坊</button>
    </view>

    <view
      v-if="previewSrc"
      class="cib-lightbox"
      data-no-bounce
      @click.stop="previewSrc = ''"
    >
      <img class="cib-lightbox-img" :src="previewSrc" alt="待发送图片预览" @click.stop />
      <button class="cib-lightbox-close" aria-label="关闭预览" @click.stop="previewSrc = ''">
        <AppIcon name="close" :size="20" />
      </button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import AppIcon from '@/components/AppIcon.vue';

export interface PendingChatImage {
  key: string;
  dataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  bytes: number;
}

defineProps<{
  items: PendingChatImage[];
}>();

defineEmits<{
  (e: 'remove', index: number): void;
  (e: 'preset', mode: 'explain' | 'scan_words' | 'transcribe_exam'): void;
}>();

const previewSrc = ref('');
</script>

<style>
.cib-wrap {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  margin-bottom: 8rpx;
}
.cib-thumbs {
  display: flex;
  align-items: center;
  gap: 10rpx;
  overflow-x: auto;
  scrollbar-width: none;
}
.cib-thumbs::-webkit-scrollbar { display: none; }
.cib-thumb {
  position: relative;
  flex: 0 0 auto;
  width: 96rpx;
  height: 96rpx;
  border-radius: 14rpx;
  overflow: hidden;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.cib-thumb-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.cib-thumb-del {
  position: absolute;
  top: 4rpx;
  right: 4rpx;
  width: 30rpx;
  height: 30rpx;
  margin: 0;
  padding: 0;
  border-radius: 999rpx;
  border: 0;
  background: rgba(15, 23, 42, 0.72);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
}
.cib-thumb-del::after { border: 0; }
.cib-presets {
  display: flex;
  align-items: center;
  gap: 8rpx;
  overflow-x: auto;
  scrollbar-width: none;
}
.cib-presets::-webkit-scrollbar { display: none; }
.cib-preset {
  flex: 0 0 auto;
  margin: 0;
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.34);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 700;
  line-height: 1.3;
  white-space: nowrap;
}
.cib-preset::after { border: 0; }
.cib-lightbox {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(6, 10, 18, 0.92);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 36rpx;
}
.cib-lightbox-img {
  max-width: 100%;
  max-height: 88vh;
  object-fit: contain;
}
.cib-lightbox-close {
  position: fixed;
  top: calc(28rpx + max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)));
  right: 28rpx;
  width: 68rpx;
  height: 68rpx;
  margin: 0;
  padding: 0;
  border-radius: 999rpx;
  border: 1rpx solid rgba(255, 255, 255, 0.28);
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
}
.cib-lightbox-close::after { border: 0; }
</style>
