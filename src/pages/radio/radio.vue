<template>
  <view class="page radio-page">
    <view class="page-content radio-content">
      <!-- 顶栏 -->
      <view class="top-bar radio-topbar">
        <button class="icon-button" aria-label="返回" @click="goBack">
          <AppIcon name="back" :size="24" />
        </button>
        <view class="radio-heading">
          <view class="top-title">听词电台</view>
          <view class="top-subtitle">
            {{ sleepCountdownLabel || '躺平磨耳朵 · 自动闪避 BGM' }}
          </view>
        </view>
        <view class="radio-head-actions">
          <button
            class="radio-shield-btn"
            aria-label="进入暗夜躺平屏保"
            @click="enterSleepShield"
          >
            <AppIcon name="moon" :size="16" />
            <text class="radio-shield-btn-text">暗夜</text>
          </button>
          <button
            class="icon-button radio-pref-btn"
            :class="{ 'is-open': prefsOpen }"
            :aria-expanded="prefsOpen"
            aria-label="展开或收起电台偏好"
            @click="prefsOpen = !prefsOpen"
          >
            <AppIcon name="gear" :size="20" />
          </button>
        </view>
      </view>

      <!-- 词源切换栏 -->
      <scroll-view scroll-x class="radio-source-scroll" :show-scrollbar="false">
        <view class="radio-source-row">
          <button
            v-for="opt in sourceOptions"
            :key="opt.value"
            class="radio-source-chip"
            :class="{ on: selectedSource === opt.value }"
            :aria-pressed="selectedSource === opt.value"
            @click="selectSource(opt.value)"
          >
            <text class="radio-source-text">{{ opt.label }}</text>
          </button>
        </view>
      </scroll-view>

      <!-- 按课快捷选择（仅 source === 'lesson' 显示） -->
      <view v-if="selectedSource === 'lesson'" class="radio-lesson-picker">
        <scroll-view scroll-x class="radio-unit-scroll" :show-scrollbar="false">
          <view class="radio-chip-row">
            <button
              v-for="u in units"
              :key="u"
              class="radio-mini-chip"
              :class="{ on: selectedUnit === u }"
              @click="selectUnit(u)"
            >U{{ u }}</button>
          </view>
        </scroll-view>
        <view class="radio-lesson-row">
          <button class="radio-lesson-step" aria-label="上一课" @click="stepLesson(-1)">
            <AppIcon name="back" :size="15" />
          </button>
          <view class="radio-lesson-pills">
            <button
              v-for="l in unitLessons"
              :key="l"
              class="radio-lesson-chip"
              :class="{ on: selectedLesson === l }"
              @click="selectLesson(l)"
            >L{{ l - (selectedUnit - 1) * 4 }}</button>
          </view>
          <button class="radio-lesson-step is-flip" aria-label="下一课" @click="stepLesson(1)">
            <AppIcon name="back" :size="15" />
          </button>
        </view>
      </view>

      <!-- 考前急救档位切换（仅 source === 'emergency' 显示） -->
      <view
        v-if="selectedSource === 'emergency'"
        class="radio-emergency-picker"
        role="group"
        aria-label="急救词量档位"
      >
        <text class="radio-emergency-label">急救词量</text>
        <view class="radio-emergency-pills">
          <button
            v-for="limit in emergencyLimits"
            :key="limit"
            class="radio-mini-chip"
            :class="{ on: emergencyLimit === limit }"
            :aria-pressed="emergencyLimit === limit"
            @click="selectEmergencyLimit(limit)"
          >{{ limit }} 词</button>
        </view>
      </view>

      <!-- 折叠偏好面板 -->
      <view v-if="prefsOpen" class="radio-prefs glass-card">
        <view class="radio-pref-row">
          <text class="radio-pref-label">英文朗读遍数</text>
          <view class="radio-pref-pills">
            <button
              v-for="n in repeatChoices"
              :key="n"
              class="radio-pref-pill"
              :class="{ on: prefs.enRepeats === n }"
              @click="updatePref('enRepeats', n)"
            >{{ n }} 遍</button>
          </view>
        </view>

        <view class="radio-pref-row">
          <text class="radio-pref-label">回想停顿</text>
          <view class="radio-pref-pills">
            <button
              v-for="p in pauseChoices"
              :key="p.seconds"
              class="radio-pref-pill"
              :class="{ on: prefs.pauseSeconds === p.seconds }"
              @click="updatePref('pauseSeconds', p.seconds)"
            >{{ p.label }}</button>
          </view>
        </view>

        <view class="radio-pref-row">
          <text class="radio-pref-label">播报中文释义</text>
          <button
            class="radio-switch"
            :class="{ 'is-on': prefs.speakZh }"
            role="switch"
            :aria-checked="prefs.speakZh"
            @click="updatePref('speakZh', !prefs.speakZh)"
          >
            <view class="radio-switch-knob" />
          </button>
        </view>

        <view class="radio-pref-row">
          <text class="radio-pref-label">朗读语速</text>
          <view class="radio-pref-pills">
            <button
              v-for="r in rateChoices"
              :key="r"
              class="radio-pref-pill"
              :class="{ on: Math.abs(prefs.rate - r) < 0.01 }"
              @click="updatePref('rate', r)"
            >{{ r.toFixed(2).replace(/\.00$/, '.0') }}x</button>
          </view>
        </view>

        <view class="radio-pref-row">
          <text class="radio-pref-label">循环模式</text>
          <view class="radio-pref-pills">
            <button
              class="radio-pref-pill"
              :class="{ on: prefs.loopMode === 'loop' }"
              @click="updatePref('loopMode', 'loop')"
            >循环</button>
            <button
              class="radio-pref-pill"
              :class="{ on: prefs.loopMode === 'once' }"
              @click="updatePref('loopMode', 'once')"
            >单轮</button>
          </view>
        </view>

        <view class="radio-pref-row">
          <text class="radio-pref-label">乱序播放</text>
          <button
            class="radio-switch"
            :class="{ 'is-on': prefs.shuffle }"
            role="switch"
            :aria-checked="prefs.shuffle"
            @click="toggleShuffle"
          >
            <view class="radio-switch-knob" />
          </button>
        </view>
      </view>

      <!-- 主电台玻璃卡片 -->
      <view v-if="currentWord" class="radio-stage-card glass-card">
        <view class="radio-stage-meta">
          <text class="radio-index serif">第 {{ currentIndex + 1 }} / {{ queue.length }} 词</text>
          <view class="radio-phase-pill" :class="phaseClass">
            <text class="radio-phase-dot" aria-hidden="true" />
            <text class="radio-phase-text">{{ phaseLabel }}</text>
          </view>
        </view>

        <view class="radio-word-area">
          <text class="radio-word serif" :class="wordSizeClass">{{ currentWord.word }}</text>
          <text v-if="showReveal && currentWord.phonetic" class="radio-phonetic">
            {{ currentWord.phonetic }}
          </text>
        </view>

        <!-- 回想阶段纯 GPU 倒计时进度条 -->
        <view class="radio-recall-track" aria-hidden="true">
          <view
            class="radio-recall-fill"
            :class="{ 'is-recall': phase === 'pause_recall' }"
            :style="{ transform: `scaleX(${progressRatio})` }"
          />
        </view>

        <!-- 释义揭晓区 -->
        <view v-if="showReveal" class="radio-reveal">
          <view class="radio-meaning-row">
            <text v-if="currentPosLabel" class="radio-pos">{{ currentPosLabel }}</text>
            <text class="radio-meaning">{{ currentWord.meaning }}</text>
          </view>

          <view class="radio-badges-row">
            <text
              v-if="currentWrongBadge"
              class="radio-wrong-pill"
              :class="`is-${currentWrongBadge.level}`"
            >{{ currentWrongBadge.label }}</text>
            <text v-if="currentRareInfo" class="radio-rare-chip">僻义预警</text>
          </view>

          <view v-if="currentRareInfo" class="radio-rare-bar">
            <text class="radio-rare-pair">熟义：{{ currentRareInfo.common }} → 高频：{{ currentRareInfo.highlight }}</text>
            <text class="radio-rare-tip">{{ currentRareInfo.tip }}</text>
          </view>
        </view>

        <view v-else class="radio-reveal-placeholder">
          <text class="radio-placeholder-text">
            {{ phase === 'pause_recall' ? '努力回想词义…' : '释义将在朗读后自动揭晓' }}
          </text>
        </view>
      </view>

      <!-- 空队列状态 -->
      <view v-else class="radio-empty glass-card">
        <view class="radio-empty-icon">
          <AppIcon name="music" :size="30" />
        </view>
        <text class="radio-empty-title">当前词源暂时是空的</text>
        <text class="radio-empty-copy">试试切换到「按课」「熟词僻义」或去学习页攒点复习词吧。</text>
      </view>

      <!-- 底部大尺寸盲操控制栏 -->
      <view class="radio-controls">
        <view class="radio-transport">
          <button
            class="radio-side-btn"
            :disabled="queue.length <= 1"
            aria-label="上一词"
            @click="prevWord"
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M6 5h2.5v14H6V5Zm4.5 7 9.5 6.5V5.5L10.5 12Z" />
            </svg>
          </button>

          <button
            class="radio-play-btn"
            :class="{ 'is-playing': playing }"
            :disabled="queue.length === 0"
            :aria-label="playing ? '暂停听词' : '开始听词'"
            @click="togglePlay"
          >
            <svg v-if="playing" width="32" height="32" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="6.5" y="5" width="4" height="14" rx="1.4" />
              <rect x="13.5" y="5" width="4" height="14" rx="1.4" />
            </svg>
            <svg v-else width="32" height="32" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M7.5 5.2v13.6a1 1 0 0 0 1.54.84l10.6-6.8a1 1 0 0 0 0-1.68L9.04 4.36a1 1 0 0 0-1.54.84Z" />
            </svg>
          </button>

          <button
            class="radio-side-btn"
            :disabled="queue.length <= 1"
            aria-label="下一词"
            @click="nextWord"
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M15.5 5H18v14h-2.5V5Zm-11.5.5v13L13.5 12 4 5.5Z" />
            </svg>
          </button>
        </view>

        <view class="radio-quick-row">
          <button
            class="radio-quick-btn"
            :disabled="!currentWord || showReveal"
            @click="revealNow"
          >
            <AppIcon name="sparkles" :size="16" />
            <text class="radio-quick-text">立即揭晓</text>
          </button>
          <button
            class="radio-quick-btn is-mistake"
            :disabled="!currentWord"
            @click="markAsMistake"
          >
            <AppIcon name="target" :size="16" />
            <text class="radio-quick-text">{{ isCurrentWordMistake ? '已入错题' : '标为错词' }}</text>
          </button>
        </view>

        <!-- 醒目夜晚定时关闭栏：常驻主控区，到期双停止（TTS + BGM 并恢复音量 1.0） -->
        <view class="radio-sleep-bar glass-card" role="group" aria-label="夜晚定时关闭">
          <view class="radio-sleep-bar-head">
            <view class="radio-sleep-bar-title-wrap">
              <AppIcon name="moon" :size="15" />
              <text class="radio-sleep-bar-title">定时关闭</text>
            </view>
            <text v-if="sleepCountdownLabel" class="radio-sleep-bar-status">{{ sleepCountdownLabel }}</text>
            <text v-else class="radio-sleep-bar-idle">到期自动停 TTS 与 BGM</text>
          </view>
          <view class="radio-sleep-pills">
            <button
              v-for="opt in sleepChoices"
              :key="opt.value"
              class="radio-sleep-pill"
              :class="{ on: sleepTimerOption === opt.value }"
              :aria-pressed="sleepTimerOption === opt.value"
              @click="setSleepTimer(opt.value)"
            >{{ opt.label }}</button>
          </view>
        </view>
      </view>
    </view>

    <!-- ═══ 暗夜躺平屏保（全屏纯黑 #000000，双击 ≤ 320ms 解锁） ═══ -->
    <view
      v-if="sleepShield"
      class="radio-sleep-shield"
      role="dialog"
      aria-modal="true"
      aria-label="暗夜躺平屏保"
      @click="onShieldTap"
    >
      <view v-if="sleepCountdownLabel || shieldStatusNotice" class="shield-top">
        <text class="shield-timer">{{ sleepCountdownLabel || shieldStatusNotice }}</text>
      </view>

      <view class="shield-center">
        <text v-if="currentWord" class="shield-word serif">{{ currentWord.word }}</text>
        <text v-else class="shield-word serif">Vast Galaxy</text>

        <view class="shield-line-track" aria-hidden="true">
          <view
            class="shield-line-fill"
            :style="{ transform: `scaleX(${shieldProgress})` }"
          />
        </view>

        <text class="shield-meta">
          {{ phaseLabel }}<template v-if="queue.length"> · {{ currentIndex + 1 }}/{{ queue.length }}</template>
        </text>
      </view>

      <view class="shield-bottom">
        <text v-if="shieldFeedbackNotice" class="shield-feedback" role="status">{{ shieldFeedbackNotice }}</text>
        <button
          class="shield-mistake-btn"
          :class="{ 'is-marked': isCurrentWordMistake }"
          :disabled="!currentWord"
          :aria-label="isCurrentWordMistake ? '当前单词已入错题本' : '盲操将当前单词标为错词'"
          @click.stop="markCurrentInShield"
        >
          <text class="shield-mistake-text">{{ isCurrentWordMistake ? '已入错题' : '标为错词' }}</text>
        </button>
        <text class="shield-hint">双击空白处退出暗夜模式</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onHide, onLoad, onShow, onUnload } from '@dcloudio/uni-app';
import AppIcon from '@/components/AppIcon.vue';
import { useTTS } from '@/composables/useTTS';
import { getRareMeaning, getRareMeaningWords } from '@/data/rareMeanings';
import words from '@/data/wordsData';
import { useAiContextStore } from '@/stores/aiContext';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import { applyBgmMood, pausePlayback, setDuckVolume } from '@/utils/musicPlayer';
import {
  buildEmergencyKit,
  EMERGENCY_LIMITS,
  normalizeEmergencyLimit,
  type EmergencyLimit
} from '@/utils/emergencyKit';
import type { WordItem } from '@/utils/quiz';
import { getRadioPrefs, saveRadioPrefs } from '@/utils/storage';
import {
  buildRadioQueue,
  DEFAULT_RADIO_PREFS,
  getRadioSourceOptions,
  nextRadioIndex,
  nextRadioPhase,
  type RadioPhase,
  type RadioPrefs,
  type RadioSleepTimer,
  type RadioSource
} from '@/utils/wordRadio';
import { getStubbornBadge } from '@/utils/wrongStats';
import { useBackOverlay } from '@/utils/backNav';
import { useScrollLock } from '@/utils/scrollLock';

type SleepTimerOption = 'off' | '10' | '15' | '30' | '45' | '60' | 'round';

const store = useProgressStore();
const settings = useSettingsStore();
const lab = useLabStore();
const aiContext = useAiContextStore();
const { speak, stop } = useTTS();

const GAP_MS = 700;
const sourceOptions = computed(() => getRadioSourceOptions(store.customWordsCount > 0));
const emergencyLimits = EMERGENCY_LIMITS;
const units = Array.from({ length: 10 }, (_, i) => i + 1);
const repeatChoices = [1, 2] as const;
const pauseChoices: ReadonlyArray<{ seconds: RadioPrefs['pauseSeconds']; label: string }> = [
  { seconds: 1.5, label: '1.5s' },
  { seconds: 2.5, label: '2.5s' },
  { seconds: 4, label: '4s' }
];
const rateChoices: ReadonlyArray<RadioPrefs['rate']> = [0.75, 0.9, 1, 1.15];
const sleepChoices: ReadonlyArray<{ value: SleepTimerOption; label: string }> = [
  { value: 'off', label: '关闭' },
  { value: '10', label: '10分' },
  { value: '15', label: '15分' },
  { value: '30', label: '30分' },
  { value: '45', label: '45分' },
  { value: '60', label: '60分' },
  { value: 'round', label: '播完本轮' }
];

const selectedSource = ref<RadioSource>('lesson');
const emergencyLimit = ref<EmergencyLimit>(100);
const selectedUnit = ref(1);
const selectedLesson = ref(1);
const prefs = ref<RadioPrefs>({ ...DEFAULT_RADIO_PREFS });
const sleepTimerOption = ref<SleepTimerOption>('off');
const prefsOpen = ref(false);
const queue = ref<WordItem[]>([]);
const currentIndex = ref(0);
const phase = ref<RadioPhase>('idle');
const roundCompleted = ref(false);
const playing = ref(false);
const revealedManually = ref(false);
const recallProgress = ref(1);
const sleepShield = ref(false);
const sleepEndAt = ref<number | null>(null);
const shieldStatusNotice = ref('');
const shieldFeedbackNotice = ref('');
const nowTick = ref(Date.now());

let runToken = 0;
let phaseTimer: ReturnType<typeof setTimeout> | null = null;
let recallRaf: number | null = null;
let recallInterval: ReturnType<typeof setInterval> | null = null;
let clockInterval: ReturnType<typeof setInterval> | null = null;
let shieldFeedbackTimer: ReturnType<typeof setTimeout> | null = null;
let lastShieldTapAt = 0;
let bgmSwitchedNotified = false;

const unitLessons = computed(() =>
  [0, 1, 2, 3].map((offset) => (selectedUnit.value - 1) * 4 + offset + 1)
);

const currentWord = computed<WordItem | null>(() =>
  queue.value[currentIndex.value] ?? null
);

const isCurrentWordMistake = computed(() => {
  const id = currentWord.value?.id;
  if (!id) return false;
  return store.mistakes.some((item) => item.wordId === id);
});

const showReveal = computed(() =>
  revealedManually.value || phase.value === 'zh_speaking' || phase.value === 'gap'
);

const currentPosLabel = computed(() => {
  if (!currentWord.value) return '';
  const rawPos = (currentWord.value.pos || '').trim();
  const rawMeaning = (currentWord.value.meaning || '').trim();
  if (!rawPos) return '';
  return rawMeaning.toLowerCase().startsWith(rawPos.toLowerCase()) ? '' : rawPos;
});

const currentWrongBadge = computed(() => {
  if (!currentWord.value) return null;
  const badge = getStubbornBadge(store.wrongCountOf(currentWord.value.id));
  return badge.level === 'none' ? null : badge;
});

const currentRareInfo = computed(() =>
  currentWord.value ? getRareMeaning(currentWord.value.word) : null
);

const wordSizeClass = computed(() => {
  const len = currentWord.value?.word.length ?? 0;
  if (len >= 15) return 'is-xlong';
  if (len >= 11) return 'is-long';
  return '';
});

const phaseClass = computed(() =>
  roundCompleted.value ? 'is-done' : `is-${phase.value}`
);

const phaseLabel = computed(() => {
  if (roundCompleted.value) return '本轮完成';
  if (!playing.value && phase.value === 'idle') return queue.value.length ? '已就绪' : '空队列';
  if (!playing.value) return '已暂停';
  switch (phase.value) {
    case 'en_speaking': return '英文朗读';
    case 'pause_recall': return '回想倒计时';
    case 'zh_speaking': return '中文释义';
    case 'gap': return '间隔';
    default: return '已就绪';
  }
});

const progressRatio = computed(() => {
  if (phase.value === 'pause_recall') return recallProgress.value;
  if (phase.value === 'en_speaking') return 1;
  if (phase.value === 'zh_speaking') return 1;
  return 0;
});

const shieldProgress = computed(() => {
  if (phase.value === 'pause_recall') return recallProgress.value;
  if (phase.value === 'en_speaking') return 0.9;
  if (phase.value === 'zh_speaking') return 0.65;
  return 0.16;
});

const sleepCountdownLabel = computed(() => {
  if (sleepTimerOption.value === 'round') return '🌙 本轮结束后关闭';
  if (sleepEndAt.value === null) return '';
  const remainMs = Math.max(0, sleepEndAt.value - nowTick.value);
  const totalSec = Math.ceil(remainMs / 1000);
  const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  return `🌙 ${mm}:${ss} 后关闭`;
});

function setRadioSleepClass(active: boolean) {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.classList.toggle('radio-sleep-active', active);
  }
}

watch(sleepShield, (active) => {
  setRadioSleepClass(active);
});

useBackOverlay(
  sleepShield,
  () => {
    lastShieldTapAt = 0;
    clearShieldFeedback();
    sleepShield.value = false;
  },
  { id: 'radio-sleep-shield', priority: 360, scope: 'page' }
);
useScrollLock(sleepShield, 'radio-sleep-shield');

function sleepOptionDeadlineMs(opt: SleepTimerOption, now = Date.now()): number | null {
  if (opt === '10' || opt === '15' || opt === '30' || opt === '45' || opt === '60') {
    return now + Number(opt) * 60_000;
  }
  return null;
}

function resetSleepTimerState() {
  clearClockTimer();
  sleepEndAt.value = null;
  sleepTimerOption.value = 'off';
  prefs.value = { ...prefs.value, sleepTimer: 'off' };
  persistPrefs();
}

function triggerSleepShutdown(reason: 'timer' | 'round') {
  stopEngine(true);
  resetSleepTimerState();
  void pausePlayback()
    .catch(() => undefined)
    .finally(() => {
      void setDuckVolume(1);
    });
  if (sleepShield.value) {
    shieldStatusNotice.value = reason === 'round' ? '🌙 本轮已播完，已关闭音频' : '🌙 定时已到，已关闭音频';
  } else {
    uni.showToast({
      title: reason === 'round' ? '本轮已播完，已停播并恢复音量' : '定时已到，已停播并恢复音量',
      icon: 'none'
    });
  }
}

function clearTimers() {
  if (phaseTimer !== null) {
    clearTimeout(phaseTimer);
    phaseTimer = null;
  }
  if (recallRaf !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(recallRaf);
    recallRaf = null;
  }
  if (recallInterval !== null) {
    clearInterval(recallInterval);
    recallInterval = null;
  }
}

function clearClockTimer() {
  if (clockInterval !== null) {
    clearInterval(clockInterval);
    clockInterval = null;
  }
}

function startClockTimer() {
  clearClockTimer();
  if (sleepEndAt.value === null) return;
  clockInterval = setInterval(() => {
    nowTick.value = Date.now();
    if (sleepEndAt.value !== null && nowTick.value >= sleepEndAt.value) {
      triggerSleepShutdown('timer');
    }
  }, 1000);
}

function stopEngine(resetToIdle = false) {
  runToken += 1;
  clearTimers();
  playing.value = false;
  if (resetToIdle) {
    phase.value = 'idle';
    roundCompleted.value = false;
    recallProgress.value = 1;
  }
  stop();
  void setDuckVolume(1);
}

function cleanZhMeaning(raw: string): string {
  return String(raw || '')
    .replace(/\b(?:adv|adj|vt|vi|prep|conj|pron|num|art|int|aux|n|v)\.\s*/gi, '')
    .replace(/[()（）【】\[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function waitMs(ms: number, token: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (token !== runToken) {
      resolve(false);
      return;
    }
    phaseTimer = setTimeout(() => {
      phaseTimer = null;
      resolve(token === runToken);
    }, Math.max(0, ms));
  });
}

function runRecallCountdown(durationMs: number, token: number): Promise<boolean> {
  recallProgress.value = 1;
  const started = Date.now();
  const safeDuration = Math.max(100, durationMs);

  return new Promise((resolve) => {
    if (token !== runToken) {
      resolve(false);
      return;
    }

    const tick = () => {
      if (token !== runToken) {
        clearTimers();
        resolve(false);
        return;
      }
      const elapsed = Date.now() - started;
      const ratio = Math.max(0, 1 - elapsed / safeDuration);
      recallProgress.value = ratio;
      if (elapsed >= safeDuration) {
        clearTimers();
        recallProgress.value = 0;
        resolve(true);
        return;
      }
      if (typeof requestAnimationFrame === 'function') {
        recallRaf = requestAnimationFrame(tick);
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      recallRaf = requestAnimationFrame(tick);
    } else {
      recallInterval = setInterval(tick, 50);
    }

    phaseTimer = setTimeout(() => {
      clearTimers();
      recallProgress.value = 0;
      resolve(token === runToken);
    }, safeDuration + 20);
  });
}

async function runRadioLoop(startToken: number) {
  let activePhase: RadioPhase = 'en_speaking';
  let repeatIdx = 0;

  while (startToken === runToken && playing.value && queue.value.length > 0) {
    const word = queue.value[currentIndex.value];
    if (!word) break;

    if (sleepEndAt.value !== null && Date.now() >= sleepEndAt.value) {
      triggerSleepShutdown('timer');
      return;
    }

    phase.value = activePhase;

    if (activePhase === 'en_speaking') {
      await setDuckVolume(0.22);
      if (startToken !== runToken) break;
      try {
        await speak(word.word, {
          lang: 'en',
          rate: prefs.value.rate,
          awaitEnd: true,
          silent: true
        });
      } catch {
        // 发音失败时不卡死电台节奏，短暂停顿后继续
        const ok = await waitMs(650, startToken);
        if (!ok) break;
      }
      if (startToken !== runToken) break;
      repeatIdx += 1;
      if (repeatIdx < prefs.value.enRepeats) {
        const ok = await waitMs(480, startToken);
        if (!ok) break;
        continue;
      }
      repeatIdx = 0;
      void setDuckVolume(1);
      const nextAfterEn = nextRadioPhase(activePhase, prefs.value.speakZh);
      activePhase = nextAfterEn === 'next' ? 'gap' : nextAfterEn;
      continue;
    }

    if (activePhase === 'pause_recall') {
      void setDuckVolume(1);
      const ok = await runRecallCountdown(Math.round(prefs.value.pauseSeconds * 1000), startToken);
      if (!ok) break;
      const nextAfterRecall = nextRadioPhase(activePhase, prefs.value.speakZh);
      activePhase = nextAfterRecall === 'next' ? 'gap' : nextAfterRecall;
      continue;
    }

    if (activePhase === 'zh_speaking') {
      revealedManually.value = true;
      const zhText = cleanZhMeaning(word.meaning);
      if (zhText) {
        await setDuckVolume(0.22);
        if (startToken !== runToken) break;
        try {
          await speak(zhText, {
            lang: 'zh',
            rate: prefs.value.rate,
            awaitEnd: true,
            silent: true
          });
        } catch {
          const ok = await waitMs(750, startToken);
          if (!ok) break;
        }
        if (startToken !== runToken) break;
      }
      void setDuckVolume(1);
      const nextAfterZh = nextRadioPhase(activePhase, prefs.value.speakZh);
      activePhase = nextAfterZh === 'next' ? 'gap' : nextAfterZh;
      continue;
    }

    if (activePhase === 'gap') {
      revealedManually.value = true;
      void setDuckVolume(1);
      const ok = await waitMs(GAP_MS, startToken);
      if (!ok) break;

      const effectiveLoopMode = sleepTimerOption.value === 'round' ? 'once' : prefs.value.loopMode;
      const nextIdx = nextRadioIndex(currentIndex.value, queue.value.length, effectiveLoopMode);
      if (nextIdx === null || nextIdx < 0) {
        if (sleepTimerOption.value === 'round') {
          phase.value = 'idle';
          roundCompleted.value = true;
          triggerSleepShutdown('round');
        } else {
          stopEngine(false);
          phase.value = 'idle';
          roundCompleted.value = true;
          uni.showToast({ title: '本轮听词完成', icon: 'none' });
        }
        return;
      }
      currentIndex.value = nextIdx;
      revealedManually.value = false;
      activePhase = 'en_speaking';
      repeatIdx = 0;
      continue;
    }

    stopEngine(false);
    phase.value = 'idle';
    roundCompleted.value = true;
    return;
  }

  if (startToken === runToken) {
    void setDuckVolume(1);
  }
}

function startPlayback() {
  if (queue.value.length === 0) return;
  if (roundCompleted.value) {
    currentIndex.value = 0;
    revealedManually.value = false;
    roundCompleted.value = false;
  }
  stopEngine(false);
  playing.value = true;
  if (sleepEndAt.value === null) {
    const deadline = sleepOptionDeadlineMs(sleepTimerOption.value, Date.now());
    if (deadline !== null) {
      sleepEndAt.value = deadline;
      startClockTimer();
    }
  }
  const token = runToken;
  void runRadioLoop(token);
}

function togglePlay() {
  if (playing.value) {
    stopEngine(false);
  } else {
    startPlayback();
  }
}

function clearShieldFeedback() {
  if (shieldFeedbackTimer !== null) {
    clearTimeout(shieldFeedbackTimer);
    shieldFeedbackTimer = null;
  }
  shieldFeedbackNotice.value = '';
}

function showShieldFeedback(text: string, ms = 2600) {
  clearShieldFeedback();
  shieldFeedbackNotice.value = text;
  shieldFeedbackTimer = setTimeout(() => {
    shieldFeedbackTimer = null;
    shieldFeedbackNotice.value = '';
  }, ms);
}

function jumpTo(nextIdx: number) {
  if (queue.value.length === 0) return;
  const clamped = ((nextIdx % queue.value.length) + queue.value.length) % queue.value.length;
  const wasPlaying = playing.value;
  stopEngine(true);
  clearShieldFeedback();
  currentIndex.value = clamped;
  revealedManually.value = false;
  if (wasPlaying) {
    playing.value = true;
    const token = runToken;
    void runRadioLoop(token);
  }
}

function prevWord() {
  jumpTo(currentIndex.value - 1);
}

function nextWord() {
  jumpTo(currentIndex.value + 1);
}

function revealNow() {
  revealedManually.value = true;
}

function markAsMistake() {
  if (!currentWord.value) return;
  if (isCurrentWordMistake.value && !store.isWordKnown(currentWord.value.id)) {
    uni.showToast({ title: '已在错题本', icon: 'none' });
    return;
  }
  const pulled = store.recordMistake(currentWord.value.id, 'study');
  uni.showToast({
    title: pulled ? '已标为错词，并从已学会拉回未学会' : '已标为错词',
    icon: 'none'
  });
}

function triggerSubtleHaptic() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(15);
    }
  } catch {
    // 忽略震动限制
  }
}

function markCurrentInShield() {
  if (!currentWord.value) return;
  if (isCurrentWordMistake.value && !store.isWordKnown(currentWord.value.id)) {
    triggerSubtleHaptic();
    return;
  }
  const pulled = store.recordMistake(currentWord.value.id, 'study');
  triggerSubtleHaptic();
  showShieldFeedback(pulled ? '已入错题 · 已拉回未学会' : '已入错题');
}

function rebuildQueue(keepPlaying = false) {
  const wasPlaying = keepPlaying && playing.value;
  stopEngine(true);
  const emergencyWords = selectedSource.value === 'emergency'
    ? buildEmergencyKit({
        words: words as WordItem[],
        progress: store.progress,
        mistakes: store.mistakes,
        wrongCounts: store.wrongCounts,
        confusables: store.confusables,
        limit: emergencyLimit.value
      }).words
    : undefined;
  queue.value = buildRadioQueue({
    source: selectedSource.value,
    lessonId: selectedLesson.value,
    allWords: words as WordItem[],
    mistakeWords: store.mistakeWords(),
    nemesisWords: store.nemesisPool,
    rareWords: getRareMeaningWords(),
    dueWords: store.dueWords(),
    emergencyWords,
    customWords: store.customWords,
    shuffle: prefs.value.shuffle
  });
  currentIndex.value = 0;
  revealedManually.value = false;
  if (wasPlaying && queue.value.length > 0) {
    startPlayback();
  }
}

function selectSource(source: RadioSource) {
  if (selectedSource.value === source) return;
  selectedSource.value = source;
  rebuildQueue(false);
}

function selectEmergencyLimit(limit: EmergencyLimit) {
  if (emergencyLimit.value === limit) return;
  emergencyLimit.value = limit;
  rebuildQueue(playing.value);
}

function selectUnit(unit: number) {
  selectedUnit.value = unit;
  const firstLesson = (unit - 1) * 4 + 1;
  selectedLesson.value = firstLesson;
  rebuildQueue(false);
}

function selectLesson(lesson: number) {
  selectedLesson.value = lesson;
  selectedUnit.value = Math.ceil(lesson / 4);
  rebuildQueue(false);
}

function stepLesson(delta: -1 | 1) {
  const next = Math.min(40, Math.max(1, selectedLesson.value + delta));
  if (next === selectedLesson.value) return;
  selectLesson(next);
}

function persistPrefs() {
  saveRadioPrefs({ ...prefs.value });
}

function updatePref<K extends keyof RadioPrefs>(key: K, value: RadioPrefs[K]) {
  prefs.value = { ...prefs.value, [key]: value };
  persistPrefs();
}

function toggleShuffle() {
  prefs.value = { ...prefs.value, shuffle: !prefs.value.shuffle };
  persistPrefs();
  rebuildQueue(playing.value);
}

function setSleepTimer(value: SleepTimerOption) {
  sleepTimerOption.value = value;
  shieldStatusNotice.value = '';
  const persistedValue: RadioSleepTimer =
    value === 'off' || value === '10' || value === '30' || value === 'round'
      ? value
      : 'off';
  prefs.value = { ...prefs.value, sleepTimer: persistedValue };
  persistPrefs();
  const deadline = sleepOptionDeadlineMs(value, Date.now());
  sleepEndAt.value = typeof deadline === 'number' && deadline > 0 ? deadline : null;
  nowTick.value = Date.now();
  startClockTimer();
}

function enterSleepShield() {
  lastShieldTapAt = 0;
  shieldStatusNotice.value = '';
  clearShieldFeedback();
  sleepShield.value = true;
}

function onShieldTap() {
  const now = Date.now();
  if (lastShieldTapAt > 0 && now - lastShieldTapAt <= 320) {
    lastShieldTapAt = 0;
    clearShieldFeedback();
    sleepShield.value = false;
    return;
  }
  lastShieldTapAt = now;
}

function triggerChillBgm() {
  void applyBgmMood('chill', {
    enabled: settings.bgmAutoSwitch,
    chillIds: settings.bgmChillIds,
    hypeIds: settings.bgmHypeIds,
    availableTracks: lab.music.tracks
  })
    .then((res) => {
      if (res.switched && !bgmSwitchedNotified) {
        bgmSwitchedNotified = true;
        uni.showToast({ title: '已切换至舒缓歌单', icon: 'none' });
      }
    })
    .catch(() => undefined);
}

function goBack() {
  stopEngine(true);
  const pages = getCurrentPages();
  if (pages.length > 1) {
    uni.navigateBack();
  } else {
    uni.reLaunch({ url: '/pages/index/index' });
  }
}

onLoad((params) => {
  if (!store.loaded) store.init();
  lab.init();

  const savedPrefs = getRadioPrefs();
  prefs.value = { ...DEFAULT_RADIO_PREFS, ...(savedPrefs || {}) };
  sleepTimerOption.value = prefs.value.sleepTimer === 'round' ? 'round' : 'off';

  const rawSource = String(params?.source || 'lesson');
  const availableSources = getRadioSourceOptions(store.customWordsCount > 0);
  const validSource = availableSources.some((o) => o.value === rawSource);
  selectedSource.value = (validSource ? rawSource : 'lesson') as RadioSource;
  emergencyLimit.value = normalizeEmergencyLimit(params?.limit);

  const defaultLesson = store.nextLessonToStudy() || 1;
  const paramLesson = Number(params?.lesson);
  const paramUnit = Number(params?.unit);

  if (Number.isInteger(paramLesson) && paramLesson >= 1 && paramLesson <= 40) {
    selectedLesson.value = paramLesson;
    selectedUnit.value = Math.ceil(paramLesson / 4);
  } else if (Number.isInteger(paramUnit) && paramUnit >= 1 && paramUnit <= 10) {
    selectedUnit.value = paramUnit;
    selectedLesson.value = (paramUnit - 1) * 4 + 1;
  } else {
    selectedLesson.value = defaultLesson;
    selectedUnit.value = Math.ceil(defaultLesson / 4);
  }

  rebuildQueue(false);
  triggerChillBgm();
});

function syncAiContext() {
  const w = currentWord.value;
  const sourceLabel = sourceOptions.value.find((o) => o.value === selectedSource.value)?.label || '听词电台';
  const statusText = playing.value ? '播放中' : (roundCompleted.value ? '本轮完成' : '已暂停');
  aiContext.setContext({
    page: 'other',
    label: w ? `听词电台：${w.word}` : '听词电台',
    word: w
      ? {
          id: w.id,
          word: w.word,
          phonetic: w.phonetic,
          meaning: w.meaning,
          unit: w.unit,
          lesson: w.lesson
        }
      : null,
    extraHint: `词源：${sourceLabel} · 状态：${statusText}${queue.value.length ? ` · 进度 ${currentIndex.value + 1}/${queue.value.length}` : ''}${sleepShield.value ? ' · 暗夜屏保中' : ''}`
  });
}

watch(
  [currentWord, selectedSource, playing, roundCompleted, sleepShield, () => queue.value.length, currentIndex],
  syncAiContext
);

onMounted(() => {
  syncAiContext();
});

onShow(() => {
  if (!store.loaded) store.init();
  lab.init();
  setRadioSleepClass(sleepShield.value);
  syncAiContext();
  triggerChillBgm();
});

onHide(() => {
  setRadioSleepClass(false);
  clearShieldFeedback();
  stopEngine(false);
});

onUnload(() => {
  setRadioSleepClass(false);
  clearShieldFeedback();
  clearClockTimer();
  stopEngine(true);
  aiContext.clearContext('other');
});

onBeforeUnmount(() => {
  setRadioSleepClass(false);
  clearShieldFeedback();
  clearClockTimer();
  stopEngine(true);
  aiContext.clearContext('other');
});
</script>

<style scoped>
.radio-page {
  min-height: 100vh;
}

.radio-content {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
  padding-bottom: calc(44rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
}

.radio-topbar {
  margin-bottom: 4rpx;
  gap: 14rpx;
}

.radio-heading {
  flex: 1;
  min-width: 0;
  margin-left: 4rpx;
}

.radio-head-actions {
  display: flex;
  align-items: center;
  gap: 10rpx;
  flex: 0 0 auto;
}

.radio-shield-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  height: 68rpx;
  margin: 0;
  padding: 0 20rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  transition: transform 120ms ease, opacity 120ms ease;
}
.radio-shield-btn::after { border: 0; }
.radio-shield-btn:active { transform: scale(0.94); }
.radio-shield-btn-text {
  font-size: 22rpx;
  font-weight: 700;
}

.radio-pref-btn.is-open {
  background: rgba(var(--accent-rgb), 0.16);
  border-color: rgba(var(--accent-rgb), 0.36);
  color: var(--accent-ink);
}

.radio-source-scroll,
.radio-unit-scroll {
  width: 100%;
  white-space: nowrap;
}

.radio-source-row,
.radio-chip-row {
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
}

.radio-source-chip {
  margin: 0;
  padding: 12rpx 24rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  line-height: 1.25;
  transition: transform 120ms ease, opacity 120ms ease;
}
.radio-source-chip::after { border: 0; }
.radio-source-chip:active { transform: scale(0.95); }
.radio-source-chip.on {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
  box-shadow: 4rpx 8rpx 18rpx var(--glow);
}
.radio-source-text {
  font-size: 23rpx;
  font-weight: 720;
}

.radio-lesson-picker {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.radio-emergency-picker {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  flex-wrap: wrap;
}

.radio-emergency-label {
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 680;
  white-space: nowrap;
}

.radio-emergency-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}

.radio-mini-chip {
  margin: 0;
  padding: 7rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 680;
  line-height: 1.3;
}
.radio-mini-chip::after { border: 0; }
.radio-mini-chip.on {
  background: rgba(var(--accent-rgb), 0.16);
  border-color: rgba(var(--accent-rgb), 0.42);
  color: var(--accent-ink);
}

.radio-lesson-row {
  display: flex;
  align-items: center;
  gap: 10rpx;
}

.radio-lesson-step {
  width: 56rpx;
  height: 56rpx;
  margin: 0;
  padding: 0;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
}
.radio-lesson-step::after { border: 0; }
.radio-lesson-step.is-flip {
  transform: rotate(180deg);
}

.radio-lesson-pills {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10rpx;
}

.radio-lesson-chip {
  margin: 0;
  padding: 10rpx 0;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 22rpx;
  font-weight: 700;
  line-height: 1.25;
}
.radio-lesson-chip::after { border: 0; }
.radio-lesson-chip.on {
  background: rgba(var(--accent-rgb), 0.16);
  border-color: rgba(var(--accent-rgb), 0.42);
  color: var(--accent-ink);
}

.radio-prefs {
  padding: 20rpx 22rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  animation: radio-panel-in 180ms cubic-bezier(0.22, 1, 0.32, 1) both;
}

@keyframes radio-panel-in {
  from { opacity: 0; transform: translate3d(0, -10rpx, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}

.radio-pref-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}
.radio-pref-row.is-col {
  flex-direction: column;
  align-items: stretch;
  gap: 10rpx;
}
.radio-pref-row-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.radio-pref-label {
  color: var(--text);
  font-size: 23rpx;
  font-weight: 680;
}
.radio-sleep-rem {
  color: var(--accent-ink);
  font-size: 22rpx;
  font-weight: 740;
  font-variant-numeric: tabular-nums;
}
.radio-pref-pills {
  display: flex;
  align-items: center;
  gap: 8rpx;
}
.radio-pref-pills.is-wrap {
  flex-wrap: wrap;
}
.radio-pref-pill {
  margin: 0;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 680;
  line-height: 1.3;
}
.radio-pref-pill::after { border: 0; }
.radio-pref-pill.on {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}

.radio-switch {
  position: relative;
  width: 82rpx;
  height: 46rpx;
  margin: 0;
  padding: 4rpx;
  border: 1rpx solid var(--line);
  border-radius: 999rpx;
  background: var(--surface-soft);
  display: flex;
  align-items: center;
}
.radio-switch::after { border: 0; }
.radio-switch.is-on {
  background: var(--accent-gradient);
  border-color: transparent;
}
.radio-switch-knob {
  width: 36rpx;
  height: 36rpx;
  border-radius: 50%;
  background: #ffffff;
  transform: translate3d(0, 0, 0);
  transition: transform 180ms cubic-bezier(0.22, 1, 0.32, 1);
  box-shadow: 0 2rpx 6rpx rgba(0, 0, 0, 0.2);
}
.radio-switch.is-on .radio-switch-knob {
  transform: translate3d(34rpx, 0, 0);
}

.radio-stage-card {
  padding: 36rpx 30rpx 32rpx;
  display: flex;
  flex-direction: column;
  gap: 24rpx;
  min-height: 480rpx;
}

.radio-stage-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}

.radio-index {
  color: var(--text-secondary);
  font-size: 24rpx;
  font-weight: 680;
  font-variant-numeric: tabular-nums;
}

.radio-phase-pill {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
}
.radio-phase-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.7;
}
.radio-phase-pill.is-en_speaking,
.radio-phase-pill.is-zh_speaking {
  color: var(--accent-ink);
  background: rgba(var(--accent-rgb), 0.14);
  border-color: rgba(var(--accent-rgb), 0.30);
}
.radio-phase-pill.is-pause_recall {
  color: var(--warning);
  background: rgba(183, 120, 34, 0.12);
  border-color: rgba(183, 120, 34, 0.30);
}
.radio-phase-pill.is-done {
  color: var(--success);
  background: rgba(22, 136, 95, 0.12);
  border-color: rgba(22, 136, 95, 0.28);
}
.radio-phase-text {
  font-size: 21rpx;
  font-weight: 720;
}

.radio-word-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12rpx;
  padding: 30rpx 0 18rpx;
  text-align: center;
}

.radio-word {
  color: var(--text);
  font-size: 86rpx;
  font-weight: 760;
  line-height: 1.12;
  letter-spacing: -0.5rpx;
  overflow-wrap: anywhere;
}
.radio-word.is-long {
  font-size: 64rpx;
}
.radio-word.is-xlong {
  font-size: 50rpx;
}

.radio-phonetic {
  color: var(--text-secondary);
  font-size: 26rpx;
  letter-spacing: 0.4rpx;
}

.radio-recall-track {
  width: 100%;
  height: 8rpx;
  border-radius: 999rpx;
  background: var(--surface-soft);
  overflow: hidden;
}
.radio-recall-fill {
  width: 100%;
  height: 100%;
  border-radius: 999rpx;
  background: var(--accent-track);
  transform-origin: left center;
  transform: scaleX(0);
  will-change: transform;
}
.radio-recall-fill.is-recall {
  background: linear-gradient(90deg, var(--warning), var(--accent));
}

.radio-reveal {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12rpx;
  padding: 18rpx 16rpx;
  border-radius: 22rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  animation: radio-reveal-in 180ms cubic-bezier(0.22, 1, 0.32, 1) both;
}

@keyframes radio-reveal-in {
  from { opacity: 0; transform: translate3d(0, 10rpx, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}

.radio-meaning-row {
  display: flex;
  align-items: baseline;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8rpx;
  text-align: center;
}
.radio-pos {
  padding: 2rpx 10rpx;
  border-radius: 8rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 720;
}
.radio-meaning {
  color: var(--text);
  font-size: 30rpx;
  font-weight: 660;
  line-height: 1.45;
}

.radio-badges-row {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8rpx;
}
.radio-wrong-pill {
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  font-size: 19rpx;
  font-weight: 730;
  border: 1rpx solid rgba(215, 76, 100, 0.30);
  background: rgba(215, 76, 100, 0.12);
  color: var(--danger);
}
.radio-wrong-pill.is-habitual {
  border-color: rgba(234, 88, 12, 0.38);
  background: rgba(234, 88, 12, 0.12);
  color: #c2410c;
}
.radio-wrong-pill.is-nemesis {
  border-color: rgba(215, 76, 100, 0.48);
  background: rgba(215, 76, 100, 0.18);
  color: var(--danger);
}
.radio-rare-chip {
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(183, 120, 34, 0.34);
  background: rgba(183, 120, 34, 0.14);
  color: var(--warning);
  font-size: 19rpx;
  font-weight: 730;
}

.radio-rare-bar {
  width: 100%;
  padding: 12rpx 14rpx;
  border-radius: 14rpx;
  border: 1rpx solid rgba(183, 120, 34, 0.30);
  background: rgba(183, 120, 34, 0.10);
  display: flex;
  flex-direction: column;
  gap: 4rpx;
  text-align: center;
}
.radio-rare-pair {
  color: var(--text);
  font-size: 21rpx;
  font-weight: 700;
}
.radio-rare-tip {
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.4;
}

.radio-reveal-placeholder {
  min-height: 92rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
}
.radio-placeholder-text {
  color: var(--text-secondary);
  font-size: 23rpx;
}

.radio-empty {
  padding: 64rpx 32rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14rpx;
  text-align: center;
}
.radio-empty-icon {
  width: 84rpx;
  height: 84rpx;
  border-radius: 28rpx;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
}
.radio-empty-title {
  color: var(--text);
  font-size: 30rpx;
  font-weight: 750;
}
.radio-empty-copy {
  color: var(--text-secondary);
  font-size: 23rpx;
  line-height: 1.55;
}

.radio-controls {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 20rpx;
  padding-top: 12rpx;
}

.radio-transport {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 42rpx;
}

.radio-side-btn {
  width: 96rpx;
  height: 96rpx;
  margin: 0;
  padding: 0;
  border-radius: 50%;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease, opacity 120ms ease;
}
.radio-side-btn::after { border: 0; }
.radio-side-btn:active { transform: scale(0.92); }
.radio-side-btn[disabled] { opacity: 0.4; }

.radio-play-btn {
  width: 144rpx;
  height: 144rpx;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 18rpx 38rpx -12rpx var(--glow), inset 0 2rpx 0 rgba(255, 255, 255, 0.34);
  transition: transform 140ms cubic-bezier(0.22, 1, 0.32, 1), opacity 140ms ease;
}
.radio-play-btn::after { border: 0; }
.radio-play-btn:active { transform: scale(0.93); }
.radio-play-btn[disabled] { opacity: 0.45; }

.radio-quick-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16rpx;
}

.radio-quick-btn {
  min-height: 86rpx;
  margin: 0;
  padding: 0 18rpx;
  border-radius: 22rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
  transition: transform 120ms ease, opacity 120ms ease;
}
.radio-quick-btn::after { border: 0; }
.radio-quick-btn:active { transform: scale(0.97); }
.radio-quick-btn[disabled] { opacity: 0.45; }
.radio-quick-btn.is-mistake {
  color: var(--danger);
  border-color: rgba(215, 76, 100, 0.32);
  background: rgba(215, 76, 100, 0.08);
}
.radio-quick-text {
  font-size: 25rpx;
  font-weight: 720;
}

/* ── 夜晚定时关闭醒目胶囊栏 ── */
.radio-sleep-bar {
  padding: 18rpx 20rpx;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.radio-sleep-bar-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}
.radio-sleep-bar-title-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  color: var(--text);
}
.radio-sleep-bar-title {
  font-size: 23rpx;
  font-weight: 730;
}
.radio-sleep-bar-status {
  color: var(--accent-ink);
  font-size: 21rpx;
  font-weight: 740;
  font-variant-numeric: tabular-nums;
}
.radio-sleep-bar-idle {
  color: var(--text-secondary);
  font-size: 20rpx;
}
.radio-sleep-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx;
}
.radio-sleep-pill {
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 680;
  line-height: 1.25;
  transition: transform 120ms ease, opacity 120ms ease;
}
.radio-sleep-pill::after { border: 0; }
.radio-sleep-pill:active { transform: scale(0.95); }
.radio-sleep-pill.on {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
  box-shadow: 0 6rpx 14rpx var(--glow);
}

/* ═══ 暗夜躺平屏保：纯黑 OLED 护眼，z-index: 360 ═══ */
.radio-sleep-shield {
  position: fixed;
  inset: 0;
  z-index: 360;
  background: #000000;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: calc(84rpx + max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)))
    48rpx
    calc(260rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  animation: shield-fade-in 240ms ease both;
  will-change: opacity;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.shield-top {
  position: fixed;
  left: 0;
  right: 0;
  top: calc(56rpx + max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)));
  display: flex;
  justify-content: center;
  pointer-events: none;
}

.shield-timer {
  color: rgba(154, 166, 188, 0.48);
  font-size: 23rpx;
  font-weight: 560;
  letter-spacing: 0.8rpx;
  font-variant-numeric: tabular-nums;
}

@keyframes shield-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.shield-center {
  width: 100%;
  max-width: 620rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 32rpx;
  text-align: center;
}

.shield-word {
  color: #5c6675;
  font-size: 76rpx;
  font-weight: 620;
  line-height: 1.15;
  letter-spacing: 0.5rpx;
  overflow-wrap: anywhere;
}

.shield-line-track {
  width: 68%;
  height: 3rpx;
  border-radius: 999rpx;
  background: rgba(140, 154, 176, 0.14);
  overflow: hidden;
}

.shield-line-fill {
  width: 100%;
  height: 100%;
  background: rgba(154, 157, 247, 0.42);
  transform-origin: left center;
  transform: scaleX(0.2);
  will-change: transform;
}

.shield-meta {
  color: rgba(140, 154, 176, 0.45);
  font-size: 22rpx;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.8rpx;
}

.shield-bottom {
  position: fixed;
  left: 48rpx;
  right: 48rpx;
  bottom: calc(52rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20rpx;
}

.shield-feedback {
  text-align: center;
  color: rgba(168, 138, 118, 0.56);
  font-size: 22rpx;
  font-weight: 560;
  letter-spacing: 0.8rpx;
  pointer-events: none;
}

.shield-mistake-btn {
  width: 100%;
  max-width: 460rpx;
  min-height: 104rpx;
  margin: 0;
  padding: 0 36rpx;
  border-radius: 28rpx;
  border: 1rpx solid rgba(120, 130, 148, 0.18);
  background: rgba(24, 26, 32, 0.72);
  color: rgba(156, 166, 184, 0.58);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease, opacity 120ms ease;
}
.shield-mistake-btn::after { border: 0; }
.shield-mistake-btn:active {
  transform: scale(0.97);
  background: rgba(38, 42, 50, 0.85);
}
.shield-mistake-btn[disabled] {
  opacity: 0.28;
}
.shield-mistake-btn.is-marked {
  border-color: rgba(176, 98, 112, 0.28);
  background: rgba(38, 22, 26, 0.65);
  color: rgba(188, 128, 140, 0.62);
}
.shield-mistake-text {
  font-size: 29rpx;
  font-weight: 600;
  letter-spacing: 2rpx;
}

.shield-hint {
  text-align: center;
  color: rgba(140, 154, 176, 0.28);
  font-size: 21rpx;
  letter-spacing: 1rpx;
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  .radio-prefs,
  .radio-reveal,
  .radio-sleep-shield,
  .radio-switch-knob,
  .radio-play-btn,
  .radio-side-btn,
  .radio-quick-btn,
  .radio-source-chip,
  .radio-shield-btn {
    animation: none;
    transition: none;
  }
}
</style>

<style>
html.is-wide .radio-content {
  max-width: 780px;
}
html.is-wide .radio-word {
  font-size: 106rpx;
}
html[data-theme="dark"] .radio-rare-bar,
html.has-photo.photo-dark .radio-rare-bar {
  border-color: rgba(245, 158, 11, 0.42);
  background: rgba(120, 53, 15, 0.38);
}
html[data-theme="dark"] .radio-rare-chip,
html.has-photo.photo-dark .radio-rare-chip {
  background: rgba(245, 158, 11, 0.22);
  border-color: rgba(251, 191, 36, 0.44);
  color: #fde68a;
}
html[data-theme="dark"] .radio-wrong-pill.is-habitual,
html.has-photo.photo-dark .radio-wrong-pill.is-habitual {
  color: #fd9b59;
  background: rgba(249, 115, 22, 0.22);
  border-color: rgba(249, 115, 22, 0.46);
}
html[data-theme="dark"] .radio-wrong-pill.is-nemesis,
html.has-photo.photo-dark .radio-wrong-pill.is-nemesis {
  color: #ff8ea1;
  background: rgba(239, 83, 111, 0.24);
  border-color: rgba(255, 112, 136, 0.50);
}
html[data-theme="dark"] .radio-quick-btn.is-mistake,
html.has-photo.photo-dark .radio-quick-btn.is-mistake {
  background: rgba(255, 130, 149, 0.14);
  border-color: rgba(255, 130, 149, 0.38);
}
html.glass-off .radio-stage-card,
html.glass-off .radio-prefs,
html.glass-off .radio-sleep-bar,
html.glass-off .radio-empty {
  background: var(--dialog-fill);
  border-color: var(--line);
}
</style>
