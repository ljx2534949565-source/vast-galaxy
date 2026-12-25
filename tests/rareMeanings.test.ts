import { describe, expect, it } from 'vitest';
import words from '@/data/wordsData';
import type { WordItem } from '@/utils/quiz';
import {
  RARE_MEANINGS,
  getRareMeaning,
  getRareMeaningWordIds,
  getRareMeaningWords,
  hasRareMeaning
} from '@/data/rareMeanings';

describe('rareMeanings', () => {
  const entries = Object.entries(RARE_MEANINGS);
  const allWords = words as WordItem[];
  const wordSet = new Set(allWords.map((item) => item.word));
  const wordByLower = new Map(allWords.map((item) => [item.word.toLowerCase(), item]));

  it('contains between 80 and 140 curated entries', () => {
    expect(entries.length).toBeGreaterThanOrEqual(80);
    expect(entries.length).toBeLessThanOrEqual(140);
  });

  it('uses lowercase keys that all exist verbatim in wordsData.js', () => {
    for (const [key] of entries) {
      expect(key).toBe(key.trim().toLowerCase());
      expect(wordSet.has(key)).toBe(true);
    }
  });

  it('provides non-empty common/highlight/tip fields and keeps every tip <= 28 chars', () => {
    for (const [key, info] of entries) {
      expect(info.common.trim().length, `${key}.common`).toBeGreaterThan(0);
      expect(info.highlight.trim().length, `${key}.highlight`).toBeGreaterThan(0);
      expect(info.tip.trim().length, `${key}.tip`).toBeGreaterThan(0);
      expect(Array.from(info.tip).length, `${key}.tip length`).toBeLessThanOrEqual(28);
    }
  });

  it('supports case-insensitive trimmed lookup and returns null for misses or prototype keys', () => {
    expect(getRareMeaning('novel')).toEqual(RARE_MEANINGS.novel);
    expect(getRareMeaning('  NoVeL \t')).toEqual(RARE_MEANINGS.novel);
    expect(getRareMeaning('COMMERCIAL')).toEqual(RARE_MEANINGS.commercial);
    expect(getRareMeaning('nonexistent_word_xyz')).toBeNull();
    expect(getRareMeaning('')).toBeNull();
    expect(getRareMeaning('toString')).toBeNull();
    expect(getRareMeaning('constructor')).toBeNull();
    expect(getRareMeaning('__proto__')).toBeNull();
  });

  it('hasRareMeaning matches getRareMeaning presence', () => {
    expect(hasRareMeaning('yield')).toBe(true);
    expect(hasRareMeaning('  Sanction ')).toBe(true);
    expect(hasRareMeaning('nonexistent_word_xyz')).toBe(false);
    expect(hasRareMeaning('toString')).toBe(false);
  });

  it('returns matched WordItems and ids in original wordsData.js order with matching counts', () => {
    const matchedWords = getRareMeaningWords();
    const matchedIds = getRareMeaningWordIds();

    expect(matchedWords.length).toBe(entries.length);
    expect(matchedIds.length).toBe(entries.length);
    expect(matchedIds).toEqual(matchedWords.map((item) => item.id));

    const expectedWords = allWords.filter((item) => wordByLower.has(item.word.toLowerCase()) && hasRareMeaning(item.word));
    expect(matchedWords).toEqual(expectedWords);

    for (let i = 1; i < matchedIds.length; i += 1) {
      expect(matchedIds[i]).toBeGreaterThan(matchedIds[i - 1]);
    }
  });
});
