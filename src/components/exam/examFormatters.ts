import type { ReadingToken } from '@/utils/examPlugins/readingPartA';
import {
  getExamPlugin,
  type ReadingPassageRecord,
  type ReadingQuestionType
} from '@/utils/examStudio';

export const EXAM_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'] as const;

export const EXAM_DIMENSION_LABELS: Record<string, string> = {
  accuracy: '忠实准确',
  fluency: '通顺地道',
  content: '内容要点',
  structure: '结构衔接',
  grammar: '语法句式',
  vocabulary: '用词表达'
};

export function totalScoreOf(passage: ReadingPassageRecord): number {
  if (passage.examType === 'cloze') return 10;
  if (passage.examType === 'translation') return 15;
  if (passage.examType === 'writing') {
    return passage.writingSpec?.part === 'small' ? 10 : 15;
  }
  const plugin = getExamPlugin(passage.examType || 'reading_part_a');
  return passage.questions.length * plugin.scorePerQuestion;
}

export function questionScoreOf(passage: ReadingPassageRecord): number {
  if (passage.examType === 'cloze') {
    const n = passage.questions.length || 10;
    return Math.round((10 / n) * 10) / 10;
  }
  return 2;
}

export function subjectiveTypeBadge(passage: ReadingPassageRecord): string {
  if (passage.examType === 'translation') return '英译汉 Part C';
  return passage.writingSpec?.part === 'small'
    ? `小作文 · ${passage.writingSpec.genre || '应用文'}`
    : '图表大作文 Part B';
}

export function archiveTypeLabel(passage: ReadingPassageRecord): string {
  switch (passage.examType) {
    case 'cloze': return '完形';
    case 'new_type': return '新题型';
    case 'translation': return '英译汉';
    case 'writing': return passage.writingSpec?.part === 'small' ? '小作文' : '大作文';
    default: return '阅读 A';
  }
}

export function correctionCategoryLabel(cat?: string): string {
  switch (cat) {
    case 'grammar': return '语法';
    case 'vocab': return '用词';
    case 'logic': return '逻辑';
    case 'style': return '地道度';
    default: return '批改';
  }
}

export function questionTypeLabel(type: ReadingQuestionType): string {
  switch (type) {
    case 'detail': return '细节理解';
    case 'vocab': return '词义猜测';
    case 'inference': return '推理判断';
    case 'attitude': return '观点态度';
    case 'main_idea': return '主旨大意';
    case 'cloze_vocab': return '词义辨析';
    case 'cloze_logic': return '逻辑衔接';
    case 'cloze_collocation': return '固定搭配';
    case 'new_headings': return '小标题匹配';
    case 'new_matching': return '多项对应';
    default: return '英语二真题';
  }
}

export function scoreToneClass(score: number, total: number): string {
  if (!total) return '';
  const ratio = score / total;
  if (ratio >= 0.8) return 'is-correct';
  if (ratio >= 0.6) return 'is-gold';
  return 'is-wrong';
}

export function formatExamDate(ts: number): string {
  if (!ts) return '未知日期';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '未知日期';
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

export function truncateExamText(text: string, maxLen: number): string {
  const s = String(text ?? '').trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen).trim()}…`;
}

export function buildTokenClasses(tok: ReadingToken): Record<string, boolean> {
  return {
    'is-word': tok.isWord,
    'is-punct': !tok.isWord,
    'is-nemesis': tok.level === 'nemesis',
    'is-rare': tok.level === 'rare',
    'is-embedded': tok.level === 'embedded',
    'is-core': tok.level === 'core',
    'is-evidence': tok.isEvidence
  };
}

export function buildDimensionEntries(
  dims?: Record<string, string | undefined> | null
): Array<{ key: string; label: string; text: string }> {
  if (!dims) return [];
  const order = ['accuracy', 'fluency', 'content', 'structure', 'grammar', 'vocabulary'] as const;
  const out: Array<{ key: string; label: string; text: string }> = [];
  for (const key of order) {
    const val = dims[key];
    if (typeof val === 'string' && val.trim()) {
      out.push({ key, label: EXAM_DIMENSION_LABELS[key] || key, text: val.trim() });
    }
  }
  return out;
}
