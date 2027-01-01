import type { LoreCard } from '@/utils/examStudio';
import type { WordItem } from '@/utils/quiz';
import type { MistakeItem } from '@/utils/storage';

export type StoryStyle = 'catgirl' | 'suspense' | 'office' | 'kaoyan';

export type StoryLoreCardInput = Pick<LoreCard, 'keyword' | 'summary'> & { id?: string };

export interface StoryRecord {
  id: string;
  createdAt: number;
  style: StoryStyle;
  wordIds: number[];
  words: string[];
  content: string;
  /** 参演角色设定卡 ID（可选，最多 3 位，向后兼容旧版记录） */
  loreCardIds?: string[];
  /** 参演角色名标签（纯文本，最多 3 位，向后兼容旧版记录） */
  loreNames?: string[];
}

export interface StorySegment {
  text: string;
  word?: WordItem;
}

export const STORY_HISTORY_LIMIT = 20;
export const STORY_MAX_LORE_CARDS = 3;

const DATA_IMAGE_STRIP_RE = /data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+|data:image\/[^\s"'<>]*/gi;

function cleanPlainLoreText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(DATA_IMAGE_STRIP_RE, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/** 清洗小剧场参演角色卡 ID 列表（去重、最多 3 位、禁止 Base64） */
export function sanitizeStoryLoreIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    const clean = cleanPlainLoreText(item, 80);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= STORY_MAX_LORE_CARDS) break;
  }
  return out;
}

/** 清洗小剧场参演角色名标签（去重、最多 3 位、纯文本） */
export function sanitizeStoryLoreNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    const clean = cleanPlainLoreText(item, 40);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= STORY_MAX_LORE_CARDS) break;
  }
  return out;
}

/** 按所选 ID 顺序解析有效角色设定卡（去重、剔除失效 ID、最多 3 位） */
export function resolveStoryLoreCards(
  selectedIds: readonly string[] | undefined,
  allCards: readonly LoreCard[] | undefined
): LoreCard[] {
  if (!Array.isArray(selectedIds) || !selectedIds.length || !Array.isArray(allCards) || !allCards.length) {
    return [];
  }
  const byId = new Map<string, LoreCard>();
  for (const card of allCards) {
    if (card && typeof card.id === 'string' && card.id.trim()) {
      byId.set(card.id.trim(), card);
    }
  }
  const out: LoreCard[] = [];
  const seen = new Set<string>();
  for (const rawId of selectedIds) {
    const id = typeof rawId === 'string' ? rawId.trim() : '';
    if (!id || seen.has(id)) continue;
    const found = byId.get(id);
    if (!found) continue;
    seen.add(id);
    out.push(found);
    if (out.length >= STORY_MAX_LORE_CARDS) break;
  }
  return out;
}

function normalizeStoryLoreInputs(
  loreCards: readonly StoryLoreCardInput[] | undefined
): Array<{ keyword: string; summary: string }> {
  if (!Array.isArray(loreCards) || !loreCards.length) return [];
  const out: Array<{ keyword: string; summary: string }> = [];
  const seen = new Set<string>();
  for (const card of loreCards) {
    if (!card || typeof card !== 'object') continue;
    const keyword = cleanPlainLoreText(card.keyword, 40);
    const summary = cleanPlainLoreText(card.summary, 320);
    if (!keyword || !summary) continue;
    const key = keyword.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ keyword, summary });
    if (out.length >= STORY_MAX_LORE_CARDS) break;
  }
  return out;
}

export const STORY_STYLE_OPTIONS: ReadonlyArray<{ value: StoryStyle; label: string; desc: string }> = [
  { value: 'catgirl', label: '傲娇猫娘', desc: '傲娇猫娘吐槽风，毒舌又护短' },
  { value: 'suspense', label: '悬疑大片', desc: '冷峻悬疑大片风，氛围拉满' },
  { value: 'office', label: '发疯文学', desc: '职场/考研人发疯文学，解压好记' },
  { value: 'kaoyan', label: '真题精读', desc: '考研真题精读风，学术语境强化' }
];

const VALID_STYLES = new Set<StoryStyle>(['catgirl', 'suspense', 'office', 'kaoyan']);

export function normalizeStoryStyle(value: unknown): StoryStyle {
  return typeof value === 'string' && VALID_STYLES.has(value as StoryStyle)
    ? (value as StoryStyle)
    : 'catgirl';
}

const STYLE_PERSONA: Record<StoryStyle, string> = {
  catgirl: '你是傲娇又嘴硬心软的猫娘学习搭子，句尾可偶尔点缀轻巧猫娘语气词（如“哼”“喵”），一边吐槽笨蛋主人总记不住这些词，一边认真把词串进有趣小剧场里。',
  suspense: '你是冷峻克制的悬疑大片编剧，擅长用雨夜、线索、密信、倒计时等电影感镜头把目标单词编织进一段扣人心弦的微型故事。',
  office: '你是擅长职场与考研人“发疯文学”的段子手，用夸张又真实的早八、DDL、咖啡续命、背书崩溃的共鸣场景，让单词好笑又难忘。',
  kaoyan: '你是考研英语真题精读命题专家，擅长用严谨流畅、富有逻辑转折的学术议论文/社评语境自然嵌入目标词，风格贴近外刊与真题阅读。'
};

function clampStoryCount(count: number | undefined): number {
  if (typeof count !== 'number' || !Number.isFinite(count)) return 6;
  return Math.min(8, Math.max(5, Math.round(count)));
}

/**
 * 选词优先级：
 * 今日错词（dailyWrongWords 降序）→ 活跃错题本（mistakes 最近/错次）→ 历史宿敌榜（wrongCounts 降序）→ allWords 补足。
 * 带 excludeIds 时优先避开上一批；若未排除候选不足再放宽。
 */
export function pickStoryWords(options: {
  dailyWrongWords?: Record<string, number>;
  mistakes?: MistakeItem[];
  wrongCounts?: Record<string, number>;
  allWords: WordItem[];
  count?: number;
  excludeIds?: ReadonlySet<number>;
}): WordItem[] {
  const targetCount = clampStoryCount(options.count);
  const allWords = Array.isArray(options.allWords) ? options.allWords : [];
  if (!allWords.length) return [];

  const byId = new Map<number, WordItem>();
  for (const item of allWords) {
    if (item && Number.isInteger(item.id) && !byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }

  const tier1: WordItem[] = [];
  if (options.dailyWrongWords && typeof options.dailyWrongWords === 'object') {
    const entries = Object.entries(options.dailyWrongWords)
      .map(([rawId, rawCount]) => ({ id: Number(rawId), count: Number(rawCount) }))
      .filter((entry) => Number.isInteger(entry.id) && Number.isFinite(entry.count) && entry.count > 0 && byId.has(entry.id))
      .sort((a, b) => b.count - a.count || a.id - b.id);
    for (const entry of entries) tier1.push(byId.get(entry.id)!);
  }

  const tier2: WordItem[] = [];
  if (Array.isArray(options.mistakes)) {
    const sorted = [...options.mistakes]
      .filter((item) => item && Number.isInteger(item.wordId) && byId.has(item.wordId))
      .sort((a, b) => {
        const timeDiff = (Number(b.lastWrongAt) || 0) - (Number(a.lastWrongAt) || 0);
        if (timeDiff !== 0) return timeDiff;
        const countDiff = (Number(b.wrongCount) || 0) - (Number(a.wrongCount) || 0);
        if (countDiff !== 0) return countDiff;
        return a.wordId - b.wordId;
      });
    for (const item of sorted) tier2.push(byId.get(item.wordId)!);
  }

  const tier3: WordItem[] = [];
  if (options.wrongCounts && typeof options.wrongCounts === 'object') {
    const entries = Object.entries(options.wrongCounts)
      .map(([rawId, rawCount]) => ({ id: Number(rawId), count: Number(rawCount) }))
      .filter((entry) => Number.isInteger(entry.id) && Number.isFinite(entry.count) && entry.count > 0 && byId.has(entry.id))
      .sort((a, b) => b.count - a.count || a.id - b.id);
    for (const entry of entries) tier3.push(byId.get(entry.id)!);
  }

  const orderedPool: WordItem[] = [...tier1, ...tier2, ...tier3, ...allWords];
  const excludeIds = options.excludeIds;
  const picked: WordItem[] = [];
  const seen = new Set<number>();

  // 第一轮：优先避开 excludeIds
  for (const item of orderedPool) {
    if (picked.length >= targetCount) return picked;
    if (seen.has(item.id)) continue;
    if (excludeIds && excludeIds.has(item.id)) continue;
    seen.add(item.id);
    picked.push(item);
  }

  // 第二轮：未排除候选不足时放宽 excludeIds
  if (excludeIds && picked.length < targetCount) {
    for (const item of orderedPool) {
      if (picked.length >= targetCount) return picked;
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      picked.push(item);
    }
  }

  return picked;
}

export function buildStoryPrompt(
  targetWords: WordItem[],
  style: StoryStyle,
  loreCards?: readonly StoryLoreCardInput[]
): {
  systemPrompt: string;
  userPrompt: string;
  combinedPrompt: string;
} {
  const safeStyle = normalizeStoryStyle(style);
  const styleOption = STORY_STYLE_OPTIONS.find((item) => item.value === safeStyle) ?? STORY_STYLE_OPTIONS[0];
  const persona = STYLE_PERSONA[safeStyle];
  const normalizedRoles = normalizeStoryLoreInputs(loreCards);
  const hasRoles = normalizedRoles.length > 0;

  const systemLines = [
    persona,
    ...(hasRoles
      ? [
        normalizedRoles.length > 1
          ? `本场特别邀请了 ${normalizedRoles.length} 位角色设定卡人物亲自上台同台演绎短剧。请务必忠实还原每位角色的性格底色、口癖、称呼方式、世界观背景以及彼此之间的互动关系与张力，让对话与桥段高度贴合原设，同时融入「${styleOption.label}」的短剧氛围。`
          : `本场特别邀请了角色设定卡中的「${normalizedRoles[0].keyword}」亲自上台演绎短剧。请务必忠实还原该角色的性格底色、口癖、称呼方式与世界观背景，让台词与独白高度贴合原设，同时融入「${styleOption.label}」的短剧氛围。`
      ]
      : []),
    '请严格遵守以下要求：',
    '1. 将给出的所有目标英文单词原样嵌入中文短文，并用 **word** 标出，不要漏词或改写拼写。',
    hasRoles
      ? '2. 总篇幅约 180～320 字，情节连贯自然、人物口吻鲜明生动，中文为主。'
      : '2. 总篇幅约 180～320 字，情节连贯自然，中文为主。',
    '3. 结尾另起一行附一句极简串记总结（以“一句话串记：”开头）。',
    '4. 直接输出正文和串记总结，不要寒暄或解释。'
  ];
  const systemPrompt = systemLines.join('\n');

  const wordLines = targetWords
    .map((item, idx) => `${idx + 1}. ${item.word}（${item.pos ? `${item.pos} ` : ''}${item.meaning}）`)
    .join('\n');

  const userLines: string[] = [
    `风格：${styleOption.label}（${styleOption.desc}）`
  ];

  if (hasRoles) {
    userLines.push('');
    userLines.push(`【参演角色设定卡（共 ${normalizedRoles.length} 位）】`);
    normalizedRoles.forEach((role, idx) => {
      userLines.push(`${idx + 1}. ${role.keyword}：${role.summary}`);
    });
    userLines.push('');
    userLines.push(
      `请让以上角色以高度贴合原设的口吻与互动关系亲自上台演绎，并将以下 ${targetWords.length} 个单词自然串成短剧：`
    );
  } else {
    userLines.push(`请用以下 ${targetWords.length} 个单词写一篇串记短文：`);
  }

  userLines.push(wordLines);

  const userPrompt = userLines.join('\n');

  return {
    systemPrompt,
    userPrompt,
    combinedPrompt: `${systemPrompt}\n\n${userPrompt}`
  };
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildWordPattern(rawWord: string): string {
  const escaped = escapeRegExp(rawWord);
  // 仅对纯 ASCII 字母结尾的单词扩展常见英语屈折尾缀
  if (!/[a-zA-Z]$/.test(rawWord)) return escaped;
  const variants = new Set<string>();
  variants.add(`${escaped}(?:s|es|ed|d|ing|er|est)?`);
  if (rawWord.length > 2 && /e$/i.test(rawWord)) {
    const stem = escapeRegExp(rawWord.slice(0, -1));
    variants.add(`${stem}(?:ing|ed|er|est)`);
  }
  if (rawWord.length > 2 && /y$/i.test(rawWord)) {
    const stem = escapeRegExp(rawWord.slice(0, -1));
    variants.add(`${stem}(?:ies|ied|ier|iest)`);
  }
  return `(?:${[...variants].join('|')})`;
}

/**
 * 解析故事正文为纯数据片段数组（前端纯模板渲染，严禁 v-html）：
 * 先温和剥离成对 `**...**` 星号（保留内容），再按单词边界大小写不敏感匹配目标词与常见屈折尾缀。
 */
export function parseStorySegments(text: string, targetWords: WordItem[]): StorySegment[] {
  if (!text) return [];
  const stripped = text.replace(/\*\*([^*]+?)\*\*/g, '$1');
  if (!stripped) return [];

  const uniqueByLower = new Map<string, WordItem>();
  for (const item of targetWords) {
    if (!item || typeof item.word !== 'string') continue;
    const key = item.word.trim().toLowerCase();
    if (!key || uniqueByLower.has(key)) continue;
    uniqueByLower.set(key, item);
  }
  if (!uniqueByLower.size) return [{ text: stripped }];

  // 较长词优先，避免短词抢先截断长词
  const sortedEntries = [...uniqueByLower.entries()].sort((a, b) => b[0].length - a[0].length);
  const matcherDefs = sortedEntries.map(([lower, item]) => ({
    lower,
    item,
    regex: new RegExp(`^${buildWordPattern(item.word.trim())}$`, 'i'),
    pattern: buildWordPattern(item.word.trim())
  }));

  const combined = new RegExp(
    `(?<![A-Za-z])(${matcherDefs.map((def) => def.pattern).join('|')})(?![A-Za-z])`,
    'gi'
  );

  const segments: StorySegment[] = [];
  let cursor = 0;

  for (const match of stripped.matchAll(combined)) {
    const start = match.index ?? 0;
    const matchedText = match[0];
    if (start > cursor) {
      segments.push({ text: stripped.slice(cursor, start) });
    }
    const hit = matcherDefs.find((def) => def.regex.test(matchedText));
    if (hit) {
      segments.push({ text: matchedText, word: hit.item });
    } else {
      segments.push({ text: matchedText });
    }
    cursor = start + matchedText.length;
  }

  if (cursor < stripped.length) {
    segments.push({ text: stripped.slice(cursor) });
  }

  return segments;
}
