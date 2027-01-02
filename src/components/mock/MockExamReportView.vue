<template>
  <view class="mock-report">
    <!-- 顶栏 -->
    <view class="top-bar report-top-bar">
      <BackButton :size="22" @click="emit('back-hub')" />
      <view class="report-heading">
        <view class="top-title">考场复盘报告</view>
        <view class="top-subtitle">{{ attempt.paperTitle }}</view>
      </view>
      <button class="secondary-button report-retake-btn" @click="emit('retake', attempt.paperId)">
        再考一次
      </button>
    </view>

    <!-- ① 总分成绩单 Hero 卡 -->
    <view class="score-hero glass-card fade-up">
      <view class="hero-top">
        <view class="hero-left">
          <view class="hero-kicker">
            <text>{{ attempt.mode === 'strict' ? '严格考场模式' : '练习计时模式' }}</text>
            <text>·</text>
            <text>{{ formatDate(attempt.submittedAt) }}</text>
          </view>
          <view class="hero-score-row">
            <text class="hero-score serif">{{ attempt.totalScore }}</text>
            <text class="hero-max">/ 100 分</text>
          </view>
          <view class="hero-status-line">
            <text class="status-chip is-obj">客观 {{ attempt.objectiveScore }}/60</text>
            <text class="status-chip" :class="attempt.subjectiveFullyGraded ? 'is-done' : 'is-pending'">
              {{ attempt.subjectiveFullyGraded ? `主观 ${subjectiveEarnedScore}/40` : `主观已评 ${subjectiveEarnedScore}/40 · 待补评` }}
            </text>
          </view>
        </view>

        <view class="hero-right">
          <view class="hero-stat">
            <text class="hstat-val serif">{{ formatMinutesLabel(attempt.usedSeconds) }}</text>
            <text class="hstat-lbl">总用时 / 180m</text>
          </view>
          <view class="hero-stat">
            <text class="hstat-val serif">{{ objectiveAccuracy }}%</text>
            <text class="hstat-lbl">客观正确率 ({{ attempt.objectiveCorrectCount }}/{{ attempt.objectiveTotalCount }})</text>
          </view>
        </view>
      </view>

      <!-- 快捷生态闭环按钮条 -->
      <view class="hero-actions">
        <button
          class="primary-button hero-act-btn"
          :disabled="Boolean(gradingTarget)"
          @click="emit('grade-all-ai')"
        >
          <AppIcon name="sparkles" :size="16" />
          <text>{{ gradingTarget ? (gradingStatus || 'AI 精批中…') : 'AI 一键批改 3 项主观题' }}</text>
        </button>

        <button
          v-if="attempt.wrongQuestionIds.length > 0"
          class="secondary-button hero-act-btn"
          @click="emit('sync-mistakes')"
        >
          <AppIcon name="target" :size="16" />
          <text>{{ attempt.mistakesSyncedAt ? `已同步错题本 (${attempt.wrongQuestionIds.length} 题)` : `一键同步 ${attempt.wrongQuestionIds.length} 道错题到错题本` }}</text>
        </button>
      </view>

      <view v-if="gradingError" class="grade-err-box">
        <text class="grade-err-text">{{ gradingError }}</text>
        <button class="grade-err-btn" @click="emit('open-ai-setup')">配置 AI</button>
      </view>
    </view>

    <!-- 复盘分区切换（总览与节奏 | 主观批改 | 逐题解析） -->
    <view class="report-tabs glass-card" role="tablist">
      <button
        class="rtab-btn"
        :class="{ 'is-active': activeTab === 'overview' }"
        @click="activeTab = 'overview'"
      >成绩与耗时复盘</button>
      <button
        class="rtab-btn"
        :class="{ 'is-active': activeTab === 'subjective' }"
        @click="activeTab = 'subjective'"
      >
        主观判分
        <text v-if="!attempt.subjectiveFullyGraded" class="rtab-dot" />
      </button>
      <button
        class="rtab-btn"
        :class="{ 'is-active': activeTab === 'review' }"
        @click="activeTab = 'review'"
      >逐题解析 ({{ attempt.wrongQuestionIds.length }}错)</button>
    </view>

    <!-- ════════════════ TAB 1：多维成绩与黄金耗时对比 ════════════════ -->
    <view v-if="activeTab === 'overview'" class="report-panel">
      <!-- 各题型得分率条形图 -->
      <view class="report-card glass-card">
        <view class="rc-head">
          <view class="rc-title">各题型得分率分布</view>
          <text class="rc-note">100 分制分项核算</text>
        </view>
        <view class="bar-list">
          <view v-for="item in sectionSummaries" :key="item.sectionId" class="bar-row">
            <view class="bar-label-row">
              <text class="bar-name">{{ item.shortLabel }}</text>
              <text class="bar-score serif">
                {{ item.graded ? `${item.earned} / ${item.max} 分` : `待评分 / ${item.max} 分` }}
                <text v-if="item.graded" class="bar-pct">({{ Math.round((item.earned / item.max) * 100) }}%)</text>
              </text>
            </view>
            <view class="bar-track">
              <view
                class="bar-fill"
                :class="scoreBarTone(item)"
                :style="{ width: `${item.graded ? Math.min(100, Math.round((item.earned / item.max) * 100)) : 0}%` }"
              />
            </view>
          </view>
        </view>
      </view>

      <!-- 核心复盘：实际耗时 vs 英语二黄金建议耗时 -->
      <view class="report-card glass-card">
        <view class="rc-head">
          <view class="rc-title">各题型耗时 vs 英语二黄金基准</view>
          <text class="rc-note">基准：15 / 70 / 15 / 25 / 15 / 35 + 5m 机动</text>
        </view>

        <view class="pace-headline">{{ paceReport.headline }}</view>

        <view class="pace-list">
          <view v-for="p in paceReport.items" :key="p.sectionId" class="pace-item">
            <view class="pace-top">
              <view class="pace-name-wrap">
                <text class="pace-name">{{ p.shortLabel }}</text>
                <text class="pace-badge" :class="`is-${p.status}`">{{ p.statusLabel }}</text>
              </view>
              <text class="pace-nums serif">
                实际 {{ formatMinutesLabel(p.actualSeconds) }} / 建议 {{ p.recommendedMinutes }}m
              </text>
            </view>

            <!-- 双进度条对比：实际耗时 vs 建议基准 -->
            <view class="pace-bars">
              <view class="pbar-line">
                <text class="pbar-tag">实际</text>
                <view class="pbar-track">
                  <view
                    class="pbar-fill is-actual"
                    :class="`is-${p.status}`"
                    :style="{ width: `${paceWidthPercent(p.actualSeconds, maxPaceScaleSec)}%` }"
                  />
                </view>
              </view>
              <view class="pbar-line">
                <text class="pbar-tag">建议</text>
                <view class="pbar-track">
                  <view
                    class="pbar-fill is-bench"
                    :style="{ width: `${paceWidthPercent(p.recommendedSeconds, maxPaceScaleSec)}%` }"
                  />
                </view>
              </view>
            </view>

            <view class="pace-advice">{{ p.advice }}</view>
          </view>

          <!-- 机动检查时间 -->
          <view class="pace-buffer">
            <text class="pb-label">机动检查余量（参考基准 5m）</text>
            <text class="pb-val serif" :class="paceReport.bufferSeconds >= 300 ? 'is-ok' : 'is-warn'">
              剩余 {{ formatMinutesLabel(paceReport.bufferSeconds) }}
            </text>
          </view>
        </view>
      </view>
    </view>

    <!-- ════════════════ TAB 2：主观题 40 分双轨判分（AI 精批 + 离线自评） ════════════════ -->
    <view v-else-if="activeTab === 'subjective'" class="report-panel">
      <view
        v-for="sub in subjectiveCards"
        :key="sub.key"
        class="subj-card glass-card"
      >
        <view class="subj-head">
          <view>
            <view class="subj-title">{{ sub.label }}（满分 {{ sub.maxScore }} 分）</view>
            <view class="subj-sub">{{ sub.topicTitle }}</view>
          </view>
          <view class="subj-score-pill" :class="sub.eval.mode === 'ungraded' ? 'is-ungraded' : 'is-graded'">
            {{ sub.eval.mode === 'ungraded' ? '未评分' : `${sub.eval.score} / ${sub.maxScore} 分` }}
          </view>
        </view>

        <!-- 我的考场作答 -->
        <view class="subj-block">
          <view class="subj-block-lbl">我的考场作答（{{ sub.countText }}）</view>
          <view class="subj-draft-text" :class="{ 'is-empty': !sub.draftText }">
            {{ sub.draftText || '（本次模考未填写内容）' }}
          </view>
        </view>

        <!-- AI 批改按钮 + 参考范文折叠 -->
        <view class="subj-actions">
          <button
            class="primary-button subj-ai-btn"
            :disabled="Boolean(gradingTarget) || !sub.draftText"
            @click="emit('grade-one-ai', sub.key)"
          >
            <AppIcon name="sparkles" :size="15" />
            <text>{{ gradingTarget === sub.key ? 'AI 精批中…' : sub.eval.aiReport ? '重新 AI 精批' : 'AI 官方五档精批' }}</text>
          </button>
          <button
            class="secondary-button subj-ref-btn"
            @click="toggleRefOpen(sub.key)"
          >
            {{ refOpenMap[sub.key] ? '收起参考范本' : '对照参考译文/范文' }}
          </button>
        </view>

        <!-- AI 精批结果展示 -->
        <view v-if="sub.eval.aiReport" class="ai-report-box">
          <view class="air-head">
            <text class="air-band">{{ sub.eval.aiReport.bandLabel }}</text>
            <view class="air-head-right">
              <text class="air-score serif">AI 预估 {{ sub.eval.aiReport.score }} / {{ sub.eval.aiReport.maxScore }} 分</text>
              <button
                v-if="sub.key !== 'translation' && sub.eval.aiReport.referenceModel"
                class="vault-mini-btn"
                @click="emitSaveVault(sub.key, sub.eval.aiReport.referenceModel, `${sub.topicTitle} · AI精批范文`, '模考AI范文')"
              >存入写作语料库</button>
            </view>
          </view>
          <view class="air-comment">{{ sub.eval.aiReport.overallComment }}</view>

          <view v-if="sub.eval.aiReport.corrections.length > 0" class="air-list">
            <text class="air-subhead">扣分点与高分修改建议</text>
            <view
              v-for="(c, cIdx) in sub.eval.aiReport.corrections"
              :key="cIdx"
              class="air-corr"
            >
              <text class="air-orig">原句：{{ c.original }}</text>
              <text class="air-issue">诊断：{{ c.issue }}</text>
              <view class="air-imp-row">
                <text class="air-imp">升级：{{ c.improved }}</text>
                <button
                  v-if="sub.key !== 'translation' && c.improved"
                  class="vault-mini-btn"
                  @click="emitSaveVault(sub.key, c.improved, c.issue, '模考AI润色')"
                >存入写作语料库</button>
              </view>
            </view>
          </view>

          <view v-if="sub.eval.aiReport.vocabUpgrades.length > 0" class="air-list">
            <text class="air-subhead">高分词汇替换升级</text>
            <view v-for="(v, vIdx) in sub.eval.aiReport.vocabUpgrades" :key="vIdx" class="air-upg">
              <view class="air-imp-row">
                <text class="air-upg-head">{{ v.original }} → {{ v.upgraded }}</text>
                <button
                  v-if="sub.key !== 'translation' && (v.example || v.upgraded)"
                  class="vault-mini-btn"
                  @click="emitSaveVault(sub.key, v.example || v.upgraded, `${v.original} → ${v.upgraded}${v.reason ? '：' + v.reason : ''}`, '模考高分替换')"
                >存入语料库</button>
              </view>
              <text v-if="v.reason" class="air-upg-sub">{{ v.reason }}</text>
            </view>
          </view>
        </view>

        <!-- 参考译文/范文与采分要点 -->
        <view v-if="refOpenMap[sub.key]" class="ref-box">
          <view class="ref-head">
            <text class="ref-title">标准参考{{ sub.key === 'translation' ? '译文' : '范文' }}</text>
            <button
              v-if="sub.key === 'translation' && resolvedPaper"
              class="syntax-mini-btn"
              @click="emit('send-to-syntax', firstLongSentence(resolvedPaper.translation.sourceParagraph))"
            >带入句法拆解</button>
            <button
              v-else-if="sub.key !== 'translation' && sub.referenceText"
              class="vault-mini-btn"
              @click="emitSaveVault(sub.key, sub.referenceText, `${sub.topicTitle} · 标准参考范文`, '模考范文')"
            >存入写作语料库</button>
          </view>
          <view class="ref-content serif">{{ sub.referenceText }}</view>
          <view v-if="sub.keyPoints.length > 0" class="ref-points">
            <text class="ref-pt-head">官方采分 / 写作要点</text>
            <text v-for="(pt, pIdx) in sub.keyPoints" :key="pIdx" class="ref-pt-item">
              {{ pIdx + 1 }}. {{ pt }}
            </text>
          </view>
        </view>

        <!-- 离线手动自评打分区（无网/无 AI 兜底） -->
        <view class="manual-box">
          <view class="manual-head">
            <text class="manual-title">离线手动自评（步长 0.5 分）</text>
            <text class="manual-cur serif">{{ manualScores[sub.key] }} / {{ sub.maxScore }} 分</text>
          </view>
          <view class="manual-stepper">
            <button class="step-btn" @click="adjustManualScore(sub.key, -1, sub.maxScore)">-1</button>
            <button class="step-btn" @click="adjustManualScore(sub.key, -0.5, sub.maxScore)">-0.5</button>
            <view class="manual-quick">
              <button
                v-for="preset in sub.presets"
                :key="preset"
                class="preset-chip"
                :class="{ 'is-on': manualScores[sub.key] === preset }"
                @click="manualScores[sub.key] = preset"
              >{{ preset }}分</button>
            </view>
            <button class="step-btn" @click="adjustManualScore(sub.key, 0.5, sub.maxScore)">+0.5</button>
            <button class="step-btn" @click="adjustManualScore(sub.key, 1, sub.maxScore)">+1</button>
          </view>
          <view class="manual-save-row">
            <input
              v-model="manualNotes[sub.key]"
              class="manual-note-input"
              maxlength="200"
              placeholder="选填自评反思（如：漏译定语从句 / 图表数据写准）"
            />
            <button class="secondary-button manual-save-btn" @click="saveManual(sub.key)">
              保存自评
            </button>
          </view>
        </view>
      </view>
    </view>

    <!-- ════════════════ TAB 3：整卷逐题解析（全部 / 仅看错题 + 错题/句法联动） ════════════════ -->
    <view v-else class="report-panel">
      <view class="filter-bar glass-card">
        <view class="filter-mode-row">
          <button
            class="fmode-btn"
            :class="{ 'is-active': reviewFilter === 'wrong' }"
            @click="reviewFilter = 'wrong'"
          >仅看错题 ({{ attempt.wrongQuestionIds.length }})</button>
          <button
            class="fmode-btn"
            :class="{ 'is-active': reviewFilter === 'all' }"
            @click="reviewFilter = 'all'"
          >全部客观题 ({{ attempt.objectiveTotalCount }})</button>
        </view>

        <view class="filter-sec-row" data-horizontal-scroll>
          <button
            v-for="sec in REVIEW_SECTION_FILTERS"
            :key="sec.id"
            class="fsec-chip"
            :class="{ 'is-active': reviewSection === sec.id }"
            @click="reviewSection = sec.id"
          >{{ sec.label }}</button>
        </view>
      </view>

      <view v-if="filteredObjectiveReviews.length === 0" class="empty-review glass-card">
        <text class="empty-title">{{ reviewFilter === 'wrong' ? '本题型范围零错题，太稳啦！' : '暂无可展示题目' }}</text>
        <button v-if="reviewFilter === 'wrong'" class="secondary-button empty-btn" @click="reviewFilter = 'all'">
          查看全部解析
        </button>
      </view>

      <view v-else class="review-list">
        <view
          v-for="item in filteredObjectiveReviews"
          :key="item.question.id"
          class="rev-card glass-card"
          :class="item.isCorrect ? 'is-right' : 'is-wrong'"
        >
          <view class="rev-head">
            <view class="rev-head-left">
              <text class="rev-sec-tag">{{ item.sectionLabel }}</text>
              <text class="rev-num">第 {{ item.question.number }} 题</text>
              <text class="rev-verdict" :class="item.isCorrect ? 'is-right' : 'is-wrong'">
                {{ item.isCorrect ? `✓ +${item.points}分` : '✕ 答错' }}
              </text>
            </view>
            <text class="rev-ans-compare">
              你选 {{ item.userAnswer !== null ? LETTERS[item.userAnswer] : '未答' }} · 正解 {{ LETTERS[item.question.answer] }}
            </text>
          </view>

          <view class="rev-stem serif">{{ item.question.stem }}</view>
          <view v-if="item.question.questionTranslation" class="rev-stem-zh">{{ item.question.questionTranslation }}</view>

          <!-- 选项核对 -->
          <view class="rev-opts">
            <view
              v-for="(opt, oIdx) in item.displayOptions"
              :key="oIdx"
              class="rev-opt"
              :class="{
                'is-correct': oIdx === item.question.answer,
                'is-wrong-pick': item.userAnswer === oIdx && oIdx !== item.question.answer
              }"
            >
              <text class="rev-opt-key">{{ LETTERS[oIdx] }}</text>
              <text class="rev-opt-text serif">{{ opt }}</text>
              <text v-if="oIdx === item.question.answer" class="rev-opt-mark is-ok">正解</text>
              <text v-else-if="item.userAnswer === oIdx" class="rev-opt-mark is-err">误选</text>
            </view>
          </view>

          <!-- 解析与原文证据句 -->
          <view class="rev-exp-box">
            <text class="rev-exp-title">精准解析</text>
            <text class="rev-exp-text">{{ item.question.explanation }}</text>
          </view>

          <view v-if="item.question.evidenceSentence" class="rev-evidence-box">
            <view class="rev-ev-head">
              <text class="rev-ev-lbl">定位关键句（第 {{ item.question.evidenceParagraph + 1 }} 段）</text>
              <view class="rev-ev-actions">
                <button class="ev-mini-btn" @click="copySentence(item.question.evidenceSentence)">复制难句</button>
                <button class="ev-mini-btn is-syntax" @click="emit('send-to-syntax', item.question.evidenceSentence)">
                  带入句法拆解
                </button>
              </view>
            </view>
            <view class="rev-ev-text serif">{{ item.question.evidenceSentence }}</view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import BackButton from '@/components/ui/BackButton.vue';
import {
  buildSectionScoreSummaries,
  countChineseChars,
  countEnglishWords,
  diagnoseExamPace,
  formatMinutesLabel,
  getAllObjectiveQuestions,
  roundHalf,
  splitParagraphSentences,
  type MockExamAttemptRecord,
  type MockExamPaper,
  type MockSectionScoreSummary,
  type MockSubjectiveKey
} from '@/utils/mockExam';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'] as const;

const REVIEW_SECTION_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'cloze', label: '完形' },
  { id: 'readingA', label: '阅读A' },
  { id: 'newType', label: '新题型' }
] as const;

const props = defineProps<{
  attempt: MockExamAttemptRecord;
  paper: MockExamPaper | null;
  gradingTarget: '' | MockSubjectiveKey | 'all';
  gradingStatus: string;
  gradingError: string;
}>();

const emit = defineEmits<{
  'back-hub': [];
  retake: [paperId: string];
  'grade-all-ai': [];
  'grade-one-ai': [key: MockSubjectiveKey];
  'save-manual': [key: MockSubjectiveKey, score: number, note: string];
  'sync-mistakes': [];
  'send-to-syntax': [sentence: string];
  'save-to-writing-vault': [payload: { part: 'small' | 'big'; genre?: string; text: string; chinese?: string; sceneTag?: string }];
  'open-ai-setup': [];
}>();

const activeTab = ref<'overview' | 'subjective' | 'review'>('overview');
const reviewFilter = ref<'wrong' | 'all'>('wrong');
const reviewSection = ref<'all' | 'cloze' | 'readingA' | 'newType'>('all');

const refOpenMap = reactive<Record<MockSubjectiveKey, boolean>>({
  translation: false,
  writingSmall: false,
  writingBig: false
});

const manualScores = reactive<Record<MockSubjectiveKey, number>>({
  translation: 9,
  writingSmall: 7,
  writingBig: 10
});

const manualNotes = reactive<Record<MockSubjectiveKey, string>>({
  translation: '',
  writingSmall: '',
  writingBig: ''
});

function syncManualFromAttempt() {
  const keys: MockSubjectiveKey[] = ['translation', 'writingSmall', 'writingBig'];
  for (const key of keys) {
    const ev = props.attempt.subjectiveEvals[key];
    if (ev && typeof ev.score === 'number') {
      manualScores[key] = ev.score;
    } else {
      manualScores[key] = key === 'writingSmall' ? 7 : 10;
    }
    manualNotes[key] = ev?.selfNote || '';
  }
}

watch(() => props.attempt, syncManualFromAttempt, { immediate: true, deep: true });

const resolvedPaper = computed<MockExamPaper | null>(() => props.attempt.paperSnapshot ?? props.paper);

const objectiveAccuracy = computed(() => {
  const total = props.attempt.objectiveTotalCount || 45;
  return Math.round((props.attempt.objectiveCorrectCount / total) * 100);
});

const subjectiveEarnedScore = computed(() => {
  const keys: MockSubjectiveKey[] = ['translation', 'writingSmall', 'writingBig'];
  let sum = 0;
  for (const k of keys) {
    const ev = props.attempt.subjectiveEvals[k];
    if (ev && ev.mode !== 'ungraded' && typeof ev.score === 'number') {
      sum += ev.score;
    }
  }
  return roundHalf(sum);
});

const sectionSummaries = computed(() => buildSectionScoreSummaries(props.attempt));
const paceReport = computed(() => diagnoseExamPace(props.attempt));

const maxPaceScaleSec = computed(() => {
  let max = 70 * 60;
  for (const item of paceReport.value.items) {
    if (item.actualSeconds > max) max = item.actualSeconds;
    if (item.recommendedSeconds > max) max = item.recommendedSeconds;
  }
  return max;
});

function paceWidthPercent(sec: number, scaleMax: number): number {
  if (sec <= 0 || scaleMax <= 0) return 0;
  return Math.max(3, Math.min(100, Math.round((sec / scaleMax) * 100)));
}

function scoreBarTone(item: MockSectionScoreSummary): string {
  if (!item.graded) return 'is-pending';
  const r = item.max > 0 ? item.earned / item.max : 0;
  if (r >= 0.75) return 'is-high';
  if (r >= 0.55) return 'is-mid';
  return 'is-low';
}

const subjectiveCards = computed(() => {
  const p = resolvedPaper.value;
  return [
    {
      key: 'translation' as MockSubjectiveKey,
      label: 'Section III 英译汉',
      maxScore: 15,
      topicTitle: p?.translation.title || '英译汉 Part C',
      draftText: props.attempt.subjectiveDrafts.translation.trim(),
      countText: `已写 ${countChineseChars(props.attempt.subjectiveDrafts.translation)} 字`,
      eval: props.attempt.subjectiveEvals.translation,
      referenceText: p?.translation.referenceTranslation || '（无内置参考译文，请使用 AI 精批获取）',
      keyPoints: p?.translation.keyPoints ?? [],
      presets: [6, 9, 11, 13]
    },
    {
      key: 'writingSmall' as MockSubjectiveKey,
      label: 'Section IV 小作文',
      maxScore: 10,
      topicTitle: p?.writingSmall.title || '应用文小作文',
      draftText: props.attempt.subjectiveDrafts.writingSmall.trim(),
      countText: `已写 ${countEnglishWords(props.attempt.subjectiveDrafts.writingSmall)} 词`,
      eval: props.attempt.subjectiveEvals.writingSmall,
      referenceText: p?.writingSmall.referenceEssay || '（无内置范文，请使用 AI 精批获取）',
      keyPoints: p?.writingSmall.requirements ?? [],
      presets: [5, 7, 8, 9]
    },
    {
      key: 'writingBig' as MockSubjectiveKey,
      label: 'Section IV 图表大作文',
      maxScore: 15,
      topicTitle: p?.writingBig.title || '图表大作文',
      draftText: props.attempt.subjectiveDrafts.writingBig.trim(),
      countText: `已写 ${countEnglishWords(props.attempt.subjectiveDrafts.writingBig)} 词`,
      eval: props.attempt.subjectiveEvals.writingBig,
      referenceText: p?.writingBig.referenceEssay || '（无内置范文，请使用 AI 精批获取）',
      keyPoints: p?.writingBig.requirements ?? [],
      presets: [6, 9, 11.5, 13.5]
    }
  ];
});

const wrongSet = computed(() => new Set(props.attempt.wrongQuestionIds));

const filteredObjectiveReviews = computed(() => {
  const p = resolvedPaper.value;
  if (!p) return [];
  const all = getAllObjectiveQuestions(p);
  return all
    .filter((entry) => {
      if (reviewSection.value !== 'all' && entry.sectionId !== reviewSection.value) return false;
      if (reviewFilter.value === 'wrong' && !wrongSet.value.has(entry.question.id)) return false;
      return true;
    })
    .map((entry) => {
      const userRaw = props.attempt.objectiveAnswers[entry.question.id];
      const userAnswer = typeof userRaw === 'number' ? userRaw : null;
      const isCorrect = userAnswer === entry.question.answer;
      const sectionLabel = entry.sectionId === 'cloze'
        ? '完形'
        : entry.sectionId === 'newType'
          ? '新题型'
          : `阅读 ${p.readingA[entry.passageIndex]?.label || ''}`;
      const displayOptions = entry.sectionId === 'newType'
        ? p.newType.optionBank.map((b) => b.text)
        : entry.question.options;
      return {
        ...entry,
        sectionLabel,
        userAnswer,
        isCorrect,
        displayOptions
      };
    });
});

function toggleRefOpen(key: MockSubjectiveKey) {
  refOpenMap[key] = !refOpenMap[key];
}

function adjustManualScore(key: MockSubjectiveKey, delta: number, maxScore: number) {
  manualScores[key] = Math.max(0, Math.min(maxScore, roundHalf((manualScores[key] || 0) + delta)));
}

function saveManual(key: MockSubjectiveKey) {
  emit('save-manual', key, manualScores[key], manualNotes[key]);
}

function firstLongSentence(paragraph: string): string {
  const sents = splitParagraphSentences(paragraph);
  return sents.sort((a, b) => b.length - a.length)[0] || paragraph;
}

function copySentence(sentence: string) {
  uni.setClipboardData({
    data: sentence,
    success: () => uni.showToast({ title: '已复制难句', icon: 'none', duration: 1200 })
  });
}

function emitSaveVault(
  key: MockSubjectiveKey,
  text: string,
  chinese?: string,
  sceneTag?: string
) {
  if (key === 'translation') return;
  const part: 'small' | 'big' = key === 'writingSmall' ? 'small' : 'big';
  const genre = part === 'small'
    ? resolvedPaper.value?.writingSmall.genre
    : resolvedPaper.value?.writingBig.genre;
  emit('save-to-writing-vault', {
    part,
    genre,
    text,
    chinese,
    sceneTag
  });
}

function formatDate(ts: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
</script>

<style scoped>
.mock-report {
  display: flex;
  flex-direction: column;
  gap: 18rpx;
}

.report-top-bar { align-items: center; gap: 14rpx; }
.report-heading { flex: 1; min-width: 0; }
.report-retake-btn { flex: 0 0 auto; margin: 0; min-height: 64rpx; padding: 0 20rpx; font-size: 21rpx; }

/* 成绩单 Hero */
.score-hero {
  padding: 26rpx;
  border-color: rgba(var(--accent-rgb), 0.34);
  background: linear-gradient(145deg, rgba(var(--accent-rgb), 0.16), rgba(var(--accent-3-rgb), 0.10) 56%, var(--surface) 86%);
  display: flex;
  flex-direction: column;
  gap: 18rpx;
}
.hero-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 18rpx; flex-wrap: wrap; }
.hero-kicker { display: flex; gap: 8rpx; font-size: 20rpx; color: var(--text-secondary); }
.hero-score-row { display: flex; align-items: baseline; gap: 10rpx; margin-top: 8rpx; }
.hero-score {
  font-size: 74rpx;
  font-weight: 800;
  line-height: 1;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  font-variant-numeric: tabular-nums;
}
.hero-max { font-size: 24rpx; font-weight: 700; color: var(--text-secondary); }
.hero-status-line { display: flex; flex-wrap: wrap; gap: 8rpx; margin-top: 10rpx; }
.status-chip {
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  font-size: 19rpx;
  font-weight: 740;
}
.status-chip.is-obj { background: rgba(59, 130, 246, 0.16); color: #2563eb; }
.status-chip.is-done { background: rgba(16, 185, 129, 0.16); color: #047857; }
.status-chip.is-pending { background: rgba(245, 158, 11, 0.16); color: #b45309; }

.hero-right { display: flex; flex-direction: column; gap: 12rpx; align-items: flex-end; }
.hero-stat { text-align: right; }
.hstat-val { display: block; font-size: 32rpx; font-weight: 760; color: var(--text); font-variant-numeric: tabular-nums; }
.hstat-lbl { font-size: 19rpx; color: var(--text-secondary); }

.hero-actions { display: flex; flex-wrap: wrap; gap: 12rpx; }
.hero-act-btn { flex: 1 1 260rpx; margin: 0; min-height: 76rpx; font-size: 22rpx; }

.grade-err-box {
  padding: 14rpx 16rpx;
  border-radius: 16rpx;
  background: rgba(239, 68, 68, 0.12);
  border: 1rpx solid rgba(239, 68, 68, 0.34);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}
.grade-err-text { flex: 1; font-size: 21rpx; color: var(--danger); line-height: 1.45; }
.grade-err-btn {
  flex: 0 0 auto;
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 0;
  background: var(--danger);
  color: #ffffff;
  font-size: 20rpx;
  font-weight: 720;
}
.grade-err-btn::after { border: 0; }

/* 报告 3 分区 Tab */
.report-tabs {
  padding: 8rpx;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8rpx;
  border-radius: 22rpx;
}
.rtab-btn {
  position: relative;
  margin: 0;
  min-height: 68rpx;
  padding: 0 10rpx;
  border-radius: 16rpx;
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font-size: 22rpx;
  font-weight: 720;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
}
.rtab-btn::after { border: 0; }
.rtab-btn.is-active {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 0 6rpx 14rpx -6rpx var(--glow);
}
.rtab-dot { width: 12rpx; height: 12rpx; border-radius: 50%; background: #f59e0b; }

.report-panel { display: flex; flex-direction: column; gap: 16rpx; }
.report-card { padding: 24rpx; display: flex; flex-direction: column; gap: 16rpx; }
.rc-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10rpx; flex-wrap: wrap; }
.rc-title { font-size: 29rpx; font-weight: 760; color: var(--text); }
.rc-note { font-size: 20rpx; color: var(--text-secondary); }

/* 得分率条形图 */
.bar-list { display: flex; flex-direction: column; gap: 14rpx; }
.bar-row { display: flex; flex-direction: column; gap: 6rpx; }
.bar-label-row { display: flex; justify-content: space-between; align-items: baseline; gap: 10rpx; }
.bar-name { font-size: 23rpx; font-weight: 720; color: var(--text); }
.bar-score { font-size: 22rpx; font-weight: 720; color: var(--text); font-variant-numeric: tabular-nums; }
.bar-pct { font-size: 19rpx; color: var(--text-secondary); margin-left: 6rpx; }
.bar-track {
  height: 16rpx;
  border-radius: 999rpx;
  background: var(--surface-soft);
  overflow: hidden;
  border: 1rpx solid var(--line);
}
.bar-fill {
  height: 100%;
  border-radius: inherit;
  transition: width 360ms ease;
}
.bar-fill.is-high { background: linear-gradient(90deg, #10b981, #34d399); }
.bar-fill.is-mid { background: linear-gradient(90deg, #3b82f6, #60a5fa); }
.bar-fill.is-low { background: linear-gradient(90deg, #f43f5e, #fb923c); }
.bar-fill.is-pending { background: rgba(148, 163, 184, 0.35); }

/* 耗时基准对比 */
.pace-headline {
  padding: 14rpx 18rpx;
  border-radius: 16rpx;
  background: rgba(var(--accent-rgb), 0.12);
  border: 1rpx solid rgba(var(--accent-rgb), 0.28);
  color: var(--text);
  font-size: 22rpx;
  line-height: 1.5;
  font-weight: 660;
}

.pace-list { display: flex; flex-direction: column; gap: 16rpx; }
.pace-item {
  padding: 16rpx 18rpx;
  border-radius: 18rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.pace-top { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; flex-wrap: wrap; }
.pace-name-wrap { display: flex; align-items: center; gap: 8rpx; }
.pace-name { font-size: 24rpx; font-weight: 760; color: var(--text); }
.pace-badge {
  padding: 3rpx 11rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 740;
}
.pace-badge.is-overtime_severe { background: rgba(239, 68, 68, 0.16); color: #dc2626; }
.pace-badge.is-overtime_mild { background: rgba(245, 158, 11, 0.16); color: #b45309; }
.pace-badge.is-balanced,
.pace-badge.is-fast_ok { background: rgba(16, 185, 129, 0.16); color: #047857; }
.pace-badge.is-fast_risk { background: rgba(249, 115, 22, 0.16); color: #c2410c; }
.pace-badge.is-untouched { background: rgba(148, 163, 184, 0.18); color: var(--text-secondary); }
.pace-nums { font-size: 21rpx; color: var(--text-secondary); font-variant-numeric: tabular-nums; }

.pace-bars { display: flex; flex-direction: column; gap: 6rpx; }
.pbar-line { display: flex; align-items: center; gap: 10rpx; }
.pbar-tag { width: 46rpx; font-size: 18rpx; color: var(--text-secondary); flex: 0 0 auto; }
.pbar-track { flex: 1; height: 12rpx; border-radius: 999rpx; background: var(--surface); overflow: hidden; }
.pbar-fill { height: 100%; border-radius: inherit; }
.pbar-fill.is-bench { background: rgba(148, 163, 184, 0.55); }
.pbar-fill.is-actual.is-overtime_severe { background: linear-gradient(90deg, #ef4444, #f97316); }
.pbar-fill.is-actual.is-overtime_mild { background: linear-gradient(90deg, #f59e0b, #fbbf24); }
.pbar-fill.is-actual.is-balanced,
.pbar-fill.is-actual.is-fast_ok { background: linear-gradient(90deg, #10b981, #38bdf8); }
.pbar-fill.is-actual.is-fast_risk { background: linear-gradient(90deg, #f97316, #fbbf24); }
.pbar-fill.is-actual.is-untouched { background: transparent; }

.pace-advice { font-size: 20rpx; line-height: 1.48; color: var(--text-secondary); }

.pace-buffer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14rpx 18rpx;
  border-radius: 16rpx;
  background: var(--surface-soft);
  border: 1rpx dashed var(--line);
}
.pb-label { font-size: 21rpx; color: var(--text-secondary); }
.pb-val { font-size: 23rpx; font-weight: 760; }
.pb-val.is-ok { color: var(--success); }
.pb-val.is-warn { color: var(--warning); }

/* 主观判分卡片 */
.subj-card { padding: 24rpx; display: flex; flex-direction: column; gap: 16rpx; }
.subj-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12rpx; }
.subj-title { font-size: 28rpx; font-weight: 760; color: var(--text); }
.subj-sub { margin-top: 4rpx; font-size: 21rpx; color: var(--text-secondary); }
.subj-score-pill {
  flex: 0 0 auto;
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  font-size: 22rpx;
  font-weight: 760;
}
.subj-score-pill.is-ungraded { background: rgba(245, 158, 11, 0.16); color: #b45309; }
.subj-score-pill.is-graded { background: rgba(16, 185, 129, 0.16); color: #047857; }

.subj-block {
  padding: 16rpx;
  border-radius: 16rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.subj-block-lbl { font-size: 20rpx; font-weight: 740; color: var(--text-secondary); }
.subj-draft-text { font-size: 23rpx; line-height: 1.65; color: var(--text); white-space: pre-wrap; }
.subj-draft-text.is-empty { color: var(--text-secondary); font-style: italic; }

.subj-actions { display: grid; grid-template-columns: 1.2fr 1fr; gap: 12rpx; }
.subj-ai-btn, .subj-ref-btn { margin: 0; min-height: 74rpx; font-size: 22rpx; }

.ai-report-box {
  padding: 18rpx;
  border-radius: 18rpx;
  background: rgba(var(--accent-rgb), 0.09);
  border: 1rpx solid rgba(var(--accent-rgb), 0.30);
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.air-head { display: flex; justify-content: space-between; align-items: center; gap: 10rpx; flex-wrap: wrap; }
.air-head-right { display: flex; align-items: center; gap: 10rpx; flex-wrap: wrap; }
.air-imp-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 10rpx; flex-wrap: wrap; }
.vault-mini-btn {
  margin: 0;
  padding: 5rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(16, 185, 129, 0.44);
  background: rgba(16, 185, 129, 0.14);
  color: #047857;
  font-size: 19rpx;
  font-weight: 740;
  flex: 0 0 auto;
}
.vault-mini-btn::after { border: 0; }
.air-band { padding: 4rpx 12rpx; border-radius: 999rpx; background: var(--accent-gradient); color: var(--accent-contrast); font-size: 19rpx; font-weight: 740; }
.air-score { font-size: 24rpx; font-weight: 760; color: var(--accent-ink); }
.air-comment { font-size: 22rpx; line-height: 1.6; color: var(--text); }
.air-list { display: flex; flex-direction: column; gap: 8rpx; }
.air-subhead { font-size: 21rpx; font-weight: 760; color: var(--accent-ink); }
.air-corr, .air-upg {
  padding: 12rpx 14rpx;
  border-radius: 14rpx;
  background: var(--surface);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 4rpx;
  font-size: 21rpx;
  line-height: 1.5;
}
.air-orig { color: var(--text-secondary); }
.air-issue { color: var(--danger); }
.air-imp { color: var(--success); font-weight: 660; }
.air-upg-head { font-weight: 740; color: var(--text); }
.air-upg-sub { color: var(--text-secondary); }

.ref-box {
  padding: 18rpx;
  border-radius: 18rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.ref-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; }
.ref-title { font-size: 23rpx; font-weight: 760; color: var(--accent-ink); }
.ref-content { font-size: 23rpx; line-height: 1.72; color: var(--text); white-space: pre-wrap; }
.ref-points { display: flex; flex-direction: column; gap: 6rpx; padding-top: 8rpx; border-top: 1rpx solid var(--line); }
.ref-pt-head { font-size: 20rpx; font-weight: 740; color: var(--text-secondary); }
.ref-pt-item { font-size: 21rpx; line-height: 1.5; color: var(--text-secondary); }

/* 手动自评 */
.manual-box {
  padding: 16rpx 18rpx;
  border-radius: 18rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.manual-head { display: flex; justify-content: space-between; align-items: center; }
.manual-title { font-size: 22rpx; font-weight: 740; color: var(--text); }
.manual-cur { font-size: 25rpx; font-weight: 760; color: var(--accent-ink); }
.manual-stepper { display: flex; align-items: center; gap: 8rpx; flex-wrap: wrap; }
.step-btn {
  margin: 0;
  padding: 0 14rpx;
  height: 54rpx;
  border-radius: 12rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 21rpx;
  font-weight: 740;
}
.step-btn::after { border: 0; }
.manual-quick { flex: 1; display: flex; justify-content: center; flex-wrap: wrap; gap: 6rpx; }
.preset-chip {
  margin: 0;
  padding: 0 14rpx;
  height: 52rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 700;
}
.preset-chip::after { border: 0; }
.preset-chip.is-on {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}
.manual-save-row { display: flex; gap: 10rpx; align-items: center; }
.manual-note-input {
  flex: 1;
  min-width: 0;
  height: 66rpx;
  padding: 0 16rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 21rpx;
}
.manual-save-btn { flex: 0 0 auto; margin: 0; min-height: 66rpx; padding: 0 22rpx; font-size: 21rpx; }

/* 逐题解析 */
.filter-bar { padding: 16rpx 18rpx; display: flex; flex-direction: column; gap: 12rpx; }
.filter-mode-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10rpx; }
.fmode-btn {
  margin: 0;
  min-height: 66rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 22rpx;
  font-weight: 720;
}
.fmode-btn::after { border: 0; }
.fmode-btn.is-active {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}
.filter-sec-row { display: flex; gap: 8rpx; overflow-x: auto; }
.fsec-chip {
  flex: 0 0 auto;
  margin: 0;
  padding: 8rpx 20rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 700;
}
.fsec-chip::after { border: 0; }
.fsec-chip.is-active {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
}

.empty-review { padding: 48rpx 28rpx; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 14rpx; }
.empty-title { font-size: 26rpx; font-weight: 720; color: var(--text); }
.empty-btn { margin: 0; min-height: 68rpx; padding: 0 28rpx; font-size: 22rpx; }

.review-list { display: flex; flex-direction: column; gap: 14rpx; }
.rev-card { padding: 22rpx; display: flex; flex-direction: column; gap: 12rpx; }
.rev-card.is-wrong { border-color: rgba(239, 68, 68, 0.34); }
.rev-card.is-right { border-color: rgba(16, 185, 129, 0.30); }
.rev-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; flex-wrap: wrap; }
.rev-head-left { display: flex; align-items: center; gap: 8rpx; }
.rev-sec-tag { padding: 3rpx 10rpx; border-radius: 999rpx; background: var(--surface-soft); border: 1rpx solid var(--line); font-size: 18rpx; color: var(--text-secondary); font-weight: 700; }
.rev-num { font-size: 24rpx; font-weight: 760; color: var(--text); }
.rev-verdict { padding: 3rpx 10rpx; border-radius: 999rpx; font-size: 18rpx; font-weight: 740; }
.rev-verdict.is-right { background: rgba(16, 185, 129, 0.15); color: #047857; }
.rev-verdict.is-wrong { background: rgba(239, 68, 68, 0.15); color: #dc2626; }
.rev-ans-compare { font-size: 20rpx; font-weight: 700; color: var(--text-secondary); }

.rev-stem { font-size: 25rpx; font-weight: 660; line-height: 1.55; color: var(--text); }
.rev-stem-zh { font-size: 21rpx; color: var(--text-secondary); }

.rev-opts { display: flex; flex-direction: column; gap: 8rpx; }
.rev-opt {
  padding: 10rpx 14rpx;
  border-radius: 14rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  align-items: baseline;
  gap: 10rpx;
  font-size: 22rpx;
}
.rev-opt.is-correct { background: rgba(16, 185, 129, 0.14); border-color: rgba(16, 185, 129, 0.44); }
.rev-opt.is-wrong-pick { background: rgba(239, 68, 68, 0.13); border-color: rgba(239, 68, 68, 0.44); }
.rev-opt-key { font-weight: 760; color: var(--accent-ink); flex: 0 0 auto; }
.rev-opt-text { flex: 1; color: var(--text); line-height: 1.48; }
.rev-opt-mark { flex: 0 0 auto; font-size: 18rpx; font-weight: 740; }
.rev-opt-mark.is-ok { color: #047857; }
.rev-opt-mark.is-err { color: #dc2626; }

.rev-exp-box {
  padding: 14rpx 16rpx;
  border-radius: 14rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.rev-exp-title { font-size: 19rpx; font-weight: 760; color: var(--accent-ink); }
.rev-exp-text { font-size: 22rpx; line-height: 1.58; color: var(--text); }

.rev-evidence-box {
  padding: 14rpx 16rpx;
  border-radius: 14rpx;
  background: rgba(var(--accent-rgb), 0.08);
  border: 1rpx solid rgba(var(--accent-rgb), 0.26);
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.rev-ev-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; flex-wrap: wrap; }
.rev-ev-lbl { font-size: 19rpx; font-weight: 740; color: var(--text-secondary); }
.rev-ev-actions { display: flex; gap: 8rpx; }
.ev-mini-btn, .syntax-mini-btn {
  margin: 0;
  padding: 5rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 19rpx;
  font-weight: 720;
}
.ev-mini-btn::after, .syntax-mini-btn::after { border: 0; }
.ev-mini-btn.is-syntax, .syntax-mini-btn {
  border-color: rgba(var(--accent-rgb), 0.42);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
}
.rev-ev-text { font-size: 22rpx; line-height: 1.58; color: var(--text); }
</style>

<style>
html[data-theme="dark"] .mock-report .status-chip.is-obj,
html.has-photo.photo-dark .mock-report .status-chip.is-obj { color: #93c5fd; }
html[data-theme="dark"] .mock-report .status-chip.is-done,
html.has-photo.photo-dark .mock-report .status-chip.is-done,
html[data-theme="dark"] .mock-report .subj-score-pill.is-graded,
html.has-photo.photo-dark .mock-report .subj-score-pill.is-graded,
html[data-theme="dark"] .mock-report .pace-badge.is-balanced,
html.has-photo.photo-dark .mock-report .pace-badge.is-balanced,
html[data-theme="dark"] .mock-report .pace-badge.is-fast_ok,
html.has-photo.photo-dark .mock-report .pace-badge.is-fast_ok,
html[data-theme="dark"] .mock-report .rev-verdict.is-right,
html.has-photo.photo-dark .mock-report .rev-verdict.is-right,
html[data-theme="dark"] .mock-report .rev-opt-mark.is-ok,
html.has-photo.photo-dark .mock-report .rev-opt-mark.is-ok { color: #6ee7b7; }
html[data-theme="dark"] .mock-report .status-chip.is-pending,
html.has-photo.photo-dark .mock-report .status-chip.is-pending,
html[data-theme="dark"] .mock-report .subj-score-pill.is-ungraded,
html.has-photo.photo-dark .mock-report .subj-score-pill.is-ungraded,
html[data-theme="dark"] .mock-report .pace-badge.is-overtime_mild,
html.has-photo.photo-dark .mock-report .pace-badge.is-overtime_mild { color: #fde68a; }
html[data-theme="dark"] .mock-report .pace-badge.is-overtime_severe,
html.has-photo.photo-dark .mock-report .pace-badge.is-overtime_severe,
html[data-theme="dark"] .mock-report .rev-verdict.is-wrong,
html.has-photo.photo-dark .mock-report .rev-verdict.is-wrong,
html[data-theme="dark"] .mock-report .rev-opt-mark.is-err,
html.has-photo.photo-dark .mock-report .rev-opt-mark.is-err { color: #fda4af; }
html.glass-off .mock-report .score-hero,
html.glass-off .mock-report .report-tabs,
html.glass-off .mock-report .report-card,
html.glass-off .mock-report .subj-card,
html.glass-off .mock-report .filter-bar,
html.glass-off .mock-report .rev-card { background: var(--surface-strong); }
</style>
