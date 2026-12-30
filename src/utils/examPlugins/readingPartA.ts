/**
 * 英语二阅读 Part A 核心引擎：
 * 1. O(1) 核心词库索引 + 英文常见屈折变化还原。
 * 2. 零 v-html 纯数组分词（分级高亮 / 防剧透 / 证据句定位）。
 * 3. 对标英语二 Part A 的出题 Prompt 构建器。
 * 4. 强容错 JSON 解析器（清理围栏/前后寒暄/尾逗号/选项前缀/越界夹紧）。
 * 5. 自动判分器（5 题 × 2 分 = 10 分）。
 */

import { coreWordById, customWordByLower } from '@/utils/wordLookup';
import { hasRareMeaning } from '@/data/rareMeanings';
import type { WordItem } from '@/utils/quiz';
import {
  formatLoreContextBlock,
  getExamPlugin,
  type ArgumentStructure,
  type ExamCustomConfig,
  type ExamTypeId,
  type FormatLoreContextOptions,
  type LoreCard,
  type ReadingPassageRecord,
  type ReadingQuestion,
  type ReadingQuestionType,
  type RecentBlacklist
} from '@/utils/examStudio';

export type ReadingTokenLevel = 'none' | 'core' | 'embedded' | 'rare' | 'nemesis';

export interface ReadingToken {
  text: string;
  isWord: boolean;
  normalized?: string;
  wordId?: number;
  unit?: number;
  lesson?: number;
  level: ReadingTokenLevel;
  isEvidence: boolean;
}

export interface TokenizeContext {
  nemesisIds?: ReadonlySet<number>;
  embeddedWords?: ReadonlySet<string>;
  evidenceSentence?: string;
  showHighlights?: boolean;
}

/* ── O(1) 词库索引与屈折还原 ── */

const coreWordIndex = new Map<string, WordItem>();
for (const item of coreWordById.values()) {
  const key = String(item.word ?? '').trim().toLowerCase();
  if (key && !coreWordIndex.has(key)) {
    coreWordIndex.set(key, item);
  }
}

function generateCandidates(lower: string): string[] {
  const out: string[] = [];
  const push = (w: string) => {
    if (w && w.length >= 2 && w !== lower && !out.includes(w)) {
      out.push(w);
    }
  };

  // 所有格剥离
  const base = lower.replace(/['’]s$/, '');
  if (base !== lower) push(base);

  // 复数 / 第三人称单数
  if (base.endsWith('ies') && base.length > 4) {
    push(`${base.slice(0, -3)}y`);
  }
  if (base.endsWith('es') && base.length > 3) {
    push(base.slice(0, -2));
    push(base.slice(0, -1));
  } else if (base.endsWith('s') && base.length > 3 && !base.endsWith('ss')) {
    push(base.slice(0, -1));
  }

  // 过去式 / 过去分词
  if (base.endsWith('ied') && base.length > 4) {
    push(`${base.slice(0, -3)}y`);
  }
  if (base.endsWith('ed') && base.length > 3) {
    const stem = base.slice(0, -2);
    push(stem);
    push(base.slice(0, -1)); // e.g. observed -> observe
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      push(stem.slice(0, -1)); // e.g. stopped -> stop
    }
  }

  // 进行时 / 动名词
  if (base.endsWith('ing') && base.length > 4) {
    const stem = base.slice(0, -3);
    push(stem);
    push(`${stem}e`); // e.g. making -> make
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      push(stem.slice(0, -1)); // e.g. running -> run
    }
  }

  // 比较级
  if (base.endsWith('ier') && base.length > 4) {
    push(`${base.slice(0, -3)}y`);
  }
  if (base.endsWith('er') && base.length > 3) {
    const stem = base.slice(0, -2);
    push(stem);
    push(base.slice(0, -1));
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      push(stem.slice(0, -1)); // e.g. bigger -> big
    }
  }

  // 最高级
  if (base.endsWith('iest') && base.length > 5) {
    push(`${base.slice(0, -4)}y`);
  }
  if (base.endsWith('est') && base.length > 4) {
    const stem = base.slice(0, -3);
    push(stem);
    push(base.slice(0, -2));
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      push(stem.slice(0, -1)); // e.g. biggest -> big
    }
  }

  return out;
}

export function lookupCoreWord(surface: string): WordItem | null {
  const cleaned = String(surface ?? '').trim().toLowerCase().replace(/^['’]+|['’]+$/g, '');
  if (!cleaned) return null;
  const exact = coreWordIndex.get(cleaned);
  if (exact) return exact;
  for (const candidate of generateCandidates(cleaned)) {
    const hit = coreWordIndex.get(candidate);
    if (hit) return hit;
  }
  return null;
}

/**
 * 全词库查词（先查 2192 核心词 + 屈折还原，再查动态自定义扩展词 + 屈折还原）。
 * 保持 lookupCoreWord 纯 2192 语义不动。
 */
export function lookupLexiconWord(surface: string): WordItem | null {
  const coreHit = lookupCoreWord(surface);
  if (coreHit) return coreHit;
  const cleaned = String(surface ?? '').trim().toLowerCase().replace(/^['’]+|['’]+$/g, '');
  if (!cleaned) return null;
  const exactCustom = customWordByLower.get(cleaned);
  if (exactCustom) return exactCustom;
  for (const candidate of generateCandidates(cleaned)) {
    const hit = customWordByLower.get(candidate);
    if (hit) return hit;
  }
  return null;
}

/* ── 纯数组分词与证据句定位 ── */

const WORD_REGEX = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;

function findEvidenceRange(text: string, sentence?: string): [number, number] | null {
  const target = String(sentence ?? '').trim();
  if (!target) return null;
  const lowerText = text.toLowerCase();
  const lowerTarget = target.toLowerCase();
  const idx = lowerText.indexOf(lowerTarget);
  if (idx !== -1) {
    return [idx, idx + target.length];
  }
  // 容错：归一化连续空白后正则定位
  const parts = target.split(/\s+/).filter(Boolean).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!parts.length) return null;
  const regex = new RegExp(parts.join('\\s+'), 'i');
  const match = regex.exec(text);
  if (match && match.index !== undefined) {
    return [match.index, match.index + match[0].length];
  }
  return null;
}

export function tokenizeReadingParagraph(
  text: string,
  ctx?: TokenizeContext
): ReadingToken[] {
  const source = String(text ?? '');
  if (!source) return [];

  const showHighlights = ctx?.showHighlights !== false;
  const nemesisIds = ctx?.nemesisIds;
  const embeddedLower = new Set<string>();
  if (ctx?.embeddedWords) {
    for (const w of ctx.embeddedWords) {
      const normalized = String(w ?? '').trim().toLowerCase();
      if (normalized) embeddedLower.add(normalized);
    }
  }
  const evidenceRange = findEvidenceRange(source, ctx?.evidenceSentence);
  const overlapsEvidence = (start: number, end: number) =>
    evidenceRange !== null && start < evidenceRange[1] && end > evidenceRange[0];

  const tokens: ReadingToken[] = [];
  let cursor = 0;
  WORD_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null = WORD_REGEX.exec(source);
  while (match !== null) {
    const start = match.index;
    const wordText = match[0];
    const end = start + wordText.length;

    if (start > cursor) {
      tokens.push({
        text: source.slice(cursor, start),
        isWord: false,
        level: 'none',
        isEvidence: overlapsEvidence(cursor, start)
      });
    }

    const lower = wordText.toLowerCase();
    const core = lookupCoreWord(wordText);
    const baseWord = core?.word.toLowerCase() ?? lower.replace(/['’]s$/, '');

    let level: ReadingTokenLevel = 'none';
    if (showHighlights) {
      const isNemesis = Boolean(core && nemesisIds?.has(core.id));
      const isRare = hasRareMeaning(lower) || hasRareMeaning(baseWord);
      const isEmbedded = embeddedLower.has(lower) || embeddedLower.has(baseWord);
      if (isNemesis) level = 'nemesis';
      else if (isRare) level = 'rare';
      else if (isEmbedded) level = 'embedded';
      else if (core) level = 'core';
    }

    tokens.push({
      text: wordText,
      isWord: true,
      normalized: core ? core.word : lower,
      ...(core
        ? {
          wordId: core.id,
          unit: core.unit,
          ...(core.lesson !== undefined ? { lesson: core.lesson } : {})
        }
        : {}),
      level,
      isEvidence: overlapsEvidence(start, end)
    });

    cursor = end;
    match = WORD_REGEX.exec(source);
  }

  if (cursor < source.length) {
    tokens.push({
      text: source.slice(cursor),
      isWord: false,
      level: 'none',
      isEvidence: overlapsEvidence(cursor, source.length)
    });
  }

  return tokens;
}

/* ── Prompt 构建 ── */

export interface BuildReadingPromptParams {
  config?: Partial<ExamCustomConfig>;
  embeddedWords?: string[];
  blacklist?: Partial<RecentBlacklist>;
  structure?: ArgumentStructure;
  loreCards?: LoreCard[];
  loreBudget?: FormatLoreContextOptions;
}

export function buildReadingPartAPrompt(params: BuildReadingPromptParams = {}): string {
  const cfg = params.config ?? {};
  const lines: string[] = [
    '你是考研英语（二）阅读理解 Part A 命题专家。请原创一篇对标真题标准的主流外刊学术评述文章及配套 5 道四选一阅读理解题。',
    '',
    '【写作第一铁律（最高优先级）】',
    '- 必须写出自然、地道、逻辑严密的考研英语（二）主流外刊行文（如 The Economist / The Atlantic / Harvard Business Review / Wired 质感），每个词、每个搭配都必须符合真实英语用法与生活/学术常识。',
    '- 严禁堆砌空洞的跨学科术语，严禁生造违背常识的伪学术隐喻（反面示范：绝不可写出类似 "clinical semiconductor of social currents" 这种强行拼凑、毫无现实逻辑的怪异短语）。',
    '- 篇幅严格控制在 350–420 个英文词，共 4–5 个自然段；保持冷静、克制、清晰的论证推进，严禁写成网文、对话剧本或空泛抒情散文。',
    '',
    '【风格与世界观原则（趣味为壳，学术评述为骨）】',
    '- 用户指定的文风、题材、世界观、主角或情节仅用于调节叙事视角、话题切入点与具体案例语境，绝不得破坏正常、清晰、地道的英语表达与严谨的逻辑论证。',
    '',
    '【命题与解析要求】',
    '- 设题共 5 道，尽量覆盖：细节理解（detail）、词义猜测（vocab）、推理判断（inference）、观点态度（attitude）、主旨大意（main_idea）。',
    '- 干扰项需具备考研真题质感（偷换概念、过度推断、以偏概全、正反混淆）。',
    '- 思考预算纪律：思考阶段仅做简洁大纲与干扰项逻辑推演，严禁在思考过程中预演完整正文、译文或 JSON，直接把完整内容写入正式 JSON 输出。',
    '- 必须提供每段中文参考译文 `translations`（与 `paragraphs` 一一对应）。',
    '- 每道题必须提供 `questionTranslation`（题干中文翻译）、`optionTranslations`（4 条与 `options` 一一对应的中文译文，不要带 A./B./C./D. 前缀），以及精确的 `evidenceParagraph`（0 起算段号）、`evidenceSentence`（原文原句摘录）与中文解析 `explanation`。'
  ];

  if (cfg.style || cfg.topic || cfg.worldview || cfg.protagonist || cfg.plot) {
    lines.push('', '【定制设定】');
    if (cfg.style) lines.push(`- 文风基调：${cfg.style}`);
    if (cfg.topic) lines.push(`- 题材领域：${cfg.topic}`);
    if (cfg.worldview) lines.push(`- 背景/世界观：${cfg.worldview}`);
    if (cfg.protagonist) lines.push(`- 切入角色/主体：${cfg.protagonist}`);
    if (cfg.plot) lines.push(`- 核心冲突/事件：${cfg.plot}`);
  }

  if (params.loreCards && params.loreCards.length > 0) {
    const loreBlock = formatLoreContextBlock(params.loreCards, {
      maxCards: params.loreBudget?.maxCards ?? 5,
      maxTotalChars: params.loreBudget?.maxTotalChars ?? 600,
      ...(params.loreBudget?.maxItemChars !== undefined
        ? { maxItemChars: params.loreBudget.maxItemChars }
        : {})
    });
    if (loreBlock.text) {
      lines.push('', '【角色与世界观设定卡（请保持事实与气质一致，勿照搬整段中文）】', loreBlock.text);
    }
  }

  if (params.structure) {
    lines.push(
      '',
      '【本篇指定论证结构】',
      `- ${params.structure.label}：${params.structure.promptHint}`
    );
  }

  if (params.embeddedWords && params.embeddedWords.length > 0) {
    const cleanWords = params.embeddedWords.map((w) => w.trim()).filter(Boolean).slice(0, 16);
    if (cleanWords.length > 0) {
      lines.push(
        '',
        '【候选错词池（语义优先、择优融入，严禁硬塞）】',
        '- 请仅从下方候选词中挑选 2–4 个与当前文章题材语义天然契合的词有机编入上下文（允许正常词形屈折变化）。',
        '- 与当前题材格格不入的词必须直接跳过不埋（例如校园、音乐或人文心理题材遇到 semiconductor 等硬核工科/医学词时必须放弃）；宁可只自然融入 2 个词，也绝不为了凑数写出违和或怪异的句子。',
        '- 请在 JSON 的 `usedEmbeddedWords`（或 `embeddedWords`）中只填写你实际自然融入文章的那几个词。',
        `候选词：${cleanWords.join(', ')}`
      );
    }
  }

  const banTitles = (params.blacklist?.titles ?? []).slice(0, 10);
  const banTopics = (params.blacklist?.topics ?? []).slice(0, 10);
  if (banTitles.length > 0 || banTopics.length > 0) {
    lines.push('', '【避重黑名单（严禁与最近 10 篇撞题或雷同）】');
    if (banTitles.length > 0) lines.push(`- 避免重复的标题：${banTitles.join(' / ')}`);
    if (banTopics.length > 0) lines.push(`- 避免雷同的切入题材：${banTopics.join(' / ')}`);
  }

  lines.push(
    '',
    '【输出格式要求（严格只输出一个合法 JSON 对象，不要 markdown 代码围栏或任何多余寒暄）】',
    '{',
    '  "title": "English Title",',
    '  "topic": "简短中文题材标签",',
    '  "structure": "论证结构名称",',
    '  "paragraphs": ["Paragraph 1...", "Paragraph 2...", "Paragraph 3...", "Paragraph 4..."],',
    '  "translations": ["第一段中文译文", "第二段中文译文", "第三段中文译文", "第四段中文译文"],',
    '  "embeddedWords": ["实际自然融入的词1", "实际自然融入的词2"],',
    '  "usedEmbeddedWords": ["实际自然融入的词1", "实际自然融入的词2"],',
    '  "questions": [',
    '    {',
    '      "type": "detail | vocab | inference | attitude | main_idea",',
    '      "stem": "Question stem in English",',
    '      "questionTranslation": "题干中文翻译",',
    '      "options": ["Option 1", "Option 2", "Option 3", "Option 4"],',
    '      "optionTranslations": ["选项A中文译文", "选项B中文译文", "选项C中文译文", "选项D中文译文"],',
    '      "answer": 0,',
    '      "evidenceParagraph": 0,',
    '      "evidenceSentence": "Exact English sentence from that paragraph.",',
    '      "explanation": "中文解析，点明题干定位与干扰项错因"',
    '    }',
    '  ]',
    '}'
  );

  return lines.join('\n');
}

/* ── 强容错 JSON 解析 ── */

export interface ParseReadingMeta {
  id?: string;
  createdAt?: number;
  topic?: string;
  structure?: string;
  embeddedWords?: string[];
  customConfig?: ExamCustomConfig;
  examType?: ExamTypeId;
}

/** 仅在 JSON 字符串字面量之外删除尾逗号，避免误伤正文里的 ",}" / ",]" */
function stripTrailingCommasOutsideStrings(input: string): string {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === ',') {
      let j = i + 1;
      while (j < input.length && /\s/.test(input[j])) j += 1;
      if (input[j] === '}' || input[j] === ']') {
        continue;
      }
    }
    out += ch;
  }
  return out;
}

function extractJsonObject(raw: string): string {
  let text = String(raw ?? '').replace(/^\uFEFF/, '').trim();
  if (!text) throw new Error('模型返回内容为空，无法解析阅读真题。');

  // 去掉 markdown 代码围栏
  const fenced = text.match(/```(?:json|JSON)?\s*([\s\S]*?)\s*```/);
  if (fenced && fenced[1]) {
    text = fenced[1].trim();
  }

  // 剥离前后寒暄，定位最外层 { ... }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('未在模型回复中找到有效的 JSON 对象。');
  }
  const sliced = text.slice(start, end + 1);
  return stripTrailingCommasOutsideStrings(sliced);
}

function cleanOptionPrefix(option: string): string {
  return String(option ?? '')
    .trim()
    .replace(/^\s*(?:[\(\[（【]\s*[A-Da-d]\s*[\)\]）】]|[A-Da-d]\s*[\.、\)）:：\-])\s*/, '')
    .trim();
}

function normalizeAnswerIndex(value: unknown): 0 | 1 | 2 | 3 {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 3) {
    return value as 0 | 1 | 2 | 3;
  }
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/^[\(\[（【]|[.\)、\)）:：\]】]$/g, '').trim().toUpperCase();
    if (cleaned === 'A' || cleaned === '0') return 0;
    if (cleaned === 'B' || cleaned === '1') return 1;
    if (cleaned === 'C' || cleaned === '2') return 2;
    if (cleaned === 'D' || cleaned === '3') return 3;
  }
  throw new Error(`题目答案字段无效（收到：${String(value)}），需要 A–D 或 0–3。`);
}

function normalizeQuestionType(value: unknown): ReadingQuestionType {
  const s = String(value ?? '').trim().toLowerCase();
  if (s === 'detail' || s.includes('细节')) return 'detail';
  if (s === 'vocab' || s === 'vocabulary' || s.includes('词义')) return 'vocab';
  if (s === 'inference' || s === 'infer' || s.includes('推理')) return 'inference';
  if (s === 'attitude' || s === 'tone' || s.includes('态度')) return 'attitude';
  if (s === 'main_idea' || s === 'main' || s === 'title' || s.includes('主旨')) return 'main_idea';
  return 'detail';
}

export function parseReadingJson(raw: string, meta: ParseReadingMeta = {}): ReadingPassageRecord {
  const jsonText = extractJsonObject(raw);
  let data: Record<string, unknown>;
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('顶层结构必须是 JSON 对象。');
    }
    data = parsed as Record<string, unknown>;
  } catch (err) {
    throw new Error(`JSON 语法解析失败：${(err as Error)?.message ?? String(err)}`);
  }

  const rawParagraphs = data.paragraphs;
  if (!Array.isArray(rawParagraphs)) {
    throw new Error('缺少 paragraphs 段落数组。');
  }
  const paragraphs = rawParagraphs
    .map((p) => (typeof p === 'string' ? p.trim() : ''))
    .filter(Boolean);
  if (paragraphs.length === 0) {
    throw new Error('paragraphs 段落内容为空。');
  }

  const rawQuestions = data.questions;
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    throw new Error('缺少有效的 questions 题目数组。');
  }

  const maxParagraph = paragraphs.length - 1;
  const createdAt = meta.createdAt ?? Date.now();
  const id = meta.id ?? `reading_${createdAt}_${Math.random().toString(36).slice(2, 7)}`;

  const questions: ReadingQuestion[] = rawQuestions.map((entry, idx) => {
    if (!entry || typeof entry !== 'object') {
      throw new Error(`第 ${idx + 1} 题格式不是对象。`);
    }
    const q = entry as Record<string, unknown>;
    const stem = typeof q.stem === 'string' ? q.stem.trim() : '';
    if (!stem) {
      throw new Error(`第 ${idx + 1} 题缺少题干（stem）。`);
    }
    if (!Array.isArray(q.options) || q.options.length !== 4) {
      throw new Error(`第 ${idx + 1} 题选项数量必须是 4 项。`);
    }
    const cleanedOptions = q.options.map((o) => cleanOptionPrefix(String(o ?? '')));
    if (cleanedOptions.some((o) => !o)) {
      throw new Error(`第 ${idx + 1} 题存在空选项。`);
    }
    const answer = normalizeAnswerIndex(q.answer);
    const paraRaw = Number(q.evidenceParagraph);
    const evidenceParagraph = Number.isFinite(paraRaw)
      ? Math.max(0, Math.min(maxParagraph, Math.floor(paraRaw)))
      : 0;

    const rawQuestionTrans =
      typeof q.questionTranslation === 'string' && q.questionTranslation.trim()
        ? q.questionTranslation.trim()
        : typeof q.stemTranslation === 'string' && q.stemTranslation.trim()
          ? q.stemTranslation.trim()
          : typeof q.questionZh === 'string' && q.questionZh.trim()
            ? q.questionZh.trim()
            : '';

    const rawOptTrans = Array.isArray(q.optionTranslations)
      ? q.optionTranslations
      : Array.isArray(q.optionsTranslation)
        ? q.optionsTranslation
        : Array.isArray(q.optionZh)
          ? q.optionZh
          : null;
    let optionTranslations: [string, string, string, string] | undefined;
    if (rawOptTrans && rawOptTrans.length === 4) {
      const cleanedOptTrans = rawOptTrans.map((o) => cleanOptionPrefix(String(o ?? '')));
      if (cleanedOptTrans.every(Boolean)) {
        optionTranslations = cleanedOptTrans as [string, string, string, string];
      }
    }

    return {
      id: typeof q.id === 'string' && q.id.trim() ? q.id.trim() : `${id}_q${idx + 1}`,
      index: idx,
      type: normalizeQuestionType(q.type),
      stem,
      options: cleanedOptions as [string, string, string, string],
      ...(rawQuestionTrans ? { questionTranslation: rawQuestionTrans } : {}),
      ...(optionTranslations ? { optionTranslations } : {}),
      answer,
      evidenceParagraph,
      evidenceSentence: typeof q.evidenceSentence === 'string' ? q.evidenceSentence.trim() : '',
      explanation: typeof q.explanation === 'string' ? q.explanation.trim() : ''
    };
  });

  const rawTranslations = Array.isArray(data.translations) ? data.translations : [];
  const translations = paragraphs.map((_, idx) =>
    typeof rawTranslations[idx] === 'string' ? String(rawTranslations[idx]).trim() : ''
  );

  const wordCount = paragraphs
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;

  const modelUsed = Array.isArray(data.usedEmbeddedWords)
    ? data.usedEmbeddedWords.map((w) => String(w ?? '').trim()).filter(Boolean)
    : [];
  const modelEmbedded = Array.isArray(data.embeddedWords)
    ? data.embeddedWords.map((w) => String(w ?? '').trim()).filter(Boolean)
    : [];
  const declaredEmbedded = Array.from(new Set([...modelUsed, ...modelEmbedded]));
  const embeddedWords = declaredEmbedded.length > 0
    ? declaredEmbedded
    : Array.from(new Set((meta.embeddedWords ?? []).map((w) => w.trim()).filter(Boolean)));

  return {
    id,
    examType: meta.examType ?? 'reading_part_a',
    createdAt,
    title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : 'Untitled Passage',
    topic: (typeof data.topic === 'string' && data.topic.trim()) || meta.topic || '综合评述',
    structure: (typeof data.structure === 'string' && data.structure.trim()) || meta.structure || '对比评述',
    wordCount,
    paragraphs,
    translations,
    questions,
    embeddedWords,
    ...(meta.customConfig ? { customConfig: meta.customConfig } : {}),
    userAnswers: questions.map(() => null),
    submitted: false,
    score: 0,
    favorite: false,
    favoriteQuestionIds: [],
    wrongQuestionIds: []
  };
}

/* ── 自动判分 ── */

export interface QuestionGradeResult {
  questionId: string;
  index: number;
  selected: number | null;
  correctAnswer: number;
  isCorrect: boolean;
  score: number;
}

export interface PassageGradeResult {
  score: number;
  totalScore: number;
  correctCount: number;
  totalQuestions: number;
  wrongQuestionIds: string[];
  perQuestion: QuestionGradeResult[];
}

export function gradeReadingPassage(
  record: Pick<ReadingPassageRecord, 'questions'>,
  answers: Array<number | null | undefined>
): PassageGradeResult {
  const plugin = getExamPlugin('reading_part_a');
  const perQuestion: QuestionGradeResult[] = [];
  const wrongQuestionIds: string[] = [];
  let correctCount = 0;

  for (let i = 0; i < record.questions.length; i += 1) {
    const q = record.questions[i];
    const raw = answers[i];
    const selected = raw !== null && raw !== undefined && Number.isInteger(Number(raw))
      ? Number(raw)
      : null;
    const isCorrect = selected === q.answer;
    if (isCorrect) correctCount += 1;
    else wrongQuestionIds.push(q.id);
    perQuestion.push({
      questionId: q.id,
      index: i,
      selected,
      correctAnswer: q.answer,
      isCorrect,
      score: isCorrect ? plugin.scorePerQuestion : 0
    });
  }

  return {
    score: correctCount * plugin.scorePerQuestion,
    totalScore: record.questions.length * plugin.scorePerQuestion,
    correctCount,
    totalQuestions: record.questions.length,
    wrongQuestionIds,
    perQuestion
  };
}
