<template>
  <view class="exam-questions-pane">
    <!-- 作答进度 / 交卷得分条 -->
    <view class="exam-score-bar glass-card">
      <template v-if="retryWrongMode">
        <view class="exam-score-top">
          <view class="exam-score-copy">
            <text class="exam-score-title">只重做错题模式</text>
            <text class="exam-score-sub">
              待攻克 {{ retryQuestionsCount }} 题 · 已选 {{ retryAnsweredCount }} / {{ retryQuestionsCount }}（答对自动移出错题本）
            </text>
          </view>
          <button class="exam-mini-btn" @click="emit('exit-retry')">
            <text>退出重做</text>
          </button>
        </view>
      </template>

      <template v-else-if="passage.submitted">
        <view class="exam-score-top">
          <view class="exam-score-main">
            <text class="exam-score-num serif">{{ passage.score }}</text>
            <text class="exam-score-denom">/ {{ totalScoreOf(passage) }} 分</text>
          </view>
          <view class="exam-score-meta">
            <text class="exam-score-pill is-correct">对 {{ passageCorrectCount }} 题</text>
            <text
              class="exam-score-pill"
              :class="passage.wrongQuestionIds.length > 0 ? 'is-wrong' : 'is-correct'"
            >
              {{ passage.wrongQuestionIds.length > 0 ? `未攻克错题 ${passage.wrongQuestionIds.length}` : '已全部攻克' }}
            </text>
          </view>
        </view>
        <view class="exam-progress-track" aria-hidden="true">
          <view
            class="exam-progress-fill"
            :style="{ transform: `scaleX(${scoreRatio})` }"
          />
        </view>
        <view v-if="passage.wrongQuestionIds.length > 0" class="exam-score-actions">
          <button class="exam-retry-btn" @click="emit('enter-retry')">
            <AppIcon name="reset" :size="15" />
            <text>只重做错题（{{ passage.wrongQuestionIds.length }}）</text>
          </button>
        </view>
      </template>

      <template v-else>
        <view class="exam-score-top">
          <view class="exam-score-copy">
            <text class="exam-score-title">答题卡（每题 {{ questionScoreOf(passage) }} 分，共 {{ totalScoreOf(passage) }} 分）</text>
            <text class="exam-score-sub">
              已作答 {{ answeredCount }} / {{ passage.questions.length }} 题
            </text>
          </view>
          <text class="exam-progress-badge">{{ answeredCount }}/{{ passage.questions.length }}</text>
        </view>
        <view class="exam-progress-track" aria-hidden="true">
          <view
            class="exam-progress-fill is-accent"
            :style="{ transform: `scaleX(${answeredRatio})` }"
          />
        </view>
      </template>
    </view>

    <!-- 题目卡片列表 -->
    <view class="exam-q-list">
      <view
        v-for="q in displayedQuestions"
        :id="`exam-q-${q.id}`"
        :key="q.id"
        class="exam-q-card glass-card"
        :class="{
          'is-focused': focusedQuestionId === q.id,
          'is-q-wrong': passage.submitted && !retryWrongMode && isQuestionWrong(q),
          'is-q-right': passage.submitted && !retryWrongMode && !isQuestionWrong(q)
        }"
        @click="emit('focus-question', q)"
      >
        <view class="exam-q-head">
          <view class="exam-q-tags">
            <text class="exam-q-num">Q{{ q.index + 1 }}</text>
            <text class="exam-q-type">{{ questionTypeLabel(q.type) }}</text>
            <text
              v-if="passage.submitted && !retryWrongMode"
              class="exam-q-status"
              :class="isQuestionWrong(q) ? 'is-wrong' : 'is-correct'"
            >{{ isQuestionWrong(q) ? '待攻克' : `答对 +${questionScoreOf(passage)}` }}</text>
          </view>
          <button
            class="exam-star-btn is-small"
            :class="{ 'is-fav': isQuestionFavorited(q.id) }"
            :aria-pressed="isQuestionFavorited(q.id)"
            :aria-label="isQuestionFavorited(q.id) ? '取消收藏此题' : '收藏此题'"
            @click.stop="emit('toggle-question-fav', passage.id, q.id)"
          >
            <svg
              class="exam-svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              :fill="isQuestionFavorited(q.id) ? 'currentColor' : 'none'"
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

        <text class="exam-q-stem serif">{{ q.stem }}</text>

        <view v-if="passage.examType === 'new_type'" class="exam-newtype-grid">
          <button
            v-for="(opt, oIdx) in q.options"
            :key="oIdx"
            class="exam-newtype-btn"
            :class="optionClasses(q, oIdx)"
            @click.stop="emit('pick-option', q, oIdx)"
          >
            <text class="exam-newtype-letter">{{ EXAM_LETTERS[oIdx] }}</text>
          </button>
        </view>
        <view v-else class="exam-opt-list">
          <button
            v-for="(opt, oIdx) in q.options"
            :key="oIdx"
            class="exam-opt-btn"
            :class="optionClasses(q, oIdx)"
            @click.stop="emit('pick-option', q, oIdx)"
          >
            <text class="exam-opt-letter">{{ EXAM_LETTERS[oIdx] }}</text>
            <text class="exam-opt-text">{{ opt }}</text>
            <AppIcon
              v-if="showAnswerMarks && oIdx === q.answer"
              class="exam-opt-mark"
              name="check"
              :size="16"
            />
            <AppIcon
              v-else-if="showAnswerMarks && currentAnswerOf(q) === oIdx && oIdx !== q.answer"
              class="exam-opt-mark"
              name="close"
              :size="16"
            />
          </button>
        </view>

        <!-- 交卷后解析与证据定位 -->
        <view v-if="passage.submitted && !retryWrongMode" class="exam-explain-box">
          <view class="exam-explain-head">
            <text class="exam-explain-ans">正确答案：{{ EXAM_LETTERS[q.answer] }}</text>
            <text v-if="currentAnswerOf(q) !== null" class="exam-explain-user">
              你的选择：{{ EXAM_LETTERS[currentAnswerOf(q)!] }}
            </text>
            <text v-else class="exam-explain-user is-miss">未作答</text>
          </view>

          <!-- 题干与选项逐项中文译文（兼容旧篇章与 4–7 项新题型） -->
          <view
            v-if="q.questionTranslation || (q.optionTranslations && q.optionTranslations.length === q.options.length)"
            class="exam-q-trans-block"
          >
            <view v-if="q.questionTranslation" class="exam-q-trans-stem">
              <text class="exam-q-trans-tag">题干译文</text>
              <text class="exam-q-trans-stem-text">{{ q.questionTranslation }}</text>
            </view>
            <view
              v-if="q.optionTranslations && q.optionTranslations.length === q.options.length"
              class="exam-q-trans-opts"
            >
              <view
                v-for="(optZh, oIdx) in q.optionTranslations"
                :key="oIdx"
                class="exam-q-trans-opt"
                :class="{
                  'is-ans': oIdx === q.answer,
                  'is-picked-wrong': currentAnswerOf(q) === oIdx && oIdx !== q.answer
                }"
              >
                <text class="exam-q-trans-letter">{{ EXAM_LETTERS[oIdx] }}.</text>
                <text class="exam-q-trans-opt-text">{{ optZh }}</text>
                <text v-if="oIdx === q.answer" class="exam-q-trans-ans-tag">正解</text>
              </view>
            </view>
          </view>

          <text class="exam-explain-text">{{ q.explanation || '暂无中文解析。' }}</text>
          <view class="exam-explain-actions">
            <button
              class="exam-locate-btn"
              @click.stop="emit('locate-evidence', q)"
            >
              <AppIcon name="target" :size="13" />
              <text>定位原文第 {{ q.evidenceParagraph + 1 }} 段</text>
            </button>
            <button
              class="exam-ask-btn"
              @click.stop="emit('ask-ai', q)"
            >
              <AppIcon name="sparkles" :size="13" />
              <text>问 AI 精讲</text>
            </button>
          </view>
        </view>
      </view>
    </view>

    <!-- 交卷 / 错题重做提交按钮 -->
    <view class="exam-submit-wrap">
      <button
        v-if="retryWrongMode"
        class="primary-button exam-submit-btn"
        :disabled="retryAnsweredCount === 0"
        @click="emit('submit-retry')"
      >
        <AppIcon name="check" :size="18" />
        <text>提交错题重做（{{ retryAnsweredCount }}/{{ retryQuestionsCount }}）</text>
      </button>
      <button
        v-else-if="!passage.submitted"
        class="primary-button exam-submit-btn"
        @click="emit('submit-passage')"
      >
        <AppIcon name="check" :size="18" />
        <text>
          {{ answeredCount === passage.questions.length ? `交卷评分（${totalScoreOf(passage)}分制）` : `交卷评分（已答 ${answeredCount}/${passage.questions.length}）` }}
        </text>
      </button>
    </view>
  </view>
</template>

<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue';
import type { ReadingPassageRecord, ReadingQuestion } from '@/utils/examStudio';
import {
  EXAM_LETTERS,
  questionScoreOf,
  questionTypeLabel,
  totalScoreOf
} from './examFormatters';

const props = defineProps<{
  passage: ReadingPassageRecord;
  retryWrongMode: boolean;
  retryQuestionsCount: number;
  retryAnsweredCount: number;
  passageCorrectCount: number;
  scoreRatio: number;
  answeredCount: number;
  answeredRatio: number;
  displayedQuestions: ReadingQuestion[];
  focusedQuestionId: string;
  showAnswerMarks: boolean;
  currentAnswerOf: (q: ReadingQuestion) => number | null;
}>();

const emit = defineEmits<{
  'enter-retry': [];
  'exit-retry': [];
  'focus-question': [q: ReadingQuestion];
  'toggle-question-fav': [passageId: string, qid: string];
  'pick-option': [q: ReadingQuestion, oIdx: number];
  'locate-evidence': [q: ReadingQuestion];
  'ask-ai': [q: ReadingQuestion];
  'submit-retry': [];
  'submit-passage': [];
}>();

function isQuestionWrong(q: ReadingQuestion): boolean {
  return props.passage.wrongQuestionIds.includes(q.id);
}

function isQuestionFavorited(qid: string): boolean {
  return props.passage.favoriteQuestionIds.includes(qid);
}

function optionClasses(q: ReadingQuestion, oIdx: number): Record<string, boolean> {
  const picked = props.currentAnswerOf(q);
  const revealed = props.showAnswerMarks;
  return {
    'is-selected': !revealed && picked === oIdx,
    'is-correct-opt': revealed && oIdx === q.answer,
    'is-wrong-opt': revealed && picked === oIdx && oIdx !== q.answer,
    'is-dimmed': revealed && oIdx !== q.answer && picked !== oIdx
  };
}
</script>

<style scoped>
.exam-questions-pane {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  min-width: 0;
}

.exam-score-bar {
  padding: 18rpx 22rpx;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.exam-score-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  flex-wrap: wrap;
}
.exam-score-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.exam-score-title {
  font-size: 25rpx;
  font-weight: 740;
  color: var(--text);
}
.exam-score-sub {
  font-size: 21rpx;
  color: var(--text-secondary);
}
.exam-progress-badge {
  font-size: 24rpx;
  font-weight: 760;
  color: var(--accent-ink);
  font-variant-numeric: tabular-nums;
}

.exam-score-main {
  display: flex;
  align-items: baseline;
  gap: 8rpx;
}
.exam-score-num {
  font-size: 48rpx;
  font-weight: 780;
  line-height: 1;
  color: var(--accent-ink);
}
.exam-score-denom {
  font-size: 24rpx;
  font-weight: 680;
  color: var(--text-secondary);
}
.exam-score-meta {
  display: flex;
  align-items: center;
  gap: 8rpx;
  flex-wrap: wrap;
}
.exam-score-pill {
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  font-size: 20rpx;
  font-weight: 720;
}
.exam-score-pill.is-correct {
  background: rgba(22, 136, 95, 0.14);
  color: var(--success);
}
.exam-score-pill.is-wrong {
  background: rgba(215, 76, 100, 0.14);
  color: var(--danger);
}

.exam-progress-track {
  height: 10rpx;
  border-radius: 999rpx;
  background: rgba(120, 140, 170, 0.18);
  overflow: hidden;
}
.exam-progress-fill {
  height: 100%;
  width: 100%;
  border-radius: 999rpx;
  transform-origin: left center;
  background: linear-gradient(90deg, var(--accent), var(--success));
  transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}
.exam-progress-fill.is-accent {
  background: var(--accent-track);
}

.exam-score-actions {
  display: flex;
  justify-content: flex-start;
}
.exam-retry-btn {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  margin: 0;
  padding: 10rpx 22rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(215, 76, 100, 0.38);
  background: rgba(215, 76, 100, 0.12);
  color: var(--danger);
  font-size: 22rpx;
  font-weight: 720;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.exam-retry-btn::after { border: 0; }
.exam-retry-btn:active { transform: scale(0.95); }

.exam-q-list {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}

.exam-q-card {
  padding: 20rpx 22rpx;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
  border-color: var(--line);
}
.exam-q-card.is-focused {
  border-color: rgba(var(--accent-rgb), 0.48);
}
.exam-q-card.is-q-wrong {
  border-color: rgba(215, 76, 100, 0.34);
}
.exam-q-card.is-q-right {
  border-color: rgba(22, 136, 95, 0.28);
}

.exam-q-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
}
.exam-q-tags {
  display: flex;
  align-items: center;
  gap: 8rpx;
  flex-wrap: wrap;
}
.exam-q-num {
  padding: 3rpx 12rpx;
  border-radius: 10rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  font-size: 21rpx;
  font-weight: 780;
}
.exam-q-type {
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 660;
}
.exam-q-status {
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  font-size: 19rpx;
  font-weight: 720;
}
.exam-q-status.is-correct {
  background: rgba(22, 136, 95, 0.14);
  color: var(--success);
}
.exam-q-status.is-wrong {
  background: rgba(215, 76, 100, 0.14);
  color: var(--danger);
}

.exam-q-stem {
  font-size: 27rpx;
  font-weight: 680;
  line-height: 1.55;
  color: var(--text);
}

.exam-opt-list {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.exam-opt-btn {
  display: flex;
  align-items: flex-start;
  gap: 12rpx;
  width: 100%;
  margin: 0;
  padding: 15rpx 18rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  text-align: left;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.exam-opt-btn::after { border: 0; }
.exam-opt-btn:active { transform: scale(0.985); }
.exam-opt-btn.is-selected {
  border-color: rgba(var(--accent-rgb), 0.62);
  background: rgba(var(--accent-rgb), 0.14);
}
.exam-opt-btn.is-correct-opt {
  border-color: rgba(22, 136, 95, 0.56);
  background: rgba(22, 136, 95, 0.13);
}
.exam-opt-btn.is-wrong-opt {
  border-color: rgba(215, 76, 100, 0.56);
  background: rgba(215, 76, 100, 0.13);
}
.exam-opt-btn.is-dimmed {
  opacity: 0.72;
}

.exam-opt-letter {
  flex: 0 0 auto;
  width: 38rpx;
  height: 38rpx;
  border-radius: 12rpx;
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 760;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 2rpx;
}
.exam-opt-btn.is-selected .exam-opt-letter {
  background: var(--accent);
  color: var(--accent-contrast);
}
.exam-opt-btn.is-correct-opt .exam-opt-letter {
  background: var(--success);
  color: #fff;
}
.exam-opt-btn.is-wrong-opt .exam-opt-letter {
  background: var(--danger);
  color: #fff;
}

.exam-opt-text {
  flex: 1;
  min-width: 0;
  font-size: 24rpx;
  line-height: 1.5;
  color: var(--text);
  overflow-wrap: break-word;
}
.exam-opt-mark {
  flex: 0 0 auto;
  margin-top: 6rpx;
}
.exam-opt-btn.is-correct-opt .exam-opt-mark { color: var(--success); }
.exam-opt-btn.is-wrong-opt .exam-opt-mark { color: var(--danger); }

.exam-newtype-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 10rpx;
  margin-top: 8rpx;
}
.exam-newtype-btn {
  flex: 1 0 11%;
  min-width: 68rpx;
  height: 64rpx;
  margin: 0;
  padding: 0;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 24rpx;
  font-weight: 760;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.exam-newtype-btn::after { border: 0; }
.exam-newtype-btn:active { transform: scale(0.94); }
.exam-newtype-btn.is-selected {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.18);
  color: var(--accent-ink);
}
.exam-newtype-btn.is-correct-opt {
  border-color: var(--success);
  background: rgba(22, 136, 95, 0.18);
  color: var(--success);
}
.exam-newtype-btn.is-wrong-opt {
  border-color: var(--danger);
  background: rgba(215, 76, 100, 0.18);
  color: var(--danger);
}
.exam-newtype-btn.is-dimmed {
  opacity: 0.45;
}

.exam-explain-box {
  padding: 14rpx 16rpx;
  border-radius: 16rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.exam-explain-head {
  display: flex;
  align-items: center;
  gap: 16rpx;
  flex-wrap: wrap;
}
.exam-explain-ans {
  font-size: 22rpx;
  font-weight: 740;
  color: var(--success);
}
.exam-explain-user {
  font-size: 21rpx;
  color: var(--text-secondary);
}
.exam-explain-user.is-miss {
  color: var(--warning);
}

.exam-q-trans-block {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  padding: 12rpx 14rpx;
  border-radius: 14rpx;
  background: var(--surface);
  border: 1rpx solid var(--line);
}
.exam-q-trans-stem {
  display: flex;
  align-items: flex-start;
  gap: 8rpx;
}
.exam-q-trans-tag {
  flex: 0 0 auto;
  padding: 2rpx 9rpx;
  border-radius: 8rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 740;
  margin-top: 2rpx;
}
.exam-q-trans-stem-text {
  flex: 1;
  min-width: 0;
  font-size: 22rpx;
  font-weight: 660;
  line-height: 1.5;
  color: var(--text);
  word-break: break-word;
}
.exam-q-trans-opts {
  display: flex;
  flex-direction: column;
  gap: 5rpx;
  padding-top: 6rpx;
  border-top: 1rpx dashed var(--line);
}
.exam-q-trans-opt {
  display: flex;
  align-items: flex-start;
  gap: 6rpx;
  padding: 4rpx 8rpx;
  border-radius: 9rpx;
  font-size: 21rpx;
  line-height: 1.48;
  color: var(--text-secondary);
}
.exam-q-trans-opt.is-ans {
  background: rgba(22, 136, 95, 0.10);
  color: var(--text);
  font-weight: 660;
}
.exam-q-trans-opt.is-picked-wrong {
  background: rgba(215, 76, 100, 0.08);
  color: var(--danger);
}
.exam-q-trans-letter {
  flex: 0 0 auto;
  font-weight: 760;
  color: var(--text);
}
.exam-q-trans-opt.is-ans .exam-q-trans-letter {
  color: var(--success);
}
.exam-q-trans-opt.is-picked-wrong .exam-q-trans-letter {
  color: var(--danger);
}
.exam-q-trans-opt-text {
  flex: 1;
  min-width: 0;
  word-break: break-word;
}
.exam-q-trans-ans-tag {
  flex: 0 0 auto;
  padding: 1rpx 8rpx;
  border-radius: 999rpx;
  background: rgba(22, 136, 95, 0.18);
  color: var(--success);
  font-size: 17rpx;
  font-weight: 760;
  margin-top: 2rpx;
}

.exam-explain-text {
  font-size: 23rpx;
  line-height: 1.65;
  color: var(--text);
  word-break: break-word;
}
.exam-explain-actions {
  display: flex;
  align-items: center;
  gap: 10rpx;
  flex-wrap: wrap;
}

.exam-locate-btn,
.exam-ask-btn {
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
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.exam-locate-btn::after,
.exam-ask-btn::after { border: 0; }
.exam-locate-btn:active,
.exam-ask-btn:active { transform: scale(0.95); }

.exam-locate-btn {
  border-color: rgba(217, 142, 20, 0.36);
  background: rgba(245, 179, 54, 0.14);
  color: #a86406;
}
.exam-ask-btn {
  border-color: rgba(var(--accent-rgb), 0.34);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
}

.exam-submit-wrap {
  margin-top: 6rpx;
}
.exam-submit-btn {
  width: 100%;
  font-size: 26rpx;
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
.exam-star-btn.is-small {
  width: 50rpx;
  height: 50rpx;
  border-radius: 14rpx;
}
.exam-star-btn.is-fav {
  border-color: rgba(217, 142, 20, 0.44);
  background: rgba(245, 179, 54, 0.16);
  color: #b77822;
}
.exam-svg {
  display: block;
}

.exam-mini-btn {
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
.exam-mini-btn::after { border: 0; }
.exam-mini-btn:active { transform: scale(0.95); }
.exam-mini-btn.is-accent {
  border-color: rgba(var(--accent-rgb), 0.34);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
}
.exam-mini-btn.is-primary {
  border-color: transparent;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
}
.exam-mini-btn[disabled] {
  opacity: 0.5;
}

@media (prefers-reduced-motion: reduce) {
  .exam-progress-fill,
  .exam-retry-btn,
  .exam-opt-btn,
  .exam-locate-btn,
  .exam-ask-btn,
  .exam-star-btn,
  .exam-mini-btn {
    transition: none;
  }
}
</style>

<style>
html[data-theme="dark"] .exam-page .exam-locate-btn,
html[data-theme="dark"] .exam-page .exam-star-btn.is-fav,
html.has-photo.photo-dark .exam-page .exam-locate-btn,
html.has-photo.photo-dark .exam-page .exam-star-btn.is-fav {
  color: #f4c977;
  border-color: rgba(239, 189, 107, 0.38);
  background: rgba(239, 189, 107, 0.14);
}
html.glass-off .exam-page .exam-score-bar,
html.glass-off .exam-page .exam-q-card {
  background: var(--surface);
  border-color: var(--line);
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
</style>
