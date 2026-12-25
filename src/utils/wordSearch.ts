import type { WordItem } from '@/utils/quiz';

export type MaskMode = 'none' | 'zh' | 'en';

export const MASK_MODE_OPTIONS: ReadonlyArray<{ value: MaskMode; label: string }> = [
  { value: 'none', label: '全部显示' },
  { value: 'zh', label: '遮中文' },
  { value: 'en', label: '遮英文' }
];

export function searchWords(allWords: WordItem[], query: string, maxResults = 120): WordItem[] {
  const normalized = String(query ?? '').trim().toLowerCase();
  if (!normalized || maxResults <= 0) return [];

  const matches: Array<{ word: WordItem; priority: number }> = [];

  for (const item of allWords) {
    const wordLower = item.word.toLowerCase();
    let priority = -1;

    if (wordLower === normalized) {
      priority = 0;
    } else if (wordLower.startsWith(normalized)) {
      priority = 1;
    } else if (wordLower.includes(normalized)) {
      priority = 2;
    } else {
      const meaningLower = (item.meaning ?? '').toLowerCase();
      const posLower = (item.pos ?? '').toLowerCase();
      if (meaningLower.includes(normalized) || posLower.includes(normalized)) {
        priority = 3;
      }
    }

    if (priority !== -1) {
      matches.push({ word: item, priority });
    }
  }

  matches.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.word.id - b.word.id;
  });

  return matches.slice(0, maxResults).map((entry) => entry.word);
}
