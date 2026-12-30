/**
 * AI 能力复杂度分级与可卸载工具箱（纯类型与纯函数，零 store 依赖）。
 *
 * 设计目标：
 * 1. 默认「标准刷题」(standard)：开出题定制/埋错词/防重/视野感知/4 个只读工具，关联网查设与写入工具。
 * 2. 一键切换「极简轻量」(lite) / 「标准刷题」(standard) / 「满血私教」(pro)。
 * 3. 单项微调自动识别为「自定义」(custom)，重新对齐某预设时自动恢复预设名。
 * 4. 关闭分组总开关时，运行时屏蔽该分组所有工具，但保留子项勾选记忆，便于再次打开恢复。
 */

export type AiComplexityPreset = 'lite' | 'standard' | 'pro' | 'custom';
export type WebSearchProvider = 'tavily' | 'bocha' | 'serper' | 'custom';

export type AiToolId =
  | 'get_study_summary'
  | 'get_current_context'
  | 'lookup_word_location'
  | 'get_exam_mistakes'
  | 'web_search'
  | 'favorite_word'
  | 'add_word_mistake'
  | 'add_custom_word'
  | 'favorite_question'
  | 'favorite_passage';

export interface AiFeatureFlags {
  /** 出题工坊：允许自定义风格/题材/世界观/角色/剧情 */
  examCustomEnabled: boolean;
  /** 出题工坊：自动将错题/高频错词埋入生成文章 */
  examEmbedMistakes: boolean;
  /** 出题工坊：基于最近篇目标题/题材/结构防重复 */
  examAntiRepeat: boolean;
  /** 联网查设：角色/设定未命中本地设定卡时联网检索并沉淀 */
  webSearchLore: boolean;
  /** 视野感知：向 AI 注入当前所在页面/题目/单词上下文 */
  aiCurrentContext: boolean;
  /** 学情感知：向 AI 注入学习进度与错词概况 */
  aiStudyHistory: boolean;
  /** 工具箱分组开关：只读工具总开关 */
  aiReadToolsEnabled: boolean;
  /** 工具箱分组开关：写入工具总开关 */
  aiWriteToolsEnabled: boolean;
  /** 单个工具启用记忆（关闭分组开关时保留此处勾选状态） */
  aiEnabledTools: Record<AiToolId, boolean>;
}

export interface AiToolMeta {
  id: AiToolId;
  group: 'read' | 'write';
  label: string;
  description: string;
}

export interface AiComplexityPresetMeta {
  id: 'lite' | 'standard' | 'pro';
  label: string;
  subtitle: string;
  features: AiFeatureFlags;
}

export const AI_READ_TOOL_IDS: readonly AiToolId[] = [
  'get_study_summary',
  'get_current_context',
  'lookup_word_location',
  'get_exam_mistakes',
  'web_search'
];

export const AI_WRITE_TOOL_IDS: readonly AiToolId[] = [
  'favorite_word',
  'add_word_mistake',
  'add_custom_word',
  'favorite_question',
  'favorite_passage'
];

export const AI_ALL_TOOL_IDS: readonly AiToolId[] = [
  ...AI_READ_TOOL_IDS,
  ...AI_WRITE_TOOL_IDS
];

export const AI_TOOL_META: Readonly<Record<AiToolId, AiToolMeta>> = {
  get_study_summary: {
    id: 'get_study_summary',
    group: 'read',
    label: '读取学情总览',
    description: '查看今日进度、连续打卡、错词数与薄弱单元概况。'
  },
  get_current_context: {
    id: 'get_current_context',
    group: 'read',
    label: '读取当前视野',
    description: '获取正在查看的真题篇章、选中题目或当前单词。'
  },
  lookup_word_location: {
    id: 'lookup_word_location',
    group: 'read',
    label: '定位词汇坐标',
    description: '在 2192 词库中检索单词所属单元、课次与释义。'
  },
  get_exam_mistakes: {
    id: 'get_exam_mistakes',
    group: 'read',
    label: '读取真题错题',
    description: '读取近期阅读错题、错选原因与对应证据句。'
  },
  web_search: {
    id: 'web_search',
    group: 'read',
    label: '联网搜索',
    description: '按需检索考情、词源、现实百科或最新资讯（受联网总开关与搜索 API 门控）'
  },
  favorite_word: {
    id: 'favorite_word',
    group: 'write',
    label: '收藏单词',
    description: '将指定核心词加入生词收藏本（可撤销）。'
  },
  add_word_mistake: {
    id: 'add_word_mistake',
    group: 'write',
    label: '记入错词本',
    description: '将指定单词加入错词/宿敌队列（可撤销）。'
  },
  add_custom_word: {
    id: 'add_custom_word',
    group: 'write',
    label: '新增扩展生词',
    description: '将 2192 核心词库之外的扩展词/超纲词入库并按需收藏或记错词（可撤销）。'
  },
  favorite_question: {
    id: 'favorite_question',
    group: 'write',
    label: '收藏题目',
    description: '标记某道阅读题为重点收藏（可撤销）。'
  },
  favorite_passage: {
    id: 'favorite_passage',
    group: 'write',
    label: '收藏篇章',
    description: '收藏当前整篇真题文章防止淘汰（可撤销）。'
  }
};

function makeToolMap(readEnabled: boolean, writeEnabled: boolean): Record<AiToolId, boolean> {
  return {
    get_study_summary: readEnabled,
    get_current_context: readEnabled,
    lookup_word_location: readEnabled,
    get_exam_mistakes: readEnabled,
    web_search: readEnabled,
    favorite_word: writeEnabled,
    add_word_mistake: writeEnabled,
    add_custom_word: writeEnabled,
    favorite_question: writeEnabled,
    favorite_passage: writeEnabled
  };
}

const FLAG_KEYS: ReadonlyArray<Exclude<keyof AiFeatureFlags, 'aiEnabledTools'>> = [
  'examCustomEnabled',
  'examEmbedMistakes',
  'examAntiRepeat',
  'webSearchLore',
  'aiCurrentContext',
  'aiStudyHistory',
  'aiReadToolsEnabled',
  'aiWriteToolsEnabled'
];

export const AI_COMPLEXITY_PRESETS: Readonly<Record<'lite' | 'standard' | 'pro', AiComplexityPresetMeta>> = {
  lite: {
    id: 'lite',
    label: '极简轻量',
    subtitle: '关闭定制与全部工具，仅保留基础对话与出题防重',
    features: {
      examCustomEnabled: false,
      examEmbedMistakes: false,
      examAntiRepeat: true,
      webSearchLore: false,
      aiCurrentContext: false,
      aiStudyHistory: false,
      aiReadToolsEnabled: false,
      aiWriteToolsEnabled: false,
      aiEnabledTools: makeToolMap(false, false)
    }
  },
  standard: {
    id: 'standard',
    label: '标准刷题',
    subtitle: '默认推荐：出题定制、错词埋入、学情感知与 5 个只读工具',
    features: {
      examCustomEnabled: true,
      examEmbedMistakes: true,
      examAntiRepeat: true,
      webSearchLore: false,
      aiCurrentContext: true,
      aiStudyHistory: true,
      aiReadToolsEnabled: true,
      aiWriteToolsEnabled: false,
      aiEnabledTools: makeToolMap(true, false)
    }
  },
  pro: {
    id: 'pro',
    label: '满血私教',
    subtitle: '开启全部能力、联网查设与全量读写工具（含扩展生词入库，写入可撤销）',
    features: {
      examCustomEnabled: true,
      examEmbedMistakes: true,
      examAntiRepeat: true,
      webSearchLore: true,
      aiCurrentContext: true,
      aiStudyHistory: true,
      aiReadToolsEnabled: true,
      aiWriteToolsEnabled: true,
      aiEnabledTools: makeToolMap(true, true)
    }
  }
};

function cloneFlags(source: AiFeatureFlags): AiFeatureFlags {
  return {
    examCustomEnabled: source.examCustomEnabled,
    examEmbedMistakes: source.examEmbedMistakes,
    examAntiRepeat: source.examAntiRepeat,
    webSearchLore: source.webSearchLore,
    aiCurrentContext: source.aiCurrentContext,
    aiStudyHistory: source.aiStudyHistory,
    aiReadToolsEnabled: source.aiReadToolsEnabled,
    aiWriteToolsEnabled: source.aiWriteToolsEnabled,
    aiEnabledTools: {
      get_study_summary: source.aiEnabledTools.get_study_summary,
      get_current_context: source.aiEnabledTools.get_current_context,
      lookup_word_location: source.aiEnabledTools.lookup_word_location,
      get_exam_mistakes: source.aiEnabledTools.get_exam_mistakes,
      web_search: source.aiEnabledTools.web_search,
      favorite_word: source.aiEnabledTools.favorite_word,
      add_word_mistake: source.aiEnabledTools.add_word_mistake,
      add_custom_word: source.aiEnabledTools.add_custom_word,
      favorite_question: source.aiEnabledTools.favorite_question,
      favorite_passage: source.aiEnabledTools.favorite_passage
    }
  };
}

function featuresEqual(a: AiFeatureFlags, b: AiFeatureFlags): boolean {
  for (const key of FLAG_KEYS) {
    if (Boolean(a[key]) !== Boolean(b[key])) return false;
  }
  for (const id of AI_ALL_TOOL_IDS) {
    if (Boolean(a.aiEnabledTools?.[id]) !== Boolean(b.aiEnabledTools?.[id])) return false;
  }
  return true;
}

export function defaultAiFeatures(): AiFeatureFlags {
  return cloneFlags(AI_COMPLEXITY_PRESETS.standard.features);
}

export function applyAiComplexityPreset(preset: 'lite' | 'standard' | 'pro'): AiFeatureFlags {
  const entry = AI_COMPLEXITY_PRESETS[preset] ?? AI_COMPLEXITY_PRESETS.standard;
  return cloneFlags(entry.features);
}

export function detectAiComplexityPreset(features: AiFeatureFlags): AiComplexityPreset {
  for (const id of ['lite', 'standard', 'pro'] as const) {
    if (featuresEqual(features, AI_COMPLEXITY_PRESETS[id].features)) return id;
  }
  return 'custom';
}

export function normalizeAiComplexityPreset(value: unknown): AiComplexityPreset {
  if (value === 'lite' || value === 'standard' || value === 'pro' || value === 'custom') {
    return value;
  }
  return 'standard';
}

export function normalizeAiFeatures(
  value: unknown,
  fallbackPreset: AiComplexityPreset = 'standard'
): AiFeatureFlags {
  const baseId: 'lite' | 'standard' | 'pro' =
    fallbackPreset === 'lite' || fallbackPreset === 'pro' || fallbackPreset === 'standard'
      ? fallbackPreset
      : 'standard';
  const base = applyAiComplexityPreset(baseId);
  if (!value || typeof value !== 'object') return base;
  const raw = value as Record<string, unknown>;
  for (const key of FLAG_KEYS) {
    if (typeof raw[key] === 'boolean') {
      base[key] = raw[key] as boolean;
    }
  }
  const rawTools = raw.aiEnabledTools;
  if (rawTools && typeof rawTools === 'object') {
    const map = rawTools as Record<string, unknown>;
    for (const id of AI_ALL_TOOL_IDS) {
      if (typeof map[id] === 'boolean') {
        base.aiEnabledTools[id] = map[id] as boolean;
      }
    }
    // 兼容老存档：缺少 add_custom_word 键且已开启写工具组与任一词类写工具时自动继承开启
    if (
      !('add_custom_word' in map)
      && base.aiWriteToolsEnabled === true
      && (base.aiEnabledTools.favorite_word === true || base.aiEnabledTools.add_word_mistake === true)
    ) {
      base.aiEnabledTools.add_custom_word = true;
    }
  }
  return base;
}

export function normalizeWebSearchProvider(value: unknown): WebSearchProvider {
  if (value === 'tavily' || value === 'bocha' || value === 'serper' || value === 'custom') {
    return value;
  }
  return 'tavily';
}

/**
 * 返回当前真正处于激活状态的工具列表：
 * 仅当所属分组总开关为 true 且该工具自身勾选为 true 时才激活。
 */
export function getActiveAiToolIds(features: AiFeatureFlags): AiToolId[] {
  const active: AiToolId[] = [];
  for (const id of AI_ALL_TOOL_IDS) {
    const meta = AI_TOOL_META[id];
    const groupOn = meta.group === 'read' ? features.aiReadToolsEnabled : features.aiWriteToolsEnabled;
    if (groupOn && features.aiEnabledTools?.[id] === true) {
      active.push(id);
    }
  }
  return active;
}

export function countActiveAiTools(features: AiFeatureFlags): number {
  return getActiveAiToolIds(features).length;
}

/* ───────────────────── 输出长度档位与 token 解析 ───────────────────── */

export type AiOutputLengthPreset = 'concise' | 'standard' | 'long' | 'custom';

export interface AiOutputLengthSpec {
  id: Exclude<AiOutputLengthPreset, 'custom'>;
  label: string;
  description: string;
  cloudMaxTokens: number;
  localPredict: number;
}

export const AI_OUTPUT_LENGTH_MIN = 512;
export const AI_OUTPUT_LENGTH_MAX = 16384;
export const DEFAULT_AI_OUTPUT_LENGTH: AiOutputLengthPreset = 'standard';
export const DEFAULT_AI_MAX_TOKENS = 4096;

export const AI_OUTPUT_LENGTH_PRESETS: readonly AiOutputLengthSpec[] = [
  { id: 'concise', label: '简洁', description: '快节奏速答与简短助记', cloudMaxTokens: 1536, localPredict: 512 },
  { id: 'standard', label: '标准', description: '兼容思考链模型，兼顾详解与速度', cloudMaxTokens: 4096, localPredict: 1024 },
  { id: 'long', label: '长文', description: '深度精析、长难句拆解与阅读出题', cloudMaxTokens: 8192, localPredict: 2048 }
];

export function normalizeAiOutputLength(value: unknown): AiOutputLengthPreset {
  if (value === 'concise' || value === 'standard' || value === 'long' || value === 'custom') {
    return value;
  }
  return DEFAULT_AI_OUTPUT_LENGTH;
}

export function normalizeAiMaxTokens(value: unknown, fallback = DEFAULT_AI_MAX_TOKENS): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    const fb = Number(fallback);
    if (!Number.isFinite(fb) || fb <= 0) return DEFAULT_AI_MAX_TOKENS;
    return Math.min(AI_OUTPUT_LENGTH_MAX, Math.max(AI_OUTPUT_LENGTH_MIN, Math.round(fb)));
  }
  return Math.min(AI_OUTPUT_LENGTH_MAX, Math.max(AI_OUTPUT_LENGTH_MIN, Math.round(num)));
}

/**
 * 解析云端请求的 max_tokens。
 * exam 场景下至少保证 >= 4096（标准给 6144、长文给 8192 或 custom 更大值），
 * 避免思考链吃光 JSON 输出导致出题截断。
 */
export function resolveCloudMaxTokens(
  preset: AiOutputLengthPreset,
  customMaxTokens?: number,
  scene?: 'chat' | 'helper' | 'orb' | 'exam'
): number {
  let base: number;
  if (preset === 'custom') {
    base = normalizeAiMaxTokens(customMaxTokens, DEFAULT_AI_MAX_TOKENS);
  } else {
    const spec = AI_OUTPUT_LENGTH_PRESETS.find((item) => item.id === preset) ?? AI_OUTPUT_LENGTH_PRESETS[1];
    base = spec.cloudMaxTokens;
  }
  if (scene === 'exam') {
    if (preset === 'standard') return Math.max(6144, base);
    if (preset === 'long') return Math.max(8192, base);
    return Math.max(4096, base);
  }
  return base;
}

/** 解析本地模型 nPredict，钳制在 512..2048 兼顾手机端侧稳定 */
export function resolveLocalPredict(
  preset: AiOutputLengthPreset,
  customMaxTokens?: number
): number {
  if (preset === 'concise') return 512;
  if (preset === 'standard') return 1024;
  if (preset === 'long') return 2048;
  const num = Number(customMaxTokens);
  if (!Number.isFinite(num) || num <= 0) return 1024;
  return Math.min(2048, Math.max(512, Math.round(num)));
}

