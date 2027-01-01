import { defineStore } from 'pinia';
import {
  clearBackground,
  computeWallpaperId,
  defaultHomeEntryOrder,
  defaultHomeEntryVisibility,
  deleteWallpaper as deleteWallpaperRecord,
  getBackground,
  getSettings,
  getPhotoTone,
  getWallpapers,
  initStorage,
  normalizeHomeEntryOrder,
  normalizeHomeEntryVisibility,
  savePhotoTone,
  saveSettings,
  useWallpaper,
  useWallpaperById,
  normalizeBgDim,
  normalizeGlassMode,
  normalizeTheme,
  BG_DIM_DEFAULT,
  GLASS_DEFAULT,
  GLASS_MODE_DEFAULT,
  type BgDim,
  type DimMode,
  type GlassMode,
  type HomeEntryKey,
  type HomeEntryVisibility,
  type ThemeMode,
  type WallpaperItem
} from '@/utils/storage';
import { applySystemBars } from '@/utils/systemBars';
import {
  ACCENT_THEME_DEFAULT,
  WALLPAPER_ACCENT_THEME,
  accentThemePalette,
  applyAccentTheme,
  normalizeAccentTheme,
  type AccentPalette,
  type AccentThemeName
} from '@/utils/accentTheme';
import {
  buildWallpaperAccentTheme,
  extractWallpaperAccentFromDataUrl,
  resolveWallpaperAccent,
  sanitizeWallpaperAccentMap,
  sanitizeWallpaperAccentRecord,
  type WallpaperAccentMap,
  type WallpaperAccentRecord,
  type WallpaperAccentThemePair
} from '@/utils/wallpaperAccent';
import { setHapticEnabled, setSoundEnabled, setSoundChoice } from '@/utils/feedback';
import { DEFAULT_DIRECTION, flipDirection, type DirectionMode } from '@/utils/direction';
import {
  resolveWallpaperCheerPack,
  sanitizeWallpaperCheerMap,
  sanitizeWallpaperCheerPack,
  type CheerConfig,
  type WallpaperCheerMap,
  type WallpaperCheerPack,
  type WallpaperFaceFocus
} from '@/utils/cheer';
import {
  LANDSCAPE_UNSUPPORTED_MESSAGE,
  generateWallpaperCheerLines
} from '@/utils/wallpaperCheer';
import { useLabStore } from '@/stores/lab';
import type { BgmMood } from '@/utils/bgmMood';
import {
  AI_OUTPUT_LENGTH_PRESETS,
  DEFAULT_AI_MAX_TOKENS,
  DEFAULT_AI_OUTPUT_LENGTH,
  applyAiComplexityPreset,
  countActiveAiTools,
  defaultAiFeatures,
  detectAiComplexityPreset,
  getActiveAiToolIds,
  normalizeAiMaxTokens,
  normalizeAiOutputLength,
  normalizeWebSearchProvider,
  resolveCloudMaxTokens,
  resolveLocalPredict,
  type AiComplexityPreset,
  type AiFeatureFlags,
  type AiOutputLengthPreset,
  type AiToolId,
  type WebSearchProvider
} from '@/utils/aiComplexity';

function cloneAiFeatures(features: AiFeatureFlags): AiFeatureFlags {
  return {
    ...features,
    aiEnabledTools: { ...features.aiEnabledTools }
  };
}

function resolveActiveWallpaperMeta(
  background: string,
  wallpapers: readonly WallpaperItem[]
): { id: string; name: string } | null {
  if (!background) return null;
  const hit = wallpapers.find((item) => item.dataUrl === background);
  if (hit) return { id: hit.id, name: hit.name };
  return { id: computeWallpaperId(background), name: '当前壁纸' };
}

function systemTheme(): 'light' | 'dark' {
  // #ifdef H5
  // 原生壳在系统明暗切换时会写这个标记（WebView 的 matchMedia 不一定会跟着变）
  const native = (window as unknown as { __nativeDark?: boolean }).__nativeDark;
  if (typeof native === 'boolean') return native ? 'dark' : 'light';
  if (window.matchMedia) return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  // #endif
  try {
    return uni.getSystemInfoSync().theme === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

/**
 * 三档主题：自动跟随系统，或手动锁死浅色 / 深色。
 * 监听只绑一次，H5 用 matchMedia，原生用 uni.onThemeChange；
 * 只有「自动」档才吃系统事件，手动档下系统换了外观也不动。
 */
let themeWatcherBound = false;
function watchSystemTheme(onChange: () => void) {
  if (themeWatcherBound) return;
  themeWatcherBound = true;
  // #ifdef H5
  const media = window.matchMedia?.('(prefers-color-scheme: dark)');
  media?.addEventListener?.('change', onChange);
  // #endif
  // #ifndef H5
  (uni as unknown as { onThemeChange?: (handler: () => void) => void }).onThemeChange?.(onChange);
  // #endif
}

// [最小浓度, 最大浓度]：两端都要比旧版三档更极端
const PHOTO_ALPHA: Record<'light' | 'dark', [number, number]> = {
  light: [0.015, 0.90],
  dark: [0.04, 0.94]
};

/**
 * 滑块同时改照片遮罩和玻璃表面：
 * 左端照片几乎原色、卡片接近裸玻璃；右端照片被压暗、卡片变成实底。
 */
function alphaAt(dim: number, range: [number, number]): number {
  const ratio = normalizeBgDim(dim) / 100;
  return range[0] + (range[1] - range[0]) * ratio;
}

/** 采样缩小后的照片亮度，只用来决定玻璃上配深字还是浅字 */
const photoToneCache = new Map<string, boolean>();
let tonePending = '';
/**
 * DOM 上当前这套颜色是不是「明暗未判定」时的兜底值。
 * v3.6.6：换壁纸那一瞬间判定还没回来，applyBackground() 只能拿深色中性顶住；
 * 等判定回来时，如果只看「photoDark 变没变」就会漏掉重绘 —— 浅色壁纸判出来
 * 也是 false，和兜底时的 false 一样，于是深色兜底一直留在页面上，要等下一次
 * apply()（通常是离开设置页）才刷新。这个标记就是专门用来识别这种情况的。
 */
let toneFallback = false;
/**
 * 换壁纸的请求序号。预判明暗是异步的，用户可能连着点第二张，
 * 回来晚的那次不能把界面拽回旧壁纸。
 */
let wallpaperSeq = 0;

function detectPhotoDark(dataUrl: string): Promise<boolean> {
  return new Promise((resolve) => {
    // #ifdef H5
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 24;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) return resolve(false);
        context.drawImage(image, 0, 0, 24, 24);
        const pixels = context.getImageData(0, 0, 24, 24).data;
        let sum = 0;
        for (let index = 0; index < pixels.length; index += 4) {
          sum += (pixels[index] * 0.2126 + pixels[index + 1] * 0.7152 + pixels[index + 2] * 0.0722) / 255;
        }
        resolve(sum / (pixels.length / 4) < 0.48);
      } catch {
        resolve(false);
      }
    };
    image.onerror = () => resolve(false);
    image.src = dataUrl;
    // #endif
    // #ifndef H5
    resolve(false);
    // #endif
  });
}

/**
 * 把一张壁纸的明暗算出来并落盘。
 * 失败静默：调用方退回「深色兜底 + 判定回来补重绘」，最多是闪一下，不会没配色。
 */
async function primePhotoTone(dataUrl: string): Promise<void> {
  if (!dataUrl) return;
  if (photoToneCache.has(dataUrl)) return;
  if (getPhotoTone(dataUrl) !== undefined) return;
  try {
    const dark = await detectPhotoDark(dataUrl);
    photoToneCache.set(dataUrl, dark);
    savePhotoTone(dataUrl, dark);
  } catch {
    /* 采样失败：applyBackground() 里会走兜底 + 判定回来补重绘 */
  }
}

export const useSettingsStore = defineStore('settings', {
  state: () => ({
    mode: 'system' as ThemeMode,
    resolved: 'light' as 'light' | 'dark',
    /** 全局控件主色调：支持 12 色预设或 'wallpaper'（来自壁纸自动取色） */
    accent: ACCENT_THEME_DEFAULT as AccentThemeName,
    /** 按壁纸 ID 索引的轻量纯文本取色缓存（仅 HEX 色值，0 Base64） */
    wallpaperAccentMap: {} as WallpaperAccentMap,
    background: '',
    /** 所有曾设置的壁纸，按最近使用排序 */
    wallpapers: [] as WallpaperItem[],
    /** 当前壁纸整体偏暗时为 true，玻璃换浅色文字与深色烟熏底 */
    photoDark: false,
    /** 壁纸雾化程度 0–100 */
    bgDim: BG_DIM_DEFAULT as BgDim,
    /** 控件玻璃质感 0–100，和雾化各走一个滑块 */
    glass: GLASS_DEFAULT as BgDim,
    /** 三档预设 / 手动滑块，两种操控方式互斥高亮（两个滑块共用一个状态） */
    dimMode: 'preset' as DimMode,
    /** 控件玻璃质感：fog 雾玻璃 / liquid 液态玻璃 */
    glassMode: GLASS_MODE_DEFAULT as GlassMode,
    /** 玻璃质感总开关：关掉后全局 none backdrop-filter + 实色底，给低端机提速 */
    glassEffect: true,
    /** 答对后自动翻到下一题（学习页读取） */
    autoNext: false,
    /** 切换下一题自动朗读新单词（默认关） */
    autoSpeak: false,
    /** 触感反馈总开关 */
    haptic: true,
    /** 答题音效总开关（默认关） */
    sound: false,
    /** 答对音效：warm_pop / triple_chime */
    correctSound: 'warm_pop' as string,
    /** 答错音效：muted_double / soft_wood_tap */
    wrongSound: 'muted_double' as string,
    /** 背诵方向：en2zh / zh2en / random（学习页与测验页的三档拨杆） */
    direction: DEFAULT_DIRECTION as DirectionMode,
    /** 学习应援浮层开关（默认开） */
    cheerEnabled: true,
    /** 按壁纸 ID 索引的多份壁纸专属应援台词库（纯文本轻量字典，0 Base64） */
    wallpaperCheerMap: {} as WallpaperCheerMap,
    /** 壁纸识图进行中（仅内存态，不落盘） */
    wallpaperCheerGenerating: false,
    /** 壁纸识图错误提示（仅内存态，不落盘） */
    wallpaperCheerError: '',
    /** 最近一次被判定为纯风景/无人物拒识的壁纸 ID（仅内存态，不落盘） */
    wallpaperCheerLandscapeRejectedId: '',
    /** 是否按学习模式自动切换 BGM（默认关闭） */
    bgmAutoSwitch: false,
    /** 舒缓曲库（曲目 ID 列表） */
    bgmChillIds: [] as string[],
    /** 燃曲曲库（曲目 ID 列表） */
    bgmHypeIds: [] as string[],
    /** 实验性功能总开关：控制底部功能栏与设置里的实验选项是否出现 */
    experimental: false,
    /** AI 全局悬浮球开关 */
    aiOrbEnabled: true,
    /** AI 能力复杂度预设：lite / standard / pro / custom */
    aiComplexityPreset: 'standard' as AiComplexityPreset,
    /** AI 细粒度能力开关与可卸载工具箱 */
    aiFeatures: defaultAiFeatures() as AiFeatureFlags,
    /** AI 输出长度档位：concise / standard / long / custom */
    aiOutputLength: DEFAULT_AI_OUTPUT_LENGTH as AiOutputLengthPreset,
    /** AI 输出上限 token（512..65536） */
    aiMaxTokens: DEFAULT_AI_MAX_TOKENS as number,
    /** 联网查设总开关 */
    webSearchEnabled: false,
    /** 联网查设服务商 */
    webSearchProvider: 'tavily' as WebSearchProvider,
    /** 自定义联网查设端点 */
    webSearchEndpoint: '',
    /** 联网查设 API Key（仅存本机） */
    webSearchKey: '',
    /** 主界面「今日学习」功能条目显示开关 */
    homeEntries: defaultHomeEntryVisibility() as HomeEntryVisibility,
    /** 主界面「今日学习」功能条目排列顺序 */
    homeEntryOrder: defaultHomeEntryOrder() as HomeEntryKey[]
  }),
  getters: {
    /** 全局 AI 悬浮球实际生效态：实验室关闭时强制隐藏，避免新用户未开实验室就弹出悬浮球 */
    aiOrbEffectiveEnabled(state): boolean {
      return state.experimental === true && state.aiOrbEnabled === true;
    },
    activeAiToolIds(state): AiToolId[] {
      return getActiveAiToolIds(state.aiFeatures);
    },
    activeAiToolCount(state): number {
      return countActiveAiTools(state.aiFeatures);
    },
    resolvedCloudMaxTokens(state): (scene?: 'chat' | 'helper' | 'orb' | 'exam') => number {
      return (scene?: 'chat' | 'helper' | 'orb' | 'exam') =>
        resolveCloudMaxTokens(state.aiOutputLength, state.aiMaxTokens, scene);
    },
    resolvedLocalPredict(state): number {
      return resolveLocalPredict(state.aiOutputLength, state.aiMaxTokens);
    },
    currentWallpaperMeta(state): { id: string; name: string } | null {
      return resolveActiveWallpaperMeta(state.background, state.wallpapers);
    },
    /** 当前激活壁纸对应的离线提取色值记录（0 Base64） */
    currentWallpaperAccent(state): WallpaperAccentRecord | null {
      const meta = resolveActiveWallpaperMeta(state.background, state.wallpapers);
      return resolveWallpaperAccent(state.wallpaperAccentMap, meta?.id);
    },
    /** 当前壁纸经过浅/暗双模式对比度校准后的完整配色对 */
    activeWallpaperAccentTheme(state): WallpaperAccentThemePair | null {
      if (!state.background) return null;
      const meta = resolveActiveWallpaperMeta(state.background, state.wallpapers);
      const record = resolveWallpaperAccent(state.wallpaperAccentMap, meta?.id);
      return record ? buildWallpaperAccentTheme(record) : null;
    },
    /** 当前实际生效的控件主色调色板（同步兼容 12 预设与「来自壁纸」动态取色） */
    activeAccentPalette(state): AccentPalette {
      if (state.accent === WALLPAPER_ACCENT_THEME) {
        if (state.background) {
          const meta = resolveActiveWallpaperMeta(state.background, state.wallpapers);
          const record = resolveWallpaperAccent(state.wallpaperAccentMap, meta?.id);
          if (record) {
            return buildWallpaperAccentTheme(record)[state.resolved];
          }
        }
        return accentThemePalette(ACCENT_THEME_DEFAULT, state.resolved);
      }
      return accentThemePalette(state.accent, state.resolved);
    },
    /** 当前激活壁纸的脸部焦点坐标（缺省为 null，UI 回退 50% 50%） */
    currentWallpaperFaceFocus(state): WallpaperFaceFocus | null {
      const meta = resolveActiveWallpaperMeta(state.background, state.wallpapers);
      return resolveWallpaperCheerPack(state.wallpaperCheerMap, meta?.id)?.faceFocus ?? null;
    },
    /** 当前激活壁纸对应的专属应援词库（切换历史壁纸自动跟随，未生成过的壁纸返回 null） */
    wallpaperCheer(state): WallpaperCheerPack | null {
      const meta = resolveActiveWallpaperMeta(state.background, state.wallpapers);
      return resolveWallpaperCheerPack(state.wallpaperCheerMap, meta?.id);
    },
    /** 本机已缓存专属应援词库的壁纸总张数 */
    cachedWallpaperCheerCount(state): number {
      return Object.keys(state.wallpaperCheerMap).length;
    },
    cheerConfig(state): CheerConfig {
      const meta = resolveActiveWallpaperMeta(state.background, state.wallpapers);
      return {
        cheerEnabled: state.cheerEnabled,
        wallpaperCheer: resolveWallpaperCheerPack(state.wallpaperCheerMap, meta?.id)
      };
    }
  },
  actions: {
    init() {
      initStorage();
      const saved = getSettings();
      this.mode = saved.theme;
      this.accent = saved.accent;
      this.wallpaperAccentMap = sanitizeWallpaperAccentMap(saved.wallpaperAccentMap);
      this.bgDim = saved.bgDim;
      this.glass = saved.glass;
      this.dimMode = saved.dimMode;
      this.glassMode = saved.glassMode;
      this.glassEffect = saved.glassEffect;
      this.autoNext = saved.autoNext;
      this.autoSpeak = saved.autoSpeak;
      this.haptic = saved.haptic;
      this.sound = saved.sound;
      this.correctSound = saved.correctSound;
      this.wrongSound = saved.wrongSound;
      this.direction = saved.direction;
      this.cheerEnabled = saved.cheerEnabled;
      this.wallpaperCheerMap = sanitizeWallpaperCheerMap(saved.wallpaperCheerMap, saved.wallpaperCheer);
      this.wallpaperCheerError = '';
      this.wallpaperCheerLandscapeRejectedId = '';
      this.bgmAutoSwitch = saved.bgmAutoSwitch === true;
      this.bgmChillIds = [...saved.bgmChillIds];
      this.bgmHypeIds = [...saved.bgmHypeIds];
      this.experimental = saved.experimental === true;
      this.aiOrbEnabled = saved.aiOrbEnabled !== false;
      this.aiComplexityPreset = saved.aiComplexityPreset;
      this.aiFeatures = cloneAiFeatures(saved.aiFeatures);
      this.aiOutputLength = saved.aiOutputLength;
      this.aiMaxTokens = saved.aiMaxTokens;
      this.webSearchEnabled = saved.webSearchEnabled === true;
      this.webSearchProvider = saved.webSearchProvider;
      this.webSearchEndpoint = saved.webSearchEndpoint;
      this.webSearchKey = saved.webSearchKey;
      this.homeEntries = normalizeHomeEntryVisibility(saved.homeEntries);
      this.homeEntryOrder = normalizeHomeEntryOrder(saved.homeEntryOrder);
      setHapticEnabled(this.haptic);
      setSoundEnabled(this.sound);
      setSoundChoice('correct', this.correctSound);
      setSoundChoice('wrong', this.wrongSound);
      this.background = getBackground();
      this.wallpapers = getWallpapers();
      watchSystemTheme(() => {
        if (this.mode === 'system') this.apply();
      });
      // #ifdef H5
      // 原生壳切换系统外观时会派发这个事件，拿到 uiMode 后重新套一次色
      window.addEventListener('native-theme-change', () => {
        if (this.mode === 'system') this.apply();
      });
      // #endif
      this.apply();
      if (this.background && !this.currentWallpaperAccent) {
        void this.ensureCurrentWallpaperAccent();
      }
    },
    /** 三个设置项一起落盘，避免某个入口漏写字段 */
    persist() {
      saveSettings({
        theme: this.mode,
        accent: this.accent,
        wallpaperAccentMap: sanitizeWallpaperAccentMap(this.wallpaperAccentMap),
        bgDim: this.bgDim,
        glass: this.glass,
        dimMode: this.dimMode,
        glassMode: this.glassMode,
        glassEffect: this.glassEffect,
        autoNext: this.autoNext,
        autoSpeak: this.autoSpeak,
        haptic: this.haptic,
        sound: this.sound,
        correctSound: this.correctSound,
        wrongSound: this.wrongSound,
        direction: this.direction,
        cheerEnabled: this.cheerEnabled,
        wallpaperCheer: sanitizeWallpaperCheerPack(this.wallpaperCheer),
        wallpaperCheerMap: sanitizeWallpaperCheerMap(this.wallpaperCheerMap),
        bgmAutoSwitch: this.bgmAutoSwitch,
        bgmChillIds: [...this.bgmChillIds],
        bgmHypeIds: [...this.bgmHypeIds],
        experimental: this.experimental,
        aiOrbEnabled: this.aiOrbEnabled,
        aiComplexityPreset: this.aiComplexityPreset,
        aiFeatures: cloneAiFeatures(this.aiFeatures),
        aiOutputLength: this.aiOutputLength,
        aiMaxTokens: this.aiMaxTokens,
        webSearchEnabled: this.webSearchEnabled,
        webSearchProvider: this.webSearchProvider,
        webSearchEndpoint: this.webSearchEndpoint,
        webSearchKey: this.webSearchKey,
        homeEntries: normalizeHomeEntryVisibility(this.homeEntries),
        homeEntryOrder: normalizeHomeEntryOrder(this.homeEntryOrder)
      });
    },
    applyAccent() {
      // #ifdef H5
      const custom = this.accent === WALLPAPER_ACCENT_THEME && this.background
        ? this.activeWallpaperAccentTheme?.[this.resolved] ?? null
        : null;
      applyAccentTheme(this.accent, this.resolved, undefined, custom);
      // #endif
    },
    apply() {
      // resolved 才是真正生效的那一档：自动档问系统，手动档直接用选中的值
      this.resolved = this.mode === 'system' ? systemTheme() : this.mode;
      // #ifdef H5
      document.documentElement.dataset.theme = this.resolved;
      document.documentElement.style.colorScheme = this.resolved;
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', this.resolved === 'dark' ? '#0E1520' : '#E8EEF7');
      // #endif
      this.applyAccent();
      this.applyGlass();
      this.applyBackground();
      applySystemBars(this.resolved);
    },
    /**
     * 玻璃质感：两种模式共用同一根透明度滑块，只在「厚薄」上分岔——
     * 雾玻璃越往后越糊、越实；液态玻璃始终薄透，靠更高的饱和与亮度做出玻璃感。
     */
    applyGlass() {
      // #ifdef H5
      const root = document.documentElement;
      // 玻璃总开关：关掉后给根节点挂标记，具体「关模糊 + 换实色」由 App.vue 的
      // html.glass-off 规则统一处理。用根节点 class 是因为 backdrop-filter 散落在
      // 各页面组件里，逐个改不现实；一个 class 全局兜住最稳。
      root.classList.toggle('glass-off', !this.glassEffect);
      const liquid = this.glassMode === 'liquid';
      const ratio = normalizeBgDim(this.glass) / 100;
      root.classList.toggle('glass-liquid', liquid);
      root.classList.toggle('glass-fog', !liquid);
      const blur = liquid ? 3 + ratio * 7 : 13 + ratio * 17;
      root.style.setProperty('--glass-blur', `${blur.toFixed(1)}px`);
      // 题卡比小控件再糊一点，同一个变量乘 1.8，两种质感都能跟着滑块走
      root.style.setProperty('--glass-blur-strong', `${(blur * 1.8).toFixed(1)}px`);
      root.style.setProperty('--glass-sat', `${Math.round(liquid ? 240 + ratio * 40 : 180 + ratio * 40)}%`);
      root.style.setProperty('--glass-bright', `${(liquid ? 106 + ratio * 4 : 100).toFixed(0)}%`);
      // #endif
    },
    /** 手动切档：立刻套色并落盘，下次启动还是这一档 */
    setThemeMode(mode: ThemeMode) {
      this.mode = normalizeTheme(mode);
      this.persist();
      this.apply();
    },
    /** 切换整套控件渐变并落盘；选中「来自壁纸」时按需触发离线取色并立即刷新全站控件色 */
    setAccentTheme(name: AccentThemeName) {
      this.accent = normalizeAccentTheme(name);
      this.persist();
      this.apply();
      if (this.accent === WALLPAPER_ACCENT_THEME && this.background && !this.currentWallpaperAccent) {
        void this.ensureCurrentWallpaperAccent();
      }
    },
    /** 写入指定壁纸的离线提取色值（纯 HEX，0 Base64），若正使用该壁纸且为「来自壁纸」模式则立即生效 */
    setWallpaperAccentRecord(wallpaperId: string, record: WallpaperAccentRecord | null) {
      const id = typeof wallpaperId === 'string' ? wallpaperId.trim() : '';
      if (!id || /^data:/i.test(id)) return;
      const clean = sanitizeWallpaperAccentRecord(record);
      if (!clean) {
        if (Object.prototype.hasOwnProperty.call(this.wallpaperAccentMap, id)) {
          const nextMap = { ...this.wallpaperAccentMap };
          delete nextMap[id];
          this.wallpaperAccentMap = nextMap;
          this.persist();
        }
        if (this.accent === WALLPAPER_ACCENT_THEME) this.applyAccent();
        return;
      }
      this.wallpaperAccentMap = sanitizeWallpaperAccentMap({
        ...this.wallpaperAccentMap,
        [id]: clean
      });
      this.persist();
      if (this.accent === WALLPAPER_ACCENT_THEME && this.currentWallpaperMeta?.id === id) {
        this.applyAccent();
      }
    },
    /** 预计算并缓存指定壁纸的离线主色（已缓存则 0 开销命中） */
    async primeWallpaperAccentForUrl(
      dataUrl: string,
      wallpaperId?: string
    ): Promise<WallpaperAccentRecord | null> {
      if (!dataUrl) return null;
      const id = (typeof wallpaperId === 'string' && wallpaperId.trim()) || computeWallpaperId(dataUrl);
      const cached = resolveWallpaperAccent(this.wallpaperAccentMap, id);
      if (cached) return cached;
      try {
        const extracted = await extractWallpaperAccentFromDataUrl(dataUrl);
        if (!extracted) return null;
        this.wallpaperAccentMap = sanitizeWallpaperAccentMap({
          ...this.wallpaperAccentMap,
          [id]: extracted
        });
        this.persist();
        return extracted;
      } catch {
        return null;
      }
    },
    /** 确保当前自定义壁纸已有离线提取主色（用于设置页预览或升级后的存量壁纸自动补全） */
    async ensureCurrentWallpaperAccent(): Promise<WallpaperAccentRecord | null> {
      const bg = this.background;
      const meta = this.currentWallpaperMeta;
      if (!bg || !meta) return null;
      const cached = resolveWallpaperAccent(this.wallpaperAccentMap, meta.id);
      if (cached) return cached;
      const extracted = await this.primeWallpaperAccentForUrl(bg, meta.id);
      if (extracted && this.currentWallpaperMeta?.id === meta.id && this.accent === WALLPAPER_ACCENT_THEME) {
        this.applyAccent();
      }
      return extracted;
    },
    /** 从后台回来时补一次：自动档下系统在后台换了明暗，WebView 不一定收到 change */
    refreshTheme() {
      if (this.mode !== 'system') return;
      if (systemTheme() !== this.resolved) this.apply();
    },
    syncPhotoTone(dataUrl: string) {
      // #ifdef H5
      const root = document.documentElement;
      const cached = photoToneCache.get(dataUrl);
      if (cached !== undefined) {
        this.photoDark = cached;
        root.classList.toggle('photo-dark', cached);
        root.classList.toggle('photo-light', !cached);
        return;
      }
      // v3.5.2：冷启动优先同步读落盘判定，首帧就套对配色，不必等图片解码采样。
      // 这样「划掉后台后重进」不会再出现「先白后深」的一帧发白闪烁。
      const persisted = getPhotoTone(dataUrl);
      if (persisted !== undefined) {
        photoToneCache.set(dataUrl, persisted);
        this.photoDark = persisted;
        root.classList.toggle('photo-dark', persisted);
        root.classList.toggle('photo-light', !persisted);
        return;
      }
      if (tonePending === dataUrl) return;
      tonePending = dataUrl;
      void detectPhotoDark(dataUrl).then((dark) => {
        photoToneCache.set(dataUrl, dark);
        savePhotoTone(dataUrl, dark);
        if (this.background !== dataUrl) return;
        tonePending = '';
        // 值没变也要重绘的情况：上一帧写进 DOM 的是「未判定」的兜底深色，
        // 现在知道了真实明暗（哪怕是浅色），配色得跟着落到真值上
        const changed = dark !== this.photoDark || toneFallback;
        this.photoDark = dark;
        root.classList.toggle('photo-dark', dark);
        root.classList.toggle('photo-light', !dark);
        // 判定没变（且当前不是兜底色）就别重绘，省掉一次无谓的全屏刷新
        if (changed) this.applyBackground();
      });
      // #endif
    },
    applyBackground() {
      // #ifdef H5
      const root = document.documentElement;
      if (!this.background) {
        this.photoDark = false;
        toneFallback = false;
        root.classList.remove('has-photo', 'photo-dark', 'photo-light');
        root.style.removeProperty('--bg-photo');
        root.style.removeProperty('--photo-a');
        root.style.removeProperty('--photo-b');
        root.style.removeProperty('--surface');
        root.style.removeProperty('--surface-strong');
        root.style.removeProperty('--surface-soft');
        root.style.removeProperty('--dialog-fill');
        root.style.removeProperty('--dialog-fill-2');
        return;
      }
      this.syncPhotoTone(this.background);
      const dark = this.resolved === 'dark';
      // 两个滑块各管一半：雾化只压照片，玻璃只改控件表面
      const alpha = alphaAt(this.bgDim, PHOTO_ALPHA[dark ? 'dark' : 'light']);
      // v3.5.2：明暗判定还没就绪（换新壁纸 / 刚升级还没缓存）时，首帧用深色中性顶住，
      // 绝不先铺一层白雾再切深色 —— 那正是「整个壁纸发白闪一下」的样子。
      const toneKnown = photoToneCache.has(this.background);
      // 记下这一帧用的是不是兜底色：异步判定回来时靠它决定要不要补一次重绘
      toneFallback = !toneKnown;
      const tint = dark || this.photoDark
        ? '10, 17, 27'
        : toneKnown ? '248, 251, 255' : '18, 28, 42';
      const ratio = normalizeBgDim(this.glass) / 100;
      // 液态玻璃整体更透：同一个滑块刻度下，表面比雾玻璃低一档，照片能透上来
      const liquid = this.glassMode === 'liquid';
      // 玻璃表面跟着滑：左端接近裸玻璃，右端接近实底；深色照片换烟熏底，浅字才立得住
      const surface = this.photoDark
        ? (liquid ? 0.20 + ratio * 0.44 : 0.34 + ratio * 0.50)
        : dark
          ? (liquid ? 0.12 + ratio * 0.56 : 0.22 + ratio * 0.64)
          : (liquid ? 0.10 + ratio * 0.56 : 0.18 + ratio * 0.64);
      const strong = this.photoDark
        ? (liquid ? 0.40 + ratio * 0.40 : 0.58 + ratio * 0.38)
        : dark
          ? (liquid ? 0.28 + ratio * 0.52 : 0.42 + ratio * 0.54)
          : (liquid ? 0.24 + ratio * 0.56 : 0.38 + ratio * 0.58);
      const soft = this.photoDark
        ? (liquid ? 0.12 + ratio * 0.24 : 0.22 + ratio * 0.28)
        : dark
          ? (liquid ? 0.04 + ratio * 0.30 : 0.10 + ratio * 0.36)
          : (liquid ? 0.03 + ratio * 0.30 : 0.08 + ratio * 0.36);
      const surfaceTint = dark || this.photoDark
        ? '16, 27, 43'
        : toneKnown ? '255, 255, 255' : '26, 38, 54';
      root.style.setProperty('--bg-photo', `url("${this.background}")`);
      root.style.setProperty('--photo-a', `rgba(${tint}, ${alpha})`);
      root.style.setProperty('--photo-b', `rgba(${tint}, ${Math.min(alpha + 0.12, 0.97)})`);
      root.style.setProperty('--surface', `rgba(${surfaceTint}, ${surface})`);
      root.style.setProperty('--surface-strong', `rgba(${surfaceTint}, ${strong})`);
      root.style.setProperty('--surface-soft', `rgba(${surfaceTint}, ${soft})`);
      // 底栏与弹窗用 dialog-fill 当实底：深色照片上必须跟着换成烟熏玻璃，
      // 否则浅色主题 + 深色壁纸会出现「白底 + 浅字」整块看不清
      root.style.setProperty('--dialog-fill', `rgba(${surfaceTint}, ${strong})`);
      root.style.setProperty('--dialog-fill-2', `rgba(${surfaceTint}, ${surface})`);
      root.classList.add('has-photo');
      // #endif
    },
    setBackground(dataUrl: string) {
      wallpaperSeq += 1;
      this.wallpapers = useWallpaper(dataUrl);
      this.background = dataUrl;
      this.wallpaperCheerLandscapeRejectedId = '';
      this.applyBackground();
      this.applyAccent();
      void this.ensureCurrentWallpaperAccent();
    },
    /**
     * 换一张新导入的壁纸。
     * 先把明暗与离线主色并行算完再落盘，applyBackground() 与 applyAccent() 第一次拿到的就是真值 ——
     * 否则「未知 → 深色兜底 → 判定回来再改浅」会在换图那一下闪一道深色。
     * 图片刚压缩过，解码结果还在内存里，这一步通常只有几十毫秒。
     */
    async setBackgroundWarm(dataUrl: string) {
      const seq = ++wallpaperSeq;
      const prevBg = this.background;
      const nextId = computeWallpaperId(dataUrl);
      await Promise.all([
        primePhotoTone(dataUrl),
        this.primeWallpaperAccentForUrl(dataUrl, nextId)
      ]);
      // 期间又换了别的：这次结果作废，别把界面拽回上一张
      if (seq !== wallpaperSeq) return;
      this.wallpapers = useWallpaper(dataUrl);
      this.background = dataUrl;
      this.applyBackground();
      this.applyAccent();
      if (dataUrl !== prevBg) {
        this.wallpaperCheerError = '';
        this.wallpaperCheerLandscapeRejectedId = '';
      }
    },
    async selectWallpaper(id: string) {
      const seq = ++wallpaperSeq;
      const prevBg = this.background;
      const dataUrl = useWallpaperById(id);
      this.wallpapers = getWallpapers();
      // 切过的历史壁纸基本都有落盘判定与取色缓存，这里通常是空操作；
      // 只有换机迁移来的存档才会真的等一次本地离屏采样
      await Promise.all([
        primePhotoTone(dataUrl),
        this.primeWallpaperAccentForUrl(dataUrl, id)
      ]);
      if (seq !== wallpaperSeq) return;
      this.background = dataUrl;
      this.applyBackground();
      this.applyAccent();
      if (dataUrl !== prevBg) {
        this.wallpaperCheerError = '';
        this.wallpaperCheerLandscapeRejectedId = '';
      }
    },
    removeBackground() {
      wallpaperSeq += 1;
      clearBackground();
      this.background = '';
      this.wallpaperCheerError = '';
      this.wallpaperCheerLandscapeRejectedId = '';
      this.applyBackground();
      this.applyAccent();
    },
    async deleteWallpaper(id: string) {
      const seq = ++wallpaperSeq;
      const dataUrl = deleteWallpaperRecord(id);
      this.wallpapers = getWallpapers();
      // 删除历史壁纸时同步清理该壁纸对应的专属应援词库与离线取色缓存，绝不影响其他壁纸缓存
      let cacheChanged = false;
      if (id && Object.prototype.hasOwnProperty.call(this.wallpaperCheerMap, id)) {
        const nextMap = { ...this.wallpaperCheerMap };
        delete nextMap[id];
        this.wallpaperCheerMap = nextMap;
        cacheChanged = true;
      }
      if (id && Object.prototype.hasOwnProperty.call(this.wallpaperAccentMap, id)) {
        const nextAccentMap = { ...this.wallpaperAccentMap };
        delete nextAccentMap[id];
        this.wallpaperAccentMap = nextAccentMap;
        cacheChanged = true;
      }
      if (cacheChanged) {
        this.persist();
      }
      // 删掉的若是当前背景，会顺位切到另一张；同样先把明暗与取色备好再套
      const nextMeta = resolveActiveWallpaperMeta(dataUrl, this.wallpapers);
      await Promise.all([
        primePhotoTone(dataUrl),
        dataUrl ? this.primeWallpaperAccentForUrl(dataUrl, nextMeta?.id) : Promise.resolve(null)
      ]);
      if (seq !== wallpaperSeq) return;
      this.background = dataUrl;
      this.wallpaperCheerError = '';
      this.wallpaperCheerLandscapeRejectedId = '';
      this.applyBackground();
      this.applyAccent();
    },
    /** 一键整理历史壁纸后，重新读一遍落盘结果（当前背景可能是 id 引用） */
    async refreshWallpapers() {
      const seq = ++wallpaperSeq;
      const dataUrl = getBackground();
      this.wallpapers = getWallpapers();
      // 压缩会给每张图重新编码，dataUrl 全变、判定缓存全部失效：
      // 不先补算就会整套界面按「未知」铺一帧深色
      const nextMeta = resolveActiveWallpaperMeta(dataUrl, this.wallpapers);
      await Promise.all([
        primePhotoTone(dataUrl),
        dataUrl ? this.primeWallpaperAccentForUrl(dataUrl, nextMeta?.id) : Promise.resolve(null)
      ]);
      if (seq !== wallpaperSeq) return;
      this.background = dataUrl;
      this.applyBackground();
      this.applyAccent();
    },
    /**
     * mode 默认 custom：只要动了滑块就接管操控权，三档按钮随之置灰。
     * 点三档预设请走 setDimPreset()，不要直接调这里。
     */
    setBgDim(dim: BgDim, save = true, mode: DimMode = 'custom') {
      this.bgDim = normalizeBgDim(dim);
      this.dimMode = mode;
      if (save) this.persist();
      this.applyBackground();
    },
    /** 控件玻璃质感滑块 */
    setGlass(value: BgDim, save = true, mode: DimMode = 'custom') {
      this.glass = normalizeBgDim(value);
      this.dimMode = mode;
      if (save) this.persist();
      this.applyGlass();
      this.applyBackground();
    },
    /** 雾玻璃 / 液态玻璃：只换表面质感，不动透明度刻度 */
    setGlassMode(mode: GlassMode) {
      this.glassMode = normalizeGlassMode(mode);
      this.persist();
      this.applyGlass();
      this.applyBackground();
    },
    /** 玻璃质感总开关：关掉后全局去模糊 + 实色底，低端机省去每帧背景重采样 */
    setGlassEffect(on: boolean) {
      this.glassEffect = on === true;
      this.persist();
      this.applyGlass();
    },
    /** 点三档之一：两个滑块一起停在对应刻度，但仍置灰待用户继续微调 */
    setDimPreset(dim: BgDim) {
      this.bgDim = normalizeBgDim(dim);
      this.glass = normalizeBgDim(dim);
      this.dimMode = 'preset';
      this.persist();
      this.applyGlass();
      this.applyBackground();
    },
    /** 手指刚碰到滑轨就切到手动模式，哪怕只是点了一下没拖动 */
    takeOverDim() {
      if (this.dimMode === 'custom') return;
      this.dimMode = 'custom';
      this.persist();
    },
    setHaptic(on: boolean) {
      this.haptic = on;
      setHapticEnabled(on);
      this.persist();
    },
    setSound(on: boolean) {
      this.sound = on;
      setSoundEnabled(on);
      this.persist();
    },
    setCorrectSound(name: string) {
      this.correctSound = name;
      setSoundChoice('correct', name);
      this.persist();
    },
    setWrongSound(name: string) {
      this.wrongSound = name;
      setSoundChoice('wrong', name);
      this.persist();
    },
    setAutoNext(on: boolean) {
      this.autoNext = on;
      this.persist();
    },
    setAutoSpeak(on: boolean) {
      this.autoSpeak = on === true;
      this.persist();
    },
    setDirection(direction: DirectionMode) {
      this.direction = direction;
      this.persist();
    },
    setCheerEnabled(on: boolean) {
      this.cheerEnabled = on === true;
      this.persist();
    },
    setWallpaperCheer(pack: WallpaperCheerPack | null, wallpaperId?: string) {
      const explicitId = typeof wallpaperId === 'string' && !/^data:/i.test(wallpaperId.trim())
        ? wallpaperId.trim()
        : '';
      const activeId = this.currentWallpaperMeta?.id ?? '';
      if (!pack) {
        this.clearWallpaperCheer(explicitId || activeId);
        return;
      }
      const clean = sanitizeWallpaperCheerPack(pack);
      if (!clean) {
        this.clearWallpaperCheer(explicitId || activeId);
        return;
      }
      const targetId = explicitId
        || (clean.wallpaperId && clean.wallpaperId !== 'wp_custom' ? clean.wallpaperId : '')
        || activeId
        || clean.wallpaperId;
      this.wallpaperCheerMap = sanitizeWallpaperCheerMap({
        ...this.wallpaperCheerMap,
        [targetId]: { ...clean, wallpaperId: targetId }
      });
      this.persist();
    },
    removeWallpaperCheerLine(lineId: string, wallpaperId?: string) {
      const targetId = (typeof wallpaperId === 'string' && wallpaperId.trim()) || this.currentWallpaperMeta?.id || '';
      const activePack = targetId ? this.wallpaperCheerMap[targetId] : null;
      if (!targetId || !activePack) return;
      const target = String(lineId ?? '').trim();
      if (!target) return;
      const remaining = activePack.lines.filter((item) => item.id !== target);
      if (remaining.length > 0) {
        const updated = sanitizeWallpaperCheerPack({ ...activePack, wallpaperId: targetId, lines: remaining });
        if (updated) {
          this.wallpaperCheerMap = {
            ...this.wallpaperCheerMap,
            [targetId]: updated
          };
        } else {
          const nextMap = { ...this.wallpaperCheerMap };
          delete nextMap[targetId];
          this.wallpaperCheerMap = nextMap;
        }
      } else {
        const nextMap = { ...this.wallpaperCheerMap };
        delete nextMap[targetId];
        this.wallpaperCheerMap = nextMap;
      }
      this.persist();
    },
    clearWallpaperCheer(wallpaperId?: string) {
      const targetId = (typeof wallpaperId === 'string' && wallpaperId.trim()) || this.currentWallpaperMeta?.id || '';
      if (targetId && Object.prototype.hasOwnProperty.call(this.wallpaperCheerMap, targetId)) {
        const nextMap = { ...this.wallpaperCheerMap };
        delete nextMap[targetId];
        this.wallpaperCheerMap = nextMap;
        this.persist();
      }
      if (!targetId || this.wallpaperCheerLandscapeRejectedId === targetId) {
        this.wallpaperCheerLandscapeRejectedId = '';
      }
      this.wallpaperCheerError = '';
    },
    /** 仅由用户显式点击触发的 1 次多模态壁纸识图 / 手动指定角色生成，绝不静默调用，失败或风景拒识时绝不覆盖其他壁纸词库 */
    async generateWallpaperCheerFromCurrent(options?: {
      manualCharacterName?: string;
    }): Promise<{
      ok: boolean;
      rejectedAsLandscape?: boolean;
      error?: string;
      count?: number;
      personaName?: string;
      faceFocus?: WallpaperFaceFocus | null;
    }> {
      if (this.wallpaperCheerGenerating) {
        return { ok: false, error: '正在识图定制中，请稍候片刻…' };
      }
      const meta = this.currentWallpaperMeta;
      if (!this.background || !meta) {
        const error = '当前还没有启用自定义壁纸，请先在「外观 → 自定义背景」导入或选择一张壁纸。';
        this.wallpaperCheerError = error;
        return { ok: false, error };
      }

      const manualName = typeof options?.manualCharacterName === 'string'
        ? options.manualCharacterName.trim()
        : '';

      const lab = useLabStore();
      lab.init();

      this.wallpaperCheerGenerating = true;
      this.wallpaperCheerError = '';
      if (this.wallpaperCheerLandscapeRejectedId === meta.id) {
        this.wallpaperCheerLandscapeRejectedId = '';
      }

      try {
        const existingFocus = this.wallpaperCheerMap[meta.id]?.faceFocus ?? null;
        const result = await generateWallpaperCheerLines({
          wallpaperDataUrl: this.background,
          wallpaperId: meta.id,
          wallpaperName: meta.name,
          aiConfig: lab.ai,
          manualCharacterName: manualName || undefined,
          fallbackFaceFocus: manualName ? existingFocus : null,
          webSearchConfig: {
            networkEnabled: lab.ai.network === true,
            webSearchEnabled: this.webSearchEnabled === true,
            provider: this.webSearchProvider,
            apiKey: this.webSearchKey,
            endpoint: this.webSearchEndpoint
          }
        });
        if (result.rejectedAsLandscape) {
          this.wallpaperCheerLandscapeRejectedId = meta.id;
          this.wallpaperCheerError = '';
          return {
            ok: false,
            rejectedAsLandscape: true,
            error: result.error || LANDSCAPE_UNSUPPORTED_MESSAGE
          };
        }
        if (!result.ok || !result.pack) {
          const errMsg = result.error || '壁纸识图失败，原有应援词库未受影响。';
          this.wallpaperCheerError = errMsg;
          return { ok: false, error: errMsg };
        }
        const savedPack = sanitizeWallpaperCheerPack({ ...result.pack, wallpaperId: meta.id });
        if (!savedPack) {
          const errMsg = '专属应援台词清洗后为空，原有词库未受影响。';
          this.wallpaperCheerError = errMsg;
          return { ok: false, error: errMsg };
        }
        this.wallpaperCheerLandscapeRejectedId = '';
        this.wallpaperCheerMap = sanitizeWallpaperCheerMap({
          ...this.wallpaperCheerMap,
          [meta.id]: savedPack
        });
        this.persist();
        return {
          ok: true,
          count: savedPack.lines.length,
          personaName: savedPack.personaName,
          faceFocus: savedPack.faceFocus ?? null
        };
      } catch (err) {
        const errMsg = (err as Error)?.message || '壁纸识图出现异常，原有应援词库未受影响。';
        this.wallpaperCheerError = errMsg;
        return { ok: false, error: errMsg };
      } finally {
        this.wallpaperCheerGenerating = false;
      }
    },
    setBgmAutoSwitch(on: boolean) {
      this.bgmAutoSwitch = on === true;
      this.persist();
    },
    toggleTrackMood(trackId: string, mood: BgmMood) {
      const cleanId = typeof trackId === 'string' ? trackId.trim() : '';
      if (!cleanId) return;
      if (mood === 'chill') {
        this.bgmChillIds = this.bgmChillIds.includes(cleanId)
          ? this.bgmChillIds.filter((id) => id !== cleanId)
          : [...this.bgmChillIds, cleanId];
      } else {
        this.bgmHypeIds = this.bgmHypeIds.includes(cleanId)
          ? this.bgmHypeIds.filter((id) => id !== cleanId)
          : [...this.bgmHypeIds, cleanId];
      }
      this.persist();
    },
    pruneBgmMoodIds(validTrackIds: ReadonlySet<string>) {
      const nextChill = this.bgmChillIds.filter((id) => validTrackIds.has(id));
      const nextHype = this.bgmHypeIds.filter((id) => validTrackIds.has(id));
      if (nextChill.length === this.bgmChillIds.length && nextHype.length === this.bgmHypeIds.length) {
        return;
      }
      this.bgmChillIds = nextChill;
      this.bgmHypeIds = nextHype;
      this.persist();
    },
    /** 实验性功能：关掉时不做任何清理，AI 配置与曲库原样留着，下次打开还在 */
    setExperimental(on: boolean) {
      this.experimental = on === true;
      this.persist();
    },
    setAiOrbEnabled(on: boolean) {
      this.aiOrbEnabled = on === true;
      this.persist();
    },
    setAiComplexityPreset(preset: 'lite' | 'standard' | 'pro') {
      this.aiFeatures = applyAiComplexityPreset(preset);
      this.aiComplexityPreset = detectAiComplexityPreset(this.aiFeatures);
      this.persist();
    },
    setAiFeature<K extends keyof Omit<AiFeatureFlags, 'aiEnabledTools'>>(
      key: K,
      value: AiFeatureFlags[K]
    ) {
      this.aiFeatures = {
        ...this.aiFeatures,
        [key]: value,
        aiEnabledTools: { ...this.aiFeatures.aiEnabledTools }
      };
      this.aiComplexityPreset = detectAiComplexityPreset(this.aiFeatures);
      this.persist();
    },
    setAiToolEnabled(toolId: AiToolId, on: boolean) {
      this.aiFeatures = {
        ...this.aiFeatures,
        aiEnabledTools: {
          ...this.aiFeatures.aiEnabledTools,
          [toolId]: on === true
        }
      };
      this.aiComplexityPreset = detectAiComplexityPreset(this.aiFeatures);
      this.persist();
    },
    setAiOutputLength(preset: AiOutputLengthPreset) {
      const normalized = normalizeAiOutputLength(preset);
      this.aiOutputLength = normalized;
      const matched = AI_OUTPUT_LENGTH_PRESETS.find((item) => item.id === normalized);
      if (matched) {
        this.aiMaxTokens = matched.cloudMaxTokens;
      } else {
        this.aiMaxTokens = normalizeAiMaxTokens(this.aiMaxTokens, DEFAULT_AI_MAX_TOKENS);
      }
      this.persist();
    },
    setAiMaxTokens(tokens: number) {
      const next = normalizeAiMaxTokens(tokens, this.aiMaxTokens || DEFAULT_AI_MAX_TOKENS);
      this.aiMaxTokens = next;
      const matched = AI_OUTPUT_LENGTH_PRESETS.find((item) => item.cloudMaxTokens === next);
      this.aiOutputLength = matched ? matched.id : 'custom';
      this.persist();
    },
    setWebSearchConfig(
      patch: Partial<{
        webSearchEnabled: boolean;
        webSearchProvider: WebSearchProvider;
        webSearchEndpoint: string;
        webSearchKey: string;
      }>
    ) {
      if (patch.webSearchEnabled !== undefined) {
        this.webSearchEnabled = patch.webSearchEnabled === true;
      }
      if (patch.webSearchProvider !== undefined) {
        this.webSearchProvider = normalizeWebSearchProvider(patch.webSearchProvider);
      }
      if (patch.webSearchEndpoint !== undefined) {
        this.webSearchEndpoint = typeof patch.webSearchEndpoint === 'string'
          ? patch.webSearchEndpoint.trim()
          : '';
      }
      if (patch.webSearchKey !== undefined) {
        this.webSearchKey = typeof patch.webSearchKey === 'string'
          ? patch.webSearchKey.trim()
          : '';
      }
      this.persist();
    },
    setHomeEntryVisible(key: HomeEntryKey, visible: boolean) {
      this.homeEntries = {
        ...normalizeHomeEntryVisibility(this.homeEntries),
        [key]: visible === true
      };
      this.persist();
    },
    resetHomeEntryVisibility() {
      this.homeEntries = defaultHomeEntryVisibility();
      this.persist();
    },
    setHomeEntryOrder(order: readonly string[]) {
      this.homeEntryOrder = normalizeHomeEntryOrder(order);
      this.persist();
    },
    resetHomeEntryOrder() {
      this.homeEntryOrder = defaultHomeEntryOrder();
      this.persist();
    },
    flipDirection() {
      this.setDirection(flipDirection(this.direction));
    },
    restore() {
      const saved = getSettings();
      this.mode = saved.theme;
      this.accent = saved.accent;
      this.wallpaperAccentMap = sanitizeWallpaperAccentMap(saved.wallpaperAccentMap);
      this.bgDim = saved.bgDim;
      this.glass = saved.glass;
      this.dimMode = saved.dimMode;
      this.glassMode = saved.glassMode;
      this.glassEffect = saved.glassEffect;
      this.autoNext = saved.autoNext;
      this.autoSpeak = saved.autoSpeak;
      this.haptic = saved.haptic;
      this.sound = saved.sound;
      this.correctSound = saved.correctSound;
      this.wrongSound = saved.wrongSound;
      this.direction = saved.direction;
      this.cheerEnabled = saved.cheerEnabled;
      this.wallpaperCheerMap = sanitizeWallpaperCheerMap(saved.wallpaperCheerMap, saved.wallpaperCheer);
      this.wallpaperCheerError = '';
      this.wallpaperCheerLandscapeRejectedId = '';
      this.bgmAutoSwitch = saved.bgmAutoSwitch === true;
      this.bgmChillIds = [...saved.bgmChillIds];
      this.bgmHypeIds = [...saved.bgmHypeIds];
      this.experimental = saved.experimental === true;
      this.aiOrbEnabled = saved.aiOrbEnabled !== false;
      this.aiComplexityPreset = saved.aiComplexityPreset;
      this.aiFeatures = cloneAiFeatures(saved.aiFeatures);
      this.aiOutputLength = saved.aiOutputLength;
      this.aiMaxTokens = saved.aiMaxTokens;
      this.webSearchEnabled = saved.webSearchEnabled === true;
      this.webSearchProvider = saved.webSearchProvider;
      this.webSearchEndpoint = saved.webSearchEndpoint;
      this.webSearchKey = saved.webSearchKey;
      this.homeEntries = normalizeHomeEntryVisibility(saved.homeEntries);
      this.homeEntryOrder = normalizeHomeEntryOrder(saved.homeEntryOrder);
      setHapticEnabled(this.haptic);
      setSoundEnabled(this.sound);
      setSoundChoice('correct', this.correctSound);
      setSoundChoice('wrong', this.wrongSound);
      this.background = getBackground();
      this.wallpapers = getWallpapers();
      this.apply();
      if (this.background && !this.currentWallpaperAccent) {
        void this.ensureCurrentWallpaperAccent();
      }
    }
  }
});
