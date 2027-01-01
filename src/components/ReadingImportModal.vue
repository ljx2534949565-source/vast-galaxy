<template>
  <view v-if="visible" class="reading-import-mask" @click="close">
    <view
      class="reading-import-card glass-card"
      role="dialog"
      aria-modal="true"
      aria-label="外部出题 Prompt 与导入试卷"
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
          <text class="rim-subtitle">支持复制 Prompt 粘回 JSON，或直接导入拍照转录的纸质英文文章</text>
        </view>
        <button class="rim-close-btn" aria-label="关闭导入弹窗" @click="close">
          <AppIcon name="close" :size="18" />
        </button>
      </view>

      <!-- 模式切换：粘贴 JSON / 纸质转录原文导入 -->
      <view class="rim-mode-tabs" role="tablist">
        <button
          class="rim-mode-tab"
          :class="{ on: mode === 'json' }"
          role="tab"
          :aria-selected="mode === 'json'"
          @click="mode = 'json'"
        >外部 JSON 导入</button>
        <button
          class="rim-mode-tab"
          :class="{ on: mode === 'passage' }"
          role="tab"
          :aria-selected="mode === 'passage'"
          @click="mode = 'passage'"
        >纸质/纯文本原文导入</button>
      </view>

      <view class="rim-scroll">
        <template v-if="mode === 'json'">
          <!-- 区块一：专属出题 Prompt -->
          <view class="rim-section">
            <view class="rim-section-head">
              <text class="rim-section-label">① {{ promptSectionTitle }}</text>
              <button
                class="rim-chip-btn is-accent"
                :disabled="!effectivePromptText"
                @click="copyPrompt"
              >
                <AppIcon :name="promptCopied ? 'check' : 'sparkles'" :size="13" />
                <text>{{ promptCopied ? '已复制' : '一键复制' }}</text>
              </button>
            </view>
            <view class="rim-prompt-box">
              <text class="rim-prompt-text">{{ effectivePromptText || '当前暂无可复制的出题 Prompt。' }}</text>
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
              aria-label="粘贴真题 JSON"
            />

            <view v-if="errorMsg" class="rim-error-bar" role="alert">
              <text class="rim-error-text">{{ errorMsg }}</text>
            </view>
          </view>
        </template>

        <template v-else>
          <!-- 纸质转录 / 纯英文原文导入 -->
          <view class="rim-section">
            <view class="rim-section-head">
              <text class="rim-section-label">📄 纸质文章标题与正文段落</text>
              <button
                class="rim-chip-btn is-accent"
                :disabled="!passageText.trim()"
                @click="copyPassagePrompt"
              >
                <AppIcon :name="promptCopied ? 'check' : 'sparkles'" :size="13" />
                <text>{{ promptCopied ? '已复制配题 Prompt' : '复制配题 Prompt' }}</text>
              </button>
            </view>

            <input
              v-model="passageTitle"
              class="rim-title-input"
              maxlength="160"
              placeholder="输入文章标题（如：2023 真题 Text 1 / 纸质转录文章）"
              aria-label="导入文章标题"
            />

            <textarea
              v-model="passageText"
              class="rim-json-input rim-passage-input"
              maxlength="24000"
              placeholder="粘贴或核对英文段落（空行分段）。导入后即可点击任意单词查课次、标记宿敌词，或切至英译汉直接作答精批。"
              aria-label="导入英文文章正文"
            />

            <view class="rim-passage-meta">
              <text class="rim-passage-stat">
                共 {{ parsedPassageParagraphs.length }} 段 · 约 {{ passageWordCount }} 词
              </text>
              <view class="rim-target-pills">
                <button
                  class="rim-chip-btn"
                  :class="{ 'is-accent': importAsType === 'reading_part_a' }"
                  @click="importAsType = 'reading_part_a'"
                >作为精读文章</button>
                <button
                  class="rim-chip-btn"
                  :class="{ 'is-accent': importAsType === 'translation' }"
                  @click="importAsType = 'translation'"
                >作为英译汉段落</button>
              </view>
            </view>

            <view v-if="errorMsg" class="rim-error-bar" role="alert">
              <text class="rim-error-text">{{ errorMsg }}</text>
            </view>
          </view>
        </template>
      </view>

      <view class="rim-actions">
        <button class="rim-btn is-secondary" @click="close">
          <text class="rim-btn-text">取消</text>
        </button>
        <button
          v-if="mode === 'json'"
          class="rim-btn is-primary"
          :disabled="!jsonInput.trim()"
          @click="validateAndImport"
        >
          <AppIcon name="check" :size="15" />
          <text class="rim-btn-text">校验并导入试卷</text>
        </button>
        <button
          v-else
          class="rim-btn is-primary"
          :disabled="!passageText.trim()"
          @click="importPlainPassage"
        >
          <AppIcon name="check" :size="15" />
          <text class="rim-btn-text">导入到真题工坊</text>
        </button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { useBackOverlay } from '@/utils/backNav';
import { readClipboard } from '@/utils/clipboard';
import { parseReadingJson } from '@/utils/examPlugins/readingPartA';
import { parseClozeJson } from '@/utils/examPlugins/cloze';
import { parseNewTypeJson } from '@/utils/examPlugins/newType';
import { parseTranslationJson } from '@/utils/examPlugins/translation';
import { parseWritingJson } from '@/utils/examPlugins/writing';
import type { ExamTypeId, ReadingPassageRecord } from '@/utils/examStudio';
import { useScrollLock } from '@/utils/scrollLock';

const props = defineProps<{
  visible: boolean;
  promptText: string;
  examType?: ExamTypeId;
  initialTitle?: string;
  initialText?: string;
}>();

const promptSectionTitle = computed(() => {
  if (props.examType === 'cloze') return '完形填空专属出题 Prompt';
  if (props.examType === 'new_type') return '阅读新题型 Part B 专属出题 Prompt';
  if (props.examType === 'translation') return '英译汉 Part C 专属出题 Prompt';
  if (props.examType === 'writing') return '英语二写作专属出题 Prompt';
  return '英语二阅读 Part A 专属出题 Prompt';
});

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'imported', record: ReadingPassageRecord): void;
}>();

const mode = ref<'json' | 'passage'>('json');
const jsonInput = ref('');
const passageTitle = ref('');
const passageText = ref('');
const importAsType = ref<'reading_part_a' | 'translation'>('reading_part_a');
const errorMsg = ref('');
const promptCopied = ref(false);
let copyTimer: ReturnType<typeof setTimeout> | null = null;

const parsedPassageParagraphs = computed<string[]>(() =>
  passageText.value
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
);

const passageWordCount = computed<number>(() =>
  parsedPassageParagraphs.value.join(' ').split(/\s+/).filter(Boolean).length
);

const effectivePromptText = computed(() => String(props.promptText || '').trim());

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

useBackOverlay(() => props.visible, close, {
  id: 'reading-import-modal',
  priority: 380,
  scope: 'page'
});
useScrollLock(() => props.visible, 'reading-import-modal');

function copyTextWithFeedback(data: string, toastTitle: string) {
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
      uni.showToast({ title: toastTitle, icon: 'success' });
    },
    fail: () => {
      uni.showToast({ title: '复制失败，请手动长按复制', icon: 'none' });
    }
  });
}

function copyPrompt() {
  copyTextWithFeedback(effectivePromptText.value, '出题 Prompt 已复制');
}

function copyPassagePrompt() {
  const paragraphs = parsedPassageParagraphs.value;
  if (!paragraphs.length) return;
  const title = passageTitle.value.trim() || '纸质转录阅读文章';
  const prompt = [
    '请基于下方我已经转录好的考研英语二英文文章原文，保留原文各段不变，为其配制：',
    '1) 每段逐段中文译文 translations；',
    '2) 5 道考研英语二 Part A 风格四选一阅读理解题（含题干译文、选项译文、正确答案、定位段号与中文解析）。',
    '严格只输出一个合法 JSON 对象（title, topic, structure, paragraphs, translations, embeddedWords, questions）。',
    '',
    `标题：${title}`,
    '原文：',
    ...paragraphs.map((p, i) => `P${i + 1}: ${p}`)
  ].join('\n');
  copyTextWithFeedback(prompt, '配题 Prompt 已复制，生成 JSON 后可切回粘入');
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
        : props.examType === 'translation'
          ? parseTranslationJson(raw)
          : props.examType === 'writing'
            ? parseWritingJson(raw)
            : parseReadingJson(raw);
    jsonInput.value = '';
    emit('imported', record);
    emit('close');
    uni.showToast({ title: '已成功导入试卷', icon: 'success' });
  } catch (err) {
    errorMsg.value = (err as Error)?.message || 'JSON 校验未通过，请确认格式符合出题 Prompt 要求。';
  }
}

function importPlainPassage() {
  errorMsg.value = '';
  const paragraphs = parsedPassageParagraphs.value;
  if (!paragraphs.length) {
    errorMsg.value = '请先填入或核对英文文章正文。';
    return;
  }
  const now = Date.now();
  const title = passageTitle.value.trim() || '纸质转录阅读文章';
  const wordCount = passageWordCount.value;

  if (importAsType.value === 'translation') {
    const sourceParagraph = paragraphs.join('\n\n');
    const record: ReadingPassageRecord = {
      id: `trans_import_${now}_${Math.random().toString(36).slice(2, 6)}`,
      examType: 'translation',
      createdAt: now,
      title,
      topic: '拍照转录导入',
      structure: '英译汉 Part C',
      wordCount,
      paragraphs: [sourceParagraph],
      translations: [''],
      questions: [],
      embeddedWords: [],
      translationSpec: {
        directions: 'Directions: Translate the following text into Chinese. Write your translation neatly. (15 points)',
        sourceParagraph,
        referenceTranslation: ''
      },
      userAnswers: [],
      submitted: false,
      score: 0,
      favorite: false,
      favoriteQuestionIds: [],
      wrongQuestionIds: []
    };
    emit('imported', record);
    emit('close');
    uni.showToast({ title: '已导入为英译汉练习', icon: 'success' });
    return;
  }

  const recordId = `reading_import_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const record: ReadingPassageRecord = {
    id: recordId,
    examType: 'reading_part_a',
    createdAt: now,
    title,
    topic: '纸质转录精读',
    structure: '纸质精读导入',
    wordCount,
    paragraphs,
    translations: paragraphs.map(() => ''),
    questions: [
      {
        id: `${recordId}_q1`,
        index: 0,
        type: 'main_idea',
        stem: 'Self-check: Have you finished intensive reading and core-vocabulary review for this imported passage?',
        questionTranslation: '精读自查：你是否已完成本篇纸质导入文章的精读与核心词查词？',
        options: [
          'Yes — ready to review key vocabulary and ask AI for deeper analysis',
          'Need to inspect difficult sentences with AI first',
          'Still scanning the main idea of each paragraph',
          'Will revisit after finishing vocabulary drills'
        ],
        optionTranslations: [
          '已完成精读，准备复盘核心词或让 AI 精讲长难句',
          '先结合 AI 精讲拆解难句',
          '正在梳理各段大意',
          '背完词汇后再回来二刷'
        ],
        answer: 0,
        evidenceParagraph: 0,
        evidenceSentence: paragraphs[0].slice(0, 180),
        explanation: '本篇由纸质文章拍照转录导入：可直接点击正文任意英文词定位 2192 词库课次，也可在导入弹窗复制配题 Prompt 生成 5 道完整阅读理解题。'
      }
    ],
    embeddedWords: [],
    userAnswers: [null],
    submitted: false,
    score: 0,
    favorite: false,
    favoriteQuestionIds: [],
    wrongQuestionIds: []
  };
  emit('imported', record);
  emit('close');
  uni.showToast({ title: '纸质文章已导入精读', icon: 'success' });
}

function looksLikeExamJson(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return false;
  try {
    const parsed = JSON.parse(trimmed);
    return Boolean(parsed && typeof parsed === 'object' && !Array.isArray(parsed));
  } catch {
    return false;
  }
}

function hydrateInitialPrefill() {
  const initText = typeof props.initialText === 'string' ? props.initialText.trim() : '';
  const initTitle = typeof props.initialTitle === 'string' ? props.initialTitle.trim() : '';
  if (initText) {
    // 来自拍照转录（带 initialTitle）或非完整 JSON 时稳锁 passage 模式，避免正文偶含 "{" 被误切 JSON Tab
    if (!initTitle && looksLikeExamJson(initText)) {
      mode.value = 'json';
      jsonInput.value = initText;
    } else {
      mode.value = 'passage';
      passageTitle.value = initTitle || '纸质转录阅读文章';
      passageText.value = initText;
      importAsType.value = props.examType === 'translation' ? 'translation' : 'reading_part_a';
    }
  } else {
    mode.value = 'json';
    if (initTitle) passageTitle.value = initTitle;
  }
}

watch(
  () => props.visible,
  (isOpen) => {
    if (isOpen) {
      errorMsg.value = '';
      promptCopied.value = false;
      hydrateInitialPrefill();
    } else {
      clearCopyTimer();
      promptCopied.value = false;
    }
  },
  { immediate: true }
);

watch(
  [() => props.initialTitle, () => props.initialText],
  () => {
    if (props.visible) {
      hydrateInitialPrefill();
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

.rim-mode-tabs {
  display: flex;
  gap: 8rpx;
  margin-top: 14rpx;
  padding: 6rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}

.rim-mode-tab {
  flex: 1;
  margin: 0;
  padding: 10rpx 12rpx;
  border-radius: 14rpx;
  border: 1rpx solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font-size: 22rpx;
  font-weight: 700;
  line-height: 1.25;
  transition: transform 120ms ease;
}
.rim-mode-tab::after { border: 0; }
.rim-mode-tab:active { transform: scale(0.97); }
.rim-mode-tab.on {
  background: var(--surface);
  border-color: rgba(var(--accent-rgb), 0.30);
  color: var(--accent-ink);
}

.rim-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  margin-top: 14rpx;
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

.rim-title-input {
  width: 100%;
  height: 74rpx;
  padding: 0 16rpx;
  box-sizing: border-box;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 24rpx;
  font-weight: 660;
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

.rim-passage-input {
  min-height: 280rpx;
  font-family: inherit;
  font-size: 24rpx;
  line-height: 1.62;
}

.rim-passage-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10rpx;
}

.rim-passage-stat {
  font-size: 21rpx;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}

.rim-target-pills {
  display: flex;
  align-items: center;
  gap: 8rpx;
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
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.rim-btn::after { border: 0; }
.rim-btn:active { transform: scale(0.96); }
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
  .rim-mode-tab,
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
