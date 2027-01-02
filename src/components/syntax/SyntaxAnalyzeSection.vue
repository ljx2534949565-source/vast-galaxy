<template>
  <view class="an-section">
    <!-- 未配置 AI 友好引导 -->
    <view v-if="!hasAnyEngine" class="an-guide glass-card">
      <view class="an-guide-title">尚未开启可用 AI 引擎</view>
      <view class="an-guide-copy">
        「随手丢句拆解」复用了你现有的云端 API 或本地模型配置。开启联网并填好 API Key 后，粘贴任意真题/外刊长难句即可秒出结构化拆解，并一键加入 SM-2 回炉队列。
      </view>
      <view class="an-guide-acts">
        <button class="primary-button an-guide-btn" @click="emit('open-ai-setup')">立即配置云端 AI</button>
        <button class="secondary-button an-guide-sec" @click="emit('go-ai-tab')">前往 AI 页</button>
      </view>
    </view>

    <!-- 输入卡片 -->
    <view class="an-input-card glass-card">
      <view class="an-card-head">
        <view class="an-card-title">粘贴任意英文长难句</view>
        <text class="an-engine-pill" :class="{ 'is-ready': hasAnyEngine }">
          {{ hasCloud ? '云端模型就绪' : hasLocal ? '本地模型就绪' : '待配置 AI' }}
        </text>
      </view>

      <textarea
        v-model="inputText"
        class="an-textarea serif"
        auto-height
        maxlength="900"
        placeholder="粘贴你在阅读、翻译或外刊里卡壳的英文长难句，例如：Despite repeated warnings from economists..."
      />

      <view class="an-samples" data-horizontal-scroll>
        <text class="an-sample-label">试试示例：</text>
        <button
          v-for="(sample, idx) in SAMPLE_SENTENCES"
          :key="idx"
          class="an-sample-chip"
          @click="fillSample(sample.text)"
        >{{ sample.label }}</button>
      </view>

      <view class="an-input-foot">
        <text class="an-char-count">{{ inputText.trim().length }} / 900</text>
        <view class="an-btn-group">
          <button
            v-if="inputText.trim().length > 0 && !syntax.analyzing"
            class="secondary-button an-clear-btn"
            @click="clearAll"
          >清空</button>
          <button
            class="primary-button an-submit-btn"
            :disabled="syntax.analyzing || inputText.trim().length < 8"
            @click="runAnalyze"
          >
            <AppIcon name="sparkles" :size="16" />
            <text>{{ syntax.analyzing ? `AI 拆解中（${syntax.analyzeStreamChars} 字）…` : 'AI 一键结构化拆解' }}</text>
          </button>
        </view>
      </view>

      <view v-if="syntax.analyzeError" class="an-error-box">
        <text class="an-error-text">{{ syntax.analyzeError }}</text>
        <button v-if="!hasAnyEngine" class="an-error-action" @click="emit('open-ai-setup')">去配置</button>
      </view>
    </view>

    <!-- 结构化拆解结果预览 -->
    <view v-if="draft" class="an-result glass-card">
      <view class="an-result-head">
        <view class="an-result-title">拆解结果预览</view>
        <view class="an-result-tags">
          <text v-for="(tag, idx) in draft.tagLabels" :key="idx" class="an-tag-pill"># {{ tag }}</text>
        </view>
      </view>

      <view class="an-block is-trunk">
        <view class="an-block-label">核心主干</view>
        <view class="an-trunk-en serif">{{ draft.trunkEn }}</view>
        <view class="an-trunk-zh">{{ draft.trunkZh }}</view>
      </view>

      <view class="an-block">
        <view class="an-block-label">意群切分与核心谓语</view>
        <view class="an-chunks-wrap">
          <view
            v-for="chunk in draft.chunks"
            :key="chunk.id"
            class="an-chunk-chip"
            :class="`is-role-${chunk.role}`"
          >
            <text class="an-chunk-en serif">{{ chunk.text }}</text>
            <text class="an-chunk-tag">{{ chunk.isPredicate ? '★ 核心谓语' : chunk.label }}</text>
          </view>
        </view>
      </view>

      <view class="an-block">
        <view class="an-block-label">修饰层级解析</view>
        <view v-for="(node, idx) in draft.tree" :key="idx" class="an-tree-line" :class="`is-lvl-${node.level}`">
          <text class="an-tree-badge">{{ node.badge }}</text>
          <text class="an-tree-text">{{ node.text }} — {{ node.explain }}</text>
        </view>
      </view>

      <view class="an-block is-trans">
        <view class="an-block-label">地道中文参考译文</view>
        <view class="an-trans-zh">{{ draft.idiomaticZh }}</view>
        <view class="an-tip-sub">顺译技巧：{{ draft.translationTip }}</view>
      </view>

      <view class="an-result-actions">
        <button
          class="secondary-button an-save-btn"
          :disabled="alreadySaved"
          @click="saveOnly"
        >
          {{ alreadySaved ? '已存入难句库 ✓' : '存入我的难句库' }}
        </button>
        <button class="primary-button an-play-btn" @click="saveAndPractice">
          存入并进工坊 4 步练习 ›
        </button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { useLabStore } from '@/stores/lab';
import { useSettingsStore } from '@/stores/settings';
import { useSyntaxStore } from '@/stores/syntax';
import { playTapFeedback } from '@/utils/feedback';

const emit = defineEmits<{
  'open-ai-setup': [];
  'go-ai-tab': [];
}>();

const syntax = useSyntaxStore();
const lab = useLabStore();
const settings = useSettingsStore();

const SAMPLE_SENTENCES = [
  {
    label: '经济 · 插入语+从句',
    text: 'Retailers, facing thinner profit margins from rapid delivery promises, are rethinking loyalty programs that reward repeat visits rather than one-off discounts.'
  },
  {
    label: '科技 · 非谓语+结果状语',
    text: 'Designed to reduce administrative overload in community clinics, the triage assistant summarizes patient histories in seconds, freeing nurses to focus on bedside communication.'
  }
];

const inputText = ref('');

function applyPendingSentence() {
  const queued = syntax.consumePendingAnalyzeSentence();
  if (queued) {
    inputText.value = queued;
    syntax.clearAnalyzeDraft();
  }
}

onMounted(() => {
  applyPendingSentence();
});

watch(
  () => syntax.pendingAnalyzeSentence,
  (val) => {
    if (val) applyPendingSentence();
  }
);
const hasCloud = computed(() => lab.cloudReady && lab.ai.network === true);
const hasLocal = computed(() => lab.localLoaded);
const hasAnyEngine = computed(() => hasCloud.value || hasLocal.value);
const draft = computed(() => syntax.analyzedDraft);
const alreadySaved = computed(() =>
  Boolean(draft.value && syntax.customSentences.some((s) => s.id === draft.value?.id))
);

function fillSample(text: string) {
  inputText.value = text;
  if (settings.haptic) void playTapFeedback();
}

function clearAll() {
  inputText.value = '';
  syntax.clearAnalyzeDraft();
  if (settings.haptic) void playTapFeedback();
}

async function runAnalyze() {
  if (settings.haptic) void playTapFeedback();
  if (!hasAnyEngine.value) {
    syntax.analyzeError = '尚未配置可用 AI 引擎，请先点击上方按钮配置云端 API Key 或加载本地模型。';
    return;
  }
  await syntax.analyzeCustomSentence(inputText.value);
}

function saveOnly() {
  if (settings.haptic) void playTapFeedback();
  const saved = syntax.saveDraftToLibrary();
  if (saved) {
    uni.showToast({ title: '已存入我的难句库，并加入 SM-2 回炉队列', icon: 'none', duration: 1600 });
  }
}

function saveAndPractice() {
  if (settings.haptic) void playTapFeedback();
  const saved = syntax.saveDraftToLibrary();
  if (saved) {
    syntax.openSentenceInWorkshop(saved.id);
    uni.showToast({ title: '已入库并载入拆解工坊', icon: 'none', duration: 1300 });
  }
}
</script>

<style scoped>
.an-section { display: flex; flex-direction: column; gap: 16rpx; }

.an-guide {
  padding: 22rpx 24rpx;
  border-color: rgba(245, 158, 11, 0.36);
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.14), var(--surface) 74%);
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.an-guide-title { font-size: 27rpx; font-weight: 760; color: var(--text); }
.an-guide-copy { font-size: 22rpx; line-height: 1.55; color: var(--text-secondary); }
.an-guide-acts { display: flex; gap: 12rpx; }
.an-guide-btn { flex: 1; margin: 0; min-height: 76rpx; font-size: 22rpx; }
.an-guide-sec { flex: 0 0 auto; margin: 0; min-height: 76rpx; padding: 0 24rpx; font-size: 22rpx; }

.an-input-card { padding: 24rpx; display: flex; flex-direction: column; gap: 14rpx; }
.an-card-head { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; }
.an-card-title { font-size: 29rpx; font-weight: 760; color: var(--text); }
.an-engine-pill {
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 720;
  background: rgba(245, 158, 11, 0.15);
  color: #b45309;
}
.an-engine-pill.is-ready { background: rgba(16, 185, 129, 0.16); color: #047857; }

.an-textarea {
  width: 100%;
  min-height: 168rpx;
  padding: 18rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 25rpx;
  line-height: 1.6;
}

.an-samples { display: flex; align-items: center; gap: 10rpx; overflow-x: auto; padding-bottom: 2rpx; }
.an-sample-label { flex: 0 0 auto; font-size: 20rpx; color: var(--text-secondary); }
.an-sample-chip {
  flex: 0 0 auto;
  margin: 0;
  padding: 6rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 680;
  white-space: nowrap;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.an-sample-chip::after { border: 0; }
.an-sample-chip:active { transform: scale(.94); }

.an-input-foot { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; flex-wrap: wrap; }
.an-char-count { font-size: 20rpx; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.an-btn-group { display: flex; align-items: center; gap: 10rpx; margin-left: auto; }
.an-clear-btn { margin: 0; min-height: 74rpx; padding: 0 22rpx; font-size: 22rpx; }
.an-submit-btn { margin: 0; min-height: 74rpx; padding: 0 26rpx; font-size: 23rpx; }

.an-error-box {
  padding: 14rpx 16rpx;
  border-radius: 14rpx;
  background: rgba(239, 68, 68, 0.12);
  border: 1rpx solid rgba(239, 68, 68, 0.32);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}
.an-error-text { flex: 1; font-size: 21rpx; color: var(--danger); line-height: 1.45; }
.an-error-action {
  flex: 0 0 auto;
  margin: 0;
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  border: 0;
  background: var(--danger);
  color: #ffffff;
  font-size: 19rpx;
  font-weight: 720;
}
.an-error-action::after { border: 0; }

.an-result { padding: 24rpx; display: flex; flex-direction: column; gap: 16rpx; }
.an-result-head { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; flex-wrap: wrap; }
.an-result-title { font-size: 29rpx; font-weight: 760; color: var(--text); }
.an-result-tags { display: flex; flex-wrap: wrap; gap: 8rpx; }
.an-tag-pill {
  padding: 3rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 720;
}

.an-block {
  padding: 16rpx 18rpx;
  border-radius: 16rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.an-block.is-trunk { border-color: rgba(16, 185, 129, 0.36); background: rgba(16, 185, 129, 0.08); }
.an-block.is-trans { border-color: rgba(var(--accent-rgb), 0.32); }
.an-block-label { font-size: 20rpx; font-weight: 750; color: var(--text-secondary); }
.an-trunk-en { font-size: 25rpx; font-weight: 700; color: var(--text); line-height: 1.5; }
.an-trunk-zh { font-size: 23rpx; color: var(--text-secondary); line-height: 1.5; }

.an-chunks-wrap { display: flex; flex-wrap: wrap; gap: 10rpx; }
.an-chunk-chip {
  padding: 10rpx 14rpx;
  border-radius: 14rpx;
  display: inline-flex;
  flex-direction: column;
  gap: 4rpx;
}
.an-chunk-en { font-size: 23rpx; font-weight: 650; }
.an-chunk-tag { font-size: 17rpx; opacity: .88; font-weight: 700; }

.an-tree-line { display: flex; align-items: baseline; gap: 10rpx; font-size: 22rpx; line-height: 1.5; color: var(--text); }
.an-tree-line.is-lvl-1 { padding-left: 16rpx; }
.an-tree-line.is-lvl-2 { padding-left: 32rpx; }
.an-tree-badge {
  flex: 0 0 auto;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 720;
}
.an-tree-text { flex: 1; color: var(--text); }

.an-trans-zh { font-size: 25rpx; line-height: 1.65; color: var(--text); font-weight: 600; }
.an-tip-sub { font-size: 21rpx; line-height: 1.5; color: var(--text-secondary); }

.an-result-actions { display: flex; gap: 12rpx; }
.an-save-btn { flex: 0 0 auto; margin: 0; min-height: 78rpx; padding: 0 22rpx; font-size: 22rpx; }
.an-play-btn { flex: 1; margin: 0; min-height: 78rpx; padding: 0 22rpx; font-size: 23rpx; }
</style>

<style>
html[data-theme="dark"] .syntax-panel .an-engine-pill,
html.has-photo.photo-dark .syntax-panel .an-engine-pill { color: #fcd34d; }
html[data-theme="dark"] .syntax-panel .an-engine-pill.is-ready,
html.has-photo.photo-dark .syntax-panel .an-engine-pill.is-ready { color: #6ee7b7; }
html.glass-off .syntax-panel .an-guide,
html.glass-off .syntax-panel .an-input-card,
html.glass-off .syntax-panel .an-result { background: var(--surface-strong); }
</style>
