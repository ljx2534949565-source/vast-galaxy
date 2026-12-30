import type { RareMeaningInfo } from '@/data/rareMeanings';
import type { MemoryTempInfo, MemoryTempLevel, MEMORY_TEMP_META } from '@/utils/memoryTemp';
import type { WordItem } from '@/utils/quiz';
import type { StubbornBadge } from '@/utils/wrongStats';

export type WordsSortMode = 'order' | 'shuffle' | 'wrong';
export type WordsLearnTab = 'unlearned' | 'known';

export interface WordRowView {
  word: WordItem;
  badge: StubbornBadge;
  rare: RareMeaningInfo | null;
  temp: MemoryTempInfo;
  tempMeta: (typeof MEMORY_TEMP_META)[MemoryTempLevel];
  hasAiNote: boolean;
  isKnown: boolean;
}

export function buildRowTempStyle(temp: MemoryTempInfo): Record<string, string> | undefined {
  if (temp.level === 'unlearned') return undefined;
  return {
    '--temp-color': temp.color,
    '--temp-border': temp.borderColor,
    '--temp-bg': temp.bgColor,
    '--temp-glow': temp.glowColor
  };
}
