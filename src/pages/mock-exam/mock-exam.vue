<template>
  <view class="page mock-exam-page">
    <view class="page-content mock-exam-content">
      <!-- ① 套卷管理中心 -->
      <MockPaperHubView
        v-if="viewMode === 'hub'"
        ref="hubRef"
        :papers="mockStore.allPapers"
        :records="mockStore.records"
        :draft="mockStore.draft"
        :stats-map="statsMap"
        :coverage="mockStore.workshopCoverage"
        :overall-best-score="mockStore.overallBestScore"
        @go-back="goHome"
        @open-import="importOpen = true"
        @resume-draft="resumeExistingDraft"
        @ask-discard-draft="askDiscardDraft"
        @assemble-only="handleAssembleOnly"
        @assemble-and-start="handleAssembleAndStart"
        @start-exam="startFreshExam"
        @open-report="openReportById"
        @ask-delete-paper="askDeletePaper"
      />

      <!-- ② 沉浸式 180 分钟考场模式 -->
      <MockExamSessionView
        v-else-if="viewMode === 'exam' && activeExamPaper && mockStore.draft"
        :paper="activeExamPaper"
        :draft="mockStore.draft"
        @request-exit="askExitExam"
        @request-submit="askSubmitExam"
        @toggle-pause="togglePracticePause"
        @switch-section="onSwitchSection"
        @switch-reading="onSwitchReading"
        @pick-option="onPickOption"
        @toggle-flag="onToggleFlag"
        @toggle-highlight="onToggleHighlight"
        @update-subjective="onUpdateSubjective"
        @flush-draft="mockStore.flushDraft()"
      />

      <!-- ③ 多维考场复盘报告页 -->
      <MockExamReportView
        v-else-if="viewMode === 'report' && activeReportAttempt"
        :attempt="activeReportAttempt"
        :paper="activeReportPaper"
        :grading-target="mockStore.gradingTarget"
        :grading-status="mockStore.gradingStatus"
        :grading-error="mockStore.gradingError"
        @back-hub="backToHub"
        @retake="onRetakeFromReport"
        @grade-all-ai="onGradeAllAi"
        @grade-one-ai="onGradeOneAi"
        @save-manual="onSaveManualScore"
        @sync-mistakes="onSyncMistakes"
        @send-to-syntax="onSendToSyntaxLab"
        @save-to-writing-vault="onOpenSaveToWritingVault"
        @open-ai-setup="aiSetupOpen = true"
      />
    </view>

    <!-- 自定义 JSON 套卷导入弹窗 -->
    <MockPaperImportModal
      :open="importOpen"
      @close="importOpen = false"
      @imported="onCustomPaperImported"
    />

    <!-- 就地配置云端 AI（用于主观题 AI 批改未配置时） -->
    <AiSetupDialog v-model="aiSetupOpen" start="cloud" @saved="onAiSetupSaved" />

    <!-- 一键存入写作语料库弹窗（仅针对大小作文批改，不含翻译） -->
    <WritingQuickSaveModal
      :open="writingVaultSaveOpen"
      :initial-english="writingVaultDraft.english"
      :initial-chinese="writingVaultDraft.chinese"
      :initial-category="writingVaultDraft.category"
      :initial-scene-tag="writingVaultDraft.sceneTag"
      source="mock_ai"
      @close="writingVaultSaveOpen = false"
      @saved="onWritingVaultSaved"
    />

    <!-- 统一确认弹窗 -->
    <ConfirmDialog
      v-if="dialog"
      :model-value="true"
      :title="dialog.title"
      :content="dialog.content"
      :confirm-text="dialog.confirmText"
      :cancel-text="dialog.cancelText"
      :danger="dialog.danger"
      :single="dialog.single"
      @confirm="confirmDialog"
      @cancel="dialog = null"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { onHide, onShow, onUnload } from '@dcloudio/uni-app';
import AiSetupDialog from '@/components/AiSetupDialog.vue';
import ConfirmDialog from '@/components/ConfirmDialog.vue';
import MockExamReportView from '@/components/mock/MockExamReportView.vue';
import MockExamSessionView from '@/components/mock/MockExamSessionView.vue';
import MockPaperHubView from '@/components/mock/MockPaperHubView.vue';
import MockPaperImportModal from '@/components/mock/MockPaperImportModal.vue';
import WritingQuickSaveModal from '@/components/writing/WritingQuickSaveModal.vue';
import { getDefaultBuiltinMockPaper } from '@/data/mockExamPapers';
import { useAiContextStore } from '@/stores/aiContext';
import { useAiRuntimeStore } from '@/stores/aiRuntime';
import { useExamStore } from '@/stores/exam';
import { useLabStore } from '@/stores/lab';
import { useMockExamStore } from '@/stores/mockExam';
import { useSettingsStore } from '@/stores/settings';
import { useSyntaxStore } from '@/stores/syntax';
import { BACK_OVERLAY_PRIORITY, useBackOverlay } from '@/utils/backNav';
import { playTapFeedback } from '@/utils/feedback';
import {
  formatClockMMSS,
  type MockExamMode,
  type MockExamPaper,
  type MockPaperStats,
  type MockSectionId,
  type MockSubjectiveKey
} from '@/utils/mockExam';
import { inferWritingCategory, type WritingCorpusCategory } from '@/utils/writingVault';

interface DialogState {
  title: string;
  content: string;
  confirmText: string;
  cancelText?: string;
  danger?: boolean;
  single?: boolean;
  onConfirm: () => void;
}

const mockStore = useMockExamStore();
const examStore = useExamStore();
const settings = useSettingsStore();
const lab = useLabStore();
const syntaxStore = useSyntaxStore();
const aiRuntime = useAiRuntimeStore();
const aiContext = useAiContextStore();

const viewMode = ref<'hub' | 'exam' | 'report'>('hub');
const activeReportId = ref('');
const importOpen = ref(false);
const aiSetupOpen = ref(false);
const writingVaultSaveOpen = ref(false);
const writingVaultDraft = reactive<{
  english: string;
  chinese: string;
  category: WritingCorpusCategory;
  sceneTag: string;
}>({
  english: '',
  chinese: '',
  category: 'big_intro',
  sceneTag: ''
});
const dialog = ref<DialogState | null>(null);
const hubRef = ref<InstanceType<typeof MockPaperHubView> | null>(null);

let timerHandle = 0;
let lastTickAt = 0;
let secondsSincePersist = 0;
let subjectiveSaveTimer = 0;
let timeUpPromptShown = false;

const statsMap = computed<Record<string, MockPaperStats>>(() => {
  const map: Record<string, MockPaperStats> = {};
  for (const p of mockStore.allPapers) {
    map[p.id] = mockStore.statsOfPaper(p.id);
  }
  return map;
});

const activeExamPaper = computed<MockExamPaper | null>(() => {
  if (!mockStore.draft) return null;
  return mockStore.getPaperById(mockStore.draft.paperId) ?? getDefaultBuiltinMockPaper();
});

const activeReportAttempt = computed(() => {
  if (!activeReportId.value) return mockStore.records[0] ?? null;
  return mockStore.records.find((r) => r.id === activeReportId.value) ?? mockStore.records[0] ?? null;
});

const activeReportPaper = computed<MockExamPaper | null>(() => {
  const att = activeReportAttempt.value;
  if (!att) return null;
  return att.paperSnapshot ?? mockStore.getPaperById(att.paperId) ?? getDefaultBuiltinMockPaper();
});

/* ── 严格模式自动屏蔽全局 AI 悬浮球 ── */
watch(
  [viewMode, () => mockStore.draft?.mode],
  ([mode, draftMode]) => {
    const muteOrb = mode === 'exam' && draftMode === 'strict';
    aiRuntime.setStrictExamMuted(muteOrb);
    aiContext.setContext({
      page: 'exam',
      label: mode === 'exam'
        ? '180分钟整卷模考 · 考场中'
        : mode === 'report'
          ? '180分钟整卷模考 · 复盘报告'
          : '180分钟整卷模考 · 套卷中心'
    });
  },
  { immediate: true }
);

/* ── 安卓系统返回键拦截（考场内防误退 / 报告页回中心） ── */
useBackOverlay(
  () => viewMode.value !== 'hub',
  () => {
    if (viewMode.value === 'exam') {
      askExitExam();
    } else if (viewMode.value === 'report') {
      backToHub();
    }
  },
  {
    id: 'mock-exam-subview-back',
    priority: BACK_OVERLAY_PRIORITY.SUB_VIEW,
    scope: 'page'
  }
);

/* ── 精准 180 分钟计时 + 分题型自动计秒 + 实时防丢落盘 ── */
function stopExamTimer() {
  if (timerHandle && typeof window !== 'undefined') {
    window.clearInterval(timerHandle);
  }
  timerHandle = 0;
  lastTickAt = 0;
  secondsSincePersist = 0;
}

function startExamTimer() {
  stopExamTimer();
  if (viewMode.value !== 'exam' || !mockStore.draft) return;
  lastTickAt = Date.now();
  timeUpPromptShown = false;

  if (typeof window === 'undefined') return;
  timerHandle = window.setInterval(() => {
    const d = mockStore.draft;
    if (viewMode.value !== 'exam' || !d) {
      stopExamTimer();
      return;
    }
    if (d.paused) {
      lastTickAt = Date.now();
      return;
    }
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      // 切后台时不虚耗倒计时，并确保已落盘
      lastTickAt = Date.now();
      return;
    }

    const now = Date.now();
    const rawDelta = Math.floor((now - lastTickAt) / 1000);
    if (rawDelta <= 0) return;
    lastTickAt += rawDelta * 1000;
    const clampedDelta = Math.min(rawDelta, 5);
    secondsSincePersist += clampedDelta;
    const shouldPersist = secondsSincePersist >= 5;
    if (shouldPersist) secondsSincePersist = 0;

    const hitZero = mockStore.tickTimer(clampedDelta, { persist: shouldPersist });

    // 15 分钟临期温柔提醒（仅一次）
    if (d.remainingSeconds <= 15 * 60 && d.remainingSeconds > 0 && !d.warned15Min) {
      mockStore.markWarned15Min();
      uni.showToast({
        title: '距离交卷仅剩 15 分钟，请注意把握写作与检查节奏',
        icon: 'none',
        duration: 2400
      });
    }

    // 倒计时归零：到点提醒交卷
    if (hitZero && !timeUpPromptShown) {
      timeUpPromptShown = true;
      mockStore.flushDraft();
      stopExamTimer();
      dialog.value = {
        title: '180 分钟模考时间到',
        content: '考试倒计时已归零，所有作答已自动保存。立即交卷并生成多维考场复盘报告？',
        confirmText: '立即交卷判分',
        cancelText: '稍后再交',
        onConfirm: () => executeSubmitExam()
      };
    }
  }, 1000);
}

function flushOnLifecycleHidden() {
  if (subjectiveSaveTimer && typeof window !== 'undefined') {
    window.clearTimeout(subjectiveSaveTimer);
    subjectiveSaveTimer = 0;
  }
  if (mockStore.draft) {
    mockStore.flushDraft();
  }
}

function onVisibilityChange() {
  if (typeof document === 'undefined') return;
  if (document.visibilityState === 'hidden') {
    flushOnLifecycleHidden();
  } else if (viewMode.value === 'exam' && mockStore.draft && !mockStore.draft.paused) {
    lastTickAt = Date.now();
  }
}

onMounted(() => {
  mockStore.init();
  examStore.init();
  lab.init();
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flushOnLifecycleHidden);
  }
});

onShow(() => {
  mockStore.init();
  examStore.init();
  if (viewMode.value === 'exam' && mockStore.draft && !mockStore.draft.paused) {
    lastTickAt = Date.now();
    if (!timerHandle) startExamTimer();
  }
});

onHide(() => {
  flushOnLifecycleHidden();
});

onUnload(() => {
  flushOnLifecycleHidden();
  stopExamTimer();
  aiRuntime.setStrictExamMuted(false);
});

onBeforeUnmount(() => {
  flushOnLifecycleHidden();
  stopExamTimer();
  aiRuntime.setStrictExamMuted(false);
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', onVisibilityChange);
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('pagehide', flushOnLifecycleHidden);
  }
});

/* ── 套卷中心交互 ── */
function goHome() {
  flushOnLifecycleHidden();
  uni.navigateBack({ delta: 1, fail: () => uni.reLaunch({ url: '/pages/index/index' }) });
}

function resumeExistingDraft() {
  if (!mockStore.draft) return;
  if (settings.haptic) void playTapFeedback();
  viewMode.value = 'exam';
  startExamTimer();
}

function askDiscardDraft() {
  if (!mockStore.draft) return;
  dialog.value = {
    title: '放弃未交卷草稿？',
    content: `确定清除《${mockStore.draft.paperTitle}》的当前作答草稿与剩余计时吗？该操作不可恢复。`,
    confirmText: '确认放弃',
    cancelText: '保留草稿',
    danger: true,
    onConfirm: () => {
      mockStore.discardDraft();
      uni.showToast({ title: '已清除未交卷草稿', icon: 'none' });
    }
  };
}

function handleAssembleOnly() {
  if (settings.haptic) void playTapFeedback();
  const paper = mockStore.createSmartAssembledPaper();
  uni.showToast({
    title: `已拼装《${paper.title}》（${paper.subtitle}）`,
    icon: 'none',
    duration: 2000
  });
}

function handleAssembleAndStart() {
  if (settings.haptic) void playTapFeedback();
  const paper = mockStore.createSmartAssembledPaper();
  hubRef.value?.openModePicker(paper);
}

function startFreshExam(paperId: string, mode: MockExamMode) {
  if (settings.haptic) void playTapFeedback();
  const created = mockStore.startNewExam(paperId, mode);
  if (!created) {
    uni.showToast({ title: '未找到对应套卷', icon: 'none' });
    return;
  }
  viewMode.value = 'exam';
  startExamTimer();
  if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
}

function openReportById(attemptId: string) {
  if (settings.haptic) void playTapFeedback();
  activeReportId.value = attemptId;
  mockStore.dismissGradingError();
  viewMode.value = 'report';
  if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
}

function askDeletePaper(paper: MockExamPaper) {
  dialog.value = {
    title: '删除自定义套卷？',
    content: `确定删除《${paper.title}》吗？已交卷的历史模考成绩单与复盘记录仍会完整保留。`,
    confirmText: '删除套卷',
    cancelText: '取消',
    danger: true,
    onConfirm: () => {
      mockStore.deleteCustomPaper(paper.id);
      uni.showToast({ title: '套卷已删除', icon: 'none' });
    }
  };
}

function onCustomPaperImported(paper: MockExamPaper) {
  importOpen.value = false;
  uni.showToast({ title: `已导入《${paper.title}》`, icon: 'success', duration: 1600 });
}

/* ── 考场模式交互 ── */
function askExitExam() {
  const d = mockStore.draft;
  if (!d) {
    viewMode.value = 'hub';
    return;
  }
  mockStore.flushDraft();
  dialog.value = {
    title: '暂离考场（草稿已保存）',
    content: `当前剩余 ${formatClockMMSS(d.remainingSeconds)}，所有作答、译文、作文与分题型耗时已实时落盘。下次进入可一键「恢复未完成模考」继续作答。`,
    confirmText: '保存并返回中心',
    cancelText: '继续答题',
    onConfirm: () => {
      stopExamTimer();
      mockStore.flushDraft();
      viewMode.value = 'hub';
    }
  };
}

function askSubmitExam() {
  const d = mockStore.draft;
  if (!d) return;
  const objDone = Object.keys(d.objectiveAnswers).length;
  const subjDone =
    (d.subjectiveDrafts.translation.trim() ? 1 : 0)
    + (d.subjectiveDrafts.writingSmall.trim() ? 1 : 0)
    + (d.subjectiveDrafts.writingBig.trim() ? 1 : 0);
  const missingObj = Math.max(0, 45 - objDone);
  const missingSubj = 3 - subjDone;
  const flagCount = d.flaggedIds.length;

  const hints: string[] = [];
  if (missingObj > 0) hints.push(`还有 ${missingObj} 道客观题未作答`);
  if (missingSubj > 0) hints.push(`还有 ${missingSubj} 项主观题未填写`);
  if (flagCount > 0) hints.push(`有 ${flagCount} 处插旗待复查`);

  dialog.value = {
    title: '确认立即交卷？',
    content: hints.length > 0
      ? `${hints.join('，')}。交卷后客观 60 分将立即秒判，并进入多维考场复盘报告。`
      : `全部 48 项均已作答（剩余 ${formatClockMMSS(d.remainingSeconds)}）。交卷后立即核算客观 60 分并生成耗时节奏复盘报告！`,
    confirmText: '确认交卷判分',
    cancelText: '再检查一下',
    onConfirm: () => executeSubmitExam()
  };
}

function executeSubmitExam() {
  stopExamTimer();
  const attempt = mockStore.submitCurrentDraft();
  if (!attempt) return;
  activeReportId.value = attempt.id;
  viewMode.value = 'report';
  if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
  uni.showToast({
    title: `客观题秒判 ${attempt.objectiveScore}/60 分`,
    icon: 'none',
    duration: 1800
  });
}

function togglePracticePause() {
  const d = mockStore.draft;
  if (!d || d.mode !== 'practice') return;
  if (settings.haptic) void playTapFeedback();
  mockStore.setPaused(!d.paused);
  if (!d.paused) {
    lastTickAt = Date.now();
  }
}

function onSwitchSection(section: MockSectionId, readingIndex?: number) {
  if (settings.haptic) void playTapFeedback();
  mockStore.setActiveSection(section, readingIndex);
}

function onSwitchReading(index: number) {
  if (settings.haptic) void playTapFeedback();
  mockStore.setActiveReadingIndex(index);
}

function onPickOption(qid: string, optionIndex: number) {
  if (settings.haptic) void playTapFeedback();
  mockStore.setObjectiveAnswer(qid, optionIndex);
}

function onToggleFlag(id: string) {
  if (settings.haptic) void playTapFeedback();
  mockStore.toggleFlag(id);
}

function onToggleHighlight(hlKey: string) {
  mockStore.toggleHighlight(hlKey);
}

function onUpdateSubjective(key: MockSubjectiveKey, text: string) {
  // 内存立即更新，磁盘做 400ms 防抖落盘 + 失焦/切后台立即落盘，兼顾打字流畅度与零丢卷
  mockStore.updateSubjectiveDraft(key, text, { persist: false });
  if (typeof window !== 'undefined') {
    if (subjectiveSaveTimer) window.clearTimeout(subjectiveSaveTimer);
    subjectiveSaveTimer = window.setTimeout(() => {
      subjectiveSaveTimer = 0;
      mockStore.flushDraft();
    }, 400);
  } else {
    mockStore.flushDraft();
  }
}

/* ── 复盘报告页交互 ── */
function backToHub() {
  viewMode.value = 'hub';
  mockStore.dismissGradingError();
  if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
}

function onRetakeFromReport(paperId: string) {
  const paper = mockStore.getPaperById(paperId) ?? getDefaultBuiltinMockPaper();
  viewMode.value = 'hub';
  void nextTick(() => {
    hubRef.value?.openModePicker(paper);
  });
}

async function onGradeAllAi() {
  const att = activeReportAttempt.value;
  if (!att) return;
  if (settings.haptic) void playTapFeedback();
  const res = await mockStore.gradeAllSubjectiveWithAi(att.id);
  if (res.gradedCount > 0) {
    uni.showToast({
      title: `AI 已精批 ${res.gradedCount} 项主观题，总分已更新`,
      icon: 'none',
      duration: 1800
    });
  } else if (res.skippedEmpty === 3) {
    uni.showToast({ title: '三项主观题均未作答，已按 0 分计入总分', icon: 'none', duration: 1800 });
  }
}

async function onGradeOneAi(key: MockSubjectiveKey) {
  const att = activeReportAttempt.value;
  if (!att) return;
  if (settings.haptic) void playTapFeedback();
  const res = await mockStore.gradeSubjectiveWithAi(att.id, key);
  if (res.ok && res.report) {
    uni.showToast({
      title: `AI 精批完成：${res.report.score}/${res.report.maxScore} 分`,
      icon: 'none',
      duration: 1600
    });
  }
}

function onSaveManualScore(key: MockSubjectiveKey, score: number, note: string) {
  const att = activeReportAttempt.value;
  if (!att) return;
  if (settings.haptic) void playTapFeedback();
  mockStore.saveManualSubjectiveScore(att.id, key, score, note);
  uni.showToast({ title: '自评分数已保存并更新总分', icon: 'success', duration: 1300 });
}

function onSyncMistakes() {
  const att = activeReportAttempt.value;
  if (!att) return;
  if (settings.haptic) void playTapFeedback();
  const res = mockStore.syncWrongQuestionsToMistakeBook(att.id);
  if (res.syncedCount === 0) {
    uni.showToast({ title: '本次模考无客观错题需要同步', icon: 'none' });
    return;
  }
  dialog.value = {
    title: '客观错题已同步错题本',
    content: `已将 ${res.syncedCount} 道错题（分布在 ${res.passageCount} 篇题组）同步至「错题本 → 阅读错题」与「英语二真题工坊 → 错题」，且永不自动淘汰。`,
    confirmText: '前往错题本查看',
    cancelText: '留在复盘页',
    onConfirm: () => {
      uni.navigateTo({ url: '/pages/mistakes/mistakes' });
    }
  };
}

function onSendToSyntaxLab(sentence: string) {
  const clean = String(sentence ?? '').trim();
  if (!clean) return;
  if (settings.haptic) void playTapFeedback();
  syntaxStore.init();
  syntaxStore.queueAnalyzeSentence(clean);
  uni.setClipboardData({ data: clean });

  if (settings.experimental) {
    try {
      uni.setStorageSync('ky_v1_tab', 4);
    } catch {
      // 忽略存储异常
    }
    aiRuntime.requestTabSwitch(4);
    uni.showToast({ title: '已带入长难句拆解室', icon: 'none', duration: 1300 });
    uni.navigateBack({
      delta: 1,
      fail: () => uni.reLaunch({ url: '/pages/index/index' })
    });
  } else {
    dialog.value = {
      title: '已复制难句并预填句法拆解室',
      content: '当前底栏实验性功能（含「句法」Tab）尚未开启。是否立即开启 5 格底栏并直达「长难句拆解室」拆解本句？',
      confirmText: '开启并前往拆解',
      cancelText: '仅复制保留',
      onConfirm: () => {
        settings.setExperimental(true);
        try {
          uni.setStorageSync('ky_v1_tab', 4);
        } catch {
          // 忽略
        }
        aiRuntime.requestTabSwitch(4);
        uni.reLaunch({ url: '/pages/index/index' });
      }
    };
  }
}

function onAiSetupSaved() {
  lab.setNetwork(true);
  mockStore.dismissGradingError();
  uni.showToast({ title: '云端 AI 已配置完成，可立即一键精批主观题', icon: 'none', duration: 1800 });
}

function onOpenSaveToWritingVault(payload: {
  part: 'small' | 'big';
  genre?: string;
  text: string;
  chinese?: string;
  sceneTag?: string;
}) {
  writingVaultDraft.english = String(payload.text ?? '').trim();
  writingVaultDraft.chinese = String(payload.chinese ?? '').trim();
  writingVaultDraft.sceneTag = String(payload.sceneTag ?? '').trim() || (payload.part === 'small' ? '模考小作文' : '模考大作文');
  writingVaultDraft.category = inferWritingCategory(
    payload.part,
    payload.genre,
    writingVaultDraft.english
  );
  writingVaultSaveOpen.value = true;
}

function onWritingVaultSaved() {
  uni.showToast({ title: '已存入「收藏 → 写作语料」并加入 SM-2 队列', icon: 'none', duration: 1800 });
}

function confirmDialog() {
  const current = dialog.value;
  dialog.value = null;
  current?.onConfirm();
}
</script>

<style scoped>
.mock-exam-page {
  min-height: 100vh;
}
.mock-exam-content {
  padding-bottom: 64rpx;
}
</style>

<style>
html.is-tablet .mock-exam-page .page-content {
  max-width: 1120px;
}
</style>
