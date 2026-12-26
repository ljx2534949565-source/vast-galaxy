export type MemoryTempLevel = 'unlearned' | 'burning' | 'warm' | 'cool' | 'frozen';

export interface MemoryTempInfo {
  level: MemoryTempLevel;
  icon: string;
  label: string;
  shortText: string;
  daysSince: number | null;
  needsThaw: boolean;
}

export interface MemoryProgressLike {
  wordId?: number;
  interval?: number;
  repetitions?: number;
  dueDate?: number;
  status?: 'new' | 'learning' | 'mastered';
  lapses?: number;
  lastQuality?: number | null;
  lastReviewedAt?: number;
  recentReviews?: number[];
}

export interface WordTempOptions {
  wrongCount?: number;
  now?: number;
}

export interface ScopeTempOptions {
  lessonTimeAt?: number;
  wrongCounts?: Record<string, number>;
  now?: number;
}

export const MEMORY_TEMP_META: Readonly<
  Record<MemoryTempLevel, { icon: string; label: string; color: string; bg: string; border: string }>
> = {
  unlearned: {
    icon: '○',
    label: '未点亮',
    color: 'rgba(148, 163, 184, 0.85)',
    bg: 'rgba(148, 163, 184, 0.10)',
    border: 'rgba(148, 163, 184, 0.22)'
  },
  burning: {
    icon: '🔥',
    label: '炽热',
    color: '#f97316',
    bg: 'rgba(249, 115, 22, 0.14)',
    border: 'rgba(249, 115, 22, 0.36)'
  },
  warm: {
    icon: '☀️',
    label: '温热',
    color: '#eab308',
    bg: 'rgba(234, 179, 8, 0.13)',
    border: 'rgba(234, 179, 8, 0.34)'
  },
  cool: {
    icon: '❄️',
    label: '渐凉',
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.13)',
    border: 'rgba(56, 189, 248, 0.34)'
  },
  frozen: {
    icon: '🧊',
    label: '冰封',
    color: '#60a5fa',
    bg: 'rgba(96, 165, 250, 0.16)',
    border: 'rgba(96, 165, 250, 0.44)'
  }
};

const DAY_MS = 24 * 60 * 60 * 1000;
const BURNING_WINDOW_MS = 3 * DAY_MS;

function makeInfo(
  level: MemoryTempLevel,
  shortText: string,
  daysSince: number | null,
  needsThaw = false
): MemoryTempInfo {
  const meta = MEMORY_TEMP_META[level];
  return {
    level,
    icon: meta.icon,
    label: meta.label,
    shortText,
    daysSince,
    needsThaw
  };
}

/**
 * 解析卡片最近一次学习/复习时间戳：
 * 1. 优先取 progressEntry.lastReviewedAt
 * 2. 若历史旧卡缺失 lastReviewedAt，按 dueDate - max(0, interval) * DAY_MS 回推（夹紧到 <= now）
 */
function resolveLastReviewedAt(progressEntry: MemoryProgressLike, now: number): number | null {
  const direct = progressEntry.lastReviewedAt;
  if (typeof direct === 'number' && Number.isFinite(direct) && direct > 0) {
    return Math.min(direct, now);
  }
  const due = progressEntry.dueDate;
  if (typeof due === 'number' && Number.isFinite(due) && due > 0) {
    const intervalDays = typeof progressEntry.interval === 'number' && Number.isFinite(progressEntry.interval)
      ? Math.max(0, progressEntry.interval)
      : 0;
    const inferred = due - intervalDays * DAY_MS;
    if (due > now && inferred > now) return now;
    return Math.max(0, Math.min(inferred, now));
  }
  return null;
}

function countRecent72hReviews(recentReviews: number[] | undefined, now: number): number {
  if (!Array.isArray(recentReviews) || recentReviews.length === 0) return 0;
  const cutoff = now - BURNING_WINDOW_MS;
  let count = 0;
  for (const ts of recentReviews) {
    if (typeof ts === 'number' && Number.isFinite(ts) && ts >= cutoff && ts <= now) {
      count += 1;
    }
  }
  return count;
}

export function computeWordTemperature(
  _wordId: number,
  progressEntry?: MemoryProgressLike | null,
  options?: WordTempOptions
): MemoryTempInfo {
  if (!progressEntry) {
    return makeInfo('unlearned', '未点亮', null, false);
  }
  const now = typeof options?.now === 'number' && Number.isFinite(options.now) ? options.now : Date.now();
  const lastAt = resolveLastReviewedAt(progressEntry, now);
  if (lastAt === null) {
    return makeInfo('unlearned', '未点亮', null, false);
  }

  const daysSinceRaw = Math.max(0, (now - lastAt) / DAY_MS);
  const daysSince = Math.floor(daysSinceRaw);
  const recentCount = countRecent72hReviews(progressEntry.recentReviews, now);

  if (daysSinceRaw < 1 || recentCount >= 2) {
    return makeInfo('burning', recentCount >= 2 ? '🔥 炽热燃烧' : '🔥 刚刚滚烫', daysSince, false);
  }

  const overdueDays = typeof progressEntry.dueDate === 'number' && Number.isFinite(progressEntry.dueDate)
    ? (now - progressEntry.dueDate) / DAY_MS
    : Number.NEGATIVE_INFINITY;
  const wrongCount = typeof options?.wrongCount === 'number' && Number.isFinite(options.wrongCount)
    ? options.wrongCount
    : 0;

  const isSeverelyOverdue = progressEntry.status !== 'new' && overdueDays >= 10;
  const isHighWrongOverdue = wrongCount >= 3 && overdueDays >= 7;

  if (daysSince >= 14 || isSeverelyOverdue || isHighWrongOverdue) {
    const frozenDays = daysSince >= 14
      ? daysSince
      : Math.max(daysSince, Math.floor(overdueDays));
    return makeInfo(
      'frozen',
      frozenDays > 0 ? `🧊 已冰封 ${frozenDays} 天` : '🧊 急需解冻',
      daysSince,
      true
    );
  }

  if (daysSince >= 6) {
    return makeInfo('cool', `❄️ 降温 ${daysSince} 天`, daysSince, false);
  }

  return makeInfo('warm', '☀️ 记忆尚温', daysSince, false);
}

function computeScopeTemperature(
  scopeWords: Array<{ id: number }>,
  progressMap: Record<string, MemoryProgressLike | undefined>,
  options?: ScopeTempOptions
): MemoryTempInfo {
  const now = typeof options?.now === 'number' && Number.isFinite(options.now) ? options.now : Date.now();
  const wrongCounts = options?.wrongCounts;

  let learnedCount = 0;
  let burningCount = 0;
  let coolCount = 0;
  let frozenCount = 0;
  let maxFrozenDays = 0;
  let latestActiveAt: number | null = null;

  for (const item of scopeWords) {
    const key = String(item.id);
    const entry = progressMap[key];
    if (!entry) continue;

    const lastAt = resolveLastReviewedAt(entry, now);
    if (lastAt !== null) {
      latestActiveAt = latestActiveAt === null ? lastAt : Math.max(latestActiveAt, lastAt);
    }

    const temp = computeWordTemperature(item.id, entry, {
      wrongCount: wrongCounts ? wrongCounts[key] : 0,
      now
    });
    if (temp.level === 'unlearned') continue;
    learnedCount += 1;
    if (temp.level === 'burning') burningCount += 1;
    else if (temp.level === 'cool') coolCount += 1;
    else if (temp.level === 'frozen') {
      frozenCount += 1;
      if (temp.daysSince !== null && temp.daysSince > maxFrozenDays) {
        maxFrozenDays = temp.daysSince;
      }
    }
  }

  const lessonTimeAt = options?.lessonTimeAt;
  if (typeof lessonTimeAt === 'number' && Number.isFinite(lessonTimeAt) && lessonTimeAt > 0) {
    const clampedLessonAt = Math.min(lessonTimeAt, now);
    latestActiveAt = latestActiveAt === null ? clampedLessonAt : Math.max(latestActiveAt, clampedLessonAt);
  }

  if (learnedCount === 0 && latestActiveAt === null) {
    return makeInfo('unlearned', '未点亮', null, false);
  }

  const daysSinceRaw = latestActiveAt !== null
    ? Math.max(0, (now - latestActiveAt) / DAY_MS)
    : Number.POSITIVE_INFINITY;
  const daysSince = Number.isFinite(daysSinceRaw) ? Math.floor(daysSinceRaw) : null;
  const burningRatio = learnedCount > 0 ? burningCount / learnedCount : 0;
  const frozenRatio = learnedCount > 0 ? frozenCount / learnedCount : 0;
  const coolOrFrozenRatio = learnedCount > 0 ? (coolCount + frozenCount) / learnedCount : 0;

  if (daysSinceRaw < 1 || burningRatio >= 0.4) {
    return makeInfo(
      'burning',
      daysSinceRaw < 1 ? '🔥 刚刚滚烫' : '🔥 炽热燃烧',
      daysSince,
      false
    );
  }

  if (daysSinceRaw >= 14 || frozenRatio >= 0.5) {
    const frozenDays = daysSince !== null && daysSince >= 14
      ? daysSince
      : (maxFrozenDays > 0 ? maxFrozenDays : (daysSince !== null ? daysSince : 14));
    return makeInfo(
      'frozen',
      frozenDays > 0 ? `🧊 已冰封 ${frozenDays} 天` : '🧊 急需解冻',
      daysSince,
      true
    );
  }

  if (daysSinceRaw >= 6 || coolOrFrozenRatio >= 0.5) {
    const coolDays = daysSince !== null ? daysSince : 6;
    return makeInfo(
      'cool',
      coolDays > 0 ? `❄️ 渐凉 ${coolDays} 天` : '❄️ 记忆渐凉',
      daysSince,
      false
    );
  }

  return makeInfo('warm', '☀️ 记忆尚温', daysSince, false);
}

export function computeLessonTemperature(
  lessonWords: Array<{ id: number }>,
  progressMap: Record<string, MemoryProgressLike | undefined>,
  options?: ScopeTempOptions
): MemoryTempInfo {
  return computeScopeTemperature(lessonWords, progressMap, options);
}

export function computeUnitTemperature(
  unitWords: Array<{ id: number }>,
  progressMap: Record<string, MemoryProgressLike | undefined>,
  options?: ScopeTempOptions
): MemoryTempInfo {
  return computeScopeTemperature(unitWords, progressMap, options);
}
