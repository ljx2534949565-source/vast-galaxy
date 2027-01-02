import { ACCENT_THEME_DEFAULT, normalizeAccentTheme, type AccentThemeName } from '../accentTheme';
import { DEFAULT_DIRECTION, normalizeDirection, type DirectionMode } from '../direction';
import {
  sanitizeWallpaperCheerMap,
  sanitizeWallpaperCheerPack,
  type WallpaperCheerMap,
  type WallpaperCheerPack
} from '../cheer';
import {
  sanitizeWallpaperAccentMap,
  type WallpaperAccentMap
} from '../wallpaperAccent';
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
} from '../aiComplexity';
import { STORAGE_KEYS, read, remove, write } from './core';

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

export function normalizeGlassMode(value: unknown): GlassMode {
  return value === 'liquid' ? 'liquid' : GLASS_MODE_DEFAULT;
}

/** 旧存档没写 dimMode：v2.4.x 存的是数字滑块 → 视为手动；更早的三档字符串 → 视为预设 */
export function normalizeDimMode(value: unknown, rawDim: unknown): DimMode {
  if (value === 'preset' || value === 'custom') return value;
  return typeof rawDim === 'number' ? 'custom' : 'preset';
}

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
  | 'mockExam'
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
  { key: 'mockExam', label: '180 分钟整卷模考', desc: '全真 100 分计时模考与耗时复盘' },
  { key: 'storyTheater', label: '魔性串词小剧场', desc: '把易错词编成上头短剧记词' }
];

export const DEFAULT_HOME_ENTRY_ORDER: ReadonlyArray<HomeEntryKey> = HOME_ENTRY_META.map(
  (item) => item.key
);

const HOME_ENTRY_KEY_SET: ReadonlySet<string> = new Set<string>(DEFAULT_HOME_ENTRY_ORDER);

export function defaultHomeEntryOrder(): HomeEntryKey[] {
  return [...DEFAULT_HOME_ENTRY_ORDER];
}

/**
 * 归一化主界面「今日学习」卡片顺序：
 * - 去重；
 * - 剔除非字符串或非法/已下线的入口 Key；
 * - 自动按默认顺位补齐缺失或未来新增的入口 Key；
 * 保证任何旧存档/损坏数据输入都能安全还原为完整排列。
 */
export function normalizeHomeEntryOrder(value: unknown): HomeEntryKey[] {
  if (!Array.isArray(value)) return defaultHomeEntryOrder();
  const result: HomeEntryKey[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const key = item.trim();
    if (!key || seen.has(key) || !HOME_ENTRY_KEY_SET.has(key)) continue;
    seen.add(key);
    result.push(key as HomeEntryKey);
  }
  for (const key of DEFAULT_HOME_ENTRY_ORDER) {
    if (!seen.has(key)) {
      seen.add(key);
      result.push(key);
    }
  }
  return result;
}

export function isDefaultHomeEntryOrder(value: readonly string[] | undefined): boolean {
  const normalized = normalizeHomeEntryOrder(value);
  return DEFAULT_HOME_ENTRY_ORDER.every((key, index) => normalized[index] === key);
}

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
    mockExam: true,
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
  /** 控件主色调：支持 12 色水彩笔预设或 'wallpaper'（来自壁纸自动取色）；老存档缺省为星云紫 */
  accent: AccentThemeName;
  /** 按壁纸 ID 索引的轻量纯文本取色缓存（仅 HEX 色值，0 Base64，兼容备份） */
  wallpaperAccentMap: WallpaperAccentMap;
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
  /** 壁纸人物识图生成的专属应援台词库（兼容旧版单对象字段，严禁任何 Base64） */
  wallpaperCheer: WallpaperCheerPack | null;
  /** 按壁纸 ID 索引的多份独立壁纸专属应援台词库（纯文本字典，严禁任何 Base64） */
  wallpaperCheerMap: WallpaperCheerMap;
  /** 是否按学习模式自动切换 BGM（默认关闭） */
  bgmAutoSwitch: boolean;
  /** 舒缓曲库（曲目 ID 列表） */
  bgmChillIds: string[];
  /** 燃曲曲库（曲目 ID 列表） */
  bgmHypeIds: string[];
  /** 实验性功能总开关 */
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
  /** 主界面「今日学习」各功能条目排列顺序（默认按 HOME_ENTRY_META 顺位，可长按拖拽重排） */
  homeEntryOrder?: HomeEntryKey[];
}

export function defaultSettings(): Settings {
  return {
    theme: 'system',
    accent: ACCENT_THEME_DEFAULT,
    wallpaperAccentMap: {},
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
    wallpaperCheer: null,
    wallpaperCheerMap: {},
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
    homeEntries: defaultHomeEntryVisibility(),
    homeEntryOrder: defaultHomeEntryOrder()
  };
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
  const legacyCheer = sanitizeWallpaperCheerPack(value.wallpaperCheer);
  const wallpaperCheerMap = sanitizeWallpaperCheerMap(value.wallpaperCheerMap, legacyCheer);
  const wallpaperAccentMap = sanitizeWallpaperAccentMap(value.wallpaperAccentMap);
  return {
    theme: normalizeTheme(value.theme),
    accent: normalizeAccentTheme(value.accent),
    wallpaperAccentMap,
    bgDim: normalizeBgDim(value.bgDim),
    glass: normalizeBgDim(value.glass === undefined || value.glass === null ? value.bgDim : value.glass),
    dimMode: normalizeDimMode(value.dimMode, value.bgDim),
    glassMode: normalizeGlassMode(value.glassMode),
    glassEffect: value.glassEffect !== false,
    autoNext: value.autoNext === true,
    autoSpeak: value.autoSpeak === true,
    haptic: value.haptic !== false,
    sound: value.sound === true,
    correctSound: value.correctSound === 'triple_chime' ? 'triple_chime' : 'warm_pop',
    wrongSound: value.wrongSound === 'soft_wood_tap' ? 'soft_wood_tap' : 'muted_double',
    direction: normalizeDirection(value.direction),
    cheerEnabled: value.cheerEnabled !== false,
    wallpaperCheer: legacyCheer,
    wallpaperCheerMap,
    bgmAutoSwitch: value.bgmAutoSwitch === true,
    bgmChillIds: sanitizeTrackIdList(value.bgmChillIds),
    bgmHypeIds: sanitizeTrackIdList(value.bgmHypeIds),
    experimental: value.experimental === true,
    aiOrbEnabled: value.aiOrbEnabled !== false,
    aiComplexityPreset,
    aiFeatures,
    aiOutputLength,
    aiMaxTokens,
    webSearchEnabled: value.webSearchEnabled === true,
    webSearchProvider: normalizeWebSearchProvider(value.webSearchProvider),
    webSearchEndpoint: typeof value.webSearchEndpoint === 'string' ? value.webSearchEndpoint.trim() : '',
    webSearchKey: typeof value.webSearchKey === 'string' ? value.webSearchKey.trim() : '',
    homeEntries: normalizeHomeEntryVisibility(value.homeEntries),
    homeEntryOrder: normalizeHomeEntryOrder(value.homeEntryOrder)
  };
}

export function saveSettings(settings: Settings): void {
  const legacyCheer = sanitizeWallpaperCheerPack(settings.wallpaperCheer);
  const wallpaperCheerMap = sanitizeWallpaperCheerMap(settings.wallpaperCheerMap, legacyCheer);
  const wallpaperAccentMap = sanitizeWallpaperAccentMap(settings.wallpaperAccentMap);
  write(STORAGE_KEYS.settings, {
    ...settings,
    wallpaperCheer: legacyCheer,
    wallpaperCheerMap,
    wallpaperAccentMap,
    homeEntries: normalizeHomeEntryVisibility(settings.homeEntries),
    homeEntryOrder: normalizeHomeEntryOrder(settings.homeEntryOrder)
  });
}

/** 将导入备份中的 settings 安全合并到本机当前 settings 上，避免旧备份冲掉新开关或覆盖本机密钥。 */
export function mergeImportedSettings(current: Settings, incomingSettings: Partial<Settings> | undefined): Settings {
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

  const hasIncomingCheerMap = incomingSettings?.wallpaperCheerMap !== undefined;
  const hasIncomingLegacyCheer = incomingSettings?.wallpaperCheer !== undefined;
  const nextWallpaperCheerMap = hasIncomingCheerMap
    ? sanitizeWallpaperCheerMap(incomingSettings?.wallpaperCheerMap, incomingSettings?.wallpaperCheer)
    : hasIncomingLegacyCheer
      ? sanitizeWallpaperCheerMap(undefined, incomingSettings?.wallpaperCheer)
      : sanitizeWallpaperCheerMap(current.wallpaperCheerMap, current.wallpaperCheer);
  const nextLegacyCheer = hasIncomingLegacyCheer
    ? sanitizeWallpaperCheerPack(incomingSettings?.wallpaperCheer)
    : hasIncomingCheerMap
      ? null
      : sanitizeWallpaperCheerPack(current.wallpaperCheer);

  const nextWallpaperAccentMap = incomingSettings?.wallpaperAccentMap !== undefined
    ? sanitizeWallpaperAccentMap(incomingSettings.wallpaperAccentMap)
    : sanitizeWallpaperAccentMap(current.wallpaperAccentMap);

  return {
    theme: incomingSettings?.theme === undefined ? current.theme : normalizeTheme(incomingSettings.theme),
    accent: incomingSettings?.accent === undefined ? current.accent : normalizeAccentTheme(incomingSettings.accent),
    wallpaperAccentMap: nextWallpaperAccentMap,
    bgDim: incomingSettings?.bgDim === undefined ? current.bgDim : normalizeBgDim(incomingSettings.bgDim),
    glass: incomingSettings?.glass === undefined || incomingSettings?.glass === null
      ? current.glass
      : normalizeBgDim(incomingSettings.glass),
    dimMode: normalizeDimMode(incomingSettings?.dimMode, incomingSettings?.bgDim),
    glassMode: normalizeGlassMode(incomingSettings?.glassMode),
    glassEffect: incomingSettings?.glassEffect === undefined
      ? current.glassEffect
      : incomingSettings.glassEffect !== false,
    autoNext: incomingSettings?.autoNext === true,
    autoSpeak: incomingSettings?.autoSpeak === true,
    haptic: incomingSettings?.haptic !== false,
    sound: incomingSettings?.sound === undefined ? current.sound : incomingSettings.sound === true,
    correctSound: incomingSettings?.correctSound === 'triple_chime' ? 'triple_chime'
      : incomingSettings?.correctSound === 'warm_pop' ? 'warm_pop' : current.correctSound,
    wrongSound: incomingSettings?.wrongSound === 'soft_wood_tap' ? 'soft_wood_tap'
      : incomingSettings?.wrongSound === 'muted_double' ? 'muted_double' : current.wrongSound,
    direction: normalizeDirection(incomingSettings?.direction),
    cheerEnabled: incomingSettings?.cheerEnabled === undefined
      ? current.cheerEnabled
      : incomingSettings.cheerEnabled !== false,
    wallpaperCheer: nextLegacyCheer,
    wallpaperCheerMap: nextWallpaperCheerMap,
    bgmAutoSwitch: incomingSettings?.bgmAutoSwitch === undefined
      ? current.bgmAutoSwitch
      : incomingSettings.bgmAutoSwitch === true,
    bgmChillIds: incomingSettings?.bgmChillIds === undefined
      ? [...current.bgmChillIds]
      : sanitizeTrackIdList(incomingSettings.bgmChillIds),
    bgmHypeIds: incomingSettings?.bgmHypeIds === undefined
      ? [...current.bgmHypeIds]
      : sanitizeTrackIdList(incomingSettings.bgmHypeIds),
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
      : normalizeHomeEntryVisibility(incomingSettings.homeEntries),
    homeEntryOrder: incomingSettings?.homeEntryOrder === undefined
      ? normalizeHomeEntryOrder(current.homeEntryOrder)
      : normalizeHomeEntryOrder(incomingSettings.homeEntryOrder)
  };
}

/* ── 壁纸明暗缓存与壁纸图库 ── */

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
  const keys = Object.keys(map);
  if (keys.length > 12) {
    for (const key of keys.slice(0, keys.length - 12)) delete map[key];
  }
  write(STORAGE_KEYS.photoTone, map);
}

const BG_REF_PREFIX = 'wp:';
const NAME_PATTERN = /^壁纸 (\d+)$/;

/** 同一张图有稳定 ID：重复导入只更新使用时间，不会在历史里堆出一串副本（纯文本指纹，绝不含 Base64） */
export function computeWallpaperId(dataUrl: string): string {
  let hash = 2166136261;
  for (let position = 0; position < dataUrl.length; position += 1) {
    hash ^= dataUrl.charCodeAt(position);
    hash = Math.imul(hash, 16777619);
  }
  return `wp_${(hash >>> 0).toString(36)}_${dataUrl.length.toString(36)}`;
}

function wallpaperId(dataUrl: string): string {
  return computeWallpaperId(dataUrl);
}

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

function saveWallpapers(items: WallpaperItem[]): void {
  write(STORAGE_KEYS.wallpapers, items);
}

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
  const hit = readWallpapers().find((item) => item.dataUrl === dataUrl);
  if (hit) {
    write(STORAGE_KEYS.background, `${BG_REF_PREFIX}${hit.id}`);
  } else {
    write(STORAGE_KEYS.background, dataUrl);
  }
}

export function clearBackground(): void {
  try {
    remove(STORAGE_KEYS.background);
  } catch {
    write(STORAGE_KEYS.background, '');
  }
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
    // 读不出来就按 0 处理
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
  const wasCurrent = getBackground() === target.dataUrl;
  saveWallpapers(items.filter((item) => item.id !== id));
  if (wasCurrent) {
    clearBackground();
    return '';
  }
  return getBackground();
}

export function migrateWallpaperHistory(): void {
  const current = getBackground();
  if (!current || readWallpapers().some((item) => item.dataUrl === current)) return;
  const at = Date.now();
  try {
    const existing = readWallpapers();
    saveWallpapers([
      ...existing,
      { id: wallpaperId(current), name: nextWallpaperName(existing), dataUrl: current, createdAt: at, lastUsedAt: at }
    ]);
  } catch {
    // 存储已满时不能让升级流程把 App 卡在启动阶段；当前图仍在，getWallpapers() 会临时补出来
  }
}

export function purgeRemovedWallpapers(): void {
  const stored = read<unknown>(STORAGE_KEYS.wallpapers, null);
  if (Array.isArray(stored)) {
    const kept = stored.filter((item) => {
      const dataUrl = (item as Partial<WallpaperItem> | null)?.dataUrl;
      return typeof dataUrl === 'string' && isWallpaperUrl(dataUrl);
    });
    if (kept.length !== stored.length) saveWallpapers(kept as WallpaperItem[]);
  }
  const background = read<string>(STORAGE_KEYS.background, '');
  if (background && !isWallpaperUrl(background) && !background.startsWith(BG_REF_PREFIX)) clearBackground();
}
