import type { WordItem } from '@/utils/quiz';

export interface SessionMistakeEntry {
  word: WordItem;
  sessionWrongCount: number;
  lastWrongAt: number;
}

/**
 * 记录本轮错词（纯函数，不可变更新）：
 * - 按 word.id 严格去重；
 * - 已存在则累加 sessionWrongCount、更新 lastWrongAt 并置顶；
 * - 不存在则在索引 0 插入新条目；
 * - 最新答错的词永远位于数组索引 0。
 */
export function recordSessionMistake(
  list: SessionMistakeEntry[],
  word: WordItem,
  at?: number
): SessionMistakeEntry[] {
  const timestamp = at ?? Date.now();
  let previousCount = 0;
  const rest: SessionMistakeEntry[] = [];

  for (const entry of list) {
    if (entry.word.id === word.id) {
      previousCount += entry.sessionWrongCount;
    } else {
      rest.push(entry);
    }
  }

  return [
    {
      word,
      sessionWrongCount: previousCount + 1,
      lastWrongAt: timestamp
    },
    ...rest
  ];
}

/** 清空本轮错词列表，返回空数组 */
export function clearSessionMistakes(): SessionMistakeEntry[] {
  return [];
}
