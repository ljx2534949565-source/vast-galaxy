import type { WordItem } from './quiz';

export interface DailyStudyLog {
  studied: number;
  correct: number;
  wrong: number;
  nemesisCleared: number;
  maxCombo?: number;
  wrongWords?: Record<string, number>;
}

export interface DailyReportWorstWord {
  word: WordItem;
  wrongCount: number;
}

export interface DailyReport {
  date: string;
  dateLabel: string;
  studied: number;
  correct: number;
  wrong: number;
  accuracy: number | null;
  maxCombo: number;
  nemesisCleared: number;
  currentStreak: number;
  worstWords: DailyReportWorstWord[];
  summary: string;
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

function buildDailySummary(report: Omit<DailyReport, 'summary'>): string {
  if (report.studied <= 0) {
    return '今天还没有开背，哪怕先过 10 个词，也能把节奏接起来。';
  }
  const acc = report.accuracy ?? 0;
  if (report.nemesisCleared > 0 && acc >= 85) {
    return `状态拉满！正确率 ${acc}%，还亲手斩杀了 ${report.nemesisCleared} 个宿敌词。`;
  }
  if (report.maxCombo >= 10) {
    return `手感火热，最高连对 ${report.maxCombo} 题，继续保持考场专注力！`;
  }
  if (acc >= 90) {
    return `稳得惊人！今日正确率高达 ${acc}%，基础越打越牢。`;
  }
  if (acc >= 75) {
    return `稳扎稳打完成了 ${report.studied} 词，明天把今日错词再过一遍更扎实。`;
  }
  return `今天成功排雷 ${report.wrong} 个薄弱词，现在暴露的问题都是考场白捡的分。`;
}

/**
 * 构建指定日期的每日战报数据，用于弹窗卡片展示与文本分享。
 */
export function buildDailyReport(
  log: Record<string, DailyStudyLog>,
  todayKey: string,
  lookup?: (id: number) => WordItem | undefined
): DailyReport {
  const parsedDate = parseDateKey(todayKey);
  const dateLabel = parsedDate
    ? `${parsedDate.getMonth() + 1}月${parsedDate.getDate()}日`
    : todayKey;

  const raw = log[todayKey];
  const studied = toNonNegInt(raw?.studied);
  const correct = Math.min(toNonNegInt(raw?.correct), studied);
  const wrong = Math.min(toNonNegInt(raw?.wrong), Math.max(0, studied - correct));
  const nemesisCleared = Math.min(toNonNegInt(raw?.nemesisCleared), correct);
  const maxCombo = Math.min(toNonNegInt(raw?.maxCombo), correct);
  const accuracy = studied > 0 ? Math.round((correct / studied) * 100) : null;
  const currentStreak = computeStreak(log, todayKey).currentStreak;

  const worstWords: DailyReportWorstWord[] = [];
  if (lookup && raw?.wrongWords && typeof raw.wrongWords === 'object' && !Array.isArray(raw.wrongWords)) {
    for (const [idKey, countRaw] of Object.entries(raw.wrongWords)) {
      if (!/^[1-9]\d*$/.test(idKey)) continue;
      if (typeof countRaw !== 'number' || !Number.isInteger(countRaw) || countRaw <= 0) continue;
      const word = lookup(Number(idKey));
      if (!word) continue;
      worstWords.push({ word, wrongCount: countRaw });
    }
    worstWords.sort((a, b) => (b.wrongCount - a.wrongCount) || (a.word.id - b.word.id));
  }
  const topWorst = worstWords.slice(0, 3);

  const partial: Omit<DailyReport, 'summary'> = {
    date: todayKey,
    dateLabel,
    studied,
    correct,
    wrong,
    accuracy,
    maxCombo,
    nemesisCleared,
    currentStreak,
    worstWords: topWorst
  };

  return {
    ...partial,
    summary: buildDailySummary(partial)
  };
}

/**
 * 将每日战报格式化为便于复制/打卡分享的纯文本。
 */
export function formatDailyReportText(report: DailyReport, daysLeft: number): string {
  const safeDays = Number.isFinite(daysLeft) ? Math.max(0, Math.floor(daysLeft)) : 0;
  const accText = report.accuracy === null ? '--' : `${report.accuracy}%`;
  const lines: string[] = [
    `【考研背单词战报 · ${report.dateLabel}】`,
    `距考研还有 ${safeDays} 天 | 连续打卡 ${report.currentStreak} 天`,
    `今日刷词：${report.studied}（对 ${report.correct} / 错 ${report.wrong}，正确率 ${accText}）`,
    `最高连对：${report.maxCombo} | 斩杀宿敌：${report.nemesisCleared}`
  ];

  if (report.worstWords.length > 0) {
    lines.push('今日最坑词：');
    for (const item of report.worstWords) {
      lines.push(`- ${item.word.word}（错 ${item.wrongCount} 次）${item.word.meaning}`);
    }
  }

  lines.push(report.summary);
  return lines.join('\n');
}
