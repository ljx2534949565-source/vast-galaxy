import { describe, expect, it } from 'vitest';
import type { WordItem } from '@/utils/quiz';
import type { ScopeCell } from '@/utils/scopes';
import {
  STAR_MAP_HEIGHT,
  STAR_MAP_WIDTH,
  UNIT_DOMAINS,
  buildStarMap,
  buildStarfield,
  clampStarMapCamera,
  computeFocusTransform,
  hitTestStarNode,
  pickFocusUnit,
  resolveStarTier
} from '@/utils/starMap';

const DAY_MS = 24 * 60 * 60 * 1000;
const FIXED_NOW = Date.UTC(2026, 11, 27, 12, 0, 0);

function makeLessonBoard(overrides: Partial<Record<number, Partial<ScopeCell>>> = {}): ScopeCell[] {
  return Array.from({ length: 40 }, (_, i) => {
    const id = i + 1;
    const base: ScopeCell = {
      id,
      key: `lesson:${id}`,
      label: String(id),
      total: 70,
      left: 70,
      done: false,
      recommend: false,
      inherited: false,
      best: null,
      rank: null
    };
    return { ...base, ...(overrides[id] ?? {}) };
  });
}

function makeWords(): WordItem[] {
  return [
    { id: 1, word: 'alpha', phonetic: '', pos: 'n.', meaning: '阿尔法', unit: 1, lesson: 1 },
    { id: 2, word: 'beta', phonetic: '', pos: 'n.', meaning: '贝塔', unit: 1, lesson: 1 },
    { id: 3, word: 'gamma', phonetic: '', pos: 'n.', meaning: '伽马', unit: 1, lesson: 1 },
    { id: 4, word: 'delta', phonetic: '', pos: 'n.', meaning: '德尔塔', unit: 1, lesson: 2 },
    { id: 5, word: 'epsilon', phonetic: '', pos: 'n.', meaning: '艾普西龙', unit: 2, lesson: 5 }
  ];
}

describe('starMap', () => {
  it('resolveStarTier maps status and pace rank titles to the locked 5 tiers', () => {
    expect(resolveStarTier('unstarted', null)).toBe('dust');
    expect(resolveStarTier('unstarted', '挂')).toBe('dust');
    expect(resolveStarTier('learning', null)).toBe('glimmer');
    expect(resolveStarTier('learning', '神明')).toBe('glimmer');

    for (const title of [
      '挂',
      '超越神了',
      '神明',
      '天外飞仙',
      '不明飞行物',
      '无敌战神',
      '超级王牌',
      '荣耀皇冠',
      '不朽星钻',
      '夯'
    ]) {
      expect(resolveStarTier('done', title), title).toBe('supernova');
    }

    for (const title of ['半步夯', '顶级', '人上人']) {
      expect(resolveStarTier('done', title), title).toBe('purple');
    }

    for (const title of ['NPC', '还得多练', '不做评价', '未知称号', null]) {
      expect(resolveStarTier('done', title), String(title)).toBe('blue');
    }
  });

  it('defines 10 exclusive named star domains with distinct nebula and accent palettes', () => {
    expect(UNIT_DOMAINS).toHaveLength(10);
    const expectedNames = [
      'Unit 1 · 启明星域',
      'Unit 2 · 弦月星湾',
      'Unit 3 · 极光走廊',
      'Unit 4 · 蓝巨星海',
      'Unit 5 · 紫微星环',
      'Unit 6 · 苍穹裂谷',
      'Unit 7 · 琥珀星云',
      'Unit 8 · 织女渡口',
      'Unit 9 · 银心漩涡',
      'Unit 10 · 终焉星云'
    ];
    expect(UNIT_DOMAINS.map((d) => d.domainName)).toEqual(expectedNames);
    const nebulaSet = new Set(UNIT_DOMAINS.map((d) => d.nebulaColor));
    expect(nebulaSet.size).toBe(10);
    for (const domain of UNIT_DOMAINS) {
      expect(domain.accentColor).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(domain.nebulaColor).toContain('rgba(');
      expect(domain.subtitle.length).toBeGreaterThan(0);
    }
  });

  it('builds deterministic 40-planet spacious layout with curved Bezier SVG paths', () => {
    const board = makeLessonBoard();
    const mapA = buildStarMap({ lessonBoard: board, allWords: [], now: FIXED_NOW });
    const mapB = buildStarMap({ lessonBoard: board, allWords: [], now: FIXED_NOW });

    expect(mapA).toEqual(mapB);
    expect(mapA.width).toBe(STAR_MAP_WIDTH);
    expect(mapA.height).toBe(STAR_MAP_HEIGHT);
    expect(mapA.nodes).toHaveLength(40);
    expect(mapA.clusters).toHaveLength(10);

    // Safe margins >= 120 on all four sides and generous planet tap radii (62–78px diameter)
    for (const node of mapA.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(120);
      expect(node.x).toBeLessThanOrEqual(STAR_MAP_WIDTH - 120);
      expect(node.y).toBeGreaterThanOrEqual(120);
      expect(node.y).toBeLessThanOrEqual(STAR_MAP_HEIGHT - 120);
      expect(node.radius).toBeGreaterThanOrEqual(31);
      expect(node.radius).toBeLessThanOrEqual(39);
    }

    // Generous spacing: no overlapping big planets (minimum pairwise distance >= 100px)
    let minDist = Infinity;
    for (let i = 0; i < mapA.nodes.length; i += 1) {
      for (let j = i + 1; j < mapA.nodes.length; j += 1) {
        const dx = mapA.nodes[i].x - mapA.nodes[j].x;
        const dy = mapA.nodes[i].y - mapA.nodes[j].y;
        const dist = Math.hypot(dx, dy);
        if (dist < minDist) minDist = dist;
      }
    }
    expect(minDist).toBeGreaterThanOrEqual(100);

    // 10 distinct named nebula silhouettes + decorative micro-stars per unit
    const shapeSet = new Set(mapA.clusters.map((c) => c.nebulaShape));
    expect(shapeSet.size).toBe(10);
    for (const cluster of mapA.clusters) {
      expect(cluster.accentStars.length).toBeGreaterThanOrEqual(4);
    }

    // Differentiated intra-unit constellation topologies (33 quadratic Bezier edges) + 9 inter-unit cubic S-bridges
    const intra = mapA.links.filter((link) => !link.interUnit);
    const bridges = mapA.links.filter((link) => link.interUnit);
    expect(intra).toHaveLength(33);
    expect(bridges).toHaveLength(9);

    for (const link of intra) {
      expect(link.pathD).toMatch(/^M .+ Q .+$/);
    }
    for (const link of bridges) {
      expect(link.pathD).toMatch(/^M .+ C .+$/);
    }
  });

  it('builds deterministic 3-layer starfield inside canvas bounds', () => {
    const sfA = buildStarfield(STAR_MAP_WIDTH, STAR_MAP_HEIGHT);
    const sfB = buildStarfield(STAR_MAP_WIDTH, STAR_MAP_HEIGHT);
    expect(sfA).toEqual(sfB);
    expect(sfA.length).toBeGreaterThanOrEqual(200);

    const layer1 = sfA.filter((d) => d.layer === 1);
    const layer2 = sfA.filter((d) => d.layer === 2);
    const layer3 = sfA.filter((d) => d.layer === 3);
    expect(layer1.length).toBeGreaterThan(0);
    expect(layer2.length).toBeGreaterThan(0);
    expect(layer3.length).toBeGreaterThan(0);

    for (const dot of sfA) {
      expect(dot.x).toBeGreaterThanOrEqual(0);
      expect(dot.x).toBeLessThanOrEqual(STAR_MAP_WIDTH);
      expect(dot.y).toBeGreaterThanOrEqual(0);
      expect(dot.y).toBeLessThanOrEqual(STAR_MAP_HEIGHT);
      expect(dot.r).toBeGreaterThan(0);
      expect(dot.opacity).toBeGreaterThan(0);
      expect(dot.opacity).toBeLessThanOrEqual(1);
    }
  });

  it('computes status, rank enrichment, mistakeCount, memory temperatures, and summary accurately', () => {
    const board = makeLessonBoard({
      1: {
        done: true,
        left: 0,
        best: 1.9,
        rank: { title: '挂', dot: '#FF6F9C' }
      },
      2: {
        done: true,
        left: 0,
        best: 2.2,
        rank: { title: '顶级', dot: '#2A4FA8' }
      },
      3: {
        inherited: true,
        left: 0,
        best: null,
        rank: null
      },
      4: {
        done: false,
        left: 35,
        best: null,
        rank: null
      },
      5: {
        done: true,
        left: 0,
        best: 4.9,
        rank: { title: '不做评价', dot: '#A7AEBE' }
      }
    });

    const words = makeWords();
    const map = buildStarMap({
      lessonBoard: board,
      allWords: words,
      wrongCounts: { '1': 2, '4': 1, '5': 3 },
      mistakeIds: new Set([1, 2]),
      progress: {
        // Lesson 1: recently studied 3 hours ago -> burning
        '1': { wordId: 1, status: 'mastered', interval: 4, repetitions: 3, lastReviewedAt: FIXED_NOW - 3 * 60 * 60 * 1000, dueDate: FIXED_NOW + 4 * DAY_MS },
        '2': { wordId: 2, status: 'learning', interval: 1, repetitions: 1, lastReviewedAt: FIXED_NOW - 2 * 60 * 60 * 1000, dueDate: FIXED_NOW + DAY_MS },
        // Lesson 2: studied 18 days ago -> frozen & needsThaw
        '4': { wordId: 4, status: 'mastered', interval: 4, repetitions: 2, lastReviewedAt: FIXED_NOW - 18 * DAY_MS, dueDate: FIXED_NOW - 14 * DAY_MS },
        // Lesson 5: studied 2 days ago -> warm
        '5': { wordId: 5, status: 'mastered', interval: 6, repetitions: 2, lastReviewedAt: FIXED_NOW - 2 * DAY_MS, dueDate: FIXED_NOW + 4 * DAY_MS }
      },
      scopeTimes: {
        'lesson:1': { at: FIXED_NOW - 2 * 60 * 60 * 1000 },
        'lesson:2': { at: FIXED_NOW - 18 * DAY_MS },
        'lesson:5': { at: FIXED_NOW - 2 * DAY_MS }
      },
      now: FIXED_NOW
    });

    const n1 = map.nodes.find((n) => n.lessonId === 1)!;
    const n2 = map.nodes.find((n) => n.lessonId === 2)!;
    const n3 = map.nodes.find((n) => n.lessonId === 3)!;
    const n4 = map.nodes.find((n) => n.lessonId === 4)!;
    const n5 = map.nodes.find((n) => n.lessonId === 5)!;
    const n6 = map.nodes.find((n) => n.lessonId === 6)!;

    expect(n1.status).toBe('done');
    expect(n1.starTier).toBe('supernova');
    expect(n1.temp.level).toBe('burning');
    expect(n1.temp.needsThaw).toBe(false);
    expect(n1.rank?.bg).toContain('#FF6F9C');
    expect(n1.rank?.fg).toBe('#FFFFFF');
    expect(n1.progressRatio).toBe(1);
    expect(n1.mistakeCount).toBe(2);

    expect(n2.status).toBe('done');
    expect(n2.starTier).toBe('purple');
    expect(n2.temp.level).toBe('frozen');
    expect(n2.temp.needsThaw).toBe(true);
    expect(n2.temp.daysSince).toBe(18);
    expect(n2.rank?.title).toBe('顶级');
    expect(n2.rank?.bg).toContain('#2A4FA8');
    expect(n2.mistakeCount).toBe(1);

    expect(n3.status).toBe('done');
    expect(n3.starTier).toBe('blue');
    expect(n3.temp.level).toBe('unlearned');
    expect(n3.rank).toBeNull();

    expect(n4.status).toBe('learning');
    expect(n4.starTier).toBe('glimmer');
    expect(n4.learned).toBe(35);
    expect(n4.progressRatio).toBeCloseTo(0.5);

    expect(n5.status).toBe('done');
    expect(n5.starTier).toBe('blue');
    expect(n5.temp.level).toBe('warm');
    expect(n5.rank?.title).toBe('不做评价');
    expect(n5.mistakeCount).toBe(1);

    expect(n6.status).toBe('unstarted');
    expect(n6.starTier).toBe('dust');
    expect(n6.temp.level).toBe('unlearned');

    // Link states
    expect(map.links.find((l) => l.fromId === 1 && l.toId === 2)?.lit).toBe(true);
    expect(map.links.find((l) => l.fromId === 2 && l.toId === 3)?.lit).toBe(true);
    expect(map.links.find((l) => l.fromId === 3 && l.toId === 4)?.lit).toBe(false);
    expect(map.links.find((l) => l.interUnit && l.fromId === 4 && l.toId === 5)?.lit).toBe(false);

    // Cluster 1 enriched stats
    const u1 = map.clusters.find((c) => c.unitId === 1)!;
    expect(u1.domainName).toBe('Unit 1 · 启明星域');
    expect(u1.shortDomain).toBe('启明星域');
    expect(u1.litCount).toBe(3);
    expect(u1.totalCount).toBe(4);
    expect(u1.supernovaCount).toBe(1);
    expect(u1.burningCount).toBe(1);
    expect(u1.frozenCount).toBe(1);
    expect(u1.lessons).toHaveLength(4);
    expect(u1.learnedWords).toBe(245);
    expect(u1.totalWords).toBe(280);
    expect(u1.progressRatio).toBeCloseTo(245 / 280);

    // Summary stats
    expect(map.summary).toEqual({
      litCount: 4,
      learningCount: 1,
      totalCount: 40,
      supernovaCount: 1,
      frozenCount: 1,
      burningCount: 1,
      learnedWords: 315,
      totalWords: 2800,
      overallPercent: 10
    });
  });

  it('pickFocusUnit prioritizes learning, then unstarted, then Unit 10 when all lit', () => {
    // 1. Unit 3 has learning, Unit 1 unstarted -> picks Unit 3
    const learningBoard = makeLessonBoard({
      10: { done: false, left: 30 } // Lesson 10 is in Unit 3
    });
    expect(pickFocusUnit(buildStarMap({ lessonBoard: learningBoard, allWords: [] }))).toBe(3);

    // 2. Unit 1–2 done, no learning anywhere -> picks first unstarted Unit 3
    const done12: Partial<Record<number, Partial<ScopeCell>>> = {};
    for (let id = 1; id <= 8; id += 1) done12[id] = { done: true, left: 0 };
    expect(pickFocusUnit(buildStarMap({ lessonBoard: makeLessonBoard(done12), allWords: [] }))).toBe(3);

    // 3. All 40 done -> picks Unit 10
    const allDone: Partial<Record<number, Partial<ScopeCell>>> = {};
    for (let id = 1; id <= 40; id += 1) allDone[id] = { done: true, left: 0 };
    expect(pickFocusUnit(buildStarMap({ lessonBoard: makeLessonBoard(allDone), allWords: [] }))).toBe(10);

    // 4. Empty board -> fallback 1
    expect(pickFocusUnit(buildStarMap({ lessonBoard: [], allWords: [] }))).toBe(1);
  });

  it('computeFocusTransform centers the target domain cleanly across screen sizes', () => {
    const map = buildStarMap({ lessonBoard: makeLessonBoard(), allWords: [] });
    const u1 = map.clusters[0];

    const phone = computeFocusTransform(u1, 390, 680);
    expect(phone.scale).toBeGreaterThanOrEqual(0.75);
    expect(phone.scale).toBeLessThanOrEqual(1.0);
    expect(phone.tx + u1.cx * phone.scale).toBeCloseTo(195, 1);
    expect(phone.ty + u1.cy * phone.scale).toBeCloseTo(340, 1);

    const tablet = computeFocusTransform(u1, 1024, 768);
    expect(tablet.scale).toBeGreaterThanOrEqual(1.05);
    expect(tablet.tx + u1.cx * tablet.scale).toBeCloseTo(512, 1);
    expect(tablet.ty + u1.cy * tablet.scale).toBeCloseTo(384, 1);

    const custom = computeFocusTransform(u1, 400, 600, 1.25);
    expect(custom.scale).toBe(1.25);
    expect(custom.tx + u1.cx * 1.25).toBeCloseTo(200, 1);
    expect(custom.ty + u1.cy * 1.25).toBeCloseTo(300, 1);
  });

  it('clampStarMapCamera centers at low zoom and prevents panning off-screen at high zoom', () => {
    // Low zoom: scaled world + margins fits inside viewport -> centered safely
    const wideLow = clampStarMapCamera(-9999, 9999, 0.25, 1000, 800, 2400, 1600, 120, 150);
    // scaledW = 600 (+240 = 840 <= 1000) -> (1000 - 600) / 2 = 200
    expect(wideLow.tx).toBe(200);
    // scaledH = 400 (+150 + 120 = 670 <= 800) -> 150 + (800 - 270 - 400) / 2 = 215
    expect(wideLow.ty).toBe(215);

    // High zoom: huge negative swipe is clamped to right/bottom safe margin
    const extremeNeg = clampStarMapCamera(-99999, -99999, 1.0, 390, 800, 2400, 1600, 120, 150);
    expect(extremeNeg.tx).toBe(390 - 2400 - 120);
    expect(extremeNeg.ty).toBe(800 - 1600 - 120);

    // High zoom: huge positive swipe is clamped to left margin and topMargin (header clearance)
    const extremePos = clampStarMapCamera(99999, 99999, 1.0, 390, 800, 2400, 1600, 120, 150);
    expect(extremePos.tx).toBe(120);
    expect(extremePos.ty).toBe(150);

    // Moderate valid camera stays untouched
    const inside = clampStarMapCamera(-400, -300, 1.0, 390, 800, 2400, 1600, 120, 150);
    expect(inside).toEqual({ tx: -400, ty: -300 });

    // Non-finite inputs never produce NaN
    const safe = clampStarMapCamera(Number.NaN, Number.POSITIVE_INFINITY, 1.0, 390, 800);
    expect(Number.isFinite(safe.tx)).toBe(true);
    expect(Number.isFinite(safe.ty)).toBe(true);
  });

  it('hitTestStarNode unprojects screen coords accurately across pan/zoom and picks nearest node', () => {
    const map = buildStarMap({ lessonBoard: makeLessonBoard(), allWords: [] });
    const n1 = map.nodes[0];
    const n2 = map.nodes[1];

    const tx = -120;
    const ty = 85;
    const scale = 1.35;

    // Exact center hit
    const sx = n1.x * scale + tx;
    const sy = n1.y * scale + ty;
    expect(hitTestStarNode(map.nodes, sx, sy, tx, ty, scale)?.lessonId).toBe(n1.lessonId);

    // Hit directly on the L01 pill caption drawn below the planet
    const labelScreenX = n1.x * scale + tx;
    const labelScreenY = (n1.y + n1.radius + 18) * scale + ty;
    expect(hitTestStarNode(map.nodes, labelScreenX, labelScreenY, tx, ty, scale)?.lessonId).toBe(n1.lessonId);

    // Hit inside extraHitRadius tolerance ring
    const edgeScreenX = (n2.x + n2.radius) * scale + tx + 10;
    const edgeScreenY = n2.y * scale + ty;
    expect(hitTestStarNode(map.nodes, edgeScreenX, edgeScreenY, tx, ty, scale, 14)?.lessonId).toBe(n2.lessonId);

    // Miss far outside tolerance ring
    const farScreenX = (n2.x + n2.radius) * scale + tx + 40;
    const farScreenY = n2.y * scale + ty;
    expect(hitTestStarNode(map.nodes, farScreenX, farScreenY, tx, ty, scale, 14)).toBeNull();

    // Empty / invalid scale returns null safely
    expect(hitTestStarNode([], sx, sy, tx, ty, scale)).toBeNull();
    expect(hitTestStarNode(map.nodes, sx, sy, tx, ty, 0)).toBeNull();
  });

  it('handles empty lessonBoard gracefully', () => {
    const map = buildStarMap({ lessonBoard: [], allWords: [] });
    expect(map.nodes).toEqual([]);
    expect(map.links).toEqual([]);
    expect(map.clusters).toEqual([]);
    expect(map.summary).toEqual({
      litCount: 0,
      learningCount: 0,
      totalCount: 0,
      supernovaCount: 0,
      frozenCount: 0,
      burningCount: 0,
      learnedWords: 0,
      totalWords: 0,
      overallPercent: 0
    });
  });

  it('keeps focused domain coordinates inside visible viewport bounds across phone, tablet, and desktop sizes', () => {
    const map = buildStarMap({ lessonBoard: makeLessonBoard(), allWords: [], now: FIXED_NOW });
    const viewports = [
      { w: 360, h: 640 },
      { w: 390, h: 844 },
      { w: 768, h: 1024 },
      { w: 1280, h: 800 }
    ];

    for (const vp of viewports) {
      for (const cluster of map.clusters) {
        const tf = computeFocusTransform(cluster, vp.w, vp.h);
        expect(Number.isFinite(tf.tx)).toBe(true);
        expect(Number.isFinite(tf.ty)).toBe(true);
        expect(tf.scale).toBeGreaterThan(0);

        const screenX = tf.tx + cluster.cx * tf.scale;
        const screenY = tf.ty + cluster.cy * tf.scale;
        expect(screenX, `U${cluster.unitId} @ ${vp.w}x${vp.h} X`).toBeGreaterThan(0);
        expect(screenX, `U${cluster.unitId} @ ${vp.w}x${vp.h} X`).toBeLessThan(vp.w);
        expect(screenY, `U${cluster.unitId} @ ${vp.w}x${vp.h} Y`).toBeGreaterThan(0);
        expect(screenY, `U${cluster.unitId} @ ${vp.w}x${vp.h} Y`).toBeLessThan(vp.h);
      }
    }
  });

  it('propagates continuous memory temperature visual fields onto nodes and clusters', () => {
    const map = buildStarMap({
      lessonBoard: makeLessonBoard({
        1: { done: true, left: 0 },
        2: { done: true, left: 0 }
      }),
      allWords: makeWords(),
      progress: {
        '1': { wordId: 1, status: 'mastered', interval: 6, repetitions: 2, lastReviewedAt: FIXED_NOW - 2 * 60 * 60 * 1000, dueDate: FIXED_NOW + 6 * DAY_MS },
        '4': { wordId: 4, status: 'mastered', interval: 6, repetitions: 1, lastReviewedAt: FIXED_NOW - 8 * DAY_MS, dueDate: FIXED_NOW + 2 * DAY_MS }
      },
      now: FIXED_NOW
    });

    const n1 = map.nodes.find((n) => n.lessonId === 1)!;
    const n2 = map.nodes.find((n) => n.lessonId === 2)!;
    const n3 = map.nodes.find((n) => n.lessonId === 3)!;

    expect(n1.temp.score).toBeGreaterThan(80);
    expect(n1.temp.color).toMatch(/^#[0-9A-F]{6}$/);
    expect(n1.temp.borderColor).toContain('rgba(');
    expect(n1.temp.glowColor).toContain('rgba(');

    expect(n2.temp.score).toBeGreaterThan(20);
    expect(n2.temp.score).toBeLessThan(n1.temp.score);
    expect(n2.temp.color).not.toBe(n1.temp.color);

    expect(n3.temp.score).toBe(0);
    expect(n3.temp.thermalStage).toBe('unlearned');

    const u1 = map.clusters.find((c) => c.unitId === 1)!;
    expect(u1.temp.score).toBeGreaterThan(0);
    expect(u1.temp.color).toMatch(/^#[0-9A-F]{6}$/);
  });
});
