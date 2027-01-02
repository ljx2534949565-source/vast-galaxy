<template>
  <view class="ws-section">
    <!-- SM-2 今日回炉队列提示条 -->
    <view v-if="syntax.reviewMode" class="ws-review-banner glass-card">
      <view class="ws-review-copy">
        <text class="ws-review-tag">SM-2 今日回炉</text>
        <text class="ws-review-progress">第 {{ reviewPos + 1 }} / {{ syntax.reviewQueueIds.length }} 句</text>
      </view>
      <button class="ws-review-exit" @click="exitReview">退出回炉</button>
    </view>

    <!-- 顶栏元信息 + 切换 + AI 点拨 -->
    <view class="ws-meta-card glass-card">
      <view class="ws-meta-top">
        <view class="ws-badges">
          <text class="ws-topic-pill">{{ sentence.topicLabel }}</text>
          <text class="ws-diff-pill" :class="`is-d${sentence.difficulty}`">{{ diffStars(sentence.difficulty) }}</text>
          <text class="ws-status-pill" :class="`is-${currentStatus}`">{{ statusLabel(currentStatus) }}</text>
        </view>
        <button class="ws-ai-btn" aria-label="呼出 AI 点拨本句" @click="askAiTutor">
          <AppIcon name="sparkles" :size="14" />
          <text>AI 点拨</text>
        </button>
      </view>

      <view class="ws-tags-row">
        <text v-for="(tag, idx) in sentence.tagLabels" :key="idx" class="ws-tag-chip"># {{ tag }}</text>
      </view>

      <view class="ws-nav-row">
        <button class="ws-nav-btn" :disabled="!canPrev" @click="goPrev">‹ 上一句</button>
        <text class="ws-nav-counter serif">{{ navIndexLabel }}</text>
        <button class="ws-nav-btn" :disabled="!canNext" @click="goNext">下一句 ›</button>
      </view>
    </view>

    <!-- 4 步互动进度条 -->
    <view class="ws-stepper glass-card" role="tablist" aria-label="拆解步骤切换">
      <button
        v-for="st in STEPS"
        :key="st.step"
        class="ws-step-btn"
        :class="{
          'is-active': step === st.step,
          'is-done': step > st.step || (st.step === 1 && step1Cleared) || (st.step === 4 && gradedThisRound)
        }"
        role="tab"
        :aria-selected="step === st.step"
        @click="jumpStep(st.step)"
      >
        <text class="ws-step-num serif">{{ st.step }}</text>
        <text class="ws-step-label">{{ st.label }}</text>
      </button>
    </view>

    <!-- ═══ Step 1：找谓语 / 核心动词 ═══ -->
    <view v-if="step === 1" class="ws-stage glass-card">
      <view class="ws-stage-head">
        <view class="ws-stage-title">Step 1 · 锁定核心谓语动词</view>
        <view class="ws-stage-hint">
          点击下方句子块，找出 {{ predicateIds.length }} 处主句核心谓语（已找 {{ foundPredicateIds.length }}/{{ predicateIds.length }}）
        </view>
      </view>

      <view class="ws-chunk-board">
        <button
          v-for="chunk in sentence.chunks"
          :key="chunk.id"
          class="ws-chunk-token serif"
          :class="{
            'is-hit': foundPredicateIds.includes(chunk.id),
            'is-miss': wrongAttemptId === chunk.id,
            'is-checked-non-pred': wrongHistoryIds.includes(chunk.id) && wrongAttemptId !== chunk.id
          }"
          @click="pickChunkForStep1(chunk)"
        >
          <text class="ws-chunk-text">{{ chunk.text }}</text>
          <text v-if="foundPredicateIds.includes(chunk.id)" class="ws-chunk-badge is-ok">✓ 核心谓语</text>
          <text v-else-if="wrongHistoryIds.includes(chunk.id)" class="ws-chunk-badge is-warn">{{ chunk.label }}</text>
        </button>
      </view>

      <view v-if="step1Feedback" class="ws-feedback" :class="`is-${step1FeedbackType}`">
        <text class="ws-feedback-text">{{ step1Feedback }}</text>
      </view>

      <view class="ws-stage-actions">
        <button v-if="!step1Cleared" class="secondary-button ws-act-sec" @click="revealPredicates">
          提示谓语
        </button>
        <button
          class="primary-button ws-act-pri"
          :class="{ 'is-ready': step1Cleared }"
          @click="jumpStep(2)"
        >
          {{ step1Cleared ? '主干已破冰 · 进入 Step 2 折枝叶 ›' : '跳过并进入 Step 2 ›' }}
        </button>
      </view>
    </view>

    <!-- ═══ Step 2：折叠枝叶看主干 ═══ -->
    <view v-else-if="step === 2" class="ws-stage glass-card">
      <view class="ws-stage-head">
        <view class="ws-stage-title">Step 2 · 折叠枝叶，浮现主干</view>
        <view class="ws-stage-hint">点击任意彩色修饰块可单独折叠/展开，或一键折起全部定状插入成分</view>
      </view>

      <view class="ws-fold-toolbar">
        <button class="ws-fold-toggle-btn" @click="toggleFoldAll">
          <text>{{ allFolded ? '展开全部枝叶' : '✨ 一键折叠全部枝叶' }}</text>
        </button>
        <text class="ws-fold-stat">已折 {{ foldedIds.length }}/{{ foldableIds.length }} 处修饰</text>
      </view>

      <view class="ws-chunk-board">
        <button
          v-for="chunk in sentence.chunks"
          :key="chunk.id"
          class="ws-chunk-token"
          :class="[
            `is-role-${chunk.role}`,
            {
              'is-core-glow': chunk.isCore && foldedIds.length > 0,
              'is-foldable': chunk.foldable,
              'is-folded': foldedIds.includes(chunk.id)
            }
          ]"
          @click="toggleFoldChunk(chunk)"
        >
          <template v-if="foldedIds.includes(chunk.id)">
            <text class="ws-folded-pill">[ {{ chunk.label }} · 已折叠 ]</text>
          </template>
          <template v-else>
            <text class="ws-chunk-text serif">{{ chunk.text }}</text>
            <text class="ws-chunk-role-mini" :class="`is-role-${chunk.role}`">{{ chunk.label }}</text>
          </template>
        </button>
      </view>

      <view class="ws-trunk-reveal" :class="{ 'is-emphasized': allFolded }">
        <view class="ws-trunk-head">
          <text class="ws-trunk-badge">浮现核心主干</text>
          <text class="ws-trunk-tip">{{ allFolded ? '修饰枝叶已收起，骨架一目了然！' : '试着点上面按钮折叠枝叶对比看看' }}</text>
        </view>
        <view class="ws-trunk-en serif">{{ sentence.trunkEn }}</view>
        <view class="ws-trunk-zh">{{ sentence.trunkZh }}</view>
      </view>

      <view class="ws-stage-actions">
        <button class="secondary-button ws-act-sec" @click="jumpStep(1)">‹ 返回找谓语</button>
        <button class="primary-button ws-act-pri" @click="jumpStep(3)">进入 Step 3 看结构树 ›</button>
      </view>
    </view>

    <!-- ═══ Step 3：结构树与颜色拆解 ═══ -->
    <view v-else-if="step === 3" class="ws-stage glass-card">
      <view class="ws-stage-head">
        <view class="ws-stage-title">Step 3 · 颜色标注与层级结构树</view>
        <view class="ws-stage-hint">一眼看透主干与修饰的从属关系，记牢考研核心考点</view>
      </view>

      <!-- 色块图例 -->
      <view class="ws-legend" data-horizontal-scroll>
        <text
          v-for="roleKey in activeRolesInSentence"
          :key="roleKey"
          class="ws-legend-chip"
          :class="`is-role-${roleKey}`"
        >{{ SYNTAX_ROLE_META[roleKey].label }}</text>
      </view>

      <!-- 彩色拆解原句 -->
      <view class="ws-color-sentence serif">
        <text
          v-for="chunk in sentence.chunks"
          :key="chunk.id"
          class="ws-color-seg"
          :class="`is-role-${chunk.role}`"
        >{{ chunk.text }} </text>
      </view>

      <!-- 层级结构树卡片 -->
      <view class="ws-tree-list">
        <view
          v-for="(node, nIdx) in sentence.tree"
          :key="nIdx"
          class="ws-tree-node"
          :class="[`is-lvl-${node.level}`, `is-role-${node.role}`]"
        >
          <view class="ws-tree-head">
            <text class="ws-tree-badge" :class="`is-role-${node.role}`">{{ node.badge }}</text>
            <text v-if="node.level > 0" class="ws-tree-depth">└ {{ node.level === 1 ? '一级修饰' : '二级嵌套' }}</text>
          </view>
          <view class="ws-tree-en serif">{{ node.text }}</view>
          <view class="ws-tree-explain">{{ node.explain }}</view>
        </view>
      </view>

      <!-- 核心考点破题 -->
      <view class="ws-keypoint">
        <text class="ws-keypoint-tag">⚡ 破题抓手</text>
        <text class="ws-keypoint-text">{{ sentence.keyPoint }}</text>
      </view>

      <view class="ws-stage-actions">
        <button class="secondary-button ws-act-sec" @click="jumpStep(2)">‹ 返回折枝叶</button>
        <button class="primary-button ws-act-pri" @click="jumpStep(4)">进入 Step 4 顺译复盘 ›</button>
      </view>
    </view>

    <!-- ═══ Step 4：地道顺译与 SM-2 掌握度评分 ═══ -->
    <view v-else class="ws-stage glass-card">
      <view class="ws-stage-head">
        <view class="ws-stage-title">Step 4 · 英语二顺译对照 &amp; 掌握评分</view>
        <view class="ws-stage-hint">先在心里顺一遍译文，再核对直译 vs 地道译文与拆分技巧</view>
      </view>

      <view class="ws-original-ref serif">{{ sentence.sentence }}</view>

      <!-- 自测草稿（可选） -->
      <view class="ws-self-box">
        <textarea
          v-model="selfTranslation"
          class="ws-self-input"
          auto-height
          maxlength="400"
          placeholder="可选：先写下你的顺译草稿，对比参考译文查漏补缺…"
        />
      </view>

      <button
        v-if="!translationRevealed"
        class="primary-button ws-reveal-btn"
        @click="revealTranslation"
      >
        揭晓直译 vs 地道中文译文
      </button>

      <template v-else>
        <view class="ws-trans-card is-literal">
          <view class="ws-trans-label">逐层直译（对照英文语序）</view>
          <view class="ws-trans-text">{{ sentence.literalZh }}</view>
        </view>

        <view class="ws-trans-card is-idiomatic">
          <view class="ws-trans-label">考研英语二 · 地道中文顺译</view>
          <view class="ws-trans-text">{{ sentence.idiomaticZh }}</view>
        </view>

        <view class="ws-tip-box">
          <text class="ws-tip-tag">✍️ 拆分顺译技巧</text>
          <text class="ws-tip-text">{{ sentence.translationTip }}</text>
        </view>
      </template>

      <!-- SM-2 掌握度评分（直接驱动遗忘曲线回炉调度） -->
      <view class="ws-grade-block">
        <view class="ws-grade-title">本句拆解与顺译掌握度（SM-2 遗忘曲线调度）</view>
        <view class="ws-grade-grid">
          <button
            class="grade-button ws-grade-btn is-forgot"
            :class="{ 'is-picked': lastPickedGrade === 'forgot' }"
            @click="submitGrade('forgot')"
          >
            <text class="ws-grade-main">没拆出来</text>
            <text class="ws-grade-sub">明天回炉</text>
          </button>
          <button
            class="grade-button ws-grade-btn is-fuzzy"
            :class="{ 'is-picked': lastPickedGrade === 'fuzzy' }"
            @click="submitGrade('fuzzy')"
          >
            <text class="ws-grade-main">有点模糊</text>
            <text class="ws-grade-sub">稳步巩固</text>
          </button>
          <button
            class="grade-button ws-grade-btn is-known"
            :class="{ 'is-picked': lastPickedGrade === 'known' }"
            @click="submitGrade('known')"
          >
            <text class="ws-grade-main">秒拆顺译</text>
            <text class="ws-grade-sub">拉长间隔</text>
          </button>
        </view>

        <view v-if="gradeFeedback" class="ws-grade-receipt">
          <text class="ws-grade-receipt-text">{{ gradeFeedback }}</text>
          <button v-if="canNext" class="ws-next-inline-btn" @click="goNext">下一句 ›</button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { useSettingsStore } from '@/stores/settings';
import { useSyntaxStore } from '@/stores/syntax';
import { playTapFeedback } from '@/utils/feedback';
import type { Grade } from '@/utils/sm2';
import {
  SYNTAX_ROLE_META,
  type SyntaxCardStatus,
  type SyntaxChunk,
  type SyntaxChunkRole,
  type SyntaxSentence
} from '@/utils/syntaxLab';

const emit = defineEmits<{
  'ask-ai': [sentence: SyntaxSentence, step: number];
}>();

const syntax = useSyntaxStore();
const settings = useSettingsStore();

const STEPS = [
  { step: 1, label: '找谓语' },
  { step: 2, label: '折枝叶' },
  { step: 3, label: '看结构' },
  { step: 4, label: '顺译评' }
] as const;

const step = ref<1 | 2 | 3 | 4>(1);
const foundPredicateIds = ref<string[]>([]);
const wrongAttemptId = ref('');
const wrongHistoryIds = ref<string[]>([]);
const step1Feedback = ref('');
const step1FeedbackType = ref<'ok' | 'warn' | 'info'>('info');

const foldedIds = ref<string[]>([]);
const selfTranslation = ref('');
const translationRevealed = ref(false);
const gradedThisRound = ref(false);
const lastPickedGrade = ref<Grade | null>(null);
const gradeFeedback = ref('');

const sentence = computed<SyntaxSentence>(() => syntax.activeSentence);
const currentStatus = computed<SyntaxCardStatus>(() => syntax.statusOf(sentence.value.id));

const activeListIds = computed<string[]>(() =>
  syntax.reviewMode && syntax.reviewQueueIds.length > 0
    ? syntax.reviewQueueIds
    : syntax.allSentences.map((s) => s.id)
);

const currentIdx = computed(() => {
  const idx = activeListIds.value.indexOf(sentence.value.id);
  return idx >= 0 ? idx : 0;
});
const reviewPos = computed(() => currentIdx.value);
const canPrev = computed(() => currentIdx.value > 0);
const canNext = computed(() => currentIdx.value < activeListIds.value.length - 1);
const navIndexLabel = computed(() => `${currentIdx.value + 1} / ${activeListIds.value.length}`);

const predicateIds = computed(() =>
  sentence.value.chunks.filter((c) => c.isPredicate).map((c) => c.id)
);
const step1Cleared = computed(() =>
  predicateIds.value.length > 0 && predicateIds.value.every((id) => foundPredicateIds.value.includes(id))
);

const foldableIds = computed(() =>
  sentence.value.chunks.filter((c) => c.foldable).map((c) => c.id)
);
const allFolded = computed(() =>
  foldableIds.value.length > 0 && foldableIds.value.every((id) => foldedIds.value.includes(id))
);

const activeRolesInSentence = computed<SyntaxChunkRole[]>(() => {
  const seen = new Set<SyntaxChunkRole>();
  const out: SyntaxChunkRole[] = [];
  for (const chunk of sentence.value.chunks) {
    if (!seen.has(chunk.role)) {
      seen.add(chunk.role);
      out.push(chunk.role);
    }
  }
  return out;
});

function resetInteractiveState() {
  step.value = 1;
  foundPredicateIds.value = [];
  wrongAttemptId.value = '';
  wrongHistoryIds.value = [];
  step1Feedback.value = '';
  step1FeedbackType.value = 'info';
  foldedIds.value = [];
  selfTranslation.value = '';
  translationRevealed.value = false;
  gradedThisRound.value = false;
  lastPickedGrade.value = null;
  gradeFeedback.value = '';
}

watch(() => sentence.value.id, () => {
  resetInteractiveState();
});

function diffStars(diff: 1 | 2 | 3): string {
  return diff === 1 ? '★☆☆ 基础' : diff === 2 ? '★★☆ 标准' : '★★★ 硬骨头';
}

function statusLabel(status: SyntaxCardStatus): string {
  if (status === 'due') return '待回炉';
  if (status === 'mastered') return '已掌握';
  if (status === 'learning') return '学习中';
  return '新句';
}

function jumpStep(target: 1 | 2 | 3 | 4) {
  step.value = target;
  if (settings.haptic) void playTapFeedback();
}

function pickChunkForStep1(chunk: SyntaxChunk) {
  if (settings.haptic) void playTapFeedback();
  if (chunk.isPredicate) {
    if (!foundPredicateIds.value.includes(chunk.id)) {
      foundPredicateIds.value = [...foundPredicateIds.value, chunk.id];
    }
    wrongAttemptId.value = '';
    if (predicateIds.value.every((id) => foundPredicateIds.value.includes(id))) {
      step1FeedbackType.value = 'ok';
      step1Feedback.value = `精准命中核心谓语！${chunk.note ? chunk.note : '整句骨架已经锁死，继续去折叠枝叶吧。'}`;
    } else {
      step1FeedbackType.value = 'ok';
      step1Feedback.value = `找对了「${chunk.text}」（${chunk.label}），本句还有剩余核心谓语部分待点选！`;
    }
    return;
  }
  wrongAttemptId.value = chunk.id;
  if (!wrongHistoryIds.value.includes(chunk.id)) {
    wrongHistoryIds.value = [...wrongHistoryIds.value, chunk.id];
  }
  step1FeedbackType.value = 'warn';
  step1Feedback.value = `「${chunk.text}」属于【${chunk.label}】${chunk.note ? `（${chunk.note}）` : ''}，不是主句核心谓语，再找找真正的动作核心！`;
}

function revealPredicates() {
  if (settings.haptic) void playTapFeedback();
  foundPredicateIds.value = [...predicateIds.value];
  wrongAttemptId.value = '';
  const labels = sentence.value.chunks.filter((c) => c.isPredicate).map((c) => `「${c.text}」`).join(' + ');
  step1FeedbackType.value = 'info';
  step1Feedback.value = `已揭晓核心谓语：${labels}。记住它的位置，马上进入 Step 2 折掉修饰枝叶！`;
}

function toggleFoldChunk(chunk: SyntaxChunk) {
  if (!chunk.foldable) return;
  if (settings.haptic) void playTapFeedback();
  if (foldedIds.value.includes(chunk.id)) {
    foldedIds.value = foldedIds.value.filter((id) => id !== chunk.id);
  } else {
    foldedIds.value = [...foldedIds.value, chunk.id];
  }
}

function toggleFoldAll() {
  if (settings.haptic) void playTapFeedback();
  if (allFolded.value) {
    foldedIds.value = [];
  } else {
    foldedIds.value = [...foldableIds.value];
  }
}

function revealTranslation() {
  if (settings.haptic) void playTapFeedback();
  translationRevealed.value = true;
}

function submitGrade(grade: Grade) {
  if (settings.haptic) void playTapFeedback();
  translationRevealed.value = true;
  const updated = syntax.gradeSentence(sentence.value.id, grade);
  gradedThisRound.value = true;
  lastPickedGrade.value = grade;
  const nextLabel = updated.interval <= 1 ? '明天（1 天后）回炉' : `${updated.interval} 天后自动回炉`;
  const verb = grade === 'forgot' ? '已记入重点巩固' : grade === 'fuzzy' ? '已安排巩固复习' : '已记入掌握曲线';
  gradeFeedback.value = `${verb} · 下次复习：${nextLabel}（EF ${updated.ef.toFixed(2)}）`;
}

function goPrev() {
  if (!canPrev.value) return;
  if (settings.haptic) void playTapFeedback();
  const prevId = activeListIds.value[currentIdx.value - 1];
  syntax.openSentenceInWorkshop(prevId, { keepReviewMode: syntax.reviewMode });
}

function goNext() {
  if (!canNext.value) return;
  if (settings.haptic) void playTapFeedback();
  const nextId = activeListIds.value[currentIdx.value + 1];
  syntax.openSentenceInWorkshop(nextId, { keepReviewMode: syntax.reviewMode });
}

function exitReview() {
  if (settings.haptic) void playTapFeedback();
  syntax.exitReviewRound();
}

function askAiTutor() {
  if (settings.haptic) void playTapFeedback();
  emit('ask-ai', sentence.value, step.value);
}
</script>

<style scoped>
.ws-section { display: flex; flex-direction: column; gap: 16rpx; }

.ws-review-banner {
  padding: 16rpx 22rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14rpx;
  border-color: rgba(var(--accent-rgb), 0.36);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.16), var(--surface) 76%);
}
.ws-review-copy { display: flex; align-items: center; gap: 12rpx; min-width: 0; }
.ws-review-tag {
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  font-size: 19rpx;
  font-weight: 760;
}
.ws-review-progress { font-size: 22rpx; font-weight: 700; color: var(--text); }
.ws-review-exit {
  margin: 0;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 680;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.ws-review-exit::after { border: 0; }
.ws-review-exit:active { transform: scale(.94); }

.ws-meta-card { padding: 20rpx 22rpx; display: flex; flex-direction: column; gap: 12rpx; }
.ws-meta-top { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; }
.ws-badges { display: flex; align-items: center; flex-wrap: wrap; gap: 8rpx; min-width: 0; }
.ws-topic-pill,
.ws-diff-pill,
.ws-status-pill {
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  font-size: 19rpx;
  font-weight: 720;
  line-height: 1.25;
}
.ws-topic-pill { background: rgba(var(--accent-rgb), 0.14); color: var(--accent-ink); }
.ws-diff-pill.is-d1 { background: rgba(16, 185, 129, 0.14); color: #047857; }
.ws-diff-pill.is-d2 { background: rgba(245, 158, 11, 0.15); color: #b45309; }
.ws-diff-pill.is-d3 { background: rgba(239, 68, 68, 0.14); color: #b91c1c; }
.ws-status-pill.is-new { background: var(--surface-soft); color: var(--text-secondary); border: 1rpx solid var(--line); }
.ws-status-pill.is-due { background: rgba(244, 63, 94, 0.15); color: #e11d48; }
.ws-status-pill.is-learning { background: rgba(245, 158, 11, 0.16); color: #b45309; }
.ws-status-pill.is-mastered { background: rgba(16, 185, 129, 0.16); color: #047857; }

.ws-ai-btn {
  flex: 0 0 auto;
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.36);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.18), rgba(var(--accent-2-rgb), 0.12));
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 740;
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.ws-ai-btn::after { border: 0; }
.ws-ai-btn:active { transform: scale(.94); }

.ws-tags-row { display: flex; flex-wrap: wrap; gap: 8rpx; }
.ws-tag-chip { font-size: 19rpx; color: var(--text-secondary); }

.ws-nav-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 8rpx;
  border-top: 1rpx solid var(--line);
}
.ws-nav-btn {
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 21rpx;
  font-weight: 700;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.ws-nav-btn::after { border: 0; }
.ws-nav-btn:active { transform: scale(.95); }
.ws-nav-btn[disabled] { opacity: .42; }
.ws-nav-counter { font-size: 22rpx; font-weight: 700; color: var(--text-secondary); font-variant-numeric: tabular-nums; }

.ws-stepper {
  padding: 10rpx;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8rpx;
}
.ws-step-btn {
  margin: 0;
  padding: 12rpx 6rpx;
  border-radius: 16rpx;
  border: 1rpx solid transparent;
  background: transparent;
  color: var(--text-secondary);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4rpx;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.ws-step-btn::after { border: 0; }
.ws-step-btn:active { transform: scale(.95); }
.ws-step-btn.is-active {
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.22), rgba(var(--accent-2-rgb), 0.14));
  border-color: rgba(var(--accent-rgb), 0.36);
  color: var(--accent-ink);
}
.ws-step-btn.is-done:not(.is-active) { color: var(--success); }
.ws-step-num { font-size: 24rpx; font-weight: 800; line-height: 1; }
.ws-step-label { font-size: 19rpx; font-weight: 700; white-space: nowrap; }

.ws-stage { padding: 24rpx; display: flex; flex-direction: column; gap: 18rpx; }
.ws-stage-head { display: flex; flex-direction: column; gap: 6rpx; }
.ws-stage-title { font-size: 29rpx; font-weight: 760; color: var(--text); }
.ws-stage-hint { font-size: 21rpx; line-height: 1.45; color: var(--text-secondary); }

.ws-chunk-board { display: flex; flex-wrap: wrap; gap: 12rpx; align-items: stretch; }
.ws-chunk-token {
  margin: 0;
  padding: 14rpx 18rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  text-align: left;
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6rpx;
  line-height: 1.45;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease;
}
.ws-chunk-token::after { border: 0; }
.ws-chunk-token:active { transform: scale(.96); }
.ws-chunk-text { font-size: 26rpx; line-height: 1.5; color: inherit; }
.ws-chunk-badge {
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 730;
}
.ws-chunk-badge.is-ok { background: rgba(16, 185, 129, 0.20); color: #047857; }
.ws-chunk-badge.is-warn { background: rgba(245, 158, 11, 0.20); color: #b45309; }

.ws-chunk-token.is-hit {
  border-color: rgba(16, 185, 129, 0.62);
  background: rgba(16, 185, 129, 0.16);
}
.ws-chunk-token.is-miss {
  border-color: rgba(239, 68, 68, 0.56);
  background: rgba(239, 68, 68, 0.12);
}
.ws-chunk-token.is-checked-non-pred {
  border-color: rgba(245, 158, 11, 0.42);
  opacity: 0.85;
}

.ws-feedback {
  padding: 14rpx 18rpx;
  border-radius: 16rpx;
  font-size: 22rpx;
  line-height: 1.5;
  font-weight: 620;
}
.ws-feedback.is-ok { background: rgba(16, 185, 129, 0.14); color: #047857; border: 1rpx solid rgba(16, 185, 129, 0.34); }
.ws-feedback.is-warn { background: rgba(245, 158, 11, 0.14); color: #b45309; border: 1rpx solid rgba(245, 158, 11, 0.34); }
.ws-feedback.is-info { background: rgba(var(--accent-rgb), 0.12); color: var(--accent-ink); border: 1rpx solid rgba(var(--accent-rgb), 0.28); }
.ws-feedback-text { color: inherit; }

/* Step 2 folding */
.ws-fold-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; flex-wrap: wrap; }
.ws-fold-toggle-btn {
  margin: 0;
  padding: 12rpx 22rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.38);
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  font-size: 22rpx;
  font-weight: 740;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.ws-fold-toggle-btn::after { border: 0; }
.ws-fold-toggle-btn:active { transform: scale(.95); }
.ws-fold-stat { font-size: 21rpx; color: var(--text-secondary); font-weight: 650; }

.ws-chunk-token.is-foldable { border-style: dashed; }
.ws-chunk-token.is-folded {
  padding: 10rpx 16rpx;
  opacity: 0.72;
  border-style: dashed;
}
.ws-chunk-token.is-core-glow {
  border-color: rgba(var(--accent-rgb), 0.52);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.16), var(--surface-soft));
}
.ws-folded-pill { font-size: 20rpx; font-weight: 700; color: var(--text-secondary); }
.ws-chunk-role-mini {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  font-size: 17rpx;
  font-weight: 720;
}

.ws-trunk-reveal {
  padding: 18rpx 20rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.ws-trunk-reveal.is-emphasized {
  border-color: rgba(16, 185, 129, 0.44);
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.12), var(--surface-soft));
}
.ws-trunk-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; flex-wrap: wrap; }
.ws-trunk-badge {
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(16, 185, 129, 0.18);
  color: #047857;
  font-size: 19rpx;
  font-weight: 750;
}
.ws-trunk-tip { font-size: 19rpx; color: var(--text-secondary); }
.ws-trunk-en { font-size: 26rpx; font-weight: 700; color: var(--text); line-height: 1.5; }
.ws-trunk-zh { font-size: 23rpx; color: var(--text-secondary); line-height: 1.5; }

/* Step 3 color & tree */
.ws-legend { display: flex; align-items: center; gap: 8rpx; overflow-x: auto; padding-bottom: 4rpx; }
.ws-legend-chip {
  flex: 0 0 auto;
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  font-size: 19rpx;
  font-weight: 720;
}
.ws-color-sentence {
  padding: 18rpx 20rpx;
  border-radius: 18rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  font-size: 26rpx;
  line-height: 1.8;
}
.ws-color-seg { border-radius: 6rpx; padding: 2rpx 4rpx; }

.ws-tree-list { display: flex; flex-direction: column; gap: 12rpx; }
.ws-tree-node {
  padding: 16rpx 18rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  border-left-width: 6rpx;
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.ws-tree-node.is-lvl-1 { margin-left: 22rpx; }
.ws-tree-node.is-lvl-2 { margin-left: 44rpx; }
.ws-tree-head { display: flex; align-items: center; gap: 10rpx; }
.ws-tree-badge { padding: 2rpx 10rpx; border-radius: 999rpx; font-size: 18rpx; font-weight: 740; }
.ws-tree-depth { font-size: 18rpx; color: var(--text-secondary); }
.ws-tree-en { font-size: 24rpx; font-weight: 680; color: var(--text); line-height: 1.45; }
.ws-tree-explain { font-size: 22rpx; color: var(--text-secondary); line-height: 1.5; }

.ws-keypoint {
  padding: 16rpx 18rpx;
  border-radius: 16rpx;
  background: rgba(var(--accent-rgb), 0.11);
  border: 1rpx solid rgba(var(--accent-rgb), 0.28);
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.ws-keypoint-tag { font-size: 20rpx; font-weight: 760; color: var(--accent-ink); }
.ws-keypoint-text { font-size: 23rpx; line-height: 1.55; color: var(--text); }

/* Role color palette */
.is-role-subject { color: #1d4ed8; background: rgba(37, 99, 235, 0.12); border-left-color: #2563eb; }
.is-role-predicate { color: #047857; background: rgba(5, 150, 105, 0.14); border-left-color: #059669; }
.is-role-object { color: #6d28d9; background: rgba(124, 58, 237, 0.12); border-left-color: #7c3aed; }
.is-role-attributive { color: #b45309; background: rgba(217, 119, 6, 0.13); border-left-color: #d97706; }
.is-role-adverbial { color: #0e7490; background: rgba(8, 145, 178, 0.13); border-left-color: #0891b2; }
.is-role-appositive { color: #be185d; background: rgba(219, 39, 119, 0.13); border-left-color: #db2777; }
.is-role-non_finite { color: #c2410c; background: rgba(234, 88, 12, 0.13); border-left-color: #ea580c; }
.is-role-connector { color: #475569; background: rgba(100, 116, 139, 0.12); border-left-color: #64748b; }

/* Step 4 translation & SM-2 grading */
.ws-original-ref {
  padding: 16rpx 18rpx;
  border-radius: 16rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  font-size: 25rpx;
  line-height: 1.6;
  color: var(--text);
}
.ws-self-box { width: 100%; }
.ws-self-input {
  width: 100%;
  min-height: 96rpx;
  padding: 16rpx 18rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 24rpx;
  line-height: 1.5;
}
.ws-reveal-btn { width: 100%; margin: 0; font-size: 25rpx; }

.ws-trans-card {
  padding: 16rpx 18rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.ws-trans-card.is-literal { background: var(--surface-soft); }
.ws-trans-card.is-idiomatic {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.13), var(--surface-soft));
  border-color: rgba(16, 185, 129, 0.36);
}
.ws-trans-label { font-size: 20rpx; font-weight: 750; color: var(--text-secondary); }
.ws-trans-card.is-idiomatic .ws-trans-label { color: #047857; }
.ws-trans-text { font-size: 25rpx; line-height: 1.65; color: var(--text); }

.ws-tip-box {
  padding: 16rpx 18rpx;
  border-radius: 16rpx;
  background: rgba(245, 158, 11, 0.12);
  border: 1rpx solid rgba(245, 158, 11, 0.30);
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.ws-tip-tag { font-size: 20rpx; font-weight: 750; color: #b45309; }
.ws-tip-text { font-size: 22rpx; line-height: 1.55; color: var(--text); }

.ws-grade-block {
  margin-top: 4rpx;
  padding-top: 16rpx;
  border-top: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.ws-grade-title { font-size: 22rpx; font-weight: 740; color: var(--text-secondary); }
.ws-grade-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12rpx; }
.ws-grade-btn {
  margin: 0;
  padding: 16rpx 10rpx;
  border-radius: 18rpx;
  flex-direction: column;
  gap: 4rpx;
  min-height: 92rpx;
  background: var(--surface-soft);
}
.ws-grade-btn.is-forgot { border-color: rgba(239, 68, 68, 0.36); color: #dc2626; }
.ws-grade-btn.is-fuzzy { border-color: rgba(245, 158, 11, 0.38); color: #b45309; }
.ws-grade-btn.is-known { border-color: rgba(16, 185, 129, 0.40); color: #047857; }
.ws-grade-btn.is-picked.is-forgot { background: rgba(239, 68, 68, 0.16); }
.ws-grade-btn.is-picked.is-fuzzy { background: rgba(245, 158, 11, 0.16); }
.ws-grade-btn.is-picked.is-known { background: rgba(16, 185, 129, 0.18); }
.ws-grade-main { font-size: 24rpx; font-weight: 760; }
.ws-grade-sub { font-size: 18rpx; opacity: .82; }

.ws-grade-receipt {
  padding: 14rpx 16rpx;
  border-radius: 14rpx;
  background: rgba(var(--accent-rgb), 0.12);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}
.ws-grade-receipt-text { flex: 1; font-size: 21rpx; font-weight: 660; color: var(--accent-ink); line-height: 1.4; }
.ws-next-inline-btn {
  flex: 0 0 auto;
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 0;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  font-size: 21rpx;
  font-weight: 740;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.ws-next-inline-btn::after { border: 0; }
.ws-next-inline-btn:active { transform: scale(.94); }

.ws-stage-actions { display: flex; align-items: center; gap: 12rpx; margin-top: 4rpx; }
.ws-act-sec { flex: 0 0 auto; margin: 0; min-height: 78rpx; padding: 0 22rpx; font-size: 22rpx; }
.ws-act-pri { flex: 1; margin: 0; min-height: 78rpx; padding: 0 22rpx; font-size: 23rpx; }
</style>

<style>
html[data-theme="dark"] .syntax-panel .ws-diff-pill.is-d1,
html.has-photo.photo-dark .syntax-panel .ws-diff-pill.is-d1,
html[data-theme="dark"] .syntax-panel .ws-status-pill.is-mastered,
html.has-photo.photo-dark .syntax-panel .ws-status-pill.is-mastered,
html[data-theme="dark"] .syntax-panel .ws-chunk-badge.is-ok,
html.has-photo.photo-dark .syntax-panel .ws-chunk-badge.is-ok,
html[data-theme="dark"] .syntax-panel .ws-feedback.is-ok,
html.has-photo.photo-dark .syntax-panel .ws-feedback.is-ok,
html[data-theme="dark"] .syntax-panel .ws-trunk-badge,
html.has-photo.photo-dark .syntax-panel .ws-trunk-badge,
html[data-theme="dark"] .syntax-panel .ws-trans-card.is-idiomatic .ws-trans-label,
html.has-photo.photo-dark .syntax-panel .ws-trans-card.is-idiomatic .ws-trans-label,
html[data-theme="dark"] .syntax-panel .ws-grade-btn.is-known,
html.has-photo.photo-dark .syntax-panel .ws-grade-btn.is-known { color: #6ee7b7; }

html[data-theme="dark"] .syntax-panel .ws-diff-pill.is-d2,
html.has-photo.photo-dark .syntax-panel .ws-diff-pill.is-d2,
html[data-theme="dark"] .syntax-panel .ws-status-pill.is-learning,
html.has-photo.photo-dark .syntax-panel .ws-status-pill.is-learning,
html[data-theme="dark"] .syntax-panel .ws-chunk-badge.is-warn,
html.has-photo.photo-dark .syntax-panel .ws-chunk-badge.is-warn,
html[data-theme="dark"] .syntax-panel .ws-feedback.is-warn,
html.has-photo.photo-dark .syntax-panel .ws-feedback.is-warn,
html[data-theme="dark"] .syntax-panel .ws-tip-tag,
html.has-photo.photo-dark .syntax-panel .ws-tip-tag,
html[data-theme="dark"] .syntax-panel .ws-grade-btn.is-fuzzy,
html.has-photo.photo-dark .syntax-panel .ws-grade-btn.is-fuzzy { color: #fcd34d; }

html[data-theme="dark"] .syntax-panel .ws-diff-pill.is-d3,
html.has-photo.photo-dark .syntax-panel .ws-diff-pill.is-d3,
html[data-theme="dark"] .syntax-panel .ws-status-pill.is-due,
html.has-photo.photo-dark .syntax-panel .ws-status-pill.is-due,
html[data-theme="dark"] .syntax-panel .ws-grade-btn.is-forgot,
html.has-photo.photo-dark .syntax-panel .ws-grade-btn.is-forgot { color: #fda4af; }

html[data-theme="dark"] .syntax-panel .is-role-subject,
html.has-photo.photo-dark .syntax-panel .is-role-subject { color: #93c5fd; background: rgba(59, 130, 246, 0.22); }
html[data-theme="dark"] .syntax-panel .is-role-predicate,
html.has-photo.photo-dark .syntax-panel .is-role-predicate { color: #6ee7b7; background: rgba(16, 185, 129, 0.24); }
html[data-theme="dark"] .syntax-panel .is-role-object,
html.has-photo.photo-dark .syntax-panel .is-role-object { color: #d8b4fe; background: rgba(168, 85, 247, 0.22); }
html[data-theme="dark"] .syntax-panel .is-role-attributive,
html.has-photo.photo-dark .syntax-panel .is-role-attributive { color: #fcd34d; background: rgba(245, 158, 11, 0.22); }
html[data-theme="dark"] .syntax-panel .is-role-adverbial,
html.has-photo.photo-dark .syntax-panel .is-role-adverbial { color: #67e8f9; background: rgba(6, 182, 212, 0.22); }
html[data-theme="dark"] .syntax-panel .is-role-appositive,
html.has-photo.photo-dark .syntax-panel .is-role-appositive { color: #f9a8d4; background: rgba(236, 72, 153, 0.22); }
html[data-theme="dark"] .syntax-panel .is-role-non_finite,
html.has-photo.photo-dark .syntax-panel .is-role-non_finite { color: #fdba74; background: rgba(249, 115, 22, 0.22); }
html[data-theme="dark"] .syntax-panel .is-role-connector,
html.has-photo.photo-dark .syntax-panel .is-role-connector { color: #cbd5e1; background: rgba(148, 163, 184, 0.20); }

html.glass-off .syntax-panel .ws-stage,
html.glass-off .syntax-panel .ws-meta-card,
html.glass-off .syntax-panel .ws-stepper,
html.glass-off .syntax-panel .ws-review-banner { background: var(--surface-strong); }
</style>
