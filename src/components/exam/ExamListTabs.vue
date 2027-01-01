<template>
  <!-- 视图二：阅读错题 -->
  <view v-if="activeTab === 'wrong'" class="exam-list-wrap">
    <view v-if="wrongQuestions.length === 0" class="exam-empty-card glass-card">
      <view class="exam-empty-icon">
        <AppIcon name="check" :size="34" />
      </view>
      <text class="exam-empty-title">暂无未攻克真题错题</text>
      <text class="exam-empty-desc">刷完真题并交卷后，答错或漏答的题目会自动汇总到这里，随时回跳原文重做销账。</text>
      <button class="primary-button exam-empty-cta" @click="emit('switch-practice')">
        <text>返回刷一篇</text>
      </button>
    </view>

    <view v-else class="exam-card-list">
      <view
        v-for="item in wrongQuestions"
        :key="`${item.passageId}_${item.question.id}`"
        class="exam-item-card glass-card"
      >
        <view class="exam-item-head">
          <text class="exam-item-passage serif">{{ item.passageTitle }}</text>
          <text class="exam-meta-pill is-wrong">
            Q{{ item.question.index + 1 }} · {{ questionTypeLabel(item.question.type) }}
          </text>
        </view>
        <text class="exam-item-stem serif">{{ item.question.stem }}</text>
        <text v-if="item.question.questionTranslation" class="exam-item-stem-zh">
          译：{{ item.question.questionTranslation }}
        </text>
        <view
          v-if="item.question.optionTranslations && item.question.optionTranslations.length === item.question.options.length"
          class="exam-item-opts-zh"
        >
          <text
            v-for="(optZh, oIdx) in item.question.optionTranslations"
            :key="oIdx"
            class="exam-item-opt-zh"
            :class="{ 'is-ans': oIdx === item.question.answer }"
          >{{ EXAM_LETTERS[oIdx] }}. {{ optZh }}</text>
        </view>
        <view class="exam-item-meta-row">
          <text class="exam-item-ans">
            原选：{{ item.userAnswer !== null ? EXAM_LETTERS[item.userAnswer] : '未答' }}
            · 正解：{{ EXAM_LETTERS[item.question.answer] }}
          </text>
          <text class="exam-item-para-tag">第 {{ item.question.evidenceParagraph + 1 }} 段</text>
        </view>
        <text v-if="item.evidenceParagraphText" class="exam-item-preview serif">
          {{ truncateExamText(item.evidenceParagraphText, 150) }}
        </text>
        <view class="exam-item-actions">
          <button
            class="exam-mini-btn is-accent"
            @click="emit('jump-question', item.passageId, item.question.id)"
          >
            <AppIcon name="target" :size="13" />
            <text>直达原文定位</text>
          </button>
          <button
            class="exam-mini-btn"
            @click="emit('remove-wrong', item.passageId, item.question.id)"
          >
            <AppIcon name="check" :size="13" />
            <text>移出错题本</text>
          </button>
        </view>
      </view>
    </view>
  </view>

  <!-- 视图三：收藏题目 -->
  <view v-else-if="activeTab === 'fav_q'" class="exam-list-wrap">
    <view v-if="favoriteQuestions.length === 0" class="exam-empty-card glass-card">
      <view class="exam-empty-icon">
        <AppIcon name="sparkles" :size="34" />
      </view>
      <text class="exam-empty-title">还没有收藏的题目</text>
      <text class="exam-empty-desc">刷题时点任意题目右上角的星标，即可跨文章汇总在这里精读复盘。</text>
      <button class="primary-button exam-empty-cta" @click="emit('switch-practice')">
        <text>去刷真题</text>
      </button>
    </view>

    <view v-else class="exam-card-list">
      <view
        v-for="item in favoriteQuestions"
        :key="`${item.passageId}_${item.question.id}`"
        class="exam-item-card glass-card"
      >
        <view class="exam-item-head">
          <text class="exam-item-passage serif">{{ item.passageTitle }}</text>
          <text class="exam-meta-pill is-accent">
            Q{{ item.question.index + 1 }} · {{ questionTypeLabel(item.question.type) }}
          </text>
        </view>
        <text class="exam-item-stem serif">{{ item.question.stem }}</text>
        <text v-if="item.question.questionTranslation" class="exam-item-stem-zh">
          译：{{ item.question.questionTranslation }}
        </text>
        <view
          v-if="item.question.optionTranslations && item.question.optionTranslations.length === item.question.options.length"
          class="exam-item-opts-zh"
        >
          <text
            v-for="(optZh, oIdx) in item.question.optionTranslations"
            :key="oIdx"
            class="exam-item-opt-zh"
            :class="{ 'is-ans': oIdx === item.question.answer }"
          >{{ EXAM_LETTERS[oIdx] }}. {{ optZh }}</text>
        </view>
        <text v-if="item.question.explanation" class="exam-item-preview">
          {{ truncateExamText(item.question.explanation, 140) }}
        </text>
        <view class="exam-item-actions">
          <button
            class="exam-mini-btn is-accent"
            @click="emit('jump-question', item.passageId, item.question.id)"
          >
            <AppIcon name="book" :size="13" />
            <text>直达原文章</text>
          </button>
          <button
            class="exam-mini-btn"
            @click="emit('toggle-question-fav', item.passageId, item.question.id)"
          >
            <text>取消收藏</text>
          </button>
        </view>
      </view>
    </view>
  </view>

  <!-- 视图四：历史与收藏文章 -->
  <view v-else class="exam-list-wrap">
    <view class="exam-archive-filter">
      <button
        class="exam-filter-chip"
        :class="{ on: archiveFilter === 'all' }"
        @click="emit('update:archiveFilter', 'all')"
      >全部（{{ archiveCount }}）</button>
      <button
        class="exam-filter-chip"
        :class="{ on: archiveFilter === 'fav' }"
        @click="emit('update:archiveFilter', 'fav')"
      >仅收藏（{{ favoritePassagesCount }}）</button>
    </view>

    <view v-if="filteredArchive.length === 0" class="exam-empty-card glass-card">
      <view class="exam-empty-icon">
        <AppIcon name="list" :size="34" />
      </view>
      <text class="exam-empty-title">
        {{ archiveFilter === 'fav' ? '还没有收藏的文章' : '存档列表为空' }}
      </text>
      <text class="exam-empty-desc">
        {{ archiveFilter === 'fav' ? '点击文章标题右侧星标即可永久收藏，不随存档上限淘汰。' : '生成或导入的第一套英语二真题会出现在这里。' }}
      </text>
      <button class="primary-button exam-empty-cta" @click="emit('generate')">
        <AppIcon name="sparkles" :size="17" />
        <text>生成新{{ activePluginShortLabel }}</text>
      </button>
    </view>

    <view v-else class="exam-card-list">
      <view
        v-for="item in filteredArchive"
        :key="item.id"
        class="exam-item-card glass-card is-archive-card"
        :class="{ 'is-active-archive': activePassageId === item.id }"
        @click="emit('open-passage', item.id)"
      >
        <view class="exam-item-head">
          <text class="exam-archive-title serif">{{ item.title }}</text>
          <view class="exam-archive-icons">
            <button
              class="exam-star-btn is-small"
              :class="{ 'is-fav': item.favorite }"
              :aria-label="item.favorite ? '取消收藏文章' : '收藏文章'"
              @click.stop="emit('toggle-passage-fav', item.id)"
            >
              <svg
                class="exam-svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                :fill="item.favorite ? 'currentColor' : 'none'"
                stroke="currentColor"
                stroke-width="1.9"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
            </button>
            <button
              class="exam-trash-btn"
              :aria-label="`删除 ${item.title}`"
              @click.stop="emit('ask-delete-passage', item)"
            >
              <AppIcon name="trash" :size="15" />
            </button>
          </view>
        </view>

        <view class="exam-meta-pills">
          <text class="exam-meta-pill is-accent">{{ archiveTypeLabel(item) }}</text>
          <text class="exam-meta-pill">{{ item.topic }}</text>
          <text class="exam-meta-pill">{{ item.structure }}</text>
          <text class="exam-meta-pill">{{ item.wordCount }} 词</text>
          <text class="exam-meta-pill">{{ formatExamDate(item.createdAt) }}</text>
        </view>

        <view class="exam-archive-foot">
          <text
            v-if="item.submitted"
            class="exam-meta-pill"
            :class="scoreToneClass(item.score, totalScoreOf(item))"
          >{{ item.score }} / {{ totalScoreOf(item) }} 分</text>
          <text v-else class="exam-meta-pill">待作答</text>

          <text v-if="item.wrongQuestionIds.length > 0" class="exam-meta-pill is-wrong">
            错题 {{ item.wrongQuestionIds.length }}
          </text>
          <text v-if="item.favoriteQuestionIds.length > 0" class="exam-meta-pill is-gold">
            收藏题 {{ item.favoriteQuestionIds.length }}
          </text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue';
import type { ReadingPassageRecord, ReadingQuestion } from '@/utils/examStudio';
import {
  archiveTypeLabel,
  EXAM_LETTERS,
  formatExamDate,
  questionTypeLabel,
  scoreToneClass,
  totalScoreOf,
  truncateExamText
} from './examFormatters';

export interface WrongQuestionListItem {
  passageId: string;
  passageTitle: string;
  question: ReadingQuestion;
  userAnswer: number | null;
  evidenceParagraphText: string;
}

export interface FavoriteQuestionListItem {
  passageId: string;
  passageTitle: string;
  question: ReadingQuestion;
}

defineProps<{
  activeTab: 'wrong' | 'fav_q' | 'archive';
  wrongQuestions: WrongQuestionListItem[];
  favoriteQuestions: FavoriteQuestionListItem[];
  archiveFilter: 'all' | 'fav';
  archiveCount: number;
  favoritePassagesCount: number;
  filteredArchive: ReadingPassageRecord[];
  activePassageId: string;
  activePluginShortLabel: string;
}>();

const emit = defineEmits<{
  'switch-practice': [];
  'jump-question': [passageId: string, qid: string];
  'remove-wrong': [passageId: string, qid: string];
  'toggle-question-fav': [passageId: string, qid: string];
  'update:archiveFilter': [value: 'all' | 'fav'];
  'generate': [];
  'open-passage': [passageId: string];
  'toggle-passage-fav': [passageId: string];
  'ask-delete-passage': [item: ReadingPassageRecord];
}>();
</script>

<style scoped>
.exam-list-wrap {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}

.exam-archive-filter {
  display: flex;
  align-items: center;
  gap: 10rpx;
}
.exam-filter-chip {
  margin: 0;
  padding: 8rpx 20rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 22rpx;
  font-weight: 680;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.exam-filter-chip::after { border: 0; }
.exam-filter-chip:active { transform: scale(0.95); }
.exam-filter-chip.on {
  border-color: rgba(var(--accent-rgb), 0.42);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
}

.exam-card-list {
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}

.exam-item-card {
  padding: 20rpx 22rpx;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  content-visibility: auto;
  contain-intrinsic-size: 180rpx;
}
.exam-item-card.is-archive-card {
  cursor: pointer;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.exam-item-card.is-archive-card:active {
  transform: scale(0.985);
}
.exam-item-card.is-active-archive {
  border-color: rgba(var(--accent-rgb), 0.52);
}

.exam-item-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12rpx;
}
.exam-item-passage,
.exam-archive-title {
  flex: 1;
  min-width: 0;
  font-size: 27rpx;
  font-weight: 740;
  color: var(--text);
  overflow-wrap: anywhere;
}
.exam-item-stem {
  font-size: 24rpx;
  font-weight: 660;
  line-height: 1.5;
  color: var(--text);
}
.exam-item-stem-zh {
  font-size: 21rpx;
  line-height: 1.48;
  color: var(--text-secondary);
}
.exam-item-opts-zh {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
  padding: 8rpx 12rpx;
  border-radius: 12rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
}
.exam-item-opt-zh {
  font-size: 20rpx;
  line-height: 1.45;
  color: var(--text-secondary);
  word-break: break-word;
}
.exam-item-opt-zh.is-ans {
  color: var(--success);
  font-weight: 700;
}
.exam-item-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  flex-wrap: wrap;
}
.exam-item-ans {
  font-size: 21rpx;
  color: var(--text-secondary);
}
.exam-item-para-tag {
  font-size: 20rpx;
  color: var(--accent-ink);
  font-weight: 660;
}
.exam-item-preview {
  font-size: 21rpx;
  line-height: 1.55;
  color: var(--text-secondary);
  padding: 10rpx 14rpx;
  border-radius: 12rpx;
  background: var(--surface-soft);
}
.exam-item-actions {
  display: flex;
  align-items: center;
  gap: 10rpx;
  flex-wrap: wrap;
  margin-top: 2rpx;
}

.exam-archive-icons {
  display: flex;
  align-items: center;
  gap: 8rpx;
  flex: 0 0 auto;
}
.exam-trash-btn {
  width: 50rpx;
  height: 50rpx;
  margin: 0;
  padding: 0;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.exam-trash-btn::after { border: 0; }
.exam-trash-btn:active { transform: scale(0.94); }

.exam-archive-foot {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
  margin-top: 2rpx;
}

.exam-empty-card {
  padding: 46rpx 32rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 16rpx;
}
.exam-empty-icon {
  width: 84rpx;
  height: 84rpx;
  border-radius: 26rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
}
.exam-empty-title {
  font-size: 31rpx;
  font-weight: 760;
  color: var(--text);
}
.exam-empty-desc {
  max-width: 560rpx;
  font-size: 23rpx;
  line-height: 1.65;
  color: var(--text-secondary);
}
.exam-empty-cta {
  width: 100%;
  font-size: 25rpx;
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
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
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
  .exam-filter-chip,
  .exam-item-card.is-archive-card,
  .exam-trash-btn,
  .exam-star-btn,
  .exam-mini-btn {
    transition: none;
  }
}
</style>

<style>
html[data-theme="dark"] .exam-page .exam-meta-pill.is-gold,
html[data-theme="dark"] .exam-page .exam-star-btn.is-fav,
html.has-photo.photo-dark .exam-page .exam-meta-pill.is-gold,
html.has-photo.photo-dark .exam-page .exam-star-btn.is-fav {
  color: #f4c977;
  border-color: rgba(239, 189, 107, 0.38);
  background: rgba(239, 189, 107, 0.14);
}
html.glass-off .exam-page .exam-item-card,
html.glass-off .exam-page .exam-empty-card {
  background: var(--surface);
  border-color: var(--line);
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
