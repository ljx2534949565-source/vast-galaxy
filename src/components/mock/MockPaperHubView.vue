<template>
  <view class="mock-hub">
    <!-- 顶栏 -->
    <view class="top-bar mock-top-bar">
      <BackButton :size="22" @click="emit('go-back')" />
      <view class="mock-heading">
        <view class="top-title">180 分钟整卷模考</view>
        <view class="top-subtitle">{{ headerSubtitle }}</view>
      </view>
      <button class="secondary-button mock-import-btn" @click="emit('open-import')">
        <AppIcon name="upload" :size="16" />
        <text>导入套卷</text>
      </button>
    </view>

    <!-- ① 未交卷断点续考横幅（存在草稿时置顶高亮） -->
    <view v-if="draft" class="draft-banner glass-card fade-up">
      <view class="draft-head">
        <view class="draft-pill">
          <text class="draft-dot" />
          <text>未交卷草稿 · 自动防丢</text>
        </view>
        <text class="draft-mode-chip">{{ draft.mode === 'strict' ? '严格考场模式' : '练习计时模式' }}</text>
      </view>
      <view class="draft-title">{{ draft.paperTitle }}</view>
      <view class="draft-meta">
        <text class="draft-meta-item">剩余 {{ formatClockMMSS(draft.remainingSeconds) }}</text>
        <text class="draft-meta-sep">·</text>
        <text class="draft-meta-item">客观已答 {{ draftObjectiveCount }}/45</text>
        <text class="draft-meta-sep">·</text>
        <text class="draft-meta-item">主观已写 {{ draftSubjectiveCount }}/3</text>
      </view>
      <view class="draft-actions">
        <button class="primary-button draft-resume-btn" @click="emit('resume-draft')">
          <AppIcon name="clock" :size="18" />
          <text>一键恢复未完成模考</text>
        </button>
        <button class="secondary-button draft-discard-btn" @click="emit('ask-discard-draft')">
          放弃草稿
        </button>
      </view>
    </view>

    <!-- ② 智能拼卷引擎卡片（自动检测并复用英语二真题工坊库存） -->
    <view class="smart-card glass-card fade-up">
      <view class="smart-head">
        <view class="smart-icon"><AppIcon name="sparkles" :size="22" /></view>
        <view class="smart-copy">
          <view class="smart-title-row">
            <text class="smart-title">智能拼卷模式</text>
            <text class="smart-badge">复用真题工坊 {{ coverage.reusableSlots }}/{{ coverage.totalSlots }} 槽位</text>
          </view>
          <view class="smart-sub">自动抽取现有「英语二真题工坊」真题，不足题型以内置高分题无缝补齐 100 分整卷</view>
        </view>
      </view>

      <view class="smart-slots">
        <text class="slot-chip" :class="{ 'is-ready': coverage.cloze20Count > 0 }">完形20空 {{ coverage.cloze20Count }}/1</text>
        <text class="slot-chip" :class="{ 'is-ready': coverage.readingACount >= 4 }">阅读A {{ Math.min(4, coverage.readingACount) }}/4</text>
        <text class="slot-chip" :class="{ 'is-ready': coverage.newTypeCount > 0 }">新题型 {{ Math.min(1, coverage.newTypeCount) }}/1</text>
        <text class="slot-chip" :class="{ 'is-ready': coverage.translationCount > 0 }">翻译 {{ Math.min(1, coverage.translationCount) }}/1</text>
        <text class="slot-chip" :class="{ 'is-ready': coverage.writingSmallCount > 0 }">小作文 {{ Math.min(1, coverage.writingSmallCount) }}/1</text>
        <text class="slot-chip" :class="{ 'is-ready': coverage.writingBigCount > 0 }">大作文 {{ Math.min(1, coverage.writingBigCount) }}/1</text>
      </view>

      <view class="smart-actions">
        <button class="secondary-button smart-btn" @click="emit('assemble-only')">
          生成拼装套卷
        </button>
        <button class="primary-button smart-btn" @click="emit('assemble-and-start')">
          一键拼卷并开考
        </button>
      </view>
    </view>

    <!-- ③ 可用套卷管理列表 -->
    <view class="section-row">
      <text class="section-title">套卷管理中心</text>
      <text class="section-count">共 {{ papers.length }} 套整卷 · 100 分制</text>
    </view>

    <view class="paper-list">
      <view
        v-for="paper in papers"
        :key="paper.id"
        class="paper-card glass-card fade-up"
      >
        <view class="paper-top">
          <view class="paper-tags">
            <text class="paper-tag" :class="`is-${paper.source}`">{{ sourceLabel(paper.source) }}</text>
            <text class="paper-tag is-year">{{ paper.yearLabel }}</text>
            <text class="paper-tag is-diff">{{ paper.difficulty }}</text>
          </view>
          <button
            v-if="paper.source !== 'builtin'"
            class="paper-del-btn"
            aria-label="删除自定义套卷"
            @click="emit('ask-delete-paper', paper)"
          >
            <AppIcon name="trash" :size="15" />
          </button>
        </view>

        <view class="paper-title">{{ paper.title }}</view>
        <view v-if="paper.subtitle" class="paper-subtitle">{{ paper.subtitle }}</view>

        <!-- 结构构成条 -->
        <view class="paper-blueprint">
          <text class="bp-chip">完形 10分</text>
          <text class="bp-chip">阅读A 40分</text>
          <text class="bp-chip">新题型 10分</text>
          <text class="bp-chip">翻译 15分</text>
          <text class="bp-chip">写作 25分</text>
        </view>

        <!-- 历史成绩统计条 -->
        <view class="paper-stats">
          <view class="pstat">
            <text class="pstat-val serif">{{ statsMap[paper.id]?.attemptCount ?? 0 }}</text>
            <text class="pstat-lbl">模考次数</text>
          </view>
          <view class="pstat">
            <text class="pstat-val serif">{{ statsMap[paper.id]?.bestScore !== null && statsMap[paper.id]?.bestScore !== undefined ? `${statsMap[paper.id].bestScore}分` : '--' }}</text>
            <text class="pstat-lbl">历史最高</text>
          </view>
          <view class="pstat">
            <text class="pstat-val serif">{{ statsMap[paper.id]?.latestUsedSeconds ? formatMinutesLabel(statsMap[paper.id].latestUsedSeconds!) : '--' }}</text>
            <text class="pstat-lbl">最近用时</text>
          </view>
          <view class="pstat is-status">
            <text class="pstat-status">{{ statsMap[paper.id]?.latestStatusText || '尚未模考' }}</text>
            <text class="pstat-lbl">最近状态</text>
          </view>
        </view>

        <view class="paper-actions">
          <button
            class="primary-button paper-start-btn"
            @click="openModePicker(paper)"
          >
            <AppIcon name="clock" :size="17" />
            <text>{{ statsMap[paper.id]?.attemptCount ? '再次模考' : '开始 180 分钟模考' }}</text>
          </button>
          <button
            v-if="latestAttemptOf(paper.id)"
            class="secondary-button paper-report-btn"
            @click="emit('open-report', latestAttemptOf(paper.id)!.id)"
          >
            最近复盘
          </button>
        </view>
      </view>
    </view>

    <!-- ④ 历史模考记录列表 -->
    <view v-if="records.length > 0" class="history-block">
      <view class="section-row">
        <text class="section-title">历史模考成绩单</text>
        <text class="section-count">共 {{ records.length }} 次交卷</text>
      </view>

      <view class="history-list">
        <view
          v-for="rec in records"
          :key="rec.id"
          class="history-card glass-card"
          role="button"
          @click="emit('open-report', rec.id)"
        >
          <view class="history-main">
            <view class="history-head">
              <text class="history-title">{{ rec.paperTitle }}</text>
              <text class="history-mode">{{ rec.mode === 'strict' ? '严格考场' : '练习计时' }}</text>
            </view>
            <view class="history-sub">
              <text>{{ formatDateTime(rec.submittedAt) }}</text>
              <text>·</text>
              <text>用时 {{ formatMinutesLabel(rec.usedSeconds) }}</text>
              <text>·</text>
              <text>{{ rec.subjectiveFullyGraded ? '主客观已全评' : `客观 ${rec.objectiveScore}/60 · 主观待评` }}</text>
            </view>
          </view>
          <view class="history-right">
            <view class="history-score serif">{{ rec.totalScore }}<text class="history-score-unit">分</text></view>
            <text class="history-arrow">›</text>
          </view>
        </view>
      </view>
    </view>

    <!-- 开考模式选择弹窗 -->
    <GlassModal
      :open="Boolean(pickingPaper)"
      title="选择考场模式"
      aria-label="选择 180 分钟模考模式"
      max-width="640rpx"
      :glow-bar="true"
      overlay-id="mock-mode-picker"
      @close="pickingPaper = null"
    >
      <view v-if="pickingPaper" class="mode-modal">
        <view class="mode-paper-name">{{ pickingPaper.title }}</view>
        <view v-if="draft" class="mode-draft-warn">
          注意：当前已有未交卷草稿（{{ draft.paperTitle }}），开启新模考将覆盖旧草稿；如需继续上次作答，请先点顶部「恢复未完成模考」。
        </view>

        <view class="mode-options">
          <view
            class="mode-option"
            :class="{ 'is-selected': selectedMode === 'strict' }"
            role="button"
            @click="selectedMode = 'strict'"
          >
            <view class="mode-opt-head">
              <text class="mode-opt-title">严格考场模式</text>
              <text class="mode-opt-badge is-strict">推荐实战</text>
            </view>
            <view class="mode-opt-desc">
              180 分钟倒计时不暂停 · 禁用考场内查词、AI 悬浮球与即时解析 · 到点提醒交卷 · 真实锤炼考场节奏。
            </view>
          </view>

          <view
            class="mode-option"
            :class="{ 'is-selected': selectedMode === 'practice' }"
            role="button"
            @click="selectedMode = 'practice'"
          >
            <view class="mode-opt-head">
              <text class="mode-opt-title">练习计时模式</text>
              <text class="mode-opt-badge is-practice">灵活掌控</text>
            </view>
            <view class="mode-opt-desc">
              保留完整 180 分钟倒计时与分题型自动计秒，支持随时手动暂停计时与原文查词，交卷后统一判分复盘。
            </view>
          </view>
        </view>

        <view class="mode-tips">
          开考后可按个人习惯任意切换「完形 / 阅读A / 新题型 / 翻译 / 小作文 / 大作文」作答顺序，系统后台自动分别记录各题型耗时并实时保存草稿。
        </view>

        <view class="mode-footer">
          <button class="secondary-button mode-btn" @click="pickingPaper = null">取消</button>
          <button class="primary-button mode-btn" @click="confirmStartExam">立即进入考场</button>
        </view>
      </view>
    </GlassModal>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import BackButton from '@/components/ui/BackButton.vue';
import GlassModal from '@/components/ui/GlassModal.vue';
import {
  formatClockMMSS,
  formatMinutesLabel,
  type MockExamAttemptRecord,
  type MockExamDraft,
  type MockExamMode,
  type MockExamPaper,
  type MockPaperStats,
  type MockWorkshopCoverage
} from '@/utils/mockExam';

const props = defineProps<{
  papers: MockExamPaper[];
  records: MockExamAttemptRecord[];
  draft: MockExamDraft | null;
  statsMap: Record<string, MockPaperStats>;
  coverage: MockWorkshopCoverage;
  overallBestScore: number | null;
}>();

const emit = defineEmits<{
  'go-back': [];
  'open-import': [];
  'resume-draft': [];
  'ask-discard-draft': [];
  'assemble-only': [];
  'assemble-and-start': [];
  'start-exam': [paperId: string, mode: MockExamMode];
  'open-report': [attemptId: string];
  'ask-delete-paper': [paper: MockExamPaper];
}>();

const pickingPaper = ref<MockExamPaper | null>(null);
const selectedMode = ref<MockExamMode>('strict');

const headerSubtitle = computed(() => {
  if (props.records.length === 0) {
    return '考研英语（二）100 分标准全真考场 · 分题型精准计秒';
  }
  const best = props.overallBestScore !== null ? ` · 最高 ${props.overallBestScore} 分` : '';
  return `累计交卷 ${props.records.length} 次${best}`;
});

const draftObjectiveCount = computed(() =>
  props.draft ? Object.keys(props.draft.objectiveAnswers).length : 0
);

const draftSubjectiveCount = computed(() => {
  if (!props.draft) return 0;
  let c = 0;
  if (props.draft.subjectiveDrafts.translation.trim()) c += 1;
  if (props.draft.subjectiveDrafts.writingSmall.trim()) c += 1;
  if (props.draft.subjectiveDrafts.writingBig.trim()) c += 1;
  return c;
});

function sourceLabel(source: MockExamPaper['source']): string {
  if (source === 'builtin') return '内置全真卷';
  if (source === 'assembled') return '智能拼卷';
  return '自定义导入';
}

function latestAttemptOf(paperId: string): MockExamAttemptRecord | undefined {
  return props.records.find((r) => r.paperId === paperId);
}

function formatDateTime(ts: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${min}`;
}

function openModePicker(paper: MockExamPaper) {
  pickingPaper.value = paper;
  selectedMode.value = 'strict';
}

function confirmStartExam() {
  if (!pickingPaper.value) return;
  const targetId = pickingPaper.value.id;
  pickingPaper.value = null;
  emit('start-exam', targetId, selectedMode.value);
}

defineExpose({
  openModePicker
});
</script>

<style scoped>
.mock-hub {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}

.mock-top-bar {
  align-items: center;
  gap: 14rpx;
}
.mock-heading { flex: 1; min-width: 0; }
.mock-import-btn {
  flex: 0 0 auto;
  margin: 0;
  min-height: 66rpx;
  padding: 0 20rpx;
  font-size: 22rpx;
}

/* 断点续考卡片 */
.draft-banner {
  padding: 24rpx;
  border-color: rgba(245, 158, 11, 0.46);
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.18), rgba(234, 88, 12, 0.08) 54%, var(--surface) 84%);
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.draft-head { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; flex-wrap: wrap; }
.draft-pill {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #f59e0b, #ea580c);
  color: #ffffff;
  font-size: 19rpx;
  font-weight: 760;
}
.draft-dot { width: 10rpx; height: 10rpx; border-radius: 50%; background: #ffffff; }
.draft-mode-chip {
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 700;
}
.draft-title { font-size: 30rpx; font-weight: 760; color: var(--text); }
.draft-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 10rpx; font-size: 22rpx; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.draft-meta-sep { opacity: .5; }
.draft-actions { display: flex; gap: 12rpx; margin-top: 4rpx; }
.draft-resume-btn { flex: 1.5; margin: 0; min-height: 78rpx; font-size: 24rpx; }
.draft-discard-btn { flex: 0.7; margin: 0; min-height: 78rpx; font-size: 22rpx; }

/* 智能拼卷卡片 */
.smart-card {
  padding: 24rpx;
  border-color: rgba(59, 130, 246, 0.34);
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.14), rgba(16, 185, 129, 0.08) 52%, var(--surface) 84%);
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.smart-head { display: flex; align-items: flex-start; gap: 18rpx; }
.smart-icon {
  width: 68rpx;
  height: 68rpx;
  border-radius: 20rpx;
  background: linear-gradient(145deg, #3b82f6, #10b981);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  box-shadow: 0 6rpx 16rpx -4rpx rgba(59, 130, 246, 0.36);
}
.smart-copy { flex: 1; min-width: 0; }
.smart-title-row { display: flex; align-items: center; flex-wrap: wrap; gap: 10rpx; }
.smart-title { font-size: 29rpx; font-weight: 760; color: var(--text); }
.smart-badge {
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(59, 130, 246, 0.16);
  color: #2563eb;
  font-size: 18rpx;
  font-weight: 740;
}
.smart-sub { margin-top: 6rpx; font-size: 21rpx; line-height: 1.48; color: var(--text-secondary); }
.smart-slots { display: flex; flex-wrap: wrap; gap: 8rpx; }
.slot-chip {
  padding: 5rpx 12rpx;
  border-radius: 12rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 660;
  font-variant-numeric: tabular-nums;
}
.slot-chip.is-ready {
  background: rgba(16, 185, 129, 0.14);
  border-color: rgba(16, 185, 129, 0.36);
  color: #047857;
}
.smart-actions { display: grid; grid-template-columns: 1fr 1.2fr; gap: 12rpx; }
.smart-btn { margin: 0; min-height: 74rpx; font-size: 23rpx; }

/* 套卷列表 */
.section-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12rpx;
  margin-top: 8rpx;
}
.section-row .section-title { margin: 0; }
.section-count { font-size: 21rpx; color: var(--text-secondary); }

.paper-list { display: flex; flex-direction: column; gap: 16rpx; }
.paper-card { padding: 24rpx; display: flex; flex-direction: column; gap: 14rpx; }
.paper-top { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; }
.paper-tags { display: flex; flex-wrap: wrap; gap: 8rpx; }
.paper-tag {
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 740;
}
.paper-tag.is-builtin { background: rgba(59, 130, 246, 0.16); color: #2563eb; }
.paper-tag.is-assembled { background: rgba(16, 185, 129, 0.16); color: #047857; }
.paper-tag.is-custom { background: rgba(168, 85, 247, 0.16); color: #7c3aed; }
.paper-tag.is-year { background: var(--surface-soft); border: 1rpx solid var(--line); color: var(--text-secondary); }
.paper-tag.is-diff { background: rgba(245, 158, 11, 0.14); color: #b45309; }

.paper-del-btn {
  margin: 0;
  width: 54rpx;
  height: 54rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.paper-del-btn::after { border: 0; }

.paper-title { font-size: 31rpx; font-weight: 760; color: var(--text); line-height: 1.35; }
.paper-subtitle { font-size: 22rpx; color: var(--text-secondary); line-height: 1.45; }

.paper-blueprint { display: flex; flex-wrap: wrap; gap: 8rpx; }
.bp-chip {
  padding: 4rpx 12rpx;
  border-radius: 10rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  font-size: 18rpx;
  color: var(--text-secondary);
}

.paper-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10rpx;
  padding: 14rpx 12rpx;
  border-radius: 18rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
}
.pstat { display: flex; flex-direction: column; align-items: center; gap: 4rpx; min-width: 0; text-align: center; }
.pstat-val { font-size: 26rpx; font-weight: 760; color: var(--text); font-variant-numeric: tabular-nums; }
.pstat-status { font-size: 20rpx; font-weight: 720; color: var(--accent-ink); line-height: 1.3; }
.pstat-lbl { font-size: 18rpx; color: var(--text-secondary); }

.paper-actions { display: flex; gap: 12rpx; }
.paper-start-btn { flex: 1; margin: 0; min-height: 78rpx; font-size: 24rpx; }
.paper-report-btn { flex: 0 0 auto; margin: 0; min-height: 78rpx; padding: 0 24rpx; font-size: 22rpx; }

/* 历史模考记录 */
.history-block { display: flex; flex-direction: column; gap: 14rpx; margin-top: 8rpx; }
.history-list { display: flex; flex-direction: column; gap: 12rpx; }
.history-card {
  padding: 20rpx 22rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14rpx;
  cursor: pointer;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.history-card:active { transform: scale(0.985); }
.history-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6rpx; }
.history-head { display: flex; align-items: center; gap: 10rpx; min-width: 0; }
.history-title { font-size: 26rpx; font-weight: 740; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.history-mode {
  flex: 0 0 auto;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  font-size: 18rpx;
  color: var(--text-secondary);
}
.history-sub { display: flex; flex-wrap: wrap; gap: 8rpx; font-size: 20rpx; color: var(--text-secondary); }
.history-right { flex: 0 0 auto; display: flex; align-items: center; gap: 10rpx; }
.history-score { font-size: 38rpx; font-weight: 760; color: var(--accent-ink); font-variant-numeric: tabular-nums; }
.history-score-unit { font-size: 19rpx; margin-left: 2rpx; }
.history-arrow { font-size: 36rpx; color: var(--text-secondary); }

/* 开考模式选择弹窗 */
.mode-modal { margin-top: 16rpx; display: flex; flex-direction: column; gap: 16rpx; }
.mode-paper-name { font-size: 25rpx; font-weight: 720; color: var(--accent-ink); }
.mode-draft-warn {
  padding: 12rpx 16rpx;
  border-radius: 14rpx;
  background: rgba(245, 158, 11, 0.14);
  border: 1rpx solid rgba(245, 158, 11, 0.36);
  color: #b45309;
  font-size: 20rpx;
  line-height: 1.5;
}
.mode-options { display: flex; flex-direction: column; gap: 12rpx; }
.mode-option {
  padding: 18rpx 20rpx;
  border-radius: 20rpx;
  background: var(--surface-soft);
  border: 2rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  cursor: pointer;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), border-color 160ms ease;
}
.mode-option:active { transform: scale(0.985); }
.mode-option.is-selected {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.12);
}
.mode-opt-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; }
.mode-opt-title { font-size: 27rpx; font-weight: 760; color: var(--text); }
.mode-opt-badge { padding: 3rpx 12rpx; border-radius: 999rpx; font-size: 18rpx; font-weight: 740; }
.mode-opt-badge.is-strict { background: rgba(239, 68, 68, 0.14); color: #dc2626; }
.mode-opt-badge.is-practice { background: rgba(16, 185, 129, 0.15); color: #047857; }
.mode-opt-desc { font-size: 21rpx; line-height: 1.52; color: var(--text-secondary); }
.mode-tips { font-size: 20rpx; line-height: 1.5; color: var(--text-secondary); }
.mode-footer { display: grid; grid-template-columns: 1fr 1.6fr; gap: 12rpx; }
.mode-btn { margin: 0; min-height: 78rpx; font-size: 24rpx; }

@media (max-width: 420px) {
  .paper-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>

<style>
html[data-theme="dark"] .mock-hub .smart-badge,
html.has-photo.photo-dark .mock-hub .smart-badge,
html[data-theme="dark"] .mock-hub .paper-tag.is-builtin,
html.has-photo.photo-dark .mock-hub .paper-tag.is-builtin { color: #93c5fd; background: rgba(59, 130, 246, 0.24); }

html[data-theme="dark"] .mock-hub .slot-chip.is-ready,
html.has-photo.photo-dark .mock-hub .slot-chip.is-ready,
html[data-theme="dark"] .mock-hub .paper-tag.is-assembled,
html.has-photo.photo-dark .mock-hub .paper-tag.is-assembled { color: #6ee7b7; background: rgba(16, 185, 129, 0.24); }

html[data-theme="dark"] .mock-hub .paper-tag.is-custom,
html.has-photo.photo-dark .mock-hub .paper-tag.is-custom { color: #d8b4fe; background: rgba(168, 85, 247, 0.26); }

html[data-theme="dark"] .mock-hub .paper-tag.is-diff,
html.has-photo.photo-dark .mock-hub .paper-tag.is-diff,
html[data-theme="dark"] .mock-hub .mode-draft-warn,
html.has-photo.photo-dark .mock-hub .mode-draft-warn { color: #fde68a; background: rgba(245, 158, 11, 0.22); }

html.glass-off .mock-hub .draft-banner,
html.glass-off .mock-hub .smart-card,
html.glass-off .mock-hub .paper-card,
html.glass-off .mock-hub .history-card { background: var(--surface-strong); }
</style>
