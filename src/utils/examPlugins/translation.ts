/**
 * 考研英语二 · 英译汉（Part C，15 分）引擎 + 主观题精批通用解析器
 * - buildTranslationPrompt: 对标英语二 Part C（约 150 词外刊段落，择优融入 2–4 个错词）
 * - parseTranslationJson: 强容错 JSON 解析产出 ReadingPassageRecord
 * - buildTranslationGradePrompt: 15 分五档精批 + 手写转录透明输出 + 2192 已背词库点拨
 * - parseSubjectiveGradeJson: 强容错精批报告解析 + 自动用 2192 词库校验回填 Unit·Lesson
 */

import { lookupCoreWord } from '@/utils/examPlugins/readingPartA';
import {
  formatLoreContextBlock,
  sanitizeSubjectiveGradeReport,
  sanitizeVocabUpgrades,
  type ExamCustomConfig,
  type FormatLoreContextOptions,
  type LoreCard,
  type ReadingPassageRecord,
  type RecentBlacklist,
  type SubjectiveGradeReport,
  type TranslationPromptSpec,
  type VocabUpgradeItem
} from '@/utils/examStudio';
import type { WordItem } from '@/utils/quiz';

export interface LearnedVocabSampleItem {
  id: number;
  word: string;
  meaning: string;
  pos?: string;
  unit: number;
  lesson: number;
}

export interface TranslationPromptOptions {
  config?: Partial<ExamCustomConfig>;
  blacklist?: Partial<RecentBlacklist>;
  embeddedWords?: string[];
  loreCard?: LoreCard | null;
  loreCards?: LoreCard[];
  loreBudget?: FormatLoreContextOptions;
}

export interface ParseTranslationMeta {
  id?: string;
  createdAt?: number;
  topic?: string;
  structure?: string;
  embeddedWords?: string[];
  customConfig?: ExamCustomConfig;
}

export interface TranslationGradePromptOptions {
  passage: ReadingPassageRecord;
  userDraft: string;
  isHandwritten: boolean;
  learnedWordsSample?: LearnedVocabSampleItem[];
}

export interface ParseSubjectiveGradeOptions {
  maxScore: number;
  isHandwritten: boolean;
  fallbackReference?: string;
  wordLookup?: (surface: string) => WordItem | null;
}

/* ── 通用强容错 JSON 提取（仅在字符串外删尾逗号） ── */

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

export function extractResilientJsonObject(raw: string, label = '内容'): string {
  let text = String(raw ?? '').replace(/^\uFEFF/, '').trim();
  if (!text) {
    throw new Error(`模型返回内容为空，无法解析${label}。`);
  }

  const fenced = text.match(/```(?:json|JSON)?\s*([\s\S]*?)\s*```/);
  if (fenced && fenced[1]) {
    text = fenced[1].trim();
  }

  const start = text.indexOf('{');
  if (start === -1) {
    throw new Error(`未在模型回复中找到有效的 JSON 对象（${label}）。`);
  }

  // 优先平衡括号定位首个完整对象，避免尾部寒暄包含花括号导致截错
  let depth = 0;
  let inString = false;
  let escaped = false;
  let balancedEnd = -1;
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
        balancedEnd = i;
        break;
      }
    }
  }

  const end = balancedEnd !== -1 ? balancedEnd : text.lastIndexOf('}');
  if (end <= start) {
    throw new Error(`JSON 对象未闭合，模型输出可能被截断（${label}）。`);
  }
  return stripTrailingCommasOutsideStrings(text.slice(start, end + 1));
}

/* ── 2192 核心词库精准回填与反编造校验 ── */

function matchLexiconWord(
  phrase: string,
  lookup: (surface: string) => WordItem | null
): WordItem | null {
  const cleaned = String(phrase ?? '').trim();
  if (!cleaned) return null;

  // 1. 直接查整个字符串（单个单词或带连字符词）
  const direct = lookup(cleaned.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, ''));
  if (direct) return direct;

  // 2. 若返回的是短语（如 "alleviate stress" 或 "alleviate (v.)"），提取其中英文词逐个匹配
  const tokens = cleaned.match(/[A-Za-z]+(?:-[A-Za-z]+)*/g) ?? [];
  for (const tok of tokens) {
    if (tok.length < 3) continue;
    const hit = lookup(tok);
    if (hit) return hit;
  }
  return null;
}

/**
 * 用本地 2192 核心词库精准补齐/核对 vocabUpgrades 的 wordId / unit / lesson / meaning。
 * 规则：
 * - 命中 2192 词库时，始终以词库真实坐标覆盖模型输出的 unit / lesson / wordId，绝不采信模型手写的错误坐标；
 * - 未命中 2192 词库时，剥离任何可能编造的 wordId / unit / lesson，仅保留表达升级文本。
 */
export function enrichVocabUpgradesWithLexicon(
  items: VocabUpgradeItem[],
  wordLookup: (surface: string) => WordItem | null = lookupCoreWord
): VocabUpgradeItem[] {
  const sanitized = sanitizeVocabUpgrades(items);
  return sanitized.map((item) => {
    const hit = matchLexiconWord(item.upgraded, wordLookup);
    if (!hit) {
      const { wordId: _w, unit: _u, lesson: _l, ...rest } = item;
      return rest;
    }
    const lesson = Number.isInteger(hit.lesson) && (hit.lesson as number) > 0
      ? (hit.lesson as number)
      : undefined;
    const unit = Number.isInteger(hit.unit) && hit.unit > 0
      ? hit.unit
      : (lesson ? Math.ceil(lesson / 4) : undefined);
    const lexiconMeaning = [hit.pos, hit.meaning].filter(Boolean).join(' ').trim();
    return {
      ...item,
      wordId: hit.id,
      ...(unit !== undefined ? { unit } : {}),
      ...(lesson !== undefined ? { lesson } : {}),
      meaning: item.meaning || lexiconMeaning || undefined
    };
  });
}

/* ── 1. 英译汉 Part C 命题 Prompt ── */

export function buildTranslationPrompt(options: TranslationPromptOptions = {}): string {
  const cfg = options.config ?? {};
  const lines: string[] = [
    '你是考研英语（二）英译汉（Part C，满分 15 分）命题专家。请命制一道对标英语二真题难度的英译汉段落题。',
    '',
    '【命题第一铁律】',
    '- 英文段落必须自然、地道、逻辑连贯，贴近 The Economist / The Atlantic / Harvard Business Review / BBC 社评或人物文化随笔质感，严禁生硬堆砌术语或拼凑怪异比喻。',
    '- 字数严格控制在 140–165 个英文词（约 150 词），由 5–7 个句式错落（含定语从句、状语从句、插入语、被动语态、指代衔接等典型考研翻译考点）的句子构成一个完整语篇段落。',
    '- 提供信、达、雅且符合考研阅卷采分习惯的中文参考译文 `referenceTranslation`，并提炼 3–5 条关键得分点/难句拆分提示 `keyPoints`。',
    '- 思考预算纪律：思考阶段仅做句式结构与埋词规划，严禁在思考中预演完整英文段落、译文或 JSON，直接输出正式 JSON。'
  ];

  if (cfg.style || cfg.topic || cfg.worldview || cfg.protagonist || cfg.plot) {
    lines.push('', '【定制设定（保持自然地道外刊行文）】');
    if (cfg.style) lines.push(`- 文风基调：${cfg.style}`);
    if (cfg.topic) lines.push(`- 题材领域：${cfg.topic}`);
    if (cfg.worldview) lines.push(`- 背景场景：${cfg.worldview}`);
    if (cfg.protagonist) lines.push(`- 切入主体：${cfg.protagonist}`);
    if (cfg.plot) lines.push(`- 核心议题/情节：${cfg.plot}`);
  }

  const cards: LoreCard[] = [];
  if (Array.isArray(options.loreCards)) {
    for (const c of options.loreCards) {
      if (c && !cards.some((x) => x.id === c.id)) cards.push(c);
    }
  }
  if (options.loreCard && !cards.some((x) => x.id === options.loreCard!.id)) {
    cards.push(options.loreCard);
  }
  if (cards.length > 0) {
    const loreBlock = formatLoreContextBlock(cards, {
      maxCards: options.loreBudget?.maxCards ?? 5,
      maxTotalChars: options.loreBudget?.maxTotalChars ?? 600,
      ...(options.loreBudget?.maxItemChars !== undefined
        ? { maxItemChars: options.loreBudget.maxItemChars }
        : {})
    });
    if (loreBlock.text) {
      lines.push('', '【背景设定卡（保持事实一致，自然融入英文语境）】', loreBlock.text);
    }
  }

  const candidates = (options.embeddedWords ?? []).map((w) => String(w ?? '').trim()).filter(Boolean).slice(0, 14);
  if (candidates.length > 0) {
    lines.push(
      '',
      '【候选错词池（语义优先、择优融入 2–4 个，严禁生硬硬塞）】',
      '- 仅挑选 2–4 个与当前段落题材天然契合的英文词融入段落（允许正常词形变化），不契合的词直接跳过。',
      '- 在 JSON 的 `embeddedWords` 字段中仅填写你实际自然融入段落的词。',
      `候选词：${candidates.join(', ')}`
    );
  }

  const banTitles = (options.blacklist?.titles ?? []).slice(0, 10);
  const banTopics = (options.blacklist?.topics ?? []).slice(0, 10);
  if (banTitles.length > 0 || banTopics.length > 0) {
    lines.push('', '【避重黑名单（严禁与近期篇章雷同）】');
    if (banTitles.length > 0) lines.push(`- 避免标题：${banTitles.join(' / ')}`);
    if (banTopics.length > 0) lines.push(`- 避免重复切入：${banTopics.join(' / ')}`);
  }

  lines.push(
    '',
    '【输出格式要求（严格只输出一个合法 JSON 对象，不要 markdown 代码围栏或多余寒暄）】',
    '{',
    '  "title": "English Title",',
    '  "topic": "简短中文题材标签",',
    '  "directions": "Directions: Translate the following text into Chinese. Write your translation neatly. (15 points)",',
    '  "sourceParagraph": "A natural, cohesive ~150-word English paragraph suitable for NEEP English II Part C translation...",',
    '  "referenceTranslation": "忠实通顺、符合考研英语二高分标准的完整中文参考译文。",',
    '  "keyPoints": ["长难句拆分与语序调整要点1", "熟词僻义或核心词精准汉译要点2", "代词指代与逻辑衔接要点3"],',
    '  "embeddedWords": ["实际自然融入的词1", "实际自然融入的词2"]',
    '}'
  );

  return lines.join('\n');
}

/* ── 2. 英译汉 JSON 解析 ── */

export function parseTranslationJson(
  rawText: string,
  meta: ParseTranslationMeta = {}
): ReadingPassageRecord {
  const jsonText = extractResilientJsonObject(rawText, '英译汉试题');
  let data: Record<string, unknown>;
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('顶层结构必须是 JSON 对象。');
    }
    data = parsed as Record<string, unknown>;
  } catch (err) {
    throw new Error(`英译汉 JSON 语法解析失败：${(err as Error)?.message ?? String(err)}`);
  }

  let sourceParagraph = typeof data.sourceParagraph === 'string' ? data.sourceParagraph.trim() : '';
  if (!sourceParagraph && Array.isArray(data.paragraphs)) {
    sourceParagraph = data.paragraphs.map((p) => String(p ?? '').trim()).filter(Boolean).join('\n\n');
  }
  if (!sourceParagraph && typeof data.text === 'string') {
    sourceParagraph = data.text.trim();
  }
  if (!sourceParagraph) {
    throw new Error('英译汉缺少待翻译英文段落（sourceParagraph 为空）。');
  }

  let referenceTranslation = typeof data.referenceTranslation === 'string'
    ? data.referenceTranslation.trim()
    : '';
  if (!referenceTranslation && Array.isArray(data.translations)) {
    referenceTranslation = data.translations.map((t) => String(t ?? '').trim()).filter(Boolean).join('\n\n');
  }
  if (!referenceTranslation && typeof data.translation === 'string') {
    referenceTranslation = data.translation.trim();
  }

  const directions = typeof data.directions === 'string' && data.directions.trim()
    ? data.directions.trim()
    : 'Directions: Translate the following text into Chinese. Write your translation neatly. (15 points)';

  const keyPoints = Array.isArray(data.keyPoints)
    ? data.keyPoints.map((k) => String(k ?? '').trim()).filter(Boolean).slice(0, 8)
    : [];

  const modelEmbedded = Array.isArray(data.embeddedWords)
    ? data.embeddedWords.map((w) => String(w ?? '').trim()).filter(Boolean)
    : Array.isArray(data.usedEmbeddedWords)
      ? data.usedEmbeddedWords.map((w) => String(w ?? '').trim()).filter(Boolean)
      : [];
  const embeddedWords = modelEmbedded.length > 0
    ? Array.from(new Set(modelEmbedded))
    : Array.from(new Set((meta.embeddedWords ?? []).map((w) => w.trim()).filter(Boolean)));

  const wordCount = sourceParagraph.split(/\s+/).filter(Boolean).length;
  const createdAt = meta.createdAt ?? Date.now();
  const id = meta.id ?? `trans_${createdAt}_${Math.random().toString(36).slice(2, 7)}`;

  const translationSpec: TranslationPromptSpec = {
    directions,
    sourceParagraph,
    referenceTranslation,
    ...(keyPoints.length ? { keyPoints } : {})
  };

  return {
    id,
    examType: 'translation',
    createdAt,
    title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : 'English II Translation',
    topic: (typeof data.topic === 'string' && data.topic.trim()) || meta.topic || meta.customConfig?.topic || '外刊英译汉',
    structure: meta.structure || '英译汉 Part C',
    wordCount,
    paragraphs: [sourceParagraph],
    translations: [referenceTranslation],
    questions: [],
    embeddedWords,
    ...(meta.customConfig ? { customConfig: meta.customConfig } : {}),
    translationSpec,
    userAnswers: [],
    submitted: false,
    score: 0,
    favorite: false,
    favoriteQuestionIds: [],
    wrongQuestionIds: []
  };
}

/* ── 3. 英译汉精批 Prompt ── */

function formatLearnedWordsForPrompt(sample?: LearnedVocabSampleItem[]): string {
  if (!Array.isArray(sample) || sample.length === 0) return '';
  return sample
    .slice(0, 60)
    .map((w) => `${w.word} (${w.pos ? `${w.pos} ` : ''}${w.meaning}; U${w.unit}·L${w.lesson})`)
    .join('\n');
}

export function buildTranslationGradePrompt(options: TranslationGradePromptOptions): string {
  const { passage, userDraft, isHandwritten, learnedWordsSample } = options;
  const sourceParagraph = passage.translationSpec?.sourceParagraph || passage.paragraphs.join('\n\n');
  const referenceHint = passage.translationSpec?.referenceTranslation || passage.translations.join('\n\n');
  const keyPoints = passage.translationSpec?.keyPoints ?? [];
  const learnedBlock = formatLearnedWordsForPrompt(learnedWordsSample);

  const lines: string[] = [
    '你是考研英语（二）阅卷组英译汉（Part C，满分 15 分）精批导师。请根据英语二官方五档评分标准，对考生译文进行严谨、温和、极具实操价值的红笔精批。',
    '',
    '【考研英语二英译汉 15 分五档评分标准】',
    '- 第一档（13–15 分）：理解准确、无重大误译，汉语表达流畅地道、语序自然，能妥善处理长难句与熟词僻义。',
    '- 第二档（10–12 分）：理解基本准确，有少量次要词义偏差或局部欧化表达，整体通顺清晰。',
    '- 第三档（7–9 分）：基本传达大意，但存在多处词义误译、漏译或明显翻译腔，句间逻辑不够连贯。',
    '- 第四档（4–6 分）：仅译出部分片段，多处关键结构理解错误，语句晦涩。',
    '- 第五档（0–3 分）：严重偏离原文或基本无法成文。',
    '',
    '【原题英文段落】',
    sourceParagraph
  ];

  if (referenceHint) {
    lines.push('', '【命题参考译文（供阅卷参考，允许考生采用其他同样准确地道的汉译表达）】', referenceHint);
  }
  if (keyPoints.length > 0) {
    lines.push('', '【核心采分点】', ...keyPoints.map((k, i) => `${i + 1}. ${k}`));
  }

  if (isHandwritten) {
    lines.push(
      '',
      '【手写拍照交卷识别要求（极重要）】',
      '- 考生上传了手写中文译文照片。请先在 JSON 的 `transcript` 字段中**逐字忠实转录**图片中的手写中文译文（保留考生的真实措辞、漏译或错别字，绝不要偷偷帮考生润色后再批改），以便考生核对识别结果并在必要时修改重批。',
      '- 随后严格基于你转录出的真实译文进行打分与逐句红笔批改。'
    );
    if (userDraft.trim()) {
      lines.push(`- 考生补充文字备注：${userDraft.trim()}`);
    }
  } else {
    lines.push('', '【考生提交的中文译文】', userDraft.trim());
  }

  if (learnedBlock) {
    lines.push(
      '',
      '【考生已背 2192 核心词库样本（用于「已背词库点拨/表达衔接」）】',
      '- 请从下方考生已背词汇中，挑选 2–5 个**在原文出现或与本段核心表达高度契合**的核心词，点拨其在语境中的精准汉译或地道回译衔接；严禁生搬硬套无关词汇。',
      learnedBlock
    );
  }

  lines.push(
    '',
    '【输出格式要求（严格只输出一个合法 JSON 对象，不要 markdown 代码围栏或任何多余寒暄）】',
    '{',
    '  "score": 11.5,',
    '  "maxScore": 15,',
    '  "bandLabel": "第二档 10–12 分",',
    ...(isHandwritten ? ['  "transcript": "逐字忠实转录的考生手写中文译文",'] : []),
    '  "overallComment": "简明扼要的总评（先肯定亮点，再点出 1–2 个最能快速提分的短板）",',
    '  "dimensions": {',
    '    "accuracy": "忠实准确度点评（是否漏译、误译或曲解熟词僻义）",',
    '    "fluency": "汉语通顺地道度点评（是否摆脱翻译腔、语序自然）",',
    '    "vocabulary": "关键实词/熟词僻义选词点评",',
    '    "grammar": "长难句拆分、定语前置/后置与指代处理点评"',
    '  },',
    '  "corrections": [',
    '    {',
    '      "original": "考生原译句（或漏译片段）",',
    '      "issue": "问题诊断（如：定语过长导致翻译腔 / 熟词僻义误译）",',
    '      "improved": "修改后的高分地道汉译",',
    '      "category": "grammar | vocab | logic | style"',
    '    }',
    '  ],',
    '  "vocabUpgrades": [',
    '    {',
    '      "original": "原文词/考生直译表达",',
    '      "upgraded": "对应已背核心英文词（精确单词原形）",',
    '      "meaning": "该词在考研语境中的核心释义",',
    '      "reason": "为何这样理解/衔接更能拿到译文高分",',
    '      "example": "结合本段语境的精炼双语示范句"',
    '    }',
    '  ],',
    '  "referenceModel": "完整、自然流畅的高分参考中文译文"',
    '}'
  );

  return lines.join('\n');
}

/* ── 4. 主观题精批报告通用强容错解析（翻译 & 大小作文共用） ── */

function computeDefaultBandLabel(score: number, maxScore: number): string {
  if (maxScore <= 10) {
    if (score >= 9) return '第一档 9–10 分';
    if (score >= 7) return '第二档 7–8 分';
    if (score >= 5) return '第三档 5–6 分';
    if (score >= 3) return '第四档 3–4 分';
    return '第五档 0–2 分';
  }
  if (score >= 13) return '第一档 13–15 分';
  if (score >= 10) return '第二档 10–12 分';
  if (score >= 7) return '第三档 7–9 分';
  if (score >= 4) return '第四档 4–6 分';
  return '第五档 0–3 分';
}

export function parseSubjectiveGradeJson(
  rawText: string,
  options: ParseSubjectiveGradeOptions
): SubjectiveGradeReport {
  const jsonText = extractResilientJsonObject(rawText, '精批报告');
  let data: Record<string, unknown>;
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('精批结果顶层必须是 JSON 对象。');
    }
    data = parsed as Record<string, unknown>;
  } catch (err) {
    throw new Error(`精批报告 JSON 解析失败：${(err as Error)?.message ?? String(err)}`);
  }

  const maxScore = Number.isFinite(Number(options.maxScore)) && options.maxScore > 0
    ? Math.round(options.maxScore * 10) / 10
    : 15;
  const rawScore = Number(data.score);
  const clampedScore = Number.isFinite(rawScore)
    ? Math.max(0, Math.min(maxScore, Math.round(rawScore * 2) / 2))
    : 0;

  const bandLabel = typeof data.bandLabel === 'string' && data.bandLabel.trim()
    ? data.bandLabel.trim()
    : computeDefaultBandLabel(clampedScore, maxScore);

  const referenceModel = (typeof data.referenceModel === 'string' && data.referenceModel.trim())
    || (typeof data.referenceTranslation === 'string' && data.referenceTranslation.trim())
    || (typeof data.referenceEssay === 'string' && data.referenceEssay.trim())
    || (options.fallbackReference?.trim() || '');

  const overallComment = (typeof data.overallComment === 'string' && data.overallComment.trim())
    || (typeof data.comment === 'string' && data.comment.trim())
    || (typeof data.summary === 'string' && data.summary.trim())
    || '已完成批改，请结合下方逐句红笔建议与参考范本复盘提升。';

  const rawTranscript = typeof data.transcript === 'string'
    ? data.transcript.trim()
    : typeof data.handwritingTranscript === 'string'
      ? data.handwritingTranscript.trim()
      : '';

  const rawUpgrades = sanitizeVocabUpgrades(data.vocabUpgrades);
  const enrichedUpgrades = enrichVocabUpgradesWithLexicon(
    rawUpgrades,
    options.wordLookup ?? lookupCoreWord
  );

  const sanitized = sanitizeSubjectiveGradeReport({
    ...data,
    score: clampedScore,
    maxScore,
    bandLabel,
    overallComment,
    referenceModel,
    ...(rawTranscript ? { transcript: rawTranscript } : {}),
    ...(options.isHandwritten ? { isHandwritten: true } : {}),
    vocabUpgrades: enrichedUpgrades,
    gradedAt: Date.now()
  });

  if (!sanitized) {
    throw new Error('精批报告缺少有效的总评或参考范本。');
  }
  return sanitized;
}
