/**
 * 壁纸人物识图 → 专属口吻应援台词库生成管线（1 次识图、平时 0 耗费本地轮播）。
 *
 * 铁律：
 * 1. 严禁静默自动调用，必须由用户明确点击触发。
 * 2. 仅在内存中读取并按需压缩当前壁纸图发给云端多模态接口，严禁将任何 Base64 写入 localStorage 或备份。
 * 3. 未配置云端 API、当前仅本地纯文本模型、或接口不支持图片输入时，返回清晰友好的错误提示，绝不卡死或覆盖旧词库。
 * 4. 纯风景/无人物壁纸严格拒识（hasCharacter: false），严禁强行拟人化凑台词，并绝不影响其他历史壁纸词库。
 * 5. 支持手动指定角色名（优先命中本地 LoreCard，其次可选联网轻量检索，失败静默降级直连模型知识库），
 *    同时在同一次多模态识图中顺手输出 faceFocus 归一化坐标用于摆正设置页预览图与缩略图（0 额外请求）。
 */
import { canUseCloud, getVisionStatus, type AiConfig } from '@/utils/ai';
import {
  sanitizeWallpaperCheerPack,
  sanitizeWallpaperFaceFocus,
  type WallpaperCheerLine,
  type WallpaperCheerPack,
  type WallpaperCheerScene,
  type WallpaperFaceFocus
} from '@/utils/cheer';
import { streamChat } from '@/utils/cloudStream';
import { findLoreCardByKeyword, type LoreCard } from '@/utils/examStudio';
import { compressChatImageFromSource } from '@/utils/photo';
import { getLoreCards } from '@/utils/storage/examStorage';
import {
  canUseWebSearch,
  searchWebLore,
  type WebSearchConfig,
  type WebSearchFetcher
} from '@/utils/webSearch';

export const WALLPAPER_CHEER_REQUEST_ID = 'wallpaper_cheer_vision';
export const WALLPAPER_CHEER_MIN_LINES = 3;
export const WALLPAPER_CHEER_TIMEOUT_MS = 90000;
export const LANDSCAPE_UNSUPPORTED_MESSAGE = '风景壁纸不支持这个功能';
const WALLPAPER_VISION_MAX_EDGE = 768;
const WALLPAPER_VISION_QUALITY = 0.78;
const CHARACTER_WEB_SEARCH_TIMEOUT_MS = 7000;

const DATA_IMAGE_STRIP_RE = /data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+|data:image\/[^\s"'<>]*/gi;
const THINK_BLOCK_RE = /<think>[\s\S]*?<\/think>/gi;

export class LandscapeWallpaperError extends Error {
  readonly code = 'NO_CHARACTER' as const;

  constructor(message = LANDSCAPE_UNSUPPORTED_MESSAGE) {
    super(message);
    this.name = 'LandscapeWallpaperError';
  }
}

export interface WallpaperCheerPromptBundle {
  systemPrompt: string;
  userPrompt: string;
}

export interface BuildWallpaperCheerPromptOptions {
  wallpaperName?: string;
  /** 用户手动纠正/指定的角色名（非空时强制按该角色原作性格与口癖生成） */
  manualCharacterName?: string;
  /** 可选的角色设定参考摘要（来自本地 LoreCard 或联网检索） */
  characterReference?: string;
  /** 当前请求是否附带壁纸图（纯文本模型手动指定角色时为 false） */
  hasImage?: boolean;
}

function cleanPlainPromptInput(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(DATA_IMAGE_STRIP_RE, '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function buildWallpaperCheerPrompt(
  wallpaperNameOrOptions?: string | BuildWallpaperCheerPromptOptions
): WallpaperCheerPromptBundle {
  const options: BuildWallpaperCheerPromptOptions = typeof wallpaperNameOrOptions === 'string'
    ? { wallpaperName: wallpaperNameOrOptions }
    : (wallpaperNameOrOptions ?? {});

  const safeName = cleanPlainPromptInput(options.wallpaperName, 40);
  const manualName = cleanPlainPromptInput(options.manualCharacterName, 40);
  const characterRef = cleanPlainPromptInput(options.characterReference, 260);
  const hasImage = options.hasImage !== false;

  if (manualName) {
    const systemLines = [
      '你是一位精通二次元、游戏、影视与偶像角色口吻还原的学习陪伴文案策划师。',
      `用户已明确确认当前陪伴角色为「${manualName}」。`,
      '请严格忠实于该角色的原作性格、标志性口癖、称呼习惯、世界观语感与人设关系，一次性为正在备战「考研英语二」的同学创作 15～20 条简短鲜活的专属应援台词，覆盖刷词连击（combo）、破纪录（record）、错题稳心态（stumble）、连续打卡（streak）、短暂休息（rest）与通用打气（general）。',
      hasImage
        ? '用户同时附带了当前使用的壁纸图片：请结合画面氛围微调语气，并顺带估算画中该角色脸部/双眼中心在整张原图中的归一化百分比坐标 "faceFocus": {"x": 0~100, "y": 0~100}（x=0最左、100最右，y=0最顶、100最底；若画面确实未露脸则返回 null）。'
        : '本次为纯文本模式（未附带图片）：请直接基于你对该角色的原作了解生成台词，并将 "faceFocus" 设为 null。',
      '严格遵守以下输出规范：',
      '1. 只输出一个合法 JSON 对象，不要包含 markdown 代码围栏（```）、思考过程、解释或前后寒暄。',
      '2. JSON 结构必须为：{"hasCharacter":true,"personaName":"角色名（2-12字，与用户确认角色一致）","personaTone":"简短气质标签（如：优雅傲娇 · 戏剧感）","faceFocus":{"x":50,"y":28}|null,"lines":[{"text":"单条台词（12-42字，不要带编号或引号）","scene":"combo|record|stumble|streak|rest|general"}]}。',
      '3. 因为用户已明确指定角色，hasCharacter 必须为 true，严禁拒识或 OOC；每条台词必须自然鲜活、有角色辨识度、适合手机顶部小气泡一眼看完；严禁输出任何图片链接或 Base64。'
    ];
    if (characterRef) {
      systemLines.splice(
        3,
        0,
        `【角色性格与口癖参考设定】${characterRef}（请充分融入以上设定并结合原作口吻创作）。`
      );
    }

    const userLines = [
      safeName
        ? `这是我当前正在使用的壁纸（${safeName}），我确认画中角色是「${manualName}」。`
        : `我确认当前壁纸陪伴角色是「${manualName}」。`,
      characterRef ? `补充角色设定参考：${characterRef}` : '',
      hasImage
        ? `请严格按「${manualName}」的原作性格、口癖与人设关系，结合壁纸氛围一次性生成 15～20 条考研英语二应援台词，并顺手给出脸部中心坐标 faceFocus，严格按 JSON 对象返回。`
        : `请严格按「${manualName}」的原作性格、口癖与人设关系，一次性生成 15～20 条考研英语二应援台词，faceFocus 返回 null，严格按 JSON 对象返回。`
    ].filter(Boolean);

    return {
      systemPrompt: systemLines.join('\n'),
      userPrompt: userLines.join('\n')
    };
  }

  const systemPrompt = [
    '你是一位擅长角色识别、人物口吻还原与氛围创作的学习陪伴文案策划师。',
    '用户将发来一张他正在使用的 App 壁纸。请先严格判断画面中是否清晰存在人物或具象角色：',
    '- 仅在画面中清晰存在人类（含真人偶像/写真）、动漫/游戏/影视角色，或具象拟人角色时：返回 "hasCharacter": true，准确识别该角色的称谓、性格特点、口癖与神态，一次性为正在备战「考研英语二」的同学创作 15～20 条简短鲜活的专属应援台词，覆盖刷词连击（combo）、破纪录（record）、错题稳心态（stumble）、连续打卡（streak）、短暂休息（rest）与通用打气（general）；并同时估算画面主要角色脸部/双眼中心在整张原图中的归一化百分比坐标 "faceFocus": {"x": 0~100, "y": 0~100}（x=0最左、100最右，y=0最顶、100最底；无清晰面部时为 null）。',
    '- 若画面为纯风景、自然风光、城市建筑、天空云海、星空、抽象渐变、花草静物等无人物壁纸：严禁强行拟人化凑台词！必须直接返回 "hasCharacter": false、"faceFocus": null 与空数组 "lines": []。',
    '严格遵守以下输出规范：',
    '1. 只输出一个合法 JSON 对象，不要包含 markdown 代码围栏（```）、思考过程、解释或前后寒暄。',
    '2. 有人物时 JSON 结构必须为：{"hasCharacter":true,"personaName":"角色名（2-12字）","personaTone":"简短气质标签（如：优雅傲娇 · 戏剧感）","faceFocus":{"x":50,"y":28},"lines":[{"text":"单条台词（12-42字，不要带编号或引号）","scene":"combo|record|stumble|streak|rest|general"}]}。',
    '3. 无人物/风景壁纸时 JSON 结构必须为：{"hasCharacter":false,"personaName":"","personaTone":"","faceFocus":null,"lines":[]}。',
    '4. 每条台词都必须自然鲜活、有记忆点、无空洞套话，适合在手机顶部小气泡里一眼看完；严禁输出任何图片链接或 Base64。'
  ].join('\n');

  const userPrompt = [
    safeName ? `这是我当前正在使用的壁纸（${safeName}）。` : '这是我当前正在使用的学习壁纸。',
    '请先判断画中是否清晰存在人物或具象角色：若是纯风景/无人物图请直接返回 hasCharacter:false 与空 lines；若有人物，请识别角色并一次性生成 15～20 条专属口吻的考研英语二学习应援台词，同时给出角色脸部中心坐标 faceFocus，严格按 JSON 对象格式返回。'
  ].join('\n');

  return { systemPrompt, userPrompt };
}

function stripFencesAndThinking(raw: string): string {
  let text = String(raw ?? '').replace(THINK_BLOCK_RE, '').trim();
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  if (fenceMatch && fenceMatch[1]) {
    text = fenceMatch[1].trim();
  }
  return text;
}

function extractBalancedJson(text: string): string | null {
  const startObj = text.indexOf('{');
  const startArr = text.indexOf('[');
  let start = -1;
  let openCh = '{';
  let closeCh = '}';
  if (startObj >= 0 && (startArr < 0 || startObj < startArr)) {
    start = startObj;
    openCh = '{';
    closeCh = '}';
  } else if (startArr >= 0) {
    start = startArr;
    openCh = '[';
    closeCh = ']';
  }
  if (start < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === openCh) {
      depth += 1;
    } else if (ch === closeCh) {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }
  return null;
}

function inferSceneFromText(text: string): WallpaperCheerScene {
  if (/连对|连击|手热|手感|连续答对|combo/i.test(text)) return 'combo';
  if (/纪录|记录|新高|最快|超神|突破/i.test(text)) return 'record';
  if (/错|失误|绊|别慌|没关系|稳住|排雷|再记/i.test(text)) return 'stumble';
  if (/打卡|坚持|连签|天了|每天|日复一日/i.test(text)) return 'streak';
  if (/休息|喝口水|歇|眨眼|伸个懒腰|放松|小憩/i.test(text)) return 'rest';
  return 'general';
}

function parsePlainTextFallbackLines(text: string): WallpaperCheerLine[] {
  const out: WallpaperCheerLine[] = [];
  const rawLines = text.split(/\r?\n/);
  for (let i = 0; i < rawLines.length; i += 1) {
    const cleaned = rawLines[i]
      .replace(DATA_IMAGE_STRIP_RE, '')
      .replace(/^\s*(?:[-*•·]|\d+[.)、:：])\s*/, '')
      .replace(/^["'“「『]+|["'”」』]+$/g, '')
      .trim();
    if (!cleaned || cleaned.length < 6 || cleaned.length > 100) continue;
    if (/^(?:hasCharacter|faceFocus|personaName|personaTone|lines|json|\{|\}|\[|\])$/i.test(cleaned)) continue;
    if (/^"?(?:hasCharacter|has_character|faceFocus|face_focus|personaName|personaTone|lines)"?\s*:/i.test(cleaned)) continue;
    out.push({
      id: `wcl_fb_${i + 1}`,
      text: cleaned,
      scene: inferSceneFromText(cleaned)
    });
  }
  return out;
}

function isExplicitNoCharacterFlag(value: unknown): boolean {
  if (value === false) return true;
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    return lower === 'false' || lower === 'no' || lower === '0';
  }
  return false;
}

export interface ParseWallpaperCheerMeta {
  wallpaperId: string;
  wallpaperName?: string;
  manualCharacterName?: string;
  fallbackFaceFocus?: WallpaperFaceFocus | null;
  model?: string;
  generatedAt?: number;
}

export interface ParsedWallpaperCheerOutcome {
  hasCharacter: boolean;
  pack: WallpaperCheerPack | null;
  faceFocus: WallpaperFaceFocus | null;
}

/**
 * 解析多模态/纯文本模型返回的专属应援台词与脸部焦点：
 * 1. 当未手动指定角色且模型返回 hasCharacter: false 时，严格返回 { hasCharacter: false, pack: null, faceFocus: null }；
 * 2. 严格解析并钳制 faceFocus 到 [0, 100]；
 * 3. 全链路经 sanitizeWallpaperCheerPack 清洗并剔除任何 Base64；不足 3 条时抛错以防脏数据覆盖旧词库。
 */
export function parseWallpaperCheerOutcome(
  rawText: string,
  meta: ParseWallpaperCheerMeta
): ParsedWallpaperCheerOutcome {
  const stripped = stripFencesAndThinking(rawText);
  if (!stripped) {
    throw new Error('AI 返回了空内容，未更新本地应援词库。');
  }

  const manualName = cleanPlainPromptInput(meta.manualCharacterName, 40);
  let explicitNoCharacter = false;
  let personaName = '';
  let personaTone = '';
  let faceFocus: WallpaperFaceFocus | null = null;
  let rawLines: unknown = null;

  const jsonCandidate = extractBalancedJson(stripped);
  if (jsonCandidate) {
    try {
      const parsed = JSON.parse(jsonCandidate) as unknown;
      if (Array.isArray(parsed)) {
        rawLines = parsed;
      } else if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        const hasCharVal = obj.hasCharacter ?? obj.has_character;
        if (!manualName && isExplicitNoCharacterFlag(hasCharVal)) {
          explicitNoCharacter = true;
        }
        const nameVal = obj.personaName ?? obj.persona ?? obj.character ?? obj.role ?? obj.name ?? obj.subject ?? obj.title;
        const toneVal = obj.personaTone ?? obj.tone ?? obj.style ?? obj.vibe ?? obj.mood;
        const focusVal = obj.faceFocus ?? obj.face_focus ?? obj.focus;
        if (typeof nameVal === 'string') personaName = nameVal;
        if (typeof toneVal === 'string') personaTone = toneVal;
        faceFocus = sanitizeWallpaperFaceFocus(focusVal);
        rawLines = obj.lines ?? obj.cheers ?? obj.quotes ?? obj.messages ?? obj.items ?? obj.data;
      }
    } catch {
      // JSON 轻度损坏时交由下方纯文本容错兜底
    }
  }

  if (explicitNoCharacter) {
    return {
      hasCharacter: false,
      pack: null,
      faceFocus: null
    };
  }

  const resolvedFocus = faceFocus ?? sanitizeWallpaperFaceFocus(meta.fallbackFaceFocus);
  const linesInput = Array.isArray(rawLines) && rawLines.length > 0
    ? rawLines
    : parsePlainTextFallbackLines(stripped);

  const sanitized = sanitizeWallpaperCheerPack({
    wallpaperId: meta.wallpaperId,
    wallpaperName: meta.wallpaperName,
    personaName: personaName || manualName || '壁纸专属搭子',
    personaTone,
    ...(manualName ? { manualCharacterName: manualName } : {}),
    ...(resolvedFocus ? { faceFocus: resolvedFocus } : {}),
    generatedAt: meta.generatedAt ?? Date.now(),
    model: meta.model,
    lines: linesInput
  });

  if (!sanitized || sanitized.lines.length < WALLPAPER_CHEER_MIN_LINES) {
    throw new Error('未能从返回结果中解析出足够的专属应援台词，旧词库保持不变，请稍后重试。');
  }

  return {
    hasCharacter: true,
    pack: sanitized,
    faceFocus: sanitized.faceFocus ?? null
  };
}

/**
 * 解析多模态模型返回的专属应援台词（兼容既有调用方）：
 * - 风景/无人物图（hasCharacter: false）时抛出 LandscapeWallpaperError；
 * - 有人物时返回清洗后的 WallpaperCheerPack（含 faceFocus 与 manualCharacterName）。
 */
export function parseWallpaperCheerResponse(
  rawText: string,
  meta: ParseWallpaperCheerMeta
): WallpaperCheerPack {
  const outcome = parseWallpaperCheerOutcome(rawText, meta);
  if (!outcome.hasCharacter || !outcome.pack) {
    throw new LandscapeWallpaperError();
  }
  return outcome.pack;
}

/** 将多模态调用常见错误转成清晰友好的中文提示 */
export function classifyVisionCheerError(rawError: string): string {
  const msg = String(rawError ?? '').trim();
  if (!msg) return '壁纸识图失败，请稍后重试（原有应援词库未受影响）。';
  if (/(?:image_url|vision|multimodal|image input|does not support image|unsupported.*image|cannot read image|not.*vision)/i.test(msg)) {
    return '当前云端模型接口不支持图片输入，请在「AI」页面切换支持识图的模型（如 DeepSeek-Flash / Gemini / GPT-4o / Claude / Qwen-VL）后再试。';
  }
  if (/（400）|\b400\b|（422）|\b422\b/.test(msg)) {
    return `云端接口拒绝了本次识图请求（${msg}），该模型可能不支持多模态图片输入，建议切换支持识图的云端模型重试。`;
  }
  if (/超时|timeout/i.test(msg)) {
    return '壁纸识图请求超时，已自动中断（原有词库未受影响），请检查网络后重试。';
  }
  return msg;
}

function isImageUnsupportedError(rawError: string): boolean {
  const msg = String(rawError ?? '').trim();
  return /(?:image_url|vision|multimodal|image input|does not support image|unsupported.*image|cannot read image|not.*vision)/i.test(msg);
}

async function prepareInMemoryVisionImage(dataUrl: string): Promise<string> {
  // 仅在内存临时压缩，绝不落盘到 localStorage 或 IndexedDB
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return dataUrl;
  }
  try {
    const compressed = await compressChatImageFromSource(dataUrl, {
      maxEdge: WALLPAPER_VISION_MAX_EDGE,
      quality: WALLPAPER_VISION_QUALITY,
      thumbEdge: 128
    });
    if (compressed?.dataUrl && compressed.dataUrl.startsWith('data:image/')) {
      return compressed.dataUrl;
    }
  } catch {
    // 压缩异常时温和回退原内存 dataUrl
  }
  return dataUrl;
}

export interface CharacterReferenceResolution {
  summary: string;
  source: 'lore_card' | 'web_search' | 'none';
}

/**
 * 为手动指定的角色名优先查找本地角色设定卡（examStorage），未命中且开启联网搜索时尝试 1 次轻量性格/口癖检索；
 * 任何未配置或失败情况一律静默降级为 none，绝不阻塞生成流程。
 */
export async function resolveCharacterReference(params: {
  characterName: string;
  loreCards?: LoreCard[];
  webSearchConfig?: WebSearchConfig | null;
  webSearchFetcher?: WebSearchFetcher;
}): Promise<CharacterReferenceResolution> {
  const cleanName = cleanPlainPromptInput(params.characterName, 40);
  if (!cleanName) return { summary: '', source: 'none' };

  try {
    const cards = Array.isArray(params.loreCards) ? params.loreCards : getLoreCards();
    const tokens = cleanName
      .split(/[\s/·•,，、|]+/)
      .map((item) => item.trim())
      .filter((item) => item.length >= 2 && item.toLowerCase() !== cleanName.toLowerCase());
    const matched = findLoreCardByKeyword(cards, cleanName, ...tokens);
    if (matched?.summary?.trim()) {
      return {
        summary: cleanPlainPromptInput(matched.summary, 240),
        source: 'lore_card'
      };
    }
  } catch {
    // 本地设定卡读取异常时静默降级
  }

  const wsCfg = params.webSearchConfig;
  if (wsCfg && canUseWebSearch(wsCfg)) {
    try {
      const searchRes = await searchWebLore(wsCfg, `${cleanName} 角色 性格 口癖 人设`, {
        fetcher: params.webSearchFetcher,
        timeoutMs: CHARACTER_WEB_SEARCH_TIMEOUT_MS
      });
      if (searchRes.ok && searchRes.summary.trim()) {
        return {
          summary: cleanPlainPromptInput(searchRes.summary, 240),
          source: 'web_search'
        };
      }
    } catch {
      // 联网检索异常时静默降级直连模型知识库
    }
  }

  return { summary: '', source: 'none' };
}

export interface GenerateWallpaperCheerResult {
  ok: boolean;
  rejectedAsLandscape?: boolean;
  pack?: WallpaperCheerPack;
  error?: string;
}

/**
 * 执行一次显式触发的壁纸识图 / 手动指定角色 → 专属应援台词库生成：
 * - 严禁自动调用；
 * - 自动识图模式仅在内存读取/压缩图片发给当前云端多模态模型；纯风景图严格返回 rejectedAsLandscape: true；
 * - 手动指定角色模式优先检索本地设定卡与可选联网搜索；若模型支持识图则附带壁纸图并校准 faceFocus，若仅纯文本则允许凭角色名照常生成；
 * - 任何校验失败、网络异常或解析失败都绝不覆盖旧词库。
 */
export async function generateWallpaperCheerLines(params: {
  wallpaperDataUrl: string;
  wallpaperId: string;
  wallpaperName?: string;
  aiConfig: AiConfig;
  requestId?: string;
  manualCharacterName?: string;
  fallbackFaceFocus?: WallpaperFaceFocus | null;
  loreCards?: LoreCard[];
  webSearchConfig?: WebSearchConfig | null;
  webSearchFetcher?: WebSearchFetcher;
}): Promise<GenerateWallpaperCheerResult> {
  const manualName = cleanPlainPromptInput(params.manualCharacterName, 40);
  const dataUrl = typeof params.wallpaperDataUrl === 'string' ? params.wallpaperDataUrl.trim() : '';
  const hasValidImage = Boolean(dataUrl && dataUrl.startsWith('data:image/'));

  if (!hasValidImage) {
    return {
      ok: false,
      error: '当前还没有启用自定义壁纸，请先在「外观 → 自定义背景」导入或选择一张壁纸。'
    };
  }

  const vision = getVisionStatus(params.aiConfig);
  const useVisionWithManual = Boolean(manualName) && vision.supported;
  const allowTextOnlyManual = Boolean(manualName) && !vision.supported && canUseCloud(params.aiConfig);

  if (!manualName && !vision.supported) {
    return {
      ok: false,
      error: vision.reason || '当前模型不支持多模态识图，请在「AI」页面配置支持识图的云端模型并开启联网。'
    };
  }

  if (manualName && !useVisionWithManual && !allowTextOnlyManual) {
    return {
      ok: false,
      error: vision.reason || '请先在「AI」页面配置云端 API 并开启联网开关，再按指定角色生成专属应援词。'
    };
  }

  const refResolution = manualName
    ? await resolveCharacterReference({
      characterName: manualName,
      loreCards: params.loreCards,
      webSearchConfig: params.webSearchConfig,
      webSearchFetcher: params.webSearchFetcher
    })
    : { summary: '', source: 'none' as const };

  const attachImage = !manualName || useVisionWithManual;

  const invokeModel = async (withImage: boolean) => {
    const { systemPrompt, userPrompt } = buildWallpaperCheerPrompt({
      wallpaperName: params.wallpaperName,
      manualCharacterName: manualName || undefined,
      characterReference: refResolution.summary || undefined,
      hasImage: withImage
    });
    const now = Date.now();
    if (withImage) {
      const visionImageUrl = await prepareInMemoryVisionImage(dataUrl);
      const tmpImageId = 'wp_cheer_mem_img';
      return streamChat(
        params.aiConfig,
        [
          {
            role: 'user',
            content: userPrompt,
            at: now,
            images: [
              {
                imageId: tmpImageId,
                mimeType: visionImageUrl.startsWith('data:image/webp')
                  ? 'image/webp'
                  : visionImageUrl.startsWith('data:image/png')
                    ? 'image/png'
                    : 'image/jpeg',
                width: WALLPAPER_VISION_MAX_EDGE,
                height: WALLPAPER_VISION_MAX_EDGE,
                sizeBytes: visionImageUrl.length,
                createdAt: now
              }
            ]
          }
        ],
        systemPrompt,
        () => {
          // 一次性 JSON 收集，无需逐字抖动写盘
        },
        {
          maxTokens: 2048,
          timeoutMs: WALLPAPER_CHEER_TIMEOUT_MS,
          requestId: params.requestId || WALLPAPER_CHEER_REQUEST_ID,
          visionEnabled: true,
          imageDataUrls: { [tmpImageId]: visionImageUrl }
        }
      );
    }

    return streamChat(
      params.aiConfig,
      [
        {
          role: 'user',
          content: userPrompt,
          at: now
        }
      ],
      systemPrompt,
      () => {
        // 一次性 JSON 收集，无需逐字抖动写盘
      },
      {
        maxTokens: 2048,
        timeoutMs: WALLPAPER_CHEER_TIMEOUT_MS,
        requestId: params.requestId || WALLPAPER_CHEER_REQUEST_ID,
        visionEnabled: false
      }
    );
  };

  let res = await invokeModel(attachImage);

  // 手动指定角色时，若远端接口实际拒绝图片输入，自动降级为纯文本重试一次，确保不阻塞
  if (manualName && attachImage && !res.ok && !res.text.trim() && isImageUnsupportedError(res.error || '')) {
    res = await invokeModel(false);
  }

  if (!res.ok && !res.text.trim()) {
    return {
      ok: false,
      error: classifyVisionCheerError(res.error || '')
    };
  }

  try {
    const outcome = parseWallpaperCheerOutcome(res.text, {
      wallpaperId: params.wallpaperId,
      wallpaperName: params.wallpaperName,
      manualCharacterName: manualName || undefined,
      fallbackFaceFocus: manualName ? params.fallbackFaceFocus : null,
      model: params.aiConfig.model,
      generatedAt: Date.now()
    });
    if (!outcome.hasCharacter || !outcome.pack) {
      return {
        ok: false,
        rejectedAsLandscape: true,
        error: LANDSCAPE_UNSUPPORTED_MESSAGE
      };
    }
    return { ok: true, pack: outcome.pack };
  } catch (err) {
    if (err instanceof LandscapeWallpaperError) {
      return {
        ok: false,
        rejectedAsLandscape: true,
        error: LANDSCAPE_UNSUPPORTED_MESSAGE
      };
    }
    return {
      ok: false,
      error: (err as Error)?.message || '专属应援台词解析失败，旧词库未受影响，请重试。'
    };
  }
}
