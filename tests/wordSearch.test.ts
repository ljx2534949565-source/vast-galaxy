import { describe, expect, it } from 'vitest';
import type { WordItem } from '@/utils/quiz';
import { MASK_MODE_OPTIONS, searchWords } from '@/utils/wordSearch';

function makeWord(id: number, word: string, meaning: string, pos = 'n.'): WordItem {
  return { id, word, phonetic: `/${word}/`, pos, meaning, unit: 1, lesson: 1 };
}

describe('wordSearch', () => {
  const sample: WordItem[] = [
    makeWord(10, 'barricade', '路障；障碍', 'n./v.'),
    makeWord(20, 'sidebar', '侧边栏', 'n.'),
    makeWord(30, 'bar', '酒吧；禁止', 'n./v.'),
    makeWord(40, 'barrier', '屏障', 'n.'),
    makeWord(50, 'bark', '树皮；吠叫', 'n./v.'),
    makeWord(60, 'handlebar', '车把', 'n.'),
    makeWord(70, 'tavern', '小酒馆 bar 义近', 'n.'),
    makeWord(80, 'justice', '正义；公正', 'n.'),
    makeWord(90, 'fair', '公平的；集市', 'adj./n.')
  ];

  it('exports the expected mask mode options', () => {
    expect(MASK_MODE_OPTIONS).toEqual([
      { value: 'none', label: '全部显示' },
      { value: 'zh', label: '遮中文' },
      { value: 'en', label: '遮英文' }
    ]);
  });

  it('returns empty array for empty or whitespace queries or non-positive limits', () => {
    expect(searchWords(sample, '')).toEqual([]);
    expect(searchWords(sample, '   \t\n ')).toEqual([]);
    expect(searchWords(sample, 'bar', 0)).toEqual([]);
    expect(searchWords(sample, 'bar', -5)).toEqual([]);
  });

  it('orders exact > prefix > substring > meaning/pos match case-insensitively and by id asc within tier', () => {
    const result = searchWords(sample, '  BaR ');
    expect(result.map((item) => item.id)).toEqual([
      30, // exact: bar
      10, // prefix: barricade (id 10 < 40 < 50)
      40, // prefix: barrier
      50, // prefix: bark
      20, // substring: sidebar (id 20 < 60)
      60, // substring: handlebar
      70  // meaning match: 小酒馆 bar 义近
    ]);
  });

  it('supports Chinese meaning and pos substring search', () => {
    expect(searchWords(sample, '公平').map((w) => w.id)).toEqual([90]);
    expect(searchWords(sample, '正义').map((w) => w.id)).toEqual([80]);
    expect(searchWords(sample, 'adj.').map((w) => w.id)).toEqual([90]);
  });

  it('respects maxResults cap', () => {
    const capped = searchWords(sample, 'bar', 3);
    expect(capped.map((item) => item.id)).toEqual([30, 10, 40]);
  });
});
