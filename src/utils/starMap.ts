import type { WordItem } from '@/utils/quiz';
import { paceRank, rankIndex } from '@/utils/pace';
import { LESSONS_PER_UNIT, type ScopeCell } from '@/utils/scopes';
import {
  computeLessonTemperature,
  computeUnitTemperature,
  type MemoryProgressLike,
  type MemoryTempInfo
} from '@/utils/memoryTemp';

export const STAR_MAP_WIDTH = 2400;
export const STAR_MAP_HEIGHT = 1600;
export const STAR_MAP_DEFAULT_MARGIN = 120;
export const STAR_MAP_TOP_MARGIN = 150;

export type StarStatus = 'unstarted' | 'learning' | 'done';
export type StarTier = 'dust' | 'glimmer' | 'blue' | 'purple' | 'supernova';

export interface UnitDomainMeta {
  unitId: number;
  /** 星域中文短名，例如「启明星域」 */
  name: string;
  /** 完整星域标题，例如「Unit 1 · 启明星域」 */
  domainName: string;
  /** 简短诗意副标题 */
  subtitle: string;
  /** 主星云光雾颜色（静态 radial-gradient 用） */
  nebulaColor: string;
  /** 次级星云光雾颜色 */
  nebulaSecondary: string;
  /** 星域主题强调色 */
  accentColor: string;
  /** 星域中心锚点坐标（2400×1600 画布） */
  anchor: { x: number; y: number };
}

export interface StarNode {
  lessonId: number;
  unitId: number;
  lessonInUnit: number;
  key: string;
  name: string;
  shortLabel: string;
  domainName: string;
  x: number;
  y: number;
  /** 星球可视化半径（px），对应直径 62–78px，方便手指精准点击 */
  radius: number;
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
  accentColor: string;
  nebulaColor: string;
  mistakeCount: number;
  /** 记忆温度信息（🔥 炽热 / ☀️ 温热 / ❄️ 渐凉 / 🧊 冰封 / 未点亮） */
  temp: MemoryTempInfo;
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
  /** 二次/三次贝塞尔曲线控制点 */
  cx: number;
  cy: number;
  /** 平滑弧形 SVG path 字符串 */
  pathD: string;
  lit: boolean;
  interUnit?: boolean;
  accentColor: string;
}

export interface UnitCluster {
  unitId: number;
  label: string;
  shortDomain: string;
  domainName: string;
  subtitle: string;
  nebulaColor: string;
  nebulaSecondary: string;
  accentColor: string;
  cx: number;
  cy: number;
  litCount: number;
  totalCount: number;
  supernovaCount: number;
  frozenCount: number;
  burningCount: number;
  learnedWords: number;
  totalWords: number;
  progressRatio: number;
  mistakeCount: number;
  temp: MemoryTempInfo;
  lessons: StarNode[];
}

export interface StarfieldDot {
  id: number;
  x: number;
  y: number;
  r: number;
  opacity: number;
  color: string;
  layer: 1 | 2 | 3;
  twinkle: boolean;
  delay: number;
}

export interface StarMapSummary {
  litCount: number;
  learningCount: number;
  totalCount: number;
  supernovaCount: number;
  frozenCount: number;
  burningCount: number;
  learnedWords: number;
  totalWords: number;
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

const TIER_COLORS: Readonly<Record<StarTier, { color: string; glowColor: string; radius: number }>> = {
  dust: {
    color: '#7B8CA8',
    glowColor: 'rgba(148, 175, 224, 0.22)',
    radius: 31
  },
  glimmer: {
    color: '#7DD3FC',
    glowColor: 'rgba(125, 211, 252, 0.48)',
    radius: 33
  },
  blue: {
    color: '#60A5FA',
    glowColor: 'rgba(96, 165, 250, 0.62)',
    radius: 35
  },
  purple: {
    color: '#C084FC',
    glowColor: 'rgba(192, 132, 252, 0.72)',
    radius: 37
  },
  supernova: {
    color: '#FFD4E5',
    glowColor: 'rgba(255, 138, 178, 0.88)',
    radius: 39
  }
};

/**
 * 10 大专属命名星域（2400×1600 宽广深空画卷）。
 * 相邻星域中心间距约 470–560px，边缘预留充裕空间以容纳星云光晕与星域名牌。
 */
export const UNIT_DOMAINS: ReadonlyArray<UnitDomainMeta> = [
  {
    unitId: 1,
    name: '启明星域',
    domainName: 'Unit 1 · 启明星域',
    subtitle: '破晓微光，旅程初启',
    nebulaColor: 'rgba(72, 184, 255, 0.30)',
    nebulaSecondary: 'rgba(255, 204, 128, 0.14)',
    accentColor: '#67C8FF',
    anchor: { x: 355, y: 1185 }
  },
  {
    unitId: 2,
    name: '弦月星湾',
    domainName: 'Unit 2 · 弦月星湾',
    subtitle: '静谧银波，弯月映潮',
    nebulaColor: 'rgba(116, 160, 255, 0.30)',
    nebulaSecondary: 'rgba(126, 232, 236, 0.15)',
    accentColor: '#8FB8FF',
    anchor: { x: 335, y: 695 }
  },
  {
    unitId: 3,
    name: '极光走廊',
    domainName: 'Unit 3 · 极光走廊',
    subtitle: '流光碧幕，横贯苍宇',
    nebulaColor: 'rgba(56, 224, 192, 0.28)',
    nebulaSecondary: 'rgba(92, 172, 255, 0.16)',
    accentColor: '#5EEAD4',
    anchor: { x: 610, y: 345 }
  },
  {
    unitId: 4,
    name: '蓝巨星海',
    domainName: 'Unit 4 · 蓝巨星海',
    subtitle: '炽烈苍蓝，万星沸腾',
    nebulaColor: 'rgba(58, 128, 255, 0.34)',
    nebulaSecondary: 'rgba(130, 196, 255, 0.18)',
    accentColor: '#60A5FA',
    anchor: { x: 1100, y: 300 }
  },
  {
    unitId: 5,
    name: '紫微星环',
    domainName: 'Unit 5 · 紫微星环',
    subtitle: '紫气东来，天枢流转',
    nebulaColor: 'rgba(168, 104, 255, 0.32)',
    nebulaSecondary: 'rgba(232, 134, 255, 0.16)',
    accentColor: '#C084FC',
    anchor: { x: 1615, y: 335 }
  },
  {
    unitId: 6,
    name: '苍穹裂谷',
    domainName: 'Unit 6 · 苍穹裂谷',
    subtitle: '星尘断层，深邃浩渺',
    nebulaColor: 'rgba(118, 108, 255, 0.30)',
    nebulaSecondary: 'rgba(72, 196, 240, 0.18)',
    accentColor: '#9D9BFF',
    anchor: { x: 2045, y: 545 }
  },
  {
    unitId: 7,
    name: '琥珀星云',
    domainName: 'Unit 7 · 琥珀星云',
    subtitle: '流金暖雾，余烬璀璨',
    nebulaColor: 'rgba(255, 168, 72, 0.28)',
    nebulaSecondary: 'rgba(255, 118, 138, 0.16)',
    accentColor: '#FBBF6A',
    anchor: { x: 2040, y: 1055 }
  },
  {
    unitId: 8,
    name: '织女渡口',
    domainName: 'Unit 8 · 织女渡口',
    subtitle: '鹊桥云霞，粉星摇曳',
    nebulaColor: 'rgba(255, 122, 186, 0.30)',
    nebulaSecondary: 'rgba(182, 132, 255, 0.16)',
    accentColor: '#F48FB1',
    anchor: { x: 1675, y: 1280 }
  },
  {
    unitId: 9,
    name: '银心漩涡',
    domainName: 'Unit 9 · 银心漩涡',
    subtitle: '群星汇流，重力诗篇',
    nebulaColor: 'rgba(104, 212, 255, 0.32)',
    nebulaSecondary: 'rgba(255, 224, 152, 0.18)',
    accentColor: '#93D5FF',
    anchor: { x: 1120, y: 1265 }
  },
  {
    unitId: 10,
    name: '终焉星云',
    domainName: 'Unit 10 · 终焉星云',
    subtitle: '超新星核，万丈光芒',
    nebulaColor: 'rgba(255, 126, 164, 0.36)',
    nebulaSecondary: 'rgba(255, 212, 116, 0.24)',
    accentColor: '#FFD19A',
    anchor: { x: 1215, y: 785 }
  }
];

/** 每个星域内 4 颗大天体的舒展偏移模板（保证任意两颗星距离 >= 112px，标签绝不碰撞） */
const CONSTELLATION_OFFSETS: ReadonlyArray<ReadonlyArray<{ dx: number; dy: number }>> = [
  // Unit 1: 启明星弧
  [{ dx: -158, dy: 70 }, { dx: -52, dy: -26 }, { dx: 56, dy: -74 }, { dx: 158, dy: 22 }],
  // Unit 2: 弦月波纹
  [{ dx: -154, dy: -56 }, { dx: -50, dy: 58 }, { dx: 54, dy: -52 }, { dx: 154, dy: 52 }],
  // Unit 3: 极光拱桥
  [{ dx: -162, dy: 56 }, { dx: -58, dy: -54 }, { dx: 60, dy: -60 }, { dx: 162, dy: 48 }],
  // Unit 4: 蓝巨天鹅
  [{ dx: -164, dy: -16 }, { dx: -54, dy: 68 }, { dx: 60, dy: -56 }, { dx: 164, dy: 2 }],
  // Unit 5: 紫微天阶
  [{ dx: -154, dy: -72 }, { dx: -48, dy: -12 }, { dx: 52, dy: 46 }, { dx: 158, dy: 82 }],
  // Unit 6: 苍穹裂谷
  [{ dx: -152, dy: -78 }, { dx: -48, dy: 12 }, { dx: 56, dy: -24 }, { dx: 156, dy: 74 }],
  // Unit 7: 琥珀飞翼
  [{ dx: -158, dy: 58 }, { dx: -54, dy: -46 }, { dx: 56, dy: 30 }, { dx: 158, dy: -64 }],
  // Unit 8: 织女半冠
  [{ dx: -160, dy: -32 }, { dx: -54, dy: 64 }, { dx: 58, dy: 56 }, { dx: 160, dy: -38 }],
  // Unit 9: 银心棱折
  [{ dx: -156, dy: -60 }, { dx: -38, dy: 34 }, { dx: 46, dy: -52 }, { dx: 160, dy: 56 }],
  // Unit 10: 终焉星冕
  [{ dx: -170, dy: 28 }, { dx: -58, dy: -76 }, { dx: 62, dy: -46 }, { dx: 168, dy: 48 }]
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

function getDomainMeta(unitId: number): UnitDomainMeta {
  const idx = Math.max(0, Math.min(UNIT_DOMAINS.length - 1, unitId - 1));
  return UNIT_DOMAINS[idx];
}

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
  const meta = getDomainMeta(unitId);
  const patternIdx = Math.max(0, Math.min(CONSTELLATION_OFFSETS.length - 1, unitId - 1));
  const pattern = CONSTELLATION_OFFSETS[patternIdx];
  const offsetIdx = Math.max(0, Math.min(pattern.length - 1, lessonInUnit - 1));
  const offset = pattern[offsetIdx];
  return {
    x: meta.anchor.x + offset.dx,
    y: meta.anchor.y + offset.dy
  };
}

function buildCurvedPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seedIdx: number,
  interUnit: boolean
): { cx: number; cy: number; pathD: string } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;
  const sign = seedIdx % 2 === 0 ? 1 : -1;

  if (interUnit) {
    // 跨星域长星轨采用优雅的三次贝塞尔 S 弧线
    const amp = Math.min(110, Math.max(46, dist * 0.19));
    const c1x = Number((x1 + dx * 0.34 + nx * amp * sign).toFixed(1));
    const c1y = Number((y1 + dy * 0.34 + ny * amp * sign).toFixed(1));
    const c2x = Number((x1 + dx * 0.68 - nx * amp * sign * 0.72).toFixed(1));
    const c2y = Number((y1 + dy * 0.68 - ny * amp * sign * 0.72).toFixed(1));
    const cx = Number(((c1x + c2x) / 2).toFixed(1));
    const cy = Number(((c1y + c2y) / 2).toFixed(1));
    return {
      cx,
      cy,
      pathD: `M ${x1} ${y1} C ${c1x} ${c1y} ${c2x} ${c2y} ${x2} ${y2}`
    };
  }

  // 星域内采用柔美二次贝塞尔弧线
  const amp = Math.min(36, Math.max(18, dist * 0.18));
  const cx = Number(((x1 + x2) / 2 + nx * amp * sign).toFixed(1));
  const cy = Number(((y1 + y2) / 2 + ny * amp * sign).toFixed(1));
  return {
    cx,
    cy,
    pathD: `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`
  };
}

/**
 * 确定性三层繁星背景数组（零随机抖动、零模糊滤镜开销）。
 * layer 1: 远景细尘星；layer 2: 中景星点；layer 3: 近景闪烁亮星。
 */
export function buildStarfield(
  width = STAR_MAP_WIDTH,
  height = STAR_MAP_HEIGHT
): StarfieldDot[] {
  let seed = 20261227;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const dots: StarfieldDot[] = [];
  const coolTints = ['#E8F1FF', '#CFE2FF', '#FFF3DC', '#D8CCFF', '#C4F5F0'];
  const layerConfig: ReadonlyArray<{ layer: 1 | 2 | 3; count: number; rMin: number; rMax: number; oMin: number; oMax: number; twinkleEvery: number }> = [
    { layer: 1, count: 140, rMin: 0.9, rMax: 1.5, oMin: 0.16, oMax: 0.42, twinkleEvery: 0 },
    { layer: 2, count: 72, rMin: 1.6, rMax: 2.5, oMin: 0.34, oMax: 0.68, twinkleEvery: 5 },
    { layer: 3, count: 28, rMin: 2.6, rMax: 3.8, oMin: 0.56, oMax: 0.92, twinkleEvery: 2 }
  ];

  let id = 0;
  for (const cfg of layerConfig) {
    for (let i = 0; i < cfg.count; i += 1) {
      const r = Number((cfg.rMin + rand() * (cfg.rMax - cfg.rMin)).toFixed(2));
      const opacity = Number((cfg.oMin + rand() * (cfg.oMax - cfg.oMin)).toFixed(2));
      const x = Number((rand() * width).toFixed(1));
      const y = Number((rand() * height).toFixed(1));
      const color = coolTints[Math.floor(rand() * coolTints.length)];
      const twinkle = cfg.twinkleEvery > 0 && i % cfg.twinkleEvery === 0;
      const delay = Number((rand() * 5.2).toFixed(2));
      dots.push({ id, x, y, r, opacity, color, layer: cfg.layer, twinkle, delay });
      id += 1;
    }
  }
  return dots;
}

export function buildStarMap(input: {
  lessonBoard: ScopeCell[];
  allWords: WordItem[];
  wrongCounts?: Record<string, number>;
  mistakeIds?: Set<number>;
  progress?: Record<string, MemoryProgressLike | undefined>;
  scopeTimes?: Record<string, { at?: number } | undefined>;
  now?: number;
}): StarMapData {
  const {
    lessonBoard,
    allWords,
    wrongCounts,
    mistakeIds,
    progress = {},
    scopeTimes = {},
    now = Date.now()
  } = input;

  // 按课与按 Unit 索引词列表 & 统计错词数（属于 mistakeIds 或 wrongCounts[id] > 0 的词去重计数）
  const mistakeCountByLesson = new Map<number, number>();
  const wordsByLesson = new Map<number, Array<{ id: number }>>();
  const wordsByUnit = new Map<number, Array<{ id: number }>>();

  for (const word of allWords) {
    const lessonId = word.lesson ?? 0;
    const unitId = word.unit ?? (lessonId > 0 ? Math.ceil(lessonId / LESSONS_PER_UNIT) : 0);
    if (lessonId > 0) {
      const lList = wordsByLesson.get(lessonId);
      if (lList) lList.push({ id: word.id });
      else wordsByLesson.set(lessonId, [{ id: word.id }]);

      const inMistakes = mistakeIds?.has(word.id) === true;
      const wrongCount = wrongCounts ? (wrongCounts[String(word.id)] ?? 0) : 0;
      if (inMistakes || wrongCount > 0) {
        mistakeCountByLesson.set(lessonId, (mistakeCountByLesson.get(lessonId) ?? 0) + 1);
      }
    }
    if (unitId > 0) {
      const uList = wordsByUnit.get(unitId);
      if (uList) uList.push({ id: word.id });
      else wordsByUnit.set(unitId, [{ id: word.id }]);
    }
  }

  const sortedBoard = [...lessonBoard].sort((a, b) => a.id - b.id);
  const nodes: StarNode[] = sortedBoard.map((cell) => {
    const lessonId = cell.id;
    const unitId = Math.ceil(lessonId / LESSONS_PER_UNIT);
    const lessonInUnit = ((lessonId - 1) % LESSONS_PER_UNIT) + 1;
    const { x, y } = getStarCoords(unitId, lessonInUnit);
    const domain = getDomainMeta(unitId);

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

    const lessonWords = wordsByLesson.get(lessonId) ?? [];
    const lessonTimeAt = scopeTimes[cell.key]?.at;
    const temp = computeLessonTemperature(lessonWords, progress, {
      lessonTimeAt,
      wrongCounts,
      now
    });

    return {
      lessonId,
      unitId,
      lessonInUnit,
      key: cell.key,
      name: `${domain.domainName} · L${String(lessonId).padStart(2, '0')}`,
      shortLabel: cell.label || String(lessonId),
      domainName: domain.domainName,
      x,
      y,
      radius: palette.radius,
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
      accentColor: domain.accentColor,
      nebulaColor: domain.nebulaColor,
      mistakeCount: mistakeCountByLesson.get(lessonId) ?? 0,
      temp
    };
  });

  // 按 Unit 分组生成星域簇与贝塞尔弧形星轨连线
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
    const domain = getDomainMeta(unitId);

    let sumX = 0;
    let sumY = 0;
    let litCount = 0;
    let supernovaCount = 0;
    let frozenCount = 0;
    let burningCount = 0;
    let learnedWords = 0;
    let totalWords = 0;
    let mistakeCount = 0;

    for (const node of group) {
      sumX += node.x;
      sumY += node.y;
      if (node.status === 'done') litCount += 1;
      if (node.starTier === 'supernova') supernovaCount += 1;
      if (node.temp.level === 'frozen' || node.temp.needsThaw) frozenCount += 1;
      if (node.temp.level === 'burning') burningCount += 1;
      learnedWords += node.learned;
      totalWords += node.total;
      mistakeCount += node.mistakeCount;
    }

    const unitWords = wordsByUnit.get(unitId) ?? [];
    const lessonTimes = group
      .map((n) => scopeTimes[n.key]?.at ?? 0)
      .filter((ts) => ts > 0);
    const unitDirectAt = scopeTimes[`unit:${unitId}`]?.at ?? 0;
    const unitTimeAt = Math.max(unitDirectAt, ...lessonTimes, 0) || undefined;

    const unitTemp = computeUnitTemperature(unitWords, progress, {
      lessonTimeAt: unitTimeAt,
      wrongCounts,
      now
    });

    clusters.push({
      unitId,
      label: `Unit ${unitId}`,
      shortDomain: domain.name,
      domainName: domain.domainName,
      subtitle: domain.subtitle,
      nebulaColor: domain.nebulaColor,
      nebulaSecondary: domain.nebulaSecondary,
      accentColor: domain.accentColor,
      cx: Math.round(sumX / group.length),
      cy: Math.round(sumY / group.length),
      litCount,
      totalCount: group.length,
      supernovaCount,
      frozenCount,
      burningCount,
      learnedWords,
      totalWords,
      progressRatio: totalWords > 0 ? Math.min(1, Math.max(0, learnedWords / totalWords)) : 0,
      mistakeCount,
      temp: unitTemp,
      lessons: group
    });

    for (let i = 0; i < group.length - 1; i += 1) {
      const from = group[i];
      const to = group[i + 1];
      const curve = buildCurvedPath(from.x, from.y, to.x, to.y, unitId + i, false);
      links.push({
        id: `u${unitId}-${from.lessonId}-${to.lessonId}`,
        unitId,
        fromId: from.lessonId,
        toId: to.lessonId,
        x1: from.x,
        y1: from.y,
        x2: to.x,
        y2: to.y,
        cx: curve.cx,
        cy: curve.cy,
        pathD: curve.pathD,
        lit: from.status === 'done' && to.status === 'done',
        accentColor: domain.accentColor
      });
    }

    if (uIdx < unitIds.length - 1) {
      const nextUnitId = unitIds[uIdx + 1];
      const nextGroup = nodesByUnit.get(nextUnitId)!;
      const from = group[group.length - 1];
      const to = nextGroup[0];
      const curve = buildCurvedPath(from.x, from.y, to.x, to.y, unitId, true);
      links.push({
        id: `bridge-${from.lessonId}-${to.lessonId}`,
        unitId,
        fromId: from.lessonId,
        toId: to.lessonId,
        x1: from.x,
        y1: from.y,
        x2: to.x,
        y2: to.y,
        cx: curve.cx,
        cy: curve.cy,
        pathD: curve.pathD,
        lit: from.status === 'done' && to.status === 'done',
        interUnit: true,
        accentColor: domain.accentColor
      });
    }
  }

  let litCount = 0;
  let learningCount = 0;
  let supernovaCount = 0;
  let frozenCount = 0;
  let burningCount = 0;
  let learnedWords = 0;
  let totalWords = 0;
  for (const node of nodes) {
    if (node.status === 'done') litCount += 1;
    else if (node.status === 'learning') learningCount += 1;
    if (node.starTier === 'supernova') supernovaCount += 1;
    if (node.temp.level === 'frozen' || node.temp.needsThaw) frozenCount += 1;
    if (node.temp.level === 'burning') burningCount += 1;
    learnedWords += node.learned;
    totalWords += node.total;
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
      frozenCount,
      burningCount,
      learnedWords,
      totalWords,
      overallPercent
    }
  };
}

/**
 * 智能初始定焦算法：
 * 1. 优先选中当前有 `learning` 课次的最小 Unit；
 * 2. 其次选中第一个有未点亮课次的 Unit；
 * 3. 若全部课次都已点亮，聚焦 Unit 10（或最后一个可用 Unit）。
 */
export function pickFocusUnit(data: StarMapData): number {
  if (!data.clusters.length) return 1;
  const learningCluster = data.clusters.find((c) =>
    c.lessons.some((node) => node.status === 'learning')
  );
  if (learningCluster) return learningCluster.unitId;

  const unstartedCluster = data.clusters.find((c) =>
    c.lessons.some((node) => node.status === 'unstarted')
  );
  if (unstartedCluster) return unstartedCluster.unitId;

  const unit10 = data.clusters.find((c) => c.unitId === 10);
  if (unit10) return unit10.unitId;

  return data.clusters[data.clusters.length - 1].unitId;
}

/**
 * 纯数学相机边界限位：
 * - 当缩放后的星图加安全边距不超过视口时，居中限位（绝不划出视口）；
 * - 否则将 tx 限制在 [viewportW - scaledW - margin, margin]，
 *   将 ty 限制在 [viewportH - scaledH - margin, topMargin]，
 *   确保用户无论以任何倍率大力滑动都不会把星图划飞或被顶部导航遮挡。
 */
export function clampStarMapCamera(
  tx: number,
  ty: number,
  scale: number,
  viewportW: number,
  viewportH: number,
  worldW = STAR_MAP_WIDTH,
  worldH = STAR_MAP_HEIGHT,
  margin = STAR_MAP_DEFAULT_MARGIN,
  topMargin = STAR_MAP_TOP_MARGIN
): { tx: number; ty: number } {
  const safeScale = Math.max(0.01, Number.isFinite(scale) ? scale : 1);
  const safeW = Math.max(1, Number.isFinite(viewportW) ? viewportW : 1);
  const safeH = Math.max(1, Number.isFinite(viewportH) ? viewportH : 1);
  const safeWorldW = Math.max(1, Number.isFinite(worldW) ? worldW : STAR_MAP_WIDTH);
  const safeWorldH = Math.max(1, Number.isFinite(worldH) ? worldH : STAR_MAP_HEIGHT);
  const safeMargin = Math.max(0, Number.isFinite(margin) ? margin : STAR_MAP_DEFAULT_MARGIN);
  const safeTopMargin = Math.max(safeMargin, Number.isFinite(topMargin) ? topMargin : STAR_MAP_TOP_MARGIN);

  const scaledW = safeWorldW * safeScale;
  const scaledH = safeWorldH * safeScale;
  const inputTx = Number.isFinite(tx) ? tx : 0;
  const inputTy = Number.isFinite(ty) ? ty : 0;

  let clampedTx: number;
  if (scaledW + safeMargin * 2 <= safeW) {
    clampedTx = (safeW - scaledW) / 2;
  } else {
    const minTx = safeW - scaledW - safeMargin;
    const maxTx = safeMargin;
    clampedTx = minTx > maxTx
      ? (minTx + maxTx) / 2
      : Math.min(maxTx, Math.max(minTx, inputTx));
  }

  let clampedTy: number;
  if (scaledH + safeTopMargin + safeMargin <= safeH) {
    clampedTy = safeTopMargin + (safeH - safeTopMargin - safeMargin - scaledH) / 2;
  } else {
    const minTy = safeH - scaledH - safeMargin;
    const maxTy = safeTopMargin;
    clampedTy = minTy > maxTy
      ? (minTy + maxTy) / 2
      : Math.min(maxTy, Math.max(minTy, inputTy));
  }

  const rx = Number(clampedTx.toFixed(2));
  const ry = Number(clampedTy.toFixed(2));
  return {
    tx: rx === 0 ? 0 : rx,
    ty: ry === 0 ? 0 : ry
  };
}

/**
 * 屏幕坐标 → 世界坐标命中检测：
 * 反投影 (wx, wy) 后同时检测星球圆盘（radius + extraHitRadius / scale）
 * 与星球正下方的课次胶囊标签（L08 · 58°），解决移动端点击标签不响应的问题。
 */
export function hitTestStarNode(
  nodes: StarNode[],
  screenX: number,
  screenY: number,
  tx: number,
  ty: number,
  scale: number,
  extraHitRadius = 18
): StarNode | null {
  if (!nodes.length || !Number.isFinite(scale) || scale <= 0) return null;
  if (!Number.isFinite(screenX) || !Number.isFinite(screenY)) return null;

  const safeTx = Number.isFinite(tx) ? tx : 0;
  const safeTy = Number.isFinite(ty) ? ty : 0;
  const wx = (screenX - safeTx) / scale;
  const wy = (screenY - safeTy) / scale;
  const extraWorld = Math.max(0, Number.isFinite(extraHitRadius) ? extraHitRadius : 0) / scale;

  let bestNode: StarNode | null = null;
  let bestDist = Infinity;

  for (const node of nodes) {
    const dist = Math.hypot(wx - node.x, wy - node.y);
    const hitR = node.radius + extraWorld;
    if (dist <= hitR && dist < bestDist) {
      bestDist = dist;
      bestNode = node;
      continue;
    }

    // 同步命中星球正下方的圆角胶囊标签（y: r + 7 .. r + 29）
    const labelHalfW = Math.max(34, node.radius + 10);
    const labelTop = node.y + node.radius + 5;
    const labelBottom = node.y + node.radius + 31;
    if (Math.abs(wx - node.x) <= labelHalfW && wy >= labelTop && wy <= labelBottom) {
      const labelCenterY = node.y + node.radius + 18;
      const labelDist = Math.hypot((wx - node.x) * 0.65, wy - labelCenterY) + node.radius * 0.4;
      if (labelDist < bestDist) {
        bestDist = labelDist;
        bestNode = node;
      }
    }
  }

  return bestNode;
}

/**
 * 计算将指定星域居中舒适放大的画布平移与缩放参数，并通过 clampStarMapCamera 校验边界。
 */
export function computeFocusTransform(
  cluster: UnitCluster,
  viewportW: number,
  viewportH: number,
  preferredScale?: number,
  topMargin = STAR_MAP_TOP_MARGIN
): { tx: number; ty: number; scale: number } {
  const safeW = Math.max(1, viewportW);
  const safeH = Math.max(1, viewportH);
  // 自适应缩放：手机屏确保能完整收入单个星域的 4 颗大星球 + 标题；平板/桌面更加恢宏大气
  const autoScale =
    safeW >= 1024 ? 1.18
      : safeW >= 768 ? 1.06
        : safeW >= 420 ? 0.92
          : Math.max(0.76, Math.min(0.95, safeW / 445));
  const targetScale = preferredScale ?? autoScale;
  const rawTx = safeW / 2 - cluster.cx * targetScale;
  const rawTy = safeH / 2 - cluster.cy * targetScale;
  const clamped = clampStarMapCamera(
    rawTx,
    rawTy,
    targetScale,
    safeW,
    safeH,
    STAR_MAP_WIDTH,
    STAR_MAP_HEIGHT,
    STAR_MAP_DEFAULT_MARGIN,
    topMargin
  );
  return {
    tx: clamped.tx,
    ty: clamped.ty,
    scale: Number(targetScale.toFixed(4))
  };
}
