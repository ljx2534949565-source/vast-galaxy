import { hasRareMeaning } from '@/data/rareMeanings';
import type { ConfusablePairRecord } from '@/utils/confusables';
import type { WordItem } from '@/utils/quiz';
import { isDue, startOfDay, type Sm2Card } from '@/utils/sm2';
import type { MistakeItem } from '@/utils/storage';

export type EmergencyReason = 'nemesis' | 'mistake' | 'overdue' | 'rare' | 'confusable' | 'unlearned';
export type EmergencyLimit = 50 | 100 | 200 | 300;

export const EMERGENCY_LIMITS: readonly EmergencyLimit[] = [50, 100, 200, 300];

export const EMERGENCY_REASON_META: Record<
  EmergencyReason,
  { label: string; shortLabel: string; tone: string }
> = {
  nemesis: { label: '宿敌高频错', shortLabel: '宿敌', tone: 'danger' },
  mistake: { label: '错题本待清', shortLabel: '错题', tone: 'warn' },
  overdue: { label: '逾期易忘', shortLabel: '逾期', tone: 'amber' },
  rare: { label: '熟词僻义', shortLabel: '僻义', tone: 'purple' },
  confusable: { label: '易混双胞胎', shortLabel: '易混', tone: 'cyan' },
  unlearned: { label: '未学高频词', shortLabel: '未学', tone: 'muted' }
};

export interface EmergencyWordItem {
  word: WordItem;
  score: number;
  wrongCount: number;
  overdueDays: number;
  reasons: EmergencyReason[];
}

export interface EmergencyBreakdown {
  nemesisCount: number;
  mistakeCount: number;
  overdueCount: number;
  rareCount: number;
  confusableCount: number;
  unlearnedCount: number;
  totalPool: number;
}

export interface EmergencyKitResult {
  limit: EmergencyLimit;
  items: EmergencyWordItem[];
  words: WordItem[];
  breakdown: EmergencyBreakdown;
  coldStart: boolean;
}

const MS_PER_DAY = 86_400_000;

export function normalizeEmergencyLimit(raw: unknown, fallback: EmergencyLimit = 100): EmergencyLimit {
  if (raw === null || raw === undefined || raw === '') return fallback;
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num <= 0) return fallback;

  let best: EmergencyLimit = EMERGENCY_LIMITS[0];
  let bestDiff = Math.abs(num - best);
  for (let i = 1; i < EMERGENCY_LIMITS.length; i += 1) {
    const candidate = EMERGENCY_LIMITS[i];
    const diff = Math.abs(num - candidate);
    if (diff < bestDiff) {
      best = candidate;
      bestDiff = diff;
    }
  }
  return best;
}

export function buildEmergencyKit(input: {
  words: WordItem[];
  progress: Record<string, Sm2Card>;
  mistakes: MistakeItem[];
  wrongCounts: Record<string, number>;
  confusables: ConfusablePairRecord[];
  limit?: number;
  now?: number;
}): EmergencyKitResult {
  const { words, progress, mistakes, wrongCounts, confusables } = input;
  const limit = normalizeEmergencyLimit(input.limit, 100);
  const now = Number.isFinite(input.now) ? (input.now as number) : Date.now();
  const todayStart = startOfDay(now);

  const coldStart =
    Object.keys(progress).length === 0 &&
    mistakes.length === 0 &&
    Object.keys(wrongCounts).length === 0 &&
    confusables.length === 0;

  const mistakeIds = new Set<number>();
  const mistakeWrongCounts = new Map<number, number>();
  for (const item of mistakes) {
    if (!item || !Number.isInteger(item.wordId)) continue;
    mistakeIds.add(item.wordId);
    const prev = mistakeWrongCounts.get(item.wordId) ?? 0;
    const count = Number.isFinite(item.wrongCount) && item.wrongCount > 0 ? Math.floor(item.wrongCount) : 0;
    if (count > prev) mistakeWrongCounts.set(item.wordId, count);
  }

  const confusableCounts = new Map<number, number>();
  for (const pair of confusables) {
    if (!pair) continue;
    const count = Number.isFinite(pair.count) && pair.count > 0 ? Math.floor(pair.count) : 1;
    confusableCounts.set(pair.wordIdA, (confusableCounts.get(pair.wordIdA) ?? 0) + count);
    confusableCounts.set(pair.wordIdB, (confusableCounts.get(pair.wordIdB) ?? 0) + count);
  }

  const scored: EmergencyWordItem[] = words.map((word) => {
    const idKey = String(word.id);
    const card = progress[idKey];
    const ledgerWrong = wrongCounts[idKey] ?? 0;
    const mistakeWrong = mistakeWrongCounts.get(word.id) ?? 0;
    const wrongCount = Math.max(ledgerWrong, mistakeWrong);

    let score = 0;
    let overdueDays = 0;
    const reasons: EmergencyReason[] = [];

    // 1. 历史错次（宿敌 / 惯犯 / 曾错）
    if (wrongCount >= 5) {
      score += 65 + Math.min(35, wrongCount * 3);
      reasons.push('nemesis');
    } else if (wrongCount >= 3) {
      score += 45;
      reasons.push('nemesis');
    } else if (wrongCount >= 1) {
      score += 22;
    }

    // 2. 活跃错题本
    if (mistakeIds.has(word.id)) {
      score += 35;
      reasons.push('mistake');
    }

    // 3. SM-2 逾期 / 易忘
    if (card) {
      if (isDue(card, now)) {
        overdueDays = Math.max(0, Math.floor((todayStart - startOfDay(card.dueDate)) / MS_PER_DAY));
        score += 20 + Math.min(35, overdueDays * 4);
        reasons.push('overdue');
      }
      if (Number.isFinite(card.ef) && card.ef < 2.1) {
        score += Math.round((2.1 - card.ef) * 20);
      }
      if (Number.isFinite(card.lapses) && card.lapses > 0) {
        score += Math.min(20, Math.floor(card.lapses) * 5);
      }
    }

    // 4. 熟词僻义
    if (hasRareMeaning(word.word)) {
      score += 26;
      reasons.push('rare');
    }

    // 5. 易混双胞胎
    const pairCount = confusableCounts.get(word.id) ?? 0;
    if (pairCount > 0) {
      score += 24 + Math.min(18, pairCount * 4);
      reasons.push('confusable');
    }

    // 6. 未学词兜底（确保冷启动时优先抽取 125 熟词僻义 + 高频起始词）
    if (!card) {
      score += 8;
      reasons.push('unlearned');
    }

    return {
      word,
      score,
      wrongCount,
      overdueDays,
      reasons
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.wrongCount !== a.wrongCount) return b.wrongCount - a.wrongCount;
    return a.word.id - b.word.id;
  });

  const items = scored.slice(0, limit);
  const breakdown: EmergencyBreakdown = {
    nemesisCount: 0,
    mistakeCount: 0,
    overdueCount: 0,
    rareCount: 0,
    confusableCount: 0,
    unlearnedCount: 0,
    totalPool: words.length
  };

  for (const item of items) {
    if (item.reasons.includes('nemesis')) breakdown.nemesisCount += 1;
    if (item.reasons.includes('mistake')) breakdown.mistakeCount += 1;
    if (item.reasons.includes('overdue')) breakdown.overdueCount += 1;
    if (item.reasons.includes('rare')) breakdown.rareCount += 1;
    if (item.reasons.includes('confusable')) breakdown.confusableCount += 1;
    if (item.reasons.includes('unlearned')) breakdown.unlearnedCount += 1;
  }

  return {
    limit,
    items,
    words: items.map((item) => item.word),
    breakdown,
    coldStart
  };
}
