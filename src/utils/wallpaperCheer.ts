/**
 * 壁纸人物识图 → 专属口吻应援台词库生成管线（1 次识图、平时 0 耗费本地轮播）。
 *
 * 铁律：
 * 1. 严禁静默自动调用，必须由用户明确点击触发。
 * 2. 仅在内存中读取并按需压缩当前壁纸图发给云端多模态接口，严禁将任何 Base64 写入 localStorage 或备份。
 * 3. 未配置云端 API、当前仅本地纯文本模型、或接口不支持图片输入时，返回清晰友好的错误提示，绝不卡死或覆盖旧词库。
 */
import { getVisionStatus, type AiConfig } from '@/utils/ai';
import {
  sanitizeWallpaperCheerPack,
  type WallpaperCheerLine,
  type WallpaperCheerPack,
  type WallpaperCheerScene
} from '@/utils/cheer';
import { streamChat } from '@/utils/cloudStream';
import { compressChatImageFromSource } from '@/utils/photo';

export const WALLPAPER_CHEER_REQUEST_ID = 'wallpaper_cheer_vision';
export const WALLPAPER_CHEER_MIN_LINES = 3;
export const WALLPAPER_CHEER_TIMEOUT_MS = 90000;
const WALLPAPER_VISION_MAX_EDGE = 768;
const WALLPAPER_VISION_QUALITY = 0.78;

const DATA_IMAGE_STRIP_RE = /data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+|data:image\/[^\s"'<>]*/gi;
const THINK_BLOCK_RE = /<think>[\s\S]*?<\/think>/gi;

export interface WallpaperCheerPromptBundle {
  systemPrompt: string;
  userPrompt: string;
}

export function buildWallpaperCheerPrompt(wallpaperName?: string): WallpaperCheerPromptBundle {
  const safeName = typeof wallpaperName === 'string'
    ? wallpaperName.replace(DATA_IMAGE_STRIP_RE, '').trim().slice(0, 40)
    : '';

  const systemPrompt = [
    '你是一位擅长角色口吻还原与氛围创作的学习陪伴文案策划师。',
    '用户将发来一张他正在使用的 App 壁纸（可能是动漫/游戏/二次元角色、真人偶像、萌宠、风景或静物）。',
    '请先观察画面主体与整体气质：',
    '- 若画面中有动漫/游戏/影视/二次元或真人角色：准确捕捉该角色的性格特点、称呼习惯、标志性口吻与神态；',
    '- 若画面是萌宠：用活泼贴心的宠物拟人口吻；',
    '- 若画面是风景/建筑/静物：顺势拟人化或以契合画面意境的温柔/洒脱口吻陪伴。',
    '一次性为正在备战「考研英语二」的同学创作 15～20 条简短鲜活的专属应援台词，覆盖刷词连击（combo）、破纪录（record）、错题稳心态（stumble）、连续打卡（streak）、短暂休息（rest）与通用打气（general）。',
    '严格遵守以下输出规范：',
    '1. 只输出一个合法 JSON 对象，不要包含 markdown 代码围栏（```）、思考过程、解释或前后寒暄。',
    '2. JSON 结构必须为：{"personaName":"角色名或画面主题（2-12字）","personaTone":"简短气质标签（如：优雅傲娇 · 戏剧感）","lines":[{"text":"单条台词（12-42字，不要带编号或引号）","scene":"combo|record|stumble|streak|rest|general"}]}。',
    '3. 每条台词都必须自然鲜活、有记忆点、无空洞套话，适合在手机顶部小气泡里一眼看完；严禁输出任何图片链接或 Base64。'
  ].join('\n');

  const userPrompt = [
    safeName ? `这是我当前正在使用的壁纸（${safeName}）。` : '这是我当前正在使用的学习壁纸。',
    '请识别画中人物或画面意境，一次性生成 15～20 条专属口吻的考研英语二学习应援台词，并严格按 JSON 对象格式返回。'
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
    if (/^(?:personaName|personaTone|lines|json|\{|\}|\[|\])$/i.test(cleaned)) continue;
    if (/^"?(?:personaName|personaTone|lines)"?\s*:/i.test(cleaned)) continue;
    out.push({
      id: `wcl_fb_${i + 1}`,
      text: cleaned,
      scene: inferSceneFromText(cleaned)
    });
  }
  return out;
}

export interface ParseWallpaperCheerMeta {
  wallpaperId: string;
  wallpaperName?: string;
  model?: string;
  generatedAt?: number;
}

/**
 * 解析多模态模型返回的专属应援台词：
 * 1. 优先严格解析 JSON 对象（支持常见字段别名与纯字符串数组）；
 * 2. 若模型忽略格式输出分条文本，温和兜底提取纯文本台词；
 * 3. 全链路经 sanitizeWallpaperCheerPack 清洗并剔除任何 Base64；不足 3 条时抛错以防脏数据覆盖旧词库。
 */
export function parseWallpaperCheerResponse(
  rawText: string,
  meta: ParseWallpaperCheerMeta
): WallpaperCheerPack {
  const stripped = stripFencesAndThinking(rawText);
  if (!stripped) {
    throw new Error('AI 返回了空内容，未更新本地应援词库。');
  }

  let personaName = '';
  let personaTone = '';
  let rawLines: unknown = null;

  const jsonCandidate = extractBalancedJson(stripped);
  if (jsonCandidate) {
    try {
      const parsed = JSON.parse(jsonCandidate) as unknown;
      if (Array.isArray(parsed)) {
        rawLines = parsed;
      } else if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        const nameVal = obj.personaName ?? obj.persona ?? obj.character ?? obj.role ?? obj.name ?? obj.subject ?? obj.title;
        const toneVal = obj.personaTone ?? obj.tone ?? obj.style ?? obj.vibe ?? obj.mood;
        if (typeof nameVal === 'string') personaName = nameVal;
        if (typeof toneVal === 'string') personaTone = toneVal;
        rawLines = obj.lines ?? obj.cheers ?? obj.quotes ?? obj.messages ?? obj.items ?? obj.data;
      }
    } catch {
      // JSON 轻度损坏时交由下方纯文本容错兜底
    }
  }

  const linesInput = Array.isArray(rawLines) && rawLines.length > 0
    ? rawLines
    : parsePlainTextFallbackLines(stripped);

  const sanitized = sanitizeWallpaperCheerPack({
    wallpaperId: meta.wallpaperId,
    wallpaperName: meta.wallpaperName,
    personaName: personaName || '壁纸专属搭子',
    personaTone,
    generatedAt: meta.generatedAt ?? Date.now(),
    model: meta.model,
    lines: linesInput
  });

  if (!sanitized || sanitized.lines.length < WALLPAPER_CHEER_MIN_LINES) {
    throw new Error('未能从返回结果中解析出足够的专属应援台词，旧词库保持不变，请稍后重试。');
  }

  return sanitized;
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

export interface GenerateWallpaperCheerResult {
  ok: boolean;
  pack?: WallpaperCheerPack;
  error?: string;
}

/**
 * 执行一次显式触发的壁纸识图 → 专属应援台词库生成：
 * - 严禁自动调用；
 * - 仅在内存读取/压缩图片发给当前云端多模态模型；
 * - 任何校验失败、网络异常或解析失败都绝不覆盖旧词库。
 */
export async function generateWallpaperCheerLines(params: {
  wallpaperDataUrl: string;
  wallpaperId: string;
  wallpaperName?: string;
  aiConfig: AiConfig;
  requestId?: string;
}): Promise<GenerateWallpaperCheerResult> {
  const dataUrl = typeof params.wallpaperDataUrl === 'string' ? params.wallpaperDataUrl.trim() : '';
  if (!dataUrl || !dataUrl.startsWith('data:image/')) {
    return {
      ok: false,
      error: '当前还没有启用自定义壁纸，请先在「外观 → 自定义背景」导入或选择一张壁纸。'
    };
  }

  const vision = getVisionStatus(params.aiConfig);
  if (!vision.supported) {
    return {
      ok: false,
      error: vision.reason || '当前模型不支持多模态识图，请在「AI」页面配置支持识图的云端模型并开启联网。'
    };
  }

  const visionImageUrl = await prepareInMemoryVisionImage(dataUrl);
  const { systemPrompt, userPrompt } = buildWallpaperCheerPrompt(params.wallpaperName);
  const tmpImageId = 'wp_cheer_mem_img';
  const now = Date.now();

  const res = await streamChat(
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

  if (!res.ok && !res.text.trim()) {
    return {
      ok: false,
      error: classifyVisionCheerError(res.error || '')
    };
  }

  try {
    const pack = parseWallpaperCheerResponse(res.text, {
      wallpaperId: params.wallpaperId,
      wallpaperName: params.wallpaperName,
      model: params.aiConfig.model,
      generatedAt: Date.now()
    });
    return { ok: true, pack };
  } catch (err) {
    return {
      ok: false,
      error: (err as Error)?.message || '专属应援台词解析失败，旧词库未受影响，请重试。'
    };
  }
}
