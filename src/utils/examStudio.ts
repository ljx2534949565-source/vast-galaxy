/**
 * 英语二真题工坊：题型插件注册表、数据结构、论证结构、避重黑名单与防淘汰存档清洗。
 */

export type ExamTypeId = 'reading_part_a' | 'new_type' | 'cloze' | 'translation' | 'writing';

export interface ExamTypePlugin {
  id: ExamTypeId;
  label: string;
  shortLabel: string;
  badge: string;
  description: string;
  scorePerQuestion: number;
  questionCount: number;
  totalScore: number;
  available: boolean;
}

export const EXAM_PLUGINS: readonly ExamTypePlugin[] = [
  {
    id: 'reading_part_a',
    label: '阅读理解 Part A',
    shortLabel: '阅读 A',
    badge: '已开放',
    description: '对标英语二传统阅读：350–420 词、4–5 段、5 道四选一学术评述题。',
    scorePerQuestion: 2,
    questionCount: 5,
    totalScore: 10,
    available: true
  },
  {
    id: 'new_type',
    label: '阅读新题型 Part B',
    shortLabel: '新题型',
    badge: '敬请期待',
    description: '多项对应与小标题匹配训练模块。',
    scorePerQuestion: 2,
    questionCount: 5,
    totalScore: 10,
    available: false
  },
  {
    id: 'cloze',
    label: '英语知识运用（完形）',
    shortLabel: '完形',
    badge: '敬请期待',
    description: '20 空语篇衔接与词汇辨析专项训练。',
    scorePerQuestion: 0.5,
    questionCount: 20,
    totalScore: 10,
    available: false
  },
  {
    id: 'translation',
    label: '英译汉（翻译）',
    shortLabel: '翻译',
    badge: '敬请期待',
    description: '长难句拆解与地道学术汉译批改。',
    scorePerQuestion: 15,
    questionCount: 1,
    totalScore: 15,
    available: false
  },
  {
    id: 'writing',
    label: '写作（小作文 / 大作文）',
    shortLabel: '写作',
    badge: '敬请期待',
    description: '应用文与图表议论文结构模板及范文生成。',
    scorePerQuestion: 15,
    questionCount: 1,
    totalScore: 15,
    available: false
  }
];

export function getExamPlugin(id: ExamTypeId): ExamTypePlugin {
  return EXAM_PLUGINS.find((plugin) => plugin.id === id) ?? EXAM_PLUGINS[0];
}

export interface ExamCustomConfig {
  style: string;
  topic: string;
  worldview: string;
  protagonist: string;
  plot: string;
  embedMistakes: boolean;
}

export interface ExamPreset {
  id: string;
  name: string;
  config: ExamCustomConfig;
  updatedAt: number;
}

export interface LoreCard {
  id: string;
  keyword: string;
  summary: string;
  source: 'web' | 'manual';
  updatedAt: number;
}

export interface WordFavoriteItem {
  addedAt: number;
  note?: string;
}

export type ReadingQuestionType = 'detail' | 'vocab' | 'inference' | 'attitude' | 'main_idea';

export interface ReadingQuestion {
  id: string;
  index: number;
  type: ReadingQuestionType;
  stem: string;
  options: [string, string, string, string];
  answer: 0 | 1 | 2 | 3;
  evidenceParagraph: number;
  evidenceSentence: string;
  explanation: string;
}

export interface ReadingPassageRecord {
  id: string;
  examType: ExamTypeId;
  createdAt: number;
  title: string;
  topic: string;
  structure: string;
  wordCount: number;
  paragraphs: string[];
  translations: string[];
  questions: ReadingQuestion[];
  embeddedWords: string[];
  customConfig?: ExamCustomConfig;
  userAnswers: Array<number | null>;
  submitted: boolean;
  submittedAt?: number;
  score: number;
  favorite: boolean;
  favoriteQuestionIds: string[];
  wrongQuestionIds: string[];
}

export interface ArgumentStructure {
  id: string;
  label: string;
  promptHint: string;
}

export const ARGUMENT_STRUCTURES: readonly ArgumentStructure[] = [
  {
    id: 'contrast_review',
    label: '对比评述',
    promptHint: '先呈现两种对立观点或政策路径，再通过数据/案例比较各自得失，末段给出冷静审慎的折中判断。'
  },
  {
    id: 'phenomenon_reversal',
    label: '现象反转',
    promptHint: '首段抛出现象与大众直觉，中段以新研究或现实反例推翻常识假设，末段揭示深层动因与启示。'
  },
  {
    id: 'culture_industry',
    label: '文化产业剖析',
    promptHint: '以某作品、平台或文化现象为切口，剖析商业模式、受众心理与制度约束，评估其长期价值。'
  },
  {
    id: 'empirical_synthesis',
    label: '实证综述',
    promptHint: '围绕一项核心议题串联两至三组研究发现，辩证分析方法局限与变量干扰，得出克制结论。'
  }
];

export const EXAM_ARCHIVE_LIMIT = 60;

export const STYLE_OPTIONS: readonly string[] = [
  '经济学人评述',
  '时代周刊特稿',
  '学术期刊专栏',
  '商业观察评论',
  '文化批评随笔'
];

export const TOPIC_OPTIONS: readonly string[] = [
  '科技与AI伦理',
  '商业与消费',
  '职场与教育',
  '文化与艺术',
  '生态与城市',
  '心理与社会'
];

export const DEFAULT_EXAM_CUSTOM_CONFIG: ExamCustomConfig = {
  style: STYLE_OPTIONS[0],
  topic: TOPIC_OPTIONS[0],
  worldview: '',
  protagonist: '',
  plot: '',
  embedMistakes: true
};

export const RANDOM_SCENARIO_SEEDS: readonly Omit<ExamCustomConfig, 'embedMistakes'>[] = [
  {
    style: '经济学人评述',
    topic: '科技与AI伦理',
    worldview: '近未来城市治理与算法审计制度',
    protagonist: '公共政策研究员林然',
    plot: '某AI调度系统虽显著降低通勤拥堵，却因隐性偏见引发社区对透明度的质疑'
  },
  {
    style: '文化批评随笔',
    topic: '文化与艺术',
    worldview: '独立游戏与当代数字博物馆生态',
    protagonist: '策展人周明',
    plot: '传统博物馆借叙事型数字展陈扭转客流下滑，却遭遇“娱乐化稀释学术性”的批评'
  },
  {
    style: '商业观察评论',
    topic: '商业与消费',
    worldview: '订阅制经济与维修权运动',
    protagonist: '消费分析师陈舒',
    plot: '智能家电厂商力推云端订阅模式，消费者围绕“硬件所有权”展开监管听证博弈'
  },
  {
    style: '学术期刊专栏',
    topic: '职场与教育',
    worldview: '混合办公时代的高校与企业协同',
    protagonist: '组织行为学者 Dr. Hayes',
    plot: '追踪调查发现远程实习提升了地域公平，却削弱了新人隐性经验习得效率'
  },
  {
    style: '时代周刊特稿',
    topic: '生态与城市',
    worldview: '海绵城市与旧工业区低碳改造',
    protagonist: '城市规划师沈岳',
    plot: '滨水公园在极端降雨中成功蓄洪，但周边租金上涨让老居民面临绅士化压力'
  },
  {
    style: '商业观察评论',
    topic: '心理与社会',
    worldview: '注意力经济与“数字极简”风潮',
    protagonist: '行为经济学家 Maya Lin',
    plot: '越来越多年轻人购买功能机以夺回专注力，厂商趁势推出溢价更高的“低干扰”设备'
  }
];

function cleanText(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function normalizeExamCustomConfig(value: unknown): ExamCustomConfig {
  if (!value || typeof value !== 'object') {
    return { ...DEFAULT_EXAM_CUSTOM_CONFIG };
  }
  const raw = value as Record<string, unknown>;
  const style = cleanText(raw.style, 40) || DEFAULT_EXAM_CUSTOM_CONFIG.style;
  const topic = cleanText(raw.topic, 40) || DEFAULT_EXAM_CUSTOM_CONFIG.topic;
  return {
    style,
    topic,
    worldview: cleanText(raw.worldview, 120),
    protagonist: cleanText(raw.protagonist, 60),
    plot: cleanText(raw.plot, 180),
    embedMistakes: typeof raw.embedMistakes === 'boolean' ? raw.embedMistakes : true
  };
}

export function pickRandomScenario(rng: () => number = Math.random): ExamCustomConfig {
  const raw = Number(rng());
  const normalized = Number.isFinite(raw) ? Math.min(0.999999, Math.max(0, raw)) : 0;
  const index = Math.floor(normalized * RANDOM_SCENARIO_SEEDS.length);
  const seed = RANDOM_SCENARIO_SEEDS[index] ?? RANDOM_SCENARIO_SEEDS[0];
  return {
    ...seed,
    embedMistakes: true
  };
}

export interface RecentBlacklist {
  titles: string[];
  topics: string[];
  structures: string[];
}

export function extractRecentBlacklist(
  archive: ReadingPassageRecord[],
  limit = 10
): RecentBlacklist {
  if (!Array.isArray(archive) || archive.length === 0 || limit <= 0) {
    return { titles: [], topics: [], structures: [] };
  }
  const sorted = [...archive].sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  const recent = sorted.slice(0, limit);
  const unique = (items: string[]) => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of items) {
      const cleaned = item.trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(cleaned);
    }
    return out;
  };
  return {
    titles: unique(recent.map((r) => String(r.title ?? ''))),
    topics: unique(recent.map((r) => String(r.topic ?? ''))),
    structures: unique(recent.map((r) => String(r.structure ?? '')))
  };
}

export function pickNextStructure(
  recentStructures: string[],
  rng: () => number = Math.random
): ArgumentStructure {
  const used = new Set(recentStructures.map((item) => item.trim().toLowerCase()).filter(Boolean));
  let candidates = ARGUMENT_STRUCTURES.filter(
    (s) => !used.has(s.id.toLowerCase()) && !used.has(s.label.toLowerCase())
  );
  if (candidates.length === 0) {
    const last = recentStructures[0]?.trim().toLowerCase() ?? '';
    candidates = last
      ? ARGUMENT_STRUCTURES.filter(
        (s) => s.id.toLowerCase() !== last && s.label.toLowerCase() !== last
      )
      : [...ARGUMENT_STRUCTURES];
  }
  if (candidates.length === 0) candidates = [...ARGUMENT_STRUCTURES];
  const raw = Number(rng());
  const normalized = Number.isFinite(raw) ? Math.min(0.999999, Math.max(0, raw)) : 0;
  return candidates[Math.floor(normalized * candidates.length)] ?? ARGUMENT_STRUCTURES[0];
}

export function findLoreCardByKeyword(
  cards: LoreCard[],
  ...queries: Array<string | undefined | null>
): LoreCard | null {
  if (!Array.isArray(cards) || cards.length === 0) return null;
  const normalizedQueries = queries
    .map((q) => (typeof q === 'string' ? q.trim().toLowerCase() : ''))
    .filter((q) => q.length >= 2);
  if (!normalizedQueries.length) return null;

  // 第一轮：精确匹配
  for (const query of normalizedQueries) {
    const exact = cards.find((card) => card.keyword.trim().toLowerCase() === query);
    if (exact) return exact;
  }
  // 第二轮：子串双向匹配
  for (const query of normalizedQueries) {
    const partial = cards.find((card) => {
      const key = card.keyword.trim().toLowerCase();
      return key.length >= 2 && (query.includes(key) || key.includes(query));
    });
    if (partial) return partial;
  }
  return null;
}

function isProtectedPassage(record: ReadingPassageRecord): boolean {
  return Boolean(
    record.favorite
    || (Array.isArray(record.favoriteQuestionIds) && record.favoriteQuestionIds.length > 0)
    || (Array.isArray(record.wrongQuestionIds) && record.wrongQuestionIds.length > 0)
  );
}

function sanitizeQuestion(raw: unknown, fallbackIndex: number, maxParagraph: number): ReadingQuestion | null {
  if (!raw || typeof raw !== 'object') return null;
  const q = raw as Record<string, unknown>;
  const stem = cleanText(q.stem, 400);
  if (!stem || !Array.isArray(q.options) || q.options.length !== 4) return null;
  const options = q.options.map((opt) => cleanText(opt, 260)) as [string, string, string, string];
  if (options.some((opt) => !opt)) return null;
  const answerNum = Number(q.answer);
  if (!Number.isInteger(answerNum) || answerNum < 0 || answerNum > 3) return null;
  const typeRaw = q.type;
  const type: ReadingQuestionType =
    typeRaw === 'detail'
    || typeRaw === 'vocab'
    || typeRaw === 'inference'
    || typeRaw === 'attitude'
    || typeRaw === 'main_idea'
      ? typeRaw
      : 'detail';
  const rawPara = Number(q.evidenceParagraph);
  const clampedPara = Number.isFinite(rawPara)
    ? Math.max(0, Math.min(maxParagraph, Math.floor(rawPara)))
    : 0;
  return {
    id: cleanText(q.id, 64) || `q_${fallbackIndex + 1}`,
    index: Number.isInteger(Number(q.index)) ? Number(q.index) : fallbackIndex,
    type,
    stem,
    options,
    answer: answerNum as 0 | 1 | 2 | 3,
    evidenceParagraph: clampedPara,
    evidenceSentence: cleanText(q.evidenceSentence, 400),
    explanation: cleanText(q.explanation, 600)
  };
}

function sanitizePassageRecord(raw: unknown): ReadingPassageRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const id = cleanText(item.id, 80);
  if (!id) return null;
  if (!Array.isArray(item.paragraphs)) return null;
  const paragraphs = item.paragraphs
    .map((p) => (typeof p === 'string' ? p.trim() : ''))
    .filter(Boolean);
  if (!paragraphs.length) return null;

  const maxParagraph = paragraphs.length - 1;
  const questions = Array.isArray(item.questions)
    ? item.questions
      .map((q, idx) => sanitizeQuestion(q, idx, maxParagraph))
      .filter((q): q is ReadingQuestion => q !== null)
    : [];
  if (!questions.length) return null;

  const rawTranslations = Array.isArray(item.translations) ? item.translations : [];
  const translations = paragraphs.map((_, idx) =>
    typeof rawTranslations[idx] === 'string' ? String(rawTranslations[idx]).trim() : ''
  );

  const examTypeRaw = item.examType;
  const examType: ExamTypeId =
    examTypeRaw === 'reading_part_a'
    || examTypeRaw === 'new_type'
    || examTypeRaw === 'cloze'
    || examTypeRaw === 'translation'
    || examTypeRaw === 'writing'
      ? examTypeRaw
      : 'reading_part_a';

  const questionIdSet = new Set(questions.map((q) => q.id));
  const sanitizeIdList = (list: unknown): string[] => {
    if (!Array.isArray(list)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const entry of list) {
      const qid = typeof entry === 'string' ? entry.trim() : '';
      if (!qid || seen.has(qid) || !questionIdSet.has(qid)) continue;
      seen.add(qid);
      out.push(qid);
    }
    return out;
  };

  const userAnswers = questions.map((_, idx) => {
    const val = Array.isArray(item.userAnswers) ? item.userAnswers[idx] : null;
    if (val === null || val === undefined) return null;
    const n = Number(val);
    return Number.isInteger(n) && n >= 0 && n <= 3 ? n : null;
  });

  const computedWordCount = paragraphs
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;

  return {
    id,
    examType,
    createdAt: Number.isFinite(Number(item.createdAt)) ? Number(item.createdAt) : 0,
    title: cleanText(item.title, 160) || 'Untitled Passage',
    topic: cleanText(item.topic, 80) || '综合评述',
    structure: cleanText(item.structure, 60) || '对比评述',
    wordCount: Number.isFinite(Number(item.wordCount)) && Number(item.wordCount) > 0
      ? Math.round(Number(item.wordCount))
      : computedWordCount,
    paragraphs,
    translations,
    questions,
    embeddedWords: Array.isArray(item.embeddedWords)
      ? item.embeddedWords.map((w) => cleanText(w, 40)).filter(Boolean)
      : [],
    ...(item.customConfig ? { customConfig: normalizeExamCustomConfig(item.customConfig) } : {}),
    userAnswers,
    submitted: item.submitted === true,
    ...(Number.isFinite(Number(item.submittedAt)) && Number(item.submittedAt) > 0
      ? { submittedAt: Number(item.submittedAt) }
      : {}),
    score: Number.isFinite(Number(item.score)) ? Number(item.score) : 0,
    favorite: item.favorite === true,
    favoriteQuestionIds: sanitizeIdList(item.favoriteQuestionIds),
    wrongQuestionIds: sanitizeIdList(item.wrongQuestionIds)
  };
}

/**
 * 清洗并裁剪真题存档：
 * - 过滤非法记录并按 id 去重，按 createdAt 倒序排列；
 * - 保留最新 limit（默认 60）篇；
 * - 只要文章满足 favorite || favoriteQuestionIds.length > 0 || wrongQuestionIds.length > 0，
 *   无论多早都永不因超限而淘汰。
 */
export function sanitizeExamArchive(
  value: unknown,
  limit = EXAM_ARCHIVE_LIMIT
): ReadingPassageRecord[] {
  if (!Array.isArray(value)) return [];
  const byId = new Map<string, ReadingPassageRecord>();
  for (const entry of value) {
    const clean = sanitizePassageRecord(entry);
    if (!clean) continue;
    const prev = byId.get(clean.id);
    if (!prev || clean.createdAt >= prev.createdAt) {
      byId.set(clean.id, clean);
    }
  }
  const sorted = [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
  const keepLimit = Math.max(0, Math.floor(limit));
  return sorted.filter((record, index) => index < keepLimit || isProtectedPassage(record));
}

export function sanitizeLoreCards(value: unknown): LoreCard[] {
  if (!Array.isArray(value)) return [];
  const byKey = new Map<string, LoreCard>();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as Record<string, unknown>;
    const keyword = cleanText(raw.keyword, 80);
    const summary = cleanText(raw.summary, 400);
    if (!keyword || !summary) continue;
    const id = cleanText(raw.id, 80) || `lore_${keyword.toLowerCase().replace(/\s+/g, '_')}`;
    const source: 'web' | 'manual' = raw.source === 'web' ? 'web' : 'manual';
    const updatedAt = Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : 0;
    const key = keyword.toLowerCase();
    const prev = byKey.get(key);
    if (!prev || updatedAt >= prev.updatedAt) {
      byKey.set(key, { id, keyword, summary, source, updatedAt });
    }
  }
  return [...byKey.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}

export function sanitizeExamPresets(value: unknown): ExamPreset[] {
  if (!Array.isArray(value)) return [];
  const byId = new Map<string, ExamPreset>();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as Record<string, unknown>;
    const id = cleanText(raw.id, 80);
    const name = cleanText(raw.name, 60);
    if (!id || !name) continue;
    const updatedAt = Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : 0;
    const config = normalizeExamCustomConfig(raw.config);
    const prev = byId.get(id);
    if (!prev || updatedAt >= prev.updatedAt) {
      byId.set(id, { id, name, config, updatedAt });
    }
  }
  return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}
