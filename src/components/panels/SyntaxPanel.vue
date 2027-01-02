<template>
  <view class="syntax-panel">
    <view class="page-content">
      <!-- 顶栏：标题 + SM-2 进度摘要 + 一键回炉胶囊 -->
      <view class="top-bar syntax-top-bar">
        <view class="syntax-heading">
          <view class="top-title">长难句拆解室</view>
          <view class="top-subtitle">
            已掌握 {{ syntax.masteredCount }}/{{ syntax.allSentences.length }} 句 · 今日待回炉 {{ syntax.dueCount }} 句
          </view>
        </view>
        <button
          class="syntax-due-pill"
          :class="{ 'is-has-due': syntax.dueCount > 0 }"
          :aria-label="syntax.dueCount > 0 ? `开始今日 ${syntax.dueCount} 句回炉复习` : '前往拆解工坊'"
          @click="handleHeaderAction"
        >
          <AppIcon name="review" :size="15" />
          <text>{{ syntax.dueCount > 0 ? `回炉 ${syntax.dueCount}` : '开拆' }}</text>
        </button>
      </view>

      <!-- 4 分区清爽分段导航条 -->
      <view class="syntax-seg-bar glass-card" role="tablist" aria-label="长难句拆解室分区切换">
        <button
          v-for="item in SECTIONS"
          :key="item.id"
          class="syntax-seg-btn"
          :class="{ on: syntax.activeSection === item.id }"
          role="tab"
          :aria-selected="syntax.activeSection === item.id"
          @click="pickSection(item.id)"
        >
          <text class="syntax-seg-label">{{ item.label }}</text>
          <text v-if="item.id === 'library' && syntax.dueCount > 0" class="syntax-seg-badge serif">
            {{ syntax.dueCount }}
          </text>
        </button>
      </view>

      <!-- 4 大核心分区内容 -->
      <view class="syntax-body">
        <SyntaxWorkshopSection
          v-if="syntax.activeSection === 'workshop'"
          @ask-ai="onAskAiTutor"
        />
        <SyntaxAtlasSection
          v-else-if="syntax.activeSection === 'atlas'"
          @practice-tag="onPracticeTag"
        />
        <SyntaxLibrarySection
          v-else-if="syntax.activeSection === 'library'"
          :initial-tag="libraryInitialTag"
        />
        <SyntaxAnalyzeSection
          v-else
          @open-ai-setup="openAiSetup"
          @go-ai-tab="goAiTab"
        />
      </view>
    </view>

    <!-- 就地配置云端 AI（与设置页/AI 页共用同一套 AiSetupDialog） -->
    <AiSetupDialog v-model="setupOpen" start="cloud" @saved="onAiSetupSaved" />
  </view>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import AiSetupDialog from '@/components/AiSetupDialog.vue';
import SyntaxAnalyzeSection from '@/components/syntax/SyntaxAnalyzeSection.vue';
import SyntaxAtlasSection from '@/components/syntax/SyntaxAtlasSection.vue';
import SyntaxLibrarySection from '@/components/syntax/SyntaxLibrarySection.vue';
import SyntaxWorkshopSection from '@/components/syntax/SyntaxWorkshopSection.vue';
import { useAiContextStore } from '@/stores/aiContext';
import { useAiRuntimeStore } from '@/stores/aiRuntime';
import { useLabStore } from '@/stores/lab';
import { useSettingsStore } from '@/stores/settings';
import { useSyntaxStore, type SyntaxSectionTab } from '@/stores/syntax';
import { playTapFeedback } from '@/utils/feedback';
import {
  buildSyntaxTutorPrompt,
  type SyntaxGrammarTag,
  type SyntaxSentence
} from '@/utils/syntaxLab';

const props = withDefaults(defineProps<{
  panelActive?: boolean;
}>(), {
  panelActive: false
});

const syntax = useSyntaxStore();
const lab = useLabStore();
const settings = useSettingsStore();
const aiRuntime = useAiRuntimeStore();
const aiContext = useAiContextStore();

const SECTIONS: ReadonlyArray<{ id: SyntaxSectionTab; label: string }> = [
  { id: 'workshop', label: '拆解工坊' },
  { id: 'atlas', label: '语法图谱' },
  { id: 'library', label: '专题题库' },
  { id: 'analyze', label: '随手拆句' }
];

const libraryInitialTag = ref<SyntaxGrammarTag | 'all'>('all');
const setupOpen = ref(false);

function syncSyntaxAiContext() {
  if (!props.panelActive) return;
  const active = syntax.activeSentence;
  aiContext.setContext({
    page: 'index',
    label: '长难句拆解室',
    extraHint: active ? `当前练习长难句：${active.sentence}` : undefined
  });
}

onMounted(() => {
  syntax.init();
  lab.init();
  if (props.panelActive) syncSyntaxAiContext();
});

watch(() => props.panelActive, (active) => {
  if (active) {
    syntax.init();
    syncSyntaxAiContext();
  }
});

watch(() => syntax.activeSentenceId, () => {
  syncSyntaxAiContext();
});

function pickSection(id: SyntaxSectionTab) {
  syntax.setSection(id);
  if (settings.haptic) void playTapFeedback();
}

function handleHeaderAction() {
  if (settings.haptic) void playTapFeedback();
  if (syntax.dueCount > 0) {
    syntax.startReviewRound();
    return;
  }
  syntax.setSection('workshop');
}

function onPracticeTag(tag: SyntaxGrammarTag) {
  if (settings.haptic) void playTapFeedback();
  libraryInitialTag.value = tag;
  syntax.setSection('library');
}

function onAskAiTutor(sentence: SyntaxSentence, step: number) {
  const prompt = buildSyntaxTutorPrompt(sentence, step);
  aiContext.setContext({
    page: 'index',
    label: '长难句拆解室 · AI 点拨',
    extraHint: `当前长难句：${sentence.sentence}\n核心主干：${sentence.trunkEn}`
  });
  if (settings.aiOrbEffectiveEnabled) {
    aiRuntime.openOrb('chat', prompt);
  } else {
    aiRuntime.pendingDraft = prompt;
    aiRuntime.pendingOpenChatView = true;
    aiRuntime.requestTabSwitch(1);
  }
}

function openAiSetup() {
  if (settings.haptic) void playTapFeedback();
  setupOpen.value = true;
}

function onAiSetupSaved() {
  lab.setNetwork(true);
  syntax.analyzeError = '';
  uni.showToast({ title: '云端 AI 已就绪，可以开始拆句啦', icon: 'none', duration: 1500 });
}

function goAiTab() {
  if (settings.haptic) void playTapFeedback();
  aiRuntime.requestTabSwitch(1);
}
</script>

<style scoped>
.syntax-panel { min-width: 0; }
.syntax-top-bar { align-items: center; gap: 16rpx; }
.syntax-heading { flex: 1; min-width: 0; }

.syntax-due-pill {
  flex: 0 0 auto;
  margin: 0;
  padding: 10rpx 20rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.34);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.16), rgba(var(--accent-2-rgb), 0.12));
  color: var(--accent-ink);
  font-size: 22rpx;
  font-weight: 740;
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.syntax-due-pill::after { border: 0; }
.syntax-due-pill:active { transform: scale(.94); }
.syntax-due-pill.is-has-due {
  border-color: transparent;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 0 8rpx 18rpx -6rpx var(--glow);
}

.syntax-seg-bar {
  padding: 8rpx;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6rpx;
}
.syntax-seg-btn {
  margin: 0;
  padding: 14rpx 6rpx;
  border-radius: 18rpx;
  border: 1rpx solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font-size: 22rpx;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
  white-space: nowrap;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.syntax-seg-btn::after { border: 0; }
.syntax-seg-btn:active { transform: scale(.95); }
.syntax-seg-btn.on {
  border-color: rgba(var(--accent-rgb), 0.36);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.22), rgba(var(--accent-2-rgb), 0.14));
  color: var(--accent-ink);
  font-weight: 760;
}
.syntax-seg-label { line-height: 1.2; }
.syntax-seg-badge {
  min-width: 28rpx;
  height: 28rpx;
  line-height: 28rpx;
  padding: 0 8rpx;
  border-radius: 999rpx;
  background: #e11d48;
  color: #ffffff;
  font-size: 17rpx;
  font-weight: 780;
  text-align: center;
}

.syntax-body { margin-top: 20rpx; }
</style>

<style>
/* 统一色块角色配色（供拆解工坊与随手拆句预览共享） */
.syntax-panel .an-chunk-chip.is-role-subject { color: #1d4ed8; background: rgba(37, 99, 235, 0.12); }
.syntax-panel .an-chunk-chip.is-role-predicate { color: #047857; background: rgba(5, 150, 105, 0.14); }
.syntax-panel .an-chunk-chip.is-role-object { color: #6d28d9; background: rgba(124, 58, 237, 0.12); }
.syntax-panel .an-chunk-chip.is-role-attributive { color: #b45309; background: rgba(217, 119, 6, 0.13); }
.syntax-panel .an-chunk-chip.is-role-adverbial { color: #0e7490; background: rgba(8, 145, 178, 0.13); }
.syntax-panel .an-chunk-chip.is-role-appositive { color: #be185d; background: rgba(219, 39, 119, 0.13); }
.syntax-panel .an-chunk-chip.is-role-non_finite { color: #c2410c; background: rgba(234, 88, 12, 0.13); }
.syntax-panel .an-chunk-chip.is-role-connector { color: #475569; background: rgba(100, 116, 139, 0.12); }

html[data-theme="dark"] .syntax-panel .an-chunk-chip.is-role-subject,
html.has-photo.photo-dark .syntax-panel .an-chunk-chip.is-role-subject { color: #93c5fd; background: rgba(59, 130, 246, 0.22); }
html[data-theme="dark"] .syntax-panel .an-chunk-chip.is-role-predicate,
html.has-photo.photo-dark .syntax-panel .an-chunk-chip.is-role-predicate { color: #6ee7b7; background: rgba(16, 185, 129, 0.24); }
html[data-theme="dark"] .syntax-panel .an-chunk-chip.is-role-object,
html.has-photo.photo-dark .syntax-panel .an-chunk-chip.is-role-object { color: #d8b4fe; background: rgba(168, 85, 247, 0.22); }
html[data-theme="dark"] .syntax-panel .an-chunk-chip.is-role-attributive,
html.has-photo.photo-dark .syntax-panel .an-chunk-chip.is-role-attributive { color: #fcd34d; background: rgba(245, 158, 11, 0.22); }
html[data-theme="dark"] .syntax-panel .an-chunk-chip.is-role-adverbial,
html.has-photo.photo-dark .syntax-panel .an-chunk-chip.is-role-adverbial { color: #67e8f9; background: rgba(6, 182, 212, 0.22); }
html[data-theme="dark"] .syntax-panel .an-chunk-chip.is-role-appositive,
html.has-photo.photo-dark .syntax-panel .an-chunk-chip.is-role-appositive { color: #f9a8d4; background: rgba(236, 72, 153, 0.22); }
html[data-theme="dark"] .syntax-panel .an-chunk-chip.is-role-non_finite,
html.has-photo.photo-dark .syntax-panel .an-chunk-chip.is-role-non_finite { color: #fdba74; background: rgba(249, 115, 22, 0.22); }
html[data-theme="dark"] .syntax-panel .an-chunk-chip.is-role-connector,
html.has-photo.photo-dark .syntax-panel .an-chunk-chip.is-role-connector { color: #cbd5e1; background: rgba(148, 163, 184, 0.20); }

html.glass-off .syntax-panel .syntax-seg-bar { background: var(--surface-strong); }
</style>
