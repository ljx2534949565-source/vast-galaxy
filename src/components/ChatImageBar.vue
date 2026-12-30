<template>
  <view v-if="images.length > 0" class="chat-image-bar" :class="{ 'is-compact': compact }">
    <!-- 快捷识图场景胶囊（带图一键直发） -->
    <view class="cib-quick-row">
      <button
        v-for="item in QUICK_SCENARIOS"
        :key="item.id"
        class="cib-quick-pill"
        :disabled="disabled"
        @click="onQuickSend(item.prompt)"
      >
        <text>{{ item.label }}</text>
      </button>
    </view>

    <!-- 待发送缩略图预览条（最多 4 张） -->
    <view class="cib-strip">
      <view
        v-for="img in visibleImages"
        :key="img.imageId"
        class="cib-thumb-wrap"
      >
        <image
          v-if="thumbMap[img.imageId]"
          class="cib-thumb-img"
          :src="thumbMap[img.imageId]"
          mode="aspectFill"
        />
        <view v-else class="cib-thumb-placeholder">
          <text class="cib-thumb-loading">图</text>
        </view>
        <button
          class="cib-remove-btn"
          :disabled="disabled"
          aria-label="移除待发送图片"
          @click.stop="onRemove(img.imageId)"
        >
          <text class="cib-remove-x">×</text>
        </button>
      </view>
      <text class="cib-count">{{ visibleImages.length }}/{{ MAX_CHAT_ATTACHMENTS }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, reactive, watch } from 'vue';
import { MAX_CHAT_ATTACHMENTS, type ChatImageRef } from '@/utils/chatContracts';
import { getImageDataUrl, getImageThumbUrl } from '@/utils/imageStore';

interface QuickScenario {
  id: string;
  label: string;
  prompt: string;
}

const QUICK_SCENARIOS: ReadonlyArray<QuickScenario> = [
  {
    id: 'explain_question',
    label: '📷 拍题精讲',
    prompt: '请仔细查看图片中的考研英语题目：先明确给出答案与考查定位，再逐句拆解核心长难句结构，并逐一分析每个干扰项为什么错。'
  },
  {
    id: 'scan_words',
    label: '🔍 拍照扫词入库',
    prompt: '请识别图片中的考研重点英文词汇：属于核心 2192 词库的请调用查词工具标出 Unit·Lesson、音标与核心释义，并按需帮我收藏或加入错词本；不在核心 2192 词库中的生词请结合考研英语大纲判定为扩展词（extended）或超纲词（beyond），调用新增扩展生词工具直接入库复习。'
  },
  {
    id: 'transcribe_exam',
    label: '📄 转录进真题工坊',
    prompt: '请将图片中的英文阅读文章完整、准确地转录为规整的英文段落，并严格使用 <<<EXAM_IMPORT>>> 与 <<<END_EXAM_IMPORT>>> 协议块包裹 JSON（包含 title 和 paragraphs 数组）输出，便于我一键导入真题工坊精读。'
  }
];

const props = withDefaults(defineProps<{
  images: ChatImageRef[];
  disabled?: boolean;
  compact?: boolean;
}>(), {
  disabled: false,
  compact: false
});

const emit = defineEmits<{
  (e: 'remove', imageId: string): void;
  (e: 'quick-send', promptText: string): void;
}>();

const thumbMap = reactive<Record<string, string>>({});
const loadingIds = new Set<string>();

const visibleImages = computed(() =>
  (Array.isArray(props.images) ? props.images : []).slice(0, MAX_CHAT_ATTACHMENTS)
);

async function ensureThumb(imageId: string) {
  if (!imageId || thumbMap[imageId] || loadingIds.has(imageId)) return;
  loadingIds.add(imageId);
  try {
    const thumb = (await getImageThumbUrl(imageId)) || (await getImageDataUrl(imageId));
    if (thumb) {
      thumbMap[imageId] = thumb;
    }
  } catch {
    // 忽略单张加载失败
  } finally {
    loadingIds.delete(imageId);
  }
}

watch(
  () => visibleImages.value.map((item) => item.imageId).join(','),
  () => {
    const currentSet = new Set(visibleImages.value.map((item) => item.imageId));
    for (const key of Object.keys(thumbMap)) {
      if (!currentSet.has(key)) {
        delete thumbMap[key];
      }
    }
    for (const item of visibleImages.value) {
      void ensureThumb(item.imageId);
    }
  },
  { immediate: true }
);

function onRemove(imageId: string) {
  if (props.disabled) return;
  emit('remove', imageId);
}

function onQuickSend(promptText: string) {
  if (props.disabled) return;
  emit('quick-send', promptText);
}
</script>

<style scoped>
.chat-image-bar {
  flex: 0 0 auto;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  margin-bottom: 10rpx;
  padding: 12rpx 14rpx;
  box-sizing: border-box;
  border-radius: 20rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  overscroll-behavior: contain;
}
.chat-image-bar.is-compact {
  gap: 8rpx;
  margin-bottom: 6rpx;
  padding: 10rpx 12rpx;
  border-radius: 16rpx;
}

.cib-quick-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}
.cib-quick-pill {
  margin: 0;
  padding: 6rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.36);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 700;
  line-height: 1.3;
  transition: transform 120ms ease, opacity 120ms ease;
}
.cib-quick-pill::after { border: 0; }
.cib-quick-pill:active { transform: scale(0.96); opacity: 0.84; }
.cib-quick-pill[disabled] { opacity: 0.45; }
.chat-image-bar.is-compact .cib-quick-pill {
  padding: 5rpx 12rpx;
  font-size: 18rpx;
}

.cib-strip {
  display: flex;
  align-items: center;
  gap: 12rpx;
  overflow-x: auto;
  touch-action: pan-x;
  overscroll-behavior: contain;
  padding: 12rpx 12rpx 2rpx 2rpx;
}
.cib-thumb-wrap {
  position: relative;
  flex: 0 0 auto;
  width: 108rpx;
  height: 108rpx;
  border-radius: 14rpx;
  overflow: visible;
}
.chat-image-bar.is-compact .cib-thumb-wrap {
  width: 88rpx;
  height: 88rpx;
}
.cib-thumb-img {
  width: 100%;
  height: 100%;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: block;
}
.cib-thumb-placeholder {
  width: 100%;
  height: 100%;
  border-radius: 14rpx;
  border: 1rpx dashed var(--line);
  background: var(--surface-soft);
  display: flex;
  align-items: center;
  justify-content: center;
}
.cib-thumb-loading {
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 660;
}
.cib-remove-btn {
  position: absolute;
  top: -10rpx;
  right: -10rpx;
  width: 34rpx;
  height: 34rpx;
  margin: 0;
  padding: 0;
  border-radius: 50%;
  border: 1.5rpx solid #ffffff;
  background: rgba(20, 26, 36, 0.82);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
  transition: transform 120ms ease, opacity 120ms ease;
}
.cib-remove-btn::after { border: 0; }
.cib-remove-btn:active { transform: scale(0.9); }
.cib-remove-btn[disabled] { opacity: 0.4; }
.cib-remove-x {
  font-size: 22rpx;
  font-weight: 700;
  line-height: 1;
  transform: translateY(-1rpx);
}
.cib-count {
  margin-left: auto;
  flex: 0 0 auto;
  color: var(--text-secondary);
  font-size: 18rpx;
  font-weight: 680;
}
</style>

<style>
html[data-theme="dark"] .chat-image-bar,
html.has-photo.photo-dark .chat-image-bar {
  background: var(--surface-strong);
  border-color: var(--line);
}
html[data-theme="dark"] .chat-image-bar .cib-quick-pill,
html.has-photo.photo-dark .chat-image-bar .cib-quick-pill {
  background: rgba(var(--accent-rgb), 0.22);
  border-color: rgba(var(--accent-rgb), 0.48);
}
html.glass-off .chat-image-bar {
  background: var(--surface-strong);
}
</style>
