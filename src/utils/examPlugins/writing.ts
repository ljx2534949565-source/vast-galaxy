/**
 * 考研英语二 · 写作（应用文小作文 Part A 10 分 + 图表大作文 Part B 15 分）引擎
 * - buildWritingPrompt: 小作文（书信/邮件/通知/建议/道歉/推荐信等）与大作文（bar/line/pie/table 结构化图表）
 * - parseWritingJson: 强容错解析产出 ReadingPassageRecord
 * - buildWritingGradePrompt: 10 分 / 15 分官方五档精批 + 手写转录 + 2192 已背词库升级替换闭环
 * - collectLearnedVocabSample: 优先提取用户已掌握 / 收藏 / 学习中的 2192 核心词样本
 * - enrichVocabUpgradesWithLexicon: 精准校验/回填 2192 词库 Unit·Lesson，绝不编造坐标
 */

import {
  enrichVocabUpgradesWithLexicon,
  extractResilientJsonObject,
  type LearnedVocabSampleItem
} from '@/utils/examPlugins/translation';
import {
  formatLoreContextBlock,
  sanitizeWritingChartSpec,
  WRITING_GENRE_OPTIONS,
  type ExamCustomConfig,
  type FormatLoreContextOptions,
  type LoreCard,
  type ReadingPassageRecord,
  type RecentBlacklist,
  type WritingChartSpec,
  type WritingChartType,
  type WritingPart,
  type WritingPromptSpec
} from '@/utils/examStudio';
import type { WordItem } from '@/utils/quiz';
import type { Sm2Card } from '@/utils/sm2';
import { coreWordById, isCoreWordId } from '@/utils/wordLookup';

export { enrichVocabUpgradesWithLexicon };
export type { LearnedVocabSampleItem };

export interface WritingPromptOptions {
  config?: Partial<ExamCustomConfig>;
  blacklist?: Partial<RecentBlacklist>;
  embeddedWords?: string[];
  loreCard?: LoreCard | null;
  loreCards?: LoreCard[];
  loreBudget?: FormatLoreContextOptions;
}

export interface ParseWritingMeta {
  id?: string;
  createdAt?: number;
  topic?: string;
  structure?: string;
  embeddedWords?: string[];
  customConfig?: ExamCustomConfig;
  writingPart?: WritingPart;
}

export interface WritingGradePromptOptions {
  passage: ReadingPassageRecord;
  userDraft: string;
  isHandwritten: boolean;
  learnedWordsSample?: LearnedVocabSampleItem[];
}

export interface LearnedVocabProgressSource {
  progress?: Record<string, Sm2Card>;
  knownWords?: Record<string, number>;
  wordFavorites?: Record<string, { addedAt?: number }>;
  loaded?: boolean;
  init?: () => void;
}

/* ── 1. 从用户学习进度提取已背 2192 核心词样本 ── */

function toSampleItem(word: WordItem): LearnedVocabSampleItem {
  const lesson = Number.isInteger(word.lesson) && (word.lesson as number) > 0
    ? (word.lesson as number)
    : 1;
  const unit = Number.isInteger(word.unit) && word.unit > 0
    ? word.unit
    : Math.ceil(lesson / 4);
  return {
    id: word.id,
    word: word.word,
    meaning: word.meaning,
    ...(word.pos ? { pos: word.pos } : {}),
    unit,
    lesson
  };
}

/**
 * 从 progressStore 优先提取「已掌握 / 已标会背 / 收藏 / 学习中」的 2192 核心词样本，
 * 注入写作与翻译精批 Prompt，实现「用你背过的词升级表达」闭环。
 */
export function collectLearnedVocabSample(
  progressStore: LearnedVocabProgressSource | null | undefined,
  limit = 60
): LearnedVocabSampleItem[] {
  if (!progressStore || limit <= 0) return [];
  if (progressStore.loaded === false && typeof progressStore.init === 'function') {
    progressStore.init();
  }

  const maxCount = Math.max(1, Math.min(120, Math.floor(limit)));
  const seen = new Set<number>();
  const out: LearnedVocabSampleItem[] = [];

  const pushById = (wordId: number) => {
    if (out.length >= maxCount || seen.has(wordId)) return;
    if (!isCoreWordId(wordId)) return;
    const item = coreWordById.get(wordId);
    if (!item || !item.word) return;
    seen.add(wordId);
    out.push(toSampleItem(item));
  };

  const progressMap = progressStore.progress ?? {};
  const knownMap = progressStore.knownWords ?? {};
  const favMap = progressStore.wordFavorites ?? {};

  // 优先级 1：SM-2 已掌握词（按 repetitions / interval 优先）
  const masteredCards = Object.values(progressMap)
    .filter((card) => card && card.status === 'mastered' && Number.isInteger(card.wordId))
    .sort((a, b) => (b.repetitions - a.repetitions) || (b.interval - a.interval));
  for (const card of masteredCards) {
    pushById(card.wordId);
    if (out.length >= maxCount) return out;
  }

  // 优先级 2：用户手动标为「已会」的词（按最近标记倒序）
  const knownEntries = Object.entries(knownMap)
    .filter(([k]) => /^[1-9]\d*$/.test(k))
    .sort((a, b) => (Number(b[1]) || 0) - (Number(a[1]) || 0));
  for (const [k] of knownEntries) {
    pushById(Number(k));
    if (out.length >= maxCount) return out;
  }

  // 优先级 3：单词收藏夹（按最近收藏倒序）
  const favEntries = Object.entries(favMap)
    .filter(([k]) => /^[1-9]\d*$/.test(k))
    .sort((a, b) => (Number(b[1]?.addedAt) || 0) - (Number(a[1]?.addedAt) || 0));
  for (const [k] of favEntries) {
    pushById(Number(k));
    if (out.length >= maxCount) return out;
  }

  // 优先级 4：正在学习中的词（按 repetitions / dueDate 排序）
  const learningCards = Object.values(progressMap)
    .filter((card) => card && card.status === 'learning' && Number.isInteger(card.wordId))
    .sort((a, b) => (b.repetitions - a.repetitions) || (b.dueDate - a.dueDate));
  for (const card of learningCards) {
    pushById(card.wordId);
    if (out.length >= maxCount) return out;
  }

  return out;
}

/* ── 2. 写作命题 Prompt（小作文 Part A / 图表大作文 Part B） ── */

function chartTypeName(type: WritingChartType): string {
  switch (type) {
    case 'line': return '折线图（line）';
    case 'pie': return '饼图（pie）';
    case 'table': return '对比数据表（table）';
    default: return '柱状图（bar）';
  }
}

export function buildWritingPrompt(options: WritingPromptOptions = {}): string {
  const cfg = options.config ?? {};
  const part: WritingPart = cfg.writingPart === 'small' ? 'small' : 'big';
  const lines: string[] = [];

  const cards: LoreCard[] = [];
  if (Array.isArray(options.loreCards)) {
    for (const c of options.loreCards) {
      if (c && !cards.some((x) => x.id === c.id)) cards.push(c);
    }
  }
  if (options.loreCard && !cards.some((x) => x.id === options.loreCard!.id)) {
    cards.push(options.loreCard);
  }
  const loreBlock = cards.length > 0
    ? formatLoreContextBlock(cards, {
      maxCards: options.loreBudget?.maxCards ?? 5,
      maxTotalChars: options.loreBudget?.maxTotalChars ?? 600,
      ...(options.loreBudget?.maxItemChars !== undefined
        ? { maxItemChars: options.loreBudget.maxItemChars }
        : {})
    })
    : null;

  const banTitles = (options.blacklist?.titles ?? []).slice(0, 10);
  const banTopics = (options.blacklist?.topics ?? []).slice(0, 10);
  const candidates = (options.embeddedWords ?? []).map((w) => String(w ?? '').trim()).filter(Boolean).slice(0, 10);

  if (part === 'small') {
    const genre = cfg.writingGenre?.trim() || WRITING_GENRE_OPTIONS[0];
    lines.push(
      '你是考研英语（二）写作 Part A（应用文小作文，满分 10 分，约 100 词）命题专家。请命制一道贴近近年英语二真题风格的英文应用文写作题。',
      '',
      '【命题要求】',
      `- 应用文体裁：${genre}（可涵盖建议信、道歉信、推荐信、邀请信、感谢信、咨询信、投诉信、活动通知、招募告示、电子邮件等）。`,
      '- 题干（directions）用标准考研英语二英文写作指令书写，情境真实自然（校园学术交流、国际会议、社会实践、实习求职、社区公益等）。',
      '- 明确列出 2–3 条清晰的写作要点（requirements），并给出 3 步简洁清晰的参考提纲（sampleOutline）。',
      '- 词数要求：100–120 词，署名统一按真题惯例提示 Li Ming（不得泄露真实姓名）。',
      '- 思考预算纪律：思考阶段仅做要点构思，严禁在思考中预演完整题干或 JSON，直接输出正式 JSON。'
    );
    if (cfg.topic || cfg.worldview || cfg.protagonist || cfg.plot) {
      lines.push('', '【定制情境参考】');
      if (cfg.topic) lines.push(`- 话题领域：${cfg.topic}`);
      if (cfg.worldview) lines.push(`- 场景背景：${cfg.worldview}`);
      if (cfg.protagonist) lines.push(`- 身份/对象：${cfg.protagonist}`);
      if (cfg.plot) lines.push(`- 具体事由：${cfg.plot}`);
    }
    if (loreBlock?.text) {
      lines.push('', '【设定参考】', loreBlock.text);
    }
    if (candidates.length > 0) {
      lines.push('', `【参考高分词汇提示（可作为题干或提纲话题关联，严禁强塞）】${candidates.slice(0, 6).join(', ')}`);
    }
    if (banTitles.length > 0 || banTopics.length > 0) {
      lines.push('', '【避重黑名单】');
      if (banTitles.length > 0) lines.push(`- 避免雷同标题：${banTitles.join(' / ')}`);
      if (banTopics.length > 0) lines.push(`- 避免雷同题材：${banTopics.join(' / ')}`);
    }
    lines.push(
      '',
      '【输出格式要求（严格只输出一个合法 JSON 对象，不要 markdown 代码围栏或多余寒暄）】',
      '{',
      '  "title": "简短中文或英文命题标题（如：校园国际文化节建议信）",',
      '  "topic": "中文话题标签",',
      '  "part": "small",',
      `  "genre": "${genre}",`,
      '  "directions": "Directions:\\nSuppose you are planning to... Write an email/letter/notice to...\\nYou should write about 100 words neatly. Do not sign your own name; use \\"Li Ming\\" instead.",',
      '  "requirements": ["要点1：写明写信/发通知目的", "要点2：提出具体建议或核心细节", "要点3：表达期待或感谢"],',
      '  "wordLimit": { "min": 100, "max": 120 },',
      '  "sampleOutline": ["首段：寒暄并点明写作目的", "中段：分两点具体展开核心内容", "末段：客套收尾并署名 Li Ming"],',
      '  "embeddedWords": ["相关话题核心词1", "相关话题核心词2"]',
      '}'
    );
    return lines.join('\n');
  }

  // 图表大作文 Part B（15 分，150–200 词）
  const chartType: WritingChartType =
    cfg.chartType === 'line' || cfg.chartType === 'pie' || cfg.chartType === 'table'
      ? cfg.chartType
      : 'bar';

  lines.push(
    '你是考研英语（二）写作 Part B（图表大作文，满分 15 分，约 150 词）命题专家。请命制一道贴近近年英语二真题风格的动态图表分析写作题。',
    '',
    '【命题要求】',
    `- 指定图表类型：${chartTypeName(chartType)}。`,
    '- 题材应聚焦中国当代社会、科技、教育、青年消费、就业、健康或文化趋势，数据真实合理、具有清晰的变化趋势或显著对比，便于考生写出「首段描述图表数据 → 中段分析 2–3 条原因 → 末段趋势预测/个人评论」的三段式高分作文。',
    '- 必须提供严格结构化的 `chart` 字段，保证前端原生 SVG/表格能直接精准绘制：',
    chartType === 'pie'
      ? '  - 饼图（pie）：提供 4–6 个 categories 与 1 个 series，values 为各占比数值（合计为 100，unit 为 "%"）。'
      : '  - 柱状图/折线图/表格：提供 4–5 个 categories（如年份或调研项）与 1–3 个 series，每个 series 的 values 长度必须与 categories 完全一致且全部为有效数字，标明清晰单位 `unit`。',
    '- 题干（directions）沿用考研英语二真题英文指令，包含三项写作要求（1) interpret the chart, and 2) give your comments，150–200 words）。',
    '- 思考预算纪律：思考阶段仅做趋势与数据结构规划，严禁在思考中预演完整题干或 JSON，直接输出正式 JSON。'
  );

  if (cfg.topic || cfg.style || cfg.worldview || cfg.plot) {
    lines.push('', '【定制题材参考】');
    if (cfg.topic) lines.push(`- 调研领域：${cfg.topic}`);
    if (cfg.style) lines.push(`- 切入视角：${cfg.style}`);
    if (cfg.worldview) lines.push(`- 背景语境：${cfg.worldview}`);
    if (cfg.plot) lines.push(`- 核心趋势/矛盾：${cfg.plot}`);
  }
  if (loreBlock?.text) {
    lines.push('', '【设定参考】', loreBlock.text);
  }
  if (candidates.length > 0) {
    lines.push('', `【参考高分词汇提示】${candidates.slice(0, 6).join(', ')}`);
  }
  if (banTitles.length > 0 || banTopics.length > 0) {
    lines.push('', '【避重黑名单】');
    if (banTitles.length > 0) lines.push(`- 避免雷同标题：${banTitles.join(' / ')}`);
    if (banTopics.length > 0) lines.push(`- 避免雷同题材：${banTopics.join(' / ')}`);
  }

  lines.push(
    '',
    '【输出格式要求（严格只输出一个合法 JSON 对象，不要 markdown 代码围栏或多余寒暄）】',
    '{',
    '  "title": "图表大作文标题（如：2020–2024 大学生阅读方式变化调查）",',
    '  "topic": "中文题材标签",',
    '  "part": "big",',
    '  "genre": "图表作文",',
    '  "directions": "Directions:\\nWrite an essay based on the chart below. In your essay, you should\\n1) interpret the chart, and\\n2) give your comments.\\nYou should write about 150 words neatly. (15 points)",',
    '  "requirements": ["准确概括图表核心数据与变化趋势", "从社会、技术或个人维度剖析 2–3 条深层原因", "给出客观平衡的个人评价或未来展望"],',
    '  "wordLimit": { "min": 150, "max": 200 },',
    '  "sampleOutline": ["第一段：点明图表主题并精准提炼关键数据对比/趋势", "第二段：多维度剖析现象背后的驱动因素", "第三段：总结观点并展望未来走向"],',
    '  "chart": {',
    `    "type": "${chartType}",`,
    '    "title": "图表主标题（中英双语或中文）",',
    '    "subtitle": "调研样本或年份说明（选填）",',
    '    "unit": "%",',
    '    "categories": ["2021", "2022", "2023", "2024"],',
    '    "series": [',
    '      { "name": "系列A", "values": [28, 36, 49, 62] }',
    '    ],',
    '    "footnotes": ["数据来源：模拟考研调研统计"]',
    '  },',
    '  "embeddedWords": ["相关话题核心词1", "相关话题核心词2"]',
    '}'
  );

  return lines.join('\n');
}

/* ── 3. 写作 JSON 解析 ── */

function normalizeRawChart(raw: unknown, fallbackType?: WritingChartType): WritingChartSpec | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const categories = Array.isArray(obj.categories)
    ? obj.categories
    : Array.isArray(obj.labels)
      ? obj.labels
      : [];
  const rawSeries = Array.isArray(obj.series)
    ? obj.series
    : Array.isArray(obj.datasets)
      ? obj.datasets
      : [];
  const normalizedSeries = rawSeries.map((entry) => {
    if (!entry || typeof entry !== 'object') return entry;
    const item = entry as Record<string, unknown>;
    return {
      ...item,
      name: item.name ?? item.label ?? '数值',
      values: Array.isArray(item.values) ? item.values : (Array.isArray(item.data) ? item.data : [])
    };
  });
  return sanitizeWritingChartSpec({
    ...obj,
    type: obj.type ?? fallbackType ?? 'bar',
    categories,
    series: normalizedSeries
  });
}

export function parseWritingJson(
  rawText: string,
  meta: ParseWritingMeta = {}
): ReadingPassageRecord {
  const jsonText = extractResilientJsonObject(rawText, '写作试题');
  let data: Record<string, unknown>;
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('顶层结构必须是 JSON 对象。');
    }
    data = parsed as Record<string, unknown>;
  } catch (err) {
    throw new Error(`写作 JSON 语法解析失败：${(err as Error)?.message ?? String(err)}`);
  }

  const part: WritingPart =
    data.part === 'small'
      ? 'small'
      : data.part === 'big'
        ? 'big'
        : meta.writingPart ?? meta.customConfig?.writingPart ?? (data.chart ? 'big' : 'small');

  const directions = typeof data.directions === 'string' && data.directions.trim()
    ? data.directions.trim()
    : typeof data.prompt === 'string' && data.prompt.trim()
      ? data.prompt.trim()
      : '';
  if (!directions) {
    throw new Error('写作试题缺少题目指令（directions 为空）。');
  }

  const genre = typeof data.genre === 'string' && data.genre.trim()
    ? data.genre.trim()
    : (part === 'small' ? (meta.customConfig?.writingGenre || '应用文') : '图表作文');

  const requirements = Array.isArray(data.requirements)
    ? data.requirements.map((r) => String(r ?? '').trim()).filter(Boolean).slice(0, 8)
    : [];

  const sampleOutline = Array.isArray(data.sampleOutline)
    ? data.sampleOutline.map((o) => String(o ?? '').trim()).filter(Boolean).slice(0, 6)
    : [];

  const rawLimit = (data.wordLimit && typeof data.wordLimit === 'object')
    ? (data.wordLimit as Record<string, unknown>)
    : undefined;
  const min = Number.isFinite(Number(rawLimit?.min)) && Number(rawLimit?.min) > 0
    ? Math.round(Number(rawLimit?.min))
    : (part === 'small' ? 100 : 150);
  const max = Number.isFinite(Number(rawLimit?.max)) && Number(rawLimit?.max) >= min
    ? Math.round(Number(rawLimit?.max))
    : (part === 'small' ? 120 : 200);

  const chart = part === 'big'
    ? normalizeRawChart(data.chart, meta.customConfig?.chartType)
    : undefined;
  if (part === 'big' && !chart) {
    throw new Error('图表大作文缺少合法的 chart 图表数据（需要 title、categories 与 series 数值）。');
  }

  const writingSpec: WritingPromptSpec = {
    part,
    genre,
    directions,
    requirements,
    wordLimit: { min, max },
    ...(chart ? { chart } : {}),
    ...(sampleOutline.length ? { sampleOutline } : {})
  };

  const modelEmbedded = Array.isArray(data.embeddedWords)
    ? data.embeddedWords.map((w) => String(w ?? '').trim()).filter(Boolean)
    : [];
  const embeddedWords = modelEmbedded.length > 0
    ? Array.from(new Set(modelEmbedded))
    : Array.from(new Set((meta.embeddedWords ?? []).map((w) => w.trim()).filter(Boolean)));

  const createdAt = meta.createdAt ?? Date.now();
  const id = meta.id ?? `writing_${part}_${createdAt}_${Math.random().toString(36).slice(2, 7)}`;
  const wordCount = directions.split(/\s+/).filter(Boolean).length;

  return {
    id,
    examType: 'writing',
    createdAt,
    title: typeof data.title === 'string' && data.title.trim()
      ? data.title.trim()
      : (part === 'small' ? `应用文小作文 · ${genre}` : (chart?.title || '图表大作文 Part B')),
    topic: (typeof data.topic === 'string' && data.topic.trim()) || meta.topic || meta.customConfig?.topic || (part === 'small' ? genre : '图表分析'),
    structure: meta.structure || (part === 'small' ? '小作文 Part A' : '大作文 Part B'),
    wordCount,
    paragraphs: [directions],
    translations: [''],
    questions: [],
    embeddedWords,
    ...(meta.customConfig ? { customConfig: { ...meta.customConfig, writingPart: part } } : {}),
    writingSpec,
    userAnswers: [],
    submitted: false,
    score: 0,
    favorite: false,
    favoriteQuestionIds: [],
    wrongQuestionIds: []
  };
}

/* ── 4. 写作精批 Prompt（小作文 10 分 / 大作文 15 分 + 已背词库升级闭环） ── */

function serializeChartForPrompt(chart?: WritingChartSpec): string {
  if (!chart) return '';
  const unit = chart.unit ? `（单位：${chart.unit}）` : '';
  const header = `图表：${chart.title}${unit} [${chart.type}]`;
  const rows = chart.series.map((s) =>
    `- ${s.name}：${chart.categories.map((cat, idx) => `${cat}=${s.values[idx] ?? 0}`).join('，')}`
  );
  return [header, ...rows].join('\n');
}

export function buildWritingGradePrompt(options: WritingGradePromptOptions): string {
  const { passage, userDraft, isHandwritten, learnedWordsSample } = options;
  const spec = passage.writingSpec;
  const part: WritingPart = spec?.part === 'small' ? 'small' : 'big';
  const maxScore = part === 'small' ? 10 : 15;
  const directions = spec?.directions || passage.paragraphs.join('\n\n');
  const requirements = spec?.requirements ?? [];
  const chartText = serializeChartForPrompt(spec?.chart);

  const learnedBlock = Array.isArray(learnedWordsSample) && learnedWordsSample.length > 0
    ? learnedWordsSample
      .slice(0, 60)
      .map((w) => `${w.word} (${w.pos ? `${w.pos} ` : ''}${w.meaning}; U${w.unit}·L${w.lesson})`)
      .join('\n')
    : '';

  const lines: string[] = [
    part === 'small'
      ? '你是考研英语（二）阅卷组小作文（Part A 应用文，满分 10 分）精批导师。请依据官方五档评分标准对考生作文进行专业、细致的红笔精批。'
      : '你是考研英语（二）阅卷组大作文（Part B 图表作文，满分 15 分）精批导师。请依据官方五档评分标准对考生作文进行专业、细致的红笔精批。',
    '',
    part === 'small'
      ? [
        '【英语二小作文 10 分五档标准】',
        '- 第一档（9–10 分）：全面覆盖全部要点，格式语域得体，语法词汇丰富准确，衔接自然。',
        '- 第二档（7–8 分）：覆盖全部要点，语域较得体，有少量语言小错但不影响理解。',
        '- 第三档（5–6 分）：基本完成任务但漏掉次要信息或有较多语法错误，句式较单调。',
        '- 第四档（3–4 分）：漏掉主要内容或语法错误严重影响理解，词数明显不足。',
        '- 第五档（0–2 分）：严重跑题、字数极少或难以成句。'
      ].join('\n')
      : [
        '【英语二大作文 15 分五档标准】',
        '- 第一档（13–15 分）：准确提炼图表趋势与数据，原因剖析深刻合理，结构严谨，句式多样、高级词汇运用自然准确。',
        '- 第二档（10–12 分）：较好完成图表描述与评述，逻辑清晰，有少量语言错误但不影响表达。',
        '- 第三档（7–9 分）：基本完成任务，图表数据抓得不够准或论证较浅，存在一定语法拼写错误。',
        '- 第四档（4–6 分）：漏掉关键趋势或大段偏题，中式英语与语法错误较多。',
        '- 第五档（0–3 分）：严重跑题、词数严重不足或几乎无法理解。'
      ].join('\n'),
    '',
    '【题目指令】',
    directions
  ];

  if (requirements.length > 0) {
    lines.push('', '【评分要点】', ...requirements.map((r, i) => `${i + 1}. ${r}`));
  }
  if (chartText) {
    lines.push('', '【图表精确数据（核对考生是否写错数字或趋势）】', chartText);
  }

  if (isHandwritten) {
    lines.push(
      '',
      '【手写拍照交卷识别要求（极重要）】',
      '- 考生上传了手写英文作文照片。请先在 JSON 的 `transcript` 字段中**逐词忠实转录**考生手写英文全文，必须保留考生原本的拼写错误、语法错误与标点（绝不可自动纠错润色后再批改），并方便考生核对修改后重新批改。',
      '- 随后严格基于转录出的真实作文打分、逐句红笔批改并给出升级建议。'
    );
    if (userDraft.trim()) {
      lines.push(`- 考生补充备注：${userDraft.trim()}`);
    }
  } else {
    lines.push('', '【考生提交的英文作文】', userDraft.trim());
  }

  if (learnedBlock) {
    lines.push(
      '',
      '【✨ 用你背过的词升级表达（核心任务，严格基于下方已背词库）】',
      '- 请扫描考生作文中较平淡或重复的普通表达（如 very important / make better / a lot of / solve / good 等），从下方【考生已背核心词库】中精准挑选 3–5 个**最贴合本篇语境**的词，给出点对点升级方案写入 `vocabUpgrades`。',
      '- `upgraded` 必须是下方列表中真实存在的单词（原形或自然搭配，首选单词原形便于词库精确匹配），并说明替换理由 `reason` 与结合本篇作文的改写例句 `example`。',
      learnedBlock
    );
  } else {
    lines.push(
      '',
      '【词汇升级建议】',
      '- 请挑出考生作文中 2–4 处较平淡的普通表达，在 `vocabUpgrades` 中给出考研英语二高频升级词与改写例句。'
    );
  }

  lines.push(
    '',
    '【输出格式要求（严格只输出一个合法 JSON 对象，不要 markdown 代码围栏或多余寒暄）】',
    '{',
    `  "score": ${part === 'small' ? 8 : 12},`,
    `  "maxScore": ${maxScore},`,
    `  "bandLabel": "${part === 'small' ? '第二档 7–8 分' : '第二档 10–12 分'}",`,
    ...(isHandwritten ? ['  "transcript": "逐词忠实转录的考生手写英文作文全文",'] : []),
    '  "overallComment": "简明总评：先肯定结构/立意亮点，再指出最关键的 1–2 个提分动作",',
    '  "dimensions": {',
    '    "content": "内容要点覆盖 / 图表数据准确性点评",',
    '    "structure": "三段式结构、主题句与衔接词点评",',
    '    "grammar": "句式多样性与语法准确度点评",',
    '    "vocabulary": "用词精准度与语域得体度点评"',
    '  },',
    '  "corrections": [',
    '    {',
    '      "original": "考生原句",',
    '      "issue": "问题标签与简短原因（如：中式表达 / 主谓不一致 / 冠词缺失）",',
    '      "improved": "地道高分改写句",',
    '      "category": "grammar | vocab | logic | style"',
    '    }',
    '  ],',
    '  "vocabUpgrades": [',
    '    {',
    '      "original": "考生原普通表达",',
    '      "upgraded": "已背核心词（精准英文原形）",',
    '      "meaning": "中文核心释义",',
    '      "reason": "为什么替换后更贴合考研高分语域",',
    '      "example": "使用该词改写考生原句后的示范句"',
    '    }',
    '  ],',
    `  "referenceModel": "一篇符合考研英语二${part === 'small' ? '100–120 词应用文' : '150–190 词图表大作文'}第一档标准的高分英文范文（使用 \\n\\n 分段）"`,
    '}'
  );

  return lines.join('\n');
}
