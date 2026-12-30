/**
 * 考研英语二 · 阅读新题型 Part B 引擎
 * - 支持两种官方子题型：
 *   1) headings：小标题对应（5 个段落匹配 7 个小标题 A–G）
 *   2) matching：多项对应（5 个人物/机构观点匹配 7 条论述 A–G）
 * - 每题 2 分，满分 10 分。
 */

import {
  formatLoreContextBlock,
  type ArgumentStructure,
  type ExamCustomConfig,
  type FormatLoreContextOptions,
  type LoreCard,
  type OptionBankItem,
  type ReadingPassageRecord,
  type ReadingQuestion
} from '@/utils/examStudio';
import type { PassageGradeResult, QuestionGradeResult } from '@/utils/examPlugins/readingPartA';

export type NewTypeSubtype = 'headings' | 'matching';

export interface NewTypePromptInput {
  config: ExamCustomConfig;
  subtype?: NewTypeSubtype;
  structure: ArgumentStructure;
  recentTitles: string[];
  targetWords: string[];
  loreSummary?: string;
  loreCards?: LoreCard[];
  loreBudget?: FormatLoreContextOptions;
}

const OPTION_KEYS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'] as const;

function stripOptionPrefix(raw: string): string {
  return String(raw ?? '')
    .trim()
    .replace(/^\s*(?:[\(\[（【]\s*[A-Ga-g]\s*[\)\]）】]|[A-Ga-g]\s*[\.、\)）:：\-])\s*/, '')
    .trim();
}

function parseSevenAnswerIndex(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw <= 6) return raw;
  if (typeof raw === 'string') {
    const s = raw.trim().toUpperCase();
    if (/^[A-G]$/.test(s)) return s.charCodeAt(0) - 65;
    if (/^[0-6]$/.test(s)) return Number(s);
    const m = s.match(/^[\(\[（【]?([A-G])[\)\]）】\.、]?/);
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

export function buildNewTypePrompt(input: NewTypePromptInput): string {
  const subtype: NewTypeSubtype = input.subtype || input.config.newTypeSubtype || 'headings';
  const subtypeLabel = subtype === 'headings' ? '小标题对应（Choose the best heading）' : '多项对应（Matching）';
  const subtypeRule = subtype === 'headings'
    ? '设计 5 个独立正文段（paragraphs 共 5 段），为每一段从 7 个小标题 [A]–[G] 中选出最匹配的一项（5 题互不重复，多出 2 个强干扰小标题）。'
    : '设计一篇 5 段外刊报道（含 5 位具名人物/机构），在 questions 中给出 5 位人物/机构名称，从 7 条观点摘要 [A]–[G] 中选出最匹配的一项（5 题互不重复，多出 2 个干扰观点）。';

  const avoidBlock = input.recentTitles.length > 0
    ? `\n- 避重黑名单（严禁雷同）：${input.recentTitles.slice(0, 10).join('、')}`
    : '';
  const wordsBlock = input.targetWords.length > 0
    ? `\n- 候选重点词（语义优先，择优自然融入 2–4 个，不契合直接跳过）：${input.targetWords.join(', ')}`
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
    `你是一位资深考研英语二命题专家，请命制一篇「阅读新题型 Part B · ${subtypeLabel}」试题。`,
    '核心原则：英文行文自然地道、逻辑严密，干扰项具有真题级迷惑性（局部偷换/过度概括/无中生有）。',
    '思考预算纪律：思考阶段仅做段落大纲与干扰项逻辑推演，严禁在思考过程中预演完整正文、翻译或 JSON，直接把完整内容写入正式 JSON 输出。',
    `- 子题型要求：${subtypeRule}`,
    `- 篇幅与结构：380–450 词，5 段，论证结构参考「${input.structure.label}」（${input.structure.promptHint}）。`,
    `- 主题：${input.config.topic || '科技伦理与社会治理'}`,
    `- 风格：${input.config.style || '经济学人社评'}`,
    input.config.worldview ? `- 世界观/场景：${input.config.worldview}` : '',
    input.config.protagonist ? `- 主角/视角：${input.config.protagonist}` : '',
    input.config.plot ? `- 核心事件：${input.config.plot}` : '',
    avoidBlock,
    wordsBlock,
    loreBlock,
    '',
    '请**仅输出一个合法 JSON 对象**，字段严格如下：',
    '{',
    '  "title": "英文标题",',
    '  "topic": "中文主题短语",',
    `  "newTypeSubtype": "${subtype}",`,
    '  "embeddedWords": ["实际融入的英文词"],',
    '  "paragraphs": ["第1段英文", "第2段英文", "第3段英文", "第4段英文", "第5段英文"],',
    '  "translations": ["第1段译文", "第2段译文", "第3段译文", "第4段译文", "第5段译文"],',
    '  "optionBank": [',
    '    { "key": "A", "text": "选项 A 英文", "translation": "选项 A 中文译文" },',
    '    { "key": "B", "text": "选项 B 英文", "translation": "选项 B 中文译文" },',
    '    { "key": "C", "text": "选项 C 英文", "translation": "选项 C 中文译文" },',
    '    { "key": "D", "text": "选项 D 英文", "translation": "选项 D 中文译文" },',
    '    { "key": "E", "text": "选项 E 英文", "translation": "选项 E 中文译文" },',
    '    { "key": "F", "text": "选项 F 英文", "translation": "选项 F 中文译文" },',
    '    { "key": "G", "text": "选项 G 英文", "translation": "选项 G 中文译文" }',
    '  ],',
    '  "questions": [',
    '    {',
    '      "index": 0,',
    `      "type": "${subtype === 'headings' ? 'new_headings' : 'new_matching'}",`,
    `      "stem": "${subtype === 'headings' ? 'Paragraph 1' : '人物/机构名'}",`,
    '      "questionTranslation": "题干中文说明",',
    '      "answer": 0,',
    '      "evidenceParagraph": 0,',
    '      "evidenceSentence": "对应原文关键句",',
    '      "explanation": "简明中文解析（为何匹配该项）"',
    '    }',
    '  ]',
    '}'
  ].filter(Boolean).join('\n');
}

export function parseNewTypeJson(
  raw: string,
  meta?: { config?: ExamCustomConfig; structure?: string; createdAt?: number; id?: string; subtype?: NewTypeSubtype }
): ReadingPassageRecord {
  const jsonStr = extractBalancedJson(raw);
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(jsonStr) as Record<string, unknown>;
  } catch (err) {
    throw new Error(`新题型 JSON 解析失败：${(err as Error).message}`);
  }

  const rawParas = Array.isArray(data.paragraphs) ? data.paragraphs : [];
  const paragraphs = rawParas.map((p) => String(p ?? '').trim()).filter(Boolean);
  if (paragraphs.length < 3) {
    throw new Error(`新题型正文段落不足（收到 ${paragraphs.length} 段，至少需要 3 段）。`);
  }

  const rawTrans = Array.isArray(data.translations) ? data.translations : [];
  const translations = paragraphs.map((_, idx) => String(rawTrans[idx] ?? '').trim());

  const rawBank = Array.isArray(data.optionBank) ? data.optionBank : [];
  if (rawBank.length !== 7) {
    throw new Error(`新题型选项池需严格为 7 项（A–G），实际收到 ${rawBank.length} 项。`);
  }
  const optionBank: OptionBankItem[] = rawBank.map((entry, idx) => {
    const key = OPTION_KEYS[idx];
    if (typeof entry === 'string') {
      return { key, text: stripOptionPrefix(entry) };
    }
    const obj = (entry || {}) as Record<string, unknown>;
    const text = stripOptionPrefix(String(obj.text ?? ''));
    const translation = String(obj.translation ?? '').trim();
    if (!text) {
      throw new Error(`新题型选项池 [${key}] 内容为空。`);
    }
    return { key, text, ...(translation ? { translation } : {}) };
  });

  const bankTexts = optionBank.map((item) => item.text);
  const bankTrans = optionBank.every((item) => Boolean(item.translation))
    ? optionBank.map((item) => item.translation || '')
    : undefined;

  const rawQuestions = Array.isArray(data.questions) ? data.questions : [];
  if (rawQuestions.length < 3 || rawQuestions.length > 7) {
    throw new Error(`新题型题目数量异常（收到 ${rawQuestions.length} 题，通常为 5 题）。`);
  }

  const subtype: NewTypeSubtype = data.newTypeSubtype === 'matching' || meta?.subtype === 'matching'
    ? 'matching'
    : 'headings';
  const recordId = meta?.id || `newtype_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const maxPara = paragraphs.length - 1;
  const questions: ReadingQuestion[] = [];

  for (let i = 0; i < rawQuestions.length; i += 1) {
    const q = rawQuestions[i] as Record<string, unknown>;
    if (!q || typeof q !== 'object') continue;
    const answer = parseSevenAnswerIndex(q.answer);
    if (answer === null) {
      throw new Error(`第 ${i + 1} 题答案无效（需为 A–G 或 0–6）。`);
    }
    const evParaRaw = Number(q.evidenceParagraph);
    const evidenceParagraph = Number.isFinite(evParaRaw)
      ? Math.max(0, Math.min(maxPara, Math.floor(evParaRaw)))
      : Math.min(i, maxPara);
    const stem = String(q.stem ?? '').trim() || (subtype === 'headings' ? `Paragraph ${i + 1}` : `Item ${i + 1}`);
    const qTrans = String(q.questionTranslation ?? '').trim();

    questions.push({
      id: `${recordId}_q${i + 1}`,
      index: i,
      type: subtype === 'matching' ? 'new_matching' : 'new_headings',
      stem,
      options: [...bankTexts],
      ...(qTrans ? { questionTranslation: qTrans } : {}),
      ...(bankTrans ? { optionTranslations: [...bankTrans] } : {}),
      answer,
      evidenceParagraph,
      evidenceSentence: String(q.evidenceSentence ?? '').trim(),
      explanation: String(q.explanation ?? '').trim()
    });
  }

  const wordCount = paragraphs
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;

  return {
    id: recordId,
    examType: 'new_type',
    createdAt: meta?.createdAt ?? Date.now(),
    title: String(data.title ?? '').trim() || 'Part B Matching Practice',
    topic: String(data.topic ?? meta?.config?.topic ?? '综合评述').trim(),
    structure: String(meta?.structure ?? '对比评述'),
    wordCount,
    paragraphs,
    translations,
    questions,
    embeddedWords: Array.isArray(data.embeddedWords)
      ? data.embeddedWords.map((w) => String(w ?? '').trim()).filter(Boolean)
      : [],
    newTypeSubtype: subtype,
    optionBank,
    ...(meta?.config ? { customConfig: { ...meta.config, newTypeSubtype: subtype } } : {}),
    userAnswers: questions.map(() => null),
    submitted: false,
    score: 0,
    favorite: false,
    favoriteQuestionIds: [],
    wrongQuestionIds: []
  };
}

/** 每题 2 分，5 题满分 10 分 */
export function gradeNewTypePassage(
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
      score: isCorrect ? 2 : 0
    });
  }

  const score = correctCount * 2;
  return {
    score,
    totalScore: total * 2,
    correctCount,
    totalQuestions: total,
    wrongQuestionIds,
    perQuestion
  };
}
