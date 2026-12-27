<template>
  <view v-if="visible" class="reading-import-mask" @click="close">
    <view
      class="reading-import-card glass-card"
      role="dialog"
      aria-modal="true"
      aria-label="外部出题 Prompt 与导入 JSON"
      @click.stop
    >
      <view class="rim-glow-bar" aria-hidden="true" />

      <view class="rim-head">
        <view class="rim-head-meta">
          <view class="rim-title-row">
            <view class="rim-head-icon">
              <AppIcon name="upload" :size="16" />
            </view>
            <text class="rim-title">外部出题 / 导入试卷</text>
          </view>
          <text class="rim-subtitle">无需云端 API · 复制 Prompt 到任意大模型生成后粘回 JSON</text>
        </view>
        <button class="rim-close-btn" aria-label="关闭导入弹窗" @click="close">
          <AppIcon name="close" :size="18" />
        </button>
      </view>

      <view class="rim-scroll">
        <!-- 区块一：专属出题 Prompt -->
        <view class="rim-section">
          <view class="rim-section-head">
            <text class="rim-section-label">① {{ promptSectionTitle }}</text>
            <button
              class="rim-chip-btn is-accent"
              :disabled="!promptText"
              @click="copyPrompt"
            >
              <AppIcon :name="promptCopied ? 'check' : 'sparkles'" :size="13" />
              <text>{{ promptCopied ? '已复制' : '一键复制' }}</text>
            </button>
          </view>
          <view class="rim-prompt-box">
            <text class="rim-prompt-text">{{ promptText || '当前暂无可复制的出题 Prompt。' }}</text>
          </view>
        </view>

        <!-- 区块二：粘贴 JSON 校验导入 -->
        <view class="rim-section">
          <view class="rim-section-head">
            <text class="rim-section-label">② 粘贴模型返回的 JSON</text>
            <view class="rim-head-btns">
              <button class="rim-chip-btn" @click="pasteFromClipboard">
                <AppIcon name="download" :size="13" />
                <text>从剪贴板粘贴</text>
              </button>
              <button
                v-if="jsonInput"
                class="rim-chip-btn"
                @click="clearInput"
              >
                <text>清空</text>
              </button>
            </view>
          </view>

          <textarea
            v-model="jsonInput"
            class="rim-json-input"
            maxlength="24000"
            placeholder="在这里粘贴大模型生成的 JSON（支持自动剥离 ```json 围栏与前后寒暄）"
            aria-label="粘贴阅读真题 JSON"
          />

          <view v-if="errorMsg" class="rim-error-bar" role="alert">
            <text class="rim-error-text">{{ errorMsg }}</text>
          </view>
        </view>
      </view>

      <view class="rim-actions">
        <button class="rim-btn is-secondary" @click="close">
          <text class="rim-btn-text">取消</text>
        </button>
        <button
          class="rim-btn is-primary"
          :disabled="!jsonInput.trim()"
          @click="validateAndImport"
        >
          <AppIcon name="check" :size="15" />
          <text class="rim-btn-text">校验并导入试卷</text>
        </button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { readClipboard } from '@/utils/clipboard';
import { parseReadingJson } from '@/utils/examPlugins/readingPartA';
import { parseClozeJson } from '@/utils/examPlugins/cloze';
import { parseNewTypeJson } from '@/utils/examPlugins/newType';
import type { ExamTypeId, ReadingPassageRecord } from '@/utils/examStudio';

const props = defineProps<{
  visible: boolean;
  promptText: string;
  examType?: ExamTypeId;
  initialJson?: string;
}>();

const promptSectionTitle = computed(() => {
  if (props.examType === 'cloze') return '完形填空专属出题 Prompt';
  if (props.examType === 'new_type') return '阅读新题型 Part B 专属出题 Prompt';
  return '英语二阅读 Part A 专属出题 Prompt';
});

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'imported', record: ReadingPassageRecord): void;
}>();

const jsonInput = ref('');
const errorMsg = ref('');
const promptCopied = ref(false);
let copyTimer: ReturnType<typeof setTimeout> | null = null;

function clearCopyTimer() {
  if (copyTimer !== null) {
    clearTimeout(copyTimer);
    copyTimer = null;
  }
}

function close() {
  clearCopyTimer();
  promptCopied.value = false;
  errorMsg.value = '';
  emit('close');
}

function copyPrompt() {
  const data = String(props.promptText || '').trim();
  if (!data) return;
  uni.setClipboardData({
    data,
    success: () => {
      promptCopied.value = true;
      clearCopyTimer();
      copyTimer = setTimeout(() => {
        copyTimer = null;
        promptCopied.value = false;
      }, 2200);
      uni.showToast({ title: '出题 Prompt 已复制', icon: 'success' });
    },
    fail: () => {
      uni.showToast({ title: '复制失败，请手动长按复制', icon: 'none' });
    }
  });
}

async function pasteFromClipboard() {
  errorMsg.value = '';
  const text = await readClipboard();
  if (!text || !text.trim()) {
    uni.showToast({ title: '剪贴板为空，请先复制 JSON', icon: 'none' });
    return;
  }
  jsonInput.value = text.trim();
  uni.showToast({ title: '已粘贴剪贴板内容', icon: 'success' });
}

function clearInput() {
  jsonInput.value = '';
  errorMsg.value = '';
}

function validateAndImport() {
  errorMsg.value = '';
  const raw = jsonInput.value.trim();
  if (!raw) {
    errorMsg.value = '请先粘贴大模型生成的 JSON 内容。';
    return;
  }
  try {
    const record = props.examType === 'cloze'
      ? parseClozeJson(raw)
      : props.examType === 'new_type'
        ? parseNewTypeJson(raw)
        : parseReadingJson(raw);
    jsonInput.value = '';
    emit('imported', record);
    emit('close');
    uni.showToast({ title: '已成功导入试卷', icon: 'success' });
  } catch (err) {
    errorMsg.value = (err as Error)?.message || 'JSON 校验未通过，请确认格式符合出题 Prompt 要求。';
  }
}

watch(
  () => props.visible,
  (isOpen) => {
    if (isOpen) {
      errorMsg.value = '';
      promptCopied.value = false;
      if (props.initialJson && props.initialJson.trim() && !jsonInput.value.trim()) {
        jsonInput.value = props.initialJson.trim();
      }
    } else {
      clearCopyTimer();
      promptCopied.value = false;
    }
  }
);

onBeforeUnmount(() => {
  clearCopyTimer();
});
</script>

<style scoped>
/* z-index: 380，低于 AiAgentOrb 半屏抽屉(420) 与 ConfirmDialog(999) */
.reading-import-mask {
  position: fixed;
  inset: 0;
  z-index: 380;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: calc(28rpx + max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)))
    24rpx
    calc(34rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  background: var(--dialog-mask);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  animation: rim-mask-in 170ms ease both;
  will-change: opacity;
}

@keyframes rim-mask-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.reading-import-card {
  position: relative;
  width: 100%;
  max-width: 660rpx;
  max-height: 84vh;
  display: flex;
  flex-direction: column;
  padding: 28rpx 24rpx 24rpx;
  border-radius: 30rpx;
  border: 1rpx solid var(--line);
  overflow: hidden;
  background:
    linear-gradient(158deg, var(--surface-strong), var(--surface) 74%) padding-box,
    linear-gradient(140deg, var(--glass-sheen), rgba(255, 255, 255, 0.06) 46%, var(--glass-refract)) border-box;
  -webkit-backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  box-shadow: 0 30rpx 64rpx -28rpx var(--shadow-dark), inset 0 2rpx 0 var(--glass-sheen);
  animation: rim-card-in 220ms cubic-bezier(0.22, 1, 0.32, 1) both;
  will-change: transform, opacity;
}

@keyframes rim-card-in {
  from {
    opacity: 0;
    transform: translate3d(0, 24rpx, 0) scale(0.95);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

.rim-glow-bar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 7rpx;
  background: var(--accent-track);
  opacity: 0.92;
  pointer-events: none;
}

.rim-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12rpx;
}

.rim-head-meta {
  flex: 1;
  min-width: 0;
}

.rim-title-row {
  display: flex;
  align-items: center;
  gap: 10rpx;
}

.rim-head-icon {
  width: 40rpx;
  height: 40rpx;
  border-radius: 13rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
}

.rim-title {
  color: var(--text);
  font-size: 31rpx;
  font-weight: 780;
  line-height: 1.2;
}

.rim-subtitle {
  display: block;
  margin-top: 6rpx;
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.38;
}

.rim-close-btn {
  flex: 0 0 auto;
  width: 54rpx;
  height: 54rpx;
  margin: 0;
  padding: 0;
  border-radius: 17rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease;
}
.rim-close-btn::after { border: 0; }
.rim-close-btn:active { transform: scale(0.92); }

.rim-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  margin-top: 18rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  padding-bottom: 4rpx;
}

.rim-section {
  padding: 16rpx 18rpx;
  border-radius: 22rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.rim-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10rpx;
}

.rim-section-label {
  color: var(--text);
  font-size: 23rpx;
  font-weight: 740;
}

.rim-head-btns {
  display: flex;
  align-items: center;
  gap: 8rpx;
}

.rim-chip-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 6rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 680;
  line-height: 1.25;
  transition: transform 120ms ease;
}
.rim-chip-btn::after { border: 0; }
.rim-chip-btn:active { transform: scale(0.95); }
.rim-chip-btn[disabled] { opacity: 0.45; }
.rim-chip-btn.is-accent {
  border-color: rgba(var(--accent-rgb), 0.34);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
}

.rim-prompt-box {
  max-height: 220rpx;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  padding: 12rpx 14rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
}

.rim-prompt-text {
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
}

.rim-json-input {
  width: 100%;
  min-height: 220rpx;
  max-height: 360rpx;
  padding: 14rpx 16rpx;
  box-sizing: border-box;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 22rpx;
  line-height: 1.5;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.rim-error-bar {
  padding: 12rpx 16rpx;
  border-radius: 14rpx;
  border: 1rpx solid rgba(215, 76, 100, 0.36);
  background: rgba(215, 76, 100, 0.10);
}

.rim-error-text {
  color: var(--danger);
  font-size: 22rpx;
  line-height: 1.45;
  word-break: break-word;
}

.rim-actions {
  display: flex;
  align-items: stretch;
  gap: 12rpx;
  margin-top: 18rpx;
}

.rim-btn {
  flex: 1;
  min-height: 82rpx;
  margin: 0;
  padding: 0 20rpx;
  border-radius: 22rpx;
  border: 1rpx solid transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  transition: transform 120ms ease, opacity 120ms ease;
}
.rim-btn::after { border: 0; }
.rim-btn:active { transform: scale(0.97); }
.rim-btn[disabled] { opacity: 0.45; }
.rim-btn.is-secondary {
  flex: 0 0 auto;
  min-width: 160rpx;
  background: var(--surface-soft);
  border-color: var(--line);
  color: var(--text);
}
.rim-btn.is-primary {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 6rpx 10rpx 22rpx var(--glow), inset 0 1rpx 0 rgba(255, 255, 255, 0.28);
}
.rim-btn-text {
  font-size: 25rpx;
  font-weight: 730;
}

@media (prefers-reduced-motion: reduce) {
  .reading-import-mask,
  .reading-import-card,
  .rim-close-btn,
  .rim-chip-btn,
  .rim-btn {
    animation: none;
    transition: none;
  }
}
</style>

<style>
html.is-wide .reading-import-mask .reading-import-card {
  max-width: 780rpx;
}
html[data-theme="dark"] .reading-import-mask .rim-error-bar,
html.has-photo.photo-dark .reading-import-mask .rim-error-bar {
  background: rgba(255, 130, 149, 0.14);
  border-color: rgba(255, 130, 149, 0.36);
}
html.glass-liquid .reading-import-mask .reading-import-card {
  border-color: var(--glass-edge);
}
html.glass-off .reading-import-mask .reading-import-card {
  background: var(--dialog-fill);
  border-color: var(--line);
}
</style>
