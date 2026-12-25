export interface DailyStudyLog {
  studied: number;
  correct: number;
  wrong: number;
  nemesisCleared: number;
}

export type HeatmapLevel = 0 | 1 | 2 | 3 | 4;

export interface HeatmapCell {
  date: string;
  studied: number;
  correct: number;
  wrong: number;
  nemesisCleared: number;
  accuracy: number | null;
  level: HeatmapLevel;
  isToday: boolean;
  isFuture: boolean;
}

export interface HeatmapWeek {
  cells: HeatmapCell[];
  monthLabel: string;
}

export type AccuracyTrendDirection = 'up' | 'down' | 'flat' | 'none';

export interface StreakSummary {
  currentStreak: number;
  longestStreak: number;
  totalActiveDays: number;
  todayStudied: number;
  recentAccuracyTrend: {
    direction: AccuracyTrendDirection;
    delta: number;
    recentAvg: number | null;
    prevAvg: number | null;
  };
}

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function toNonNegInt(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return 0;
  return Math.floor(raw);
}

function parseDateKey(key: string): Date | null {
  const match = DATE_KEY_PATTERN.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

function normalizeToday(today?: Date | number | string): Date {
  if (typeof today === 'string') {
    const parsed = parseDateKey(today);
    if (parsed) return parsed;
  }
  const source = today === undefined ? new Date() : (today instanceof Date ? today : new Date(today));
  if (Number.isNaN(source.getTime())) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  return new Date(source.getFullYear(), source.getMonth(), source.getDate());
}

function addDaysLocal(base: Date, days: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
}

/** 用 UTC 整日序号求两个本地日历日之间的天数差，避免夏令时 23/25 小时偏差。 */
function dateKeyOrdinal(key: string): number | null {
  const match = DATE_KEY_PATTERN.exec(key);
  if (!match) return null;
  return Math.floor(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / MS_PER_DAY);
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** 严格按本地时区生成 YYYY-MM-DD，避免 toISOString() 在跨零点时发生 UTC 漂移。 */
export function localDateKey(date: Date | number = Date.now()): string {
  const d = date instanceof Date ? date : new Date(date);
  return `${String(d.getFullYear()).padStart(4, '0')}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function heatmapLevelOf(studied: number): HeatmapLevel {
  const n = toNonNegInt(studied);
  if (n <= 0) return 0;
  if (n <= 19) return 1;
  if (n <= 49) return 2;
  if (n <= 99) return 3;
  return 4;
}

/**
 * 构建周一(0)..周日(6)对齐的最近 N 周热力图网格（默认 14 周）。
 */
export function buildHeatmapGrid(
  log: Record<string, DailyStudyLog>,
  weeks = 14,
  today?: Date | number | string
): HeatmapWeek[] {
  const weekCount = Number.isFinite(weeks) && weeks >= 1 ? Math.floor(weeks) : 14;
  const todayDate = normalizeToday(today);
  const todayKey = localDateKey(todayDate);
  const mondayOffset = (todayDate.getDay() + 6) % 7;
  const currentWeekMonday = addDaysLocal(todayDate, -mondayOffset);
  const startMonday = addDaysLocal(currentWeekMonday, -(weekCount - 1) * 7);

  const grid: HeatmapWeek[] = [];
  for (let w = 0; w < weekCount; w += 1) {
    const cells: HeatmapCell[] = [];
    let monthLabel = '';
    let firstMonth = '';

    for (let d = 0; d < 7; d += 1) {
      const cellDate = addDaysLocal(startMonday, w * 7 + d);
      const dateKey = localDateKey(cellDate);
      if (d === 0) firstMonth = `${cellDate.getMonth() + 1}月`;
      if (!monthLabel && cellDate.getDate() === 1) {
        monthLabel = `${cellDate.getMonth() + 1}月`;
      }

      const raw = log[dateKey];
      const studied = toNonNegInt(raw?.studied);
      const correct = Math.min(toNonNegInt(raw?.correct), studied);
      const wrong = Math.min(toNonNegInt(raw?.wrong), Math.max(0, studied - correct));
      const nemesisCleared = Math.min(toNonNegInt(raw?.nemesisCleared), correct);

      cells.push({
        date: dateKey,
        studied,
        correct,
        wrong,
        nemesisCleared,
        accuracy: studied > 0 ? Math.round((correct / studied) * 100) : null,
        level: heatmapLevelOf(studied),
        isToday: dateKey === todayKey,
        isFuture: dateKey > todayKey
      });
    }

    if (!monthLabel && w === 0) monthLabel = firstMonth;
    grid.push({ cells, monthLabel });
  }

  return grid;
}

/**
 * 计算连续打卡天数、历史最长连续天数、总活跃天数与近期正确率趋势。
 */
export function computeStreak(
  log: Record<string, DailyStudyLog>,
  today?: Date | number | string
): StreakSummary {
  const todayDate = normalizeToday(today);
  const todayKey = localDateKey(todayDate);

  const activeEntries: Array<{ key: string; studied: number; accuracy: number }> = [];
  for (const [key, raw] of Object.entries(log)) {
    if (!parseDateKey(key) || key > todayKey) continue;
    const studied = toNonNegInt(raw?.studied);
    if (studied <= 0) continue;
    const correct = Math.min(toNonNegInt(raw?.correct), studied);
    activeEntries.push({
      key,
      studied,
      accuracy: (correct / studied) * 100
    });
  }

  activeEntries.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const activeMap = new Map(activeEntries.map((entry) => [entry.key, entry]));
  const totalActiveDays = activeEntries.length;
  const todayStudied = activeMap.get(todayKey)?.studied ?? 0;

  let currentStreak = 0;
  let cursor: Date | null = null;
  if (todayStudied > 0) {
    cursor = todayDate;
  } else {
    const yesterday = addDaysLocal(todayDate, -1);
    if (activeMap.has(localDateKey(yesterday))) {
      cursor = yesterday;
    }
  }
  while (cursor && activeMap.has(localDateKey(cursor))) {
    currentStreak += 1;
    cursor = addDaysLocal(cursor, -1);
  }

  let longestStreak = 0;
  let running = 0;
  let prevOrdinal: number | null = null;
  for (const entry of activeEntries) {
    const ord = dateKeyOrdinal(entry.key);
    if (ord === null) continue;
    if (prevOrdinal !== null && ord - prevOrdinal === 1) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) longestStreak = running;
    prevOrdinal = ord;
  }

  let direction: AccuracyTrendDirection = 'none';
  let delta = 0;
  let recentAvg: number | null = null;
  let prevAvg: number | null = null;

  if (totalActiveDays === 1) {
    recentAvg = Math.round(activeEntries[0].accuracy);
  } else if (totalActiveDays >= 2) {
    const accs = activeEntries.map((entry) => entry.accuracy);
    let recentSlice: number[];
    let prevSlice: number[];
    if (accs.length >= 14) {
      recentSlice = accs.slice(-7);
      prevSlice = accs.slice(-14, -7);
    } else {
      const split = Math.floor(accs.length / 2);
      prevSlice = accs.slice(0, split);
      recentSlice = accs.slice(split);
    }
    if (recentSlice.length >= 1 && prevSlice.length >= 1) {
      const recentRaw = mean(recentSlice);
      const prevRaw = mean(prevSlice);
      recentAvg = Math.round(recentRaw);
      prevAvg = Math.round(prevRaw);
      delta = Math.round(recentRaw - prevRaw);
      if (delta >= 3) direction = 'up';
      else if (delta <= -3) direction = 'down';
      else direction = 'flat';
    }
  }

  return {
    currentStreak,
    longestStreak,
    totalActiveDays,
    todayStudied,
    recentAccuracyTrend: {
      direction,
      delta,
      recentAvg,
      prevAvg
    }
  };
}
