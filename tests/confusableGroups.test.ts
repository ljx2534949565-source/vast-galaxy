import { describe, expect, it } from 'vitest';
import { wordById } from '@/utils/wordLookup';
import {
  CONFUSABLE_GROUPS,
  getCuratedConfusablePairs,
  isInCuratedConfusableGroup
} from '@/data/confusableGroups';
import { isGenuineConfusable } from '@/utils/confusables';

const wordList = [...wordById.values()];
const wordSet = new Set(wordList.map((w) => w.word.toLowerCase()));

describe('CONFUSABLE_GROUPS 考研高频形近词库完整性', () => {
  it('组数在 60–120 之间、无重复 ID、每组 2~4 词且 100% 精确存在于 wordsData.js', () => {
    expect(CONFUSABLE_GROUPS.length).toBeGreaterThanOrEqual(60);
    expect(CONFUSABLE_GROUPS.length).toBeLessThanOrEqual(120);

    const seenIds = new Set<string>();
    for (const group of CONFUSABLE_GROUPS) {
      expect(group.id.trim().length).toBeGreaterThan(0);
      expect(seenIds.has(group.id)).toBe(false);
      seenIds.add(group.id);

      expect(group.label.trim().length).toBeGreaterThan(0);
      expect(group.tip.trim().length).toBeGreaterThan(0);

      expect(group.words.length).toBeGreaterThanOrEqual(2);
      expect(group.words.length).toBeLessThanOrEqual(4);

      const lowerSet = new Set<string>();
      for (const w of group.words) {
        expect(w).toBe(w.trim().toLowerCase());
        expect(lowerSet.has(w)).toBe(false);
        lowerSet.add(w);
        expect(wordSet.has(w), `词 "${w}"（组 ${group.id}）不存在于 wordsData.js`).toBe(true);
      }
    }
  });

  it('isInCuratedConfusableGroup 无向匹配且忽略大小写与空白', () => {
    expect(isInCuratedConfusableGroup('adapt', 'adopt')).toBe(true);
    expect(isInCuratedConfusableGroup(' ADOPT ', 'Adapt')).toBe(true);
    expect(isInCuratedConfusableGroup('preserve', 'reserve')).toBe(true);
    expect(isInCuratedConfusableGroup('considerate', 'considerable')).toBe(true);
    expect(isInCuratedConfusableGroup('complement', 'compliment')).toBe(true);

    expect(isInCuratedConfusableGroup('adapt', 'adapt')).toBe(false);
    expect(isInCuratedConfusableGroup('behave', 'expire')).toBe(false);
    expect(isInCuratedConfusableGroup('semiconductor', 'addict')).toBe(false);
    expect(isInCuratedConfusableGroup('exact', 'permanent')).toBe(false);
  });

  it('getCuratedConfusablePairs 正确展开为无向唯一词对', () => {
    const pairs = getCuratedConfusablePairs();
    expect(pairs.length).toBeGreaterThanOrEqual(CONFUSABLE_GROUPS.length);

    const seenKeys = new Set<string>();
    for (const pair of pairs) {
      expect(pair.wordA.id).toBeLessThan(pair.wordB.id);
      const key = `${pair.wordA.id}:${pair.wordB.id}`;
      expect(seenKeys.has(key)).toBe(false);
      seenKeys.add(key);
      expect(isGenuineConfusable(pair.wordA.word, pair.wordB.word)).toBe(true);
    }
  });
});

describe('isGenuineConfusable 正反例严格校验', () => {
  it('真实形近/易混词对返回 true', () => {
    expect(isGenuineConfusable('adapt', 'adopt')).toBe(true);
    expect(isGenuineConfusable('affect', 'effect')).toBe(true);
    expect(isGenuineConfusable('preserve', 'reserve')).toBe(true);
    expect(isGenuineConfusable('considerate', 'considerable')).toBe(true);
    expect(isGenuineConfusable('complement', 'compliment')).toBe(true);
    expect(isGenuineConfusable('principal', 'principle')).toBe(true);
    expect(isGenuineConfusable('desert', 'dessert')).toBe(true);
  });

  it('无关词对与过短词必须返回 false', () => {
    expect(isGenuineConfusable('behave', 'expire')).toBe(false);
    expect(isGenuineConfusable('semiconductor', 'addict')).toBe(false);
    expect(isGenuineConfusable('exact', 'permanent')).toBe(false);
    expect(isGenuineConfusable('apple', 'table')).toBe(false);
    expect(isGenuineConfusable('abandon', 'keyboard')).toBe(false);
    expect(isGenuineConfusable('cat', 'car')).toBe(false);
    expect(isGenuineConfusable('adapt', 'adapt')).toBe(false);
  });
});
