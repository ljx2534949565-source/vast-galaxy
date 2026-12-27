<template>
  <view v-if="images.length > 0" class="cit-grid" :class="{ 'is-single': images.length === 1 }">
    <button
      v-for="img in images"
      :key="img.id"
      class="cit-item"
      :aria-label="'放大查看图片'"
      @click.stop="openLightbox(img.id)"
    >
      <img
        v-if="urlMap[img.id]"
        class="cit-img"
        :src="urlMap[img.id]"
        alt="聊天附件图片"
        loading="lazy"
      />
      <view v-else class="cit-placeholder">
        <text class="cit-placeholder-text">图片</text>
      </view>
    </button>

    <!-- 全屏 Lightbox 查看器（纯 GPU opacity，零 v-html） -->
    <view
      v-if="lightboxSrc"
      class="cit-lightbox-mask"
      data-no-bounce
      role="dialog"
      aria-modal="true"
      aria-label="图片放大预览"
      @click.stop="lightboxSrc = ''"
    >
      <img class="cit-lightbox-img" :src="lightboxSrc" alt="放大预览" @click.stop />
      <button class="cit-lightbox-close" aria-label="关闭大图预览" @click.stop="lightboxSrc = ''">
        <AppIcon name="close" :size="20" />
      </button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { getImageDataUrl, type ChatImageRef } from '@/utils/imageStore';

const props = defineProps<{
  images: ChatImageRef[];
}>();

const urlMap = reactive<Record<string, string>>({});
const lightboxSrc = ref('');

async function loadAll(list: ChatImageRef[]) {
  for (const item of list) {
    if (!item?.id || urlMap[item.id]) continue;
    const dataUrl = await getImageDataUrl(item.id);
    if (dataUrl) urlMap[item.id] = dataUrl;
  }
}

function openLightbox(id: string) {
  const src = urlMap[id];
  if (src) lightboxSrc.value = src;
}

watch(
  () => props.images.map((i) => i.id).join(','),
  () => {
    void loadAll(props.images);
  },
  { immediate: true }
);
</script>

<style>
.cit-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx;
  margin-bottom: 8rpx;
}
.cit-item {
  margin: 0;
  padding: 0;
  width: 148rpx;
  height: 148rpx;
  border-radius: 14rpx;
  overflow: hidden;
  border: 1rpx solid rgba(255, 255, 255, 0.28);
  background: rgba(15, 23, 42, 0.14);
  display: flex;
  align-items: center;
  justify-content: center;
}
.cit-grid.is-single .cit-item {
  width: 280rpx;
  height: 220rpx;
}
.cit-item::after { border: 0; }
.cit-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.cit-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}
.cit-placeholder-text {
  font-size: 20rpx;
  opacity: 0.72;
}
.cit-lightbox-mask {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(6, 10, 18, 0.92);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 36rpx;
}
.cit-lightbox-img {
  max-width: 100%;
  max-height: 88vh;
  object-fit: contain;
  border-radius: 12rpx;
}
.cit-lightbox-close {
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
.cit-lightbox-close::after { border: 0; }
</style>
