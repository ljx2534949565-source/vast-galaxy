import { describe, expect, it } from 'vitest';
import {
  archiveTypeLabel,
  buildDimensionEntries,
  buildTokenClasses,
  correctionCategoryLabel,
  formatExamDate,
  questionScoreOf,
  questionTypeLabel,
  scoreToneClass,
  subjectiveTypeBadge,
  totalScoreOf,
  truncateExamText
} from '../src/components/exam/examFormatters';
import { buildRowTempStyle } from '../src/components/words/types';
import {
  createBlankSession,
  deriveAutoTitle,
  sanitizeRuntimeMessageForStorage,
  stripBase64FromText
} from '../src/stores/aiRuntime/sessions';
import {
  clearSessionSeqs,
  createThrottledContentWriter,
  getSessionRunSeq,
  nextSessionRunSeq
} from '../src/stores/aiRuntime/streamChannel';
import type { ReadingPassageRecord } from '../src/utils/examStudio';
import type { MemoryTempInfo } from '../src/utils/memoryTemp';

function makePassage(overrides: Partial<ReadingPassageRecord> = {}): ReadingPassageRecord {
  return {
    id: 'p_1',
    examType: 'reading_part_a',
    title: 'Sample Reading',
    topic: 'Tech',
    structure: '现象剖析',
    wordCount: 380,
    paragraphs: ['Para 1.'],
    translations: ['段一。'],
    questions: [
      {
        id: 'q1',
        index: 0,
        type: 'detail',
        stem: 'Q1?',
        options: ['A', 'B', 'C', 'D'],
        answer: 0,
        explanation: 'exp',
        evidenceParagraph: 0,
        evidenceSentence: 'Para 1.'
      },
      {
        id: 'q2',
        index: 1,
        type: 'inference',
        stem: 'Q2?',
        options: ['A', 'B', 'C', 'D'],
        answer: 1,
        explanation: 'exp',
        evidenceParagraph: 0,
        evidenceSentence: 'Para 1.'
      }
    ],
    userAnswers: [null, null],
    submitted: false,
    score: 0,
    favorite: false,
    favoriteQuestionIds: [],
    wrongQuestionIds: [],
    embeddedWords: [],
    createdAt: 1700000000000,
    ...overrides
  };
}

describe('Phase A2 sliced modules', () => {
  describe('examFormatters', () => {
    it('computes total and per-question scores accurately across all exam types', () => {
      expect(totalScoreOf(makePassage({ examType: 'reading_part_a' }))).toBe(4);
      expect(questionScoreOf(makePassage({ examType: 'reading_part_a' }))).toBe(2);

      const cloze10 = makePassage({
        examType: 'cloze',
        questions: Array.from({ length: 10 }, (_, i) => ({
          id: `c${i}`,
          index: i,
          type: 'cloze_vocab' as const,
          stem: `Blank ${i + 1}`,
          options: ['a', 'b', 'c', 'd'],
          answer: 0,
          explanation: '',
          evidenceParagraph: 0,
          evidenceSentence: ''
        }))
      });
      expect(totalScoreOf(cloze10)).toBe(10);
      expect(questionScoreOf(cloze10)).toBe(1);

      expect(totalScoreOf(makePassage({ examType: 'translation' }))).toBe(15);
      expect(
        totalScoreOf(
          makePassage({
            examType: 'writing',
            writingSpec: {
              part: 'small',
              genre: '建议信',
              directions: 'Write a letter.',
              requirements: [],
              wordLimit: { min: 100, max: 120 }
            }
          })
        )
      ).toBe(10);
      expect(
        totalScoreOf(
          makePassage({
            examType: 'writing',
            writingSpec: {
              part: 'big',
              genre: '图表作文',
              directions: 'Describe chart.',
              requirements: [],
              wordLimit: { min: 150, max: 200 }
            }
          })
        )
      ).toBe(15);
    });

    it('formats badges, labels, tones, dimensions, and token classes', () => {
      expect(subjectiveTypeBadge(makePassage({ examType: 'translation' }))).toBe('英译汉 Part C');
      expect(archiveTypeLabel(makePassage({ examType: 'cloze' }))).toBe('完形');
      expect(archiveTypeLabel(makePassage({ examType: 'new_type' }))).toBe('新题型');
      expect(correctionCategoryLabel('grammar')).toBe('语法');
      expect(correctionCategoryLabel('unknown')).toBe('批改');
      expect(questionTypeLabel('new_headings')).toBe('小标题匹配');
      expect(scoreToneClass(8, 10)).toBe('is-correct');
      expect(scoreToneClass(6, 10)).toBe('is-gold');
      expect(scoreToneClass(4, 10)).toBe('is-wrong');
      expect(truncateExamText('abcdef', 4)).toBe('abcd…');
      expect(formatExamDate(0)).toBe('未知日期');

      const dims = buildDimensionEntries({
        accuracy: '准确',
        fluency: '  ',
        vocabulary: '丰富'
      });
      expect(dims.map((d) => d.key)).toEqual(['accuracy', 'vocabulary']);

      const cls = buildTokenClasses({
        text: 'abandon',
        isWord: true,
        level: 'nemesis',
        isEvidence: true
      });
      expect(cls['is-word']).toBe(true);
      expect(cls['is-nemesis']).toBe(true);
      expect(cls['is-evidence']).toBe(true);
    });
  });

  describe('words/types buildRowTempStyle', () => {
    it('returns undefined for unlearned words and CSS vars for learned words', () => {
      const unlearned = {
        level: 'unlearned',
        score: 0,
        label: '未学',
        icon: '',
        color: '',
        bgColor: '',
        borderColor: '',
        glowColor: ''
      } as unknown as MemoryTempInfo;
      expect(buildRowTempStyle(unlearned)).toBeUndefined();

      const hot = {
        level: 'burning',
        score: 95,
        label: '炽热',
        icon: '🔥',
        color: '#f97316',
        bgColor: 'rgba(249,115,22,0.12)',
        borderColor: 'rgba(249,115,22,0.4)',
        glowColor: 'rgba(249,115,22,0.2)'
      } as unknown as MemoryTempInfo;
      expect(buildRowTempStyle(hot)).toEqual({
        '--temp-color': '#f97316',
        '--temp-border': 'rgba(249,115,22,0.4)',
        '--temp-bg': 'rgba(249,115,22,0.12)',
        '--temp-glow': 'rgba(249,115,22,0.2)'
      });
    });
  });

  describe('aiRuntime sliced modules (sessions & streamChannel)', () => {
    it('creates sessions, derives titles, and strips base64 images before storage', () => {
      const blank = createBlankSession('', 1000);
      expect(blank.autoTitled).toBe(true);
      expect(blank.createdAt).toBe(1000);
      expect(deriveAutoTitle('   帮我分析一下考研英语二阅读长难句   ')).toContain('帮我分析');

      const fakeBase64 = 'data:image/png;base64,' + 'A'.repeat(200);
      expect(stripBase64FromText(`看图 ${fakeBase64} 完毕`)).toBe('看图 [图片] 完毕');

      const sanitized = sanitizeRuntimeMessageForStorage({
        id: 'm1',
        role: 'assistant',
        content: `含图 ${fakeBase64}`,
        at: 1234
      });
      expect(sanitized?.content).toBe('含图 [图片]');
    });

    it('throttles and flushes stream writes and isolates session sequence numbers', () => {
      const applied: string[] = [];
      const writer = createThrottledContentWriter((text) => applied.push(text), 40);
      writer.push('H');
      writer.push('He');
      writer.push('Hello');
      writer.flush();
      expect(applied[0]).toBe('H');
      expect(applied[applied.length - 1]).toBe('Hello');

      const s1 = nextSessionRunSeq('test_sess_a2');
      const s2 = nextSessionRunSeq('test_sess_a2');
      expect(s2).toBe(s1 + 1);
      expect(getSessionRunSeq('test_sess_a2')).toBe(s2);
      clearSessionSeqs('test_sess_a2');
      expect(getSessionRunSeq('test_sess_a2')).toBe(0);
    });
  });
});
