import words from '@/data/wordsData';
import type { WordItem } from '@/utils/quiz';

const map = new Map<number, WordItem>();
for (const word of words as WordItem[]) {
  map.set(word.id, word);
}

/** O(1) 词 ID 索引表，替代高频路径上的 words.find / words.filter 全表扫描。 */
export const wordById: ReadonlyMap<number, WordItem> = map;

export function getWordById(id: number): WordItem | undefined {
  return wordById.get(id);
}
