/**
 * 长难句拆解室（v6.5）领域模型、SM-2 调度包装、AI 拆解 Prompt 与结构化解析器。
 * 复用全站既有 SM-2 核心算法（src/utils/sm2.ts），不污染单词进度的数字 ID 空间。
 */
import {
  INITIAL_EASE,
  MIN_EASE,
  QUALITY,
  createCard,
  isDue,
  reviewCard,
  startOfDay,
  type Grade,
  type Sm2Card
} from '@/utils/sm2';

export type SyntaxChunkRole =
  | 'subject'
  | 'predicate'
  | 'object'
  | 'attributive'
  | 'adverbial'
  | 'appositive'
  | 'non_finite'
  | 'connector';

export type SyntaxGrammarTag = 'core_trunk' | 'clauses' | 'non_finite' | 'special';

export type SyntaxTopic = 'economy' | 'tech' | 'society' | 'biography' | 'custom';

export interface SyntaxChunk {
  id: string;
  text: string;
  role: SyntaxChunkRole;
  /** 短中文标签：主语 / 核心谓语 / 宾语 / 定语从句 / 状语 / 插入语 / 非谓语 */
  label: string;
  /** 是否属于核心主干（Step 2 折叠枝叶后依然高亮展示） */
  isCore: boolean;
  /** Step 1 找谓语环节的正确目标 */
  isPredicate?: boolean;
  /** Step 2 可折叠枝叶修饰成分 */
  foldable?: boolean;
  /** 修饰关系或成分说明 */
  note?: string;
}

export interface SyntaxTreeNode {
  level: 0 | 1 | 2;
  badge: string;
  role: SyntaxChunkRole;
  text: string;
  explain: string;
}

export interface SyntaxSentence {
  id: string;
  source: 'builtin' | 'custom';
  topic: SyntaxTopic;
  topicLabel: string;
  difficulty: 1 | 2 | 3;
  tags: SyntaxGrammarTag[];
  tagLabels: string[];
  sentence: string;
  chunks: SyntaxChunk[];
  trunkEn: string;
  trunkZh: string;
  tree: SyntaxTreeNode[];
  literalZh: string;
  idiomaticZh: string;
  translationTip: string;
  keyPoint: string;
  createdAt?: number;
}

export interface SyntaxSm2Card {
  sentenceId: string;
  ef: number;
  interval: number;
  repetitions: number;
  dueDate: number;
  status: 'new' | 'learning' | 'mastered';
  lapses: number;
  lastQuality: number | null;
  lastReviewedAt: number;
}

export type SyntaxCardStatus = 'due' | 'new' | 'learning' | 'mastered';

export const SYNTAX_ROLE_META: Record<SyntaxChunkRole, { label: string; short: string; color: string }> = {
  subject: { label: '主语', short: '主', color: '#2563EB' },
  predicate: { label: '核心谓语', short: '谓', color: '#059669' },
  object: { label: '宾/表语', short: '宾/表', color: '#7C3AED' },
  attributive: { label: '定语/定从', short: '定', color: '#D97706' },
  adverbial: { label: '状语/状从', short: '状', color: '#0891B2' },
  appositive: { label: '插入/同位', short: '插/同', color: '#DB2777' },
  non_finite: { label: '非谓语', short: '非谓', color: '#EA580C' },
  connector: { label: '连接词', short: '连', color: '#64748B' }
};

export const SYNTAX_TAG_META: ReadonlyArray<{ id: SyntaxGrammarTag; label: string; short: string }> = [
  { id: 'core_trunk', label: '简单句核心主干', short: '核心主干' },
  { id: 'clauses', label: '三大从句', short: '三大从句' },
  { id: 'non_finite', label: '非谓语动词', short: '非谓语' },
  { id: 'special', label: '高频特殊结构', short: '特殊结构' }
];

export const SYNTAX_TOPIC_LABELS: Record<SyntaxTopic, string> = {
  economy: '经济商业',
  tech: '科技前沿',
  society: '社会文化',
  biography: '人物心理',
  custom: '我的拆句'
};

const VALID_ROLES = new Set<SyntaxChunkRole>([
  'subject',
  'predicate',
  'object',
  'attributive',
  'adverbial',
  'appositive',
  'non_finite',
  'connector'
]);

const VALID_TAGS = new Set<SyntaxGrammarTag>(['core_trunk', 'clauses', 'non_finite', 'special']);
const VALID_TOPICS = new Set<SyntaxTopic>(['economy', 'tech', 'society', 'biography', 'custom']);

/* ── SM-2 调度包装（100% 复用 src/utils/sm2.ts 核心公式） ── */

export function createSyntaxCard(sentenceId: string, now: number | Date = Date.now()): SyntaxSm2Card {
  const base = createCard(0, now);
  return {
    sentenceId,
    ef: base.ef,
    interval: base.interval,
    repetitions: base.repetitions,
    dueDate: base.dueDate,
    status: base.status,
    lapses: base.lapses,
    lastQuality: base.lastQuality,
    lastReviewedAt: 0
  };
}

function toBaseSm2(card: SyntaxSm2Card): Sm2Card {
  return {
    wordId: 0,
    ef: Number.isFinite(card.ef) ? Math.max(MIN_EASE, card.ef) : INITIAL_EASE,
    interval: Number.isFinite(card.interval) && card.interval >= 0 ? Math.floor(card.interval) : 0,
    repetitions: Number.isFinite(card.repetitions) && card.repetitions >= 0 ? Math.floor(card.repetitions) : 0,
    dueDate: Number.isFinite(card.dueDate) ? card.dueDate : startOfDay(),
    status: card.status === 'learning' || card.status === 'mastered' ? card.status : 'new',
    lapses: Number.isFinite(card.lapses) && card.lapses >= 0 ? Math.floor(card.lapses) : 0,
    lastQuality: card.lastQuality === 0 || card.lastQuality === 3 || card.lastQuality === 5 ? card.lastQuality : null
  };
}

export function reviewSyntaxCard(
  card: SyntaxSm2Card,
  grade: Grade,
  now: number | Date = Date.now()
): SyntaxSm2Card {
  const reviewed = reviewCard(toBaseSm2(card), QUALITY[grade], now);
  const ts = now instanceof Date ? now.getTime() : Number(now);
  return {
    sentenceId: card.sentenceId,
    ef: reviewed.ef,
    interval: reviewed.interval,
    repetitions: reviewed.repetitions,
    dueDate: reviewed.dueDate,
    status: reviewed.status,
    lapses: reviewed.lapses,
    lastQuality: reviewed.lastQuality,
    lastReviewedAt: Number.isFinite(ts) ? Math.floor(ts) : Date.now()
  };
}

export function isSyntaxCardDue(card: SyntaxSm2Card | undefined, now: number | Date = Date.now()): boolean {
  if (!card) return false;
  return isDue(toBaseSm2(card), now);
}

export function getSyntaxCardStatus(
  card: SyntaxSm2Card | undefined,
  now: number | Date = Date.now()
): SyntaxCardStatus {
  if (!card) return 'new';
  if (isSyntaxCardDue(card, now)) return 'due';
  if (card.status === 'mastered') return 'mastered';
  if (card.status === 'learning') return 'learning';
  return 'new';
}

/** 根据 SM-2 到期状态筛选并按最紧迫优先排序今日待回炉句子 ID 列表 */
export function buildDueSyntaxQueue(
  sentences: ReadonlyArray<SyntaxSentence>,
  progress: Record<string, SyntaxSm2Card>,
  now: number | Date = Date.now()
): string[] {
  const dueItems: Array<{ id: string; dueDate: number; lapses: number; idx: number }> = [];
  sentences.forEach((item, idx) => {
    const card = progress[item.id];
    if (card && isSyntaxCardDue(card, now)) {
      dueItems.push({
        id: item.id,
        dueDate: card.dueDate,
        lapses: card.lapses,
        idx
      });
    }
  });
  dueItems.sort((a, b) => {
    if (a.dueDate !== b.dueDate) return a.dueDate - b.dueDate;
    if (b.lapses !== a.lapses) return b.lapses - a.lapses;
    return a.idx - b.idx;
  });
  return dueItems.map((item) => item.id);
}

/* ── AI 助教点拨 & 随手丢句结构化解析 ── */

export function buildSyntaxTutorPrompt(sentence: SyntaxSentence, focusStep?: number): string {
  const stepNote = focusStep === 1
    ? '我目前卡在「找核心谓语动词」，请用最通俗的话说明为什么这个词是核心谓语，其他动词为什么不是。'
    : focusStep === 2
      ? '我目前卡在「去枝叶抓主干」，请帮我讲清怎么一眼剥离修饰成分、抓出主干。'
      : focusStep === 3
        ? '请用白话拆解这句的修饰层级和考研英语二常考语法陷阱。'
        : '请结合考研英语二阅读和翻译标准，再给我做一次通俗顺译点拨与避坑提醒。';

  const predicates = sentence.chunks.filter((c) => c.isPredicate).map((c) => c.text).join(' / ');
  return [
    '我在「长难句拆解室」练习下面这句考研英语二风格长难句，请用简洁直白的中文点拨一下：',
    `原句：${sentence.sentence}`,
    `参考主干：${sentence.trunkEn}${predicates ? `（核心谓语：${predicates}）` : ''}`,
    `参考译文：${sentence.idiomaticZh}`,
    stepNote
  ].join('\n');
}

export const SYNTAX_ANALYZE_SYSTEM_PROMPT = [
  '你是考研英语二长难句拆解专家。请把用户提供的英文长难句严格拆解为纯 JSON（不要输出任何 Markdown 围栏以外的废话）。',
  'JSON 字段要求：',
  '{',
  '  "difficulty": 1 | 2 | 3,',
  '  "tags": ["core_trunk" | "clauses" | "non_finite" | "special"],',
  '  "tagLabels": ["2-4个中文语法考点短标签，如定语从句/非谓语/插入语"],',
  '  "trunkEn": "提炼后的英文核心主干",',
  '  "trunkZh": "核心主干中文直译",',
  '  "chunks": [',
  '    {',
  '      "text": "按原句顺序切分的英文意群片段（所有片段拼起来应完整覆盖原句）",',
  '      "role": "subject|predicate|object|attributive|adverbial|appositive|non_finite|connector",',
  '      "label": "简短中文成分名，如主语/核心谓语/定语从句/分词状语/插入语",',
  '      "isCore": true或false,',
  '      "isPredicate": true或false（仅核心主句谓语动词为true，至少1个）,',
  '      "foldable": true或false（定语/状语/插入语/非谓语等可折叠枝叶为true）,',
  '      "note": "一句话说明该块语法作用"',
  '    }',
  '  ],',
  '  "tree": [',
  '    { "level": 0|1|2, "badge": "主干/定语从句/状语/非谓语/插入语等", "role": "同上role", "text": "对应英文片段", "explain": "简明语法解析" }',
  '  ],',
  '  "literalZh": "贴近英文语序的直译",',
  '  "idiomaticZh": "符合考研英语二评分标准的地道中文顺译",',
  '  "translationTip": "1-2句英语二翻译拆分顺译技巧",',
  '  "keyPoint": "一句话总结本句最关键的破题抓手"',
  '}'
].join('\n');

export function buildSyntaxAnalyzeUserPrompt(rawSentence: string): string {
  return `请按 JSON 格式精准拆解以下英文长难句（面向考研英语二备考）：\n\n${rawSentence.trim()}`;
}

function extractFirstJsonObject(raw: string): Record<string, unknown> | null {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  const slice = candidate.slice(start, end + 1);
  try {
    const parsed = JSON.parse(slice);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function normalizeRole(value: unknown): SyntaxChunkRole {
  return typeof value === 'string' && VALID_ROLES.has(value as SyntaxChunkRole)
    ? (value as SyntaxChunkRole)
    : 'adverbial';
}

function normalizeTags(raw: unknown): SyntaxGrammarTag[] {
  if (!Array.isArray(raw)) return ['clauses'];
  const out: SyntaxGrammarTag[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && VALID_TAGS.has(item as SyntaxGrammarTag) && !out.includes(item as SyntaxGrammarTag)) {
      out.push(item as SyntaxGrammarTag);
    }
  }
  return out.length ? out : ['clauses'];
}

/** 当 AI 未返回合规 chunks 时，按标点/短语安全兜底切分，确保四步互动工坊始终可玩 */
function buildFallbackChunks(sentence: string, trunkEn: string): SyntaxChunk[] {
  const rawParts = sentence
    .split(/(?<=[,;—–:])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const parts = rawParts.length >= 2
    ? rawParts
    : sentence.split(/\s+/).reduce<string[]>((acc, word, idx) => {
      const bucket = Math.floor(idx / 4);
      acc[bucket] = acc[bucket] ? `${acc[bucket]} ${word}` : word;
      return acc;
    }, []);
  const trunkLower = trunkEn.toLowerCase();
  const chunks: SyntaxChunk[] = parts.map((part, idx) => {
    const inTrunk = trunkLower.length > 0 && trunkLower.includes(part.toLowerCase().replace(/[.,;:]+$/, ''));
    const role: SyntaxChunkRole = idx === 0
      ? 'subject'
      : idx === 1
        ? 'predicate'
        : inTrunk
          ? 'object'
          : 'adverbial';
    const isPredicate = idx === 1;
    const isCore = idx <= 1 || inTrunk;
    return {
      id: `c${idx + 1}`,
      text: part,
      role,
      label: SYNTAX_ROLE_META[role].label,
      isCore,
      isPredicate,
      foldable: !isCore,
      note: isCore ? '核心主干成分' : '修饰/补充成分'
    };
  });
  if (chunks.length > 0 && !chunks.some((c) => c.isPredicate)) {
    const predIdx = Math.min(1, chunks.length - 1);
    chunks[predIdx].isPredicate = true;
    chunks[predIdx].isCore = true;
    chunks[predIdx].foldable = false;
    chunks[predIdx].role = 'predicate';
    chunks[predIdx].label = '核心谓语';
  }
  return chunks;
}

function makeCustomSentenceId(now = Date.now()): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `syn_custom_${now}_${rand}`;
}

export function sanitizeSyntaxSentence(raw: unknown): SyntaxSentence | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const sentence = typeof obj.sentence === 'string' ? obj.sentence.replace(/\s+/g, ' ').trim() : '';
  if (!sentence || sentence.length < 8) return null;

  const id = typeof obj.id === 'string' && obj.id.trim()
    ? obj.id.trim().slice(0, 80)
    : makeCustomSentenceId();
  const source: 'builtin' | 'custom' = obj.source === 'builtin' ? 'builtin' : 'custom';
  const topic: SyntaxTopic = typeof obj.topic === 'string' && VALID_TOPICS.has(obj.topic as SyntaxTopic)
    ? (obj.topic as SyntaxTopic)
    : 'custom';
  const topicLabel = typeof obj.topicLabel === 'string' && obj.topicLabel.trim()
    ? obj.topicLabel.trim().slice(0, 20)
    : SYNTAX_TOPIC_LABELS[topic];
  const rawDiff = Number(obj.difficulty);
  const difficulty: 1 | 2 | 3 = rawDiff === 1 || rawDiff === 2 || rawDiff === 3 ? rawDiff : 2;
  const tags = normalizeTags(obj.tags);
  const tagLabels = Array.isArray(obj.tagLabels)
    ? obj.tagLabels
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .map((x) => x.trim().slice(0, 24))
      .slice(0, 4)
    : tags.map((t) => SYNTAX_TAG_META.find((m) => m.id === t)?.short || '语法拆解');

  const trunkEn = typeof obj.trunkEn === 'string' && obj.trunkEn.trim()
    ? obj.trunkEn.trim().slice(0, 400)
    : sentence;
  const trunkZh = typeof obj.trunkZh === 'string' && obj.trunkZh.trim()
    ? obj.trunkZh.trim().slice(0, 400)
    : '主干语义提取';

  let chunks: SyntaxChunk[] = [];
  if (Array.isArray(obj.chunks)) {
    obj.chunks.forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') return;
      const c = entry as Record<string, unknown>;
      const text = typeof c.text === 'string' ? c.text.trim() : '';
      if (!text) return;
      const role = normalizeRole(c.role);
      const isPredicate = c.isPredicate === true || role === 'predicate';
      const isCore = c.isCore === true || isPredicate || role === 'subject' || role === 'object';
      const foldable = typeof c.foldable === 'boolean'
        ? c.foldable && !isPredicate
        : (!isCore && (role === 'attributive' || role === 'adverbial' || role === 'appositive' || role === 'non_finite'));
      chunks.push({
        id: typeof c.id === 'string' && c.id.trim() ? c.id.trim().slice(0, 24) : `c${idx + 1}`,
        text: text.slice(0, 260),
        role,
        label: typeof c.label === 'string' && c.label.trim()
          ? c.label.trim().slice(0, 20)
          : SYNTAX_ROLE_META[role].label,
        isCore,
        isPredicate,
        foldable,
        note: typeof c.note === 'string' && c.note.trim() ? c.note.trim().slice(0, 160) : undefined
      });
    });
  }
  if (chunks.length < 2) {
    chunks = buildFallbackChunks(sentence, trunkEn);
  }
  if (!chunks.some((c) => c.isPredicate)) {
    const candidate = chunks.find((c) => c.role === 'predicate') || chunks[Math.min(1, chunks.length - 1)];
    if (candidate) {
      candidate.isPredicate = true;
      candidate.isCore = true;
      candidate.foldable = false;
    }
  }
  if (!chunks.some((c) => c.foldable)) {
    const nonCore = chunks.find((c) => !c.isCore && !c.isPredicate);
    if (nonCore) nonCore.foldable = true;
  }

  let tree: SyntaxTreeNode[] = [];
  if (Array.isArray(obj.tree)) {
    for (const node of obj.tree) {
      if (!node || typeof node !== 'object') continue;
      const n = node as Record<string, unknown>;
      const text = typeof n.text === 'string' ? n.text.trim() : '';
      if (!text) continue;
      const lvl = Number(n.level);
      const level: 0 | 1 | 2 = lvl === 0 || lvl === 1 || lvl === 2 ? lvl : 1;
      const role = normalizeRole(n.role);
      tree.push({
        level,
        badge: typeof n.badge === 'string' && n.badge.trim()
          ? n.badge.trim().slice(0, 20)
          : SYNTAX_ROLE_META[role].label,
        role,
        text: text.slice(0, 320),
        explain: typeof n.explain === 'string' && n.explain.trim()
          ? n.explain.trim().slice(0, 240)
          : '语法成分解析'
      });
    }
  }
  if (tree.length === 0) {
    tree = [
      { level: 0, badge: '核心主干', role: 'predicate', text: trunkEn, explain: trunkZh },
      ...chunks
        .filter((c) => c.foldable)
        .slice(0, 4)
        .map((c) => ({
          level: 1 as const,
          badge: c.label,
          role: c.role,
          text: c.text,
          explain: c.note || '修饰主干的枝叶成分'
        }))
    ];
  }

  const literalZh = typeof obj.literalZh === 'string' && obj.literalZh.trim()
    ? obj.literalZh.trim().slice(0, 600)
    : trunkZh;
  const idiomaticZh = typeof obj.idiomaticZh === 'string' && obj.idiomaticZh.trim()
    ? obj.idiomaticZh.trim().slice(0, 600)
    : literalZh;
  const translationTip = typeof obj.translationTip === 'string' && obj.translationTip.trim()
    ? obj.translationTip.trim().slice(0, 400)
    : '先译出主干核心动作，再按中文逻辑将长定语和状语拆成短句顺译。';
  const keyPoint = typeof obj.keyPoint === 'string' && obj.keyPoint.trim()
    ? obj.keyPoint.trim().slice(0, 240)
    : '先锁核心谓语动词，再剥离定状与插入修饰语。';

  const createdAt = Number.isFinite(Number(obj.createdAt)) && Number(obj.createdAt) > 0
    ? Math.floor(Number(obj.createdAt))
    : undefined;

  return {
    id,
    source,
    topic,
    topicLabel,
    difficulty,
    tags,
    tagLabels: tagLabels.length ? tagLabels : ['综合长难句'],
    sentence: sentence.slice(0, 1000),
    chunks,
    trunkEn,
    trunkZh,
    tree,
    literalZh,
    idiomaticZh,
    translationTip,
    keyPoint,
    ...(createdAt ? { createdAt } : {})
  };
}

export function parseAiSyntaxResponse(
  rawEnglishSentence: string,
  aiReplyText: string,
  now = Date.now()
): { ok: true; sentence: SyntaxSentence } | { ok: false; error: string } {
  const cleanEnglish = rawEnglishSentence.replace(/\s+/g, ' ').trim();
  if (cleanEnglish.length < 8) {
    return { ok: false, error: '请输入至少 8 个字符的完整英文句子。' };
  }
  const parsed = extractFirstJsonObject(aiReplyText);
  if (!parsed) {
    return { ok: false, error: 'AI 返回内容未包含可解析的结构化 JSON，请重试或换个模型。' };
  }
  const sanitized = sanitizeSyntaxSentence({
    ...parsed,
    id: makeCustomSentenceId(now),
    source: 'custom',
    topic: 'custom',
    topicLabel: '我的拆句',
    sentence: cleanEnglish,
    createdAt: now
  });
  if (!sanitized) {
    return { ok: false, error: '拆解结果字段不完整，请稍后重试。' };
  }
  return { ok: true, sentence: sanitized };
}
