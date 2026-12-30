import words from '@/data/wordsData';
import {
  isCustomWordId,
  type CustomWordItem,
  type CustomWordTier,
  type WordItem
} from '@/utils/quiz';

const coreMap = new Map<number, WordItem>();
const coreLowerMap = new Map<string, WordItem>();
const mergedMap = new Map<number, WordItem>();

for (const word of words as WordItem[]) {
  coreMap.set(word.id, word);
  mergedMap.set(word.id, word);
  const lower = String(word.word || '').trim().toLowerCase();
  if (lower && !coreLowerMap.has(lower)) {
    coreLowerMap.set(lower, word);
  }
}

/** 静态只读 2192 核心词 ID 索引表（严格零污染）。 */
export const coreWordById: ReadonlyMap<number, WordItem> = coreMap;

/** 动态扩展生词 ID 索引表（id >= 100_001）。 */
export const customWordById: Map<number, CustomWordItem> = new Map();

/** 动态扩展生词小写文本索引表。 */
export const customWordByLower: Map<string, CustomWordItem> = new Map();

/** O(1) 全词库 ID 索引表（核心优先 + 动态同步自定义扩展词，永不覆盖核心 2192 条目）。 */
export const wordById: ReadonlyMap<number, WordItem> = mergedMap;

export function isCoreWordId(id: number): boolean {
  return Number.isInteger(id) && coreMap.has(id);
}

/** 将最新扩展生词列表同步到动态查词表与 wordById，绝不覆盖核心 2192 词条。 */
export function syncCustomWordsToLookup(list: readonly CustomWordItem[]): void {
  for (const prevId of customWordById.keys()) {
    if (!coreMap.has(prevId)) {
      mergedMap.delete(prevId);
    }
  }
  customWordById.clear();
  customWordByLower.clear();

  if (!Array.isArray(list)) return;
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    if (!isCustomWordId(item.id) || coreMap.has(item.id)) continue;
    const lower = String(item.word || '').trim().toLowerCase();
    if (!lower) continue;
    customWordById.set(item.id, item);
    if (!customWordByLower.has(lower)) {
      customWordByLower.set(lower, item);
    }
    mergedMap.set(item.id, item);
  }
}

export function getWordById(id: number): WordItem | undefined {
  return coreMap.get(id) ?? customWordById.get(id);
}

export function findCoreWordByText(word: string): WordItem | undefined {
  const key = typeof word === 'string' ? word.trim().toLowerCase() : '';
  return key ? coreLowerMap.get(key) : undefined;
}

export function findCustomWordByText(word: string): CustomWordItem | undefined {
  const key = typeof word === 'string' ? word.trim().toLowerCase() : '';
  return key ? customWordByLower.get(key) : undefined;
}

export function findAnyWordByText(word: string): WordItem | undefined {
  return findCoreWordByText(word) ?? findCustomWordByText(word);
}

export function getAllCoreWords(): WordItem[] {
  return [...coreMap.values()];
}

export function getAllCustomWords(): CustomWordItem[] {
  return [...customWordById.values()];
}

export function getAllWords(): WordItem[] {
  return [...coreMap.values(), ...customWordById.values()];
}

export function isCustomWord(wordOrId: WordItem | number | null | undefined): boolean {
  if (wordOrId === null || wordOrId === undefined) return false;
  if (typeof wordOrId === 'number') {
    return isCustomWordId(wordOrId) && !coreMap.has(wordOrId);
  }
  return wordOrId.isCustom === true || (isCustomWordId(wordOrId.id) && !coreMap.has(wordOrId.id));
}

export function customWordTierLabel(tier?: CustomWordTier): string {
  return tier === 'beyond' ? '超纲词' : '扩展词';
}

export function formatWordLocation(word: WordItem): string {
  if (isCustomWord(word)) {
    return customWordTierLabel(word.tier);
  }
  return `U${word.unit} · L${word.lesson}`;
}
