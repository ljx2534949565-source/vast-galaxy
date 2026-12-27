import { describe, expect, it } from 'vitest';
import {
  buildClozePrompt,
  gradeClozePassage,
  parseClozeJson,
  tokenizeClozeParagraph
} from '@/utils/examPlugins/cloze';
import { ARGUMENT_STRUCTURES, DEFAULT_EXAM_CUSTOM_CONFIG } from '@/utils/examStudio';

describe('clozePlugin', () => {
  it('builds 10-blank and 20-blank prompts cleanly', () => {
    const p10 = buildClozePrompt({
      config: { ...DEFAULT_EXAM_CUSTOM_CONFIG, clozeBlankCount: 10 },
      structure: ARGUMENT_STRUCTURES[0],
      recentTitles: ['Old Title'],
      targetWords: ['yield', 'sustain']
    });
    expect(p10).toContain('共 10 个空位');
    expect(p10).toContain('Old Title');
    expect(p10).toContain('yield');

    const p20 = buildClozePrompt({
      config: DEFAULT_EXAM_CUSTOM_CONFIG,
      blankCount: 20,
      structure: ARGUMENT_STRUCTURES[1],
      recentTitles: [],
      targetWords: []
    });
    expect(p20).toContain('共 20 个空位');
  });

  it('parses fenced JSON, tokenizes inline [N] blanks, and grades out of 10', () => {
    const raw = '```json\n' + JSON.stringify({
      title: 'Digital Work Habits',
      topic: '远程办公',
      paragraphs: [
        'Modern workers [1] remote tools [2] daily meetings [3] productivity gains [4] fatigue.'
      ],
      translations: ['现代员工使用远程工具……'],
      questions: [
        { type: 'cloze_vocab', stem: 'Blank [1]', options: ['A. adopt', 'B. adapt', 'C. fade', 'D. quit'], answer: 'A', explanation: 'adopt tools' },
        { type: 'cloze_collocation', stem: 'Blank [2]', options: ['for', 'at', 'in', 'by'], answer: 2, explanation: 'in daily meetings' },
        { type: 'cloze_logic', stem: 'Blank [3]', options: ['though', 'while', 'unless', 'before'], answer: 'B', explanation: '对比' },
        { type: 'cloze_vocab', stem: 'Blank [4]', options: ['boost', 'limit', 'hide', 'copy'], answer: 1, explanation: 'limit fatigue' }
      ]
    }) + '\n```';

    const record = parseClozeJson(raw);
    expect(record.examType).toBe('cloze');
    expect(record.questions).toHaveLength(4);
    expect(record.questions[0].options[0]).toBe('adopt');

    const tokens = tokenizeClozeParagraph(record.paragraphs[0], {
      nemesisIds: new Set(),
      embeddedWords: new Set(),
      showHighlights: false
    });
    const blanks = tokens.filter((t) => t.isBlank);
    expect(blanks.map((b) => b.blankNumber)).toEqual([1, 2, 3, 4]);

    const grade = gradeClozePassage(record, [0, 2, 0, 1]);
    expect(grade.correctCount).toBe(3);
    expect(grade.score).toBe(7.5);
    expect(grade.wrongQuestionIds).toEqual([record.questions[2].id]);
  });
});
