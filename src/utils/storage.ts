import type { Sm2Card } from './sm2';
import { ACCENT_THEME_DEFAULT, normalizeAccentTheme, type AccentThemeName } from './accentTheme';
import { DEFAULT_DIRECTION, normalizeDirection, type DirectionMode } from './direction';
import { scopesOf } from './scopes';
import type { DailyStudyLog } from './heatmap';
import {
  DEFAULT_CHEER_CUSTOM,
  normalizeCheerCustom,
  normalizeCheerStyle,
  type CheerCustomLines,
  type CheerStyle
} from './cheer';
import { confusablePairKey, isGenuineConfusable, type ConfusablePairRecord } from './confusables';
import {
  CUSTOM_WORD_ID_START,
  isCustomWordId,
  normalizeCustomWordTier,
  type CustomWordItem,
  type CustomWordSource
} from './quiz';
import { getWordById, syncCustomWordsToLookup } from './wordLookup';
import {
  STORY_HISTORY_LIMIT,
  normalizeStoryStyle,
  type StoryRecord,
  type StoryStyle
} from './storyTheater';
import {
  DEFAULT_RADIO_PREFS,
  normalizeRadioPrefs,
  type RadioPrefs
} from './wordRadio';
import {
  AI_OUTPUT_LENGTH_PRESETS,
  DEFAULT_AI_MAX_TOKENS,
  DEFAULT_AI_OUTPUT_LENGTH,
  applyAiComplexityPreset,
  defaultAiFeatures,
  detectAiComplexityPreset,
  normalizeAiComplexityPreset,
  normalizeAiFeatures,
  normalizeAiMaxTokens,
  normalizeAiOutputLength,
  normalizeWebSearchProvider,
  type AiComplexityPreset,
  type AiFeatureFlags,
  type AiOutputLengthPreset,
  type WebSearchProvider
} from './aiComplexity';
import {
  sanitizeExamArchive,
  sanitizeExamPresets,
  sanitizeLoreCards,
  sanitizeVocabUpgrades,
  type ExamPreset,
  type FavoriteExamReportItem,
  type LoreCard,
  type ReadingPassageRecord,
  type WordFavoriteItem,
  type WritingPart
} from './examStudio';

import { mapWordIdV1ToV2 } from '@/data/wordIdMapV1ToV2';

export const SCHEMA_VERSION = 2;
export const STORAGE_KEYS = {
  meta: 'ky_v1_meta',
  progress: 'ky_v1_progress',
  mistakes: 'ky_v1_mistakes',
  wrongCounts: 'ky_v1_wrong_counts',
  dailyLog: 'ky_v1_daily_log',
  confusables: 'ky_v1_confusables',
  settings: 'ky_v1_settings',
  background: 'ky_v1_background',
  wallpapers: 'ky_v1_wallpapers',
  lessonTime: 'ky_v1_lesson_time',
  quizScope: 'ky_v1_quiz_scope',
  photoTone: 'ky_v1_photo_tone',
  storyHistory: 'ky_v1_story_history',
  radioPrefs: 'ky_v1_radio_prefs',
  examArchive: 'ky_v1_exam_archive',
  wordFavorites: 'ky_v1_word_favorites',
  loreCards: 'ky_v1_lore_cards',
  examPresets: 'ky_v1_exam_presets',
  knownWords: 'ky_v1_known_words',
  wordAiNotes: 'ky_v1_word_ai_notes',
  favoriteAiReplies: 'ky_v1_favorite_ai_replies',
  favoriteStories: 'ky_v1_favorite_stories',
  favoriteExamReports: 'ky_v1_favorite_exam_reports',
  customWords: 'ky_v1_custom_words'
} as const;

export interface FavoriteAiReplyItem {
  id: string;
  content: string;
  createdAt: number;
  favoritedAt: number;
  contextLabel?: string;
  model?: string;
  source?: 'panel' | 'orb';
}

export interface FavoriteStoryItem {
  id: string;
  createdAt: number;
  style: StoryStyle;
  wordIds: number[];
  words: string[];
  content: string;
  favoritedAt: number;
}

export interface WordAiNoteItem {
  content: string;
  updatedAt: number;
  source: 'cloud' | 'local';
}

export type ThemeMode = 'system' | 'light' | 'dark';
/** system = 跟随系统；另两档是手动锁死。认不出的值一律回到跟随系统 */
export function normalizeTheme(value: unknown): ThemeMode {
  return value === 'light' || value === 'dark' ? value : 'system';
}
/** 0 = 最通透，100 = 最沉稳；旧版三档字符串在读取时换算成这个刻度 */
export type BgDim = number;
/** 玻璃通透度的两种操控方式：点三档预设，或直接拖滑块 */
export type DimMode = 'preset' | 'custom';
/** 控件玻璃的两种质感：雾玻璃（厚、柔）与液态玻璃（薄、透亮） */
export type GlassMode = 'fog' | 'liquid';
export const GLASS_MODE_DEFAULT: GlassMode = 'fog';
export const BG_DIM_MIN = 0;
export const BG_DIM_MAX = 100;
export const BG_DIM_DEFAULT = 50;
/** 控件玻璃质感：0 = 近乎裸玻璃，100 = 接近实底 */
export const GLASS_DEFAULT = 50;
const LEGACY_BG_DIM: Record<string, number> = { soft: 25, normal: 50, strong: 75 };
/**
 * 三档预设的刻度沿用 v2.3.x：通透 25 / 标准 50 / 沉稳 75。
 * 点预设后滑块置灰但数值仍同步过去，方便用户从这里继续微调。
 */
export const DIM_PRESETS: Array<{ value: BgDim; label: string }> = [
  { value: 25, label: '通透' },
  { value: 50, label: '标准' },
  { value: 75, label: '沉稳' }
];

export function normalizeBgDim(value: unknown): number {
  if (typeof value === 'string' && value in LEGACY_BG_DIM) return LEGACY_BG_DIM[value];
  if (typeof value !== 'number' && typeof value !== 'string') return BG_DIM_DEFAULT;
  if (value === '') return BG_DIM_DEFAULT;
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return BG_DIM_DEFAULT;
  return Math.min(BG_DIM_MAX, Math.max(BG_DIM_MIN, Math.round(number)));
}
export type MistakeSource = 'study' | 'quiz' | 'spelling';
/** 历史壁纸保留压缩后的完整图片；不设数量上限、不自动淘汰，只有用户手动删除才移除 */
export interface WallpaperItem {
  id: string;
  /** 名字跟着这张图走：导入时定下来，之后切换顺序变化也不改名（v2.8.0 之前是按位置算的） */
  name: string;
  dataUrl: string;
  createdAt: number;
  lastUsedAt: number;
}
/**
 * v3.0.0 起图库里只有用户自己导入的图片：只认 dataURL，
 * 不再接受随包静态文件——旧版本内置的那张测试壁纸会因此自动失效。
 */
export function isWallpaperUrl(value: string): boolean {
  return value.startsWith('data:image/');
}
export interface MistakeItem {
  wordId: number;
  wrongCount: number;
  lastWrongAt: number;
  sources: MistakeSource[];
}
/**
 * 每个背诵块的最好成绩：只保留历史最快的一次每题平均用时。
 * key 形如 lesson:1 / unit:3 / chunk:2 / epic:1 / astra:1，各模式互不覆盖。
 * words 记录当时的词数，避免以后扩词导致旧成绩口径不一致时无从判断。
 * round 是最近一次完整走完这一块时的明细，用来让「再次打开已学完的课」也能看到同一张结算卡。
 */
export interface ScopeRound {
  correct: number;
  answered: number;
  /** 每题平均用时（秒），与结算页的「答对均速」同口径 */
  avg: number;
  /** 本轮总用时（毫秒） */
  elapsedMs: number;
  at: number;
}
/** 这一块拿到的称号：首页进度格里的小圆点要用它上色 */
export interface ScopeRank {
  title: string;
  dot: string;
}
export interface LessonTimeRecord {
  avg: number;
  words: number;
  at: number;
  round?: ScopeRound;
  rank?: ScopeRank;
}

/**
 * 老版本只按课存，键是纯数字。读档时统一补成 lesson: 前缀；
 * 已经写成新格式的原样保留，认不出的键直接丢掉。
 */
function normalizeTimeKey(key: string): { key: string; legacy: boolean } | null {
  if (/^\d+$/.test(key)) return { key: `lesson:${key}`, legacy: true };
  if (/^(lesson|unit|chunk|epic|astra):\d+$/.test(key)) return { key, legacy: false };
  return null;
}
/**
 * Epic 的切法在 v2.3.1 改过：从「每 1000 词一块」改成「前 20 课 / 后 20 课」。
 * 旧记录的 words 是 1000，对不上新块，读档时直接丢掉——否则会拿 1000 词的均速
 * 去冒充 1466 词那一块的历史最好成绩。
 */
function epicRecordFits(key: string, words: number): boolean {
  const match = /^epic:(\d+)$/.exec(key);
  if (!match) return true;
  const scope = scopesOf('epic')[Number(match[1]) - 1];
  if (!scope) return false;
  return !words || words === scope.words.length;
}

export type HomeEntryKey =
  | 'review'
  | 'new'
  | 'words'
  | 'mistakes'
  | 'quiz'
  | 'customLexicon'
  | 'rareMeanings'
  | 'radio'
  | 'starmap'
  | 'emergency'
  | 'exam'
  | 'storyTheater';

export type HomeEntryVisibility = Record<HomeEntryKey, boolean>;

export const HOME_ENTRY_META: ReadonlyArray<{ key: HomeEntryKey; label: string; desc: string }> = [
  { key: 'review', label: '今日复习', desc: '按记忆曲线巩固到期词汇' },
  { key: 'new', label: '学新词', desc: '按课次推进 2192 核心词' },
  { key: 'words', label: '看单词', desc: '逐词过一遍词义和发音' },
  { key: 'mistakes', label: '错题本', desc: '集中攻克失误与顽固宿敌词' },
  { key: 'quiz', label: '快速测验', desc: '10 / 20 / 30 题自由挑战' },
  { key: 'customLexicon', label: '扩展生词库', desc: '独立存放扩展词与超纲词' },
  { key: 'rareMeanings', label: '熟词僻义攻坚', desc: '真题高频熟词生义避坑' },
  { key: 'radio', label: '听词电台', desc: '自动朗读回想与暗夜屏保' },
  { key: 'starmap', label: '浩瀚星河星图', desc: '40 课星域进度与记忆温度' },
  { key: 'emergency', label: '考前保命急救包', desc: '多维紧迫度直击薄弱词' },
  { key: 'exam', label: '英语二真题工坊', desc: '阅读 / 新题型 / 完形 / 翻译 / 写作' },
  { key: 'storyTheater', label: '魔性串词小剧场', desc: '把易错词编成上头短剧记词' }
];

export function defaultHomeEntryVisibility(): HomeEntryVisibility {
  return {
    review: true,
    new: true,
    words: true,
    mistakes: true,
    quiz: true,
    customLexicon: true,
    rareMeanings: true,
    radio: true,
    starmap: true,
    emergency: true,
    exam: true,
    storyTheater: true
  };
}

export function normalizeHomeEntryVisibility(value: unknown): HomeEntryVisibility {
  const base = defaultHomeEntryVisibility();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return base;
  const raw = value as Record<string, unknown>;
  for (const item of HOME_ENTRY_META) {
    if (raw[item.key] === false) base[item.key] = false;
  }
  return base;
}

export interface Settings {
  /** 仅保留兼容：v2.5.0 起主题固定跟随系统，不再接受手动值 */
  theme: ThemeMode;
  /** 控件主色调：整套渐变随预设切换；老存档缺省为星云紫 */
  accent: AccentThemeName;
  /** 壁纸雾化程度：0 几乎原色，100 压到接近纯色 */
  bgDim: BgDim;
  /** 控件玻璃质感：0 近乎裸玻璃，100 接近实底；与雾化各走一个滑块 */
  glass: BgDim;
  /** preset = 三档按钮；custom = 用户手动拖过滑块（两个滑块共用这个状态） */
  dimMode: DimMode;
  /** 控件玻璃质感：fog 雾玻璃 / liquid 液态玻璃，两者都受 glass 滑块控制 */
  glassMode: GlassMode;
  /**
   * 玻璃质感总开关（v3.10.1）。关闭后全局关掉 backdrop-filter 并用实色底，
   * 让低端机免去每帧重采样背景模糊。老存档没有这一项，默认开，观感不变。
   */
  glassEffect: boolean;
  /** 答对后是否自动翻到下一题 */
  autoNext: boolean;
  /** 切换下一题时自动朗读新单词（默认关，中→英不朗读） */
  autoSpeak: boolean;
  /** 触感反馈总开关 */
  haptic: boolean;
  /** 答题音效总开关（默认关，用户自己开） */
  sound: boolean;
  /** 答对音效：warm_pop 温暖轻弹 / triple_chime 三连音 */
  correctSound: string;
  /** 答错音效：muted_double 闷双音 / soft_wood_tap 轻木鱼 */
  wrongSound: string;
  /** 背诵方向：英→中 / 中→英 / 随机 */
  direction: DirectionMode;
  /** 学习应援浮层总开关（默认开启，仅明确 false 关闭） */
  cheerEnabled: boolean;
  /** 学习应援风格 */
  cheerStyle: CheerStyle;
  /** 自定义应援台词 */
  cheerCustom: CheerCustomLines;
  /** 是否按学习模式自动切换 BGM（默认关闭） */
  bgmAutoSwitch: boolean;
  /** 舒缓曲库（曲目 ID 列表） */
  bgmChillIds: string[];
  /** 燃曲曲库（曲目 ID 列表） */
  bgmHypeIds: string[];
  /**
   * 实验性功能总开关。关闭时不渲染底部功能栏，
   * 设置页里由它衍生出来的选项（联网 / AI 接入 / 音乐曲库）一起隐藏。
   * 旧存档没有这个字段，所以是可选的；读取时只有明确的 true 才算开。
   */
  experimental?: boolean;
  /** AI 全局悬浮球开关（默认开启，仅明确 false 关闭） */
  aiOrbEnabled: boolean;
  /** AI 能力复杂度预设：lite / standard / pro / custom */
  aiComplexityPreset: AiComplexityPreset;
  /** AI 细粒度能力开关与可卸载工具箱 */
  aiFeatures: AiFeatureFlags;
  /** AI 输出长度档位：concise / standard / long / custom */
  aiOutputLength: AiOutputLengthPreset;
  /** AI 输出上限 token（512..65536） */
  aiMaxTokens: number;
  /** 联网查设总开关（默认关闭） */
  webSearchEnabled: boolean;
  /** 联网查设服务商 */
  webSearchProvider: WebSearchProvider;
  /** 自定义联网查设端点 URL */
  webSearchEndpoint: string;
  /** 联网查设 API Key（仅存本机，导出备份时必须置空） */
  webSearchKey: string;
  /** 主界面「今日学习」各功能条目显示开关（默认全显，可自由精简） */
  homeEntries?: HomeEntryVisibility;
}
export interface BackupPayload {
  app: 'kaoyan-memory';
  schemaVersion: number;
  exportedAt: string;
  data: {
    progress: Record<string, Sm2Card>;
    mistakes: MistakeItem[];
    wrongCounts?: Record<string, number>;
    dailyLog?: Record<string, DailyStudyLog>;
    confusables?: ConfusablePairRecord[];
    settings: Settings;
    lessonTimes?: Record<string, LessonTimeRecord>;
    storyHistory?: StoryRecord[];
    wordFavorites?: Record<string, WordFavoriteItem>;
    examArchive?: ReadingPassageRecord[];
    loreCards?: LoreCard[];
    examPresets?: ExamPreset[];
    knownWords?: Record<string, number>;
    wordAiNotes?: Record<string, WordAiNoteItem>;
    favoriteAiReplies?: FavoriteAiReplyItem[];
    favoriteStories?: FavoriteStoryItem[];
    favoriteExamReports?: FavoriteExamReportItem[];
    customWords?: CustomWordItem[];
  };
}

const defaultSettings = (): Settings => ({
  theme: 'system',
  accent: ACCENT_THEME_DEFAULT,
  bgDim: BG_DIM_DEFAULT,
  glass: GLASS_DEFAULT,
  dimMode: 'preset',
  glassMode: GLASS_MODE_DEFAULT,
  glassEffect: true,
  autoNext: false,
  autoSpeak: false,
  haptic: true,
  sound: false,
  correctSound: 'warm_pop',
  wrongSound: 'muted_double',
  direction: DEFAULT_DIRECTION,
  cheerEnabled: true,
  cheerStyle: 'catgirl',
  cheerCustom: { ...DEFAULT_CHEER_CUSTOM },
  bgmAutoSwitch: false,
  bgmChillIds: [],
  bgmHypeIds: [],
  experimental: false,
  aiOrbEnabled: true,
  aiComplexityPreset: 'standard',
  aiFeatures: defaultAiFeatures(),
  aiOutputLength: DEFAULT_AI_OUTPUT_LENGTH,
  aiMaxTokens: DEFAULT_AI_MAX_TOKENS,
  webSearchEnabled: false,
  webSearchProvider: 'tavily',
  webSearchEndpoint: '',
  webSearchKey: '',
  homeEntries: defaultHomeEntryVisibility()
});
export function normalizeGlassMode(value: unknown): GlassMode {
  return value === 'liquid' ? 'liquid' : GLASS_MODE_DEFAULT;
}
/** 旧存档没写 dimMode：v2.4.x 存的是数字滑块 → 视为手动；更早的三档字符串 → 视为预设 */
function normalizeDimMode(value: unknown, rawDim: unknown): DimMode {
  if (value === 'preset' || value === 'custom') return value;
  return typeof rawDim === 'number' ? 'custom' : 'preset';
}
/** 结算明细只接受完整、合法的数字，任何一项不对就别拿它当结算卡 */
function normalizeRound(value: unknown): ScopeRound | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const round = value as Partial<ScopeRound>;
  const correct = Number(round.correct);
  const answered = Number(round.answered);
  const avg = Number(round.avg);
  const elapsedMs = Number(round.elapsedMs);
  if (!Number.isFinite(correct) || !Number.isFinite(answered) || answered <= 0) return undefined;
  if (correct < 0 || correct > answered) return undefined;
  if (!Number.isFinite(avg) || avg <= 0) return undefined;
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return undefined;
  return {
    correct: Math.round(correct),
    answered: Math.round(answered),
    avg: Math.round(avg * 1000) / 1000,
    elapsedMs: Math.max(0, Math.round(elapsedMs)),
    at: Number.isFinite(round.at) ? Number(round.at) : 0
  };
}
/** 称号只接受「名字 + 颜色」这一对，缺一个就当没记录，别画一个透明圆点 */
function normalizeRank(value: unknown): ScopeRank | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const rank = value as Partial<ScopeRank>;
  if (typeof rank.title !== 'string' || !rank.title.trim()) return undefined;
  if (typeof rank.dot !== 'string' || !rank.dot.trim()) return undefined;
  return { title: rank.title, dot: rank.dot };
}
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const isEmpty = (value: unknown) => value === '' || value === null || value === undefined;

function read<T>(key: string, fallback: T): T {
  try {
    const value = uni.getStorageSync(key);
    return isEmpty(value) ? clone(fallback) : value as T;
  } catch {
    return clone(fallback);
  }
}

function write<T>(key: string, value: T): void {
  uni.setStorageSync(key, value);
}

function writeIfEmpty<T>(key: string, value: T): void {
  if (isEmpty(uni.getStorageSync(key))) write(key, value);
}

export function getProgress(): Record<string, Sm2Card> {
  const value = read<Record<string, Sm2Card>>(STORAGE_KEYS.progress, {});
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

export function saveProgress(progress: Record<string, Sm2Card>): void {
  write(STORAGE_KEYS.progress, progress);
}

export function getMistakes(): MistakeItem[] {
  const value = read<MistakeItem[]>(STORAGE_KEYS.mistakes, []);
  return Array.isArray(value) ? value : [];
}

export function saveMistakes(mistakes: MistakeItem[]): void {
  write(STORAGE_KEYS.mistakes, mistakes);
}

const DAILY_LOG_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidCalendarDateKey(key: string): boolean {
  const match = DAILY_LOG_KEY_PATTERN.exec(key);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function toNonNegInt(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return 0;
  return Math.floor(raw);
}

/** 清洗永久错次账本：只保留正整数 key（无前导零）与正整数 count。 */
export function sanitizeWrongCounts(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const clean: Record<string, number> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!/^[1-9]\d*$/.test(key)) continue;
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw <= 0) continue;
    clean[key] = raw;
  }
  return clean;
}

/** 将 v1 的永久错次账本重映射到 v2；映射到同一代表词时错次相加，脏 ID 丢弃。 */
export function migrateWrongCountsV1ToV2(
  counts: Record<string, number>,
  mapper: (oldId: number) => number | null = mapWordIdV1ToV2
): Record<string, number> {
  const migrated: Record<string, number> = {};
  for (const [rawKey, rawCount] of Object.entries(counts)) {
    if (!/^[1-9]\d*$/.test(rawKey)) continue;
    if (typeof rawCount !== 'number' || !Number.isInteger(rawCount) || rawCount <= 0) continue;
    const oldId = Number(rawKey);
    const newId = isCustomWordId(oldId) ? oldId : mapper(oldId);
    if (newId === null || !Number.isInteger(newId) || newId < 1) continue;
    const targetKey = String(newId);
    migrated[targetKey] = (migrated[targetKey] || 0) + rawCount;
  }
  return migrated;
}

export function getWrongCounts(): Record<string, number> {
  return sanitizeWrongCounts(read<unknown>(STORAGE_KEYS.wrongCounts, {}));
}

export function saveWrongCounts(counts: Record<string, number>): void {
  write(STORAGE_KEYS.wrongCounts, sanitizeWrongCounts(counts));
}

/** 从历史 progress.lapses 与 mistakes.wrongCount 无损回填永久错次种子（取两者最大值，仅保留 > 0）。 */
export function seedWrongCountsFromLegacy(
  progress: Record<string, Sm2Card>,
  mistakes: MistakeItem[]
): Record<string, number> {
  const seeded: Record<string, number> = {};
  for (const [rawKey, card] of Object.entries(progress)) {
    if (!/^[1-9]\d*$/.test(rawKey) || !card || typeof card !== 'object') continue;
    const lapses = toNonNegInt(card.lapses);
    if (lapses > 0) seeded[rawKey] = Math.max(seeded[rawKey] || 0, lapses);
  }
  for (const item of mistakes) {
    if (!item || !Number.isInteger(item.wordId) || item.wordId < 1) continue;
    const key = String(item.wordId);
    const wrongCount = toNonNegInt(item.wrongCount);
    if (wrongCount > 0) seeded[key] = Math.max(seeded[key] || 0, wrongCount);
  }
  return seeded;
}

/** 清洗每日学习日志：只保留合法 YYYY-MM-DD 键与非负整数，并纠正 correct + wrong <= studied 与 nemesisCleared <= correct。 */
export function sanitizeDailyLog(value: unknown): Record<string, DailyStudyLog> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const clean: Record<string, DailyStudyLog> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!isValidCalendarDateKey(key)) continue;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const entry = raw as Partial<DailyStudyLog>;
    const studied = toNonNegInt(entry.studied);
    const correct = Math.min(toNonNegInt(entry.correct), studied);
    const wrong = Math.min(toNonNegInt(entry.wrong), Math.max(0, studied - correct));
    const nemesisCleared = Math.min(toNonNegInt(entry.nemesisCleared), correct);
    const item: DailyStudyLog = { studied, correct, wrong, nemesisCleared };
    const maxCombo = Math.min(toNonNegInt(entry.maxCombo), correct);
    if (maxCombo > 0) item.maxCombo = maxCombo;
    const wrongWords = sanitizeWrongCounts(entry.wrongWords);
    if (Object.keys(wrongWords).length > 0) item.wrongWords = wrongWords;
    clean[key] = item;
  }
  return clean;
}

export function getDailyLog(): Record<string, DailyStudyLog> {
  return sanitizeDailyLog(read<unknown>(STORAGE_KEYS.dailyLog, {}));
}

export function saveDailyLog(log: Record<string, DailyStudyLog>): void {
  write(STORAGE_KEYS.dailyLog, sanitizeDailyLog(log));
}

/** 清洗易混词对账本：确保 wordIdA < wordIdB、count >= 1、key 规范化、合并重复项，并默认剔除词库内非真实易混词对。 */
export function sanitizeConfusables(
  value: unknown,
  options: { requireGenuine?: boolean } = {}
): ConfusablePairRecord[] {
  if (!Array.isArray(value)) return [];
  const requireGenuine = options.requireGenuine !== false;
  const merged = new Map<string, ConfusablePairRecord>();
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const candidate = raw as Partial<ConfusablePairRecord>;
    const idA = candidate.wordIdA;
    const idB = candidate.wordIdB;
    const count = candidate.count;
    if (
      typeof idA !== 'number' || !Number.isInteger(idA) || idA < 1 ||
      typeof idB !== 'number' || !Number.isInteger(idB) || idB < 1 ||
      idA === idB
    ) {
      continue;
    }
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 1) continue;
    const wordIdA = Math.min(idA, idB);
    const wordIdB = Math.max(idA, idB);
    if (requireGenuine) {
      const wA = getWordById(wordIdA);
      const wB = getWordById(wordIdB);
      if (wA && wB && !isGenuineConfusable(wA.word, wB.word)) continue;
    }
    const key = confusablePairKey(wordIdA, wordIdB);
    const lastConfusedAt = typeof candidate.lastConfusedAt === 'number' && Number.isFinite(candidate.lastConfusedAt) && candidate.lastConfusedAt > 0
      ? Math.floor(candidate.lastConfusedAt)
      : 0;
    const visualTwin = candidate.visualTwin === true;
    const existing = merged.get(key);
    if (existing) {
      existing.count += count;
      existing.lastConfusedAt = Math.max(existing.lastConfusedAt, lastConfusedAt);
      existing.visualTwin = existing.visualTwin || visualTwin;
    } else {
      merged.set(key, {
        key,
        wordIdA,
        wordIdB,
        count,
        lastConfusedAt,
        visualTwin
      });
    }
  }
  return [...merged.values()];
}

/** 将 v1 易混词对重映射到 v2：映射后若 a === b 或脏 ID 则丢弃，同 key 合并。 */
export function migrateConfusablesV1ToV2(
  list: ConfusablePairRecord[],
  mapper: (oldId: number) => number | null = mapWordIdV1ToV2
): ConfusablePairRecord[] {
  const merged = new Map<string, ConfusablePairRecord>();
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    if (
      typeof item.wordIdA !== 'number' || !Number.isInteger(item.wordIdA) || item.wordIdA < 1 ||
      typeof item.wordIdB !== 'number' || !Number.isInteger(item.wordIdB) || item.wordIdB < 1
    ) {
      continue;
    }
    const count = typeof item.count === 'number' && Number.isInteger(item.count) && item.count >= 1
      ? item.count
      : 0;
    if (count < 1) continue;
    const mappedA = isCustomWordId(item.wordIdA) ? item.wordIdA : mapper(item.wordIdA);
    const mappedB = isCustomWordId(item.wordIdB) ? item.wordIdB : mapper(item.wordIdB);
    if (
      mappedA === null || !Number.isInteger(mappedA) || mappedA < 1 ||
      mappedB === null || !Number.isInteger(mappedB) || mappedB < 1 ||
      mappedA === mappedB
    ) {
      continue;
    }
    const wordIdA = Math.min(mappedA, mappedB);
    const wordIdB = Math.max(mappedA, mappedB);
    const key = confusablePairKey(wordIdA, wordIdB);
    const lastConfusedAt = typeof item.lastConfusedAt === 'number' && Number.isFinite(item.lastConfusedAt) && item.lastConfusedAt > 0
      ? Math.floor(item.lastConfusedAt)
      : 0;
    const visualTwin = item.visualTwin === true;
    const existing = merged.get(key);
    if (existing) {
      existing.count += count;
      existing.lastConfusedAt = Math.max(existing.lastConfusedAt, lastConfusedAt);
      existing.visualTwin = existing.visualTwin || visualTwin;
    } else {
      merged.set(key, {
        key,
        wordIdA,
        wordIdB,
        count,
        lastConfusedAt,
        visualTwin
      });
    }
  }
  return [...merged.values()];
}

export function getConfusables(): ConfusablePairRecord[] {
  const raw = read<unknown>(STORAGE_KEYS.confusables, []);
  const cleaned = sanitizeConfusables(raw);
  if (Array.isArray(raw) && raw.length !== cleaned.length) {
    write(STORAGE_KEYS.confusables, cleaned);
  }
  return cleaned;
}

export function saveConfusables(list: ConfusablePairRecord[]): void {
  write(STORAGE_KEYS.confusables, sanitizeConfusables(list));
}

function chunkRecordFits(key: string): boolean {
  const match = /^chunk:(\d+)$/.exec(key);
  if (!match) return true;
  const id = Number(match[1]);
  return Number.isInteger(id) && id >= 1 && id <= scopesOf('chunk').length;
}

const STATUS_RANK: Record<Sm2Card['status'], number> = {
  new: 0,
  learning: 1,
  mastered: 2
};

/**
 * 合并两张映射到同一新词 ID 的 SM-2 卡片，保留学习进度更优的完整卡片。
 * 优先级：status（mastered > learning > new）→ repetitions 更大 → interval 更长 → dueDate 更晚 → ef 更高。
 */
export function mergeSm2Cards(a: Sm2Card, b: Sm2Card): Sm2Card {
  const statusDiff = (STATUS_RANK[b.status] ?? 0) - (STATUS_RANK[a.status] ?? 0);
  if (statusDiff !== 0) return { ...(statusDiff > 0 ? b : a) };
  if (b.repetitions !== a.repetitions) return { ...(b.repetitions > a.repetitions ? b : a) };
  if (b.interval !== a.interval) return { ...(b.interval > a.interval ? b : a) };
  if (b.dueDate !== a.dueDate) return { ...(b.dueDate > a.dueDate ? b : a) };
  if (b.ef !== a.ef) return { ...(b.ef > a.ef ? b : a) };
  return { ...a };
}

/** 将 v1 的学习进度重映射到 v2；冲突卡片按 mergeSm2Cards 取优，无法映射的脏 ID 丢弃。 */
export function migrateProgressV1ToV2(
  progress: Record<string, Sm2Card>,
  mapper: (oldId: number) => number | null = mapWordIdV1ToV2
): Record<string, Sm2Card> {
  const migrated: Record<string, Sm2Card> = {};
  for (const [rawKey, card] of Object.entries(progress)) {
    if (!/^\d+$/.test(rawKey) || !card || typeof card !== 'object') continue;
    const oldId = Number(rawKey);
    const newId = isCustomWordId(oldId) ? oldId : mapper(oldId);
    if (newId === null || !Number.isInteger(newId) || newId < 1) continue;
    const nextCard: Sm2Card = { ...card, wordId: newId };
    const targetKey = String(newId);
    migrated[targetKey] = migrated[targetKey]
      ? mergeSm2Cards(migrated[targetKey], nextCard)
      : nextCard;
  }
  return migrated;
}

/** 将 v1 的错题本重映射到 v2；同词合并（wrongCount 求和、lastWrongAt 取最大、sources 去重并集），脏 ID 丢弃。 */
export function migrateMistakesV1ToV2(
  mistakes: MistakeItem[],
  mapper: (oldId: number) => number | null = mapWordIdV1ToV2
): MistakeItem[] {
  const merged = new Map<number, MistakeItem>();
  for (const item of mistakes) {
    if (!item || !Number.isInteger(item.wordId)) continue;
    const newId = isCustomWordId(item.wordId) ? item.wordId : mapper(item.wordId);
    if (newId === null || !Number.isInteger(newId) || newId < 1) continue;
    const wrongCount = Number.isFinite(item.wrongCount) ? item.wrongCount : 0;
    const lastWrongAt = Number.isFinite(item.lastWrongAt) ? item.lastWrongAt : 0;
    const sources = Array.isArray(item.sources) ? item.sources : [];
    const existing = merged.get(newId);
    if (existing) {
      existing.wrongCount += wrongCount;
      existing.lastWrongAt = Math.max(existing.lastWrongAt, lastWrongAt);
      for (const source of sources) {
        if (!existing.sources.includes(source)) existing.sources.push(source);
      }
    } else {
      merged.set(newId, {
        wordId: newId,
        wrongCount,
        lastWrongAt,
        sources: [...new Set(sources)]
      });
    }
  }
  return [...merged.values()];
}

export function getLessonTimes(): Record<string, LessonTimeRecord> {
  const value = read<Record<string, LessonTimeRecord>>(STORAGE_KEYS.lessonTime, {});
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const clean: Record<string, LessonTimeRecord> = {};
  for (const [rawKey, item] of Object.entries(value)) {
    if (!item || typeof item !== 'object') continue;
    if (!Number.isFinite(item.avg) || item.avg <= 0) continue;
    const normalized = normalizeTimeKey(rawKey);
    if (!normalized) continue;
    const words = Number.isFinite(item.words) ? Number(item.words) : 0;
    if (!epicRecordFits(normalized.key, words)) continue;
    if (!chunkRecordFits(normalized.key)) continue;
    // 迁移期新旧键可能共存，新格式优先，旧键不覆盖已有成绩
    if (normalized.legacy && clean[normalized.key]) continue;
    const round = normalizeRound(item.round);
    const rank = normalizeRank(item.rank);
    clean[normalized.key] = {
      avg: Number(item.avg),
      words,
      at: Number.isFinite(item.at) ? Number(item.at) : 0,
      ...(round ? { round } : {}),
      ...(rank ? { rank } : {})
    };
  }
  return clean;
}

export function saveLessonTimes(records: Record<string, LessonTimeRecord>): void {
  write(STORAGE_KEYS.lessonTime, records);
}

function sanitizeTrackIdList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    clean.push(trimmed);
  }
  return clean;
}

/** 清洗故事剧场历史记录：保留合法条目、按时间倒序去重并截断最新 20 篇。 */
export function sanitizeStoryHistory(value: unknown): StoryRecord[] {
  if (!Array.isArray(value)) return [];
  const clean: StoryRecord[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const item = raw as Partial<StoryRecord>;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    const content = typeof item.content === 'string' ? item.content.trim() : '';
    if (!id || !content) continue;
    const createdAt = typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) && item.createdAt >= 0
      ? Math.floor(item.createdAt)
      : 0;
    const wordIds: number[] = [];
    const seenIds = new Set<number>();
    if (Array.isArray(item.wordIds)) {
      for (const wid of item.wordIds) {
        if (typeof wid === 'number' && Number.isInteger(wid) && wid > 0 && !seenIds.has(wid)) {
          seenIds.add(wid);
          wordIds.push(wid);
        }
      }
    }
    const words: string[] = [];
    if (Array.isArray(item.words)) {
      for (const w of item.words) {
        if (typeof w === 'string' && w.trim()) words.push(w.trim());
      }
    }
    clean.push({
      id,
      createdAt,
      style: normalizeStoryStyle(item.style),
      wordIds,
      words,
      content
    });
  }
  clean.sort((a, b) => b.createdAt - a.createdAt);
  const deduped: StoryRecord[] = [];
  const seen = new Set<string>();
  for (const item of clean) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    deduped.push(item);
    if (deduped.length >= STORY_HISTORY_LIMIT) break;
  }
  return deduped;
}

export function getStoryHistory(): StoryRecord[] {
  return sanitizeStoryHistory(read<unknown>(STORAGE_KEYS.storyHistory, []));
}

export function saveStoryHistory(records: StoryRecord[]): void {
  write(STORAGE_KEYS.storyHistory, sanitizeStoryHistory(records));
}

export function appendStoryRecord(record: StoryRecord): StoryRecord[] {
  const next = sanitizeStoryHistory([record, ...getStoryHistory()]);
  write(STORAGE_KEYS.storyHistory, next);
  return next;
}

export function deleteStoryRecord(id: string): StoryRecord[] {
  const target = id.trim();
  const next = getStoryHistory().filter((item) => item.id !== target);
  write(STORAGE_KEYS.storyHistory, next);
  return next;
}

export function getRadioPrefs(): RadioPrefs {
  return normalizeRadioPrefs(read<unknown>(STORAGE_KEYS.radioPrefs, DEFAULT_RADIO_PREFS));
}

export function saveRadioPrefs(prefs: RadioPrefs): void {
  write(STORAGE_KEYS.radioPrefs, normalizeRadioPrefs(prefs));
}

const WORD_FAVORITE_NOTE_MAX = 200;

function sanitizeFavoriteNote(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, WORD_FAVORITE_NOTE_MAX);
}

function sanitizeFavoriteAddedAt(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return 0;
  return Math.floor(raw);
}

/** 清洗单词收藏表：只保留正整数 key，清洗 addedAt 与 note（<= 200 字）。 */
export function sanitizeWordFavorites(value: unknown): Record<string, WordFavoriteItem> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const clean: Record<string, WordFavoriteItem> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!/^[1-9]\d*$/.test(key)) continue;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const entry = raw as Partial<WordFavoriteItem>;
    const addedAt = sanitizeFavoriteAddedAt(entry.addedAt);
    const note = sanitizeFavoriteNote(entry.note);
    clean[key] = note ? { addedAt, note } : { addedAt };
  }
  return clean;
}

/** 将 v1 的单词收藏表重映射到 v2；合入同代表词时保留较早 addedAt 与非空 note。 */
export function migrateWordFavoritesV1ToV2(
  favs: Record<string, WordFavoriteItem>,
  mapper: (oldId: number) => number | null = mapWordIdV1ToV2
): Record<string, WordFavoriteItem> {
  const migrated: Record<string, WordFavoriteItem> = {};
  for (const [rawKey, raw] of Object.entries(favs)) {
    if (!/^[1-9]\d*$/.test(rawKey)) continue;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const oldId = Number(rawKey);
    const newId = isCustomWordId(oldId) ? oldId : mapper(oldId);
    if (newId === null || !Number.isInteger(newId) || newId < 1) continue;
    const targetKey = String(newId);
    const addedAt = sanitizeFavoriteAddedAt(raw.addedAt);
    const note = sanitizeFavoriteNote(raw.note);
    const existing = migrated[targetKey];
    if (existing) {
      const mergedAddedAt =
        existing.addedAt > 0 && addedAt > 0
          ? Math.min(existing.addedAt, addedAt)
          : (existing.addedAt > 0 ? existing.addedAt : addedAt);
      const mergedNote = existing.note || note;
      migrated[targetKey] = mergedNote
        ? { addedAt: mergedAddedAt, note: mergedNote }
        : { addedAt: mergedAddedAt };
    } else {
      migrated[targetKey] = note ? { addedAt, note } : { addedAt };
    }
  }
  return migrated;
}

export function getWordFavorites(): Record<string, WordFavoriteItem> {
  return sanitizeWordFavorites(read<unknown>(STORAGE_KEYS.wordFavorites, {}));
}

export function saveWordFavorites(favs: Record<string, WordFavoriteItem>): void {
  write(STORAGE_KEYS.wordFavorites, sanitizeWordFavorites(favs));
}

const WORD_AI_NOTE_MAX = 4000;

function sanitizeTimestamp(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return 0;
  return Math.floor(raw);
}

/** 清洗已学会词表：兼容 number[] 与 Record<string, number>，只保留正整数词 ID。 */
export function sanitizeKnownWords(value: unknown): Record<string, number> {
  const clean: Record<string, number> = {};
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === 'number' && Number.isInteger(item) && item >= 1) {
        const key = String(item);
        if (!(key in clean)) clean[key] = 0;
      }
    }
    return clean;
  }
  if (!value || typeof value !== 'object') return clean;
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!/^[1-9]\d*$/.test(key)) continue;
    clean[key] = sanitizeTimestamp(raw);
  }
  return clean;
}

/** 将 v1 已学会词表重映射到 v2；冲突合并保留较早标记时间戳。 */
export function migrateKnownWordsV1ToV2(
  known: Record<string, number>,
  mapper: (oldId: number) => number | null = mapWordIdV1ToV2
): Record<string, number> {
  const migrated: Record<string, number> = {};
  for (const [rawKey, rawTs] of Object.entries(known)) {
    if (!/^[1-9]\d*$/.test(rawKey)) continue;
    const oldId = Number(rawKey);
    const newId = isCustomWordId(oldId) ? oldId : mapper(oldId);
    if (newId === null || !Number.isInteger(newId) || newId < 1) continue;
    const targetKey = String(newId);
    const ts = sanitizeTimestamp(rawTs);
    if (targetKey in migrated) {
      const existing = migrated[targetKey];
      migrated[targetKey] = existing > 0 && ts > 0
        ? Math.min(existing, ts)
        : (existing > 0 ? existing : ts);
    } else {
      migrated[targetKey] = ts;
    }
  }
  return migrated;
}

export function getKnownWords(): Record<string, number> {
  return sanitizeKnownWords(read<unknown>(STORAGE_KEYS.knownWords, {}));
}

export function saveKnownWords(known: Record<string, number>): void {
  write(STORAGE_KEYS.knownWords, sanitizeKnownWords(known));
}

/** 清洗 AI 助记词表：裁剪 content 非空且 <= 4000 字，source 限定 'cloud' | 'local'。 */
export function sanitizeWordAiNotes(value: unknown): Record<string, WordAiNoteItem> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const clean: Record<string, WordAiNoteItem> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!/^[1-9]\d*$/.test(key)) continue;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const entry = raw as Partial<WordAiNoteItem>;
    const content = typeof entry.content === 'string' ? entry.content.trim().slice(0, WORD_AI_NOTE_MAX) : '';
    if (!content) continue;
    const updatedAt = sanitizeTimestamp(entry.updatedAt);
    const source: 'cloud' | 'local' = entry.source === 'cloud' ? 'cloud' : 'local';
    clean[key] = { content, updatedAt, source };
  }
  return clean;
}

/** 将 v1 AI 助记重映射到 v2；冲突合并保留较新 updatedAt。 */
export function migrateWordAiNotesV1ToV2(
  notes: Record<string, WordAiNoteItem>,
  mapper: (oldId: number) => number | null = mapWordIdV1ToV2
): Record<string, WordAiNoteItem> {
  const migrated: Record<string, WordAiNoteItem> = {};
  for (const [rawKey, raw] of Object.entries(notes)) {
    if (!/^[1-9]\d*$/.test(rawKey)) continue;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const content = typeof raw.content === 'string' ? raw.content.trim().slice(0, WORD_AI_NOTE_MAX) : '';
    if (!content) continue;
    const oldId = Number(rawKey);
    const newId = isCustomWordId(oldId) ? oldId : mapper(oldId);
    if (newId === null || !Number.isInteger(newId) || newId < 1) continue;
    const targetKey = String(newId);
    const updatedAt = sanitizeTimestamp(raw.updatedAt);
    const source: 'cloud' | 'local' = raw.source === 'cloud' ? 'cloud' : 'local';
    const existing = migrated[targetKey];
    if (!existing || updatedAt >= existing.updatedAt) {
      migrated[targetKey] = { content, updatedAt, source };
    }
  }
  return migrated;
}

export function getWordAiNotes(): Record<string, WordAiNoteItem> {
  return sanitizeWordAiNotes(read<unknown>(STORAGE_KEYS.wordAiNotes, {}));
}

export function saveWordAiNotes(notes: Record<string, WordAiNoteItem>): void {
  write(STORAGE_KEYS.wordAiNotes, sanitizeWordAiNotes(notes));
}

const FAVORITE_LIST_LIMIT = 200;
const FAVORITE_ID_MAX = 120;
const FAVORITE_META_MAX = 120;
const FAVORITE_AI_CONTENT_MAX = 16000;
const FAVORITE_STORY_CONTENT_MAX = 8000;

function normalizeFavoriteContentKey(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** 清洗 AI 回复收藏列表：去重（按 id 与归一化 content）、字段与长度防脏、按 favoritedAt 倒序保留最新 200 条。 */
export function sanitizeFavoriteAiReplies(value: unknown): FavoriteAiReplyItem[] {
  if (!Array.isArray(value)) return [];
  const clean: FavoriteAiReplyItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const item = raw as Partial<FavoriteAiReplyItem>;
    const id = typeof item.id === 'string' ? item.id.trim().slice(0, FAVORITE_ID_MAX) : '';
    const content = typeof item.content === 'string' ? item.content.trim().slice(0, FAVORITE_AI_CONTENT_MAX) : '';
    if (!id || !content) continue;
    const createdAt = sanitizeTimestamp(item.createdAt);
    const favoritedAt = sanitizeTimestamp(item.favoritedAt);
    const contextLabel = typeof item.contextLabel === 'string'
      ? item.contextLabel.trim().slice(0, FAVORITE_META_MAX)
      : '';
    const model = typeof item.model === 'string'
      ? item.model.trim().slice(0, FAVORITE_META_MAX)
      : '';
    const source: 'panel' | 'orb' | undefined = item.source === 'panel' || item.source === 'orb'
      ? item.source
      : undefined;
    clean.push({
      id,
      content,
      createdAt,
      favoritedAt,
      ...(contextLabel ? { contextLabel } : {}),
      ...(model ? { model } : {}),
      ...(source ? { source } : {})
    });
  }
  clean.sort((a, b) => (b.favoritedAt - a.favoritedAt) || (b.createdAt - a.createdAt));
  const deduped: FavoriteAiReplyItem[] = [];
  const seenIds = new Set<string>();
  const seenContents = new Set<string>();
  for (const item of clean) {
    const contentKey = normalizeFavoriteContentKey(item.content);
    if (seenIds.has(item.id) || seenContents.has(contentKey)) continue;
    seenIds.add(item.id);
    seenContents.add(contentKey);
    deduped.push(item);
    if (deduped.length >= FAVORITE_LIST_LIMIT) break;
  }
  return deduped;
}

export function getFavoriteAiReplies(): FavoriteAiReplyItem[] {
  return sanitizeFavoriteAiReplies(read<unknown>(STORAGE_KEYS.favoriteAiReplies, []));
}

export function saveFavoriteAiReplies(items: FavoriteAiReplyItem[]): void {
  write(STORAGE_KEYS.favoriteAiReplies, sanitizeFavoriteAiReplies(items));
}

/** 清洗小剧场收藏列表：去重（按 id）、字段与长度防脏、按 favoritedAt 倒序保留最新 200 条。 */
export function sanitizeFavoriteStories(value: unknown): FavoriteStoryItem[] {
  if (!Array.isArray(value)) return [];
  const clean: FavoriteStoryItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const item = raw as Partial<FavoriteStoryItem>;
    const id = typeof item.id === 'string' ? item.id.trim().slice(0, FAVORITE_ID_MAX) : '';
    const content = typeof item.content === 'string' ? item.content.trim().slice(0, FAVORITE_STORY_CONTENT_MAX) : '';
    if (!id || !content) continue;
    const createdAt = sanitizeTimestamp(item.createdAt);
    const favoritedAt = sanitizeTimestamp(item.favoritedAt);
    const wordIds: number[] = [];
    const seenWordIds = new Set<number>();
    if (Array.isArray(item.wordIds)) {
      for (const wid of item.wordIds) {
        if (typeof wid === 'number' && Number.isInteger(wid) && wid > 0 && !seenWordIds.has(wid)) {
          seenWordIds.add(wid);
          wordIds.push(wid);
        }
      }
    }
    const words: string[] = [];
    if (Array.isArray(item.words)) {
      for (const w of item.words) {
        if (typeof w === 'string' && w.trim()) words.push(w.trim());
      }
    }
    clean.push({
      id,
      createdAt,
      style: normalizeStoryStyle(item.style),
      wordIds,
      words,
      content,
      favoritedAt
    });
  }
  clean.sort((a, b) => (b.favoritedAt - a.favoritedAt) || (b.createdAt - a.createdAt));
  const deduped: FavoriteStoryItem[] = [];
  const seenIds = new Set<string>();
  for (const item of clean) {
    if (seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    deduped.push(item);
    if (deduped.length >= FAVORITE_LIST_LIMIT) break;
  }
  return deduped;
}

export function getFavoriteStories(): FavoriteStoryItem[] {
  return sanitizeFavoriteStories(read<unknown>(STORAGE_KEYS.favoriteStories, []));
}

export function saveFavoriteStories(items: FavoriteStoryItem[]): void {
  write(STORAGE_KEYS.favoriteStories, sanitizeFavoriteStories(items));
}

const DATA_IMAGE_URI_CLEAN_RE = /data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi;
const DATA_IMAGE_FALLBACK_RE = /data:image\/[^\s"'<>]*/gi;
export const CUSTOM_WORDS_LIMIT = 2000;

function stripBase64DataImage(text: string): string {
  return text.replace(DATA_IMAGE_URI_CLEAN_RE, '').replace(DATA_IMAGE_FALLBACK_RE, '');
}

function normalizeCustomWordSource(value: unknown): CustomWordSource {
  if (value === 'ai_scan' || value === 'ai_chat' || value === 'reading' || value === 'manual') {
    return value;
  }
  return 'manual';
}

/**
 * 清洗用户扩展生词库：
 * - 强制 id >= CUSTOM_WORD_ID_START、unit = 0、lesson = 0、isCustom = true
 * - tier 归一为 'extended' | 'beyond'
 * - 按 word.toLowerCase() 与 id 去重、软上限 2000 条
 * - 剥离任何 data:image/ Base64 字符串
 */
export function sanitizeCustomWords(value: unknown): CustomWordItem[] {
  if (!Array.isArray(value)) return [];
  let maxValidId = CUSTOM_WORD_ID_START - 1;
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const rawId = (raw as Partial<CustomWordItem>).id;
    if (typeof rawId === 'number' && isCustomWordId(rawId) && rawId > maxValidId) {
      maxValidId = rawId;
    }
  }

  let nextAutoId = maxValidId;
  const clean: CustomWordItem[] = [];
  const seenIds = new Set<number>();
  const seenWords = new Set<string>();

  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const item = raw as Partial<CustomWordItem>;
    const word = typeof item.word === 'string'
      ? stripBase64DataImage(item.word).replace(/\s+/g, ' ').trim().slice(0, 80)
      : '';
    const meaning = typeof item.meaning === 'string'
      ? stripBase64DataImage(item.meaning).trim().slice(0, 400)
      : '';
    if (!word || !meaning) continue;
    const lowerWord = word.toLowerCase();
    if (seenWords.has(lowerWord)) continue;

    let id: number;
    if (typeof item.id === 'number' && isCustomWordId(item.id)) {
      if (seenIds.has(item.id)) continue;
      id = item.id;
    } else {
      nextAutoId += 1;
      while (seenIds.has(nextAutoId)) nextAutoId += 1;
      id = nextAutoId;
    }

    seenIds.add(id);
    seenWords.add(lowerWord);

    const phonetic = typeof item.phonetic === 'string'
      ? stripBase64DataImage(item.phonetic).trim().slice(0, 80)
      : '';
    const pos = typeof item.pos === 'string'
      ? stripBase64DataImage(item.pos).trim().slice(0, 40)
      : '';
    const example = typeof item.example === 'string'
      ? stripBase64DataImage(item.example).trim().slice(0, 500)
      : '';
    const note = typeof item.note === 'string'
      ? stripBase64DataImage(item.note).trim().slice(0, 500)
      : '';
    const createdAt = sanitizeTimestamp(item.createdAt);
    const updatedAt = sanitizeTimestamp(item.updatedAt) || createdAt;

    clean.push({
      id,
      word,
      phonetic,
      pos,
      meaning,
      unit: 0,
      lesson: 0,
      isCustom: true,
      tier: normalizeCustomWordTier(item.tier),
      ...(example ? { example } : {}),
      ...(note ? { note } : {}),
      source: normalizeCustomWordSource(item.source),
      createdAt,
      updatedAt
    });
    if (clean.length >= CUSTOM_WORDS_LIMIT) break;
  }
  return clean;
}

export function getCustomWords(): CustomWordItem[] {
  return sanitizeCustomWords(read<unknown>(STORAGE_KEYS.customWords, []));
}

export function saveCustomWords(list: CustomWordItem[]): void {
  write(STORAGE_KEYS.customWords, sanitizeCustomWords(list));
}

/** 清洗写译精批报告/范句收藏列表：去重、剔除任何 Base64、按 favoritedAt 倒序保留最新 200 条 */
export function sanitizeFavoriteExamReports(value: unknown): FavoriteExamReportItem[] {
  if (!Array.isArray(value)) return [];
  const clean: FavoriteExamReportItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const item = raw as Partial<FavoriteExamReportItem>;
    const id = typeof item.id === 'string' ? item.id.trim().slice(0, FAVORITE_ID_MAX) : '';
    const passageId = typeof item.passageId === 'string' ? item.passageId.trim().slice(0, FAVORITE_ID_MAX) : '';
    const examType: 'translation' | 'writing' = item.examType === 'translation' ? 'translation' : 'writing';
    const title = typeof item.title === 'string'
      ? item.title.replace(DATA_IMAGE_URI_CLEAN_RE, '').trim().slice(0, 160)
      : '';
    const referenceModel = typeof item.referenceModel === 'string'
      ? item.referenceModel.replace(DATA_IMAGE_URI_CLEAN_RE, '').trim().slice(0, 8000)
      : '';
    const overallComment = typeof item.overallComment === 'string'
      ? item.overallComment.replace(DATA_IMAGE_URI_CLEAN_RE, '').trim().slice(0, 2000)
      : '';
    const highlightSentences = Array.isArray(item.highlightSentences)
      ? item.highlightSentences
        .map((s) => (typeof s === 'string' ? s.replace(DATA_IMAGE_URI_CLEAN_RE, '').trim().slice(0, 500) : ''))
        .filter(Boolean)
        .slice(0, 12)
      : [];
    if (!id || (!referenceModel && !highlightSentences.length && !overallComment)) continue;
    const maxScore = Number.isFinite(Number(item.maxScore)) && Number(item.maxScore) > 0
      ? Math.round(Number(item.maxScore) * 10) / 10
      : 15;
    const score = Number.isFinite(Number(item.score))
      ? Math.max(0, Math.min(maxScore, Math.round(Number(item.score) * 10) / 10))
      : 0;
    const bandLabel = typeof item.bandLabel === 'string' ? item.bandLabel.trim().slice(0, 40) : '精批收藏';
    const writingPart: WritingPart | undefined =
      item.writingPart === 'small' || item.writingPart === 'big' ? item.writingPart : undefined;
    const vocabUpgrades = sanitizeVocabUpgrades(item.vocabUpgrades);
    clean.push({
      id,
      passageId: passageId || id,
      examType,
      ...(writingPart ? { writingPart } : {}),
      title: title || (examType === 'translation' ? '英译汉精批' : '英语二写作精批'),
      score,
      maxScore,
      bandLabel: bandLabel || '精批收藏',
      ...(overallComment ? { overallComment } : {}),
      referenceModel,
      ...(highlightSentences.length ? { highlightSentences } : {}),
      ...(vocabUpgrades.length ? { vocabUpgrades } : {}),
      createdAt: sanitizeTimestamp(item.createdAt),
      favoritedAt: sanitizeTimestamp(item.favoritedAt)
    });
  }
  clean.sort((a, b) => (b.favoritedAt - a.favoritedAt) || (b.createdAt - a.createdAt));
  const deduped: FavoriteExamReportItem[] = [];
  const seen = new Set<string>();
  for (const item of clean) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    deduped.push(item);
    if (deduped.length >= FAVORITE_LIST_LIMIT) break;
  }
  return deduped;
}

export function getFavoriteExamReports(): FavoriteExamReportItem[] {
  return sanitizeFavoriteExamReports(read<unknown>(STORAGE_KEYS.favoriteExamReports, []));
}

export function saveFavoriteExamReports(items: FavoriteExamReportItem[]): void {
  write(STORAGE_KEYS.favoriteExamReports, sanitizeFavoriteExamReports(items));
}

export function getExamArchive(): ReadingPassageRecord[] {
  return sanitizeExamArchive(read<unknown>(STORAGE_KEYS.examArchive, []));
}

export function saveExamArchive(list: ReadingPassageRecord[]): void {
  write(STORAGE_KEYS.examArchive, sanitizeExamArchive(list));
}

export function getLoreCards(): LoreCard[] {
  return sanitizeLoreCards(read<unknown>(STORAGE_KEYS.loreCards, []));
}

export function saveLoreCards(cards: LoreCard[]): void {
  write(STORAGE_KEYS.loreCards, sanitizeLoreCards(cards));
}

export function getExamPresets(): ExamPreset[] {
  return sanitizeExamPresets(read<unknown>(STORAGE_KEYS.examPresets, []));
}

export function saveExamPresets(presets: ExamPreset[]): void {
  write(STORAGE_KEYS.examPresets, sanitizeExamPresets(presets));
}

function presetDefaultMaxTokens(preset: AiOutputLengthPreset, fallback = DEFAULT_AI_MAX_TOKENS): number {
  const matched = AI_OUTPUT_LENGTH_PRESETS.find((item) => item.id === preset);
  return matched ? matched.cloudMaxTokens : fallback;
}

export function getSettings(): Settings {
  const value = read<Partial<Settings>>(STORAGE_KEYS.settings, defaultSettings());
  const rawPreset = normalizeAiComplexityPreset(value.aiComplexityPreset);
  const aiFeatures = normalizeAiFeatures(value.aiFeatures, rawPreset);
  const aiComplexityPreset = detectAiComplexityPreset(aiFeatures);
  const aiOutputLength = normalizeAiOutputLength(value.aiOutputLength);
  const aiMaxTokens = normalizeAiMaxTokens(
    value.aiMaxTokens,
    presetDefaultMaxTokens(aiOutputLength, DEFAULT_AI_MAX_TOKENS)
  );
  return {
    // v3.0.0：恢复手动开关，自动 / 浅色 / 深色三档；老存档里的值原样认，认不出就回到自动
    theme: normalizeTheme(value.theme),
    accent: normalizeAccentTheme(value.accent),
    bgDim: normalizeBgDim(value.bgDim),
    // v2.6.0 之前只有一个滑块，同时管雾化和玻璃：老存档按原值补齐，观感不变
    glass: normalizeBgDim(value.glass === undefined || value.glass === null ? value.bgDim : value.glass),
    dimMode: normalizeDimMode(value.dimMode, value.bgDim),
    // 老存档没有这一项：默认雾玻璃，观感和升级前一模一样
    glassMode: normalizeGlassMode(value.glassMode),
    // 老存档没有这一项：默认开玻璃质感，观感不变；只有明确关掉才省性能
    glassEffect: value.glassEffect !== false,
    // 旧存档没有这一项，按关闭处理——自动翻页属于改变节奏的选项，得用户自己打开
    autoNext: value.autoNext === true,
    // 旧存档没有这一项，默认关闭——翻题自动朗读可能打扰人或缺少离线语音
    autoSpeak: value.autoSpeak === true,
    // 触感默认开：老用户升级后手感不该突然消失
    haptic: value.haptic !== false,
    // 音效默认关：这是新东西，且答对答错突然出声会打扰人，得用户自己开
    sound: value.sound === true,
    // 音效白名单：认不出就回到默认那一种
    correctSound: value.correctSound === 'triple_chime' ? 'triple_chime' : 'warm_pop',
    wrongSound: value.wrongSound === 'soft_wood_tap' ? 'soft_wood_tap' : 'muted_double',
    // 同理：老存档没有方向字段，默认「看英文选中文」，保持原来的习惯
    direction: normalizeDirection(value.direction),
    // 应援默认开启：只有明确 false 才关闭
    cheerEnabled: value.cheerEnabled !== false,
    cheerStyle: normalizeCheerStyle(value.cheerStyle),
    cheerCustom: normalizeCheerCustom(value.cheerCustom),
    // BGM 心情自动切换默认关闭：避免未经许可自动切歌打扰用户
    bgmAutoSwitch: value.bgmAutoSwitch === true,
    bgmChillIds: sanitizeTrackIdList(value.bgmChillIds),
    bgmHypeIds: sanitizeTrackIdList(value.bgmHypeIds),
    // 实验性功能默认关：这是新东西，不该在升级后自己冒出来
    experimental: value.experimental === true,
    // AI 全局悬浮球默认开启：仅明确 false 关闭
    aiOrbEnabled: value.aiOrbEnabled !== false,
    aiComplexityPreset,
    aiFeatures,
    aiOutputLength,
    aiMaxTokens,
    // 联网查设默认关闭
    webSearchEnabled: value.webSearchEnabled === true,
    webSearchProvider: normalizeWebSearchProvider(value.webSearchProvider),
    webSearchEndpoint: typeof value.webSearchEndpoint === 'string' ? value.webSearchEndpoint.trim() : '',
    webSearchKey: typeof value.webSearchKey === 'string' ? value.webSearchKey.trim() : '',
    homeEntries: normalizeHomeEntryVisibility(value.homeEntries)
  };
}

export function saveSettings(settings: Settings): void {
  write(STORAGE_KEYS.settings, settings);
}

/**
 * 壁纸明暗判定的落盘缓存（v3.5.2）。
 *
 * photoDark 是 new Image + canvas 异步采样出来的，结果原先只放在内存 Map 里。
 * 「划掉后台后重进」会清空这个 Map：冷启动首帧 photoDark 还是 false，浅色主题下
 * 会先铺一帧白色柔光 + 白玻璃，等图片解码采样完才切成深色烟熏玻璃，用户看到的
 * 就是「整个壁纸发白闪一下」。把判定按壁纸落盘，启动时同步读回来即可让首帧套对色。
 */
type PhotoToneMap = Record<string, boolean>;

/** 不拿整张 base64 当 key：字符数 + 采样散列足够区分，也不会把配额吃满 */
function photoToneKey(dataUrl: string): string {
  let hash = 5381;
  for (let i = 0; i < dataUrl.length; i += 97) {
    hash = ((hash << 5) + hash + dataUrl.charCodeAt(i)) | 0;
  }
  return `${dataUrl.length}-${(hash >>> 0).toString(36)}`;
}

export function getPhotoTone(dataUrl: string): boolean | undefined {
  if (!dataUrl) return undefined;
  const value = read<PhotoToneMap>(STORAGE_KEYS.photoTone, {});
  const hit = value && typeof value === 'object' ? value[photoToneKey(dataUrl)] : undefined;
  return typeof hit === 'boolean' ? hit : undefined;
}

export function savePhotoTone(dataUrl: string, dark: boolean): void {
  if (!dataUrl) return;
  const value = read<PhotoToneMap>(STORAGE_KEYS.photoTone, {});
  const map: PhotoToneMap = value && typeof value === 'object' ? { ...value } : {};
  map[photoToneKey(dataUrl)] = dark;
  // 跟着历史壁纸数量走，只留最近 12 个判定
  const keys = Object.keys(map);
  if (keys.length > 12) {
    for (const key of keys.slice(0, keys.length - 12)) delete map[key];
  }
  write(STORAGE_KEYS.photoTone, map);
}

/**
 * 当前背景只存「历史壁纸的 id」，不再把整张图再复制一份：
 * 以前同一个 base64 在 background / wallpapers 两个键里各占一份，等于白扔一张图。
 * 老存档里存的是完整 dataURL，照常读出来。
 */
const BG_REF_PREFIX = 'wp:';

export function getBackground(): string {
  const value = read<string>(STORAGE_KEYS.background, '');
  if (typeof value !== 'string' || !value) return '';
  if (isWallpaperUrl(value)) return value;
  if (!value.startsWith(BG_REF_PREFIX)) return '';
  const id = value.slice(BG_REF_PREFIX.length);
  return readWallpapers().find((item) => item.id === id)?.dataUrl ?? '';
}

export function saveBackground(dataUrl: string): void {
  if (!isWallpaperUrl(dataUrl)) {
    clearBackground();
    return;
  }
  // 重压缩过的历史壁纸仍保留原来的 id，引用要跟着历史里的 id 走，
  // 不能按新的 dataUrl 重算 hash，否则引用会指向一个不存在的条目。
  const hit = readWallpapers().find((item) => item.dataUrl === dataUrl);
  if (hit) {
    write(STORAGE_KEYS.background, `${BG_REF_PREFIX}${hit.id}`);
  } else {
    // 还没进历史（老存档、或单独调用）：退回存整图，启动时会自动补进历史，别把图弄丢
    write(STORAGE_KEYS.background, dataUrl);
  }
}

export function clearBackground(): void {
  try {
    uni.removeStorageSync(STORAGE_KEYS.background);
  } catch {
    write(STORAGE_KEYS.background, '');
  }
}

/** 同一张图有稳定 ID：重复导入只更新使用时间，不会在历史里堆出一串副本 */
function wallpaperId(dataUrl: string): string {
  let hash = 2166136261;
  for (let position = 0; position < dataUrl.length; position += 1) {
    hash ^= dataUrl.charCodeAt(position);
    hash = Math.imul(hash, 16777619);
  }
  return `wp_${(hash >>> 0).toString(36)}_${dataUrl.length.toString(36)}`;
}

const NAME_PATTERN = /^壁纸 (\d+)$/;

/**
 * 名字是绑在图片上的，所以读档时只补「没有名字」的老条目：
 * 按导入先后（createdAt）依次给最小可用编号，已有名字一律不动。
 * 这样切来切去、删掉几张，都不会出现「选中的那张变成壁纸 1」。
 */
function fillWallpaperNames(items: WallpaperItem[]): WallpaperItem[] {
  const used = new Set<number>();
  const unnamed: WallpaperItem[] = [];
  for (const item of items) {
    const match = item.name ? NAME_PATTERN.exec(item.name) : null;
    if (match) {
      const number = Number(match[1]);
      if (!used.has(number)) {
        used.add(number);
        item.name = `壁纸 ${number}`;
        continue;
      }
    }
    if (item.name && !match) continue;
    unnamed.push(item);
  }
  unnamed.sort((left, right) => left.createdAt - right.createdAt);
  let cursor = 1;
  for (const item of unnamed) {
    while (used.has(cursor)) cursor += 1;
    item.name = `壁纸 ${cursor}`;
    used.add(cursor);
  }
  return items;
}

function nextWallpaperName(items: WallpaperItem[]): string {
  let max = 0;
  for (const item of items) {
    const match = NAME_PATTERN.exec(item.name || '');
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `壁纸 ${max + 1}`;
}

function readWallpapers(): WallpaperItem[] {
  const value = read<unknown>(STORAGE_KEYS.wallpapers, []);
  if (!Array.isArray(value)) return [];
  const clean: WallpaperItem[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<WallpaperItem>;
    if (typeof candidate.dataUrl !== 'string' || !isWallpaperUrl(candidate.dataUrl)) continue;
    // 优先沿用存档里的 id：历史壁纸被重新压缩过之后 dataUrl 会变，
    // id 必须保持稳定，否则「当前背景」的引用和名字都会跟着漂。
    const id = typeof candidate.id === 'string' && /^wp_/.test(candidate.id)
      ? candidate.id
      : wallpaperId(candidate.dataUrl);
    if (seen.has(id)) continue;
    seen.add(id);
    const createdAt = Number.isFinite(candidate.createdAt) ? Number(candidate.createdAt) : 0;
    const lastUsedAt = Number.isFinite(candidate.lastUsedAt) ? Number(candidate.lastUsedAt) : createdAt;
    clean.push({
      id,
      name: typeof candidate.name === 'string' ? candidate.name : '',
      dataUrl: candidate.dataUrl,
      createdAt,
      lastUsedAt
    });
  }
  fillWallpaperNames(clean);
  return clean.sort((left, right) => right.lastUsedAt - left.lastUsedAt);
}

/** 读取时兼容 v2.3.x：那时只有当前背景一个字段，也要让它出现在历史里 */
export function getWallpapers(): WallpaperItem[] {
  const items = readWallpapers();
  const current = getBackground();
  if (current && !items.some((item) => item.dataUrl === current)) {
    items.unshift({ id: wallpaperId(current), name: '', dataUrl: current, createdAt: 0, lastUsedAt: 0 });
    fillWallpaperNames(items);
  }
  return items;
}

function saveWallpapers(items: WallpaperItem[]): void {
  write(STORAGE_KEYS.wallpapers, items);
}

/**
 * 估算壁纸占了多少本地存储字符数。配额是「整个应用」共用的，
 * 这里只算壁纸相关的两个键，用来在设置页显示「已用 / 上限」。
 */
export function wallpaperUsage(): { chars: number; count: number } {
  let chars = 0;
  let count = 0;
  try {
    const items = uni.getStorageSync(STORAGE_KEYS.wallpapers);
    if (Array.isArray(items)) {
      count = items.length;
      chars += JSON.stringify(items).length;
    }
    const background = uni.getStorageSync(STORAGE_KEYS.background);
    if (typeof background === 'string') chars += background.length;
  } catch {
    // 读不出来就按 0 处理，设置页只是少显示一行数字
  }
  return { chars, count };
}

/** 一键整理：按 id 把历史壁纸换成重新压缩后的图，id / 名字 / 使用时间都不动 */
export function replaceWallpaperData(next: Array<{ id: string; dataUrl: string }>): void {
  const items = readWallpapers();
  const currentBefore = getBackground();
  const currentId = items.find((item) => item.dataUrl === currentBefore)?.id;
  let changed = false;
  for (const entry of next) {
    if (!isWallpaperUrl(entry.dataUrl)) continue;
    const hit = items.find((item) => item.id === entry.id);
    if (hit && hit.dataUrl !== entry.dataUrl) {
      hit.dataUrl = entry.dataUrl;
      changed = true;
    }
  }
  if (changed) saveWallpapers(items);
  // 当前背景也得跟着换成新图并落成 id 引用，否则 getWallpapers 会把旧图当新条目补回来
  if (currentId) {
    const currentAfter = items.find((item) => item.id === currentId)?.dataUrl;
    if (currentAfter && isWallpaperUrl(currentAfter)) saveBackground(currentAfter);
  }
}

/** 导入新图或再次应用历史图都走这里：先落盘成功，再切换当前背景 */
export function useWallpaper(dataUrl: string, at = Date.now()): WallpaperItem[] {
  if (!isWallpaperUrl(dataUrl)) throw new Error('壁纸格式不正确');
  const items = readWallpapers();
  const existing = items.find((item) => item.dataUrl === dataUrl);
  if (existing) {
    existing.lastUsedAt = at;
  } else {
    // 新图拿一个「还没被用过」的编号，别人已经占着的名字不会被顶掉
    items.push({ id: wallpaperId(dataUrl), name: nextWallpaperName(items), dataUrl, createdAt: at, lastUsedAt: at });
  }
  saveWallpapers(items);
  saveBackground(dataUrl);
  return readWallpapers();
}

export function useWallpaperById(id: string, at = Date.now()): string {
  const item = readWallpapers().find((candidate) => candidate.id === id);
  if (!item) throw new Error('这张历史壁纸已经不存在');
  useWallpaper(item.dataUrl, at);
  return item.dataUrl;
}

/** 只停用当前背景，不清历史；用户仍可从图库一键切回来 */
export function deleteWallpaper(id: string): string {
  const items = readWallpapers();
  const target = items.find((item) => item.id === id);
  if (!target) return getBackground();
  // 先判断再删：当前背景存的是 id 引用，删完再查就查不到了
  const wasCurrent = getBackground() === target.dataUrl;
  saveWallpapers(items.filter((item) => item.id !== id));
  if (wasCurrent) {
    clearBackground();
    return '';
  }
  return getBackground();
}

function migrateWallpaperHistory(): void {
  const current = getBackground();
  if (!current || readWallpapers().some((item) => item.dataUrl === current)) return;
  const at = Date.now();
  try {
    saveWallpapers([...readWallpapers(), { id: wallpaperId(current), dataUrl: current, createdAt: at, lastUsedAt: at }]);
  } catch {
    // 存储已满时不能让升级流程把 App 卡在启动阶段；当前图仍在，getWallpapers() 会临时补出来
  }
}

export function migrateSchema(): void {
  const meta = read<{ schemaVersion?: number; createdAt?: string }>(STORAGE_KEYS.meta, {});
  const version = Number(meta.schemaVersion || 0);
  if (version < 1) {
    const oldProgress = uni.getStorageSync('ky_progress');
    const oldMistakes = uni.getStorageSync('ky_mistakes');
    const oldSettings = uni.getStorageSync('ky_settings');
    if (!isEmpty(oldProgress)) writeIfEmpty(STORAGE_KEYS.progress, oldProgress);
    if (!isEmpty(oldMistakes)) writeIfEmpty(STORAGE_KEYS.mistakes, oldMistakes);
    if (!isEmpty(oldSettings)) writeIfEmpty(STORAGE_KEYS.settings, oldSettings);
  }
  if (version < 2) {
    const progress = getProgress();
    if (Object.keys(progress).length > 0) {
      saveProgress(migrateProgressV1ToV2(progress));
    }
    const mistakes = getMistakes();
    if (mistakes.length > 0) {
      saveMistakes(migrateMistakesV1ToV2(mistakes));
    }
    const wrongCounts = getWrongCounts();
    if (Object.keys(wrongCounts).length > 0) {
      saveWrongCounts(migrateWrongCountsV1ToV2(wrongCounts));
    }
    const rawConfusables = sanitizeConfusables(read<unknown>(STORAGE_KEYS.confusables, []), { requireGenuine: false });
    if (rawConfusables.length > 0) {
      saveConfusables(migrateConfusablesV1ToV2(rawConfusables));
    }
    const wordFavorites = getWordFavorites();
    if (Object.keys(wordFavorites).length > 0) {
      saveWordFavorites(migrateWordFavoritesV1ToV2(wordFavorites));
    }
    const knownWords = getKnownWords();
    if (Object.keys(knownWords).length > 0) {
      saveKnownWords(migrateKnownWordsV1ToV2(knownWords));
    }
    const wordAiNotes = getWordAiNotes();
    if (Object.keys(wordAiNotes).length > 0) {
      saveWordAiNotes(migrateWordAiNotesV1ToV2(wordAiNotes));
    }
    const rawTimes = read<Record<string, LessonTimeRecord>>(STORAGE_KEYS.lessonTime, {});
    if (rawTimes && typeof rawTimes === 'object' && !Array.isArray(rawTimes) && Object.keys(rawTimes).length > 0) {
      const cleaned: Record<string, LessonTimeRecord> = {};
      let changed = false;
      for (const [key, record] of Object.entries(rawTimes)) {
        if (!chunkRecordFits(key)) {
          changed = true;
          continue;
        }
        cleaned[key] = record;
      }
      if (changed) saveLessonTimes(cleaned);
    }
  }
  write(STORAGE_KEYS.meta, {
    schemaVersion: SCHEMA_VERSION,
    createdAt: meta.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });
}

/**
 * v3.0.0 去掉了随包内置的测试壁纸。老存档里可能还留着指向它的条目
 * （`/static/wallpapers/miku.jpg`），图片已经不在了，打开设置会显示破图，
 * 所以启动时顺手清掉：条目删掉，当前背景若正是它则回默认渐变。
 */
function purgeRemovedWallpapers(): void {
  const stored = read<unknown>(STORAGE_KEYS.wallpapers, null);
  if (Array.isArray(stored)) {
    const kept = stored.filter((item) => {
      const dataUrl = (item as Partial<WallpaperItem> | null)?.dataUrl;
      return typeof dataUrl === 'string' && isWallpaperUrl(dataUrl);
    });
    if (kept.length !== stored.length) saveWallpapers(kept as WallpaperItem[]);
  }
  // 只清理老版本指向内置静态图的脏数据；wp: 开头的是当前壁纸的 id 引用，别误删
  const background = read<string>(STORAGE_KEYS.background, '');
  if (background && !isWallpaperUrl(background) && !background.startsWith(BG_REF_PREFIX)) clearBackground();
}

export function initStorage(): void {
  migrateSchema();
  purgeRemovedWallpapers();
  migrateWallpaperHistory();
  writeIfEmpty(STORAGE_KEYS.progress, {});
  writeIfEmpty(STORAGE_KEYS.mistakes, []);
  if (isEmpty(uni.getStorageSync(STORAGE_KEYS.wrongCounts))) {
    write(STORAGE_KEYS.wrongCounts, seedWrongCountsFromLegacy(getProgress(), getMistakes()));
  }
  writeIfEmpty(STORAGE_KEYS.dailyLog, {});
  writeIfEmpty(STORAGE_KEYS.confusables, []);
  writeIfEmpty(STORAGE_KEYS.settings, defaultSettings());
  writeIfEmpty(STORAGE_KEYS.lessonTime, {});
  writeIfEmpty(STORAGE_KEYS.storyHistory, []);
  writeIfEmpty(STORAGE_KEYS.examArchive, []);
  writeIfEmpty(STORAGE_KEYS.wordFavorites, {});
  writeIfEmpty(STORAGE_KEYS.loreCards, []);
  writeIfEmpty(STORAGE_KEYS.examPresets, []);
  writeIfEmpty(STORAGE_KEYS.knownWords, {});
  writeIfEmpty(STORAGE_KEYS.wordAiNotes, {});
  writeIfEmpty(STORAGE_KEYS.favoriteAiReplies, []);
  writeIfEmpty(STORAGE_KEYS.favoriteStories, []);
  writeIfEmpty(STORAGE_KEYS.favoriteExamReports, []);
  writeIfEmpty(STORAGE_KEYS.customWords, []);
  syncCustomWordsToLookup(getCustomWords());
}

/**
 * 快速测验的抽查范围。
 * 第一次进来默认全选 40 课，之后记住上次勾的那几课——
 * 快速测测验每次都会弹选择器，但勾选状态保留，多半只是点一下「开始」。
 */
export function getQuizLessons(): number[] {
  const total = scopesOf('lesson').length;
  const all = Array.from({ length: total }, (_, position) => position + 1);
  const value = read<unknown>(STORAGE_KEYS.quizScope, null);
  if (!Array.isArray(value)) return all;
  const picked = new Set<number>();
  for (const item of value) {
    const lesson = Number(item);
    if (Number.isInteger(lesson) && lesson >= 1 && lesson <= total) picked.add(lesson);
  }
  // 空数组说明上次一个都没勾，这种状态不该被当成"默认全选"以外的语义；仍回到全选
  return picked.size ? [...picked].sort((left, right) => left - right) : all;
}

export function saveQuizLessons(lessons: number[]): void {
  const total = scopesOf('lesson').length;
  const picked = [...new Set(lessons.filter((lesson) => Number.isInteger(lesson) && lesson >= 1 && lesson <= total))]
    .sort((left, right) => left - right);
  if (!picked.length) return;
  write(STORAGE_KEYS.quizScope, picked);
}

export function exportBackup(): string {
  const settings = getSettings();
  const payload: BackupPayload = {
    app: 'kaoyan-memory',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      progress: getProgress(),
      mistakes: getMistakes(),
      wrongCounts: getWrongCounts(),
      dailyLog: getDailyLog(),
      confusables: getConfusables(),
      settings: {
        ...settings,
        // 敏感密钥仅存本机，导出备份时必须置空
        webSearchKey: ''
      },
      lessonTimes: getLessonTimes(),
      storyHistory: getStoryHistory(),
      wordFavorites: getWordFavorites(),
      examArchive: getExamArchive(),
      loreCards: getLoreCards(),
      examPresets: getExamPresets(),
      knownWords: getKnownWords(),
      wordAiNotes: getWordAiNotes(),
      favoriteAiReplies: getFavoriteAiReplies(),
      favoriteStories: getFavoriteStories(),
      favoriteExamReports: getFavoriteExamReports(),
      customWords: getCustomWords()
    }
  };
  return JSON.stringify(payload, null, 2);
}

function assertBackup(value: unknown): asserts value is BackupPayload {
  if (!value || typeof value !== 'object') throw new Error('备份必须是 JSON 对象');
  const candidate = value as Partial<BackupPayload>;
  if (candidate.app !== 'kaoyan-memory') throw new Error('这不是 Vast Galaxy 备份文件');
  if (!Number.isInteger(candidate.schemaVersion) || Number(candidate.schemaVersion) > SCHEMA_VERSION) {
    throw new Error('备份版本高于当前应用，请升级应用');
  }
  if (!candidate.data || typeof candidate.data !== 'object') throw new Error('备份缺少 data 数据');
  if (!candidate.data.progress || typeof candidate.data.progress !== 'object' || Array.isArray(candidate.data.progress)) {
    throw new Error('学习进度格式不正确');
  }
  if (!Array.isArray(candidate.data.mistakes)) throw new Error('错题本格式不正确');
  for (const [key, card] of Object.entries(candidate.data.progress)) {
    if (!/^\d+$/.test(key) || !card || typeof card !== 'object' || !Number.isFinite(card.dueDate) || !Number.isFinite(card.ef)) {
      throw new Error(`单词 ${key} 的进度数据损坏`);
    }
  }
  for (const item of candidate.data.mistakes) {
    if (!item || !Number.isInteger(item.wordId) || !Number.isFinite(item.wrongCount)) throw new Error('错题记录格式不正确');
  }
}

export function importBackup(json: string): { progressCount: number; mistakeCount: number } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('JSON 无法解析，请检查复制内容');
  }
  assertBackup(parsed);
  // 关键顺序：必须先恢复 customWords 并同步到 wordLookup，再执行 sanitizeConfusables 等后续依赖词库查询的步骤
  if (parsed.data.customWords !== undefined) {
    const customWords = sanitizeCustomWords(parsed.data.customWords);
    saveCustomWords(customWords);
    syncCustomWordsToLookup(customWords);
  } else {
    syncCustomWordsToLookup(getCustomWords());
  }
  const current = getSettings();
  const needsV1ToV2 = parsed.schemaVersion < 2;
  const progress = needsV1ToV2 ? migrateProgressV1ToV2(parsed.data.progress) : parsed.data.progress;
  const mistakes = needsV1ToV2 ? migrateMistakesV1ToV2(parsed.data.mistakes) : parsed.data.mistakes;
  saveProgress(progress);
  saveMistakes(mistakes);
  const wrongCounts = parsed.data.wrongCounts !== undefined
    ? (needsV1ToV2
      ? migrateWrongCountsV1ToV2(sanitizeWrongCounts(parsed.data.wrongCounts))
      : sanitizeWrongCounts(parsed.data.wrongCounts))
    : seedWrongCountsFromLegacy(progress, mistakes);
  saveWrongCounts(wrongCounts);
  saveDailyLog(sanitizeDailyLog(parsed.data.dailyLog));
  const confusables = parsed.data.confusables !== undefined
    ? (needsV1ToV2
      ? migrateConfusablesV1ToV2(sanitizeConfusables(parsed.data.confusables, { requireGenuine: false }))
      : sanitizeConfusables(parsed.data.confusables))
    : [];
  saveConfusables(confusables);
  const incomingSettings = parsed.data.settings;
  let nextAiFeatures: AiFeatureFlags;
  if (incomingSettings?.aiFeatures !== undefined) {
    const basePreset = incomingSettings.aiComplexityPreset === undefined
      ? current.aiComplexityPreset
      : normalizeAiComplexityPreset(incomingSettings.aiComplexityPreset);
    nextAiFeatures = normalizeAiFeatures(incomingSettings.aiFeatures, basePreset);
  } else if (incomingSettings?.aiComplexityPreset !== undefined) {
    const preset = normalizeAiComplexityPreset(incomingSettings.aiComplexityPreset);
    nextAiFeatures = preset === 'custom'
      ? normalizeAiFeatures(current.aiFeatures, current.aiComplexityPreset)
      : applyAiComplexityPreset(preset);
  } else {
    nextAiFeatures = normalizeAiFeatures(current.aiFeatures, current.aiComplexityPreset);
  }
  const nextAiPreset = detectAiComplexityPreset(nextAiFeatures);
  const nextAiOutputLength = incomingSettings?.aiOutputLength === undefined
    ? current.aiOutputLength
    : normalizeAiOutputLength(incomingSettings.aiOutputLength);
  const nextAiMaxTokens = incomingSettings?.aiMaxTokens === undefined
    ? (incomingSettings?.aiOutputLength !== undefined && nextAiOutputLength !== 'custom'
      ? presetDefaultMaxTokens(nextAiOutputLength, current.aiMaxTokens)
      : current.aiMaxTokens)
    : normalizeAiMaxTokens(
      incomingSettings.aiMaxTokens,
      presetDefaultMaxTokens(nextAiOutputLength, current.aiMaxTokens)
    );
  const rawWebSearchKey = incomingSettings?.webSearchKey;
  const nextWebSearchKey = typeof rawWebSearchKey === 'string' && rawWebSearchKey.trim()
    ? rawWebSearchKey.trim()
    : current.webSearchKey;
  saveSettings({
    // 恢复备份时把主题也带回来；备份里没有这一项就沿用本机当前的档位
    theme: incomingSettings?.theme === undefined ? current.theme : normalizeTheme(incomingSettings.theme),
    accent: incomingSettings?.accent === undefined ? current.accent : normalizeAccentTheme(incomingSettings.accent),
    bgDim: incomingSettings?.bgDim === undefined ? current.bgDim : normalizeBgDim(incomingSettings.bgDim),
    glass: incomingSettings?.glass === undefined || incomingSettings?.glass === null
      ? current.glass
      : normalizeBgDim(incomingSettings.glass),
    dimMode: normalizeDimMode(incomingSettings?.dimMode, incomingSettings?.bgDim),
    glassMode: normalizeGlassMode(incomingSettings?.glassMode),
    // 玻璃总开关：备份里带了照它，没带沿用本机，避免老备份把新设置冲掉
    glassEffect: incomingSettings?.glassEffect === undefined
      ? current.glassEffect
      : incomingSettings.glassEffect !== false,
    autoNext: incomingSettings?.autoNext === true,
    autoSpeak: incomingSettings?.autoSpeak === true,
    haptic: incomingSettings?.haptic !== false,
    // 音效：备份里带了就照它（含白名单），没带就沿用本机当前设置
    sound: incomingSettings?.sound === undefined ? current.sound : incomingSettings.sound === true,
    correctSound: incomingSettings?.correctSound === 'triple_chime' ? 'triple_chime'
      : incomingSettings?.correctSound === 'warm_pop' ? 'warm_pop' : current.correctSound,
    wrongSound: incomingSettings?.wrongSound === 'soft_wood_tap' ? 'soft_wood_tap'
      : incomingSettings?.wrongSound === 'muted_double' ? 'muted_double' : current.wrongSound,
    direction: normalizeDirection(incomingSettings?.direction),
    cheerEnabled: incomingSettings?.cheerEnabled === undefined
      ? current.cheerEnabled
      : incomingSettings.cheerEnabled !== false,
    cheerStyle: incomingSettings?.cheerStyle === undefined
      ? current.cheerStyle
      : normalizeCheerStyle(incomingSettings.cheerStyle),
    cheerCustom: incomingSettings?.cheerCustom === undefined
      ? { ...current.cheerCustom }
      : normalizeCheerCustom(incomingSettings.cheerCustom),
    bgmAutoSwitch: incomingSettings?.bgmAutoSwitch === undefined
      ? current.bgmAutoSwitch
      : incomingSettings.bgmAutoSwitch === true,
    bgmChillIds: incomingSettings?.bgmChillIds === undefined
      ? [...current.bgmChillIds]
      : sanitizeTrackIdList(incomingSettings.bgmChillIds),
    bgmHypeIds: incomingSettings?.bgmHypeIds === undefined
      ? [...current.bgmHypeIds]
      : sanitizeTrackIdList(incomingSettings.bgmHypeIds),
    // 备份里带了实验开关就照它，没带就沿用本机当前状态
    experimental: incomingSettings?.experimental === undefined
      ? current.experimental
      : incomingSettings.experimental === true,
    aiOrbEnabled: incomingSettings?.aiOrbEnabled === undefined
      ? current.aiOrbEnabled
      : incomingSettings.aiOrbEnabled !== false,
    aiComplexityPreset: nextAiPreset,
    aiFeatures: nextAiFeatures,
    aiOutputLength: nextAiOutputLength,
    aiMaxTokens: nextAiMaxTokens,
    webSearchEnabled: incomingSettings?.webSearchEnabled === undefined
      ? current.webSearchEnabled
      : incomingSettings.webSearchEnabled === true,
    webSearchProvider: incomingSettings?.webSearchProvider === undefined
      ? current.webSearchProvider
      : normalizeWebSearchProvider(incomingSettings.webSearchProvider),
    webSearchEndpoint: incomingSettings?.webSearchEndpoint === undefined
      ? current.webSearchEndpoint
      : (typeof incomingSettings.webSearchEndpoint === 'string' ? incomingSettings.webSearchEndpoint.trim() : ''),
    webSearchKey: nextWebSearchKey,
    homeEntries: incomingSettings?.homeEntries === undefined
      ? normalizeHomeEntryVisibility(current.homeEntries)
      : normalizeHomeEntryVisibility(incomingSettings.homeEntries)
  });
  // 备份是"整体替换"语义：旧版本导出的包里没有这一项，按空表处理，不残留本机旧记录
  saveLessonTimes(getLessonTimesFrom(parsed.data.lessonTimes));
  if (parsed.data.storyHistory !== undefined) {
    saveStoryHistory(sanitizeStoryHistory(parsed.data.storyHistory));
  }
  if (parsed.data.wordFavorites !== undefined) {
    const wordFavorites = needsV1ToV2
      ? migrateWordFavoritesV1ToV2(sanitizeWordFavorites(parsed.data.wordFavorites))
      : sanitizeWordFavorites(parsed.data.wordFavorites);
    saveWordFavorites(wordFavorites);
  }
  if (parsed.data.examArchive !== undefined) {
    saveExamArchive(sanitizeExamArchive(parsed.data.examArchive));
  }
  if (parsed.data.loreCards !== undefined) {
    saveLoreCards(sanitizeLoreCards(parsed.data.loreCards));
  }
  if (parsed.data.examPresets !== undefined) {
    saveExamPresets(sanitizeExamPresets(parsed.data.examPresets));
  }
  if (parsed.data.knownWords !== undefined) {
    const knownWords = needsV1ToV2
      ? migrateKnownWordsV1ToV2(sanitizeKnownWords(parsed.data.knownWords))
      : sanitizeKnownWords(parsed.data.knownWords);
    saveKnownWords(knownWords);
  }
  if (parsed.data.wordAiNotes !== undefined) {
    const wordAiNotes = needsV1ToV2
      ? migrateWordAiNotesV1ToV2(sanitizeWordAiNotes(parsed.data.wordAiNotes))
      : sanitizeWordAiNotes(parsed.data.wordAiNotes);
    saveWordAiNotes(wordAiNotes);
  }
  if (parsed.data.favoriteAiReplies !== undefined) {
    saveFavoriteAiReplies(sanitizeFavoriteAiReplies(parsed.data.favoriteAiReplies));
  }
  if (parsed.data.favoriteStories !== undefined) {
    saveFavoriteStories(sanitizeFavoriteStories(parsed.data.favoriteStories));
  }
  if (parsed.data.favoriteExamReports !== undefined) {
    saveFavoriteExamReports(sanitizeFavoriteExamReports(parsed.data.favoriteExamReports));
  }
  write(STORAGE_KEYS.meta, { schemaVersion: SCHEMA_VERSION, updatedAt: new Date().toISOString() });
  return { progressCount: Object.keys(progress).length, mistakeCount: mistakes.length };
}

/** 备份里的成绩记录做一次清洗，非法条目直接丢掉，不让脏数据进本地。 */
function getLessonTimesFrom(value: unknown): Record<string, LessonTimeRecord> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const clean: Record<string, LessonTimeRecord> = {};
  for (const [rawKey, item] of Object.entries(value as Record<string, LessonTimeRecord>)) {
    if (!item || !Number.isFinite(item.avg) || item.avg <= 0) continue;
    const normalized = normalizeTimeKey(rawKey);
    if (!normalized) continue;
    const words = Number.isFinite(item.words) ? Number(item.words) : 0;
    if (!epicRecordFits(normalized.key, words)) continue;
    if (!chunkRecordFits(normalized.key)) continue;
    if (normalized.legacy && clean[normalized.key]) continue;
    const round = normalizeRound(item.round);
    const rank = normalizeRank(item.rank);
    clean[normalized.key] = {
      avg: Number(item.avg),
      words,
      at: Number.isFinite(item.at) ? Number(item.at) : 0,
      ...(round ? { round } : {}),
      ...(rank ? { rank } : {})
    };
  }
  return clean;
}

export function downloadBackup(): string {
  const json = exportBackup();
  // #ifdef H5
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `kaoyan-memory-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  // #endif
  return json;
}
