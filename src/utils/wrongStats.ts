import type { WordItem } from '@/utils/quiz';

export type StubbornLevel = 'none' | 'watch' | 'habitual' | 'nemesis';

export interface StubbornBadge {
  level: StubbornLevel;
  count: number;
  label: string;
}

function normalizeCount(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return 0;
  return Math.floor(raw);
}

export function getStubbornLevel(count: number): StubbornLevel {
  const n = normalizeCount(count);
  if (n >= 5) return 'nemesis';
  if (n >= 3) return 'habitual';
  if (n >= 1) return 'watch';
  return 'none';
}

export function getStubbornBadge(count: number): StubbornBadge {
  const n = normalizeCount(count);
  const level = getStubbornLevel(n);
  if (level === 'nemesis') return { level, count: n, label: `宿敌 · ${n}次` };
  if (level === 'habitual') return { level, count: n, label: `惯犯 · ${n}次` };
  if (level === 'watch') return { level, count: n, label: `错 ${n} 次` };
  return { level: 'none', count: 0, label: '' };
}

/**
 * 按累计错次降序排序；同错次时若传入 mistakeIds，则仍在错题本中的词优先，
 * 最后按 id 升序稳定排序。不修改原数组。
 */
export function sortByWrongCount<T extends { id: number }>(
  items: T[],
  wrongCounts: Record<string, number>,
  mistakeIds?: ReadonlySet<number>
): T[] {
  return [...items].sort((a, b) => {
    const countDiff = normalizeCount(wrongCounts[String(b.id)]) - normalizeCount(wrongCounts[String(a.id)]);
    if (countDiff !== 0) return countDiff;
    if (mistakeIds) {
      const aInMistakes = mistakeIds.has(a.id) ? 1 : 0;
      const bInMistakes = mistakeIds.has(b.id) ? 1 : 0;
      if (bInMistakes !== aInMistakes) return bInMistakes - aInMistakes;
    }
    return a.id - b.id;
  });
}

/** 仅返回错次 >= 1 的词，按 sortByWrongCount 规则取前 limit 个（默认 30）。 */
export function getWantedWords(
  pool: WordItem[],
  wrongCounts: Record<string, number>,
  limit = 30,
  mistakeIds?: ReadonlySet<number>
): WordItem[] {
  const cap = Number.isFinite(limit) ? Math.floor(limit) : 30;
  if (cap <= 0) return [];
  const filtered = pool.filter((item) => normalizeCount(wrongCounts[String(item.id)]) >= 1);
  return sortByWrongCount(filtered, wrongCounts, mistakeIds).slice(0, cap);
}

export function summarizeWanted(wrongCounts: Record<string, number>): {
  totalWrongWords: number;
  nemesisCount: number;
  habitualCount: number;
  watchCount: number;
} {
  let nemesisCount = 0;
  let habitualCount = 0;
  let watchCount = 0;
  for (const [key, raw] of Object.entries(wrongCounts)) {
    if (!/^[1-9]\d*$/.test(key)) continue;
    const level = getStubbornLevel(raw);
    if (level === 'nemesis') nemesisCount += 1;
    else if (level === 'habitual') habitualCount += 1;
    else if (level === 'watch') watchCount += 1;
  }
  return {
    totalWrongWords: nemesisCount + habitualCount + watchCount,
    nemesisCount,
    habitualCount,
    watchCount
  };
}
