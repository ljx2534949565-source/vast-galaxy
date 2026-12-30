import type { WordItem } from '@/utils/quiz';

export type RadioSource = 'lesson' | 'mistakes' | 'nemesis' | 'rare' | 'review' | 'emergency' | 'custom';
export type RadioLoopMode = 'loop' | 'once';
export type RadioSleepTimer = 'off' | '10' | '20' | '30' | 'round';
export type RadioPhase = 'idle' | 'en_speaking' | 'pause_recall' | 'zh_speaking' | 'gap';

export interface RadioPrefs {
  enRepeats: 1 | 2;
  pauseSeconds: 1.5 | 2.5 | 4;
  speakZh: boolean;
  rate: 0.75 | 0.9 | 1 | 1.15;
  loopMode: RadioLoopMode;
  shuffle: boolean;
  sleepTimer: RadioSleepTimer;
}

export const DEFAULT_RADIO_PREFS: RadioPrefs = {
  enRepeats: 2,
  pauseSeconds: 2.5,
  speakZh: true,
  rate: 0.9,
  loopMode: 'loop',
  shuffle: false,
  sleepTimer: 'off'
};

export const RADIO_SOURCE_OPTIONS: ReadonlyArray<{ value: RadioSource; label: string }> = [
  { value: 'lesson', label: '当前课节' },
  { value: 'mistakes', label: '错题本' },
  { value: 'nemesis', label: '宿敌榜' },
  { value: 'rare', label: '低频词' },
  { value: 'review', label: '到期复习' },
  { value: 'emergency', label: '考前急救' }
];

export const CUSTOM_RADIO_SOURCE_OPTION: Readonly<{ value: 'custom'; label: string }> = {
  value: 'custom',
  label: '扩展生词'
};

export function getRadioSourceOptions(includeCustom = false): Array<{ value: RadioSource; label: string }> {
  return includeCustom
    ? [...RADIO_SOURCE_OPTIONS, CUSTOM_RADIO_SOURCE_OPTION]
    : [...RADIO_SOURCE_OPTIONS];
}

const VALID_PAUSE = new Set<number>([1.5, 2.5, 4]);
const VALID_RATE = new Set<number>([0.75, 0.9, 1, 1.15]);
const VALID_TIMER = new Set<RadioSleepTimer>(['off', '10', '20', '30', 'round']);

export function normalizeRadioPrefs(value: unknown): RadioPrefs {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ...DEFAULT_RADIO_PREFS };
  }
  const raw = value as Partial<RadioPrefs>;
  return {
    enRepeats: raw.enRepeats === 1 || raw.enRepeats === 2 ? raw.enRepeats : DEFAULT_RADIO_PREFS.enRepeats,
    pauseSeconds: typeof raw.pauseSeconds === 'number' && VALID_PAUSE.has(raw.pauseSeconds)
      ? (raw.pauseSeconds as RadioPrefs['pauseSeconds'])
      : DEFAULT_RADIO_PREFS.pauseSeconds,
    speakZh: typeof raw.speakZh === 'boolean' ? raw.speakZh : DEFAULT_RADIO_PREFS.speakZh,
    rate: typeof raw.rate === 'number' && VALID_RATE.has(raw.rate)
      ? (raw.rate as RadioPrefs['rate'])
      : DEFAULT_RADIO_PREFS.rate,
    loopMode: raw.loopMode === 'loop' || raw.loopMode === 'once' ? raw.loopMode : DEFAULT_RADIO_PREFS.loopMode,
    shuffle: raw.shuffle === true,
    sleepTimer: typeof raw.sleepTimer === 'string' && VALID_TIMER.has(raw.sleepTimer as RadioSleepTimer)
      ? (raw.sleepTimer as RadioSleepTimer)
      : DEFAULT_RADIO_PREFS.sleepTimer
  };
}

function dedupeWords(words: WordItem[]): WordItem[] {
  const seen = new Set<number>();
  const out: WordItem[] = [];
  for (const item of words) {
    if (!item || !Number.isInteger(item.id) || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

function shuffleCopy<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildRadioQueue(options: {
  source: RadioSource;
  lessonId?: number;
  unitId?: number;
  allWords: WordItem[];
  mistakeWords: WordItem[];
  nemesisWords: WordItem[];
  rareWords: WordItem[];
  dueWords: WordItem[];
  emergencyWords?: WordItem[];
  customWords?: WordItem[];
  shuffle?: boolean;
}): WordItem[] {
  let raw: WordItem[];
  switch (options.source) {
    case 'lesson': {
      const hasLesson = Number.isInteger(options.lessonId) && Number(options.lessonId) > 0;
      const hasUnit = Number.isInteger(options.unitId) && Number(options.unitId) > 0;
      raw = options.allWords.filter((item) => {
        if (hasLesson && item.lesson !== options.lessonId) return false;
        if (hasUnit && item.unit !== options.unitId) return false;
        return true;
      });
      break;
    }
    case 'mistakes':
      raw = options.mistakeWords;
      break;
    case 'nemesis':
      raw = options.nemesisWords;
      break;
    case 'rare':
      raw = options.rareWords;
      break;
    case 'review':
      raw = options.dueWords;
      break;
    case 'emergency':
      raw = options.emergencyWords ?? [];
      break;
    case 'custom':
      raw = options.customWords ?? [];
      break;
    default:
      raw = [];
  }
  const deduped = dedupeWords(Array.isArray(raw) ? raw : []);
  return options.shuffle ? shuffleCopy(deduped) : deduped;
}

export function nextRadioPhase(current: RadioPhase, speakZh: boolean): RadioPhase | 'next' {
  switch (current) {
    case 'idle':
      return 'en_speaking';
    case 'en_speaking':
      return 'pause_recall';
    case 'pause_recall':
      return speakZh ? 'zh_speaking' : 'gap';
    case 'zh_speaking':
      return 'gap';
    case 'gap':
      return 'next';
    default:
      return 'en_speaking';
  }
}

export function nextRadioIndex(currentIndex: number, total: number, loopMode: RadioLoopMode): number | null {
  if (!Number.isFinite(total) || total <= 0) return null;
  const safeIndex = Number.isFinite(currentIndex) ? Math.floor(currentIndex) : -1;
  const next = safeIndex + 1;
  if (next < 0) return 0;
  if (next >= total) {
    return loopMode === 'loop' ? 0 : null;
  }
  return next;
}

export function sleepDeadlineMs(timer: RadioSleepTimer, now = Date.now()): number | null {
  if (timer === '10' || timer === '20' || timer === '30') {
    const minutes = Number(timer);
    return now + minutes * 60_000;
  }
  return null;
}
