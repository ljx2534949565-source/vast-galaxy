export type WallpaperCheerScene = 'general' | 'combo' | 'record' | 'stumble' | 'streak' | 'rest';

export interface WallpaperCheerLine {
  id: string;
  text: string;
  scene?: WallpaperCheerScene;
}

export interface WallpaperFaceFocus {
  /** 归一化水平坐标 0~100（百分比，用于设置页预览图与缩略图自动露脸） */
  x: number;
  /** 归一化垂直坐标 0~100（百分比，用于设置页预览图与缩略图自动露脸） */
  y: number;
}

export interface WallpaperCheerPack {
  /** 关联壁纸的轻量指纹/ID（纯文本，严禁 Base64） */
  wallpaperId: string;
  /** 可选壁纸名称（如 "壁纸 1"） */
  wallpaperName?: string;
  /** AI 识别出的画中角色/主题称谓 */
  personaName: string;
  /** AI 提炼的简短气质/口吻标签 */
  personaTone?: string;
  /** 用户手动纠正/指定的角色名（纯文本，0 Base64，兼容备份） */
  manualCharacterName?: string;
  /** 人物脸部/双眼中心归一化坐标（0~100，仅用于设置页预览与历史缩略图；缺省回退 50% 50%） */
  faceFocus?: WallpaperFaceFocus | null;
  /** 生成时间戳 */
  generatedAt: number;
  /** 生成所用模型名（纯文本） */
  model?: string;
  /** 15–20 条纯文本应援台词 */
  lines: WallpaperCheerLine[];
}

/** 按壁纸轻量 ID 索引的多壁纸专属应援词库缓存（纯文本，严禁存入任何 Base64） */
export type WallpaperCheerMap = Record<string, WallpaperCheerPack>;

export type CheerEventKind = 'combo' | 'record' | 'nemesis' | 'stumble' | 'streak';

export interface CheerEvent {
  kind: CheerEventKind;
  combo?: number;
  streak?: number;
  word?: string;
}

export interface CheerConfig {
  cheerEnabled: boolean;
  wallpaperCheer?: WallpaperCheerPack | null;
}

export interface CheerMessage {
  id: number;
  kind: CheerEventKind;
  tag: string;
  text: string;
  tone: 'accent' | 'success' | 'warm';
  /** 来自壁纸专属应援库时的角色/主题称谓 */
  persona?: string;
  /** 来源标记 */
  source?: 'wallpaper';
}

export const WALLPAPER_CHEER_MAX_LINES = 24;
export const WALLPAPER_CHEER_MAX_PACKS = 50;

export const WALLPAPER_CHEER_SCENE_LABELS: Record<WallpaperCheerScene, string> = {
  general: '通用',
  combo: '连击',
  record: '纪录',
  stumble: '稳住',
  streak: '打卡',
  rest: '小憩'
};

let cheerSeq = 0;

const DATA_IMAGE_STRIP_RE = /data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+|data:image\/[^\s"'<>]*/gi;
const VALID_WALLPAPER_SCENES = new Set<WallpaperCheerScene>([
  'general',
  'combo',
  'record',
  'stumble',
  'streak',
  'rest'
]);

function stripBase64Plain(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(DATA_IMAGE_STRIP_RE, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/** 递归检测任意对象中是否误含 data:image/ Base64 图片（用于持久化防线守卫） */
export function containsBase64ImageString(value: unknown): boolean {
  if (typeof value === 'string') {
    return /data:image\//i.test(value);
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsBase64ImageString(item));
  }
  if (value && typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).some((v) => containsBase64ImageString(v));
  }
  return false;
}

function parseFocusCoordinate(raw: unknown): number | null {
  let num: number;
  if (typeof raw === 'number') {
    num = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^-?\d+(?:\.\d+)?$/.test(trimmed)) return null;
    num = Number(trimmed);
  } else {
    return null;
  }
  if (!Number.isFinite(num)) return null;
  const clamped = Math.min(100, Math.max(0, num));
  return Math.round(clamped * 10) / 10;
}

/**
 * 校验并安全钳制人物脸部焦点坐标到 [0, 100]：
 * - 非对象、缺字段或任意坐标非有限数值时返回 null；
 * - 越界负数/大于 100 统一钳制到 0..100，并保留 1 位小数，纯数字零 Base64。
 */
export function sanitizeWallpaperFaceFocus(value: unknown): WallpaperFaceFocus | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const rec = value as Record<string, unknown>;
  const x = parseFocusCoordinate(rec.x);
  const y = parseFocusCoordinate(rec.y);
  if (x === null || y === null) return null;
  return { x, y };
}

/** 将壁纸脸部焦点转换为 CSS object-position / background-position 值，缺省优雅回退 50% 50% */
export function formatWallpaperFocusPosition(focus?: WallpaperFaceFocus | null): string {
  const clean = sanitizeWallpaperFaceFocus(focus);
  if (!clean) return '50% 50%';
  return `${clean.x}% ${clean.y}%`;
}

export function normalizeWallpaperCheerScene(value: unknown): WallpaperCheerScene {
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (VALID_WALLPAPER_SCENES.has(lower as WallpaperCheerScene)) {
      return lower as WallpaperCheerScene;
    }
    if (lower === 'nemesis') return 'record';
    if (lower === 'break' || lower === 'relax') return 'rest';
    if (lower === 'checkin' || lower === 'daily') return 'streak';
    if (lower === 'mistake' || lower === 'wrong') return 'stumble';
  }
  return 'general';
}

/**
 * 清洗并归一化壁纸专属应援词库：
 * - 强制剥离所有 Base64 图片数据（wallpaperId 严禁为 data:image/）；
 * - 去重、截断（最多 24 条），每条台词纯文本且长度在 1..120 字；
 * - 若清洗后无有效台词则返回 null。
 */
export function sanitizeWallpaperCheerPack(value: unknown): WallpaperCheerPack | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const rawLines = Array.isArray(raw.lines) ? raw.lines : [];
  if (rawLines.length === 0) return null;

  const lines: WallpaperCheerLine[] = [];
  const seenText = new Set<string>();
  const seenId = new Set<string>();

  for (let idx = 0; idx < rawLines.length; idx += 1) {
    const entry = rawLines[idx];
    let rawText = '';
    let rawId = '';
    let rawScene: unknown = 'general';

    if (typeof entry === 'string') {
      rawText = entry;
    } else if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const rec = entry as Record<string, unknown>;
      rawText = typeof rec.text === 'string'
        ? rec.text
        : typeof rec.line === 'string'
          ? rec.line
          : typeof rec.content === 'string'
            ? rec.content
            : '';
      rawId = typeof rec.id === 'string' ? rec.id : '';
      rawScene = rec.scene ?? rec.kind ?? rec.type ?? 'general';
    }

    const text = stripBase64Plain(rawText, 120)
      .replace(/^\s*(?:[-*•·]|\d+[.)、:：])\s*/, '')
      .replace(/^["'“「『]+|["'”」』]+$/g, '')
      .trim();
    if (!text) continue;
    const dedupKey = text.toLowerCase();
    if (seenText.has(dedupKey)) continue;
    seenText.add(dedupKey);

    let id = stripBase64Plain(rawId, 60);
    if (!id || seenId.has(id)) {
      id = `wcl_${idx + 1}_${lines.length + 1}`;
      while (seenId.has(id)) id += '_x';
    }
    seenId.add(id);

    lines.push({
      id,
      text,
      scene: normalizeWallpaperCheerScene(rawScene)
    });
    if (lines.length >= WALLPAPER_CHEER_MAX_LINES) break;
  }

  if (lines.length === 0) return null;

  const rawWpId = typeof raw.wallpaperId === 'string' ? raw.wallpaperId.trim() : '';
  const wallpaperId = /^data:/i.test(rawWpId)
    ? ''
    : stripBase64Plain(rawWpId, 80);
  const wallpaperName = stripBase64Plain(raw.wallpaperName, 40);
  const manualCharacterName = stripBase64Plain(raw.manualCharacterName, 40);
  const personaName = stripBase64Plain(raw.personaName, 32)
    || (manualCharacterName ? manualCharacterName.slice(0, 32) : '壁纸专属搭子');
  const personaTone = stripBase64Plain(raw.personaTone, 64);
  const faceFocus = sanitizeWallpaperFaceFocus(raw.faceFocus);
  const model = stripBase64Plain(raw.model, 64);
  const generatedAt = typeof raw.generatedAt === 'number' && Number.isFinite(raw.generatedAt) && raw.generatedAt >= 0
    ? Math.floor(raw.generatedAt)
    : 0;

  return {
    wallpaperId: wallpaperId || 'wp_custom',
    ...(wallpaperName ? { wallpaperName } : {}),
    personaName,
    ...(personaTone ? { personaTone } : {}),
    ...(manualCharacterName ? { manualCharacterName } : {}),
    ...(faceFocus ? { faceFocus } : {}),
    generatedAt,
    ...(model ? { model } : {}),
    lines
  };
}

/**
 * 清洗并归一化多壁纸专属应援词库字典（wallpaperId → WallpaperCheerPack）：
 * - 强制拒绝任何 Base64 / data:image key 或内容；
 * - 同步把旧版单对象 legacyPack 自动迁移进字典（若同 ID 已存在则以字典内新版为准）；
 * - 保证每个条目的键名与 pack.wallpaperId 严格一致，并限制最大条目数保护本机配额。
 */
export function sanitizeWallpaperCheerMap(
  value: unknown,
  legacyPack?: unknown
): WallpaperCheerMap {
  const entries: Array<[string, WallpaperCheerPack]> = [];
  const indexByKey = new Map<string, number>();

  const upsert = (rawKey: string, pack: WallpaperCheerPack, overwrite: boolean) => {
    const cleanKey = /^data:/i.test(rawKey.trim()) ? '' : stripBase64Plain(rawKey, 80);
    const key = cleanKey && cleanKey !== 'wp_custom' ? cleanKey : pack.wallpaperId;
    if (!key || /^data:/i.test(key)) return;
    const normalized: WallpaperCheerPack = { ...pack, wallpaperId: key };
    const existingIdx = indexByKey.get(key);
    if (existingIdx !== undefined) {
      if (overwrite) entries[existingIdx] = [key, normalized];
      return;
    }
    indexByKey.set(key, entries.length);
    entries.push([key, normalized]);
  };

  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [rawKey, rawPack] of Object.entries(value as Record<string, unknown>)) {
      if (/^data:/i.test(rawKey.trim())) continue;
      const clean = sanitizeWallpaperCheerPack(rawPack);
      if (!clean) continue;
      upsert(rawKey, clean, true);
    }
  }

  const migratedLegacy = sanitizeWallpaperCheerPack(legacyPack);
  if (migratedLegacy) {
    upsert(migratedLegacy.wallpaperId, migratedLegacy, false);
  }

  const bounded = entries.length > WALLPAPER_CHEER_MAX_PACKS
    ? [...entries]
      .sort((a, b) => (b[1].generatedAt || 0) - (a[1].generatedAt || 0))
      .slice(0, WALLPAPER_CHEER_MAX_PACKS)
    : entries;

  const out: WallpaperCheerMap = {};
  for (const [key, pack] of bounded) {
    out[key] = pack;
  }
  return out;
}

/** 按当前激活壁纸 ID 精准解析对应专属应援词库；未命中时返回 null，不串用其他壁纸词库 */
export function resolveWallpaperCheerPack(
  map: WallpaperCheerMap | null | undefined,
  wallpaperId?: string | null
): WallpaperCheerPack | null {
  if (!map || typeof map !== 'object') return null;
  const key = typeof wallpaperId === 'string' ? wallpaperId.trim() : '';
  if (!key || /^data:/i.test(key)) return null;
  const hit = map[key];
  if (!hit || !Array.isArray(hit.lines) || hit.lines.length === 0) return null;
  return hit;
}

/** 连对里程碑：5, 10, 15, 20, 30, 40, 50... */
export function isComboMilestone(combo: number): boolean {
  if (!Number.isInteger(combo) || combo < 5) return false;
  if (combo <= 20) return combo % 5 === 0;
  return combo % 10 === 0;
}

function fillTemplate(template: string, event: CheerEvent): string {
  return template
    .replace(/\{combo\}/g, event.combo !== undefined ? String(event.combo) : '')
    .replace(/\{streak\}/g, event.streak !== undefined ? String(event.streak) : '')
    .replace(/\{word\}/g, event.word !== undefined ? event.word : '');
}

function wallpaperCandidatesFor(event: CheerEvent, pack: WallpaperCheerPack): string[] {
  const targetScene: WallpaperCheerScene = event.kind === 'nemesis' ? 'record' : event.kind;
  const matched = pack.lines
    .filter((item) => item.scene === targetScene || item.scene === 'general' || item.scene === 'rest')
    .map((item) => item.text);
  // 若匹配场景的候选 >= 3 条则优先从中轮播，否则放宽至整个专属台词库保证丰富不重复
  if (matched.length >= 3) return matched;
  return pack.lines.map((item) => item.text);
}

function pickFromList(lines: string[], event: CheerEvent, lastText?: string, rng: () => number = Math.random): string | null {
  const rendered = lines.map((line) => fillTemplate(line, event)).filter((line) => line.length > 0);
  if (rendered.length === 0) return null;
  const pool = lastText && rendered.length > 1
    ? rendered.filter((line) => line !== lastText)
    : rendered;
  const finalPool = pool.length > 0 ? pool : rendered;
  const idx = Math.min(finalPool.length - 1, Math.max(0, Math.floor(rng() * finalPool.length)));
  return finalPool[idx] ?? finalPool[0];
}

function metaFor(event: CheerEvent): { tag: string; tone: CheerMessage['tone'] } {
  switch (event.kind) {
    case 'combo':
      return {
        tag: event.combo !== undefined ? `连对 ${event.combo}` : '连对达成',
        tone: 'accent'
      };
    case 'record':
      return { tag: '新纪录', tone: 'success' };
    case 'nemesis':
      return { tag: '宿敌斩杀', tone: 'success' };
    case 'stumble':
      return { tag: '稳住节奏', tone: 'warm' };
    case 'streak':
      return {
        tag: event.streak !== undefined ? `坚持 ${event.streak} 天` : '连续打卡',
        tone: 'accent'
      };
  }
}

/**
 * 纯粹基于「壁纸专属应援词库」本地零耗费轮播：
 * - 总开关关闭或尚未生成壁纸专属词库时，优雅静默返回 null，绝不弹出临时默认预设。
 */
export function pickCheerMessage(
  event: CheerEvent,
  config: CheerConfig,
  lastText?: string,
  rng: () => number = Math.random
): CheerMessage | null {
  if (!config || config.cheerEnabled === false) return null;

  const wpPack = config.wallpaperCheer && Array.isArray(config.wallpaperCheer.lines) && config.wallpaperCheer.lines.length > 0
    ? config.wallpaperCheer
    : null;
  if (!wpPack) return null;

  const text = pickFromList(wallpaperCandidatesFor(event, wpPack), event, lastText, rng);
  if (!text) return null;

  const { tag, tone } = metaFor(event);

  cheerSeq += 1;
  return {
    id: cheerSeq,
    kind: event.kind,
    tag,
    text,
    tone,
    source: 'wallpaper',
    ...(wpPack.personaName ? { persona: wpPack.personaName } : {})
  };
}
