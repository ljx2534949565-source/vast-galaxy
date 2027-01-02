<template>
  <view class="words-panel">
    <view class="page-content">
      <view class="top-bar">
        <view>
          <view class="brand serif">Vast<span>·</span>Galaxy</view>
          <view class="top-subtitle">{{ dateLabel }}<text v-if="!lab.ai.network"> · 离线专注模式</text></view>
        </view>
        <view class="top-actions">
          <button class="icon-button" aria-label="设置" @click="openSettings">
            <AppIcon name="gear" :size="24" />
          </button>
        </view>
      </view>

      <view class="home-search">
        <GlobalWordSearch compact placeholder="全局查 2192 词 · 收藏 / 已会 / AI 助记…" />
      </view>

      <view class="hero glass-card fade-up home-hero">
        <view class="eyebrow">YOUR QUIET MOMENT</view>
        <view class="hero-title">{{ tagline }}</view>
        <view class="hero-bottom">
          <text>{{ store.mastered }} / {{ store.total }} 已掌握</text>
          <text>{{ store.masteredPercent }}%</text>
        </view>
        <view class="progress-track"><view class="progress-fill" :style="{ width: `${store.masteredPercent}%` }" /></view>
      </view>

      <view class="countdown glass-card home-count fade-up">
        <text class="countdown-text">距离考研还有</text>
        <text class="countdown-number serif">{{ daysLeft }}</text>
        <text class="countdown-text">天</text>
      </view>

      <view class="stats-grid home-stats">
        <view v-for="item in statCards" :key="item.label" class="stat-card glass-card fade-up">
          <view class="stat-value serif">{{ item.value }}</view>
          <view class="stat-label">{{ item.label }}</view>
          <view class="stat-dot" :style="{ background: item.color }" />
        </view>
      </view>

      <HomeTodayHub
        :entries="entries"
        :home-vis="homeVis"
        :home-order="settings.homeEntryOrder"
        :haptic-enabled="settings.haptic"
        :panel-active="props.panelActive"
        :next-lesson-temp="nextLessonTemp"
        :custom-words-count="store.customWordsCount"
        :extended-words-count="store.extendedWordsCount"
        :beyond-words-count="store.beyondWordsCount"
        :rare-count="rareCount"
        :star-summary="starSummary"
        :star-progress-ratio="starProgressRatio"
        :exam-tag-text="examTagText"
        :exam-desc-text="examDescText"
        :exam-total-unread-count="exam.totalUnreadCount"
        :exam-wrong-count="exam.wrongQuestions.length"
        :mock-exam-tag-text="mockExamTagText"
        :mock-exam-desc-text="mockExamDescText"
        :mock-exam-has-draft="mockExam.hasActiveDraft"
        :mock-exam-best-score="mockExam.overallBestScore"
        :story-running="aiRuntime.storyRunning"
        :story-wrong-count="storyWrongCount"
        @open-report="openReport"
        @open-entry="openEntry"
        @open-custom-words="openCustomWords"
        @start-custom-practice="startCustomPractice"
        @open-rare-practice="openRarePractice"
        @open-radio="openRadio"
        @open-starmap="openStarMap"
        @open-emergency="openEmergency"
        @open-exam="openExam"
        @open-mock-exam="openMockExam"
        @open-story="openStoryTheater"
        @reorder="onReorderHomeEntries"
      />

      <view class="home-block home-block-heatmap">
        <StudyHeatmap :daily-log="store.dailyLog" :today-key="todayKey" />
      </view>

      <HomeProgressBoard
        :mode="mode"
        :total-words="store.total"
        :board="board"
        :board-cells="boardCells"
        :frozen-lesson-count="frozenLessonCount"
        :top-frozen-lesson-key="topFrozenLesson?.def.key || ''"
        :burning-lesson-count="burningLessonCount"
        :continue-lesson-card="continueLessonCard"
        @pick-mode="pickMode"
        @open-scope="openScope"
      />

      <view class="home-block home-block-backup">
        <view class="section-title">数据保险箱</view>
        <view class="backup-card glass-card fade-up">
          <view class="backup-copy">
            <view class="backup-title">进度只属于你</view>
            <view class="top-subtitle">本地 JSON 备份，无需登录或联网</view>
          </view>
          <view class="backup-actions">
            <button class="secondary-button" @click="openExport"><AppIcon name="download" :size="20" />导出</button>
            <button class="secondary-button" @click="openImport"><AppIcon name="upload" :size="20" />导入</button>
          </view>
        </view>
      </view>

      <view class="footer-note fade-up">v{{ version }} · SM-2 本地记忆算法 · {{ store.total }} 考研核心词 · 数据留在本机</view>
    </view>

    <HomeBackupModal
      v-model="backupText"
      :open="showBackup"
      :mode="backupMode"
      @close="showBackup = false"
      @copy="copyBackup"
      @confirm-import="confirmImport"
    />
    <DailyReportModal :open="showReport" :report="dailyReport" :days-left="daysLeft" @close="showReport = false" />
    <CheerBanner :message="cheerMessage" />
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import AppIcon from '@/components/AppIcon.vue';
import CheerBanner from '@/components/CheerBanner.vue';
import DailyReportModal from '@/components/DailyReportModal.vue';
import GlobalWordSearch from '@/components/GlobalWordSearch.vue';
import StudyHeatmap from '@/components/StudyHeatmap.vue';
import HomeBackupModal from '@/components/home/HomeBackupModal.vue';
import HomeProgressBoard, { type ContinueLessonCardInfo } from '@/components/home/HomeProgressBoard.vue';
import HomeTodayHub, { type HomeEntryCard } from '@/components/home/HomeTodayHub.vue';
import { APP_VERSION } from '@/config/app';
import { getRareMeaningWords } from '@/data/rareMeanings';
import { useAiRuntimeStore } from '@/stores/aiRuntime';
import { useExamStore } from '@/stores/exam';
import { useLabStore } from '@/stores/lab';
import { useMockExamStore } from '@/stores/mockExam';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import { useSyntaxStore } from '@/stores/syntax';
import { useWritingVaultStore } from '@/stores/writingVault';
import { pickCheerMessage, type CheerMessage } from '@/utils/cheer';
import { playTapFeedback } from '@/utils/feedback';
import { buildDailyReport, computeStreak } from '@/utils/heatmap';
import { computeLessonTemperature, computeUnitTemperature, type MemoryTempInfo } from '@/utils/memoryTemp';
import { formatClockMMSS } from '@/utils/mockExam';
import { SCOPE_MODES, scopeKey, scopesOf, type ScopeCell, type ScopeMode } from '@/utils/scopes';
import { buildStarMap } from '@/utils/starMap';
import { downloadBackup, importBackup, normalizeHomeEntryVisibility, type HomeEntryKey } from '@/utils/storage';
import { getWordById } from '@/utils/wordLookup';

const props = withDefaults(defineProps<{
  panelActive?: boolean;
}>(), {
  panelActive: true
});

const store = useProgressStore();
const settings = useSettingsStore();
const syntax = useSyntaxStore();
const lab = useLabStore();
const exam = useExamStore();
const mockExam = useMockExamStore();
const aiRuntime = useAiRuntimeStore();
lab.init();

const version = APP_VERSION;
const rareCount = getRareMeaningWords().length;
const homeVis = computed(() => normalizeHomeEntryVisibility(settings.homeEntries));
const showBackup = ref(false);
const showReport = ref(false);
const cheerMessage = ref<CheerMessage | null>(null);
const backupMode = ref<'export' | 'import'>('export');
const backupText = ref('');

const MODE_KEY = 'ky_v1_scope_mode';
const CHEER_STREAK_DAY_KEY = 'ky_v1_cheer_streak_day';

function readMode(): ScopeMode {
  try {
    const saved = String(uni.getStorageSync(MODE_KEY) || '');
    return SCOPE_MODES.some((item) => item.key === saved) ? (saved as ScopeMode) : 'lesson';
  } catch {
    return 'lesson';
  }
}

const mode = ref<ScopeMode>(readMode());
function pickMode(next: ScopeMode) {
  mode.value = next;
  try {
    uni.setStorageSync(MODE_KEY, next);
  } catch {
    // 存不了就只在本次生效
  }
}

function dayKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
function parseDay(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

const todayKey = ref(dayKey(new Date()));
const tempTick = ref(Date.now());
const dateLabel = computed(() =>
  new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(parseDay(todayKey.value))
);

const TAGLINES = [
  '让每一次回顾，都恰到好处。',
  '背过的词，终会在考场上回来找你。',
  '一天一点，词汇量自己会长大。',
  '不追速度，只追「确实记住了」。',
  '今天多背的十分钟，是十二月的一份底气。',
  '把陌生的词，一个个变成熟人。',
  '反复见面，才算真的认识。',
  '慢一点也没关系，别停下就行。'
];
const tagline = computed(() => {
  const day = Math.floor(parseDay(todayKey.value).getTime() / 86400000);
  return TAGLINES[Math.abs(day) % TAGLINES.length];
});

function examDayOf(year: number) {
  const saturdays: number[] = [];
  for (let day = 1; day <= 31; day++) {
    const date = new Date(year, 11, day);
    if (date.getMonth() !== 11) break;
    if (date.getDay() === 6) saturdays.push(day);
  }
  return new Date(year, 11, saturdays[saturdays.length - 2] ?? 19);
}

const daysLeft = computed(() => {
  const today = parseDay(todayKey.value);
  let target = examDayOf(today.getFullYear());
  if (today.getTime() > target.getTime()) target = examDayOf(today.getFullYear() + 1);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
});

const board = computed(() => store.boardOf(mode.value));
const lessonTempMap = computed<Record<string, MemoryTempInfo>>(() => {
  const now = tempTick.value;
  const map: Record<string, MemoryTempInfo> = {};
  for (const def of scopesOf('lesson')) {
    map[def.key] = computeLessonTemperature(def.words, store.progress, {
      lessonTimeAt: store.scopeTimes[def.key]?.at,
      wrongCounts: store.wrongCounts,
      now
    });
  }
  return map;
});
const unitTempMap = computed<Record<string, MemoryTempInfo>>(() => {
  const now = tempTick.value;
  const map: Record<string, MemoryTempInfo> = {};
  for (const def of scopesOf('unit')) {
    map[def.key] = computeUnitTemperature(def.words, store.progress, {
      lessonTimeAt: store.scopeTimes[def.key]?.at,
      wrongCounts: store.wrongCounts,
      now
    });
  }
  return map;
});

function cellTempOf(key: string): MemoryTempInfo | null {
  if (mode.value === 'lesson') return lessonTempMap.value[key] || null;
  if (mode.value === 'unit') return unitTempMap.value[key] || null;
  return null;
}

const boardCells = computed<Array<ScopeCell & { temp: MemoryTempInfo | null }>>(() =>
  board.value.map((cell) => ({ ...cell, temp: cellTempOf(cell.key) }))
);
const frozenLessonList = computed(() =>
  scopesOf('lesson')
    .map((def) => ({ def, temp: lessonTempMap.value[def.key] }))
    .filter((item): item is { def: ReturnType<typeof scopesOf>[number]; temp: MemoryTempInfo } => !!item.temp && item.temp.level === 'frozen')
    .sort((a, b) => (b.temp.daysSince ?? 0) - (a.temp.daysSince ?? 0))
);
const frozenLessonCount = computed(() => frozenLessonList.value.length);
const topFrozenLesson = computed(() => frozenLessonList.value[0] || null);
const burningLessonCount = computed(() =>
  Object.values(lessonTempMap.value).filter((t) => t.level === 'burning').length
);
const nextLessonTemp = computed<MemoryTempInfo | null>(() => {
  const key = scopeKey('lesson', store.nextLessonPoint.lesson);
  return lessonTempMap.value[key] || null;
});

const continueLessonCard = computed<ContinueLessonCardInfo | null>(() => {
  const frozen = topFrozenLesson.value;
  const nextPt = store.nextLessonPoint;
  const nextKey = scopeKey('lesson', nextPt.lesson);
  const nextTemp = lessonTempMap.value[nextKey] || null;

  if (frozen && (!nextTemp || nextTemp.level !== 'burning')) {
    const days = frozen.temp.daysSince ?? 14;
    return {
      key: frozen.def.key,
      kicker: '待解冻课程',
      title: `继续学习 · ${frozen.def.name}`,
      subtitle: days > 0 ? `🧊 冰封 ${days} 天 · 立即解冻唤醒记忆` : '🧊 急需解冻 · 立即回顾巩固',
      badgeText: days > 0 ? `🧊 冰封 ${days} 天` : '🧊 待解冻',
      temp: frozen.temp
    };
  }
  if (nextTemp && (nextTemp.level === 'burning' || nextTemp.level === 'frozen' || nextTemp.level === 'warm' || nextTemp.level === 'cool')) {
    const unitLabel = `Unit ${nextPt.unit} · Lesson ${nextPt.lesson}`;
    const subtitle = nextTemp.level === 'frozen'
      ? `🧊 冰封 ${nextTemp.daysSince ?? 14} 天 · 立即解冻`
      : nextTemp.level === 'burning'
        ? `${nextTemp.shortText} · 趁热巩固效果翻倍`
        : `${nextTemp.shortText} · 接续今日进度`;
    return {
      key: nextKey,
      kicker: '继续学习',
      title: unitLabel,
      subtitle,
      badgeText: nextTemp.shortText,
      temp: nextTemp
    };
  }
  return null;
});

const storyWrongCount = computed(() => {
  const ids = new Set<string>();
  const todayWrong = store.dailyLog[todayKey.value]?.wrongWords;
  if (todayWrong && typeof todayWrong === 'object') {
    for (const [id, count] of Object.entries(todayWrong)) {
      if (Number(count) > 0 && id) ids.add(String(id));
    }
  }
  for (const item of store.mistakes) {
    if (item && item.wordId != null) ids.add(String(item.wordId));
  }
  for (const [id, count] of Object.entries(store.wrongCounts)) {
    if (Number(count) > 0 && id) ids.add(String(id));
  }
  return ids.size;
});

const dailyReport = computed(() => buildDailyReport(store.dailyLog, todayKey.value, getWordById));
const starSummary = computed(() => buildStarMap({ lessonBoard: store.lessonBoard, allWords: [] }).summary);
const starProgressRatio = computed(() =>
  starSummary.value.totalCount > 0
    ? Math.max(0, Math.min(1, starSummary.value.litCount / starSummary.value.totalCount))
    : 0
);

const examTagText = computed(() =>
  exam.generating
    ? '出题中…'
    : exam.grading
      ? '精批中…'
      : exam.totalUnreadCount > 0
        ? (exam.unreadGradedCount > 0 ? '精批就绪' : '新题就绪')
        : '真题'
);
const examDescText = computed(() =>
  exam.generating
    ? (exam.generatingStatus || 'AI 正在后台命制真题，切页不中断…')
    : exam.grading
      ? (exam.gradingStatus || 'AI 正在后台精批写译，切页不中断…')
      : `阅读 / 新题型 / 完形 / 翻译 / 写作 · 已刷 ${exam.totalSubmittedCount} 篇 · 错题 ${exam.wrongQuestions.length} 道`
);

const mockExamTagText = computed(() =>
  mockExam.hasActiveDraft
    ? '未交卷草稿'
    : mockExam.totalAttempts > 0
      ? `已考 ${mockExam.totalAttempts} 次`
      : '100分制'
);

const mockExamDescText = computed(() => {
  const parts: string[] = [];
  if (mockExam.draft) {
    parts.push(`草稿待续（剩 ${formatClockMMSS(mockExam.draft.remainingSeconds)}）`);
  }
  if (mockExam.totalAttempts > 0) {
    parts.push(`已模考 ${mockExam.totalAttempts} 次`);
    if (mockExam.overallBestScore !== null) {
      parts.push(`最高 ${mockExam.overallBestScore} 分`);
    }
  } else if (!mockExam.draft) {
    return '完形+阅读A+新题型+翻译+大小作文 · 自由切题 · 分题型耗时复盘';
  }
  return parts.join(' · ');
});

const statCards = computed(() => [
  { label: '总词汇', value: Number(store.total) || 0, color: 'var(--accent)' },
  { label: '已掌握', value: Number(store.mastered) || 0, color: '#43b68d' },
  { label: '学习中', value: Number(store.learning) || 0, color: '#d69c4c' },
  { label: '待复习', value: Number(store.dueCount) || 0, color: '#5b9fd6' },
  { label: '错题本', value: Number(store.mistakes.length) || 0, color: '#dc7187' }
]);

const entries = computed<HomeEntryCard[]>(() => {
  const nextTemp = nextLessonTemp.value;
  let newDesc = store.finishedLessons >= 40
    ? '40 Lessons 已全部学完'
    : `Lesson ${store.finishedLessons}/40 · 下一课 U${store.nextLessonPoint.unit} L${store.nextLessonPoint.lesson}`;
  if (nextTemp?.level === 'frozen') {
    const days = nextTemp.daysSince && nextTemp.daysSince > 0 ? `冰封 ${nextTemp.daysSince} 天` : '急需解冻';
    newDesc += ` · 🧊 ${days} · 立即解冻`;
  }
  const vis = homeVis.value;
  return [
    { key: 'review', title: '今日复习', description: '按记忆曲线，巩固到期词汇', icon: 'review', badge: store.dueCount },
    { key: 'new', title: '学新词', description: newDesc, icon: 'book' },
    { key: 'words', title: '看单词', description: '逐词过一遍词义和发音，先看懂再去做题', icon: 'list' },
    { key: 'mistakes', title: '错题本', description: '集中攻克失误 · 悬赏通缉顽固宿敌', icon: 'target', badge: store.mistakes.length },
    { key: 'quiz', title: '快速测验', description: '10 / 20 / 30 题自由挑战', icon: 'quiz' }
  ].filter((item) => vis[item.key as 'review' | 'new' | 'words' | 'mistakes' | 'quiz']);
});

function maybeShowStreakCheer() {
  if (!settings.cheerEnabled) return;
  const streak = computeStreak(store.dailyLog, todayKey.value).currentStreak;
  if (streak < 3) return;
  try {
    if (String(uni.getStorageSync(CHEER_STREAK_DAY_KEY) || '') === todayKey.value) return;
  } catch {
    return;
  }
  const msg = pickCheerMessage(
    { kind: 'streak', streak },
    settings.cheerConfig
  );
  if (!msg) return;
  cheerMessage.value = msg;
  try {
    uni.setStorageSync(CHEER_STREAK_DAY_KEY, todayKey.value);
  } catch {
    // 忽略异常
  }
}

onMounted(() => {
  todayKey.value = dayKey(new Date());
  tempTick.value = Date.now();
  if (!store.loaded) store.init();
  if (!exam.loaded) exam.init();
  if (!mockExam.loaded) mockExam.init();
  maybeShowStreakCheer();
});

onShow(() => {
  todayKey.value = dayKey(new Date());
  tempTick.value = Date.now();
  if (!store.loaded) store.init();
  else store.reload();
  if (!exam.loaded) exam.init();
  mockExam.reload();
  maybeShowStreakCheer();
});

function openReport() { void playTapFeedback(); showReport.value = true; }
function openRadio() { void playTapFeedback(); uni.navigateTo({ url: '/pages/radio/radio' }); }
function openStarMap() { void playTapFeedback(); uni.navigateTo({ url: '/pages/starmap/starmap' }); }
function openEmergency() { void playTapFeedback(); uni.navigateTo({ url: '/pages/emergency/emergency' }); }
function openExam() { void playTapFeedback(); uni.navigateTo({ url: '/pages/exam/exam' }); }
function openMockExam() { void playTapFeedback(); uni.navigateTo({ url: '/pages/mock-exam/mock-exam' }); }
function openCustomWords() { void playTapFeedback(); uni.navigateTo({ url: '/pages/words/words?tab=custom' }); }
function startCustomPractice() { void playTapFeedback(); uni.navigateTo({ url: '/pages/study/study?mode=custom' }); }
function openRarePractice() { void playTapFeedback(); uni.navigateTo({ url: '/pages/study/study?mode=rare' }); }
function openStoryTheater() { void playTapFeedback(); aiRuntime.openStoryModal(); }
function onReorderHomeEntries(nextOrder: HomeEntryKey[]) { settings.setHomeEntryOrder(nextOrder); }
function openSettings() { uni.navigateTo({ url: '/pages/settings/settings' }); }
function openScope(key: string) { uni.navigateTo({ url: `/pages/study/study?mode=new&scope=${encodeURIComponent(key)}` }); }
function openEntry(key: string) {
  const routes: Record<string, string> = {
    review: '/pages/study/study?mode=review',
    new: '/pages/study/study?mode=new',
    words: '/pages/words/words',
    mistakes: '/pages/mistakes/mistakes',
    quiz: '/pages/quiz/quiz'
  };
  const url = routes[key];
  if (!url) return;
  void playTapFeedback();
  uni.navigateTo({ url });
}
function openExport() { backupText.value = downloadBackup(); backupMode.value = 'export'; showBackup.value = true; }
function openImport() { backupText.value = ''; backupMode.value = 'import'; showBackup.value = true; }
function copyBackup() {
  uni.setClipboardData({ data: backupText.value, success: () => uni.showToast({ title: '备份已复制', icon: 'success' }) });
}
function confirmImport() {
  try {
    const result = importBackup(backupText.value);
    store.reload();
    settings.restore();
    syntax.reload();
    mockExam.reload();
    useWritingVaultStore().reload();
    showBackup.value = false;
    uni.showToast({ title: `已恢复 ${result.progressCount} 条进度`, icon: 'none' });
  } catch (error) {
    uni.showModal({ title: '导入失败', content: (error as Error).message, showCancel: false });
  }
}
</script>

<style scoped>
.brand { font-size: 45rpx; font-weight: 700; letter-spacing: -1rpx; }
.brand span { color: var(--accent-ink); }
.top-actions { display: flex; align-items: center; gap: 12rpx; margin-left: auto; }
.page-content .top-bar .icon-button {
  width: 66rpx;
  height: 66rpx;
  margin: 0;
  border-radius: 50%;
  border-color: transparent;
  background: var(--surface-soft);
  box-shadow: none;
  color: var(--text-secondary);
}
.page-content .top-bar .icon-button::before { display: none; }
.home-search { position: relative; z-index: 40; margin-top: 16rpx; }
.hero { padding: 36rpx; margin-top: 16rpx; }
.eyebrow { color: var(--accent-ink); font-size: 18rpx; font-weight: 800; letter-spacing: 4rpx; }
.hero-title { margin-top: 20rpx; font-size: 48rpx; line-height: 1.35; font-weight: 750; letter-spacing: .5rpx; text-wrap: balance; }
.hero-bottom { display: flex; justify-content: space-between; margin-top: 34rpx; color: var(--text-secondary); font-size: 24rpx; }
.progress-track { height: 13rpx; margin-top: 16rpx; border-radius: 20rpx; background: var(--surface-soft); overflow: hidden; box-shadow: inset 2rpx 2rpx 5rpx var(--shadow-dark); }
.progress-fill { height: 100%; min-width: 0; border-radius: inherit; background: var(--accent-track); transition: width 420ms ease; }
.countdown { display: flex; align-items: center; justify-content: center; gap: 14rpx; margin-top: 28rpx; padding: 30rpx 24rpx; }
.countdown-text { color: var(--text-secondary); font-size: 33rpx; font-weight: 650; letter-spacing: 1rpx; }
.countdown-number { font-variant-numeric: tabular-nums; font-size: 62rpx; font-weight: 700; line-height: 1; letter-spacing: -1rpx; background: linear-gradient(135deg, var(--accent), var(--accent-2)); -webkit-background-clip: text; background-clip: text; color: transparent; }
.stats-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12rpx; margin-top: 24rpx; }
.stat-card { position: relative; min-width: 0; padding: 24rpx 8rpx 20rpx; text-align: center; }
.stat-value { font-size: 37rpx; font-weight: 700; }
.stat-label { margin-top: 8rpx; color: var(--text-secondary); font-size: 20rpx; white-space: nowrap; }
.stat-dot { width: 8rpx; height: 8rpx; margin: 14rpx auto 0; border-radius: 50%; }
.backup-card { padding: 26rpx; }
.backup-title { margin-bottom: 7rpx; font-weight: 700; }
.backup-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 16rpx; margin-top: 22rpx; }
.footer-note { padding: 36rpx 0 10rpx; text-align: center; color: var(--text-secondary); font-size: 20rpx; --fade-delay: 530ms; }
.home-block { min-width: 0; }
.home-block-heatmap { margin-top: 28rpx; --fade-delay: 420ms; }
.home-block-backup .backup-card { --fade-delay: 500ms; }
.home-count { --fade-delay: 60ms; }
.home-stats .stat-card:nth-child(1) { --fade-delay: 110ms; }
.home-stats .stat-card:nth-child(2) { --fade-delay: 140ms; }
.home-stats .stat-card:nth-child(3) { --fade-delay: 170ms; }
.home-stats .stat-card:nth-child(4) { --fade-delay: 200ms; }
.home-stats .stat-card:nth-child(5) { --fade-delay: 230ms; }

@media (max-width: 360px) {
  .stats-grid { grid-template-columns: repeat(3, 1fr); }
  .stat-card { padding: 18rpx 6rpx; }
  .hero-title { font-size: 42rpx; }
}
</style>

<style>
html.is-wide .words-panel .page-content {
  display: grid;
  grid-template-columns: minmax(0, .92fr) minmax(0, 1.08fr);
  grid-template-areas:
    "top    top"
    "search search"
    "hero   hero"
    "count  stats"
    "heat   heat"
    "today  board"
    "backup board"
    "foot   foot";
  column-gap: 28rpx;
  align-items: start;
}
html.is-wide .words-panel .top-bar { grid-area: top; }
html.is-wide .words-panel .home-search { grid-area: search; margin-top: 14rpx; }
html.is-wide .words-panel .home-hero { grid-area: hero; }
html.is-wide .words-panel .home-count { grid-area: count; }
html.is-wide .words-panel .home-stats { grid-area: stats; }
html.is-wide .words-panel .home-block-heatmap { grid-area: heat; margin-top: 24rpx; }
html.is-wide .words-panel .home-block-today { grid-area: today; }
html.is-wide .words-panel .home-block-board { grid-area: board; }
html.is-wide .words-panel .home-block-backup { grid-area: backup; margin-top: 26rpx; }
html.is-wide .words-panel .footer-note { grid-area: foot; }
html.is-wide .words-panel .hero { padding: 44rpx 44rpx 38rpx; }
html.is-wide .words-panel .hero-title { font-size: 54rpx; }
html.is-wide .words-panel .countdown { margin-top: 24rpx; }
html.is-wide .words-panel .stats-grid { margin-top: 24rpx; }
html.is-wide .words-panel .section-title { margin-top: 26rpx; }
html.is-wide .words-panel .home-block-heatmap :deep(.heatmap-card) { --hm-cell: 26px; --hm-gap: 9px; }
html.is-wide .words-panel .home-block-heatmap :deep(.hm-body) { width: fit-content; max-width: 100%; margin-left: auto; margin-right: auto; }
html.is-wide .words-panel .home-block-heatmap :deep(.hm-weeks) { justify-content: flex-start; min-width: 0; }

html.is-tablet.is-landscape .words-panel .page-content {
  grid-template-areas:
    "top    top"
    "search search"
    "hero   hero"
    "count  stats"
    "today  board"
    "backup board"
    "heat   heat"
    "foot   foot";
}
html.is-tablet.is-landscape .words-panel .home-block-heatmap { margin-top: 26rpx; }
html.is-tablet.is-landscape .words-panel .home-block-heatmap :deep(.heatmap-card) { --hm-cell: 24px; --hm-gap: 10px; }
html.is-tablet.is-landscape .words-panel .hero { padding: 34rpx 42rpx 30rpx; }
html.is-tablet.is-landscape .words-panel .hero-title { margin-top: 12rpx; font-size: 46rpx; line-height: 1.28; }
html.is-tablet.is-landscape .words-panel .hero-title br { display: none; }
html.is-tablet.is-landscape .words-panel .hero-bottom { margin-top: 20rpx; }
html.is-tablet.is-landscape .words-panel .progress-track { margin-top: 12rpx; }
html.is-tablet.is-landscape .words-panel .countdown { padding-top: 20rpx; padding-bottom: 20rpx; }
html.is-tablet.is-landscape .words-panel .stat-card { padding: 18rpx 10rpx; }
html.is-tablet.is-landscape .words-panel .section-title { margin-top: 22rpx; }
</style>
