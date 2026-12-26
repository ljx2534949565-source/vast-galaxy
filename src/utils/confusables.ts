import { isInCuratedConfusableGroup } from '@/data/confusableGroups';
import { meaningsConflict, shuffle, type WordItem } from '@/utils/quiz';

export interface ConfusablePairRecord {
  key: string;         // `${minId}:${maxId}` 保证无向唯一
  wordIdA: number;     // 较小 wordId
  wordIdB: number;     // 较大 wordId
  count: number;       // 累计混淆次数 (>= 1)
  lastConfusedAt: number;
  visualTwin: boolean; // 是否判定为形近双胞胎
}

export interface WordDiffSegment {
  text: string;
  same: boolean;
}

export function confusablePairKey(idA: number, idB: number): string {
  const wordIdA = Math.min(idA, idB);
  const wordIdB = Math.max(idA, idB);
  return `${wordIdA}:${wordIdB}`;
}

export function levenshteinDistance(a: string, b: string): number {
  const left = a.trim().toLowerCase();
  const right = b.trim().toLowerCase();
  const m = left.length;
  const n = right.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j += 1) prev[j] = j;

  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[n];
}

/**
 * 严格判定两个词是否为“真实易混词对”：
 * 1. 若命中人工精选考研高频形近/易混词表 → 直接返回 true；
 * 2. 否则执行严格形近算法：
 *    - 忽略大小写与首尾空白，排除相同词或任一词长度 < 4；
 *    - 长度差 <= 2 且 Levenshtein 编辑距离 <= 2；
 *    - 且满足：归一化拼写相似度 >= 0.72，或共享连续前缀/后缀长度 >= 4。
 */
export function isGenuineConfusable(wordA: string, wordB: string): boolean {
  const a = wordA.trim().toLowerCase();
  const b = wordB.trim().toLowerCase();
  if (!a || !b || a === b) return false;
  if (isInCuratedConfusableGroup(a, b)) return true;

  const minLen = Math.min(a.length, b.length);
  const maxLen = Math.max(a.length, b.length);
  if (minLen < 4 || Math.abs(a.length - b.length) > 2) return false;

  const dist = levenshteinDistance(a, b);
  if (dist > 2) return false;

  const sim = 1 - dist / maxLen;
  if (sim >= 0.72) return true;

  let commonPrefix = 0;
  while (commonPrefix < minLen && a[commonPrefix] === b[commonPrefix]) {
    commonPrefix += 1;
  }
  if (commonPrefix >= 4) return true;

  let commonSuffix = 0;
  while (
    commonSuffix < minLen - commonPrefix &&
    a[a.length - 1 - commonSuffix] === b[b.length - 1 - commonSuffix]
  ) {
    commonSuffix += 1;
  }
  return commonSuffix >= 4;
}

export function isVisualTwin(wordA: string, wordB: string): boolean {
  return isGenuineConfusable(wordA, wordB);
}

function mergeSegments(chars: string[], flags: boolean[]): WordDiffSegment[] {
  const segments: WordDiffSegment[] = [];
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const same = flags[i];
    const last = segments[segments.length - 1];
    if (last && last.same === same) {
      last.text += ch;
    } else {
      segments.push({ text: ch, same });
    }
  }
  return segments;
}

/**
 * 基于 LCS（大小写不敏感匹配，保留原字符）生成连续合并的高亮差异片段。
 */
export function diffWordChars(
  target: string,
  other: string
): {
  targetSegments: WordDiffSegment[];
  otherSegments: WordDiffSegment[];
} {
  const aChars = [...target];
  const bChars = [...other];
  const m = aChars.length;
  const n = bChars.length;

  const aLower = aChars.map((ch) => ch.toLowerCase());
  const bLower = bChars.map((ch) => ch.toLowerCase());

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      if (aLower[i - 1] === bLower[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const targetSame = new Array<boolean>(m).fill(false);
  const otherSame = new Array<boolean>(n).fill(false);

  let i = m;
  let j = n;
  while (i > 0 && j > 0) {
    if (aLower[i - 1] === bLower[j - 1]) {
      targetSame[i - 1] = true;
      otherSame[j - 1] = true;
      i -= 1;
      j -= 1;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i -= 1;
    } else {
      j -= 1;
    }
  }

  return {
    targetSegments: mergeSegments(aChars, targetSame),
    otherSegments: mergeSegments(bChars, otherSame)
  };
}

export function recordConfusablePair(
  list: ConfusablePairRecord[],
  idA: number,
  idB: number,
  visualTwin: boolean,
  now = Date.now()
): ConfusablePairRecord[] {
  if (
    !Number.isInteger(idA) ||
    !Number.isInteger(idB) ||
    idA < 1 ||
    idB < 1 ||
    idA === idB
  ) {
    return list.map((item) => ({ ...item }));
  }

  const wordIdA = Math.min(idA, idB);
  const wordIdB = Math.max(idA, idB);
  const key = confusablePairKey(wordIdA, wordIdB);
  const ts = Number.isFinite(now) ? now : Date.now();

  let found = false;
  const next = list.map((item) => {
    if (item.key !== key) return { ...item };
    found = true;
    return {
      key,
      wordIdA,
      wordIdB,
      count: Math.max(1, item.count) + 1,
      lastConfusedAt: Math.max(Number.isFinite(item.lastConfusedAt) ? item.lastConfusedAt : 0, ts),
      visualTwin: item.visualTwin || visualTwin
    };
  });

  if (!found) {
    next.push({
      key,
      wordIdA,
      wordIdB,
      count: 1,
      lastConfusedAt: ts,
      visualTwin
    });
  }

  return next;
}

/**
 * 为形近对决构造干扰项（默认 4 个）：
 * - 排除 target.id；
 * - 若 twin.id !== target.id，强制放入 twin；
 * - 其余位置按与 target.word 的编辑距离升序（同距离随机打散）优先挑选不与 target 或已选干扰项释义冲突的词；
 * - 若极端情况不足再放宽已选间冲突。
 */
export function buildConfusableChoices(
  target: WordItem,
  twin: WordItem,
  allWords: WordItem[],
  count = 4
): WordItem[] {
  if (count <= 0) return [];

  const selected: WordItem[] = [];
  const usedIds = new Set<number>([target.id]);
  const usedMeanings = new Set<string>([target.meaning.trim().toLowerCase()]);

  if (twin.id !== target.id) {
    selected.push(twin);
    usedIds.add(twin.id);
    usedMeanings.add(twin.meaning.trim().toLowerCase());
  }

  if (selected.length >= count) {
    return selected.slice(0, count);
  }

  // 按与 target.word 的编辑距离分桶，同距离适度打散
  const buckets = new Map<number, WordItem[]>();
  for (const item of allWords) {
    if (usedIds.has(item.id)) continue;
    const dist = levenshteinDistance(target.word, item.word);
    const bucket = buckets.get(dist);
    if (bucket) {
      bucket.push(item);
    } else {
      buckets.set(dist, [item]);
    }
  }

  const ordered: WordItem[] = [];
  const sortedDists = [...buckets.keys()].sort((a, b) => a - b);
  for (const dist of sortedDists) {
    ordered.push(...shuffle(buckets.get(dist)!));
  }

  const take = (allowPairConflict: boolean) => {
    for (const item of ordered) {
      if (selected.length >= count) return;
      if (usedIds.has(item.id)) continue;
      const key = item.meaning.trim().toLowerCase();
      if (usedMeanings.has(key)) continue;
      if (meaningsConflict(target.meaning, item.meaning)) continue;
      if (!allowPairConflict && selected.some((picked) => meaningsConflict(picked.meaning, item.meaning))) continue;
      selected.push(item);
      usedIds.add(item.id);
      usedMeanings.add(key);
    }
  };

  take(false);
  if (selected.length < count) {
    take(true);
  }

  return selected.slice(0, count);
}
