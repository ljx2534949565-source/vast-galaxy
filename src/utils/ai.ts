/**
 * AI 助记的「接入配置」——这一版只做到「选方案 + 填参数 + 落盘」，
 * 真正发起推理的那一层还没接（见设置页与 FEASIBILITY.md）。
 *
 * 两条约束写在这里，而不是散在页面里：
 * 1. 云端方案必须先打开 `network` 总开关。开关关着，任何代码路径都不该发请求。
 * 2. Key 只落在本机存储，不进备份包，也不做任何形式的同步。
 */

export type AiProvider = 'local' | 'cloud';

export type ReasoningEffort = 'auto' | 'none' | 'low' | 'medium' | 'high';

export const REASONING_EFFORT_OPTIONS: ReadonlyArray<{
  value: ReasoningEffort;
  label: string;
  shortLabel: string;
}> = [
  { value: 'auto', label: '自动', shortLabel: '自动' },
  { value: 'none', label: '关闭', shortLabel: '关' },
  { value: 'low', label: '轻度', shortLabel: '低' },
  { value: 'medium', label: '标准', shortLabel: '中' },
  { value: 'high', label: '深度', shortLabel: '高' }
];

export function normalizeReasoningEffort(value: unknown): ReasoningEffort {
  return value === 'none' || value === 'low' || value === 'medium' || value === 'high'
    ? value
    : 'auto';
}

/**
 * 将用户选定的思考强度安全写入 OpenAI 兼容请求体：
 * - `'auto'` 时绝不注入任何额外字段，保持默认行为。
 * - DeepSeek 官方端点（api.deepseek.com）：使用 `thinking: { type: 'disabled' | 'enabled' }`。
 * - 其他端点（OpenAI / Gemini / Kimi / GLM / 自定义中转）：写入标准 `reasoning_effort`。
 */
export function applyReasoningEffort(
  body: Record<string, unknown>,
  config?: { reasoningEffort?: ReasoningEffort; apiBase?: string; model?: string }
): void {
  const effort = normalizeReasoningEffort(config?.reasoningEffort);
  if (effort === 'auto') return;
  const base = String(config?.apiBase ?? '').toLowerCase();
  if (/api\.deepseek\.com/i.test(base)) {
    body.thinking = { type: effort === 'none' ? 'disabled' : 'enabled' };
    return;
  }
  body.reasoning_effort = effort;
}

/** 判断 400 错误是否因目标端点不支持 reasoning_effort / thinking 参数 */
export function isUnsupportedReasoningParamError(status: number, errorText: string): boolean {
  if (status !== 400 && status !== 422) return false;
  const msg = String(errorText ?? '').toLowerCase();
  if (!/(reasoning_effort|reasoning|thinking)/.test(msg)) return false;
  return /(unknown|unrecognized|unsupported|not supported|invalid|extra|unexpected|additional|forbidden|cannot)/.test(msg);
}

/** 剥离请求体里的思考强度字段（用于旧接口不支持时的自动重试兜底） */
export function stripReasoningEffortParams(body: Record<string, unknown>): Record<string, unknown> {
  const next = { ...body };
  delete next.reasoning_effort;
  delete next.thinking;
  return next;
}

export const AI_STORAGE_KEY = 'ky_v1_ai';
export const DEFAULT_API_BASE = 'https://api.openai.com/v1';
/** 默认模型：便宜、够用，写错也能在设置里改 */
export const DEFAULT_MODEL = 'gpt-4o-mini';

/**
 * 常见服务商的「一键填好」参数。模型名会变，所以界面上写明以服务商后台为准。
 * DeepSeek 的官方 OpenAI 兼容地址不带 /v1，chat/completions 直接挂在根路径下；
 * 我们把 apiBase 拼上 /chat/completions，正好对得上官方文档。
 */
export interface AiPreset {
  id: string;
  label: string;
  apiBase: string;
  model: string;
  note: string;
}

export const AI_PRESETS: AiPreset[] = [
  { id: 'gemini', label: 'Google Gemini', apiBase: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.5-flash-lite', note: '官方 OpenAI 兼容端点；需自备可用网络线路（并避开不可用地区节点）' },
  { id: 'deepseek', label: 'DeepSeek', apiBase: 'https://api.deepseek.com', model: 'deepseek-flash', note: '国内可直连；模型名以开放平台文档为准（deepseek-chat 已停用）' },
  { id: 'moonshot', label: 'Kimi', apiBase: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k', note: '月之暗面，地址结尾是 /v1' },
  { id: 'zhipu', label: '智谱 GLM', apiBase: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash', note: '路径是 /api/paas/v4，不是 /v1' },
  { id: 'openai', label: 'OpenAI', apiBase: DEFAULT_API_BASE, model: DEFAULT_MODEL, note: '中国大陆网络通常无法直连，需要自备可用线路' }
];

/** 当前填的地址+模型能对应上哪个预设（用于高亮那颗快捷按钮） */
export function matchPreset(apiBase: string, model: string): string {
  const base = normalizeApiBase(apiBase).toLowerCase();
  const name = normalizeModel(model).toLowerCase();
  for (const preset of AI_PRESETS) {
    if (normalizeApiBase(preset.apiBase).toLowerCase() !== base) continue;
    // 模型名允许各家自己的变体，只要求前缀对得上
    const family = preset.id === 'gemini' ? 'gemini'
      : preset.id === 'deepseek' ? 'deepseek'
        : preset.id === 'moonshot' ? 'moonshot|kimi'
          : preset.id === 'zhipu' ? 'glm' : 'gpt|o1|o3|o4|chatgpt';
    if (new RegExp(`^${family}`).test(name)) return preset.id;
  }
  return 'custom';
}

/**
 * 最典型的一类错配：模型名填了 deepseek，地址却还是默认的 api.openai.com。
 * 这种组合在国内必然是 60 秒连不上，或者拿别家的 Key 去换 401。
 * 只报「两边都认得出来且不是同一家」的情况，第三方中转/自定义模型不误伤。
 */
export function configMismatch(apiBase: string, model: string): string {
  const base = normalizeApiBase(apiBase);
  const name = normalizeModel(model);
  const families: Array<{ key: string; host: RegExp; model: RegExp }> = [
    { key: 'Google Gemini', host: /generativelanguage\.googleapis\.com/i, model: /^gemini/i },
    { key: 'DeepSeek', host: /api\.deepseek\.com/i, model: /^deepseek/i },
    { key: 'Kimi', host: /api\.moonshot\.cn/i, model: /^(moonshot|kimi)/i },
    { key: '智谱 GLM', host: /bigmodel|zhipu/i, model: /^glm/i },
    { key: 'OpenAI', host: /api\.openai\.com/i, model: /^(gpt-|o[134]|chatgpt)/i }
  ];
  const host = families.find((item) => item.host.test(base));
  const family = families.find((item) => item.model.test(name));
  if (host && family && host.key !== family.key) {
    return `接口地址指向 ${host.key}，模型名「${name}」却是另一家的。Key、地址、模型名必须是同一家，否则会一直连不上或报 401。点上面的服务商按钮可以一键改好。`;
  }
  return '';
}

export interface CloudAiProfile {
  id: string;
  name: string;
  providerId: string; // 'gemini' | 'deepseek' | 'moonshot' | 'zhipu' | 'openai' | 'custom'
  apiBase: string;
  apiKey: string;
  model: string;
  /** 缓存已拉取的可用模型 ID 列表 */
  modelsCache?: string[];
  /** 思考强度：auto 不传参 / none 关闭 / low / medium / high */
  reasoningEffort?: ReasoningEffort;
  /** 是否支持多模态识图（undefined=按模型名自动启发式识别，true/false=用户手动覆盖） */
  supportsVision?: boolean;
  updatedAt: number;
}

export interface AiConfig {
  /** null = 还没选过方案，设置页据此弹「请选择实现方案」 */
  provider: AiProvider | null;
  /** 云端方案的联网总开关；默认关，关着不发任何请求 */
  network: boolean;
  apiKey: string;
  apiBase: string;
  /** 模型名，默认 gpt-4o-mini；第三方兼容接口填它自己的名字 */
  model: string;
  /** 激活配置的思考强度镜像（默认 auto） */
  reasoningEffort?: ReasoningEffort;
  /** 激活配置的识图能力镜像（undefined=自动识别，true/false=手动覆盖） */
  supportsVision?: boolean;
  /** 多套云端配置列表（仅存本机 ky_v1_ai，绝不进入备份包） */
  profiles: CloudAiProfile[];
  /** 当前激活的云端配置 ID；顶层 apiKey/apiBase/model 始终与它镜像同步 */
  activeProfileId: string;
  /** 本地方案：看过部署教程的时间，0 表示没看过 */
  guideAt: number;
  /** 上次确定方案的时间，用于在卡片上显示「几时选的」 */
  decidedAt: number;
}

export function normalizeSupportsVision(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

const VISION_MODEL_PATTERNS: readonly RegExp[] = [
  /(?:^|\/)gemini-/i,
  /(?:^|\/)deepseek-(?:flash|vl\d*|v4|omni|ocr|vision|multimodal)(?:$|[-._])/i,
  /(?:^|\/)janus(?:$|[-._])/i,
  /(?:^|\/)gpt-4o/i,
  /(?:^|\/)gpt-4\.1/i,
  /(?:^|\/)gpt-4\.5/i,
  /(?:^|\/)gpt-4-turbo/i,
  /(?:^|\/)gpt-4-vision/i,
  /(?:^|\/)gpt-5/i,
  /(?:^|\/)chatgpt-4o/i,
  /(?:^|\/)o[134](?:$|[-._])/i,
  /(?:^|\/)claude-3/i,
  /(?:^|\/)claude-4/i,
  /(?:^|\/)claude-(?:sonnet|opus|haiku)-4/i,
  /(?:^|\/)qwen[\d.]*-(?:vl|omni)/i,
  /(?:^|\/)qwen-(?:vl|omni)/i,
  /(?:^|\/)qvq/i,
  /(?:^|\/)glm-4(?:\.\d+)?v/i,
  /(?:^|\/)kimi-(?:vl|k2\.5)/i,
  /(?:^|\/)moonshot-v1-\d+k-vision/i,
  /(?:^|\/)internvl/i,
  /(?:^|\/)pixtral/i,
  /(?:^|\/)llama-3\.2.*vision/i,
  /(?:^|\/)llama-4/i,
  /(?:^|\/)doubao.*vision/i,
  /(?:^|\/)step-1v/i,
  /(?:^|\/)minicpm-v/i,
  /(?:^|\/)yi-vision/i,
  /(?:^|\/)grok-[234]/i,
  /(?:^|\/)gemma-3/i,
  /-vision(?:$|[-._])/i,
  /-vl(?:m)?(?:$|[-._])/i,
  /-omni(?:$|[-._])/i,
  /-multimodal(?:$|[-._])/i
];

const NON_VISION_MODEL_RE = /(?:^|[-_/:.])(embeddings?|embed|tts|whisper|audio|realtime|rerank|reranker|moderation|transcribe|transcription|speech|imagen|dall-e|veo|lyria)(?:$|[-_/:.\d])/i;

/** 已知仅支持纯文本的历史模型族（避免对新版/未知中转模型一刀切误拦） */
const KNOWN_TEXT_ONLY_MODEL_PATTERNS: readonly RegExp[] = [
  /(?:^|\/)deepseek-(?:chat|reasoner|coder|v2(?:\.\d+)?|v3(?:\.\d+)?|r1)(?:$|[-._])/i,
  /(?:^|\/)moonshot-v1-\d+k$/i,
  /(?:^|\/)glm-(?:3-turbo|4(?:\.\d+)?-(?:flash|air|plus|long)|4(?:\.\d+)?$)/i,
  /(?:^|\/)gpt-3\.5/i,
  /(?:^|\/)claude-(?:2|instant)/i,
  /(?:^|\/)qwen[\d.]*-(?:turbo|plus|max|long|coder|math|instruct)(?:$|[-._])/i,
  /(?:^|\/)text-davinci/i,
  /(?:^|\/)yi-(?:large|medium|spark)(?:$|[-._])/i,
  /(?:^|\/)llama-3(?:\.[013])?(?:$|[-._])/i
];

/**
 * 启发式判断模型 ID 默认是否支持多模态识图（Vision）：
 * 1. 非视觉/非对话专用模型（embedding/tts/whisper 等）→ false；
 * 2. 明确匹配多模态模型族（含 DeepSeek-Flash / VL / V4、Gemini、GPT-4o/5、Claude 3/4、Qwen-VL 等）→ true；
 * 3. 明确属于已知纯文本旧模型（如 deepseek-chat / deepseek-reasoner / moonshot-v1-8k / glm-4-flash 等）→ false；
 * 4. 其余新版或第三方中转自定义模型默认放行（true），避免过度保守提前拦截；仍可随时用三档手动开关强制覆写。
 */
export function inferModelSupportsVision(model: string): boolean {
  const name = typeof model === 'string' ? model.trim() : '';
  if (!name || NON_VISION_MODEL_RE.test(name)) return false;
  if (VISION_MODEL_PATTERNS.some((pattern) => pattern.test(name))) return true;
  if (KNOWN_TEXT_ONLY_MODEL_PATTERNS.some((pattern) => pattern.test(name))) return false;
  return true;
}

export interface VisionStatus {
  supported: boolean;
  reason: string;
  autoDetected: boolean;
  override?: boolean;
}

export interface VisionStatusOptions {
  /** 调用方明确选择云端引擎时置 true：即使 config.provider === 'local'，只要联网总开关已开且 API Key 有效，仍允许按云端模型能力判定识图，不误拦双引擎用户 */
  preferCloud?: boolean;
}

/** 结合当前 provider、联网开关、Key 及 supportsVision 开关返回完整识图可用状态与原因提示 */
export function getVisionStatus(config: AiConfig, options?: VisionStatusOptions): VisionStatus {
  const autoDetected = inferModelSupportsVision(config.model);
  const override = normalizeSupportsVision(config.supportsVision);
  const hasUsableCloudCreds = Boolean(config.network) && isValidApiKey(config.apiKey).ok;
  const allowCloudBypass = options?.preferCloud === true && hasUsableCloudCreds;

  if (config.provider === null && !allowCloudBypass) {
    return {
      supported: false,
      reason: '尚未接入 AI 模型，请先配置支持识图的云端模型（如 DeepSeek-Flash / Gemini / GPT-4o / Claude / Qwen-VL）。',
      autoDetected,
      override
    };
  }
  if (config.provider === 'local' && !allowCloudBypass) {
    return {
      supported: false,
      reason: '当前处于离线本地纯文本模型模式，不支持识图；请切换为支持识图的云端模型配置。',
      autoDetected,
      override
    };
  }
  if (!config.network) {
    return {
      supported: false,
      reason: '云端联网总开关未打开，无法发送图片；请先在设置或 AI 面板打开联网开关。',
      autoDetected,
      override
    };
  }
  if (!isValidApiKey(config.apiKey).ok) {
    return {
      supported: false,
      reason: '尚未填写云端 API Key，请先完善云端模型配置。',
      autoDetected,
      override
    };
  }
  const effective = override !== undefined ? override : autoDetected;
  if (!effective) {
    return {
      supported: false,
      reason: override === false
        ? `当前配置「${config.model}」已手动关闭识图能力，可在 AI 配置弹窗中重新开启或切换识图模型。`
        : `当前模型「${config.model}」默认按纯文本识别，不支持发图；可切换 DeepSeek-Flash / Gemini / GPT-4o / Claude / Qwen-VL，或在配置中手动开启「支持识图」。`,
      autoDetected,
      override
    };
  }
  return {
    supported: true,
    reason: '',
    autoDetected,
    override
  };
}

/** 当前激活配置是否可直接发送图片进行多模态识图 */
export function isVisionCapable(config: AiConfig, options?: VisionStatusOptions): boolean {
  return getVisionStatus(config, options).supported;
}

export function defaultAiConfig(): AiConfig {
  return {
    provider: null,
    network: false,
    apiKey: '',
    apiBase: DEFAULT_API_BASE,
    model: DEFAULT_MODEL,
    reasoningEffort: 'auto',
    profiles: [],
    activeProfileId: '',
    guideAt: 0,
    decidedAt: 0
  };
}

export function normalizeProvider(value: unknown): AiProvider | null {
  return value === 'local' || value === 'cloud' ? value : null;
}

/** 去掉 "Bearer " 前缀与所有空白：从网页复制 Key 时经常带换行或尾随空格 */
export function normalizeApiKey(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/^\s*bearer\s+/i, '').replace(/\s+/g, '');
}

export function normalizeModel(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_MODEL;
  const text = value.trim();
  // 允许 openai/gpt-4o-mini、deepseek-chat 这类带路径的名字，只挡住空白和超长
  if (!text || /\s/.test(text) || text.length > 64) return DEFAULT_MODEL;
  return text;
}

export function normalizeApiBase(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_API_BASE;
  const text = value.trim().replace(/\/+$/, '');
  return text || DEFAULT_API_BASE;
}

export interface CheckResult {
  ok: boolean;
  reason: string;
}

export function isValidApiKey(value: unknown): CheckResult {
  const key = normalizeApiKey(value);
  if (!key) return { ok: false, reason: '还没有填 Key' };
  // 自建服务（局域网 / 本机部署）常常不要 Key，或只是很短的一串口令。
  // 不再强制 16 位、也不限制字符种类：只要有内容就放行，交给服务端自己校验。
  // 不要 Key 的服务随手填一个短口令（如 x）即可，App 照样把请求发出去。
  return { ok: true, reason: '' };
}

export function isValidApiBase(value: unknown): CheckResult {
  const text = normalizeApiBase(value);
  // 自建服务多用 http://192.168.x.x:端口 这类局域网明文地址，http 与 https 都放行。
  // 仍然要求带协议头且后面有主机，避免把乱填的文字当成地址。
  if (!/^https?:\/\/[^\s/]+/i.test(text)) return { ok: false, reason: '接口地址要以 http:// 或 https:// 开头' };
  return { ok: true, reason: '' };
}

/** 界面上只露头尾，避免截图、录屏把整串 Key 带出去 */
export function maskApiKey(value: unknown): string {
  const key = normalizeApiKey(value);
  if (!key) return '';
  if (key.length <= 12) return '••••••';
  return `${key.slice(0, 5)}…${key.slice(-4)}`;
}

/** 三个条件同时成立才算「云端能用」：选了云端、开了联网、Key 合法 */
export function canUseCloud(config: AiConfig): boolean {
  return config.provider === 'cloud' && config.network && isValidApiKey(config.apiKey).ok;
}

export function providerLabel(provider: AiProvider | null): string {
  if (provider === 'local') return '本地模型';
  if (provider === 'cloud') return '云端模型';
  return '未接入';
}

const PROVIDER_LABEL_MAP: Record<string, string> = {
  gemini: 'Google Gemini',
  deepseek: 'DeepSeek',
  moonshot: 'Kimi',
  zhipu: '智谱 GLM',
  openai: 'OpenAI'
};

function sanitizeModelsCache(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const text = item.trim();
    if (!text || /\s/.test(text) || text.length > 128 || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
  }
  return out;
}

function makeProfileId(existing: CloudAiProfile[], at: number): string {
  const used = new Set(existing.map((item) => item.id));
  let idx = existing.length + 1;
  let candidate = `profile_${at}_${idx}`;
  while (used.has(candidate)) {
    idx += 1;
    candidate = `profile_${at}_${idx}`;
  }
  return candidate;
}

function normalizeProfileName(name: unknown, providerId: string, index: number): string {
  if (typeof name === 'string' && name.trim()) return name.trim().slice(0, 40);
  const label = PROVIDER_LABEL_MAP[providerId];
  return label ? `${label} 主力` : `云端配置 ${index + 1}`;
}

function normalizeProfile(raw: unknown, index: number, usedIds: Set<string>): CloudAiProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<CloudAiProfile>;
  const apiBase = normalizeApiBase(item.apiBase);
  const apiKey = normalizeApiKey(item.apiKey);
  const model = normalizeModel(item.model);
  const providerId = typeof item.providerId === 'string' && item.providerId.trim()
    ? item.providerId.trim()
    : matchPreset(apiBase, model);
  let id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `profile_${index + 1}`;
  while (usedIds.has(id)) {
    id = `${id}_${index + 1}`;
  }
  usedIds.add(id);
  const modelsCache = sanitizeModelsCache(item.modelsCache);
  const reasoningEffort = normalizeReasoningEffort(item.reasoningEffort);
  const supportsVision = normalizeSupportsVision(item.supportsVision);
  const profile: CloudAiProfile = {
    id,
    name: normalizeProfileName(item.name, providerId, index),
    providerId,
    apiBase,
    apiKey,
    model,
    reasoningEffort,
    ...(supportsVision !== undefined ? { supportsVision } : {}),
    updatedAt: Number.isFinite(Number(item.updatedAt)) ? Number(item.updatedAt) : 0
  };
  if (modelsCache !== undefined) profile.modelsCache = modelsCache;
  return profile;
}

/**
 * 纯函数：清洗并无损迁移任意版本的存档对象为最新 AiConfig 结构。
 * 老单配置（没有 profiles，但填过 apiKey 或非默认 apiBase/model）会自动迁移为第一条 CloudAiProfile。
 */
export function migrateAiConfig(raw: unknown): AiConfig {
  if (!raw || typeof raw !== 'object') return defaultAiConfig();
  const value = raw as Partial<AiConfig>;
  const provider = normalizeProvider(value.provider);
  // 只有明确的 true 才算开：老存档、脏数据一律按关处理
  const network = value.network === true;
  const apiKey = normalizeApiKey(value.apiKey);
  const apiBase = normalizeApiBase(value.apiBase);
  const model = normalizeModel(value.model);
  const reasoningEffort = normalizeReasoningEffort(value.reasoningEffort);
  const supportsVision = normalizeSupportsVision(value.supportsVision);
  const guideAt = Number.isFinite(Number(value.guideAt)) ? Number(value.guideAt) : 0;
  const decidedAt = Number.isFinite(Number(value.decidedAt)) ? Number(value.decidedAt) : 0;

  const usedIds = new Set<string>();
  const profiles: CloudAiProfile[] = [];
  if (Array.isArray(value.profiles)) {
    value.profiles.forEach((entry, idx) => {
      const normalized = normalizeProfile(entry, idx, usedIds);
      if (normalized) profiles.push(normalized);
    });
  }

  // 老数据无损迁移：无 profiles 且存在填过的 Key 或非默认地址/模型
  const hasLegacyCloudData = Boolean(apiKey) || apiBase !== DEFAULT_API_BASE || model !== DEFAULT_MODEL;
  if (profiles.length === 0 && hasLegacyCloudData) {
    const providerId = matchPreset(apiBase, model);
    profiles.push({
      id: 'profile_1',
      name: normalizeProfileName('', providerId, 0),
      providerId,
      apiBase,
      apiKey,
      model,
      reasoningEffort,
      ...(supportsVision !== undefined ? { supportsVision } : {}),
      updatedAt: decidedAt || 0
    });
  }

  if (profiles.length > 0) {
    const requested = typeof value.activeProfileId === 'string' ? value.activeProfileId : '';
    const active = profiles.find((item) => item.id === requested) ?? profiles[0];
    const activeVision = normalizeSupportsVision(active.supportsVision);
    return {
      provider,
      network,
      // 本地方案下顶层 apiKey 保持清空，防止切到本地后仍暴露云端密钥
      apiKey: provider === 'local' ? '' : active.apiKey,
      apiBase: active.apiBase,
      model: active.model,
      reasoningEffort: normalizeReasoningEffort(active.reasoningEffort),
      ...(activeVision !== undefined ? { supportsVision: activeVision } : {}),
      profiles,
      activeProfileId: active.id,
      guideAt,
      decidedAt
    };
  }

  return {
    provider,
    network,
    apiKey,
    apiBase,
    model,
    reasoningEffort,
    ...(supportsVision !== undefined ? { supportsVision } : {}),
    profiles: [],
    activeProfileId: '',
    guideAt,
    decidedAt
  };
}

export function readAiConfig(): AiConfig {
  try {
    const raw = uni.getStorageSync(AI_STORAGE_KEY);
    return migrateAiConfig(raw);
  } catch {
    return defaultAiConfig();
  }
}

export function saveAiConfig(config: AiConfig): void {
  try {
    uni.setStorageSync(AI_STORAGE_KEY, config);
  } catch {
    // 存储写不进去时也不该让设置页崩掉；下次进入会回到默认值
  }
}

export interface CloudProfileInput {
  id?: string;
  name?: string;
  providerId?: string;
  apiBase: string;
  apiKey: string;
  model: string;
  modelsCache?: string[];
  reasoningEffort?: ReasoningEffort;
  /** 显式传入 boolean 设为手动开关；传入 null 表示恢复自动启发式识别；不传(undefined)保留旧值 */
  supportsVision?: boolean | null;
}

/** 新增或更新一套云端配置，并设为激活项（顶层 apiKey/apiBase/model/reasoningEffort/supportsVision 同步镜像） */
export function upsertCloudProfile(
  config: AiConfig,
  input: CloudProfileInput,
  at = Date.now()
): { config: AiConfig; profile: CloudAiProfile } {
  const profiles = Array.isArray(config.profiles) ? config.profiles.map((p) => ({ ...p })) : [];
  const apiBase = normalizeApiBase(input.apiBase);
  const apiKey = normalizeApiKey(input.apiKey);
  const model = normalizeModel(input.model);
  const providerId = typeof input.providerId === 'string' && input.providerId.trim()
    ? input.providerId.trim()
    : matchPreset(apiBase, model);
  const existingIdx = input.id ? profiles.findIndex((item) => item.id === input.id) : -1;
  const modelsCache = input.modelsCache !== undefined
    ? sanitizeModelsCache(input.modelsCache)
    : existingIdx >= 0
      ? profiles[existingIdx].modelsCache
      : undefined;
  const reasoningEffort = input.reasoningEffort !== undefined
    ? normalizeReasoningEffort(input.reasoningEffort)
    : existingIdx >= 0
      ? normalizeReasoningEffort(profiles[existingIdx].reasoningEffort)
      : normalizeReasoningEffort(config.reasoningEffort);
  const supportsVision = input.supportsVision === null
    ? undefined
    : input.supportsVision !== undefined
      ? normalizeSupportsVision(input.supportsVision)
      : existingIdx >= 0
        ? normalizeSupportsVision(profiles[existingIdx].supportsVision)
        : undefined;

  let profile: CloudAiProfile;
  if (existingIdx >= 0) {
    const prev = profiles[existingIdx];
    const nextName = typeof input.name === 'string' && input.name.trim()
      ? input.name.trim().slice(0, 40)
      : prev.name;
    profile = {
      id: prev.id,
      name: nextName,
      providerId,
      apiBase,
      apiKey,
      model,
      reasoningEffort,
      ...(supportsVision !== undefined ? { supportsVision } : {}),
      updatedAt: at,
      ...(modelsCache !== undefined ? { modelsCache } : {})
    };
    profiles[existingIdx] = profile;
  } else {
    const id = input.id && input.id.trim() ? input.id.trim() : makeProfileId(profiles, at);
    profile = {
      id,
      name: normalizeProfileName(input.name, providerId, profiles.length),
      providerId,
      apiBase,
      apiKey,
      model,
      reasoningEffort,
      ...(supportsVision !== undefined ? { supportsVision } : {}),
      updatedAt: at,
      ...(modelsCache !== undefined ? { modelsCache } : {})
    };
    profiles.push(profile);
  }

  const nextConfig: AiConfig = {
    ...config,
    apiBase: profile.apiBase,
    apiKey: profile.apiKey,
    model: profile.model,
    reasoningEffort: normalizeReasoningEffort(profile.reasoningEffort),
    profiles,
    activeProfileId: profile.id
  };
  if (profile.supportsVision !== undefined) nextConfig.supportsVision = profile.supportsVision;
  else delete nextConfig.supportsVision;

  return {
    config: nextConfig,
    profile
  };
}

/** 切换激活的云端配置，并将参数镜像到顶层字段 */
export function selectCloudProfile(config: AiConfig, profileId: string): AiConfig {
  const profiles = Array.isArray(config.profiles) ? config.profiles : [];
  const target = profiles.find((item) => item.id === profileId);
  if (!target) return config;
  const next: AiConfig = {
    ...config,
    apiBase: target.apiBase,
    apiKey: target.apiKey,
    model: target.model,
    reasoningEffort: normalizeReasoningEffort(target.reasoningEffort),
    profiles,
    activeProfileId: target.id
  };
  const vision = normalizeSupportsVision(target.supportsVision);
  if (vision !== undefined) next.supportsVision = vision;
  else delete next.supportsVision;
  return next;
}

/** 复制一套云端配置，自动生成「原名 (副本)」且不与已有名称冲突 */
export function duplicateCloudProfile(
  config: AiConfig,
  profileId: string,
  at = Date.now()
): { config: AiConfig; profile: CloudAiProfile | null } {
  const profiles = Array.isArray(config.profiles) ? config.profiles.map((p) => ({ ...p })) : [];
  const source = profiles.find((item) => item.id === profileId);
  if (!source) return { config, profile: null };

  const names = new Set(profiles.map((item) => item.name));
  let name = `${source.name} (副本)`;
  let copyIdx = 2;
  while (names.has(name)) {
    name = `${source.name} (副本 ${copyIdx})`;
    copyIdx += 1;
  }

  const sourceVision = normalizeSupportsVision(source.supportsVision);
  const copy: CloudAiProfile = {
    id: makeProfileId(profiles, at),
    name,
    providerId: source.providerId,
    apiBase: source.apiBase,
    apiKey: source.apiKey,
    model: source.model,
    reasoningEffort: normalizeReasoningEffort(source.reasoningEffort),
    ...(sourceVision !== undefined ? { supportsVision: sourceVision } : {}),
    updatedAt: at,
    ...(source.modelsCache ? { modelsCache: [...source.modelsCache] } : {})
  };
  profiles.push(copy);

  return {
    config: {
      ...config,
      profiles,
      activeProfileId: config.activeProfileId || copy.id
    },
    profile: copy
  };
}

/** 删除一套云端配置；若删掉的是激活项则自动切到剩余第一条，全空则回到安全默认值 */
export function removeCloudProfile(config: AiConfig, profileId: string): AiConfig {
  const profiles = Array.isArray(config.profiles)
    ? config.profiles.filter((item) => item.id !== profileId)
    : [];
  if (config.activeProfileId !== profileId) {
    return { ...config, profiles };
  }
  if (profiles.length > 0) {
    const next = profiles[0];
    const nextVision = normalizeSupportsVision(next.supportsVision);
    const out: AiConfig = {
      ...config,
      apiBase: next.apiBase,
      apiKey: config.provider === 'local' ? '' : next.apiKey,
      model: next.model,
      reasoningEffort: normalizeReasoningEffort(next.reasoningEffort),
      profiles,
      activeProfileId: next.id
    };
    if (nextVision !== undefined) out.supportsVision = nextVision;
    else delete out.supportsVision;
    return out;
  }
  const out: AiConfig = {
    ...config,
    apiBase: DEFAULT_API_BASE,
    apiKey: '',
    model: DEFAULT_MODEL,
    reasoningEffort: 'auto',
    profiles: [],
    activeProfileId: ''
  };
  delete out.supportsVision;
  return out;
}

/** 根据 apiBase 推导出 OpenAI/Gemini 兼容的 /models 列表接口地址 */
export function resolveModelsEndpoint(apiBase: string): string {
  const normalized = normalizeApiBase(apiBase);
  if (/\/models$/i.test(normalized)) return normalized;
  const stripped = normalized.replace(/\/chat\/completions$/i, '').replace(/\/+$/, '');
  return `${stripped}/models`;
}

const NON_CHAT_MODEL_RE = /(?:^|[-_/:.])(embeddings?|embed|tts|whisper|imagen|moderation|audio|dall-e|rerank|reranker|realtime|transcribe|transcription|speech|veo|lyria|aqa|bison)(?:$|[-_/:.\d])/i;

/** 判断模型 ID 是否为非对话模型（向量、语音、生图、审核、重排等） */
export function isNonChatModel(modelId: string): boolean {
  const text = typeof modelId === 'string' ? modelId.trim() : '';
  if (!text) return true;
  return NON_CHAT_MODEL_RE.test(text);
}

/** 去重排序模型列表；showAll=false 时默认过滤非对话模型 */
export function filterChatModels(ids: string[], showAll = false): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const id = raw.trim();
    if (!id || seen.has(id)) continue;
    if (!showAll && isNonChatModel(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out.sort((a, b) => a.localeCompare(b));
}

/** 换方案时把上一套参数清干净，避免「切成本地了 Key 还留着」 */
export function switchProvider(config: AiConfig, provider: AiProvider, at = Date.now()): AiConfig {
  return {
    ...config,
    provider,
    apiKey: provider === 'local' ? '' : config.apiKey,
    network: provider === 'local' ? false : config.network,
    decidedAt: at
  };
}

/** 一份可直接用的云端配置：给「先填 Key 再回头开联网」这条路径补默认值 */
export function withCloudDefaults(config: AiConfig): AiConfig {
  return {
    ...config,
    apiBase: normalizeApiBase(config.apiBase),
    model: normalizeModel(config.model)
  };
}
