export type MemoryTempLevel = 'unlearned' | 'burning' | 'warm' | 'cool' | 'frozen';
export type ThermalStage = 'unlearned' | 'blazing' | 'warm' | 'mild' | 'cool' | 'chilly' | 'frozen';

export interface TempVisual {
  thermalStage: ThermalStage;
  color: string;
  borderColor: string;
  glowColor: string;
  bgColor: string;
  glowAlpha: number;
}

export interface MemoryTempInfo extends TempVisual {
  level: MemoryTempLevel;
  icon: string;
  label: string;
  shortText: string;
  daysSince: number | null;
  needsThaw: boolean;
  /** 0–100 连续整数温度值（未学为 0） */
  score: number;
  /** 0–1 连续浮点温度比例（未学为 0） */
  ratio: number;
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
    color: '#FF6B4A',
    bg: 'rgba(255, 107, 74, 0.16)',
    border: 'rgba(255, 107, 74, 0.44)'
  },
  warm: {
    icon: '☀️',
    label: '温热',
    color: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(245, 158, 11, 0.38)'
  },
  cool: {
    icon: '❄️',
    label: '渐凉',
    color: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.38)'
  },
  frozen: {
    icon: '🧊',
    label: '冰封',
    color: '#93C5FD',
    bg: 'rgba(147, 197, 253, 0.16)',
    border: 'rgba(147, 197, 253, 0.46)'
  }
};

/** 连续色带关键帧：0 (霜冻冰晶) → 1 (炽热橙红) */
export const TEMP_COLOR_STOPS: ReadonlyArray<{ at: number; rgb: readonly [number, number, number] }> = [
  { at: 0.0, rgb: [147, 197, 253] }, // #93C5FD 霜冻冰晶
  { at: 0.22, rgb: [59, 130, 246] }, // #3B82F6 寒冷深蓝
  { at: 0.42, rgb: [56, 189, 248] }, // #38BDF8 微凉青蓝
  { at: 0.6, rgb: [253, 230, 138] }, // #FDE68A 柔和暖金
  { at: 0.78, rgb: [245, 158, 11] }, // #F59E0B 温热琥珀
  { at: 1.0, rgb: [255, 107, 74] }   // #FF6B4A 炽热橙红
];

const UNLEARNED_VISUAL: TempVisual = {
  thermalStage: 'unlearned',
  color: '#94A3B8',
  borderColor: 'rgba(148, 163, 184, 0.22)',
  glowColor: 'rgba(148, 163, 184, 0)',
  bgColor: 'rgba(148, 163, 184, 0.10)',
  glowAlpha: 0
};

const DAY_MS = 24 * 60 * 60 * 1000;
const BURNING_WINDOW_MS = 3 * DAY_MS;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
}

function resolveThermalStageFromScore(score: number): ThermalStage {
  if (score <= 0) return 'unlearned';
  if (score >= 82) return 'blazing';
  if (score >= 62) return 'warm';
  if (score >= 42) return 'mild';
  if (score >= 24) return 'cool';
  if (score >= 10) return 'chilly';
  return 'frozen';
}

/**
 * 纯 RGB 线性插值函数：将连续温度比例 ratio ∈ [0, 1] 映射为精确色彩、边框、底色与光晕参数。
 * 供单测、Canvas 星图与组件样式直接复用，彻底告别非火即冰的断崖跳变。
 */
export function interpolateTempVisual(ratio: number): TempVisual {
  const t = clamp01(ratio);
  let low = TEMP_COLOR_STOPS[0];
  let high = TEMP_COLOR_STOPS[TEMP_COLOR_STOPS.length - 1];

  for (let i = 0; i < TEMP_COLOR_STOPS.length - 1; i += 1) {
    const a = TEMP_COLOR_STOPS[i];
    const b = TEMP_COLOR_STOPS[i + 1];
    if (t >= a.at && t <= b.at) {
      low = a;
      high = b;
      break;
    }
  }

  const span = Math.max(0.0001, high.at - low.at);
  const localT = clamp01((t - low.at) / span);
  const r = Math.round(low.rgb[0] + (high.rgb[0] - low.rgb[0]) * localT);
  const g = Math.round(low.rgb[1] + (high.rgb[1] - low.rgb[1]) * localT);
  const b = Math.round(low.rgb[2] + (high.rgb[2] - low.rgb[2]) * localT);

  const color = `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
  const glowAlpha = Number(Math.min(0.85, Math.max(0.18, 0.22 + 0.63 * t)).toFixed(3));
  const borderAlpha = Number((0.34 + 0.32 * t).toFixed(2));
  const bgAlpha = Number((0.11 + 0.08 * t).toFixed(2));
  const score = Math.max(1, Math.min(100, Math.round(t * 100)));

  return {
    thermalStage: t <= 0 ? 'frozen' : resolveThermalStageFromScore(score),
    color,
    borderColor: `rgba(${r}, ${g}, ${b}, ${borderAlpha})`,
    glowColor: `rgba(${r}, ${g}, ${b}, ${glowAlpha.toFixed(2)})`,
    bgColor: `rgba(${r}, ${g}, ${b}, ${bgAlpha})`,
    glowAlpha
  };
}

function makeUnlearnedInfo(): MemoryTempInfo {
  const meta = MEMORY_TEMP_META.unlearned;
  return {
    level: 'unlearned',
    icon: meta.icon,
    label: meta.label,
    shortText: '未点亮',
    daysSince: null,
    needsThaw: false,
    score: 0,
    ratio: 0,
    ...UNLEARNED_VISUAL
  };
}

function makeContinuousInfo(
  scoreInput: number,
  daysSince: number | null,
  options?: {
    levelOverride?: MemoryTempLevel;
    shortTextOverride?: string;
    needsThaw?: boolean;
    frozenDays?: number;
    recentHot?: boolean;
  }
): MemoryTempInfo {
  const score = Math.max(1, Math.min(100, Math.round(scoreInput)));
  const ratio = Number((score / 100).toFixed(4));
  const visual = interpolateTempVisual(ratio);

  let level: MemoryTempLevel;
  if (options?.levelOverride) {
    level = options.levelOverride;
  } else if (score >= 82) {
    level = 'burning';
  } else if (score >= 42) {
    level = 'warm';
  } else if (score >= 24) {
    level = 'cool';
  } else {
    level = 'frozen';
  }

  let icon: string;
  let label: string;
  let shortText: string;
  let needsThaw = options?.needsThaw ?? level === 'frozen';

  if (level === 'burning') {
    icon = '🔥';
    label = '炽热';
    shortText = options?.shortTextOverride ?? (options?.recentHot ? '🔥 炽热燃烧' : '🔥 刚刚滚烫');
    needsThaw = false;
  } else if (level === 'warm') {
    if (score >= 62) {
      icon = '☀️';
      label = '温热';
      shortText = options?.shortTextOverride ?? '☀️ 记忆尚温';
    } else {
      icon = '🌤️';
      label = '常温';
      shortText = options?.shortTextOverride ?? '🌤️ 柔和常温';
    }
    needsThaw = false;
  } else if (level === 'cool') {
    icon = '❄️';
    label = '微凉';
    const d = daysSince ?? 0;
    shortText = options?.shortTextOverride ?? (d > 0 ? `❄️ 降温 ${d} 天` : '❄️ 记忆渐凉');
    needsThaw = false;
  } else {
    icon = '🧊';
    label = score <= 9 ? '冰封' : '寒霜';
    const fd = options?.frozenDays ?? daysSince ?? 0;
    shortText = options?.shortTextOverride ?? (fd > 0 ? `🧊 已冰封 ${fd} 天` : '🧊 急需解冻');
    needsThaw = true;
  }

  return {
    level,
    icon,
    label,
    shortText,
    daysSince,
    needsThaw,
    score,
    ratio,
    ...visual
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

/**
 * 基于复习掌握程度（interval、repetitions、lapses、wrongCount）计算动态记忆半衰期（天）。
 * 掌握越牢，遗忘曲线越平缓，降温越柔和；屡次答错则会加速冷却。
 */
export function computeMemoryHalfLifeDays(entry?: MemoryProgressLike | null, wrongCount = 0): number {
  if (!entry) return 4.4;
  const reps = typeof entry.repetitions === 'number' && Number.isFinite(entry.repetitions)
    ? Math.max(0, entry.repetitions)
    : 0;
  const interval = typeof entry.interval === 'number' && Number.isFinite(entry.interval)
    ? Math.max(0, entry.interval)
    : 0;
  const lapses = typeof entry.lapses === 'number' && Number.isFinite(entry.lapses)
    ? Math.max(0, entry.lapses)
    : 0;
  const safeWrong = Number.isFinite(wrongCount) ? Math.max(0, wrongCount) : 0;

  const base = 4.4;
  const masteryBoost = Math.min(2.2, reps * 0.32 + Math.log1p(interval) * 0.38);
  const penalty = Math.min(1.9, lapses * 0.45 + safeWrong * 0.25);
  return Math.max(3.2, Math.min(6.8, base + masteryBoost - penalty));
}

function computeDecayScore(daysSinceRaw: number, halfLifeDays: number): number {
  const safeDays = Math.max(0, Number.isFinite(daysSinceRaw) ? daysSinceRaw : 0);
  const safeHalf = Math.max(1, Number.isFinite(halfLifeDays) ? halfLifeDays : 4.4);
  const ratio = Math.exp((-Math.LN2 * safeDays) / safeHalf);
  return Math.max(1, Math.min(100, Math.round(ratio * 100)));
}

export function computeWordTemperature(
  _wordId: number,
  progressEntry?: MemoryProgressLike | null,
  options?: WordTempOptions
): MemoryTempInfo {
  if (!progressEntry) {
    return makeUnlearnedInfo();
  }
  const now = typeof options?.now === 'number' && Number.isFinite(options.now) ? options.now : Date.now();
  const lastAt = resolveLastReviewedAt(progressEntry, now);
  if (lastAt === null) {
    return makeUnlearnedInfo();
  }

  const daysSinceRaw = Math.max(0, (now - lastAt) / DAY_MS);
  const daysSince = Math.floor(daysSinceRaw);
  const recentCount = countRecent72hReviews(progressEntry.recentReviews, now);
  const wrongCount = typeof options?.wrongCount === 'number' && Number.isFinite(options.wrongCount)
    ? options.wrongCount
    : 0;

  const halfLife = computeMemoryHalfLifeDays(progressEntry, wrongCount);
  let score = computeDecayScore(daysSinceRaw, halfLife);

  // 72 小时高频复习带来持续温升（但不破坏单次复习随时间严格单调递减）
  if (recentCount >= 2) {
    const bonus = Math.min(16, (recentCount - 1) * 10);
    score = Math.min(100, Math.max(82, score + bonus));
  }

  if (daysSinceRaw < 1 || recentCount >= 2) {
    const finalScore = Math.max(82, score);
    return makeContinuousInfo(finalScore, daysSince, {
      levelOverride: 'burning',
      recentHot: recentCount >= 2,
      needsThaw: false
    });
  }

  const overdueDays = typeof progressEntry.dueDate === 'number' && Number.isFinite(progressEntry.dueDate)
    ? (now - progressEntry.dueDate) / DAY_MS
    : Number.NEGATIVE_INFINITY;

  const isSeverelyOverdue = progressEntry.status !== 'new' && overdueDays >= 10;
  const isHighWrongOverdue = wrongCount >= 3 && overdueDays >= 7;

  if (daysSince >= 14 || isSeverelyOverdue || isHighWrongOverdue) {
    const frozenDays = daysSince >= 14
      ? daysSince
      : Math.max(daysSince, Math.floor(overdueDays));
    const cappedScore = Math.min(score, 23);
    return makeContinuousInfo(cappedScore, daysSince, {
      levelOverride: 'frozen',
      frozenDays,
      needsThaw: true
    });
  }

  if (daysSince >= 6 && score > 41) {
    // 6–13 天区间平滑落入微凉带（41° 及以下），避免高半衰期单词长时间滞留在常温档
    const cooledScore = Math.max(24, Math.min(41, score - 3));
    return makeContinuousInfo(cooledScore, daysSince, {
      levelOverride: 'cool',
      needsThaw: false
    });
  }

  // 若时间在 2–5 天区间，保持平滑温热/常温，避免高强度复习前出现突兀跳变
  if (daysSince >= 2 && score >= 82) {
    score = 81;
  }

  return makeContinuousInfo(score, daysSince);
}

function computeScopeTemperature(
  scopeWords: Array<{ id: number }>,
  progressMap: Record<string, MemoryProgressLike | undefined>,
  options?: ScopeTempOptions
): MemoryTempInfo {
  const now = typeof options?.now === 'number' && Number.isFinite(options.now) ? options.now : Date.now();
  const wrongCounts = options?.wrongCounts;

  let learnedCount = 0;
  let scoreSum = 0;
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
    scoreSum += temp.score;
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
    return makeUnlearnedInfo();
  }

  const daysSinceRaw = latestActiveAt !== null
    ? Math.max(0, (now - latestActiveAt) / DAY_MS)
    : Number.POSITIVE_INFINITY;
  const daysSince = Number.isFinite(daysSinceRaw) ? Math.floor(daysSinceRaw) : null;
  const avgWordScore = learnedCount > 0 ? scoreSum / learnedCount : 0;
  const recencyScore = Number.isFinite(daysSinceRaw) ? computeDecayScore(daysSinceRaw, 4.9) : 1;
  // 融合「平均单卡温度」与「最近活跃时间温度」，避免单个新词瞬间把整课拉到 100° 或老课骤降至 0°
  const blendedScore = learnedCount > 0
    ? Math.round(avgWordScore * 0.45 + recencyScore * 0.55)
    : recencyScore;

  const burningRatio = learnedCount > 0 ? burningCount / learnedCount : 0;
  const frozenRatio = learnedCount > 0 ? frozenCount / learnedCount : 0;
  const coolOrFrozenRatio = learnedCount > 0 ? (coolCount + frozenCount) / learnedCount : 0;

  if (daysSinceRaw < 1 || burningRatio >= 0.4) {
    const hotScore = Math.max(82, daysSinceRaw < 1 ? recencyScore : blendedScore);
    return makeContinuousInfo(hotScore, daysSince, {
      levelOverride: 'burning',
      shortTextOverride: daysSinceRaw < 1 ? '🔥 刚刚滚烫' : '🔥 炽热燃烧',
      needsThaw: false
    });
  }

  if (daysSinceRaw >= 14 || frozenRatio >= 0.5) {
    const frozenDays = daysSince !== null && daysSince >= 14
      ? daysSince
      : (maxFrozenDays > 0 ? maxFrozenDays : (daysSince !== null ? daysSince : 14));
    const coldScore = Math.min(23, Math.max(1, learnedCount > 0 ? Math.min(blendedScore, Math.round(avgWordScore)) : recencyScore));
    return makeContinuousInfo(coldScore, daysSince, {
      levelOverride: 'frozen',
      frozenDays,
      shortTextOverride: frozenDays > 0 ? `🧊 已冰封 ${frozenDays} 天` : '🧊 急需解冻',
      needsThaw: true
    });
  }

  if (daysSinceRaw >= 6 || coolOrFrozenRatio >= 0.5) {
    const coolDays = daysSince !== null ? daysSince : 6;
    const coolScore = Math.max(24, Math.min(41, blendedScore));
    return makeContinuousInfo(coolScore, daysSince, {
      levelOverride: 'cool',
      shortTextOverride: coolDays > 0 ? `❄️ 渐凉 ${coolDays} 天` : '❄️ 记忆渐凉',
      needsThaw: false
    });
  }

  const warmScore = Math.max(42, Math.min(81, blendedScore));
  return makeContinuousInfo(warmScore, daysSince, {
    levelOverride: 'warm',
    shortTextOverride: warmScore >= 62 ? '☀️ 记忆尚温' : '🌤️ 柔和常温',
    needsThaw: false
  });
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
