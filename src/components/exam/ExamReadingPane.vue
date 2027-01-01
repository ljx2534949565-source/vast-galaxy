<template>
  <view class="exam-passage-pane">
    <view class="exam-passage-head glass-card">
      <view class="exam-passage-title-row">
        <text class="exam-passage-title serif">{{ passage.title }}</text>
        <button
          class="exam-star-btn"
          :class="{ 'is-fav': passage.favorite }"
          :aria-pressed="passage.favorite"
          :aria-label="passage.favorite ? '取消收藏文章' : '收藏文章'"
          @click="emit('toggle-favorite', passage.id)"
        >
          <svg
            class="exam-svg"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            :fill="passage.favorite ? 'currentColor' : 'none'"
            stroke="currentColor"
            stroke-width="1.9"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
          </svg>
        </button>
      </view>

      <view class="exam-meta-pills">
        <text class="exam-meta-pill is-accent">{{ passage.topic }}</text>
        <text class="exam-meta-pill">{{ passage.structure }}</text>
        <text class="exam-meta-pill">{{ passage.wordCount }} 词</text>
        <text v-if="passage.embeddedWords.length > 0" class="exam-meta-pill">
          埋词 {{ passage.embeddedWords.length }}
        </text>
        <text
          v-if="passage.submitted"
          class="exam-meta-pill"
          :class="scoreToneClass(passage.score, totalScoreOf(passage))"
        >
          {{ passage.score }} / {{ totalScoreOf(passage) }} 分
        </text>
      </view>

      <!-- 精读开关栏 -->
      <view class="exam-tool-strip">
        <button
          class="exam-switch-chip"
          :class="{ on: showHighlights }"
          :aria-pressed="showHighlights"
          @click="emit('update:showHighlights', !showHighlights)"
        >
          <text class="exam-switch-dot is-highlight" aria-hidden="true" />
          <text>{{ showHighlights ? '精读高亮：开' : '精读高亮：关' }}</text>
        </button>
        <button
          class="exam-switch-chip"
          :class="{ on: showTranslations }"
          :aria-pressed="showTranslations"
          @click="emit('update:showTranslations', !showTranslations)"
        >
          <text class="exam-switch-dot is-trans" aria-hidden="true" />
          <text>{{ showTranslations ? '逐段精译：开' : '逐段精译：关' }}</text>
        </button>
      </view>

      <!-- 高亮图例（仅开启精读高亮时展示） -->
      <view v-if="showHighlights" class="exam-legend">
        <view class="exam-legend-item">
          <text class="exam-legend-swatch is-nemesis" />
          <text>宿敌词</text>
        </view>
        <view class="exam-legend-item">
          <text class="exam-legend-swatch is-rare" />
          <text>熟词僻义</text>
        </view>
        <view class="exam-legend-item">
          <text class="exam-legend-swatch is-embedded" />
          <text>埋入目标</text>
        </view>
        <view class="exam-legend-item">
          <text class="exam-legend-swatch is-core" />
          <text>核心词</text>
        </view>
        <view v-if="activeEvidenceParagraph >= 0" class="exam-legend-item">
          <text class="exam-legend-swatch is-evidence" />
          <text>证据句</text>
        </view>
      </view>
    </view>

    <!-- 正文段落列表（零 v-html 纯 token 渲染；完形填空自动渲染可点击内联空位） -->
    <view class="exam-article glass-card">
      <view class="exam-article-tip">
        <text>
          {{ passage.examType === 'cloze'
            ? '点击正文空位定位选项，或点击任意英文词查释义定位课次'
            : '点击正文任意英文词即可查释义、定位课次与收藏记笔记' }}
        </text>
      </view>
      <view
        v-for="(paraTokens, pIdx) in tokenizedParagraphs"
        :id="`exam-para-${pIdx}`"
        :key="`${passage.id}_p_${pIdx}`"
        class="exam-para-block"
        :class="{ 'is-evidence-para': activeEvidenceParagraph === pIdx }"
      >
        <view class="exam-para-line">
          <text class="exam-para-index">P{{ pIdx + 1 }}</text>
          <view class="exam-para-text serif"><template
              v-for="(tok, tIdx) in paraTokens"
              :key="tIdx"
            ><text
                v-if="tok.isBlank"
                class="exam-cloze-blank"
                :class="clozeBlankClasses(tok)"
                @click.stop="emit('click-cloze-blank', tok)"
              >{{ clozeBlankLabel(tok) }}</text><text
                v-else
                class="exam-token"
                :class="buildTokenClasses(tok)"
                @click="emit('click-token', tok)"
              >{{ tok.text }}</text></template></view>
        </view>
        <view
          v-if="showTranslations && passage.translations[pIdx]"
          class="exam-trans-box"
        >
          <text class="exam-trans-tag">译</text>
          <text class="exam-trans-text">{{ passage.translations[pIdx] }}</text>
        </view>
      </view>
    </view>

    <!-- 新题型 Part B：7 项选项池 [A]–[G] -->
    <view
      v-if="passage.examType === 'new_type' && passage.optionBank && passage.optionBank.length"
      class="exam-bank-card glass-card"
    >
      <view class="exam-bank-head">
        <text class="exam-bank-title">
          {{ passage.newTypeSubtype === 'matching' ? '观点匹配池（A–G）' : '小标题选项池（A–G）' }}
        </text>
        <text class="exam-bank-sub">已使用 {{ usedBankKeys.size }} / {{ passage.questions.length }}</text>
      </view>
      <view class="exam-bank-list">
        <view
          v-for="(item, bIdx) in passage.optionBank"
          :key="item.key"
          class="exam-bank-item"
          :class="{ 'is-used': usedBankKeys.has(bIdx) }"
        >
          <text class="exam-bank-key">{{ item.key }}</text>
          <view class="exam-bank-body">
            <text class="exam-bank-text serif">{{ item.text }}</text>
            <text
              v-if="(passage.submitted || showTranslations) && item.translation"
              class="exam-bank-zh"
            >{{ item.translation }}</text>
          </view>
          <text v-if="usedBankKeys.has(bIdx)" class="exam-bank-used-tag">已用</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import type { ClozeToken } from '@/utils/examPlugins/cloze';
import type { ReadingPassageRecord } from '@/utils/examStudio';
import { buildTokenClasses, scoreToneClass, totalScoreOf } from './examFormatters';

const props = defineProps<{
  passage: ReadingPassageRecord;
  tokenizedParagraphs: ClozeToken[][];
  showHighlights: boolean;
  showTranslations: boolean;
  activeEvidenceParagraph: number;
  focusedQuestionId: string;
  usedBankKeys: Set<number>;
}>();

const emit = defineEmits<{
  'toggle-favorite': [passageId: string];
  'update:showHighlights': [value: boolean];
  'update:showTranslations': [value: boolean];
  'click-token': [tok: ClozeToken];
  'click-cloze-blank': [tok: ClozeToken];
}>();

function clozeBlankLabel(tok: ClozeToken): string {
  const num = tok.blankNumber ?? 1;
  const idx = tok.questionIndex ?? num - 1;
  const q = props.passage.questions[idx];
  const picked = typeof props.passage.userAnswers[idx] === 'number' ? props.passage.userAnswers[idx] : null;
  if (q && picked !== null && q.options[picked]) {
    return `${num}. ${q.options[picked]}`;
  }
  return `[${num}]`;
}

function clozeBlankClasses(tok: ClozeToken): Record<string, boolean> {
  const idx = tok.questionIndex ?? ((tok.blankNumber ?? 1) - 1);
  const q = props.passage.questions[idx];
  const picked = typeof props.passage.userAnswers[idx] === 'number' ? props.passage.userAnswers[idx] : null;
  return {
    'is-filled': picked !== null,
    'is-active': Boolean(q && props.focusedQuestionId === q.id),
    'is-correct': Boolean(props.passage.submitted && q && picked === q.answer),
    'is-wrong': Boolean(props.passage.submitted && q && picked !== q.answer)
  };
}
</script>

<style scoped>
.exam-passage-pane {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  min-width: 0;
}

.exam-passage-head {
  padding: 22rpx 24rpx;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}
.exam-passage-title-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14rpx;
}
.exam-passage-title {
  flex: 1;
  min-width: 0;
  font-size: 36rpx;
  font-weight: 760;
  line-height: 1.28;
  color: var(--text);
  overflow-wrap: anywhere;
}

.exam-star-btn {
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
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.exam-star-btn::after { border: 0; }
.exam-star-btn:active { transform: scale(0.94); }
.exam-star-btn.is-fav {
  border-color: rgba(217, 142, 20, 0.44);
  background: rgba(245, 179, 54, 0.16);
  color: #b77822;
}
.exam-svg {
  display: block;
}

.exam-meta-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx;
}
.exam-meta-pill {
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 660;
  line-height: 1.3;
}
.exam-meta-pill.is-accent {
  border-color: rgba(var(--accent-rgb), 0.32);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
}
.exam-meta-pill.is-correct {
  border-color: rgba(22, 136, 95, 0.32);
  background: rgba(22, 136, 95, 0.12);
  color: var(--success);
}
.exam-meta-pill.is-wrong {
  border-color: rgba(215, 76, 100, 0.32);
  background: rgba(215, 76, 100, 0.12);
  color: var(--danger);
}
.exam-meta-pill.is-gold {
  border-color: rgba(217, 142, 20, 0.36);
  background: rgba(245, 179, 54, 0.14);
  color: #a86406;
}

.exam-tool-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 10rpx;
}
.exam-switch-chip {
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
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.exam-switch-chip::after { border: 0; }
.exam-switch-chip:active { transform: scale(0.95); }
.exam-switch-chip.on {
  border-color: rgba(var(--accent-rgb), 0.42);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
}
.exam-switch-dot {
  width: 12rpx;
  height: 12rpx;
  border-radius: 999rpx;
  background: var(--text-secondary);
}
.exam-switch-chip.on .exam-switch-dot.is-highlight {
  background: var(--warning);
}
.exam-switch-chip.on .exam-switch-dot.is-trans {
  background: var(--accent);
}

.exam-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 14rpx;
  padding-top: 6rpx;
  border-top: 1rpx solid var(--line);
}
.exam-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  font-size: 19rpx;
  color: var(--text-secondary);
}
.exam-legend-swatch {
  width: 18rpx;
  height: 6rpx;
  border-radius: 4rpx;
}
.exam-legend-swatch.is-nemesis { background: var(--danger); }
.exam-legend-swatch.is-rare { background: #d98e14; }
.exam-legend-swatch.is-embedded { background: var(--accent); }
.exam-legend-swatch.is-core { background: rgba(var(--accent-rgb), 0.42); }
.exam-legend-swatch.is-evidence {
  height: 12rpx;
  background: rgba(245, 179, 54, 0.36);
  border: 1rpx solid rgba(217, 142, 20, 0.5);
}

.exam-article {
  padding: 22rpx 24rpx 28rpx;
  display: flex;
  flex-direction: column;
  gap: 22rpx;
}
.exam-article-tip {
  font-size: 20rpx;
  color: var(--text-secondary);
  padding-bottom: 10rpx;
  border-bottom: 1rpx dashed var(--line);
}
.exam-para-block {
  display: flex;
  flex-direction: column;
  gap: 12rpx;
  padding: 10rpx 12rpx;
  margin: -10rpx -12rpx;
  border-radius: 18rpx;
  border: 1rpx solid transparent;
  scroll-margin-top: 120rpx;
}
.exam-para-block.is-evidence-para {
  background: rgba(245, 179, 54, 0.08);
  border-color: rgba(217, 142, 20, 0.30);
}
.exam-para-line {
  display: block;
  line-height: 1.88;
}
.exam-para-index {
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
.exam-para-text {
  display: inline;
  font-size: 29rpx;
  color: var(--text);
  overflow-wrap: break-word;
}
.exam-token.is-word {
  cursor: pointer;
  border-radius: 5rpx;
  padding: 0 1rpx;
}
.exam-token.is-word:active {
  background: rgba(var(--accent-rgb), 0.22);
}
.exam-token.is-core {
  border-bottom: 2rpx solid rgba(var(--accent-rgb), 0.28);
}
.exam-token.is-embedded {
  background: rgba(var(--accent-rgb), 0.12);
  border-bottom: 2rpx solid rgba(var(--accent-rgb), 0.72);
  color: var(--accent-ink);
}
.exam-token.is-rare {
  background: rgba(245, 179, 54, 0.14);
  border-bottom: 3rpx dashed #d98e14;
}
.exam-token.is-nemesis {
  background: rgba(215, 76, 100, 0.14);
  border-bottom: 3rpx solid var(--danger);
  color: var(--danger);
}
.exam-token.is-evidence {
  background: rgba(245, 179, 54, 0.26);
  border-radius: 4rpx;
}
.exam-token.is-evidence.is-nemesis {
  background: rgba(215, 76, 100, 0.22);
}
.exam-trans-box {
  display: flex;
  align-items: flex-start;
  gap: 10rpx;
  padding: 12rpx 16rpx;
  border-radius: 14rpx;
  background: var(--surface-soft);
  border-left: 5rpx solid var(--accent);
}
.exam-trans-tag {
  flex: 0 0 auto;
  padding: 1rpx 8rpx;
  border-radius: 7rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 740;
  margin-top: 3rpx;
}
.exam-trans-text {
  flex: 1;
  min-width: 0;
  font-size: 23rpx;
  line-height: 1.65;
  color: var(--text-secondary);
}

.exam-cloze-blank {
  display: inline-block;
  margin: 0 6rpx;
  padding: 2rpx 14rpx;
  border-radius: 10rpx;
  border: 1rpx dashed rgba(var(--accent-rgb), 0.55);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-ink);
  font-size: 24rpx;
  font-weight: 720;
  line-height: 1.4;
  vertical-align: baseline;
}
.exam-cloze-blank.is-filled {
  border-style: solid;
  background: rgba(var(--accent-rgb), 0.16);
}
.exam-cloze-blank.is-active {
  border-color: var(--accent);
  box-shadow: 0 0 0 3rpx rgba(var(--accent-rgb), 0.22);
}
.exam-cloze-blank.is-correct {
  border-color: rgba(22, 136, 95, 0.72);
  background: rgba(22, 136, 95, 0.14);
  color: var(--success);
}
.exam-cloze-blank.is-wrong {
  border-color: rgba(215, 76, 100, 0.72);
  background: rgba(215, 76, 100, 0.14);
  color: var(--danger);
}

.exam-bank-card {
  margin-top: 18rpx;
  padding: 20rpx 22rpx;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.exam-bank-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}
.exam-bank-title {
  font-size: 26rpx;
  font-weight: 760;
  color: var(--text);
}
.exam-bank-sub {
  font-size: 20rpx;
  color: var(--text-secondary);
}
.exam-bank-list {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.exam-bank-item {
  display: flex;
  align-items: flex-start;
  gap: 12rpx;
  padding: 12rpx 14rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.exam-bank-item.is-used {
  opacity: 0.74;
  border-color: rgba(var(--accent-rgb), 0.34);
}
.exam-bank-key {
  flex: 0 0 auto;
  width: 38rpx;
  height: 38rpx;
  border-radius: 10rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 22rpx;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
}
.exam-bank-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.exam-bank-text {
  font-size: 23rpx;
  line-height: 1.48;
  color: var(--text);
}
.exam-bank-zh {
  font-size: 20rpx;
  line-height: 1.44;
  color: var(--text-secondary);
}
.exam-bank-used-tag {
  flex: 0 0 auto;
  font-size: 18rpx;
  font-weight: 720;
  color: var(--accent-ink);
}

@media (prefers-reduced-motion: reduce) {
  .exam-star-btn,
  .exam-switch-chip {
    transition: none;
  }
}
</style>

<style>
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
html[data-theme="dark"] .exam-page .exam-meta-pill.is-gold,
html[data-theme="dark"] .exam-page .exam-star-btn.is-fav,
html.has-photo.photo-dark .exam-page .exam-meta-pill.is-gold,
html.has-photo.photo-dark .exam-page .exam-star-btn.is-fav {
  color: #f4c977;
  border-color: rgba(239, 189, 107, 0.38);
  background: rgba(239, 189, 107, 0.14);
}
html.glass-off .exam-page .exam-article,
html.glass-off .exam-page .exam-passage-head {
  background: var(--surface);
  border-color: var(--line);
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
</style>
