<template>
  <view class="page exam-page">
    <view class="page-content exam-content">
      <ExamTopBar
        :header-subtitle="headerSubtitle"
        :lore-cards-count="exam.loreCards.length"
        :generating="generating"
        :grading="exam.grading"
        :active-plugin-id="activePluginId"
        :active-plugin="activePlugin"
        :active-plugin-label="activePluginLabel"
        :active-plugin-short-label="activePluginShortLabel"
        :exam-plugins="examPlugins"
        :active-tab="activeTab"
        :view-tabs="viewTabs"
        :total-unread-count="exam.totalUnreadCount"
        :background-summary-text="exam.backgroundSummaryText"
        :visible-recent-web-lore-cards="visibleRecentWebLoreCards"
        :active-gen-channel="activeGenChannel"
        :gen-status-text="genStatusText"
        :stream-char-count="streamCharCount"
        :gen-error="genError"
        :can-continue-generate="canContinueGenerate"
        :can-retry-generate="canRetryGenerate"
        @go-back="goBack"
        @open-lore="openLoreManager"
        @open-import="openImportModal"
        @generate="onClickGenerateEntry"
        @select-plugin="selectPlugin"
        @switch-tab="switchTab"
        @open-pending-ready="onOpenPendingReady"
        @dismiss-pending-ready="dismissPendingReady"
        @dismiss-web-lore="recentWebLoreCards = []"
        @cancel-generate="cancelGeneration"
        @continue-generate="continueGenerate"
        @retry-generate="retryLastGenerate"
        @dismiss-gen-error="exam.dismissGeneratingError()"
      />

      <!-- ════════════════ 视图一：刷一篇 ════════════════ -->
      <view v-if="activeTab === 'practice'" class="exam-practice-wrap">
        <view v-if="!activePassage" class="exam-empty-card glass-card">
          <view class="exam-empty-icon">
            <AppIcon name="book" :size="36" />
          </view>
          <text class="exam-empty-title">还没有{{ activePluginLabel }}篇章</text>
          <text class="exam-empty-desc">
            {{ activeEmptyDesc }}
          </text>
          <view class="exam-empty-actions">
            <button
              class="primary-button exam-empty-cta"
              :disabled="generating"
              @click="onClickGenerateEntry"
            >
              <AppIcon name="sparkles" :size="18" />
              <text>{{ settings.aiFeatures.examCustomEnabled ? `定制生成一篇${activePluginShortLabel}` : `一键生成${activePluginShortLabel}` }}</text>
            </button>
            <button class="secondary-button exam-empty-cta" @click="openImportModal">
              <AppIcon name="upload" :size="18" />
              <text>复制 Prompt / 导入 JSON</text>
            </button>
          </view>
        </view>

        <!-- 主观题（英译汉 Part C / 写作 Part A & B）专属工作区 -->
        <ExamSubjectiveWorkspace
          v-else-if="isSubjectivePassage"
          :passage="activePassage"
          :tokenized-paragraphs="tokenizedParagraphs"
          :show-highlights="showHighlights"
          :show-translations="showTranslations"
          :show-writing-outline="showWritingOutline"
          :subjective-draft="subjectiveDraft"
          :transcript-draft="transcriptDraft"
          :subjective-word-stat-text="subjectiveWordStatText"
          :subjective-count-tone="subjectiveCountTone"
          :handwriting-refs="handwritingRefs"
          :handwriting-thumb-urls="handwritingThumbUrls"
          :uploading-handwriting="uploadingHandwriting"
          :vision-supported="lab.visionSupported"
          :vision-reason="lab.visionReason"
          :grading-this-passage="gradingThisPassage"
          :grading-status="exam.gradingStatus"
          :grading-error="exam.gradingError"
          :is-report-favorited="exam.isReportFavorited(activePassage.id)"
          :speaking-model="speakingModel"
          @toggle-favorite="onTogglePassageFavorite"
          @update:show-highlights="(v) => (showHighlights = v)"
          @update:show-translations="(v) => (showTranslations = v)"
          @update:show-writing-outline="(v) => (showWritingOutline = v)"
          @update:subjective-draft="(v) => (subjectiveDraft = v)"
          @update:transcript-draft="(v) => (transcriptDraft = v)"
          @click-token="onClickToken"
          @draft-input="onSubjectiveDraftInput"
          @clear-draft="clearSubjectiveDraft"
          @transcript-input="onTranscriptDraftInput"
          @pick-handwriting="onPickHandwriting"
          @remove-handwriting="onRemoveHandwriting"
          @dismiss-grading-error="exam.dismissGradingError()"
          @submit-grade="onSubmitSubjectiveGrade"
          @regrade-transcript="onRegradeWithTranscript"
          @toggle-fav-report="onToggleFavoriteReport"
          @fav-sentence="onFavoriteSentence"
          @click-upgrade-word="onClickUpgradeWord"
          @toggle-speak-model="onToggleSpeakReferenceModel"
          @copy-model="onCopyReferenceModel"
        />

        <!-- 客观题（阅读 Part A / 完形 / 新题型）双栏工作区 -->
        <view v-else class="exam-split">
          <ExamReadingPane
            :passage="activePassage"
            :tokenized-paragraphs="tokenizedParagraphs"
            :show-highlights="showHighlights"
            :show-translations="showTranslations"
            :active-evidence-paragraph="activeEvidenceParagraph"
            :focused-question-id="focusedQuestionId"
            :used-bank-keys="usedBankKeys"
            @toggle-favorite="onTogglePassageFavorite"
            @update:show-highlights="(v) => (showHighlights = v)"
            @update:show-translations="(v) => (showTranslations = v)"
            @click-token="onClickToken"
            @click-cloze-blank="onClickClozeBlank"
          />

          <ExamQuestionsPane
            :passage="activePassage"
            :retry-wrong-mode="retryWrongMode"
            :retry-questions-count="retryQuestions.length"
            :retry-answered-count="retryAnsweredCount"
            :passage-correct-count="passageCorrectCount"
            :score-ratio="scoreRatio"
            :answered-count="answeredCount"
            :answered-ratio="answeredRatio"
            :displayed-questions="displayedQuestions"
            :focused-question-id="focusedQuestionId"
            :show-answer-marks="showAnswerMarks"
            :current-answer-of="currentAnswerOf"
            @enter-retry="enterRetryWrongMode"
            @exit-retry="exitRetryWrongMode"
            @focus-question="focusQuestion"
            @toggle-question-fav="onToggleQuestionFavorite"
            @pick-option="onPickOption"
            @locate-evidence="locateEvidence"
            @ask-ai="askAiAboutQuestion"
            @submit-retry="submitRetryWrong"
            @submit-passage="onClickSubmitPassage"
          />
        </view>
      </view>

      <!-- ════════════════ 视图二/三/四：错题 / 收藏题 / 历史存档 ════════════════ -->
      <ExamListTabs
        v-else
        :active-tab="activeTab"
        :wrong-questions="exam.wrongQuestions"
        :favorite-questions="exam.favoriteQuestions"
        :archive-filter="archiveFilter"
        :archive-count="exam.archive.length"
        :favorite-passages-count="exam.favoritePassages.length"
        :filtered-archive="filteredArchive"
        :active-passage-id="activePassage?.id || ''"
        :active-plugin-short-label="activePluginShortLabel"
        @switch-practice="switchTab('practice')"
        @jump-question="jumpToPassageQuestion"
        @remove-wrong="onRemoveWrongItem"
        @toggle-question-fav="onToggleQuestionFavorite"
        @update:archive-filter="(v) => (archiveFilter = v)"
        @generate="onClickGenerateEntry"
        @open-passage="openArchivePassage"
        @toggle-passage-fav="onTogglePassageFavorite"
        @ask-delete-passage="askDeletePassage"
      />
    </view>

    <!-- 角色设定卡管理弹窗（对齐 StoryTheaterModal 柔焦遮罩 + 通透玻璃本体） -->
    <ExamLoreModal
      :open="loreManagerOpen"
      :lore-cards="exam.loreCards"
      :highlight-id="highlightedLoreId"
      :generating="generating"
      @close="closeLoreManager"
      @save-card="onSaveLoreCard"
      @use-card="onUseLoreCardForExam"
      @ask-delete="askDeleteLoreCard"
    />

    <!-- 底部挂载组件 -->
    <ExamCustomizerModal
      :visible="customizerOpen"
      :initial-config="customizerInitialConfig"
      :generating="generating"
      :exam-type="activePluginId"
      @close="customizerOpen = false"
      @generate="onGenerateFromModal"
    />

    <ReadingWordSheet
      :visible="wordSheetOpen"
      :surface-word="selectedSurfaceWord"
      :word-item="selectedWordItem"
      @close="wordSheetOpen = false"
    />

    <ReadingImportModal
      :visible="importModalOpen"
      :prompt-text="currentPromptText"
      :exam-type="activePluginId"
      :initial-title="importInitialTitle"
      :initial-text="importInitialText"
      @close="closeImportModal"
      @imported="onImportedPassage"
    />

    <ConfirmDialog
      v-if="dialog"
      :model-value="true"
      :title="dialog.title"
      :content="dialog.content"
      :confirm-text="dialog.confirmText"
      :cancel-text="dialog.cancelText"
      :danger="dialog.danger"
      @confirm="confirmDialog"
      @cancel="dialog = null"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { onHide, onLoad, onShow, onUnload } from '@dcloudio/uni-app';
import AppIcon from '@/components/AppIcon.vue';
import ConfirmDialog from '@/components/ConfirmDialog.vue';
import ExamCustomizerModal from '@/components/ExamCustomizerModal.vue';
import ReadingImportModal from '@/components/ReadingImportModal.vue';
import ReadingWordSheet from '@/components/ReadingWordSheet.vue';
import ExamListTabs from '@/components/exam/ExamListTabs.vue';
import ExamLoreModal from '@/components/exam/ExamLoreModal.vue';
import ExamQuestionsPane from '@/components/exam/ExamQuestionsPane.vue';
import ExamReadingPane from '@/components/exam/ExamReadingPane.vue';
import ExamSubjectiveWorkspace from '@/components/exam/ExamSubjectiveWorkspace.vue';
import ExamTopBar, { type ExamViewTab } from '@/components/exam/ExamTopBar.vue';
import { EXAM_LETTERS, questionTypeLabel, totalScoreOf } from '@/components/exam/examFormatters';
import { useTTS } from '@/composables/useTTS';
import { getRareMeaningWords } from '@/data/rareMeanings';
import { useAiContextStore } from '@/stores/aiContext';
import { useExamStore } from '@/stores/exam';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import { consumePendingExamImport, type ChatImageRef } from '@/utils/chatContracts';
import {
  buildReadingPartAPrompt,
  lookupLexiconWord,
  tokenizeReadingParagraph
} from '@/utils/examPlugins/readingPartA';
import {
  buildClozePrompt,
  tokenizeClozeParagraph,
  type ClozeToken
} from '@/utils/examPlugins/cloze';
import { buildNewTypePrompt } from '@/utils/examPlugins/newType';
import { buildTranslationPrompt } from '@/utils/examPlugins/translation';
import { buildWritingPrompt } from '@/utils/examPlugins/writing';
import {
  DEFAULT_EXAM_CUSTOM_CONFIG,
  EXAM_PLUGINS,
  extractRecentBlacklist,
  getExamPlugin,
  pickNextStructure,
  resolveSelectedLoreCards,
  type ExamCustomConfig,
  type ExamTypeId,
  type ExamTypePlugin,
  type FormatLoreContextOptions,
  type LoreCard,
  type ReadingPassageRecord,
  type ReadingQuestion,
  type VocabUpgradeItem
} from '@/utils/examStudio';
import { getImageThumbUrl, saveImage } from '@/utils/imageStore';
import { applyBgmMood } from '@/utils/musicPlayer';
import { compressChatImageFile, pickChatImageFiles } from '@/utils/photo';
import type { WordItem } from '@/utils/quiz';
import { getWordById } from '@/utils/wordLookup';

interface DialogState {
  title: string;
  content: string;
  confirmText: string;
  cancelText: string;
  danger: boolean;
  onConfirm: () => void;
}

const exam = useExamStore();
const progress = useProgressStore();
const settings = useSettingsStore();
const lab = useLabStore();
const aiContext = useAiContextStore();
const tts = useTTS();

const examPlugins = EXAM_PLUGINS;
const activePluginId = ref<ExamTypeId>('reading_part_a');
const activeTab = ref<ExamViewTab>('practice');
const archiveFilter = ref<'all' | 'fav'>('all');

// 精读视图开关（做题态默认关闭高亮防剧透，交卷后自动打开）
const showHighlights = ref(false);
const showTranslations = ref(false);
const focusedQuestionId = ref('');
const activeEvidenceParagraph = ref(-1);
const activeEvidenceSentence = ref('');

// 只重做错题模式
const retryWrongMode = ref(false);
const retryDraft = reactive<Record<string, number>>({});

// 弹窗状态
const customizerOpen = ref(false);
const customizerInitialConfig = ref<ExamCustomConfig | undefined>(undefined);
const importModalOpen = ref(false);
const importInitialTitle = ref('');
const importInitialText = ref('');
const wordSheetOpen = ref(false);
const selectedSurfaceWord = ref('');
const selectedWordItem = ref<WordItem | null>(null);
const dialog = ref<DialogState | null>(null);

// 主观题（英译汉 / 写作）工作区状态
const subjectiveDraft = ref('');
const transcriptDraft = ref('');
const showWritingOutline = ref(false);
const uploadingHandwriting = ref(false);
const handwritingThumbUrls = reactive<Record<string, string>>({});
const speakingModel = ref(false);

// 角色设定卡管理抽屉 & 联网新收录反馈
const loreManagerOpen = ref(false);
const highlightedLoreId = ref('');
const recentWebLoreCards = ref<LoreCard[]>([]);
const visibleRecentWebLoreCards = computed<LoreCard[]>(() =>
  recentWebLoreCards.value.filter((card) =>
    exam.loreCards.some((live) => live.id === card.id)
  )
);

// 生成管线状态（全部托管在 exam store，退出本页绝不中止）
const generating = computed(() => exam.generating);
const activeGenChannel = computed(() => exam.generatingChannel);
const genStatusText = computed(() => exam.generatingStatus || '正在后台命题…');
const streamCharCount = computed(() => exam.generatingCharCount);
const genError = computed(() => exam.generatingError);
const lastRawOutput = computed(() => exam.generatingRawOutput);
const lastTruncated = computed(() => exam.generatingTruncated);
const canContinueGenerate = computed(() =>
  Boolean(lastTruncated.value && lastRawOutput.value.trim().length > 0 && exam.lastGenMeta)
);
const canRetryGenerate = computed(() => Boolean(exam.lastGenMeta));
const currentPromptText = ref('');
let bgmSwitchedNotified = false;
let pageMounted = true;
let hasExplicitTarget = false;

const activePlugin = computed(() => getExamPlugin(activePluginId.value));

const activePluginLabel = computed(() => {
  if (activePluginId.value === 'cloze') return '完形填空';
  if (activePluginId.value === 'new_type') return '阅读新题型';
  if (activePluginId.value === 'translation') return '英译汉 Part C';
  if (activePluginId.value === 'writing') return '英语二写作';
  return '阅读理解 Part A';
});
const activePluginShortLabel = computed(() => {
  if (activePluginId.value === 'cloze') return '完形';
  if (activePluginId.value === 'new_type') return '新题型';
  if (activePluginId.value === 'translation') return '翻译';
  if (activePluginId.value === 'writing') return '写作';
  return '阅读';
});
const activeEmptyDesc = computed(() => {
  if (activePluginId.value === 'cloze') {
    return '对标考研英语（二）英语知识运用：默认 10 空速刷 / 可选 20 空全真，满分 10 分。正文空位可点击联动选项，核心词随时查课次。';
  }
  if (activePluginId.value === 'new_type') {
    return '对标考研英语（二）阅读新题型 Part B：7 选 5 小标题对应 / 多项对应，每题 2 分满分 10 分，附完整译文与干扰项解析。';
  }
  if (activePluginId.value === 'translation') {
    return '对标考研英语（二）英译汉 Part C（15 分）：约 150 词外刊段落，支持点词查课次、键盘作答与手写拍照精批。';
  }
  if (activePluginId.value === 'writing') {
    return '对标考研英语（二）应用文小作文（10 分）与原生 SVG 图表大作文（15 分）：支持手写拍照精批与 ✨ 已背 2192 词库升级替换闭环。';
  }
  return '对标考研英语（二）Part A：350–420 词学术评述、4–5 段、5 道四选题。自动埋入你的错词与熟词僻义，点击正文任意单词即可定位词库课次。';
});

const activePassage = computed<ReadingPassageRecord | null>(() => {
  const cur = exam.activePassage;
  if (cur && (cur.examType || 'reading_part_a') === activePluginId.value) return cur;
  const fallback = exam.archive.find((item) => (item.examType || 'reading_part_a') === activePluginId.value);
  return fallback ?? null;
});

const isSubjectivePassage = computed(() =>
  activePassage.value?.examType === 'translation' || activePassage.value?.examType === 'writing'
);

const handwritingRefs = computed<ChatImageRef[]>(() => activePassage.value?.handwritingImages ?? []);

const gradingThisPassage = computed(() =>
  Boolean(exam.grading && activePassage.value && exam.gradingPassageId === activePassage.value.id)
);

const draftChineseCount = computed(() => subjectiveDraft.value.replace(/\s+/g, '').length);

const draftEnglishWordCount = computed(() => {
  const words = subjectiveDraft.value.trim().match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g);
  return words ? words.length : 0;
});

const subjectiveWordStatText = computed(() => {
  const p = activePassage.value;
  if (!p) return '';
  if (p.examType === 'translation') {
    return `已写 ${draftChineseCount.value} 字`;
  }
  const limit = p.writingSpec?.wordLimit ?? { min: 150, max: 200 };
  const count = draftEnglishWordCount.value;
  const tag = count === 0 ? '' : count < limit.min ? ' · 偏少' : count > limit.max + 30 ? ' · 略超' : ' · 达标';
  return `已写 ${count} 词（建议 ${limit.min}–${limit.max} 词${tag}）`;
});

const subjectiveCountTone = computed(() => {
  const p = activePassage.value;
  if (!p || p.examType !== 'writing') return '';
  const limit = p.writingSpec?.wordLimit ?? { min: 150, max: 200 };
  const count = draftEnglishWordCount.value;
  if (!count) return '';
  if (count >= limit.min && count <= limit.max + 30) return 'is-ok';
  return 'is-warn';
});

const usedBankKeys = computed<Set<number>>(() => {
  const p = activePassage.value;
  const set = new Set<number>();
  if (!p || p.examType !== 'new_type') return set;
  for (const val of p.userAnswers) {
    if (typeof val === 'number' && val >= 0) set.add(val);
  }
  return set;
});

const viewTabs = computed<Array<{ id: ExamViewTab; label: string; count: number }>>(() => [
  { id: 'practice', label: '刷一篇', count: 0 },
  { id: 'wrong', label: '真题错题', count: exam.wrongQuestions.length },
  { id: 'fav_q', label: '收藏题目', count: exam.favoriteQuestions.length },
  { id: 'archive', label: '历史与收藏', count: exam.archive.length }
]);

const headerSubtitle = computed(() => {
  if (generating.value) return genStatusText.value;
  if (lab.cloudReady && lab.ai.network === true) return `云端就绪 · 已存 ${exam.archive.length} 篇`;
  if (lab.localLoaded) return `本地离线就绪 · 已存 ${exam.archive.length} 篇`;
  return `支持外部 Prompt 导入 · 已存 ${exam.archive.length} 篇`;
});

const nemesisIdSet = computed<ReadonlySet<number>>(() => {
  const list = progress.wantedWords(30);
  return new Set(list.map((w) => w.id));
});

const embeddedWordSet = computed<ReadonlySet<string>>(() => {
  const words = activePassage.value?.embeddedWords ?? [];
  return new Set(words.map((w) => String(w).trim().toLowerCase()).filter(Boolean));
});

const tokenizedParagraphs = computed<ClozeToken[][]>(() => {
  const passage = activePassage.value;
  if (!passage) return [];
  const ctx = {
    nemesisIds: nemesisIdSet.value,
    embeddedWords: embeddedWordSet.value,
    showHighlights: showHighlights.value
  };
  if (passage.examType === 'cloze') {
    return passage.paragraphs.map((para, pIdx) =>
      tokenizeClozeParagraph(para, {
        ...ctx,
        evidenceSentence: activeEvidenceParagraph.value === pIdx ? activeEvidenceSentence.value : undefined
      })
    );
  }
  return passage.paragraphs.map((para, pIdx) =>
    tokenizeReadingParagraph(para, {
      ...ctx,
      evidenceSentence: activeEvidenceParagraph.value === pIdx ? activeEvidenceSentence.value : undefined
    })
  );
});

const answeredCount = computed(() => {
  const p = activePassage.value;
  if (!p) return 0;
  return p.questions.reduce((sum, _, idx) => sum + (typeof p.userAnswers[idx] === 'number' ? 1 : 0), 0);
});

const answeredRatio = computed(() => {
  const total = activePassage.value?.questions.length || 0;
  if (!total) return 0;
  return Math.min(1, Math.max(0, answeredCount.value / total));
});

const passageCorrectCount = computed(() => {
  const p = activePassage.value;
  if (!p) return 0;
  let correct = 0;
  for (let i = 0; i < p.questions.length; i += 1) {
    if (p.userAnswers[i] === p.questions[i].answer) correct += 1;
  }
  return correct;
});

const scoreRatio = computed(() => {
  const p = activePassage.value;
  if (!p) return 0;
  const total = totalScoreOf(p);
  if (!total) return 0;
  return Math.min(1, Math.max(0, p.score / total));
});

const retryQuestions = computed<ReadingQuestion[]>(() => {
  const p = activePassage.value;
  if (!p) return [];
  const wrongSet = new Set(p.wrongQuestionIds);
  return p.questions.filter((q) => wrongSet.has(q.id));
});

const retryAnsweredCount = computed(() =>
  retryQuestions.value.reduce((sum, q) => sum + (typeof retryDraft[q.id] === 'number' ? 1 : 0), 0)
);

const displayedQuestions = computed<ReadingQuestion[]>(() => {
  const p = activePassage.value;
  if (!p) return [];
  return retryWrongMode.value ? retryQuestions.value : p.questions;
});

const showAnswerMarks = computed(() => Boolean(activePassage.value?.submitted && !retryWrongMode.value));

const filteredArchive = computed<ReadingPassageRecord[]>(() =>
  archiveFilter.value === 'fav' ? exam.favoritePassages : exam.archive
);

const focusedQuestion = computed<ReadingQuestion | null>(() => {
  const p = activePassage.value;
  if (!p || !p.questions.length) return null;
  if (focusedQuestionId.value) {
    const hit = p.questions.find((q) => q.id === focusedQuestionId.value);
    if (hit) return hit;
  }
  return p.questions[0];
});

function currentAnswerOf(q: ReadingQuestion): number | null {
  const p = activePassage.value;
  if (!p) return null;
  if (retryWrongMode.value) {
    return typeof retryDraft[q.id] === 'number' ? retryDraft[q.id] : null;
  }
  const val = p.userAnswers[q.index];
  return typeof val === 'number' ? val : null;
}

function resetPassageViewState(passage?: ReadingPassageRecord | null) {
  retryWrongMode.value = false;
  clearRetryDraft();
  activeEvidenceParagraph.value = -1;
  activeEvidenceSentence.value = '';
  focusedQuestionId.value = passage?.questions[0]?.id ?? '';
  // 做题态默认关闭高亮防剧透，交卷态默认亮起
  showHighlights.value = Boolean(passage?.submitted);
  showTranslations.value = false;
  showWritingOutline.value = false;
  subjectiveDraft.value = passage?.userDraft ?? '';
  transcriptDraft.value = passage?.handwritingTranscript || passage?.gradeReport?.transcript || '';
  if (speakingModel.value) {
    tts.stop();
    speakingModel.value = false;
  }
  void hydrateHandwritingThumbs(passage?.handwritingImages ?? []);
}

async function hydrateHandwritingThumbs(refs: ChatImageRef[]) {
  for (const refItem of refs) {
    if (handwritingThumbUrls[refItem.imageId]) continue;
    try {
      const thumb = await getImageThumbUrl(refItem.imageId);
      if (thumb) handwritingThumbUrls[refItem.imageId] = thumb;
    } catch {
      // 忽略单张缩略图加载异常
    }
  }
}

function onSubjectiveDraftInput() {
  const p = activePassage.value;
  if (!p) return;
  exam.updateSubjectiveDraft(p.id, subjectiveDraft.value);
}

function clearSubjectiveDraft() {
  const p = activePassage.value;
  if (!p) return;
  subjectiveDraft.value = '';
  exam.updateSubjectiveDraft(p.id, '');
}

function onTranscriptDraftInput() {
  const p = activePassage.value;
  if (!p) return;
  exam.updateHandwritingTranscript(p.id, transcriptDraft.value);
}

async function onPickHandwriting(source: 'camera' | 'album') {
  const p = activePassage.value;
  if (!p) return;
  lab.init();
  if (!lab.visionSupported) {
    uni.showModal({
      title: '当前模型暂不支持手写识图',
      content: `${lab.visionReason || '当前配置的模型不支持图片识别。'}\n\n可在「AI」设置中切换支持识图的云端模型（如 Gemini / GPT-4o / Qwen-VL）并开启联网，或直接在上方文本框键盘输入作答。`,
      showCancel: false,
      confirmText: '知道了'
    });
    return;
  }
  const existing = p.handwritingImages?.length ?? 0;
  if (existing >= 2) {
    uni.showToast({ title: '最多上传 2 页手写照片，请先删除旧图', icon: 'none' });
    return;
  }
  uploadingHandwriting.value = true;
  try {
    const remain = 2 - existing;
    const files = await pickChatImageFiles({
      capture: source === 'camera' ? 'environment' : undefined,
      multiple: source === 'album' && remain > 1,
      maxCount: remain
    });
    if (!files.length) return;
    const refs: ChatImageRef[] = [];
    for (const file of files.slice(0, remain)) {
      const compressed = await compressChatImageFile(file, { maxEdge: 1440, quality: 0.84 });
      const savedRef = await saveImage({
        dataUrl: compressed.dataUrl,
        thumbDataUrl: compressed.thumbDataUrl,
        width: compressed.width,
        height: compressed.height,
        mimeType: compressed.mimeType,
        sizeBytes: compressed.sizeBytes,
        label: `手写稿_${p.id}`
      });
      handwritingThumbUrls[savedRef.imageId] = compressed.thumbDataUrl;
      refs.push(savedRef);
    }
    if (refs.length) {
      exam.attachHandwritingImages(p.id, refs);
      uni.showToast({ title: `已添加 ${refs.length} 页手写照片`, icon: 'success' });
    }
  } catch (err) {
    uni.showToast({ title: (err as Error)?.message || '读取手写照片失败', icon: 'none' });
  } finally {
    uploadingHandwriting.value = false;
  }
}

function onRemoveHandwriting(imageId: string) {
  const p = activePassage.value;
  if (!p) return;
  delete handwritingThumbUrls[imageId];
  exam.removeHandwritingImage(p.id, imageId);
}

async function onSubmitSubjectiveGrade(useHandwriting: boolean) {
  const p = activePassage.value;
  if (!p) return;
  if (subjectiveDraft.value !== (p.userDraft ?? '')) {
    exam.updateSubjectiveDraft(p.id, subjectiveDraft.value);
  }
  const res = await exam.gradeSubjectivePassage(p.id, { useHandwriting });
  // 离开页面后绝不吞掉未读精批红点，也不在后台弹 toast
  if (!pageMounted) return;
  if (res.ok && res.report) {
    exam.consumeLastGradedId();
    transcriptDraft.value = res.report.transcript || exam.archive.find((x) => x.id === p.id)?.handwritingTranscript || '';
    showHighlights.value = true;
    uni.showToast({
      title: `精批完成：${res.report.score}/${res.report.maxScore} 分`,
      icon: 'success',
      duration: 2400
    });
  } else if (res.error) {
    uni.showToast({ title: res.error, icon: 'none', duration: 2600 });
  }
}

async function onRegradeWithTranscript() {
  const p = activePassage.value;
  if (!p) return;
  const text = transcriptDraft.value.trim();
  if (!text) return;
  exam.updateHandwritingTranscript(p.id, text);
  const res = await exam.gradeSubjectivePassage(p.id, {
    useHandwriting: false,
    customTranscript: text
  });
  if (!pageMounted) return;
  if (res.ok && res.report) {
    exam.consumeLastGradedId();
    subjectiveDraft.value = text;
    uni.showToast({
      title: `重批完成：${res.report.score}/${res.report.maxScore} 分`,
      icon: 'success',
      duration: 2400
    });
  } else if (res.error) {
    uni.showToast({ title: res.error, icon: 'none', duration: 2600 });
  }
}

function onClickUpgradeWord(up: VocabUpgradeItem) {
  const byId = up.wordId ? getWordById(up.wordId) : undefined;
  const item = byId ?? lookupLexiconWord(up.upgraded);
  selectedSurfaceWord.value = up.upgraded;
  selectedWordItem.value = item ?? null;
  wordSheetOpen.value = true;
}

function onToggleFavoriteReport() {
  const p = activePassage.value;
  if (!p || !p.gradeReport) return;
  const saved = exam.toggleFavoriteExamReport(p);
  uni.showToast({ title: saved ? '已收藏整篇精批至「收藏夹」' : '已取消精批收藏', icon: 'none' });
}

function onFavoriteSentence(sentence: string) {
  const p = activePassage.value;
  if (!p) return;
  const ok = exam.addFavoriteExamSentence(p, sentence);
  if (ok) {
    uni.showToast({ title: '已收藏高分范句至「收藏夹」', icon: 'success' });
  }
}

function onToggleSpeakReferenceModel() {
  const p = activePassage.value;
  const text = p?.gradeReport?.referenceModel?.trim() || '';
  if (!p || !text) return;
  if (speakingModel.value) {
    tts.stop();
    speakingModel.value = false;
    return;
  }
  speakingModel.value = true;
  const lang = p.examType === 'writing' ? 'en' : 'zh';
  tts
    .speak(text, { lang })
    .catch(() => undefined)
    .finally(() => {
      speakingModel.value = false;
    });
}

function onCopyReferenceModel() {
  const text = activePassage.value?.gradeReport?.referenceModel?.trim() || '';
  if (!text) return;
  uni.setClipboardData({
    data: text,
    success: () => uni.showToast({ title: '已复制高分参考范本', icon: 'success' }),
    fail: () => uni.showToast({ title: '复制失败', icon: 'none' })
  });
}

function clearRetryDraft() {
  for (const key of Object.keys(retryDraft)) {
    delete retryDraft[key];
  }
}

/* ── 导航与频道 ── */
function goBack() {
  const pages = getCurrentPages();
  if (pages.length > 1) {
    uni.navigateBack();
  } else {
    uni.reLaunch({ url: '/pages/index/index' });
  }
}

function selectPlugin(plugin: ExamTypePlugin) {
  if (!plugin.available) {
    uni.showToast({ title: `${plugin.label} 即将上线，敬请期待`, icon: 'none' });
    return;
  }
  activePluginId.value = plugin.id;
  const matched = exam.archive.find((item) => (item.examType || 'reading_part_a') === plugin.id) ?? null;
  if (matched) {
    exam.setActivePassage(matched.id);
  }
  resetPassageViewState(matched);
  activeTab.value = 'practice';
}

function switchTab(tab: ExamViewTab) {
  activeTab.value = tab;
}

function triggerChillBgm() {
  void applyBgmMood('chill', {
    enabled: settings.bgmAutoSwitch,
    chillIds: settings.bgmChillIds,
    hypeIds: settings.bgmHypeIds,
    availableTracks: lab.music.tracks
  })
    .then((res) => {
      if (res.switched && !bgmSwitchedNotified) {
        bgmSwitchedNotified = true;
        uni.showToast({ title: '已切换至舒缓歌单', icon: 'none' });
      }
    })
    .catch(() => undefined);
}

/* ── 词库埋词 & Prompt 构建 ── */
function collectTargetWords(config: ExamCustomConfig): string[] {
  if (!settings.aiFeatures.examEmbedMistakes || !config.embedMistakes) {
    return [];
  }
  const picked: string[] = [];
  const seen = new Set<string>();
  const push = (word: string) => {
    const clean = String(word ?? '').trim();
    if (!clean || !/^[A-Za-z-]+$/.test(clean)) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    picked.push(clean);
  };

  for (const w of progress.wantedWords(8)) {
    push(w.word);
    if (picked.length >= 6) break;
  }
  if (picked.length < 8) {
    for (const w of progress.mistakeWords()) {
      push(w.word);
      if (picked.length >= 8) break;
    }
  }
  if (picked.length < 10) {
    const rareList = getRareMeaningWords();
    if (rareList.length > 0) {
      const start = Math.floor(Math.random() * rareList.length);
      for (let i = 0; i < rareList.length && picked.length < 10; i += 1) {
        push(rareList[(start + i) % rareList.length].word);
      }
    }
  }
  return picked.slice(0, 10);
}

function buildPromptPreview(config: ExamCustomConfig): string {
  const blacklist = settings.aiFeatures.examAntiRepeat
    ? extractRecentBlacklist(exam.archive, 10)
    : undefined;
  const structure = pickNextStructure(blacklist?.structures ?? []);
  const embeddedWords = collectTargetWords(config);
  const loreCards = resolveSelectedLoreCards(exam.loreCards, config);
  const loreBudget: FormatLoreContextOptions = {
    maxCards: 5,
    maxTotalChars: lab.ai.provider === 'local' && lab.localLoaded ? 360 : 600
  };
  if (activePluginId.value === 'cloze') {
    return buildClozePrompt({
      config,
      blankCount: config.clozeBlankCount === 20 ? 20 : 10,
      structure,
      recentTitles: blacklist?.titles ?? [],
      targetWords: embeddedWords,
      loreCards,
      loreBudget
    });
  }
  if (activePluginId.value === 'new_type') {
    return buildNewTypePrompt({
      config,
      subtype: config.newTypeSubtype === 'matching' ? 'matching' : 'headings',
      structure,
      recentTitles: blacklist?.titles ?? [],
      targetWords: embeddedWords,
      loreCards,
      loreBudget
    });
  }
  if (activePluginId.value === 'translation') {
    return buildTranslationPrompt({
      config,
      blacklist,
      embeddedWords,
      loreCards,
      loreBudget
    });
  }
  if (activePluginId.value === 'writing') {
    return buildWritingPrompt({
      config,
      blacklist,
      embeddedWords,
      loreCards,
      loreBudget
    });
  }
  return buildReadingPartAPrompt({
    config,
    embeddedWords,
    blacklist,
    structure,
    loreCards,
    loreBudget
  });
}

function openImportModal() {
  importInitialTitle.value = '';
  importInitialText.value = '';
  currentPromptText.value = buildPromptPreview(exam.lastCustomConfig || DEFAULT_EXAM_CUSTOM_CONFIG);
  importModalOpen.value = true;
}

function closeImportModal() {
  importModalOpen.value = false;
  importInitialTitle.value = '';
  importInitialText.value = '';
}

function tryConsumePendingPhotoImport() {
  const pending = consumePendingExamImport();
  if (!pending || !pending.paragraphs.length) return false;
  importInitialTitle.value = pending.title || '纸质转录阅读文章';
  importInitialText.value = pending.paragraphs.join('\n\n');
  currentPromptText.value = buildPromptPreview(exam.lastCustomConfig || DEFAULT_EXAM_CUSTOM_CONFIG);
  importModalOpen.value = true;
  return true;
}

function onImportedPassage(record: ReadingPassageRecord) {
  exam.addPassage(record);
  activePluginId.value = record.examType || 'reading_part_a';
  activeTab.value = 'practice';
  exam.dismissGeneratingError();
  resetPassageViewState(record);
}

/* ── 角色设定卡管理弹窗 ── */
function openLoreManager(highlightId = '') {
  if (!exam.loaded) exam.init();
  highlightedLoreId.value = highlightId;
  loreManagerOpen.value = true;
}

function closeLoreManager() {
  loreManagerOpen.value = false;
  highlightedLoreId.value = '';
}

function onSaveLoreCard(payload: { id?: string; keyword: string; summary: string; source: 'manual' | 'web' }) {
  const saved = exam.upsertLoreCard({
    id: payload.id || `lore_manual_${Date.now()}`,
    keyword: payload.keyword,
    summary: payload.summary,
    source: payload.source
  });
  if (saved) highlightedLoreId.value = saved.id;
  uni.showToast({ title: payload.id ? '设定卡已更新' : '设定卡已创建', icon: 'success' });
}

function askDeleteLoreCard(card: LoreCard) {
  dialog.value = {
    title: '删除这张设定卡？',
    content: `确定删除「${card.keyword}」吗？删除后不会影响已生成的历史真题，但下次出题不再自动引用。`,
    confirmText: '确认删除',
    cancelText: '取消',
    danger: true,
    onConfirm: () => {
      exam.deleteLoreCard(card.id);
      if (highlightedLoreId.value === card.id) highlightedLoreId.value = '';
      recentWebLoreCards.value = recentWebLoreCards.value.filter((c) => c.id !== card.id);
      uni.showToast({ title: `已删除「${card.keyword}」`, icon: 'none' });
    }
  };
}

function onUseLoreCardForExam(card: LoreCard) {
  if (generating.value) return;
  closeLoreManager();
  const baseCfg = exam.lastCustomConfig || DEFAULT_EXAM_CUSTOM_CONFIG;
  const prefilled: ExamCustomConfig = {
    ...baseCfg,
    selectedLoreCardIds: [card.id]
  };
  if (settings.aiFeatures.examCustomEnabled) {
    customizerInitialConfig.value = prefilled;
    customizerOpen.value = true;
  } else {
    void runGenerate(prefilled);
  }
}

/* ── 生成入口与完整管线 ── */
function onClickGenerateEntry() {
  if (generating.value) return;
  if (!exam.loaded) exam.init();
  if (!progress.loaded) progress.init();
  lab.init();

  if (settings.aiFeatures.examCustomEnabled) {
    customizerInitialConfig.value = exam.lastCustomConfig || DEFAULT_EXAM_CUSTOM_CONFIG;
    customizerOpen.value = true;
  } else {
    // 极简/关闭定制时直接跳过弹窗一键极速生成
    const cfg = exam.lastCustomConfig || DEFAULT_EXAM_CUSTOM_CONFIG;
    void runGenerate(cfg);
  }
}

function onGenerateFromModal(config: ExamCustomConfig) {
  customizerOpen.value = false;
  void runGenerate(config);
}

function cancelGeneration() {
  exam.cancelBackgroundGenerate();
  uni.showToast({ title: '已取消本次生成', icon: 'none' });
}

async function runGenerate(rawConfig: ExamCustomConfig) {
  if (exam.generating) return;
  const targetType = activePluginId.value;
  const outcome = await exam.startBackgroundGenerate({
    examType: targetType,
    config: rawConfig
  });
  // 页面卸载或切离后绝不吞掉未读红点，也不触发僵尸闭包切页或 toast
  if (!pageMounted) return;
  currentPromptText.value = exam.generatingPromptText || currentPromptText.value;
  const persistedBannerCards = exam.lastAutoLoreCards.filter((card) =>
    exam.loreCards.some((live) => live.id === card.id)
  );
  if (persistedBannerCards.length > 0) {
    recentWebLoreCards.value = persistedBannerCards;
  }
  if (outcome.status === 'need_import') {
    importModalOpen.value = true;
    uni.showToast({
      title: '暂无可用 AI 引擎，已打开 Prompt 供外部出题导入',
      icon: 'none',
      duration: 2800
    });
    return;
  }
  if (outcome.status === 'done' && outcome.record) {
    exam.consumeLastGeneratedId();
    hasExplicitTarget = false;
    activePluginId.value = outcome.record.examType || 'reading_part_a';
    activeTab.value = 'practice';
    resetPassageViewState(outcome.record);
    uni.showToast({ title: `新${activePluginShortLabel.value}已生成`, icon: 'success' });
  }
}

async function retryLastGenerate() {
  if (exam.generating || !exam.lastGenMeta) return;
  const meta = exam.lastGenMeta;
  const outcome = await exam.startBackgroundGenerate({
    examType: meta.examType,
    config: meta.config
  });
  if (!pageMounted) return;
  currentPromptText.value = exam.generatingPromptText || currentPromptText.value;
  const retryBannerCards = exam.lastAutoLoreCards.filter((card) =>
    exam.loreCards.some((live) => live.id === card.id)
  );
  if (retryBannerCards.length > 0) {
    recentWebLoreCards.value = retryBannerCards;
  }
  if (outcome.status === 'need_import') {
    importModalOpen.value = true;
    uni.showToast({ title: '暂无可用 AI 引擎，已打开 Prompt 供外部出题导入', icon: 'none', duration: 2800 });
    return;
  }
  if (outcome.status === 'done' && outcome.record) {
    exam.consumeLastGeneratedId();
    hasExplicitTarget = false;
    activePluginId.value = outcome.record.examType || 'reading_part_a';
    activeTab.value = 'practice';
    resetPassageViewState(outcome.record);
    uni.showToast({ title: `新${activePluginShortLabel.value}已生成`, icon: 'success' });
  }
}

async function continueGenerate() {
  if (exam.generating || !exam.generatingRawOutput.trim() || !exam.lastGenMeta) return;
  const outcome = await exam.continueBackgroundGenerate();
  if (!pageMounted) return;
  if (outcome.status === 'need_import') {
    importModalOpen.value = true;
    uni.showToast({ title: '暂无可用 AI 引擎，已打开 Prompt 导入兜底', icon: 'none' });
    return;
  }
  if (outcome.status === 'done' && outcome.record) {
    exam.consumeLastGeneratedId();
    hasExplicitTarget = false;
    activePluginId.value = outcome.record.examType || 'reading_part_a';
    activeTab.value = 'practice';
    resetPassageViewState(outcome.record);
    uni.showToast({ title: '续写补全成功，新试卷已入库', icon: 'success' });
  }
}

function onOpenPendingReady() {
  hasExplicitTarget = false;
  const readyId = exam.consumeLastGeneratedId();
  if (readyId) {
    const readyRecord = exam.archive.find((item) => item.id === readyId);
    if (readyRecord) {
      exam.setActivePassage(readyRecord.id);
      activePluginId.value = readyRecord.examType || 'reading_part_a';
      activeTab.value = 'practice';
      resetPassageViewState(readyRecord);
      uni.showToast({ title: '已切换至新生成真题', icon: 'success' });
      return;
    }
  }
  const gradedId = exam.consumeLastGradedId();
  if (gradedId) {
    const gradedRecord = exam.archive.find((item) => item.id === gradedId);
    if (gradedRecord) {
      exam.setActivePassage(gradedRecord.id);
      activePluginId.value = gradedRecord.examType || 'reading_part_a';
      activeTab.value = 'practice';
      resetPassageViewState(gradedRecord);
      showHighlights.value = true;
      uni.showToast({ title: '已切换至精批报告', icon: 'success' });
      return;
    }
  }
  exam.clearUnreadReady();
  exam.clearUnreadGraded();
}

function dismissPendingReady() {
  exam.clearUnreadReady();
  exam.clearUnreadGraded();
}

/* ── 完形内联空位交互 ── */
function onClickClozeBlank(tok: ClozeToken) {
  const p = activePassage.value;
  if (!p) return;
  const idx = tok.questionIndex ?? ((tok.blankNumber ?? 1) - 1);
  const q = p.questions[idx];
  if (!q) return;
  focusedQuestionId.value = q.id;
  if (typeof uni !== 'undefined' && typeof uni.pageScrollTo === 'function') {
    uni.pageScrollTo({ selector: `#exam-q-${q.id}`, duration: 240 });
  }
}

/* ── 正文查词（支持 2192 核心词 + 动态自定义扩展词） ── */
function onClickToken(tok: ClozeToken) {
  if (!tok.isWord) return;
  selectedSurfaceWord.value = tok.text;
  selectedWordItem.value = lookupLexiconWord(tok.text);
  wordSheetOpen.value = true;
}

/* ── 做题、收藏、交卷与重做 ── */
function focusQuestion(q: ReadingQuestion) {
  focusedQuestionId.value = q.id;
}

function onPickOption(q: ReadingQuestion, oIdx: number) {
  const p = activePassage.value;
  if (!p) return;
  focusedQuestionId.value = q.id;
  if (retryWrongMode.value) {
    retryDraft[q.id] = oIdx;
    return;
  }
  if (p.submitted) return;
  exam.setAnswer(p.id, q.index, oIdx);
}

function onClickSubmitPassage() {
  const p = activePassage.value;
  if (!p || p.submitted) return;
  const missing = p.questions.length - answeredCount.value;
  if (missing > 0) {
    dialog.value = {
      title: '还有题目未作答',
      content: `当前还有 ${missing} 道题未选答案，未作答题目交卷后将按错题记入错题本。确定现在交卷评分吗？`,
      confirmText: '立即交卷',
      cancelText: '继续作答',
      danger: false,
      onConfirm: () => doSubmitPassage(p.id)
    };
    return;
  }
  doSubmitPassage(p.id);
}

function doSubmitPassage(passageId: string) {
  const res = exam.submitPassage(passageId);
  if (!res) return;
  // 交卷后自动开启精读高亮
  showHighlights.value = true;
  uni.showToast({
    title: `得分 ${res.score} / ${res.totalScore} 分`,
    icon: res.wrongQuestionIds.length === 0 ? 'success' : 'none',
    duration: 2400
  });
}

function enterRetryWrongMode() {
  clearRetryDraft();
  retryWrongMode.value = true;
}

function exitRetryWrongMode() {
  retryWrongMode.value = false;
  clearRetryDraft();
}

function submitRetryWrong() {
  const p = activePassage.value;
  if (!p) return;
  const answers: Record<string, number> = { ...retryDraft };
  const submittedIds = Object.keys(answers);
  if (!submittedIds.length) return;
  const beforeWrong = new Set(p.wrongQuestionIds);
  exam.retryWrongQuestions(p.id, answers);
  const updated = exam.archive.find((item) => item.id === p.id);
  const afterWrong = new Set(updated?.wrongQuestionIds ?? []);
  let cleared = 0;
  for (const qid of submittedIds) {
    if (beforeWrong.has(qid) && !afterWrong.has(qid)) cleared += 1;
  }
  exitRetryWrongMode();
  uni.showToast({
    title: cleared > 0 ? `已攻克 ${cleared} 道错题并销账` : '仍有错题待攻克，可定位原文复盘',
    icon: cleared > 0 ? 'success' : 'none',
    duration: 2400
  });
}

function onTogglePassageFavorite(passageId: string) {
  const nowFav = exam.togglePassageFavorite(passageId);
  uni.showToast({ title: nowFav ? '已收藏文章（永久保留）' : '已取消文章收藏', icon: 'none' });
}

function onToggleQuestionFavorite(passageId: string, qid: string) {
  const nowFav = exam.toggleQuestionFavorite(passageId, qid);
  uni.showToast({ title: nowFav ? '已收藏题目' : '已取消题目收藏', icon: 'none' });
}

function onRemoveWrongItem(passageId: string, qid: string) {
  exam.removeWrongQuestion(passageId, qid);
  uni.showToast({ title: '已移出错题本', icon: 'none' });
}

function locateEvidence(q: ReadingQuestion) {
  focusedQuestionId.value = q.id;
  activeEvidenceParagraph.value = q.evidenceParagraph;
  activeEvidenceSentence.value = q.evidenceSentence || '';
  if (!showHighlights.value) showHighlights.value = true;
  scrollToParagraph(q.evidenceParagraph);
}

function scrollToParagraph(paraIdx: number) {
  nextTick(() => {
    const id = `exam-para-${paraIdx}`;
    // #ifdef H5
    if (typeof document !== 'undefined') {
      const el = document.getElementById(id);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }
    // #endif
    uni.pageScrollTo({
      selector: `#${id}`,
      duration: 280
    });
  });
}

function askAiAboutQuestion(q: ReadingQuestion) {
  const p = activePassage.value;
  if (!p) return;
  focusedQuestionId.value = q.id;
  const userPick = currentAnswerOf(q);
  const pickStr = userPick !== null ? EXAM_LETTERS[userPick] : '未作答';
  const prompt = `请精讲《${p.title}》第 ${q.index + 1} 题（${questionTypeLabel(q.type)}）：\n题干：${q.stem}\n我选了 ${pickStr}，正确答案是 ${EXAM_LETTERS[q.answer]}。请分析定位句（第 ${q.evidenceParagraph + 1} 段）和其余干扰项的错因。`;
  aiContext.openOrbWithPrompt(prompt);
}

function jumpToPassageQuestion(passageId: string, qid: string) {
  exam.setActivePassage(passageId);
  const target = exam.archive.find((item) => item.id === passageId);
  activeTab.value = 'practice';
  resetPassageViewState(target ?? null);
  const q = target?.questions.find((item) => item.id === qid);
  if (q) {
    focusedQuestionId.value = q.id;
    activeEvidenceParagraph.value = q.evidenceParagraph;
    activeEvidenceSentence.value = q.evidenceSentence || '';
    showHighlights.value = true;
    scrollToParagraph(q.evidenceParagraph);
  }
}

function openArchivePassage(passageId: string) {
  exam.setActivePassage(passageId);
  const target = exam.archive.find((item) => item.id === passageId);
  if (target) activePluginId.value = target.examType || 'reading_part_a';
  activeTab.value = 'practice';
  resetPassageViewState(target ?? null);
}

function askDeletePassage(item: ReadingPassageRecord) {
  const protectedTip = item.favorite || item.wrongQuestionIds.length > 0 || item.favoriteQuestionIds.length > 0
    ? '该文章包含收藏或未攻克错题记录，删除后相关记录将一并移除。'
    : '删除后不可恢复。';
  dialog.value = {
    title: '删除这套真题？',
    content: `《${item.title}》${protectedTip}`,
    confirmText: '确认删除',
    cancelText: '取消',
    danger: true,
    onConfirm: () => {
      exam.deletePassage(item.id);
      uni.showToast({ title: '已删除', icon: 'none' });
    }
  };
}

function confirmDialog() {
  const action = dialog.value?.onConfirm;
  dialog.value = null;
  if (action) action();
}

/* ── AI 视野上下文实时同步 ── */
function syncAiContext() {
  const p = activePassage.value;
  const q = activeTab.value === 'practice' ? focusedQuestion.value : null;
  const tabLabels: Record<ExamViewTab, string> = {
    practice: p?.examType === 'translation'
      ? '真题工坊 · 英译汉'
      : p?.examType === 'writing'
        ? (p.writingSpec?.part === 'small' ? '真题工坊 · 小作文' : '真题工坊 · 大作文')
        : '真题工坊 · 阅读',
    wrong: '真题工坊 · 错题本',
    fav_q: '真题工坊 · 收藏题',
    archive: '真题工坊 · 存档'
  };
  aiContext.setContext({
    page: 'exam',
    label: tabLabels[activeTab.value],
    passageId: p?.id,
    passageTitle: p?.title,
    questionIndex: q?.index,
    questionStem: q?.stem,
    questionOptions: q ? [...q.options] : undefined,
    userPicked: q && p ? (typeof p.userAnswers[q.index] === 'number' ? p.userAnswers[q.index] : null) : null,
    submitted: p?.submitted,
    extraHint: q
      ? `题型：${questionTypeLabel(q.type)}；定位第 ${q.evidenceParagraph + 1} 段${q.evidenceSentence ? `；证据句：${q.evidenceSentence}` : ''}`
      : `当前共有 ${exam.archive.length} 篇存档、${exam.wrongQuestions.length} 道真题错题。`
  });
}

watch(
  [activeTab, () => activePassage.value?.id, () => activePassage.value?.submitted, focusedQuestionId, () => activePassage.value?.userAnswers.join(',')],
  () => {
    syncAiContext();
  },
  { immediate: true }
);

/* ── 生命周期与路由参数 ── */
function onPendingImportEvent() {
  tryConsumePendingPhotoImport();
}

onMounted(() => {
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('ky-exam-pending-import', onPendingImportEvent);
  }
});

onUnmounted(() => {
  pageMounted = false;
  if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
    window.removeEventListener('ky-exam-pending-import', onPendingImportEvent);
  }
});

onLoad((query) => {
  pageMounted = true;
  if (!exam.loaded) exam.init();
  if (!progress.loaded) progress.init();
  lab.init();

  const rawTab = String(query?.tab || '').trim();
  const validTab = rawTab === 'practice' || rawTab === 'wrong' || rawTab === 'fav_q' || rawTab === 'archive';
  if (validTab) {
    activeTab.value = rawTab;
  }

  const rawId = String(query?.id || '').trim();
  const rawQid = String(query?.qid || '').trim();
  hasExplicitTarget = Boolean(rawId || validTab);

  if (rawId && exam.archive.some((item) => item.id === rawId)) {
    exam.setActivePassage(rawId);
    const target = exam.archive.find((item) => item.id === rawId) ?? null;
    if (target) activePluginId.value = target.examType || 'reading_part_a';
    resetPassageViewState(target);
    if (rawQid && target) {
      const q = target.questions.find((item) => item.id === rawQid);
      if (q) {
        activeTab.value = 'practice';
        focusedQuestionId.value = q.id;
        activeEvidenceParagraph.value = q.evidenceParagraph;
        activeEvidenceSentence.value = q.evidenceSentence || '';
        showHighlights.value = true;
        scrollToParagraph(q.evidenceParagraph);
      }
    }
  } else {
    resetPassageViewState(exam.activePassage);
  }

  tryConsumePendingPhotoImport();
  syncAiContext();
});

onShow(() => {
  pageMounted = true;
  triggerChillBgm();
  if (!hasExplicitTarget) {
    const readyId = exam.consumeLastGeneratedId();
    if (readyId) {
      const readyRecord = exam.archive.find((item) => item.id === readyId);
      if (readyRecord) {
        exam.setActivePassage(readyRecord.id);
        activePluginId.value = readyRecord.examType || 'reading_part_a';
        activeTab.value = 'practice';
        resetPassageViewState(readyRecord);
        uni.showToast({ title: '后台新题已就绪', icon: 'success' });
      }
    } else {
      const gradedId = exam.consumeLastGradedId();
      if (gradedId) {
        const gradedRecord = exam.archive.find((item) => item.id === gradedId);
        if (gradedRecord) {
          exam.setActivePassage(gradedRecord.id);
          activePluginId.value = gradedRecord.examType || 'reading_part_a';
          activeTab.value = 'practice';
          resetPassageViewState(gradedRecord);
          showHighlights.value = true;
          uni.showToast({ title: '精批报告已就绪', icon: 'success' });
        }
      }
    }
  }
  tryConsumePendingPhotoImport();
  syncAiContext();
});

onHide(() => {
  pageMounted = false;
});

onUnload(() => {
  pageMounted = false;
  if (speakingModel.value) {
    tts.stop();
    speakingModel.value = false;
  }
  aiContext.clearContext('exam');
});

onBeforeUnmount(() => {
  pageMounted = false;
  if (speakingModel.value) {
    tts.stop();
    speakingModel.value = false;
  }
  aiContext.clearContext('exam');
});
</script>

<style scoped>
.exam-content {
  padding-bottom: calc(130rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
}
</style>

<style>
/* 真题工坊共享基础部件样式 & 深色/壁纸/玻璃关闭/宽屏全局覆盖（统一以 .exam-page 前缀限定作用域） */
.exam-page .exam-split {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}
.exam-page .exam-passage-pane,
.exam-page .exam-questions-pane {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  min-width: 0;
}

.exam-page .exam-empty-card {
  padding: 46rpx 32rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 16rpx;
}
.exam-page .exam-empty-icon {
  width: 84rpx;
  height: 84rpx;
  border-radius: 26rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
}
.exam-page .exam-empty-title {
  font-size: 31rpx;
  font-weight: 760;
  color: var(--text);
}
.exam-page .exam-empty-desc {
  max-width: 560rpx;
  font-size: 23rpx;
  line-height: 1.65;
  color: var(--text-secondary);
}
.exam-page .exam-empty-actions {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 440rpx;
  gap: 12rpx;
  margin-top: 8rpx;
}
.exam-page .exam-empty-cta {
  width: 100%;
  font-size: 25rpx;
}

.exam-page .exam-passage-head {
  padding: 22rpx 24rpx;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}
.exam-page .exam-passage-title-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14rpx;
}
.exam-page .exam-passage-title {
  flex: 1;
  min-width: 0;
  font-size: 36rpx;
  font-weight: 760;
  line-height: 1.28;
  color: var(--text);
  overflow-wrap: anywhere;
}

.exam-page .exam-star-btn {
  flex: 0 0 auto;
  width: 60rpx;
  height: 60rpx;
  margin: 0;
  padding: 0;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease;
}
.exam-page .exam-star-btn::after { border: 0; }
.exam-page .exam-star-btn:active { transform: scale(0.9); }
.exam-page .exam-star-btn.is-small {
  width: 50rpx;
  height: 50rpx;
  border-radius: 14rpx;
}
.exam-page .exam-star-btn.is-fav {
  border-color: rgba(217, 142, 20, 0.44);
  background: rgba(245, 179, 54, 0.16);
  color: #b77822;
}
.exam-page .exam-svg {
  display: block;
}

.exam-page .exam-meta-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx;
}
.exam-page .exam-meta-pill {
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 660;
  line-height: 1.3;
}
.exam-page .exam-meta-pill.is-accent {
  border-color: rgba(var(--accent-rgb), 0.32);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
}
.exam-page .exam-meta-pill.is-correct {
  border-color: rgba(22, 136, 95, 0.32);
  background: rgba(22, 136, 95, 0.12);
  color: var(--success);
}
.exam-page .exam-meta-pill.is-wrong {
  border-color: rgba(215, 76, 100, 0.32);
  background: rgba(215, 76, 100, 0.12);
  color: var(--danger);
}
.exam-page .exam-meta-pill.is-gold {
  border-color: rgba(217, 142, 20, 0.36);
  background: rgba(245, 179, 54, 0.14);
  color: #a86406;
}

.exam-page .exam-tool-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 10rpx;
}
.exam-page .exam-switch-chip {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 680;
  transition: transform 120ms ease;
}
.exam-page .exam-switch-chip::after { border: 0; }
.exam-page .exam-switch-chip:active { transform: scale(0.95); }
.exam-page .exam-switch-chip.on {
  border-color: rgba(var(--accent-rgb), 0.42);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
}
.exam-page .exam-switch-dot {
  width: 12rpx;
  height: 12rpx;
  border-radius: 999rpx;
  background: var(--text-secondary);
}
.exam-page .exam-switch-chip.on .exam-switch-dot.is-highlight {
  background: var(--warning);
}
.exam-page .exam-switch-chip.on .exam-switch-dot.is-trans {
  background: var(--accent);
}

.exam-page .exam-article {
  padding: 22rpx 24rpx 28rpx;
  display: flex;
  flex-direction: column;
  gap: 22rpx;
}
.exam-page .exam-article-tip {
  font-size: 20rpx;
  color: var(--text-secondary);
  padding-bottom: 10rpx;
  border-bottom: 1rpx dashed var(--line);
}
.exam-page .exam-para-block {
  display: flex;
  flex-direction: column;
  gap: 12rpx;
  padding: 10rpx 12rpx;
  margin: -10rpx -12rpx;
  border-radius: 18rpx;
  border: 1rpx solid transparent;
  scroll-margin-top: 120rpx;
}
.exam-page .exam-para-block.is-evidence-para {
  background: rgba(245, 179, 54, 0.08);
  border-color: rgba(217, 142, 20, 0.30);
}
.exam-page .exam-para-line {
  display: block;
  line-height: 1.88;
}
.exam-page .exam-para-index {
  display: inline-block;
  margin-right: 12rpx;
  padding: 1rpx 10rpx;
  border-radius: 8rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 740;
  line-height: 1.45;
  vertical-align: middle;
}
.exam-page .exam-para-text {
  display: inline;
  font-size: 29rpx;
  color: var(--text);
  overflow-wrap: break-word;
}
.exam-page .exam-token.is-word {
  cursor: pointer;
  border-radius: 5rpx;
  padding: 0 1rpx;
}
.exam-page .exam-token.is-word:active {
  background: rgba(var(--accent-rgb), 0.22);
}
.exam-page .exam-token.is-core {
  border-bottom: 2rpx solid rgba(var(--accent-rgb), 0.28);
}
.exam-page .exam-token.is-embedded {
  background: rgba(var(--accent-rgb), 0.12);
  border-bottom: 2rpx solid rgba(var(--accent-rgb), 0.72);
  color: var(--accent-ink);
}
.exam-page .exam-token.is-rare {
  background: rgba(245, 179, 54, 0.14);
  border-bottom: 3rpx dashed #d98e14;
}
.exam-page .exam-token.is-nemesis {
  background: rgba(215, 76, 100, 0.14);
  border-bottom: 3rpx solid var(--danger);
  color: var(--danger);
}
.exam-page .exam-token.is-evidence {
  background: rgba(245, 179, 54, 0.26);
  border-radius: 4rpx;
}
.exam-page .exam-token.is-evidence.is-nemesis {
  background: rgba(215, 76, 100, 0.22);
}
.exam-page .exam-trans-box {
  display: flex;
  align-items: flex-start;
  gap: 10rpx;
  padding: 12rpx 16rpx;
  border-radius: 14rpx;
  background: var(--surface-soft);
  border-left: 5rpx solid var(--accent);
}
.exam-page .exam-trans-tag {
  flex: 0 0 auto;
  padding: 1rpx 8rpx;
  border-radius: 7rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 740;
  margin-top: 3rpx;
}
.exam-page .exam-trans-text {
  flex: 1;
  min-width: 0;
  font-size: 23rpx;
  line-height: 1.65;
  color: var(--text-secondary);
}

.exam-page .exam-score-num {
  font-size: 48rpx;
  font-weight: 780;
  line-height: 1;
  color: var(--accent-ink);
}
.exam-page .exam-score-denom {
  font-size: 24rpx;
  font-weight: 680;
  color: var(--text-secondary);
}

.exam-page .exam-submit-btn {
  width: 100%;
  font-size: 26rpx;
}

.exam-page .exam-gen-dot {
  width: 14rpx;
  height: 14rpx;
  border-radius: 999rpx;
  background: var(--accent);
  animation: exam-shared-pulse 1.1s ease-in-out infinite;
  will-change: transform, opacity;
}
@keyframes exam-shared-pulse {
  0%, 100% { opacity: 0.45; transform: scale(0.85); }
  50% { opacity: 1; transform: scale(1.18); }
}

.exam-page .exam-mini-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 20rpx;
  font-weight: 680;
  line-height: 1.25;
  transition: transform 120ms ease;
}
.exam-page .exam-mini-btn::after { border: 0; }
.exam-page .exam-mini-btn:active { transform: scale(0.95); }
.exam-page .exam-mini-btn.is-accent {
  border-color: rgba(var(--accent-rgb), 0.34);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
}
.exam-page .exam-mini-btn.is-primary {
  border-color: transparent;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
}
.exam-page .exam-mini-btn.is-danger-outline {
  border-color: rgba(215, 76, 100, 0.34);
  color: var(--danger);
}
.exam-page .exam-mini-btn[disabled] {
  opacity: 0.5;
}

@media (prefers-reduced-motion: reduce) {
  .exam-page .exam-gen-dot,
  .exam-page .exam-star-btn,
  .exam-page .exam-switch-chip,
  .exam-page .exam-mini-btn {
    animation: none;
    transition: none;
  }
}

/* 深色与深色壁纸适配 */
html[data-theme="dark"] .exam-page .exam-token.is-rare,
html.has-photo.photo-dark .exam-page .exam-token.is-rare {
  background: rgba(239, 189, 107, 0.16);
  border-bottom-color: #efbd6b;
}
html[data-theme="dark"] .exam-page .exam-token.is-nemesis,
html.has-photo.photo-dark .exam-page .exam-token.is-nemesis {
  background: rgba(255, 130, 149, 0.18);
  border-bottom-color: var(--danger);
}
html[data-theme="dark"] .exam-page .exam-token.is-evidence,
html.has-photo.photo-dark .exam-page .exam-token.is-evidence {
  background: rgba(239, 189, 107, 0.28);
  color: #fff8ea;
}
html[data-theme="dark"] .exam-page .exam-para-block.is-evidence-para,
html.has-photo.photo-dark .exam-page .exam-para-block.is-evidence-para {
  background: rgba(239, 189, 107, 0.10);
  border-color: rgba(239, 189, 107, 0.34);
}
html[data-theme="dark"] .exam-page .exam-locate-btn,
html[data-theme="dark"] .exam-page .exam-meta-pill.is-gold,
html[data-theme="dark"] .exam-page .exam-star-btn.is-fav,
html.has-photo.photo-dark .exam-page .exam-locate-btn,
html.has-photo.photo-dark .exam-page .exam-meta-pill.is-gold,
html.has-photo.photo-dark .exam-page .exam-star-btn.is-fav {
  color: #f4c977;
  border-color: rgba(239, 189, 107, 0.38);
  background: rgba(239, 189, 107, 0.14);
}

/* 玻璃关闭实底兼容 */
html.glass-off .exam-page .exam-article,
html.glass-off .exam-page .exam-passage-head,
html.glass-off .exam-page .exam-score-bar,
html.glass-off .exam-page .exam-q-card,
html.glass-off .exam-page .exam-item-card,
html.glass-off .exam-page .exam-empty-card {
  background: var(--surface);
  border-color: var(--line);
}

/* 宽屏 / 平板横屏：左右分屏独立滚动 */
html.is-wide .exam-page {
  height: 100vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
html.is-wide .exam-page .exam-content {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding-bottom: calc(28rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
}
html.is-wide .exam-page .exam-practice-wrap {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
html.is-wide .exam-page .exam-split {
  flex: 1;
  min-height: 0;
  flex-direction: row;
  align-items: stretch;
  gap: 24rpx;
}
html.is-wide .exam-page .exam-passage-pane {
  flex: 1.15;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  padding-right: 6rpx;
  padding-bottom: 80rpx;
}
html.is-wide .exam-page .exam-questions-pane {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  padding-right: 6rpx;
  padding-bottom: 80rpx;
}
html.is-wide .exam-page .exam-list-wrap {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  padding-bottom: 80rpx;
}
</style>
