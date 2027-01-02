<template>
  <view class="exam-room">
    <!-- 顶部吸顶考场状态栏 -->
    <view class="room-header glass-card">
      <view class="room-header-row">
        <button class="room-exit-btn" aria-label="保存草稿并退出考场" @click="emit('request-exit')">
          <AppIcon name="back" :size="18" />
          <text>退出</text>
        </button>

        <view class="room-timer-box" :class="timerToneClass">
          <AppIcon name="clock" :size="16" />
          <text class="room-clock serif">{{ formatClockMMSS(draft.remainingSeconds) }}</text>
          <text class="room-sec-elapsed">{{ activeSectionMeta.shortLabel }} {{ formatClockMMSS(draft.sectionSeconds[draft.activeSection]) }}</text>
        </view>

        <view class="room-header-actions">
          <button
            v-if="draft.mode === 'practice'"
            class="room-mini-btn"
            :class="{ 'is-paused': draft.paused }"
            @click="emit('toggle-pause')"
          >
            {{ draft.paused ? '继续' : '暂停' }}
          </button>
          <text v-else class="room-strict-pill">严格</text>

          <button class="room-mini-btn is-sheet" @click="sheetOpen = true">
            <text>卡 {{ totalCompletedCount }}/48</text>
            <view v-if="draft.flaggedIds.length > 0" class="sheet-flag-dot" />
          </button>

          <button class="room-submit-pill" @click="emit('request-submit')">交卷</button>
        </view>
      </view>

      <!-- 自由做题顺序：6 大题型快捷切换条 -->
      <view class="section-strip" data-horizontal-scroll>
        <button
          v-for="sec in MOCK_SECTIONS"
          :key="sec.id"
          class="sec-pill"
          :class="{
            'is-active': draft.activeSection === sec.id,
            'is-complete': sectionProgress(sec.id).done >= sectionProgress(sec.id).total
          }"
          @click="switchSection(sec.id)"
        >
          <text class="sec-pill-name">{{ sec.shortLabel }}</text>
          <text class="sec-pill-prog">{{ sectionProgress(sec.id).label }}</text>
        </button>
      </view>
    </view>

    <!-- 练习模式暂停遮罩（防止暂停偷看题目） -->
    <view v-if="draft.paused && draft.mode === 'practice'" class="pause-curtain glass-card">
      <view class="pause-icon"><AppIcon name="clock" :size="36" /></view>
      <view class="pause-title">考场计时已暂停</view>
      <view class="pause-desc">当前卷面内容已临时遮蔽，草稿进度与分题型耗时已安全保存。准备好后点击继续作答。</view>
      <button class="primary-button pause-btn" @click="emit('toggle-pause')">继续 180 分钟模考</button>
    </view>

    <!-- 考场正文与答题区 -->
    <view v-else class="room-body">
      <!-- 当前题型抬头 + 实用工具条 -->
      <view class="section-banner glass-card">
        <view class="sb-main">
          <view class="sb-title">{{ activeSectionMeta.label }}</view>
          <view class="sb-sub">
            {{ activeSectionMeta.partLabel }} · 建议 {{ activeSectionMeta.recommendedMinutes }}m · 已用 {{ formatMinutesLabel(draft.sectionSeconds[draft.activeSection]) }}
          </view>
        </view>
        <view class="sb-tools">
          <button
            v-if="supportsHighlight"
            class="tool-pill"
            :class="{ 'is-on': highlightMode }"
            @click="highlightMode = !highlightMode"
          >
            <AppIcon name="pen" :size="14" />
            <text>{{ highlightMode ? '高亮中（点句子）' : '原文高亮' }}</text>
          </button>
          <text v-if="draft.mode === 'strict'" class="strict-note">禁查词 · 禁解析</text>
          <text v-else class="practice-note">练习模式 · 点词可查</text>
        </view>
      </view>

      <!-- ════════════════ ① 完形填空（20空） ════════════════ -->
      <view v-if="draft.activeSection === 'cloze'" class="exam-split">
        <view class="passage-pane glass-card">
          <view class="pane-head">
            <text class="pane-title">{{ paper.cloze.title }}</text>
            <text class="pane-tag">{{ paper.cloze.topic }}</text>
          </view>
          <view v-if="paper.cloze.directions" class="pane-directions">{{ paper.cloze.directions }}</view>

          <view class="pane-paragraphs">
            <view
              v-for="(para, pIdx) in paper.cloze.paragraphs"
              :key="`cl-p-${pIdx}`"
              class="para-block serif"
            >
              <template v-for="(seg, sIdx) in tokenizeClozeInline(para)" :key="`cl-${pIdx}-${sIdx}`">
                <button
                  v-if="seg.blankNum"
                  class="inline-blank"
                  :class="{
                    'is-answered': hasAnswer(`cloze_${seg.blankNum}`),
                    'is-focused': focusedQuestionId === `cloze_${seg.blankNum}`,
                    'is-flagged': isFlagged(`cloze_${seg.blankNum}`)
                  }"
                  @click="focusObjectiveQuestion(`cloze_${seg.blankNum}`)"
                >
                  {{ inlineBlankLabel(seg.blankNum) }}
                </button>
                <text
                  v-else
                  class="para-text"
                  :class="{ 'is-hl': isHighlighted(`cloze:p${pIdx}:seg${sIdx}`) }"
                  @click="onPassageTextClick(`cloze:p${pIdx}:seg${sIdx}`, seg.text)"
                >{{ seg.text }}</text>
              </template>
            </view>
          </view>
        </view>

        <view class="questions-pane">
          <view
            v-for="q in paper.cloze.questions"
            :id="`mock-q-${q.id}`"
            :key="q.id"
            class="q-card glass-card"
            :class="{ 'is-focused': focusedQuestionId === q.id }"
          >
            <view class="q-head">
              <text class="q-num">第 {{ q.number }} 题 · 0.5 分</text>
              <button
                class="flag-btn"
                :class="{ 'is-flagged': isFlagged(q.id) }"
                @click="emit('toggle-flag', q.id)"
              >
                <text>{{ isFlagged(q.id) ? '⚑ 已插旗' : '⚐ 插旗复查' }}</text>
              </button>
            </view>

            <view class="opt-grid is-two-col">
              <button
                v-for="(opt, oIdx) in q.options"
                :key="oIdx"
                class="opt-btn"
                :class="{ 'is-picked': draft.objectiveAnswers[q.id] === oIdx }"
                @click="pickOption(q.id, oIdx)"
              >
                <text class="opt-letter">{{ LETTERS[oIdx] }}</text>
                <text class="opt-text">{{ opt }}</text>
              </button>
            </view>
          </view>
        </view>
      </view>

      <!-- ════════════════ ② 阅读理解 Part A（4篇×5题） ════════════════ -->
      <view v-else-if="draft.activeSection === 'readingA'" class="reading-wrap">
        <view class="reading-subtabs">
          <button
            v-for="(p, idx) in paper.readingA"
            :key="p.id"
            class="subtab-btn"
            :class="{ 'is-active': draft.activeReadingIndex === idx }"
            @click="emit('switch-reading', idx)"
          >
            <text>{{ p.label }}</text>
            <text class="subtab-count">{{ readingPassageAnsweredCount(idx) }}/{{ p.questions.length }}</text>
          </button>
        </view>

        <view v-if="activeReadingPassage" class="exam-split">
          <view class="passage-pane glass-card">
            <view class="pane-head">
              <text class="pane-title">{{ activeReadingPassage.label }} · {{ activeReadingPassage.title }}</text>
              <text class="pane-tag">{{ activeReadingPassage.topic }}</text>
            </view>
            <view class="pane-paragraphs">
              <view
                v-for="(para, pIdx) in activeReadingPassage.paragraphs"
                :key="`ra-${draft.activeReadingIndex}-p${pIdx}`"
                class="para-block serif"
              >
                <text class="para-index">P{{ pIdx + 1 }}</text>
                <template
                  v-for="(sent, sIdx) in splitParagraphSentences(para)"
                  :key="`ra-${draft.activeReadingIndex}-p${pIdx}-s${sIdx}`"
                >
                  <text
                    class="sent-span"
                    :class="{
                      'is-hl': isHighlighted(`readingA:${draft.activeReadingIndex}:p${pIdx}:s${sIdx}`),
                      'is-hl-cursor': highlightMode
                    }"
                    @click="onSentenceTap(`readingA:${draft.activeReadingIndex}:p${pIdx}:s${sIdx}`, sent)"
                  >{{ sent }}{{ ' ' }}</text>
                </template>
              </view>
            </view>
          </view>

          <view class="questions-pane">
            <view
              v-for="q in activeReadingPassage.questions"
              :id="`mock-q-${q.id}`"
              :key="q.id"
              class="q-card glass-card"
              :class="{ 'is-focused': focusedQuestionId === q.id }"
            >
              <view class="q-head">
                <text class="q-num">第 {{ q.number }} 题 · 2 分</text>
                <button
                  class="flag-btn"
                  :class="{ 'is-flagged': isFlagged(q.id) }"
                  @click="emit('toggle-flag', q.id)"
                >
                  <text>{{ isFlagged(q.id) ? '⚑ 已插旗' : '⚐ 插旗复查' }}</text>
                </button>
              </view>
              <view class="q-stem serif">{{ q.stem }}</view>
              <view class="opt-grid">
                <button
                  v-for="(opt, oIdx) in q.options"
                  :key="oIdx"
                  class="opt-btn"
                  :class="{ 'is-picked': draft.objectiveAnswers[q.id] === oIdx }"
                  @click="pickOption(q.id, oIdx)"
                >
                  <text class="opt-letter">{{ LETTERS[oIdx] }}</text>
                  <text class="opt-text serif">{{ opt }}</text>
                </button>
              </view>
            </view>
          </view>
        </view>
      </view>

      <!-- ════════════════ ③ 阅读新题型 Part B（A-G 7选5） ════════════════ -->
      <view v-else-if="draft.activeSection === 'newType'" class="exam-split">
        <view class="passage-pane glass-card">
          <view class="pane-head">
            <text class="pane-title">{{ paper.newType.title }}</text>
            <text class="pane-tag">{{ paper.newType.subtype === 'headings' ? '小标题对应' : '多项对应' }}</text>
          </view>
          <view class="pane-directions">{{ paper.newType.directions }}</view>

          <!-- A-G 选项池 -->
          <view class="bank-box">
            <view class="bank-title">备选选项池（A – G，多出 2 项干扰）</view>
            <view
              v-for="(item, idx) in paper.newType.optionBank"
              :key="item.key"
              class="bank-row"
              :class="{ 'is-used': usedNewTypeOptionIndices.has(idx) }"
            >
              <text class="bank-key">{{ item.key }}</text>
              <text class="bank-text serif">{{ item.text }}</text>
              <text v-if="usedNewTypeOptionIndices.has(idx)" class="bank-used-tag">已选</text>
            </view>
          </view>

          <!-- 5 个正文段 -->
          <view class="pane-paragraphs">
            <view
              v-for="(para, pIdx) in paper.newType.paragraphs"
              :key="`nt-p-${pIdx}`"
              class="para-block serif"
            >
              <text class="para-index">段 {{ pIdx + 1 }}</text>
              <template v-for="(sent, sIdx) in splitParagraphSentences(para)" :key="`nt-p${pIdx}-s${sIdx}`">
                <text
                  class="sent-span"
                  :class="{
                    'is-hl': isHighlighted(`newType:p${pIdx}:s${sIdx}`),
                    'is-hl-cursor': highlightMode
                  }"
                  @click="onSentenceTap(`newType:p${pIdx}:s${sIdx}`, sent)"
                >{{ sent }}{{ ' ' }}</text>
              </template>
            </view>
          </view>
        </view>

        <view class="questions-pane">
          <view
            v-for="q in paper.newType.questions"
            :id="`mock-q-${q.id}`"
            :key="q.id"
            class="q-card glass-card"
            :class="{ 'is-focused': focusedQuestionId === q.id }"
          >
            <view class="q-head">
              <text class="q-num">第 {{ q.number }} 题 · 2 分</text>
              <button
                class="flag-btn"
                :class="{ 'is-flagged': isFlagged(q.id) }"
                @click="emit('toggle-flag', q.id)"
              >
                <text>{{ isFlagged(q.id) ? '⚑ 已插旗' : '⚐ 插旗复查' }}</text>
              </button>
            </view>
            <view class="q-stem">{{ q.stem }}<text v-if="q.questionTranslation" class="q-stem-sub"> · {{ q.questionTranslation }}</text></view>
            <view class="ag-row">
              <button
                v-for="(opt, oIdx) in paper.newType.optionBank"
                :key="opt.key"
                class="ag-btn"
                :class="{
                  'is-picked': draft.objectiveAnswers[q.id] === oIdx,
                  'is-used-elsewhere': draft.objectiveAnswers[q.id] !== oIdx && usedNewTypeOptionIndices.has(oIdx)
                }"
                @click="pickOption(q.id, oIdx)"
              >{{ opt.key }}</button>
            </view>
            <view v-if="typeof draft.objectiveAnswers[q.id] === 'number'" class="nt-picked-preview serif">
              已选 [{{ paper.newType.optionBank[draft.objectiveAnswers[q.id]]?.key }}]
              {{ paper.newType.optionBank[draft.objectiveAnswers[q.id]]?.text }}
            </view>
          </view>
        </view>
      </view>

      <!-- ════════════════ ④ 英译汉 Part C（15分） ════════════════ -->
      <view v-else-if="draft.activeSection === 'translation'" class="subjective-wrap">
        <view class="passage-pane glass-card">
          <view class="pane-head">
            <text class="pane-title">{{ paper.translation.title }}</text>
            <button
              class="flag-btn"
              :class="{ 'is-flagged': isFlagged('translation') }"
              @click="emit('toggle-flag', 'translation')"
            >
              <text>{{ isFlagged('translation') ? '⚑ 已插旗' : '⚐ 插旗复查' }}</text>
            </button>
          </view>
          <view class="pane-directions">{{ paper.translation.directions }}</view>
          <view class="para-block serif">
            <template
              v-for="(sent, sIdx) in splitParagraphSentences(paper.translation.sourceParagraph)"
              :key="`tr-s${sIdx}`"
            >
              <text
                class="sent-span"
                :class="{
                  'is-hl': isHighlighted(`translation:s${sIdx}`),
                  'is-hl-cursor': highlightMode
                }"
                @click="onSentenceTap(`translation:s${sIdx}`, sent)"
              >{{ sent }}{{ ' ' }}</text>
            </template>
          </view>
        </view>

        <view class="editor-card glass-card">
          <view class="editor-head">
            <text class="editor-title">中文译文作答区</text>
            <text class="editor-stat is-ok">已写 {{ countChineseChars(draft.subjectiveDrafts.translation) }} 字</text>
          </view>
          <textarea
            class="editor-textarea"
            :value="draft.subjectiveDrafts.translation"
            maxlength="4000"
            placeholder="请在此输入完整、通顺的中文译文，系统实时自动保存草稿…"
            @input="onSubjectiveInput('translation', $event)"
            @blur="emit('flush-draft')"
          />
          <view class="editor-foot">
            <text class="editor-save-tip">实时自动落盘防丢卷 · 建议用时 25 分钟</text>
          </view>
        </view>
      </view>

      <!-- ════════════════ ⑤ 小作文（10分） / ⑥ 图表大作文（15分） ════════════════ -->
      <view v-else class="subjective-wrap">
        <view class="passage-pane glass-card">
          <view class="pane-head">
            <text class="pane-title">{{ activeWritingSection.title }}</text>
            <button
              class="flag-btn"
              :class="{ 'is-flagged': isFlagged(activeWritingKey) }"
              @click="emit('toggle-flag', activeWritingKey)"
            >
              <text>{{ isFlagged(activeWritingKey) ? '⚑ 已插旗' : '⚐ 插旗复查' }}</text>
            </button>
          </view>
          <view class="pane-directions is-pre serif">{{ activeWritingSection.directions }}</view>

          <view v-if="activeWritingSection.requirements.length > 0" class="req-box">
            <text class="req-head">写作要点</text>
            <text v-for="(req, rIdx) in activeWritingSection.requirements" :key="rIdx" class="req-item">
              {{ rIdx + 1 }}. {{ req }}
            </text>
          </view>

          <WritingChartView
            v-if="activeWritingSection.chart"
            :chart="activeWritingSection.chart"
          />
        </view>

        <view class="editor-card glass-card">
          <view class="editor-head">
            <text class="editor-title">{{ activeWritingKey === 'writingSmall' ? '英文小作文作答区' : '英文图表大作文作答区' }}</text>
            <text class="editor-stat" :class="writingWordTone">
              已写 {{ activeWritingWordCount }} 词（建议 {{ activeWritingSection.wordLimit.min }}–{{ activeWritingSection.wordLimit.max }} 词）
            </text>
          </view>
          <textarea
            class="editor-textarea is-tall serif"
            :value="draft.subjectiveDrafts[activeWritingKey]"
            maxlength="6000"
            :placeholder="activeWritingKey === 'writingSmall' ? 'Dear ..., \n\nWrite your email/letter neatly here...' : 'As is clearly illustrated in the chart, ...'"
            @input="onSubjectiveInput(activeWritingKey, $event)"
            @blur="emit('flush-draft')"
          />
          <view class="editor-foot">
            <text class="editor-save-tip">实时自动落盘防丢卷 · 建议用时 {{ activeWritingKey === 'writingSmall' ? '15' : '35' }} 分钟</text>
          </view>
        </view>
      </view>

      <!-- 底部快捷切题型导航 -->
      <view class="room-bottom-nav">
        <button
          class="secondary-button bnav-btn"
          :disabled="activeSectionIndex === 0"
          @click="stepSection(-1)"
        >‹ 上一题型</button>
        <button class="secondary-button bnav-btn" @click="sheetOpen = true">
          答题卡 ({{ totalCompletedCount }}/48)
        </button>
        <button
          v-if="activeSectionIndex < MOCK_SECTIONS.length - 1"
          class="primary-button bnav-btn"
          @click="stepSection(1)"
        >下一题型 ›</button>
        <button
          v-else
          class="primary-button bnav-btn"
          @click="emit('request-submit')"
        >检查并交卷</button>
      </view>
    </view>

    <!-- 全局答题卡抽屉 -->
    <MockAnswerSheetDrawer
      :open="sheetOpen"
      :paper="paper"
      :draft="draft"
      @close="sheetOpen = false"
      @jump="onJumpFromSheet"
      @request-submit="onSubmitFromSheet"
    />

    <!-- 练习模式轻点查词（严格考场模式下永不打开） -->
    <ReadingWordSheet
      v-if="draft.mode === 'practice'"
      :visible="wordSheetOpen"
      :surface-word="lookupSurface"
      :word-item="lookupItem"
      @close="wordSheetOpen = false"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import ReadingWordSheet from '@/components/ReadingWordSheet.vue';
import WritingChartView from '@/components/WritingChartView.vue';
import MockAnswerSheetDrawer from '@/components/mock/MockAnswerSheetDrawer.vue';
import { lookupLexiconWord } from '@/utils/examPlugins/readingPartA';
import type { WordItem } from '@/utils/quiz';
import {
  MOCK_SECTIONS,
  MOCK_SECTION_MAP,
  countChineseChars,
  countEnglishWords,
  formatClockMMSS,
  formatMinutesLabel,
  splitParagraphSentences,
  type MockExamDraft,
  type MockExamPaper,
  type MockSectionId,
  type MockSubjectiveKey
} from '@/utils/mockExam';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'] as const;

const props = defineProps<{
  paper: MockExamPaper;
  draft: MockExamDraft;
}>();

const emit = defineEmits<{
  'request-exit': [];
  'request-submit': [];
  'toggle-pause': [];
  'switch-section': [section: MockSectionId, readingIndex?: number];
  'switch-reading': [index: number];
  'pick-option': [questionId: string, optionIndex: number];
  'toggle-flag': [id: string];
  'toggle-highlight': [key: string];
  'update-subjective': [key: MockSubjectiveKey, text: string];
  'flush-draft': [];
}>();

const sheetOpen = ref(false);
const highlightMode = ref(false);
const focusedQuestionId = ref('');
const wordSheetOpen = ref(false);
const lookupSurface = ref('');
const lookupItem = ref<WordItem | null>(null);

const activeSectionMeta = computed(() => MOCK_SECTION_MAP[props.draft.activeSection]);
const activeSectionIndex = computed(() =>
  MOCK_SECTIONS.findIndex((s) => s.id === props.draft.activeSection)
);
const supportsHighlight = computed(() =>
  props.draft.activeSection === 'cloze'
  || props.draft.activeSection === 'readingA'
  || props.draft.activeSection === 'newType'
  || props.draft.activeSection === 'translation'
);

const timerToneClass = computed(() => {
  if (props.draft.paused) return 'is-paused';
  if (props.draft.remainingSeconds <= 5 * 60) return 'is-danger';
  if (props.draft.remainingSeconds <= 15 * 60) return 'is-warn';
  return '';
});

const flagSet = computed(() => new Set(props.draft.flaggedIds));
const highlightSet = computed(() => new Set(props.draft.highlights));

const activeReadingPassage = computed(() =>
  props.paper.readingA[props.draft.activeReadingIndex] ?? props.paper.readingA[0]
);

const activeWritingKey = computed<'writingSmall' | 'writingBig'>(() =>
  props.draft.activeSection === 'writingSmall' ? 'writingSmall' : 'writingBig'
);
const activeWritingSection = computed(() =>
  activeWritingKey.value === 'writingSmall' ? props.paper.writingSmall : props.paper.writingBig
);
const activeWritingWordCount = computed(() =>
  countEnglishWords(props.draft.subjectiveDrafts[activeWritingKey.value])
);
const writingWordTone = computed(() => {
  const count = activeWritingWordCount.value;
  if (count === 0) return '';
  const { min, max } = activeWritingSection.value.wordLimit;
  if (count >= min && count <= max + 30) return 'is-ok';
  return 'is-warn';
});

const usedNewTypeOptionIndices = computed<Set<number>>(() => {
  const set = new Set<number>();
  for (const q of props.paper.newType.questions) {
    const val = props.draft.objectiveAnswers[q.id];
    if (typeof val === 'number') set.add(val);
  }
  return set;
});

const totalCompletedCount = computed(() => {
  let count = Object.keys(props.draft.objectiveAnswers).length;
  if (props.draft.subjectiveDrafts.translation.trim()) count += 1;
  if (props.draft.subjectiveDrafts.writingSmall.trim()) count += 1;
  if (props.draft.subjectiveDrafts.writingBig.trim()) count += 1;
  return count;
});

function hasAnswer(qid: string): boolean {
  return typeof props.draft.objectiveAnswers[qid] === 'number';
}
function isFlagged(id: string): boolean {
  return flagSet.value.has(id);
}
function isHighlighted(key: string): boolean {
  return highlightSet.value.has(key);
}

function sectionProgress(secId: MockSectionId): { done: number; total: number; label: string } {
  if (secId === 'cloze') {
    const done = props.paper.cloze.questions.filter((q) => hasAnswer(q.id)).length;
    const total = props.paper.cloze.questions.length;
    return { done, total, label: `${done}/${total}` };
  }
  if (secId === 'readingA') {
    let done = 0;
    let total = 0;
    for (const p of props.paper.readingA) {
      total += p.questions.length;
      done += p.questions.filter((q) => hasAnswer(q.id)).length;
    }
    return { done, total, label: `${done}/${total}` };
  }
  if (secId === 'newType') {
    const done = props.paper.newType.questions.filter((q) => hasAnswer(q.id)).length;
    const total = props.paper.newType.questions.length;
    return { done, total, label: `${done}/${total}` };
  }
  const hasText = Boolean(props.draft.subjectiveDrafts[secId].trim());
  return { done: hasText ? 1 : 0, total: 1, label: hasText ? '已写' : '未写' };
}

function readingPassageAnsweredCount(idx: number): number {
  const p = props.paper.readingA[idx];
  if (!p) return 0;
  return p.questions.filter((q) => hasAnswer(q.id)).length;
}

function tokenizeClozeInline(para: string): Array<{ text: string; blankNum?: number }> {
  const parts: Array<{ text: string; blankNum?: number }> = [];
  const re = /\[(\d{1,2})\]/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(para)) !== null) {
    if (m.index > last) {
      parts.push({ text: para.slice(last, m.index) });
    }
    parts.push({ text: m[0], blankNum: Number(m[1]) });
    last = m.index + m[0].length;
  }
  if (last < para.length) {
    parts.push({ text: para.slice(last) });
  }
  return parts;
}

function inlineBlankLabel(num: number): string {
  const qid = `cloze_${num}`;
  const picked = props.draft.objectiveAnswers[qid];
  if (typeof picked !== 'number') return `[${num}]`;
  const q = props.paper.cloze.questions.find((item) => item.number === num);
  const opt = q?.options[picked];
  return opt ? `[${num} ${opt}]` : `[${num} ${LETTERS[picked] || ''}]`;
}

function switchSection(secId: MockSectionId) {
  emit('switch-section', secId);
  scrollToTop();
}

function stepSection(delta: -1 | 1) {
  const nextIdx = activeSectionIndex.value + delta;
  if (nextIdx < 0 || nextIdx >= MOCK_SECTIONS.length) return;
  switchSection(MOCK_SECTIONS[nextIdx].id);
}

function pickOption(qid: string, oIdx: number) {
  focusedQuestionId.value = qid;
  emit('pick-option', qid, oIdx);
}

function focusObjectiveQuestion(qid: string) {
  focusedQuestionId.value = qid;
  void nextTick(() => {
    if (typeof document !== 'undefined') {
      const el = document.getElementById(`mock-q-${qid}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
}

function onSentenceTap(hlKey: string, sentenceText: string) {
  if (highlightMode.value) {
    emit('toggle-highlight', hlKey);
    return;
  }
  // 练习模式支持非高亮态点句子中的首核心词查词，严格模式完全禁用
  if (props.draft.mode === 'practice') {
    const words = sentenceText.match(/[A-Za-z]{4,}/g) ?? [];
    for (const w of words) {
      const hit = lookupLexiconWord(w);
      if (hit) {
        lookupSurface.value = w;
        lookupItem.value = hit;
        wordSheetOpen.value = true;
        return;
      }
    }
  }
}

function onPassageTextClick(hlKey: string, chunkText: string) {
  if (highlightMode.value) {
    emit('toggle-highlight', hlKey);
    return;
  }
  if (props.draft.mode === 'practice') {
    const words = chunkText.match(/[A-Za-z]{4,}/g) ?? [];
    for (const w of words) {
      const hit = lookupLexiconWord(w);
      if (hit) {
        lookupSurface.value = w;
        lookupItem.value = hit;
        wordSheetOpen.value = true;
        return;
      }
    }
  }
}

function onSubjectiveInput(key: MockSubjectiveKey, event: Event) {
  const target = event.target as { value?: string } | null;
  const detail = (event as unknown as { detail?: { value?: string } }).detail;
  const value = detail?.value ?? target?.value ?? '';
  emit('update-subjective', key, value);
}

function onJumpFromSheet(section: MockSectionId, readingIndex: number, questionId?: string) {
  emit('switch-section', section, readingIndex);
  if (questionId) {
    focusObjectiveQuestion(questionId);
  } else {
    scrollToTop();
  }
}

function onSubmitFromSheet() {
  sheetOpen.value = false;
  emit('request-submit');
}

function scrollToTop() {
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}
</script>

<style scoped>
.exam-room {
  display: flex;
  flex-direction: column;
  gap: 18rpx;
}

.room-header {
  position: sticky;
  top: calc(12rpx + max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)));
  z-index: 40;
  padding: 16rpx 18rpx;
  border-radius: 26rpx;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.room-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
}

.room-exit-btn {
  margin: 0;
  padding: 0 16rpx;
  height: 58rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 21rpx;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
}
.room-exit-btn::after { border: 0; }

.room-timer-box {
  flex: 1;
  min-width: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  padding: 8rpx 14rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-variant-numeric: tabular-nums;
}
.room-timer-box.is-warn {
  background: rgba(245, 158, 11, 0.18);
  color: #b45309;
}
.room-timer-box.is-danger {
  background: rgba(239, 68, 68, 0.18);
  color: #dc2626;
}
.room-timer-box.is-paused {
  background: var(--surface-soft);
  color: var(--text-secondary);
}
.room-clock { font-size: 27rpx; font-weight: 780; letter-spacing: 0.5rpx; }
.room-sec-elapsed { font-size: 18rpx; opacity: .86; white-space: nowrap; }

.room-header-actions {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  flex: 0 0 auto;
}
.room-strict-pill {
  padding: 6rpx 11rpx;
  border-radius: 999rpx;
  background: rgba(239, 68, 68, 0.12);
  color: #dc2626;
  font-size: 18rpx;
  font-weight: 740;
}
.room-mini-btn {
  position: relative;
  margin: 0;
  padding: 0 14rpx;
  height: 56rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 20rpx;
  font-weight: 720;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.room-mini-btn::after { border: 0; }
.room-mini-btn.is-paused {
  border-color: rgba(245, 158, 11, 0.48);
  background: rgba(245, 158, 11, 0.16);
  color: #b45309;
}
.sheet-flag-dot {
  position: absolute;
  top: 6rpx;
  right: 6rpx;
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: #f59e0b;
}
.room-submit-pill {
  margin: 0;
  padding: 0 20rpx;
  height: 56rpx;
  border-radius: 999rpx;
  border: 0;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  font-size: 21rpx;
  font-weight: 760;
}
.room-submit-pill::after { border: 0; }

/* 6 题型快捷切换条 */
.section-strip {
  display: flex;
  align-items: center;
  gap: 8rpx;
  overflow-x: auto;
  padding-bottom: 2rpx;
}
.sec-pill {
  flex: 1 0 auto;
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
  font-size: 21rpx;
  font-weight: 700;
  white-space: nowrap;
}
.sec-pill::after { border: 0; }
.sec-pill.is-active {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
  box-shadow: 0 6rpx 14rpx -6rpx var(--glow);
}
.sec-pill.is-complete:not(.is-active) {
  border-color: rgba(16, 185, 129, 0.44);
  color: #047857;
}
.sec-pill-prog { font-size: 18rpx; opacity: .88; font-variant-numeric: tabular-nums; }

/* 暂停遮罩 */
.pause-curtain {
  padding: 64rpx 36rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 18rpx;
}
.pause-icon {
  width: 92rpx;
  height: 92rpx;
  border-radius: 28rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
}
.pause-title { font-size: 34rpx; font-weight: 760; color: var(--text); }
.pause-desc { max-width: 520rpx; font-size: 23rpx; line-height: 1.55; color: var(--text-secondary); }
.pause-btn { margin: 8rpx 0 0; min-height: 82rpx; padding: 0 42rpx; font-size: 25rpx; }

/* 考场正文布局 */
.room-body { display: flex; flex-direction: column; gap: 16rpx; }

.section-banner {
  padding: 18rpx 22rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  flex-wrap: wrap;
}
.sb-title { font-size: 27rpx; font-weight: 760; color: var(--text); }
.sb-sub { margin-top: 4rpx; font-size: 20rpx; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.sb-tools { display: flex; align-items: center; gap: 10rpx; flex-wrap: wrap; }
.tool-pill {
  margin: 0;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 20rpx;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
}
.tool-pill::after { border: 0; }
.tool-pill.is-on {
  border-color: rgba(245, 158, 11, 0.54);
  background: rgba(245, 158, 11, 0.22);
  color: #b45309;
}
.strict-note { font-size: 19rpx; color: var(--danger); font-weight: 700; }
.practice-note { font-size: 19rpx; color: var(--success); font-weight: 700; }

.reading-wrap { display: flex; flex-direction: column; gap: 14rpx; }
.reading-subtabs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10rpx; }
.subtab-btn {
  margin: 0;
  padding: 12rpx 10rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 22rpx;
  font-weight: 720;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
}
.subtab-btn::after { border: 0; }
.subtab-btn.is-active {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
}
.subtab-count { font-size: 18rpx; opacity: .82; font-variant-numeric: tabular-nums; }

.exam-split {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}

.passage-pane {
  padding: 24rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.pane-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12rpx; }
.pane-title { flex: 1; font-size: 29rpx; font-weight: 760; color: var(--text); line-height: 1.38; }
.pane-tag {
  flex: 0 0 auto;
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 720;
}
.pane-directions {
  padding: 14rpx 16rpx;
  border-radius: 16rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  font-size: 22rpx;
  line-height: 1.55;
  color: var(--text-secondary);
}
.pane-directions.is-pre { white-space: pre-wrap; color: var(--text); }

.pane-paragraphs { display: flex; flex-direction: column; gap: 18rpx; }
.para-block { font-size: 26rpx; line-height: 1.78; color: var(--text); }
.para-index {
  display: inline-block;
  margin-right: 10rpx;
  padding: 1rpx 10rpx;
  border-radius: 8rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 760;
  font-family: sans-serif;
  vertical-align: middle;
}
.sent-span { transition: background-color 140ms ease; border-radius: 6rpx; }
.sent-span.is-hl-cursor { cursor: pointer; }
.sent-span.is-hl,
.para-text.is-hl {
  background: rgba(250, 204, 21, 0.34);
  padding: 2rpx 4rpx;
  border-radius: 6rpx;
}

.inline-blank {
  display: inline-flex;
  align-items: center;
  margin: 0 6rpx;
  padding: 2rpx 12rpx;
  border-radius: 10rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.44);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 22rpx;
  font-weight: 740;
  line-height: 1.35;
  vertical-align: baseline;
}
.inline-blank::after { border: 0; }
.inline-blank.is-answered {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}
.inline-blank.is-focused {
  box-shadow: 0 0 0 3rpx rgba(var(--accent-rgb), 0.34);
}
.inline-blank.is-flagged {
  border-color: #f59e0b;
}

/* 新题型选项池 */
.bank-box {
  padding: 16rpx 18rpx;
  border-radius: 18rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.bank-title { font-size: 21rpx; font-weight: 740; color: var(--accent-ink); }
.bank-row {
  display: flex;
  align-items: baseline;
  gap: 10rpx;
  padding: 6rpx 10rpx;
  border-radius: 12rpx;
}
.bank-row.is-used { opacity: 0.56; }
.bank-key {
  width: 34rpx;
  height: 34rpx;
  border-radius: 10rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 760;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
}
.bank-text { flex: 1; font-size: 23rpx; line-height: 1.5; color: var(--text); }
.bank-used-tag { font-size: 18rpx; color: var(--text-secondary); flex: 0 0 auto; }

/* 题目列表 */
.questions-pane { display: flex; flex-direction: column; gap: 14rpx; }
.q-card { padding: 20rpx 22rpx; display: flex; flex-direction: column; gap: 12rpx; }
.q-card.is-focused {
  border-color: var(--accent);
  box-shadow: 0 0 0 2rpx rgba(var(--accent-rgb), 0.28);
}
.q-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; }
.q-num { font-size: 22rpx; font-weight: 760; color: var(--accent-ink); }
.flag-btn {
  margin: 0;
  padding: 5rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 700;
}
.flag-btn::after { border: 0; }
.flag-btn.is-flagged {
  border-color: rgba(245, 158, 11, 0.56);
  background: rgba(245, 158, 11, 0.18);
  color: #b45309;
}

.q-stem { font-size: 25rpx; font-weight: 660; line-height: 1.55; color: var(--text); }
.q-stem-sub { font-size: 21rpx; font-weight: 500; color: var(--text-secondary); }

.opt-grid { display: flex; flex-direction: column; gap: 10rpx; }
.opt-grid.is-two-col { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10rpx; }
.opt-btn {
  margin: 0;
  padding: 14rpx 16rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  text-align: left;
  display: flex;
  align-items: flex-start;
  gap: 12rpx;
  transition: transform 0.12s ease;
}
.opt-btn::after { border: 0; }
.opt-btn:active { transform: scale(0.985); }
.opt-btn.is-picked {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.16);
}
.opt-letter {
  width: 36rpx;
  height: 36rpx;
  border-radius: 11rpx;
  background: var(--surface);
  border: 1rpx solid var(--line);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 760;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
}
.opt-btn.is-picked .opt-letter {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}
.opt-text { flex: 1; font-size: 23rpx; line-height: 1.48; color: var(--text); }

.ag-row { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8rpx; }
.ag-btn {
  margin: 0;
  padding: 0;
  height: 62rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 23rpx;
  font-weight: 760;
}
.ag-btn::after { border: 0; }
.ag-btn.is-picked {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}
.ag-btn.is-used-elsewhere { opacity: 0.45; }
.nt-picked-preview { font-size: 21rpx; color: var(--text-secondary); line-height: 1.45; }

/* 主观题作答区 */
.subjective-wrap { display: flex; flex-direction: column; gap: 16rpx; }
.req-box {
  padding: 14rpx 16rpx;
  border-radius: 16rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.req-head { font-size: 21rpx; font-weight: 740; color: var(--accent-ink); }
.req-item { font-size: 21rpx; line-height: 1.5; color: var(--text-secondary); }

.editor-card { padding: 22rpx; display: flex; flex-direction: column; gap: 12rpx; }
.editor-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; flex-wrap: wrap; }
.editor-title { font-size: 26rpx; font-weight: 760; color: var(--text); }
.editor-stat {
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  font-size: 20rpx;
  font-weight: 720;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}
.editor-stat.is-ok { background: rgba(16, 185, 129, 0.14); border-color: rgba(16, 185, 129, 0.36); color: #047857; }
.editor-stat.is-warn { background: rgba(245, 158, 11, 0.15); border-color: rgba(245, 158, 11, 0.40); color: #b45309; }

.editor-textarea {
  width: 100%;
  min-height: 320rpx;
  padding: 18rpx;
  box-sizing: border-box;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 25rpx;
  line-height: 1.72;
}
.editor-textarea.is-tall { min-height: 400rpx; }
.editor-foot { display: flex; justify-content: space-between; align-items: center; }
.editor-save-tip { font-size: 20rpx; color: var(--text-secondary); }

.room-bottom-nav {
  display: grid;
  grid-template-columns: 1fr 1.1fr 1fr;
  gap: 12rpx;
  margin-top: 8rpx;
}
.bnav-btn { margin: 0; min-height: 76rpx; font-size: 22rpx; padding: 0 12rpx; }
</style>

<style>
html.is-wide .exam-room .exam-split {
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
  gap: 22rpx;
  align-items: start;
}
html.is-wide .exam-room .passage-pane {
  position: sticky;
  top: 196rpx;
  max-height: calc(100vh - 220rpx);
  overflow-y: auto;
}
html[data-theme="dark"] .exam-room .sent-span.is-hl,
html.has-photo.photo-dark .exam-room .sent-span.is-hl,
html[data-theme="dark"] .exam-room .para-text.is-hl,
html.has-photo.photo-dark .exam-room .para-text.is-hl {
  background: rgba(250, 204, 21, 0.28);
  color: #fef9c3;
}
html[data-theme="dark"] .exam-room .tool-pill.is-on,
html.has-photo.photo-dark .exam-room .tool-pill.is-on,
html[data-theme="dark"] .exam-room .flag-btn.is-flagged,
html.has-photo.photo-dark .exam-room .flag-btn.is-flagged,
html[data-theme="dark"] .exam-room .editor-stat.is-warn,
html.has-photo.photo-dark .exam-room .editor-stat.is-warn {
  color: #fde68a;
}
html[data-theme="dark"] .exam-room .editor-stat.is-ok,
html.has-photo.photo-dark .exam-room .editor-stat.is-ok,
html[data-theme="dark"] .exam-room .sec-pill.is-complete:not(.is-active),
html.has-photo.photo-dark .exam-room .sec-pill.is-complete:not(.is-active) {
  color: #6ee7b7;
}
html.glass-off .exam-room .room-header,
html.glass-off .exam-room .section-banner,
html.glass-off .exam-room .passage-pane,
html.glass-off .exam-room .q-card,
html.glass-off .exam-room .editor-card {
  background: var(--surface-strong);
}
</style>
