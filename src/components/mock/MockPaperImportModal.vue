<template>
  <GlassModal
    :open="open"
    title="导入自定义整卷 JSON"
    aria-label="导入自定义整卷 JSON"
    max-width="720rpx"
    wide-max-width="920rpx"
    max-height="86vh"
    :glow-bar="true"
    overlay-id="mock-paper-import-modal"
    @close="emit('close')"
  >
    <view class="mpi-body">
      <view class="mpi-guide">
        <view class="mpi-guide-title">标准英语二 100 分制结构要求</view>
        <view class="mpi-guide-list">
          <text class="mpi-guide-item">• cloze：完形填空（1 篇 + 20 题，每题 0.5 分）</text>
          <text class="mpi-guide-item">• readingA：阅读理解 Part A（4 篇 × 5 题，每题 2 分）</text>
          <text class="mpi-guide-item">• newType：新题型 Part B（A–G 7 选项 + 5 题，每题 2 分）</text>
          <text class="mpi-guide-item">• translation / writingSmall / writingBig：翻译 15 分 + 小作文 10 分 + 图表大作文 15 分</text>
        </view>
        <view class="mpi-guide-actions">
          <button class="secondary-button mpi-small-btn" @click="copyTemplate">
            <AppIcon name="list" :size="16" />
            <text>复制 JSON 模板</text>
          </button>
          <button class="secondary-button mpi-small-btn" @click="toggleTemplatePreview">
            <text>{{ showTemplate ? '收起模板结构' : '查看模板结构' }}</text>
          </button>
        </view>
      </view>

      <view v-if="showTemplate" class="mpi-template-box">
        <text class="mpi-template-code">{{ MOCK_PAPER_IMPORT_TEMPLATE }}</text>
      </view>

      <view class="mpi-input-wrap">
        <view class="mpi-input-label">粘贴完整套卷 JSON（支持自动剥离 Markdown 代码围栏）</view>
        <textarea
          v-model="rawJson"
          class="mpi-textarea"
          maxlength="-1"
          placeholder='在此粘贴以 { "title": "...", "cloze": ..., "readingA": [...] } 组成的完整整卷 JSON…'
        />
      </view>

      <view v-if="errorMsg" class="mpi-error">{{ errorMsg }}</view>

      <view class="mpi-footer">
        <button class="secondary-button mpi-btn" @click="emit('close')">取消</button>
        <button
          class="primary-button mpi-btn"
          :disabled="!rawJson.trim()"
          @click="handleImport"
        >校验并导入套卷</button>
      </view>
    </view>
  </GlassModal>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import GlassModal from '@/components/ui/GlassModal.vue';
import { MOCK_PAPER_IMPORT_TEMPLATE, type MockExamPaper } from '@/utils/mockExam';
import { useMockExamStore } from '@/stores/mockExam';

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
  imported: [paper: MockExamPaper];
}>();

const mockStore = useMockExamStore();
const rawJson = ref('');
const errorMsg = ref('');
const showTemplate = ref(false);

watch(
  () => props.open,
  (val) => {
    if (val) {
      errorMsg.value = '';
    }
  }
);

function toggleTemplatePreview() {
  showTemplate.value = !showTemplate.value;
}

function copyTemplate() {
  uni.setClipboardData({
    data: MOCK_PAPER_IMPORT_TEMPLATE,
    success: () => uni.showToast({ title: 'JSON 模板已复制，可交给 AI 或按模板填写历年真题', icon: 'none', duration: 1800 })
  });
}

function handleImport() {
  errorMsg.value = '';
  try {
    const paper = mockStore.importCustomPaperJson(rawJson.value);
    rawJson.value = '';
    emit('imported', paper);
  } catch (err) {
    errorMsg.value = (err as Error)?.message || '导入失败，请核对 JSON 结构。';
  }
}
</script>

<style scoped>
.mpi-body {
  margin-top: 18rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}

.mpi-guide {
  padding: 18rpx 20rpx;
  border-radius: 20rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.mpi-guide-title {
  font-size: 24rpx;
  font-weight: 740;
  color: var(--text);
}

.mpi-guide-list {
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}

.mpi-guide-item {
  font-size: 20rpx;
  line-height: 1.5;
  color: var(--text-secondary);
}

.mpi-guide-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10rpx;
  margin-top: 4rpx;
}

.mpi-small-btn {
  margin: 0;
  min-height: 60rpx;
  padding: 0 18rpx;
  font-size: 21rpx;
}

.mpi-template-box {
  max-height: 280rpx;
  overflow-y: auto;
  padding: 16rpx;
  border-radius: 16rpx;
  background: rgba(15, 23, 42, 0.08);
  border: 1rpx solid var(--line);
}

.mpi-template-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 19rpx;
  line-height: 1.5;
  color: var(--text);
  white-space: pre-wrap;
  word-break: break-all;
}

.mpi-input-wrap {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.mpi-input-label {
  font-size: 22rpx;
  font-weight: 700;
  color: var(--text);
}

.mpi-textarea {
  width: 100%;
  height: 280rpx;
  padding: 16rpx;
  box-sizing: border-box;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 21rpx;
  line-height: 1.5;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.mpi-error {
  padding: 14rpx 16rpx;
  border-radius: 14rpx;
  background: rgba(239, 68, 68, 0.12);
  border: 1rpx solid rgba(239, 68, 68, 0.34);
  color: var(--danger);
  font-size: 21rpx;
  line-height: 1.5;
}

.mpi-footer {
  display: grid;
  grid-template-columns: 1fr 1.6fr;
  gap: 14rpx;
  margin-top: 4rpx;
}

.mpi-btn {
  margin: 0;
  min-height: 80rpx;
  font-size: 24rpx;
}
</style>
