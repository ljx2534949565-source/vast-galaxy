import type { WordItem } from '@/utils/quiz';
import { paceRank, rankIndex } from '@/utils/pace';
import { LESSONS_PER_UNIT, type ScopeCell } from '@/utils/scopes';

export const STAR_MAP_WIDTH = 1600;
export const STAR_MAP_HEIGHT = 1200;

export type StarStatus = 'unstarted' | 'learning' | 'done';
export type StarTier = 'dust' | 'glimmer' | 'blue' | 'purple' | 'supernova';

export interface StarNode {
  lessonId: number;
  unitId: number;
  lessonInUnit: number;
  key: string;
  name: string;
  shortLabel: string;
  x: number;
  y: number;
  total: number;
  learned: number;
  left: number;
  progressRatio: number;
  status: StarStatus;
  bestAvg: number | null;
  rank: { title: string; dot: string; bg: string; fg: string } | null;
  starTier: StarTier;
  color: string;
  glowColor: string;
  mistakeCount: number;
}

export interface ConstellationLink {
  id: string;
  unitId: number;
  fromId: number;
  toId: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  lit: boolean;
  interUnit?: boolean;
}

export interface UnitCluster {
  unitId: number;
  label: string;
  cx: number;
  cy: number;
  litCount: number;
  totalCount: number;
  supernovaCount: number;
}

export interface StarMapSummary {
  litCount: number;
  learningCount: number;
  totalCount: number;
  supernovaCount: number;
  overallPercent: number;
}

export interface StarMapData {
  width: number;
  height: number;
  nodes: StarNode[];
  links: ConstellationLink[];
  clusters: UnitCluster[];
  summary: StarMapSummary;
}

const TIER_COLORS: Readonly<Record<StarTier, { color: string; glowColor: string }>> = {
  dust: {
    color: '#64748B',
    glowColor: 'rgba(148, 163, 184, 0.18)'
  },
  glimmer: {
    color: '#7DD3FC',
    glowColor: 'rgba(125, 211, 252, 0.42)'
  },
  blue: {
    color: '#60A5FA',
    glowColor: 'rgba(96, 165, 250, 0.58)'
  },
  purple: {
    color: '#C084FC',
    glowColor: 'rgba(192, 132, 252, 0.68)'
  },
  supernova: {
    color: '#FFD4E5',
    glowColor: 'rgba(255, 138, 178, 0.85)'
  }
};

/**
 * 10 个 Unit 的确定性螺旋星河锚点（1600×1200 画布，四周预留 >= 210 边距）。
 * 从左下外旋臂顺时针盘旋至画布中央星核，相邻簇间距约 329–370px。
 */
const UNIT_ANCHORS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 260, y: 860 },  // Unit 1
  { x: 250, y: 490 },  // Unit 2
  { x: 460, y: 235 },  // Unit 3
  { x: 820, y: 200 },  // Unit 4
  { x: 1185, y: 255 }, // Unit 5
  { x: 1360, y: 540 }, // Unit 6
  { x: 1285, y: 860 }, // Unit 7
  { x: 960, y: 985 },  // Unit 8
  { x: 635, y: 875 },  // Unit 9
  { x: 795, y: 580 }   // Unit 10（星河核心）
];

/** 每个 Unit 内部 4 颗星的独特星座折线偏移模板（相对 Unit 锚点，偏移严格在 ±85 × ±70 内）。 */
const CONSTELLATION_OFFSETS: ReadonlyArray<ReadonlyArray<{ dx: number; dy: number }>> = [
  // Unit 1: 浅勺弧
  [{ dx: -68, dy: 42 }, { dx: -20, dy: 12 }, { dx: 24, dy: -22 }, { dx: 68, dy: -46 }],
  // Unit 2: W 型轻折
  [{ dx: -64, dy: -36 }, { dx: -20, dy: 34 }, { dx: 24, dy: -24 }, { dx: 66, dy: 28 }],
  // Unit 3: 拱桥
  [{ dx: -72, dy: 36 }, { dx: -26, dy: -28 }, { dx: 28, dy: -34 }, { dx: 70, dy: 26 }],
  // Unit 4: 天鹅折线
  [{ dx: -76, dy: -10 }, { dx: -22, dy: 22 }, { dx: 28, dy: -30 }, { dx: 78, dy: -6 }],
  // Unit 5: 阶梯折线
  [{ dx: -66, dy: -44 }, { dx: -18, dy: -10 }, { dx: 18, dy: 28 }, { dx: 68, dy: 44 }],
  // Unit 6: 猎户腰带加肩星
  [{ dx: -52, dy: -52 }, { dx: -18, dy: -4 }, { dx: 20, dy: 22 }, { dx: 58, dy: 52 }],
  // Unit 7: 飞翼折线
  [{ dx: -68, dy: 34 }, { dx: -22, dy: -18 }, { dx: 26, dy: 14 }, { dx: 70, dy: -40 }],
  // Unit 8: 半冠
  [{ dx: -72, dy: -20 }, { dx: -26, dy: 34 }, { dx: 28, dy: 32 }, { dx: 72, dy: -24 }],
  // Unit 9: 棱角 Z 折
  [{ dx: -64, dy: -42 }, { dx: 16, dy: -22 }, { dx: -18, dy: 24 }, { dx: 66, dy: 40 }],
  // Unit 10: 核心星冕
  [{ dx: -78, dy: 18 }, { dx: -24, dy: -38 }, { dx: 32, dy: -22 }, { dx: 76, dy: 30 }]
];

/** 通过 paceRank 的典型秒数采样构建称号 → 视觉配色反查表，避免与 pace.ts 重复硬编码颜色。 */
const RANK_STYLE_MAP: ReadonlyMap<string, { bg: string; fg: string; dot: string }> = (() => {
  const map = new Map<string, { bg: string; fg: string; dot: string }>();
  const samples = [1.0, 2.05, 2.2, 2.4, 2.6, 2.8, 3.0, 3.2, 3.4, 3.6, 3.8, 4.0, 4.2, 4.4, 4.6, 5.0];
  for (const seconds of samples) {
    const info = paceRank(seconds);
    if (info.title && !map.has(info.title)) {
      map.set(info.title, { bg: info.bg, fg: info.fg, dot: info.dot });
    }
  }
  return map;
})();

function enrichRank(
  cellRank: { title: string; dot: string } | null,
  bestAvg: number | null
): { title: string; dot: string; bg: string; fg: string } | null {
  if (!cellRank || !cellRank.title) return null;
  if (bestAvg !== null && Number.isFinite(bestAvg) && bestAvg > 0) {
    const exact = paceRank(bestAvg);
    if (exact.title === cellRank.title) {
      return {
        title: cellRank.title,
        dot: cellRank.dot || exact.dot,
        bg: exact.bg,
        fg: exact.fg
      };
    }
  }
  const hit = RANK_STYLE_MAP.get(cellRank.title);
  if (hit) {
    return {
      title: cellRank.title,
      dot: cellRank.dot || hit.dot,
      bg: hit.bg,
      fg: hit.fg
    };
  }
  return {
    title: cellRank.title,
    dot: cellRank.dot,
    bg: cellRank.dot,
    fg: '#FFFFFF'
  };
}

export function resolveStarTier(status: StarStatus, rankTitle: string | null): StarTier {
  if (status === 'unstarted') return 'dust';
  if (status === 'learning') return 'glimmer';
  if (rankTitle) {
    const idx = rankIndex(rankTitle);
    if (idx >= 0 && idx <= 9) return 'supernova';
    if (idx >= 10 && idx <= 12) return 'purple';
  }
  return 'blue';
}

function getStarCoords(unitId: number, lessonInUnit: number): { x: number; y: number } {
  const anchorIdx = Math.max(0, Math.min(UNIT_ANCHORS.length - 1, unitId - 1));
  const anchor = UNIT_ANCHORS[anchorIdx];
  const pattern = CONSTELLATION_OFFSETS[anchorIdx];
  const offsetIdx = Math.max(0, Math.min(pattern.length - 1, lessonInUnit - 1));
  const offset = pattern[offsetIdx];
  return {
    x: anchor.x + offset.dx,
    y: anchor.y + offset.dy
  };
}

export function buildStarMap(input: {
  lessonBoard: ScopeCell[];
  allWords: WordItem[];
  wrongCounts?: Record<string, number>;
  mistakeIds?: Set<number>;
}): StarMapData {
  const { lessonBoard, allWords, wrongCounts, mistakeIds } = input;

  // 统计每课的错词数（属于 mistakeIds 或 wrongCounts[id] > 0 的词去重计数）
  const mistakeCountByLesson = new Map<number, number>();
  if (allWords.length > 0 && (mistakeIds?.size || (wrongCounts && Object.keys(wrongCounts).length > 0))) {
    for (const word of allWords) {
      const lessonId = word.lesson ?? 0;
      if (lessonId <= 0) continue;
      const inMistakes = mistakeIds?.has(word.id) === true;
      const wrongCount = wrongCounts ? (wrongCounts[String(word.id)] ?? 0) : 0;
      if (inMistakes || wrongCount > 0) {
        mistakeCountByLesson.set(lessonId, (mistakeCountByLesson.get(lessonId) ?? 0) + 1);
      }
    }
  }

  const sortedBoard = [...lessonBoard].sort((a, b) => a.id - b.id);
  const nodes: StarNode[] = sortedBoard.map((cell) => {
    const lessonId = cell.id;
    const unitId = Math.ceil(lessonId / LESSONS_PER_UNIT);
    const lessonInUnit = ((lessonId - 1) % LESSONS_PER_UNIT) + 1;
    const { x, y } = getStarCoords(unitId, lessonInUnit);

    const total = Math.max(0, cell.total);
    const left = Math.max(0, Math.min(total, cell.left));
    const learned = Math.max(0, total - left);
    const progressRatio = total > 0 ? Math.min(1, Math.max(0, learned / total)) : 0;

    const status: StarStatus =
      cell.done || cell.inherited ? 'done' : learned > 0 ? 'learning' : 'unstarted';
    const bestAvg = cell.best !== null && Number.isFinite(cell.best) ? cell.best : null;
    const rank = enrichRank(cell.rank, bestAvg);
    const starTier = resolveStarTier(status, rank ? rank.title : null);
    const palette = TIER_COLORS[starTier];

    return {
      lessonId,
      unitId,
      lessonInUnit,
      key: cell.key,
      name: `Unit ${unitId} · Lesson ${lessonInUnit}`,
      shortLabel: cell.label || String(lessonId),
      x,
      y,
      total,
      learned,
      left,
      progressRatio,
      status,
      bestAvg,
      rank,
      starTier,
      color: palette.color,
      glowColor: palette.glowColor,
      mistakeCount: mistakeCountByLesson.get(lessonId) ?? 0
    };
  });

  // 按 Unit 分组生成组内星座连线与相邻 Unit 桥接线
  const nodesByUnit = new Map<number, StarNode[]>();
  for (const node of nodes) {
    const list = nodesByUnit.get(node.unitId);
    if (list) list.push(node);
    else nodesByUnit.set(node.unitId, [node]);
  }

  const unitIds = [...nodesByUnit.keys()].sort((a, b) => a - b);
  const links: ConstellationLink[] = [];
  const clusters: UnitCluster[] = [];

  for (let uIdx = 0; uIdx < unitIds.length; uIdx += 1) {
    const unitId = unitIds[uIdx];
    const group = nodesByUnit.get(unitId)!;

    let sumX = 0;
    let sumY = 0;
    let litCount = 0;
    let supernovaCount = 0;

    for (const node of group) {
      sumX += node.x;
      sumY += node.y;
      if (node.status === 'done') litCount += 1;
      if (node.starTier === 'supernova') supernovaCount += 1;
    }

    clusters.push({
      unitId,
      label: `Unit ${unitId}`,
      cx: Math.round(sumX / group.length),
      cy: Math.round(sumY / group.length),
      litCount,
      totalCount: group.length,
      supernovaCount
    });

    for (let i = 0; i < group.length - 1; i += 1) {
      const from = group[i];
      const to = group[i + 1];
      links.push({
        id: `u${unitId}-${from.lessonId}-${to.lessonId}`,
        unitId,
        fromId: from.lessonId,
        toId: to.lessonId,
        x1: from.x,
        y1: from.y,
        x2: to.x,
        y2: to.y,
        lit: from.status === 'done' && to.status === 'done'
      });
    }

    if (uIdx < unitIds.length - 1) {
      const nextUnitId = unitIds[uIdx + 1];
      const nextGroup = nodesByUnit.get(nextUnitId)!;
      const from = group[group.length - 1];
      const to = nextGroup[0];
      links.push({
        id: `bridge-${from.lessonId}-${to.lessonId}`,
        unitId,
        fromId: from.lessonId,
        toId: to.lessonId,
        x1: from.x,
        y1: from.y,
        x2: to.x,
        y2: to.y,
        lit: from.status === 'done' && to.status === 'done',
        interUnit: true
      });
    }
  }

  let litCount = 0;
  let learningCount = 0;
  let supernovaCount = 0;
  for (const node of nodes) {
    if (node.status === 'done') litCount += 1;
    else if (node.status === 'learning') learningCount += 1;
    if (node.starTier === 'supernova') supernovaCount += 1;
  }

  const totalCount = nodes.length;
  const overallPercent = totalCount > 0 ? Math.round((litCount / totalCount) * 100) : 0;

  return {
    width: STAR_MAP_WIDTH,
    height: STAR_MAP_HEIGHT,
    nodes,
    links,
    clusters,
    summary: {
      litCount,
      learningCount,
      totalCount,
      supernovaCount,
      overallPercent
    }
  };
}
