/**
 * 考研英语二 · 英语知识运用（完形填空 Cloze）引擎
 * - 默认 10 空速刷 / 可选 20 空全真，满分 10 分（10 空 × 1 分 / 20 空 × 0.5 分）。
 * - 零 v-html：tokenizeClozeParagraph 将 `[1]`..`[N]` 拆为独立空位 token，其余单词复用核心词定位。
 */

import {
  formatLoreContextBlock,
  type ArgumentStructure,
  type ExamCustomConfig,
  type FormatLoreContextOptions,
  type LoreCard,
  type ReadingPassageRecord,
  type ReadingQuestion,
  type ReadingQuestionType
} from '@/utils/examStudio';
import {
  tokenizeReadingParagraph,
  type PassageGradeResult,
  type QuestionGradeResult,
  type ReadingToken,
  type TokenizeContext
} from '@/utils/examPlugins/readingPartA';

export interface ClozePromptInput {
  config: ExamCustomConfig;
  blankCount?: 10 | 20;
  structure: ArgumentStructure;
  recentTitles: string[];
  targetWords: string[];
  loreSummary?: string;
  loreCards?: LoreCard[];
  loreBudget?: FormatLoreContextOptions;
}

export interface ClozeToken extends ReadingToken {
  isBlank?: boolean;
  blankNumber?: number;
  questionIndex?: number;
}

const VALID_CLOZE_TYPES = new Set<ReadingQuestionType>([
  'cloze_vocab',
  'cloze_logic',
  'cloze_collocation'
]);

function normalizeClozeType(raw: unknown): ReadingQuestionType {
  if (typeof raw === 'string') {
    const s = raw.trim().toLowerCase();
    if (s === 'cloze_logic' || s === 'logic' || s === 'conjunction') return 'cloze_logic';
    if (s === 'cloze_collocation' || s === 'collocation' || s === 'phrase') return 'cloze_collocation';
    if (VALID_CLOZE_TYPES.has(s as ReadingQuestionType)) return s as ReadingQuestionType;
  }
  return 'cloze_vocab';
}

function stripOptionPrefix(raw: string): string {
  return String(raw ?? '')
    .trim()
    .replace(/^\s*(?:[\(\[（【]\s*[A-Da-d]\s*[\)\]）】]|[A-Da-d]\s*[\.、\)）:：\-])\s*/, '')
    .trim();
}

function parseAnswerIndex(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw <= 3) return raw;
  if (typeof raw === 'string') {
    const s = raw.trim().toUpperCase();
    if (/^[ABCD]$/.test(s)) return s.charCodeAt(0) - 65;
    if (/^[0-3]$/.test(s)) return Number(s);
    const m = s.match(/^[\(\[（【]?([ABCD])[\)\]）】\.、]?/);
    if (m) return m[1].charCodeAt(0) - 65;
  }
  return null;
}

function extractBalancedJson(raw: string): string {
  let text = String(raw ?? '').trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();
  const start = text.indexOf('{');
  if (start === -1) {
    throw new Error('未在模型输出中找到有效 JSON 对象（缺少 {）。');
  }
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
    if (ch === '"') inString = true;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start, i + 1).replace(/,\s*([}\]])/g, '$1');
      }
    }
  }
  throw new Error('JSON 大括号未闭合，模型输出可能被截断。');
}

export function buildClozePrompt(input: ClozePromptInput): string {
  const blankCount: 10 | 20 = input.blankCount === 20 || input.config.clozeBlankCount === 20 ? 20 : 10;
  const wordRange = blankCount === 20 ? '300–360' : '220–280';
  const avoidBlock = input.recentTitles.length > 0
    ? `\n- 避重黑名单（严禁使用以下近期已生成标题或雷同题材）：${input.recentTitles.slice(0, 10).join('、')}`
    : '';
  const wordsBlock = input.targetWords.length > 0
    ? `\n- 候选重点词（语义优先，仅择优自然融入 2–4 个与题材契合的词；不契合的词直接跳过，绝不强行硬塞）：${input.targetWords.join(', ')}`
    : '';
  const formattedLore = input.loreCards && input.loreCards.length > 0
    ? formatLoreContextBlock(input.loreCards, {
      maxCards: input.loreBudget?.maxCards ?? 5,
      maxTotalChars: input.loreBudget?.maxTotalChars ?? 600,
      ...(input.loreBudget?.maxItemChars !== undefined
        ? { maxItemChars: input.loreBudget.maxItemChars }
        : {})
    })
    : null;
  const loreBlock = formattedLore?.text
    ? `\n【角色与世界观设定卡（请保持事实与气质一致，勿照搬整段中文）】\n${formattedLore.text}`
    : (input.loreSummary?.trim() ? `\n- 背景设定参考：${input.loreSummary.trim()}` : '');

  return [
    `你是一位资深考研英语二命题专家，请命制一篇高质量「英语知识运用（完形填空）」试题（共 ${blankCount} 个空位）。`,
    '核心原则：英文行文自然、地道、逻辑严密，严禁拼凑违背常识的伪学术隐喻。',
    '思考预算纪律：思考阶段仅做简洁大纲与空位/干扰项逻辑推演，严禁在思考过程中预演完整正文、翻译或 JSON，直接把完整内容写入正式 JSON 输出。',
    `- 篇幅与段落：${wordRange} 词，3–4 段，论证结构采用「${input.structure.label}」（${input.structure.promptHint}）。`,
    `- 空位规范：正文中使用方括号编号 [1]、[2]、…、[${blankCount}] 内联标记，每个编号严格出现一次且按顺序分布。`,
    `- 考查分布：均衡覆盖词义辨析（cloze_vocab）、逻辑衔接（cloze_logic）与固定搭配（cloze_collocation）。`,
    `- 主题：${input.config.topic || '社会科技与文化观察'}`,
    `- 风格：${input.config.style || '经济学人社评'}`,
    input.config.worldview ? `- 世界观/场景：${input.config.worldview}` : '',
    input.config.protagonist ? `- 主角/视角：${input.config.protagonist}` : '',
    input.config.plot ? `- 核心事件：${input.config.plot}` : '',
    avoidBlock,
    wordsBlock,
    loreBlock,
    '',
    '请**仅输出一个合法 JSON 对象**（不要加多余解释），字段严格如下：',
    '{',
    '  "title": "英文标题",',
    '  "topic": "中文主题短语",',
    `  "blankCount": ${blankCount},`,
    '  "embeddedWords": ["实际自然融入的英文词"],',
    '  "paragraphs": ["含 [1] ... [N] 空位的英文段落数组"],',
    '  "translations": ["与 paragraphs 一一对应的完整中文译文（保留空位语境）"],',
    '  "questions": [',
    '    {',
    '      "index": 0,',
    '      "type": "cloze_vocab | cloze_logic | cloze_collocation",',
    '      "stem": "Blank [1]",',
    '      "options": ["optA", "optB", "optC", "optD"],',
    '      "optionTranslations": ["A 中文义", "B 中文义", "C 中文义", "D 中文义"],',
    '      "answer": 0,',
    '      "evidenceParagraph": 0,',
    '      "evidenceSentence": "该空所在英文原句",',
    '      "explanation": "简明中文解析（为何选正解 + 主要干扰项排除）"',
    '    }',
    '  ]',
    '}'
  ].filter(Boolean).join('\n');
}

export function parseClozeJson(
  raw: string,
  meta?: { config?: ExamCustomConfig; structure?: string; createdAt?: number; id?: string }
): ReadingPassageRecord {
  const jsonStr = extractBalancedJson(raw);
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(jsonStr) as Record<string, unknown>;
  } catch (err) {
    throw new Error(`完形填空 JSON 解析失败：${(err as Error).message}`);
  }

  const rawParas = Array.isArray(data.paragraphs) ? data.paragraphs : [];
  const paragraphs = rawParas.map((p) => String(p ?? '').trim()).filter(Boolean);
  if (paragraphs.length < 1) {
    throw new Error('完形填空缺少正文段落（paragraphs 为空）。');
  }

  const rawTrans = Array.isArray(data.translations) ? data.translations : [];
  const translations = paragraphs.map((_, idx) => String(rawTrans[idx] ?? '').trim());

  const rawQuestions = Array.isArray(data.questions) ? data.questions : [];
  if (rawQuestions.length < 4) {
    throw new Error(`完形填空题目数量不足（收到 ${rawQuestions.length} 空，至少需要 4 空）。`);
  }

  const recordId = meta?.id || `cloze_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const maxPara = paragraphs.length - 1;
  const questions: ReadingQuestion[] = [];

  for (let i = 0; i < rawQuestions.length; i += 1) {
    const q = rawQuestions[i] as Record<string, unknown>;
    if (!q || typeof q !== 'object') continue;
    const rawOpts = Array.isArray(q.options) ? q.options : [];
    const options = rawOpts.map((item) => stripOptionPrefix(String(item ?? ''))).filter(Boolean);
    if (options.length !== 4) {
      throw new Error(`第 ${i + 1} 空选项数量异常（需为 4 项，实际 ${options.length} 项）。`);
    }
    const answer = parseAnswerIndex(q.answer);
    if (answer === null) {
      throw new Error(`第 ${i + 1} 空答案格式无效（需为 A–D 或 0–3）。`);
    }
    const rawOptTrans = Array.isArray(q.optionTranslations) ? q.optionTranslations : [];
    const optionTranslations = rawOptTrans.length === 4
      ? rawOptTrans.map((item) => stripOptionPrefix(String(item ?? '')))
      : undefined;
    const evParaRaw = Number(q.evidenceParagraph);
    const evidenceParagraph = Number.isFinite(evParaRaw)
      ? Math.max(0, Math.min(maxPara, Math.floor(evParaRaw)))
      : 0;
    const stemRaw = String(q.stem ?? '').trim();

    questions.push({
      id: `${recordId}_q${i + 1}`,
      index: i,
      type: normalizeClozeType(q.type),
      stem: stemRaw || `Blank [${i + 1}]`,
      options,
      ...(optionTranslations && optionTranslations.every(Boolean) ? { optionTranslations } : {}),
      answer,
      evidenceParagraph,
      evidenceSentence: String(q.evidenceSentence ?? '').trim(),
      explanation: String(q.explanation ?? '').trim()
    });
  }

  const wordCount = paragraphs
    .join(' ')
    .replace(/\[\d+\]/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length;

  return {
    id: recordId,
    examType: 'cloze',
    createdAt: meta?.createdAt ?? Date.now(),
    title: String(data.title ?? '').trim() || 'Cloze Practice',
    topic: String(data.topic ?? meta?.config?.topic ?? '综合评述').trim(),
    structure: String(meta?.structure ?? '实证综述'),
    wordCount,
    paragraphs,
    translations,
    questions,
    embeddedWords: Array.isArray(data.embeddedWords)
      ? data.embeddedWords.map((w) => String(w ?? '').trim()).filter(Boolean)
      : [],
    blankCount: questions.length,
    ...(meta?.config ? { customConfig: { ...meta.config, clozeBlankCount: questions.length >= 16 ? 20 : 10 } } : {}),
    userAnswers: questions.map(() => null),
    submitted: false,
    score: 0,
    favorite: false,
    favoriteQuestionIds: [],
    wrongQuestionIds: []
  };
}

/**
 * 零 v-html 完形正文分词器：
 * 将 `[1]`..`[N]` 拆成独立可点击空位 token，其余文本复用 readingPartA 的核心词高亮分词。
 */
export function tokenizeClozeParagraph(
  text: string,
  ctx: TokenizeContext
): ClozeToken[] {
  const source = String(text ?? '');
  if (!source) return [];
  const out: ClozeToken[] = [];
  const blankRe = /\[(\d{1,2})\]/g;
  let last = 0;
  let match: RegExpExecArray | null = blankRe.exec(source);

  while (match !== null) {
    if (match.index > last) {
      const seg = source.slice(last, match.index);
      out.push(...tokenizeReadingParagraph(seg, ctx));
    }
    const blankNumber = Number(match[1]);
    out.push({
      text: match[0],
      isWord: false,
      level: 'none',
      isEvidence: false,
      isBlank: true,
      blankNumber,
      questionIndex: Math.max(0, blankNumber - 1)
    });
    last = match.index + match[0].length;
    match = blankRe.exec(source);
  }
  if (last < source.length) {
    out.push(...tokenizeReadingParagraph(source.slice(last), ctx));
  }
  return out;
}

/** 10 分制动态计分：10 空每空 1 分，20 空每空 0.5 分，其他空数按 10/N 四舍五入到 0.5 */
export function gradeClozePassage(
  passage: ReadingPassageRecord,
  userAnswers: Array<number | null>
): PassageGradeResult {
  const total = passage.questions.length;
  const wrongQuestionIds: string[] = [];
  const perQuestion: QuestionGradeResult[] = [];
  let correctCount = 0;

  for (let i = 0; i < total; i += 1) {
    const q = passage.questions[i];
    const picked = userAnswers[i];
    const userAnswer = typeof picked === 'number' ? picked : null;
    const isCorrect = userAnswer !== null && userAnswer === q.answer;
    if (isCorrect) {
      correctCount += 1;
    } else {
      wrongQuestionIds.push(q.id);
    }
    perQuestion.push({
      questionId: q.id,
      index: q.index,
      selected: userAnswer,
      correctAnswer: q.answer,
      isCorrect,
      score: isCorrect && total > 0 ? Math.round(((10 / total) * 100)) / 100 : 0
    });
  }

  const rawScore = total > 0 ? (correctCount / total) * 10 : 0;
  const score = Math.round(rawScore * 2) / 2;

  return {
    score,
    totalScore: 10,
    correctCount,
    totalQuestions: total,
    wrongQuestionIds,
    perQuestion
  };
}
