import { describe, expect, it } from 'vitest';
import { getRareMeaningWords } from '@/data/rareMeanings';
import type { ConfusablePairRecord } from '@/utils/confusables';
import type { WordItem } from '@/utils/quiz';
import { addLocalDays, startOfDay, type Sm2Card } from '@/utils/sm2';
import type { MistakeItem } from '@/utils/storage';
import {
  EMERGENCY_LIMITS,
  EMERGENCY_REASON_META,
  buildEmergencyKit,
  normalizeEmergencyLimit
} from '@/utils/emergencyKit';

function makeWord(id: number, word: string, meaning: string): WordItem {
  return { id, word, phonetic: `/${word}/`, pos: 'n.', meaning, unit: 1, lesson: 1 };
}

function makeCard(wordId: number, overrides: Partial<Sm2Card> = {}): Sm2Card {
  return {
    wordId,
    ef: 2.5,
    interval: 1,
    repetitions: 1,
    dueDate: startOfDay(new Date(2026, 5, 10).getTime()),
    status: 'learning',
    lapses: 0,
    lastQuality: 3,
    ...overrides
  };
}

describe('emergencyKit', () => {
  it('normalizeEmergencyLimit validates and snaps values to 50/100/200/300', () => {
    expect(EMERGENCY_LIMITS).toEqual([50, 100, 200, 300]);
    expect(normalizeEmergencyLimit(50)).toBe(50);
    expect(normalizeEmergencyLimit(100)).toBe(100);
    expect(normalizeEmergencyLimit(200)).toBe(200);
    expect(normalizeEmergencyLimit(300)).toBe(300);
    expect(normalizeEmergencyLimit('200')).toBe(200);
    expect(normalizeEmergencyLimit(70)).toBe(50);
    expect(normalizeEmergencyLimit(80)).toBe(100);
    expect(normalizeEmergencyLimit(160)).toBe(200);
    expect(normalizeEmergencyLimit(260)).toBe(300);
    expect(normalizeEmergencyLimit(999)).toBe(300);
    expect(normalizeEmergencyLimit(null)).toBe(100);
    expect(normalizeEmergencyLimit(undefined, 50)).toBe(50);
    expect(normalizeEmergencyLimit(-10, 200)).toBe(200);
    expect(normalizeEmergencyLimit(NaN)).toBe(100);
    expect(normalizeEmergencyLimit('')).toBe(100);

    for (const key of ['nemesis', 'mistake', 'overdue', 'rare', 'confusable', 'unlearned'] as const) {
      expect(EMERGENCY_REASON_META[key].label.length).toBeGreaterThan(0);
      expect(EMERGENCY_REASON_META[key].shortLabel.length).toBeGreaterThan(0);
    }
  });

  it('ranks nemesis + mistake + overdue above confusable, rare, and plain unlearned words', () => {
    const now = new Date(2026, 5, 10, 12, 0, 0).getTime();
    const words: WordItem[] = [
      makeWord(1, 'plainword', '普通词'),
      makeWord(2, 'novel', '小说；新颖的'), // rare meaning (+26 +8 = 34)
      makeWord(3, 'pairA', '易混甲'),     // confusable count=2 (+24 +8 +8 = 40)
      makeWord(4, 'pairB', '易混乙'),     // confusable count=2 (+24 +8 +8 = 40)
      makeWord(5, 'overdueword', '逾期词'),
      makeWord(6, 'habitual', '惯犯词'),
      makeWord(7, 'nemesisword', '宿敌词')
    ];

    const progress: Record<string, Sm2Card> = {
      '5': makeCard(5, { dueDate: addLocalDays(now, -5), ef: 1.8, lapses: 2 }),
      '6': makeCard(6, { dueDate: addLocalDays(now, 3), ef: 2.5 }),
      '7': makeCard(7, { dueDate: addLocalDays(now, -2), ef: 1.6, lapses: 3 })
    };
    const mistakes: MistakeItem[] = [
      { wordId: 7, wrongCount: 6, lastWrongAt: now, sources: ['quiz'] }
    ];
    const wrongCounts: Record<string, number> = {
      '6': 3,
      '7': 6
    };
    const confusables: ConfusablePairRecord[] = [
      { key: '3:4', wordIdA: 3, wordIdB: 4, count: 2, lastConfusedAt: now, visualTwin: true }
    ];

    const kit = buildEmergencyKit({
      words,
      progress,
      mistakes,
      wrongCounts,
      confusables,
      limit: 50,
      now
    });

    expect(kit.coldStart).toBe(false);
    expect(kit.limit).toBe(50);
    expect(kit.items.map((item) => item.word.id)).toEqual([7, 5, 6, 3, 4, 2, 1]);
    expect(kit.words.map((w) => w.id)).toEqual([7, 5, 6, 3, 4, 2, 1]);

    const item7 = kit.items[0];
    expect(item7.reasons).toEqual(expect.arrayContaining(['nemesis', 'mistake', 'overdue']));
    expect(item7.wrongCount).toBe(6);
    expect(item7.overdueDays).toBe(2);

    const item5 = kit.items[1];
    expect(item5.reasons).toEqual(['overdue']);
    expect(item5.overdueDays).toBe(5);

    const item6 = kit.items[2];
    expect(item6.reasons).toEqual(['nemesis']);

    const item3 = kit.items[3];
    expect(item3.reasons).toEqual(expect.arrayContaining(['confusable', 'unlearned']));

    const item2 = kit.items[5];
    expect(item2.reasons).toEqual(expect.arrayContaining(['rare', 'unlearned']));

    expect(kit.breakdown).toEqual({
      nemesisCount: 2,
      mistakeCount: 1,
      overdueCount: 2,
      rareCount: 1,
      confusableCount: 2,
      unlearnedCount: 4,
      totalPool: 7
    });
  });

  it('never returns empty on cold start and prioritizes 125 rare meanings before unlearned words', () => {
    const rareWords = getRareMeaningWords();
    const ordinaryWords: WordItem[] = Array.from({ length: 200 }, (_, i) =>
      makeWord(10001 + i, `ordinaryword_${i}`, `普通释义${i}`)
    );
    const allWords: WordItem[] = [...ordinaryWords, ...rareWords];
    const kit100 = buildEmergencyKit({
      words: allWords,
      progress: {},
      mistakes: [],
      wrongCounts: {},
      confusables: [],
      limit: 100
    });

    expect(kit100.coldStart).toBe(true);
    expect(kit100.limit).toBe(100);
    expect(kit100.items).toHaveLength(100);
    expect(kit100.breakdown.rareCount).toBe(100);
    expect(kit100.breakdown.unlearnedCount).toBe(100);
    expect(kit100.breakdown.totalPool).toBe(allWords.length);

    const kit200 = buildEmergencyKit({
      words: allWords,
      progress: {},
      mistakes: [],
      wrongCounts: {},
      confusables: [],
      limit: 200
    });

    expect(kit200.items).toHaveLength(200);
    expect(kit200.breakdown.rareCount).toBe(125);
    // First 125 items are all rare meanings; items 125..199 are lowest-id non-rare words
    expect(kit200.items.slice(0, 125).every((item) => item.reasons.includes('rare'))).toBe(true);
    expect(kit200.items.slice(125).every((item) => !item.reasons.includes('rare'))).toBe(true);
    for (let i = 1; i < 125; i += 1) {
      expect(kit200.items[i].word.id).toBeGreaterThan(kit200.items[i - 1].word.id);
    }
    for (let i = 126; i < 200; i += 1) {
      expect(kit200.items[i].word.id).toBeGreaterThan(kit200.items[i - 1].word.id);
    }
  });

  it('uses deterministic tie-breaking by score desc, wrongCount desc, word.id asc', () => {
    const words = [
      makeWord(30, 'zeta', '词Z'),
      makeWord(10, 'beta', '词B'),
      makeWord(20, 'alpha', '词A')
    ];
    const kit = buildEmergencyKit({
      words,
      progress: {},
      mistakes: [],
      wrongCounts: {},
      confusables: [],
      limit: 50
    });
    expect(kit.items.map((item) => item.word.id)).toEqual([10, 20, 30]);
  });
});
