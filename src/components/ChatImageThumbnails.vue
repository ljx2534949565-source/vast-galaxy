<template>
  <view v-if="safeImages.length > 0" class="cit-root" :class="{ 'is-compact': compact }">
    <view
      class="cit-grid"
      :class="{
        'is-single': safeImages.length === 1,
        'is-pair': safeImages.length === 2,
        'is-multi': safeImages.length >= 3
      }"
    >
      <view
        v-for="(item, idx) in safeImages"
        :key="item.imageId"
        class="cit-cell"
        role="button"
        tabindex="0"
        :aria-label="`查看大图 ${idx + 1}/${safeImages.length}`"
        @click.stop="openLightbox(idx)"
      >
        <image
          v-if="thumbUrls[item.imageId]"
          class="cit-img"
          :src="thumbUrls[item.imageId]"
          mode="aspectFill"
        />
        <view v-else class="cit-fallback">
          <text class="cit-fallback-text">{{ failedIds[item.imageId] ? '图片已清理' : '加载中…' }}</text>
        </view>
      </view>
    </view>

    <!-- 全屏 Lightbox（Teleport 到 body 避免受抽屉 transform 约束；纯 opacity/transform 动效） -->
    <Teleport to="body">
      <view
        v-if="lightboxMounted"
        class="cit-lightbox-mask"
        :class="{ 'is-open': lightboxOpen }"
        role="dialog"
        aria-modal="true"
        aria-label="图片放大预览"
        @click="closeLightbox"
      >
        <view class="cit-lightbox-top" @click.stop>
          <text class="cit-lightbox-counter">{{ activeIndex + 1 }} / {{ safeImages.length }}</text>
          <text v-if="activeMetaText" class="cit-lightbox-meta">{{ activeMetaText }}</text>
          <button class="cit-lightbox-close" aria-label="关闭大图预览" @click="closeLightbox">
            <text class="cit-lightbox-close-x">×</text>
          </button>
        </view>

        <view class="cit-lightbox-stage" @click="closeLightbox">
          <view class="cit-lightbox-frame" @click.stop="onImageTap">
            <image
              v-if="activeFullSrc"
              class="cit-lightbox-img"
              :src="activeFullSrc"
              mode="aspectFit"
            />
            <view v-else class="cit-lightbox-empty">
              <text class="cit-lightbox-empty-text">图片不可用或已被清理</text>
            </view>
          </view>
        </view>

        <view v-if="safeImages.length > 1" class="cit-lightbox-nav" @click.stop>
          <button
            class="cit-nav-btn"
            :disabled="activeIndex <= 0"
            aria-label="上一张"
            @click="stepImage(-1)"
          >上一张</button>
          <text class="cit-lightbox-tip">双击图片或轻点空白关闭</text>
          <button
            class="cit-nav-btn"
            :disabled="activeIndex >= safeImages.length - 1"
            aria-label="下一张"
            @click="stepImage(1)"
          >下一张</button>
        </view>
        <view v-else class="cit-lightbox-nav is-single" @click.stop>
          <text class="cit-lightbox-tip">双击图片或轻点空白关闭</text>
        </view>
      </view>
    </Teleport>
  </view>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';
import { useBackOverlay } from '@/utils/backNav';
import { MAX_CHAT_ATTACHMENTS, type ChatImageRef } from '@/utils/chatContracts';
import { getImageDataUrl, getImageThumbUrl } from '@/utils/imageStore';
import { useScrollLock } from '@/utils/scrollLock';

let lightboxInstanceSeq = 0;

const props = withDefaults(defineProps<{
  images?: ChatImageRef[];
  compact?: boolean;
}>(), {
  images: () => [],
  compact: false
});

const thumbUrls = reactive<Record<string, string>>({});
const fullUrls = reactive<Record<string, string>>({});
const failedIds = reactive<Record<string, boolean>>({});
const loadingThumbSet = new Set<string>();
const loadingFullSet = new Set<string>();

const lightboxMounted = ref(false);
const lightboxOpen = ref(false);
const activeIndex = ref(0);
const lightboxOverlayId = `chat-image-lightbox-${++lightboxInstanceSeq}`;

let closeTimer: ReturnType<typeof setTimeout> | null = null;
let openRaf = 0;
let lastTapAt = 0;

const safeImages = computed(() =>
  (Array.isArray(props.images) ? props.images : []).slice(0, MAX_CHAT_ATTACHMENTS)
);

const activeRef = computed(() => safeImages.value[activeIndex.value] ?? null);

const activeFullSrc = computed(() => {
  const item = activeRef.value;
  if (!item) return '';
  return fullUrls[item.imageId] || thumbUrls[item.imageId] || '';
});

const activeMetaText = computed(() => {
  const item = activeRef.value;
  if (!item) return '';
  const kb = item.sizeBytes > 0 ? `${Math.max(1, Math.round(item.sizeBytes / 1024))} KB` : '';
  const dims = item.width > 0 && item.height > 0 ? `${item.width}×${item.height}` : '';
  return [dims, kb].filter(Boolean).join(' · ');
});

async function loadThumb(imageId: string) {
  if (!imageId || thumbUrls[imageId] || loadingThumbSet.has(imageId)) return;
  loadingThumbSet.add(imageId);
  try {
    const url = (await getImageThumbUrl(imageId)) || (await getImageDataUrl(imageId));
    if (url) {
      thumbUrls[imageId] = url;
      delete failedIds[imageId];
    } else {
      failedIds[imageId] = true;
    }
  } catch {
    failedIds[imageId] = true;
  } finally {
    loadingThumbSet.delete(imageId);
  }
}

async function loadFull(imageId: string) {
  if (!imageId || fullUrls[imageId] || loadingFullSet.has(imageId)) return;
  loadingFullSet.add(imageId);
  try {
    const url = (await getImageDataUrl(imageId)) || (await getImageThumbUrl(imageId));
    if (url) {
      fullUrls[imageId] = url;
    }
  } catch {
    // 忽略加载异常，保留缩略图兜底
  } finally {
    loadingFullSet.delete(imageId);
  }
}

watch(
  () => safeImages.value.map((i) => i.imageId).join(','),
  () => {
    for (const item of safeImages.value) {
      void loadThumb(item.imageId);
    }
  },
  { immediate: true }
);

function openLightbox(index: number) {
  const clamped = Math.max(0, Math.min(safeImages.value.length - 1, index));
  activeIndex.value = clamped;
  const current = safeImages.value[clamped];
  if (current) {
    void loadFull(current.imageId);
  }
  if (closeTimer !== null) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }
  lightboxMounted.value = true;
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    if (openRaf) window.cancelAnimationFrame(openRaf);
    openRaf = window.requestAnimationFrame(() => {
      openRaf = 0;
      lightboxOpen.value = true;
    });
  } else {
    lightboxOpen.value = true;
  }
}

function closeLightbox() {
  if (openRaf && typeof window !== 'undefined') {
    window.cancelAnimationFrame(openRaf);
    openRaf = 0;
  }
  lightboxOpen.value = false;
  if (closeTimer !== null) clearTimeout(closeTimer);
  closeTimer = setTimeout(() => {
    closeTimer = null;
    if (!lightboxOpen.value) {
      lightboxMounted.value = false;
    }
  }, 190);
}

function stepImage(delta: number) {
  const next = activeIndex.value + delta;
  if (next < 0 || next >= safeImages.value.length) return;
  activeIndex.value = next;
  const item = safeImages.value[next];
  if (item) void loadFull(item.imageId);
}

function onImageTap() {
  const now = Date.now();
  if (now - lastTapAt <= 320) {
    lastTapAt = 0;
    closeLightbox();
    return;
  }
  lastTapAt = now;
}

const lightboxActive = computed(() => Boolean(lightboxMounted.value || lightboxOpen.value));
useBackOverlay(() => lightboxActive.value, closeLightbox, {
  id: lightboxOverlayId,
  priority: 950,
  scope: 'global'
});
useScrollLock(() => lightboxActive.value, lightboxOverlayId);

onBeforeUnmount(() => {
  if (closeTimer !== null) clearTimeout(closeTimer);
  if (openRaf && typeof window !== 'undefined') window.cancelAnimationFrame(openRaf);
});
</script>

<style scoped>
.cit-root {
  margin-bottom: 10rpx;
}
.cit-root.is-compact {
  margin-bottom: 8rpx;
}

.cit-grid {
  display: grid;
  gap: 8rpx;
}
.cit-grid.is-single {
  grid-template-columns: minmax(0, 1fr);
}
.cit-grid.is-pair {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.cit-grid.is-multi {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.cit-cell {
  position: relative;
  overflow: hidden;
  border-radius: 14rpx;
  border: 1rpx solid rgba(255, 255, 255, 0.24);
  background: rgba(15, 23, 42, 0.14);
  cursor: pointer;
  transition: transform 120ms ease, opacity 120ms ease;
}
.cit-cell:active {
  transform: scale(0.97);
  opacity: 0.9;
}
.cit-grid.is-single .cit-cell {
  width: 300rpx;
  max-width: 100%;
  height: 220rpx;
}
.cit-root.is-compact .cit-grid.is-single .cit-cell {
  width: 240rpx;
  height: 176rpx;
}
.cit-grid.is-pair .cit-cell,
.cit-grid.is-multi .cit-cell {
  width: 168rpx;
  height: 144rpx;
}
.cit-root.is-compact .cit-grid.is-pair .cit-cell,
.cit-root.is-compact .cit-grid.is-multi .cit-cell {
  width: 138rpx;
  height: 118rpx;
}

.cit-img {
  width: 100%;
  height: 100%;
  display: block;
}
.cit-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8rpx;
  box-sizing: border-box;
}
.cit-fallback-text {
  font-size: 19rpx;
  color: rgba(255, 255, 255, 0.86);
  text-align: center;
}
</style>

<style>
.cit-lightbox-mask {
  position: fixed;
  inset: 0;
  z-index: 950;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  background: rgba(7, 11, 18, 0.92);
  padding: calc(max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)) + 20rpx) 24rpx calc(max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)) + 24rpx);
  box-sizing: border-box;
  overscroll-behavior: contain;
  opacity: 0;
  transition: opacity 180ms ease;
  will-change: opacity;
}
.cit-lightbox-mask.is-open {
  opacity: 1;
}

.cit-lightbox-top {
  display: flex;
  align-items: center;
  gap: 14rpx;
  flex: 0 0 auto;
}
.cit-lightbox-counter {
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.14);
  color: #ffffff;
  font-size: 22rpx;
  font-weight: 700;
}
.cit-lightbox-meta {
  color: rgba(255, 255, 255, 0.72);
  font-size: 20rpx;
}
.cit-lightbox-close {
  margin: 0 0 0 auto;
  width: 68rpx;
  height: 68rpx;
  padding: 0;
  border-radius: 50%;
  border: 1rpx solid rgba(255, 255, 255, 0.28);
  background: rgba(255, 255, 255, 0.14);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease, opacity 120ms ease;
}
.cit-lightbox-close::after { border: 0; }
.cit-lightbox-close:active { transform: scale(0.92); opacity: 0.85; }
.cit-lightbox-close-x {
  font-size: 38rpx;
  line-height: 1;
  transform: translateY(-2rpx);
}

.cit-lightbox-stage {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20rpx 0;
}
.cit-lightbox-frame {
  width: 100%;
  height: 100%;
  max-width: 960px;
  display: flex;
  align-items: center;
  justify-content: center;
  transform: scale(0.95);
  transition: transform 180ms cubic-bezier(0.22, 1, 0.32, 1);
  will-change: transform;
}
.cit-lightbox-mask.is-open .cit-lightbox-frame {
  transform: scale(1);
}
.cit-lightbox-img {
  width: 100%;
  height: 100%;
  max-height: 76vh;
}
.cit-lightbox-empty {
  padding: 28rpx 36rpx;
  border-radius: 18rpx;
  background: rgba(255, 255, 255, 0.10);
}
.cit-lightbox-empty-text {
  color: rgba(255, 255, 255, 0.82);
  font-size: 24rpx;
}

.cit-lightbox-nav {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}
.cit-lightbox-nav.is-single {
  justify-content: center;
}
.cit-nav-btn {
  margin: 0;
  padding: 10rpx 22rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(255, 255, 255, 0.28);
  background: rgba(255, 255, 255, 0.14);
  color: #ffffff;
  font-size: 21rpx;
  font-weight: 680;
  line-height: 1.3;
  transition: transform 120ms ease, opacity 120ms ease;
}
.cit-nav-btn::after { border: 0; }
.cit-nav-btn:active { transform: scale(0.95); }
.cit-nav-btn[disabled] { opacity: 0.36; }
.cit-lightbox-tip {
  color: rgba(255, 255, 255, 0.68);
  font-size: 20rpx;
}
</style>
