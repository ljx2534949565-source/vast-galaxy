export type CheerStyle = 'catgirl' | 'gentle' | 'coach' | 'custom';

export type CheerSourceMode = 'wallpaper_first' | 'mixed' | 'default_only';

export type WallpaperCheerScene = 'general' | 'combo' | 'record' | 'stumble' | 'streak' | 'rest';

export interface WallpaperCheerLine {
  id: string;
  text: string;
  scene?: WallpaperCheerScene;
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
  /** 生成时间戳 */
  generatedAt: number;
  /** 生成所用模型名（纯文本） */
  model?: string;
  /** 15–20 条纯文本应援台词 */
  lines: WallpaperCheerLine[];
}

export interface CheerCustomLines {
  combo: string;
  record: string;
  stumble: string;
  streak: string;
}

export type CheerEventKind = 'combo' | 'record' | 'nemesis' | 'stumble' | 'streak';

export interface CheerEvent {
  kind: CheerEventKind;
  combo?: number;
  streak?: number;
  word?: string;
}

export interface CheerConfig {
  cheerEnabled: boolean;
  cheerStyle: CheerStyle;
  cheerCustom: CheerCustomLines;
  cheerSourceMode?: CheerSourceMode;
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
  source?: 'wallpaper' | 'default';
}

export const WALLPAPER_CHEER_MAX_LINES = 24;
export const DEFAULT_CHEER_SOURCE_MODE: CheerSourceMode = 'wallpaper_first';

export const CHEER_SOURCE_OPTIONS: ReadonlyArray<{
  value: CheerSourceMode;
  label: string;
  desc: string;
}> = [
  { value: 'wallpaper_first', label: '壁纸专属优先', desc: '优先轮播当前壁纸定制口吻，无词库时自动回退默认应援' },
  { value: 'mixed', label: '混合轮播', desc: '壁纸专属口吻与下方默认风格交替出现' },
  { value: 'default_only', label: '仅默认应援', desc: '仅使用下方选定的默认风格或自定义台词' }
];

export const WALLPAPER_CHEER_SCENE_LABELS: Record<WallpaperCheerScene, string> = {
  general: '通用',
  combo: '连击',
  record: '纪录',
  stumble: '稳住',
  streak: '打卡',
  rest: '小憩'
};

export const DEFAULT_CHEER_CUSTOM: CheerCustomLines = {
  combo: '',
  record: '',
  stumble: '',
  streak: ''
};

export const CHEER_STYLE_OPTIONS: ReadonlyArray<{ value: CheerStyle; label: string; desc: string }> = [
  { value: 'catgirl', label: '傲娇猫娘', desc: '嘴硬心软，连对时才偷偷夸你' },
  { value: 'gentle', label: '温柔学伴', desc: '安静陪读，稳住节奏不焦虑' },
  { value: 'coach', label: '热血考官', desc: '干脆利落，考场节奏拉满' },
  { value: 'custom', label: '自定义台词', desc: '按行填写你的专属应援句子' }
];

type PresetStyle = Exclude<CheerStyle, 'custom'>;

const PRESET_LINES: Record<PresetStyle, Record<CheerEventKind, string[]>> = {
  catgirl: {
    combo: [
      '哼，才连对 {combo} 题而已，本喵可没觉得你很厉害呢。',
      '连对 {combo} 题啦……算、算你有点真本事喵。',
      '喂，连续 {combo} 题都答对了，别得意忘形哦，下一题继续。',
      '居然一口气连对 {combo} 题？行吧，本喵勉强给你加一根小鱼干。',
      '{combo} 连击达成！才不是特意在数你的连对呢喵。'
    ],
    record: [
      '哇啊……破纪录了喵！才、才没有吓一跳呢，干得漂亮。',
      '新纪录诞生！本喵就知道你认真起来挺能打的嘛。',
      '居然刷新最快纪录了？哼，勉强承认你今天状态超神。',
      '叮！个人纪录刷新成功，今天的小鱼干额度翻倍喵。',
      '连这种纪录都能破，你这家伙比本喵想的还要靠谱一点点。'
    ],
    nemesis: [
      '把老对手 {word} 拿下了？哼，算它倒霉碰到现在的你喵。',
      '{word} 终于被你斩落马下啦！早该这样了嘛。',
      '连 {word} 都能稳稳答对，本喵看你今天是无敌模式喵。',
      '搞定宿敌 {word}！刚才那一下超帅的，不许告诉别人我夸你了。',
      '{word} 已击破！再多来几个难词也不过如此喵。'
    ],
    stumble: [
      '笨蛋，错一题又不会掉尾巴，深呼吸再记一遍 {word} 嘛。',
      '哼，连 {word} 都能绊到你，快盯紧两秒，下次不许再错了喵。',
      '没事啦，现在踩坑总比考场上踩坑强，{word} 记牢了吗？',
      '不准耷拉耳朵！{word} 这种小绊脚石，回头再一口咬碎它。',
      '本喵允许你失误这一次，把 {word} 塞进小本本继续冲。'
    ],
    streak: [
      '连续打卡 {streak} 天了喵……别以为本喵每天都在等你上线哦。',
      '已经坚持 {streak} 天啦！你比昨天的自己又厉害了一点点。',
      '{streak} 天连签达成！哼，这份定力本喵都忍不住想蹭蹭你了。',
      '第 {streak} 天依然准时开背，看来上岸的决心是真的喵。',
      '哇，居然连着学了 {streak} 天！今天也陪你一起把词拿下。'
    ]
  },
  gentle: {
    combo: [
      '已经连对 {combo} 题了，手感正在慢慢升温。',
      '很稳的节奏，{combo} 连对，思路非常清晰。',
      '连续答对 {combo} 题，刚才积累的记忆开始回报你了。',
      '真好，{combo} 题一气呵成，继续保持这份专注。',
      '又达成 {combo} 连对，慢慢来，每一步都算数。'
    ],
    record: [
      '刷新纪录了，你的反应速度和准确度都在稳步进步。',
      '新纪录达成，这轮背诵的状态格外轻盈。',
      '太棒了，刚刚超越了过去的自己，值得一个小憩微笑。',
      '个人最好成绩已更新，每一天的重复都没有白费。',
      '静水流深，今天又迎来了属于你的新纪录。'
    ],
    nemesis: [
      '曾经卡住你的 {word}，今天终于温柔地记住了。',
      '把宿敌 {word} 攻克了，难词也在一点点变成熟面孔。',
      '{word} 顺利拿下，你比想象中更有耐心和力量。',
      '又跨越了一座小山，{word} 以后不会再难倒你啦。',
      '答对 {word} 的那一刻很亮眼，这段记忆稳稳落袋了。'
    ],
    stumble: [
      '没关系，记住 {word} 的最好时机就是刚刚错过的这一刻。',
      '放轻松，错题是在帮你提前排雷，把 {word} 再看一眼就好。',
      '别急着责怪自己，{word} 只是还想和你多见一面。',
      '停两秒消化一下 {word}，节奏稳住，下一题依然很好。',
      '每一次小小的停顿都会记得更牢，我们继续吧。'
    ],
    streak: [
      '连续第 {streak} 天一起背单词，谢谢你没有放弃自己。',
      '已经坚持 {streak} 天了，习惯正在悄悄替你蓄力。',
      '第 {streak} 天的坚持很温柔，也很有力。',
      '日复一日的 {streak} 天，终会把你带到想去的地方。',
      '欢迎回来，这是属于你的第 {streak} 天光亮。'
    ]
  },
  coach: {
    combo: [
      '漂亮！{combo} 连击，保持这个考场反应速度！',
      '干脆利落！连续拿下 {combo} 题，压迫感拉满！',
      '{combo} 连对！肌肉记忆已经上线，别停！',
      '准！快！狠！{combo} 题零失误，继续推进！',
      '节奏极佳！{combo} 连击稳住，下一题直接秒杀！'
    ],
    record: [
      '破纪录！你的上限远不止于此，继续突破！',
      '新纪录已锁定！这就是高强度训练的结果！',
      '历史最快成绩刷新！把这股状态带进考场！',
      '硬实力突破！刚刚这一轮打得堪称教科书级别！',
      '纪录是用来改写的，今天你做到了，漂亮！'
    ],
    nemesis: [
      '宿敌 {word} 击穿！硬骨头已经被你啃下来了！',
      '漂亮！把 {word} 这个高频陷阱彻底踩在脚下！',
      '考场上遇到 {word} 你已经稳赢一分，干得漂亮！',
      '斩杀 {word}！所有重复都在这一刻兑现了！',
      '顽固词 {word} 已清除，战损清零，继续扫荡！'
    ],
    stumble: [
      '稳住阵脚！现在暴露 {word} 就是白捡一分，立刻焊进脑子里！',
      '别慌！考场前的每一次失误都是免费排雷，盯死 {word}！',
      '断节奏不可怕，盯住 {word} 的核心释义，下轮双倍拿回！',
      '收心两秒！记住 {word} 的差别，抬头打下一题！',
      '失误归零重启！{word} 记牢，现在继续全速前进！'
    ],
    streak: [
      '连续打卡第 {streak} 天！执行力就是考研最大的护城河！',
      '{streak} 天不间断！你已经在悄悄甩开大多数人了！',
      '第 {streak} 天报到！今天同样按最高标准拿下任务！',
      '坚持 {streak} 天，自律正在变成你的核心竞争力！',
      '{streak} 天连战达成！保持火力，一战上岸！'
    ]
  }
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

export function normalizeCheerStyle(value: unknown): CheerStyle {
  if (value === 'catgirl' || value === 'gentle' || value === 'coach' || value === 'custom') {
    return value;
  }
  return 'catgirl';
}

export function normalizeCheerSourceMode(value: unknown): CheerSourceMode {
  if (value === 'wallpaper_first' || value === 'mixed' || value === 'default_only') {
    return value;
  }
  return DEFAULT_CHEER_SOURCE_MODE;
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
  const personaName = stripBase64Plain(raw.personaName, 32) || '壁纸专属搭子';
  const personaTone = stripBase64Plain(raw.personaTone, 64);
  const model = stripBase64Plain(raw.model, 64);
  const generatedAt = typeof raw.generatedAt === 'number' && Number.isFinite(raw.generatedAt) && raw.generatedAt >= 0
    ? Math.floor(raw.generatedAt)
    : 0;

  return {
    wallpaperId: wallpaperId || 'wp_custom',
    ...(wallpaperName ? { wallpaperName } : {}),
    personaName,
    ...(personaTone ? { personaTone } : {}),
    generatedAt,
    ...(model ? { model } : {}),
    lines
  };
}

export function normalizeCheerCustom(value: unknown): CheerCustomLines {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ...DEFAULT_CHEER_CUSTOM };
  }
  const raw = value as Record<string, unknown>;
  return {
    combo: typeof raw.combo === 'string' ? raw.combo : '',
    record: typeof raw.record === 'string' ? raw.record : '',
    stumble: typeof raw.stumble === 'string' ? raw.stumble : '',
    streak: typeof raw.streak === 'string' ? raw.streak : ''
  };
}

/** 连对里程碑：5, 10, 15, 20, 30, 40, 50... */
export function isComboMilestone(combo: number): boolean {
  if (!Number.isInteger(combo) || combo < 5) return false;
  if (combo <= 20) return combo % 5 === 0;
  return combo % 10 === 0;
}

function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function fillTemplate(template: string, event: CheerEvent): string {
  return template
    .replace(/\{combo\}/g, event.combo !== undefined ? String(event.combo) : '')
    .replace(/\{streak\}/g, event.streak !== undefined ? String(event.streak) : '')
    .replace(/\{word\}/g, event.word !== undefined ? event.word : '');
}

function candidatesFor(event: CheerEvent, config: CheerConfig): string[] {
  const style = normalizeCheerStyle(config.cheerStyle);
  if (style !== 'custom') {
    return PRESET_LINES[style][event.kind];
  }
  const custom = normalizeCheerCustom(config.cheerCustom);
  if (event.kind === 'nemesis') {
    const rawCombo = splitLines(custom.combo);
    const fromCombo = event.combo === undefined
      ? rawCombo.filter((line) => !line.includes('{combo}'))
      : rawCombo;
    if (fromCombo.length > 0) return fromCombo;
    const fromRecord = splitLines(custom.record);
    if (fromRecord.length > 0) return fromRecord;
    return PRESET_LINES.gentle.nemesis;
  }
  const lines = splitLines(custom[event.kind]);
  if (lines.length > 0) return lines;
  return PRESET_LINES.gentle[event.kind];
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

export function pickCheerMessage(
  event: CheerEvent,
  config: CheerConfig,
  lastText?: string,
  rng: () => number = Math.random
): CheerMessage | null {
  if (!config || config.cheerEnabled === false) return null;

  const sourceMode = normalizeCheerSourceMode(config.cheerSourceMode);
  const wpPack = config.wallpaperCheer && Array.isArray(config.wallpaperCheer.lines) && config.wallpaperCheer.lines.length > 0
    ? config.wallpaperCheer
    : null;

  let useWallpaper = false;
  if (wpPack && sourceMode === 'wallpaper_first') {
    useWallpaper = true;
  } else if (wpPack && sourceMode === 'mixed') {
    useWallpaper = rng() < 0.55;
  }

  let text: string | null = null;
  let fromWallpaper = false;

  if (useWallpaper && wpPack) {
    text = pickFromList(wallpaperCandidatesFor(event, wpPack), event, lastText, rng);
    if (text) fromWallpaper = true;
  }
  if (!text) {
    text = pickFromList(candidatesFor(event, config), event, lastText, rng);
    fromWallpaper = false;
  }
  if (!text && wpPack && sourceMode !== 'default_only') {
    text = pickFromList(wallpaperCandidatesFor(event, wpPack), event, lastText, rng);
    if (text) fromWallpaper = true;
  }
  if (!text) return null;

  const { tag, tone } = metaFor(event);

  cheerSeq += 1;
  return {
    id: cheerSeq,
    kind: event.kind,
    tag,
    text,
    tone,
    source: fromWallpaper ? 'wallpaper' : 'default',
    ...(fromWallpaper && wpPack?.personaName ? { persona: wpPack.personaName } : {})
  };
}
