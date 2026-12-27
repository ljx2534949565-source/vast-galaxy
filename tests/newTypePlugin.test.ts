import { describe, expect, it } from 'vitest';
import {
  buildNewTypePrompt,
  gradeNewTypePassage,
  parseNewTypeJson
} from '@/utils/examPlugins/newType';
import { ARGUMENT_STRUCTURES, DEFAULT_EXAM_CUSTOM_CONFIG } from '@/utils/examStudio';

describe('newTypePlugin', () => {
  it('builds headings and matching prompts', () => {
    const hPrompt = buildNewTypePrompt({
      config: DEFAULT_EXAM_CUSTOM_CONFIG,
      subtype: 'headings',
      structure: ARGUMENT_STRUCTURES[0],
      recentTitles: [],
      targetWords: ['consensus']
    });
    expect(hPrompt).toContain('小标题对应');
    expect(hPrompt).toContain('consensus');

    const mPrompt = buildNewTypePrompt({
      config: DEFAULT_EXAM_CUSTOM_CONFIG,
      subtype: 'matching',
      structure: ARGUMENT_STRUCTURES[1],
      recentTitles: [],
      targetWords: []
    });
    expect(mPrompt).toContain('多项对应');
  });

  it('parses 7-option bank and grades 5 matching items at 2 points each', () => {
    const raw = JSON.stringify({
      title: 'Urban Libraries',
      topic: '公共空间',
      newTypeSubtype: 'headings',
      paragraphs: ['Para 1', 'Para 2', 'Para 3', 'Para 4', 'Para 5'],
      translations: ['段1', '段2', '段3', '段4', '段5'],
      optionBank: [
        { key: 'A', text: 'A. Heading A', translation: '标题A' },
        { key: 'B', text: 'B. Heading B', translation: '标题B' },
        { key: 'C', text: 'C. Heading C', translation: '标题C' },
        { key: 'D', text: 'D. Heading D', translation: '标题D' },
        { key: 'E', text: 'E. Heading E', translation: '标题E' },
        { key: 'F', text: 'F. Heading F', translation: '标题F' },
        { key: 'G', text: 'G. Heading G', translation: '标题G' }
      ],
      questions: [
        { stem: 'Paragraph 1', answer: 'B', explanation: 'exp1' },
        { stem: 'Paragraph 2', answer: 0, explanation: 'exp2' },
        { stem: 'Paragraph 3', answer: 'G', explanation: 'exp3' },
        { stem: 'Paragraph 4', answer: 3, explanation: 'exp4' },
        { stem: 'Paragraph 5', answer: 'E', explanation: 'exp5' }
      ]
    });

    const record = parseNewTypeJson(raw);
    expect(record.examType).toBe('new_type');
    expect(record.optionBank).toHaveLength(7);
    expect(record.questions[0].options).toHaveLength(7);
    expect(record.questions[2].answer).toBe(6);

    const grade = gradeNewTypePassage(record, [1, 0, 5, 3, 4]);
    expect(grade.correctCount).toBe(4);
    expect(grade.score).toBe(8);
    expect(grade.wrongQuestionIds).toEqual([record.questions[2].id]);
  });
});
