<template>
  <BottomSheet
    :open="open"
    aria-label="全局答题卡"
    surface="glass"
    :show-handle="true"
    max-width="860rpx"
    max-height="84vh"
    padding="22rpx 24rpx 28rpx"
    overlay-id="mock-answer-sheet-drawer"
    @close="emit('close')"
  >
    <view class="sheet-wrap">
      <view class="sheet-head">
        <view>
          <view class="sheet-title">全局答题卡</view>
          <view class="sheet-sub">
            客观 {{ answeredObjectiveCount }}/45 · 主观 {{ answeredSubjectiveCount }}/3 · 插旗 {{ draft.flaggedIds.length }}
          </view>
        </view>
        <button class="icon-button sheet-close" aria-label="关闭答题卡" @click="emit('close')">
          <AppIcon name="close" :size="20" />
        </button>
      </view>

      <!-- 状态图例 -->
      <view class="sheet-legend">
        <view class="legend-item"><view class="legend-dot is-done" /><text>已答</text></view>
        <view class="legend-item"><view class="legend-dot is-empty" /><text>未答</text></view>
        <view class="legend-item"><view class="legend-dot is-flag" /><text>插旗待复查</text></view>
      </view>

      <view class="sheet-scroll">
        <!-- 完形 1-20 -->
        <view class="sheet-group">
          <view class="group-head">
            <text class="group-title">Section I 完形填空（1–20）</text>
            <text class="group-time">{{ formatMinutesLabel(draft.sectionSeconds.cloze) }} / 15m</text>
          </view>
          <view class="num-grid">
            <button
              v-for="q in paper.cloze.questions"
              :key="q.id"
              class="num-cell"
              :class="{
                'is-done': isAnswered(q.id),
                'is-flag': isFlagged(q.id)
              }"
              @click="jump('cloze', 0, q.id)"
            >
              <text class="num-text">{{ q.number }}</text>
              <view v-if="isFlagged(q.id)" class="flag-pin" />
            </button>
          </view>
        </view>

        <!-- 阅读 A 21-40 -->
        <view class="sheet-group">
          <view class="group-head">
            <text class="group-title">Section II 阅读理解 Part A（21–40）</text>
            <text class="group-time">{{ formatMinutesLabel(draft.sectionSeconds.readingA) }} / 70m</text>
          </view>
          <view v-for="(passage, pIdx) in paper.readingA" :key="passage.id" class="reading-row">
            <text class="reading-row-lbl">{{ passage.label }}</text>
            <view class="num-grid is-five">
              <button
                v-for="q in passage.questions"
                :key="q.id"
                class="num-cell"
                :class="{
                  'is-done': isAnswered(q.id),
                  'is-flag': isFlagged(q.id)
                }"
                @click="jump('readingA', pIdx, q.id)"
              >
                <text class="num-text">{{ q.number }}</text>
                <view v-if="isFlagged(q.id)" class="flag-pin" />
              </button>
            </view>
          </view>
        </view>

        <!-- 新题型 41-45 -->
        <view class="sheet-group">
          <view class="group-head">
            <text class="group-title">Section II 新题型 Part B（41–45）</text>
            <text class="group-time">{{ formatMinutesLabel(draft.sectionSeconds.newType) }} / 15m</text>
          </view>
          <view class="num-grid is-five">
            <button
              v-for="q in paper.newType.questions"
              :key="q.id"
              class="num-cell"
              :class="{
                'is-done': isAnswered(q.id),
                'is-flag': isFlagged(q.id)
              }"
              @click="jump('newType', 0, q.id)"
            >
              <text class="num-text">{{ q.number }}</text>
              <view v-if="isFlagged(q.id)" class="flag-pin" />
            </button>
          </view>
        </view>

        <!-- 主观题（翻译 / 小作文 / 大作文） -->
        <view class="sheet-group">
          <view class="group-head">
            <text class="group-title">Section III & IV 主观作答区（40分）</text>
          </view>
          <view class="subj-grid">
            <button
              class="subj-cell"
              :class="{
                'is-done': Boolean(draft.subjectiveDrafts.translation.trim()),
                'is-flag': isFlagged('translation')
              }"
              @click="jump('translation', 0)"
            >
              <view class="subj-top">
                <text class="subj-name">英译汉 (15分)</text>
                <text v-if="isFlagged('translation')" class="subj-flag-tag">⚑ 复查</text>
              </view>
              <text class="subj-meta">
                {{ draft.subjectiveDrafts.translation.trim() ? `已写 ${countChineseChars(draft.subjectiveDrafts.translation)} 字` : '未作答' }} · {{ formatMinutesLabel(draft.sectionSeconds.translation) }}
              </text>
            </button>

            <button
              class="subj-cell"
              :class="{
                'is-done': Boolean(draft.subjectiveDrafts.writingSmall.trim()),
                'is-flag': isFlagged('writingSmall')
              }"
              @click="jump('writingSmall', 0)"
            >
              <view class="subj-top">
                <text class="subj-name">小作文 (10分)</text>
                <text v-if="isFlagged('writingSmall')" class="subj-flag-tag">⚑ 复查</text>
              </view>
              <text class="subj-meta">
                {{ draft.subjectiveDrafts.writingSmall.trim() ? `已写 ${countEnglishWords(draft.subjectiveDrafts.writingSmall)} 词` : '未作答' }} · {{ formatMinutesLabel(draft.sectionSeconds.writingSmall) }}
              </text>
            </button>

            <button
              class="subj-cell"
              :class="{
                'is-done': Boolean(draft.subjectiveDrafts.writingBig.trim()),
                'is-flag': isFlagged('writingBig')
              }"
              @click="jump('writingBig', 0)"
            >
              <view class="subj-top">
                <text class="subj-name">大作文 (15分)</text>
                <text v-if="isFlagged('writingBig')" class="subj-flag-tag">⚑ 复查</text>
              </view>
              <text class="subj-meta">
                {{ draft.subjectiveDrafts.writingBig.trim() ? `已写 ${countEnglishWords(draft.subjectiveDrafts.writingBig)} 词` : '未作答' }} · {{ formatMinutesLabel(draft.sectionSeconds.writingBig) }}
              </text>
            </button>
          </view>
        </view>
      </view>

      <view class="sheet-foot">
        <button class="primary-button sheet-submit" @click="emit('request-submit')">
          交卷并判分（剩 {{ formatClockMMSS(draft.remainingSeconds) }}）
        </button>
      </view>
    </view>
  </BottomSheet>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import BottomSheet from '@/components/ui/BottomSheet.vue';
import {
  countChineseChars,
  countEnglishWords,
  formatClockMMSS,
  formatMinutesLabel,
  type MockExamDraft,
  type MockExamPaper,
  type MockSectionId
} from '@/utils/mockExam';

const props = defineProps<{
  open: boolean;
  paper: MockExamPaper;
  draft: MockExamDraft;
}>();

const emit = defineEmits<{
  close: [];
  jump: [section: MockSectionId, readingIndex: number, questionId?: string];
  'request-submit': [];
}>();

const flagSet = computed(() => new Set(props.draft.flaggedIds));

const answeredObjectiveCount = computed(() => Object.keys(props.draft.objectiveAnswers).length);
const answeredSubjectiveCount = computed(() => {
  let c = 0;
  if (props.draft.subjectiveDrafts.translation.trim()) c += 1;
  if (props.draft.subjectiveDrafts.writingSmall.trim()) c += 1;
  if (props.draft.subjectiveDrafts.writingBig.trim()) c += 1;
  return c;
});

function isAnswered(qid: string): boolean {
  return typeof props.draft.objectiveAnswers[qid] === 'number';
}

function isFlagged(id: string): boolean {
  return flagSet.value.has(id);
}

function jump(section: MockSectionId, readingIndex: number, questionId?: string) {
  emit('jump', section, readingIndex, questionId);
  emit('close');
}
</script>

<style scoped>
.sheet-wrap {
  display: flex;
  flex-direction: column;
  gap: 14rpx;
  max-height: 76vh;
}
.sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}
.sheet-title { font-size: 32rpx; font-weight: 760; color: var(--text); }
.sheet-sub { margin-top: 4rpx; font-size: 21rpx; color: var(--text-secondary); }
.sheet-close { margin: 0; width: 62rpx; height: 62rpx; }

.sheet-legend {
  display: flex;
  align-items: center;
  gap: 20rpx;
  font-size: 20rpx;
  color: var(--text-secondary);
}
.legend-item { display: inline-flex; align-items: center; gap: 8rpx; }
.legend-dot { width: 20rpx; height: 20rpx; border-radius: 7rpx; border: 1rpx solid var(--line); }
.legend-dot.is-done { background: var(--accent); border-color: var(--accent); }
.legend-dot.is-empty { background: var(--surface-soft); }
.legend-dot.is-flag { background: rgba(245, 158, 11, 0.24); border-color: #f59e0b; }

.sheet-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 18rpx;
  padding-right: 4rpx;
}

.sheet-group {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  padding: 16rpx;
  border-radius: 20rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
}
.group-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; }
.group-title { font-size: 23rpx; font-weight: 740; color: var(--text); }
.group-time { font-size: 19rpx; color: var(--text-secondary); font-variant-numeric: tabular-nums; }

.num-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10rpx;
}
.reading-row { display: flex; align-items: center; gap: 12rpx; }
.reading-row-lbl { width: 88rpx; flex: 0 0 auto; font-size: 20rpx; font-weight: 700; color: var(--text-secondary); }
.reading-row .num-grid { flex: 1; }

.num-cell {
  position: relative;
  margin: 0;
  padding: 0;
  height: 64rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 23rpx;
  font-weight: 720;
  font-variant-numeric: tabular-nums;
  display: flex;
  align-items: center;
  justify-content: center;
}
.num-cell::after { border: 0; }
.num-cell.is-done {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}
.num-cell.is-flag {
  border-color: #f59e0b;
  box-shadow: 0 0 0 2rpx rgba(245, 158, 11, 0.34);
}
.flag-pin {
  position: absolute;
  top: 6rpx;
  right: 6rpx;
  width: 12rpx;
  height: 12rpx;
  border-radius: 50%;
  background: #f59e0b;
}

.subj-grid { display: flex; flex-direction: column; gap: 10rpx; }
.subj-cell {
  margin: 0;
  padding: 14rpx 18rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.subj-cell::after { border: 0; }
.subj-cell.is-done {
  border-color: rgba(16, 185, 129, 0.45);
  background: rgba(16, 185, 129, 0.12);
}
.subj-cell.is-flag {
  border-color: #f59e0b;
}
.subj-top { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; }
.subj-name { font-size: 24rpx; font-weight: 740; color: var(--text); }
.subj-flag-tag { font-size: 19rpx; font-weight: 740; color: #d97706; }
.subj-meta { font-size: 20rpx; color: var(--text-secondary); }

.sheet-foot { padding-top: 4rpx; }
.sheet-submit { width: 100%; margin: 0; min-height: 82rpx; font-size: 25rpx; }
</style>
