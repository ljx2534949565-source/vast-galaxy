/**
 * 考研英语（二）纯血「写作个人模板与语料库」核心引擎（v6.7）
 * - 铁律：100% 专攻英语二写作（应用文小作文 10 分 + 图表大作文 15 分），零翻译混入
 * - 分类体系：大作文三段式（首段描图 / 二段析因 / 三段总结）+ 小作文六大高频题型（附开/中/尾段落定位）
 * - 双语法纯数组解析（零 v-html）：
 *   1) `{{槽位}}` 可替换模板槽位高亮与实战填槽预览
 *   2) `[[高分短语]]` 手动挖空 + 无标记时自动提取高频亮点表达的智能挖空
 * - 复用项目既有 SM-2 间隔重复算法（@/utils/sm2）
 */

import {
  INITIAL_EASE,
  MIN_EASE,
  QUALITY,
  addLocalDays,
  nextEase,
  startOfDay,
  type Grade
} from '@/utils/sm2';

export type WritingVaultGroup = 'big' | 'small';

export type BigWritingCategory = 'big_intro' | 'big_reason' | 'big_conclusion';

export type SmallWritingCategory =
  | 'small_suggestion'
  | 'small_invitation'
  | 'small_apology'
  | 'small_notice'
  | 'small_recommendation'
  | 'small_thanks_inquiry';

export type WritingCorpusCategory = BigWritingCategory | SmallWritingCategory;

export type SmallWritingStage = 'opening' | 'body' | 'closing';

export type WritingCorpusSource = 'builtin' | 'custom' | 'exam_ai' | 'mock_ai';

export interface WritingCategoryMeta {
  id: WritingCorpusCategory;
  group: WritingVaultGroup;
  label: string;
  tagLabel: string;
  hint: string;
}

export const WRITING_CATEGORY_META: ReadonlyArray<WritingCategoryMeta> = [
  {
    id: 'big_intro',
    group: 'big',
    label: '首段描图',
    tagLabel: '#大作文-首段描图',
    hint: '柱状/折线/饼图/表格的上升、暴跌、反超、占比与趋势对比'
  },
  {
    id: 'big_reason',
    group: 'big',
    label: '二段析因',
    tagLabel: '#大作文-二段析因',
    hint: '经济、科技、观念、政策、生活方式等高频万金油论证'
  },
  {
    id: 'big_conclusion',
    group: 'big',
    label: '三段总结',
    tagLabel: '#大作文-三段总结',
    hint: '趋势展望、理性建议、平衡升华与个人表态收尾'
  },
  {
    id: 'small_suggestion',
    group: 'small',
    label: '建议信',
    tagLabel: '#小作文-建议信',
    hint: '表达支持 + 提出具体可行建议 + 期待采纳'
  },
  {
    id: 'small_invitation',
    group: 'small',
    label: '邀请信',
    tagLabel: '#小作文-邀请信',
    hint: '诚挚邀约 + 活动时间地点议程 + 期待出席'
  },
  {
    id: 'small_apology',
    group: 'small',
    label: '道歉信',
    tagLabel: '#小作文-道歉信',
    hint: '真诚致歉 + 说明缘由 + 提出补救方案'
  },
  {
    id: 'small_notice',
    group: 'small',
    label: '通知',
    tagLabel: '#小作文-通知',
    hint: '活动/招募公告 + 参与条件与报名方式 + 号召参与'
  },
  {
    id: 'small_recommendation',
    group: 'small',
    label: '推荐信',
    tagLabel: '#小作文-推荐信',
    hint: '推荐对象/书籍/地点/课程 + 核心亮点 + 强烈推荐'
  },
  {
    id: 'small_thanks_inquiry',
    group: 'small',
    label: '感谢与咨询信',
    tagLabel: '#小作文-感谢与咨询信',
    hint: '诚恳致谢或礼貌询问具体细节与安排'
  }
];

export const WRITING_CATEGORY_MAP: Readonly<Record<WritingCorpusCategory, WritingCategoryMeta>> =
  WRITING_CATEGORY_META.reduce((acc, item) => {
    acc[item.id] = item;
    return acc;
  }, {} as Record<WritingCorpusCategory, WritingCategoryMeta>);

export const SMALL_WRITING_STAGES: ReadonlyArray<{
  id: SmallWritingStage;
  label: string;
  shortLabel: string;
}> = [
  { id: 'opening', label: '开头 · 写信目的', shortLabel: '开头目的' },
  { id: 'body', label: '正文 · 过渡衔接', shortLabel: '正文衔接' },
  { id: 'closing', label: '结尾 · 客套落款', shortLabel: '结尾落款' }
];

export const SMALL_WRITING_STAGE_MAP: Readonly<Record<SmallWritingStage, { label: string; shortLabel: string }>> = {
  opening: { label: '开头 · 写信目的', shortLabel: '开头目的' },
  body: { label: '正文 · 过渡衔接', shortLabel: '正文衔接' },
  closing: { label: '结尾 · 客套落款', shortLabel: '结尾落款' }
};

export interface WritingCorpusItem {
  id: string;
  group: WritingVaultGroup;
  category: WritingCorpusCategory;
  stage?: SmallWritingStage;
  /** 英文语料正文（支持 [[挖空短语]] 与 {{可替换槽位}}） */
  english: string;
  /** 中文释义 / 用法说明 */
  chinese: string;
  /** 场景微标签，如「折线飙升」「数据反超」「经济动因」 */
  sceneTag?: string;
  mustRecite: boolean;
  source: WritingCorpusSource;
  createdAt: number;
  updatedAt: number;
}

export interface WritingSkeletonItem {
  id: string;
  title: string;
  group: WritingVaultGroup;
  subLabel: string;
  /** 完整考场模板骨架（支持 {{槽位}} 与 [[挖空短语]]） */
  content: string;
  guideNote: string;
  sampleSlots?: Record<string, string>;
  pinned: boolean;
  mustRecite: boolean;
  source: 'builtin' | 'custom';
  createdAt: number;
  updatedAt: number;
}

export interface WritingSm2Card {
  targetId: string;
  targetKind: 'corpus' | 'skeleton';
  ef: number;
  interval: number;
  repetitions: number;
  dueDate: number;
  status: 'new' | 'learning' | 'mastered';
  lapses: number;
  lastQuality: number | null;
  lastReviewedAt: number;
}

export type WritingCardStatus = 'new' | 'due' | 'learning' | 'mastered';

/* ── 1. 分类推断与规范化 ── */

const VALID_CATEGORY_SET = new Set<string>(WRITING_CATEGORY_META.map((m) => m.id));

export function isValidWritingCategory(val: unknown): val is WritingCorpusCategory {
  return typeof val === 'string' && VALID_CATEGORY_SET.has(val);
}

export function groupOfCategory(category: WritingCorpusCategory): WritingVaultGroup {
  return WRITING_CATEGORY_MAP[category]?.group ?? 'big';
}

export function normalizeSmallStage(val: unknown): SmallWritingStage | undefined {
  if (val === 'opening' || val === 'body' || val === 'closing') return val;
  return undefined;
}

/** 根据作文类型与体裁（如「建议信」「通知」「图表作文」）自动推断收库默认分类 */
export function inferWritingCategory(
  part?: 'small' | 'big',
  genre?: string,
  textHint?: string
): WritingCorpusCategory {
  const g = String(genre ?? '').trim();
  const text = String(textHint ?? '').toLowerCase();

  if (part === 'small') {
    if (/邀请/.test(g)) return 'small_invitation';
    if (/道歉/.test(g)) return 'small_apology';
    if (/通知|告示|招募/.test(g)) return 'small_notice';
    if (/推荐/.test(g)) return 'small_recommendation';
    if (/感谢|咨询|询问/.test(g)) return 'small_thanks_inquiry';
    if (/建议|投诉/.test(g)) return 'small_suggestion';
    if (/apolog|sorry|regret/.test(text)) return 'small_apology';
    if (/invit|cordial/.test(text)) return 'small_invitation';
    if (/notice|announce|recruit/.test(text)) return 'small_notice';
    if (/recommend|ideal choice/.test(text)) return 'small_recommendation';
    if (/grateful|thank|inquir/.test(text)) return 'small_thanks_inquiry';
    return 'small_suggestion';
  }

  // 图表大作文三段推断
  if (/(chart|graph|table|diagram|illustrated|depicted|proportion|percentage|surged|plummeted|overtook)/.test(text)) {
    return 'big_intro';
  }
  if (/(conclusion|in my view|outlook|trajectory|balance between|concerted efforts|optimism|summarize)/.test(text)) {
    return 'big_conclusion';
  }
  return 'big_reason';
}

/* ── 2. SM-2 间隔重复逻辑（复用 @/utils/sm2 核心算法） ── */

export function createWritingSm2Card(
  targetId: string,
  targetKind: 'corpus' | 'skeleton',
  now: number | Date = Date.now()
): WritingSm2Card {
  return {
    targetId,
    targetKind,
    ef: INITIAL_EASE,
    interval: 0,
    repetitions: 0,
    dueDate: startOfDay(now),
    status: 'new',
    lapses: 0,
    lastQuality: null,
    lastReviewedAt: 0
  };
}

export function isWritingCardDue(
  card: WritingSm2Card | undefined,
  now: number | Date = Date.now()
): boolean {
  if (!card) return true; // 从未练过的新语料默认进入待默写队列
  return startOfDay(card.dueDate) <= startOfDay(now);
}

export function getWritingCardStatus(
  card: WritingSm2Card | undefined,
  now: number | Date = Date.now()
): WritingCardStatus {
  if (!card || card.lastReviewedAt === 0) return 'new';
  if (startOfDay(card.dueDate) <= startOfDay(now)) return 'due';
  return card.status === 'mastered' ? 'mastered' : 'learning';
}

export function reviewWritingSm2Card(
  card: WritingSm2Card,
  grade: Grade,
  now: number | Date = Date.now()
): WritingSm2Card {
  const quality = QUALITY[grade];
  const reviewedAt = now instanceof Date ? now.getTime() : Number(now);
  const ef = nextEase(card.ef, quality);

  if (quality === 0) {
    return {
      ...card,
      ef,
      interval: 1,
      repetitions: 0,
      dueDate: addLocalDays(reviewedAt, 1),
      status: 'learning',
      lapses: card.lapses + 1,
      lastQuality: quality,
      lastReviewedAt: reviewedAt
    };
  }

  const repetitions = card.repetitions + 1;
  // 模糊（quality=3）首次间隔缩短为 1 天、第二次 3 天；熟练（quality=5）走标准 SM-2（1 → 6 → round(interval * ef)）
  let interval: number;
  if (quality === 3) {
    interval = repetitions === 1 ? 1 : repetitions === 2 ? 3 : Math.max(3, Math.round(card.interval * ef * 0.75));
  } else {
    interval = repetitions === 1 ? 1 : repetitions === 2 ? 6 : Math.round(card.interval * ef);
  }

  return {
    ...card,
    ef: Math.max(MIN_EASE, ef),
    interval,
    repetitions,
    dueDate: addLocalDays(reviewedAt, interval),
    status: quality === 5 && repetitions >= 2 ? 'mastered' : 'learning',
    lastQuality: quality,
    lastReviewedAt: reviewedAt
  };
}

export interface WritingRecallTarget {
  id: string;
  kind: 'corpus' | 'skeleton';
  title: string;
  subtitle: string;
  text: string;
  chineseHint: string;
  mustRecite: boolean;
}

/** 生成今日待默写 SM-2 优先队列：考前必背到期优先 → 已学到期优先 → 新词条 */
export function buildDueWritingQueue(
  corpus: ReadonlyArray<WritingCorpusItem>,
  skeletons: ReadonlyArray<WritingSkeletonItem>,
  progress: Readonly<Record<string, WritingSm2Card>>,
  now: number | Date = Date.now()
): WritingRecallTarget[] {
  const candidates: Array<{ target: WritingRecallTarget; priority: number; dueDate: number }> = [];

  for (const item of corpus) {
    const card = progress[item.id];
    if (!isWritingCardDue(card, now)) continue;
    const isReviewedDue = Boolean(card && card.lastReviewedAt > 0);
    const meta = WRITING_CATEGORY_MAP[item.category];
    const stageText = item.stage ? ` · ${SMALL_WRITING_STAGE_MAP[item.stage].shortLabel}` : '';
    candidates.push({
      target: {
        id: item.id,
        kind: 'corpus',
        title: `${meta?.label || '写作语料'}${stageText}`,
        subtitle: item.sceneTag || meta?.tagLabel || '',
        text: item.english,
        chineseHint: item.chinese,
        mustRecite: item.mustRecite
      },
      priority: (item.mustRecite ? 0 : 10) + (isReviewedDue ? 0 : 5),
      dueDate: card?.dueDate ?? 0
    });
  }

  for (const sk of skeletons) {
    const card = progress[sk.id];
    if (!isWritingCardDue(card, now)) continue;
    const isReviewedDue = Boolean(card && card.lastReviewedAt > 0);
    candidates.push({
      target: {
        id: sk.id,
        kind: 'skeleton',
        title: sk.title,
        subtitle: `考场骨架 · ${sk.subLabel}`,
        text: sk.content,
        chineseHint: sk.guideNote,
        mustRecite: sk.mustRecite || sk.pinned
      },
      priority: (sk.mustRecite || sk.pinned ? 1 : 11) + (isReviewedDue ? 0 : 5),
      dueDate: card?.dueDate ?? 0
    });
  }

  candidates.sort((a, b) => (a.priority - b.priority) || (a.dueDate - b.dueDate));
  return candidates.map((c) => c.target);
}

/* ── 3. 可替换槽位（{{...}}）解析与实战填槽引擎（零 v-html） ── */

export interface TemplateDisplaySegment {
  type: 'text' | 'slot' | 'highlight';
  text: string;
  slotName?: string;
}

const SLOT_REGEX = /\{\{([^{}\n]{1,40})\}\}/g;
const MANUAL_CLOZE_REGEX = /\[\[([^\[\]\n]{1,120})\]\]/g;

/** 提取模板中去重后的全部可替换槽位名 */
export function extractSlotNames(content: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const str = String(content ?? '');
  const re = new RegExp(SLOT_REGEX.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(str)) !== null) {
    const name = m[1].trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}

/** 将语料/骨架文本解析为可供卡片渲染的纯分段数组（同时识别 {{槽位}} 与 [[高分表达]]） */
export function parseDisplaySegments(raw: string): TemplateDisplaySegment[] {
  const text = String(raw ?? '');
  if (!text) return [];
  const tokenRe = /\{\{([^{}\n]{1,40})\}\}|\[\[([^\[\]\n]{1,120})\]\]/g;
  const out: TemplateDisplaySegment[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > last) {
      out.push({ type: 'text', text: text.slice(last, m.index) });
    }
    if (m[1] !== undefined) {
      const name = m[1].trim();
      out.push({ type: 'slot', text: name, slotName: name });
    } else if (m[2] !== undefined) {
      out.push({ type: 'highlight', text: m[2].trim() });
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) {
    out.push({ type: 'text', text: text.slice(last) });
  }
  return out;
}

/** 实战填槽预览：用用户填入的词替换 {{槽位}}，同时剥离 [[...]] 语法壳输出纯正考场英文 */
export function fillTemplateSlots(
  content: string,
  slotValues: Readonly<Record<string, string>>
): { plainText: string; segments: Array<{ type: 'text' | 'filled' | 'unfilled'; text: string }> } {
  const strippedCloze = String(content ?? '').replace(MANUAL_CLOZE_REGEX, '$1');
  const segments: Array<{ type: 'text' | 'filled' | 'unfilled'; text: string }> = [];
  const re = new RegExp(SLOT_REGEX.source, 'g');
  let last = 0;
  let m: RegExpExecArray | null;

  while ((m = re.exec(strippedCloze)) !== null) {
    if (m.index > last) {
      segments.push({ type: 'text', text: strippedCloze.slice(last, m.index) });
    }
    const name = m[1].trim();
    const val = String(slotValues[name] ?? '').trim();
    if (val) {
      segments.push({ type: 'filled', text: val });
    } else {
      segments.push({ type: 'unfilled', text: `{{${name}}}` });
    }
    last = m.index + m[0].length;
  }
  if (last < strippedCloze.length) {
    segments.push({ type: 'text', text: strippedCloze.slice(last) });
  }

  return {
    plainText: segments.map((s) => s.text).join(''),
    segments
  };
}

/** 剥离 [[...]] 壳以供一键复制纯文本 */
export function stripClozeSyntax(raw: string): string {
  return String(raw ?? '').replace(MANUAL_CLOZE_REGEX, '$1');
}

/* ── 4. 挖空默写解析器（支持 [[手动指定]] + 高分短语自动挖空兜底） ── */

export interface WritingClozeSegment {
  type: 'text' | 'blank' | 'slot';
  text: string;
  blankIndex?: number;
  slotName?: string;
}

const AUTO_CLOZE_PHRASES: readonly string[] = [
  'As is clearly illustrated in',
  'As is vividly depicted in',
  'witnessed a steady yet unmistakable climb',
  'experienced a steep downturn',
  'accounts for the lion’s share',
  'accounts for the lion\'s share',
  'standing in sharp contrast to',
  'strike a sensible balance between',
  'strike a balance between',
  'concerted efforts from',
  'extend a cordial invitation to',
  'offer my sincere apologies for',
  'at your earliest convenience',
  'look forward to your favorable reply',
  'I am writing to',
  'put forward',
  'account for',
  'attributable to',
  'in sharp contrast to',
  'it is advisable to',
  'it is imperative that',
  'it would be highly advisable to',
  'to make up for',
  'a notable shift',
  'a dramatic surge',
  'upward trajectory',
  'fertile ground for',
  'disposable incomes',
  'deeply grateful for',
  'in a bid to',
  'rather than',
  'nevertheless',
  'furthermore',
  'moreover',
  'conversely',
  'consequently',
  'specifically',
  'ultimately',
  'undoubtedly',
  'indispensable',
  'unprecedented',
  'substantial',
  'sustainable',
  'encouraging',
  'enthusiastic',
  'constructive'
];

function splitTextAndSlots(
  chunk: string,
  out: WritingClozeSegment[]
): void {
  const re = new RegExp(SLOT_REGEX.source, 'g');
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(chunk)) !== null) {
    if (m.index > last) {
      out.push({ type: 'text', text: chunk.slice(last, m.index) });
    }
    const name = m[1].trim();
    out.push({ type: 'slot', text: name, slotName: name });
    last = m.index + m[0].length;
  }
  if (last < chunk.length) {
    out.push({ type: 'text', text: chunk.slice(last) });
  }
}

/**
 * 解析语料/骨架用于「挖空默写 / 闪卡记忆」：
 * - 若文本含手动 `[[高分短语]]`，精准按用户标记生成挖空；
 * - 若文本无 `[[...]]`，自动匹配考研英语二高频亮点表达与衔接词（不足时兜底抽取实词）生成 2–5 个挖空。
 */
export function parseWritingClozeSegments(raw: string, maxAutoBlanks = 5): {
  segments: WritingClozeSegment[];
  blanks: string[];
  usedManualMarkers: boolean;
} {
  const text = String(raw ?? '').trim();
  if (!text) return { segments: [], blanks: [], usedManualMarkers: false };

  const manualRe = new RegExp(MANUAL_CLOZE_REGEX.source, 'g');
  const manualMatches = [...text.matchAll(manualRe)];

  if (manualMatches.length > 0) {
    const segments: WritingClozeSegment[] = [];
    const blanks: string[] = [];
    let last = 0;
    for (const m of manualMatches) {
      const idx = m.index ?? 0;
      if (idx > last) {
        splitTextAndSlots(text.slice(last, idx), segments);
      }
      const phrase = m[1].trim();
      if (phrase) {
        const blankIndex = blanks.length;
        blanks.push(phrase);
        segments.push({ type: 'blank', text: phrase, blankIndex });
      }
      last = idx + m[0].length;
    }
    if (last < text.length) {
      splitTextAndSlots(text.slice(last), segments);
    }
    return { segments, blanks, usedManualMarkers: true };
  }

  // 自动挖空模式：先保护 {{槽位}} 区域不被切碎
  const protectedRanges: Array<[number, number]> = [];
  const slotRe = new RegExp(SLOT_REGEX.source, 'g');
  let sm: RegExpExecArray | null;
  while ((sm = slotRe.exec(text)) !== null) {
    protectedRanges.push([sm.index, sm.index + sm[0].length]);
  }

  const hits: Array<{ start: number; end: number; text: string }> = [];
  const overlaps = (start: number, end: number) =>
    protectedRanges.some(([a, b]) => start < b && end > a)
    || hits.some((h) => start < h.end && end > h.start);

  const lower = text.toLowerCase();
  for (const phrase of AUTO_CLOZE_PHRASES) {
    if (hits.length >= maxAutoBlanks) break;
    const pLower = phrase.toLowerCase();
    let searchFrom = 0;
    while (searchFrom < lower.length && hits.length < maxAutoBlanks) {
      const pos = lower.indexOf(pLower, searchFrom);
      if (pos < 0) break;
      const end = pos + phrase.length;
      const leftOk = pos === 0 || !/[a-z]/i.test(text[pos - 1]);
      const rightOk = end === text.length || !/[a-z]/i.test(text[end]);
      if (leftOk && rightOk && !overlaps(pos, end)) {
        hits.push({ start: pos, end, text: text.slice(pos, end) });
        break;
      }
      searchFrom = end;
    }
  }

  // 兜底：若仍少于 2 个挖空，挑选长度 >= 7 的高频实词作为挖空
  if (hits.length < 2) {
    const wordRe = /\b[A-Za-z]{7,}\b/g;
    let wm: RegExpExecArray | null;
    while ((wm = wordRe.exec(text)) !== null && hits.length < Math.min(3, maxAutoBlanks)) {
      const start = wm.index;
      const end = start + wm[0].length;
      if (!overlaps(start, end)) {
        hits.push({ start, end, text: wm[0] });
      }
    }
  }

  hits.sort((a, b) => a.start - b.start);
  const segments: WritingClozeSegment[] = [];
  const blanks: string[] = [];
  let cursor = 0;
  for (const h of hits) {
    if (h.start > cursor) {
      splitTextAndSlots(text.slice(cursor, h.start), segments);
    }
    const blankIndex = blanks.length;
    blanks.push(h.text);
    segments.push({ type: 'blank', text: h.text, blankIndex });
    cursor = h.end;
  }
  if (cursor < text.length) {
    splitTextAndSlots(text.slice(cursor), segments);
  }
  return { segments, blanks, usedManualMarkers: false };
}

function normalizeForMatch(s: string): string {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 打字默写核对：大小写、撇号与多余空格宽容，精准返回是否命中 */
export function checkClozeTypingMatch(userInput: string, expected: string): {
  matched: boolean;
  almost: boolean;
} {
  const a = normalizeForMatch(userInput);
  const b = normalizeForMatch(expected);
  if (!a || !b) return { matched: false, almost: false };
  if (a === b) return { matched: true, almost: false };

  // 去除连字符、撇号与标点后的容错判定（如 well-managed vs well managed，lion's vs lions）
  const toSoft = (val: string) =>
    val.replace(/['’]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const aSoft = toSoft(a);
  const bSoft = toSoft(b);
  if (aSoft === bSoft) return { matched: true, almost: false };

  // 若答对核心词占比 >= 70% 给“接近”提示
  const bTokens = bSoft.split(' ').filter(Boolean);
  const aSet = new Set(aSoft.split(' ').filter(Boolean));
  const hitCount = bTokens.filter((t) => aSet.has(t)).length;
  const almost = bTokens.length >= 2 && hitCount / bTokens.length >= 0.7;
  return { matched: false, almost };
}
