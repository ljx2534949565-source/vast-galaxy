import { describe, expect, it } from 'vitest';
import type { WordItem } from '@/utils/quiz';
import type { ScopeCell } from '@/utils/scopes';
import {
  STAR_MAP_HEIGHT,
  STAR_MAP_WIDTH,
  buildStarMap,
  resolveStarTier
} from '@/utils/starMap';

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

    // Supernova: index 0..9 ('挂' .. '夯')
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

    // Purple: index 10..12 ('半步夯' / '顶级' / '人上人')
    for (const title of ['半步夯', '顶级', '人上人']) {
      expect(resolveStarTier('done', title), title).toBe('purple');
    }

    // Blue: slower / unknown / null / inherited
    for (const title of ['NPC', '还得多练', '不做评价', '未知称号', null]) {
      expect(resolveStarTier('done', title), String(title)).toBe('blue');
    }
  });

  it('builds deterministic 40-star layout within safe margins and without overlap', () => {
    const board = makeLessonBoard();
    const mapA = buildStarMap({ lessonBoard: board, allWords: [] });
    const mapB = buildStarMap({ lessonBoard: board, allWords: [] });

    expect(mapA).toEqual(mapB);
    expect(mapA.width).toBe(STAR_MAP_WIDTH);
    expect(mapA.height).toBe(STAR_MAP_HEIGHT);
    expect(mapA.nodes).toHaveLength(40);
    expect(mapA.clusters).toHaveLength(10);

    // Margins >= 120 on all four sides
    for (const node of mapA.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(120);
      expect(node.x).toBeLessThanOrEqual(STAR_MAP_WIDTH - 120);
      expect(node.y).toBeGreaterThanOrEqual(120);
      expect(node.y).toBeLessThanOrEqual(STAR_MAP_HEIGHT - 120);
    }

    // No overlapping stars (minimum pairwise distance >= 40px)
    let minDist = Infinity;
    for (let i = 0; i < mapA.nodes.length; i += 1) {
      for (let j = i + 1; j < mapA.nodes.length; j += 1) {
        const dx = mapA.nodes[i].x - mapA.nodes[j].x;
        const dy = mapA.nodes[i].y - mapA.nodes[j].y;
        const dist = Math.hypot(dx, dy);
        if (dist < minDist) minDist = dist;
      }
    }
    expect(minDist).toBeGreaterThanOrEqual(40);

    // 3 intra-unit links per unit (30) + 9 inter-unit bridges = 39 links
    const intra = mapA.links.filter((link) => !link.interUnit);
    const bridges = mapA.links.filter((link) => link.interUnit);
    expect(intra).toHaveLength(30);
    expect(bridges).toHaveLength(9);
  });

  it('computes status, rank bg/fg enrichment, mistakeCount, lit links, and summary accurately', () => {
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
        rank: { title: '顶级', dot: '#2A4FA8' } // simulates accuracy-capped rank
      },
      3: {
        inherited: true,
        left: 0,
        best: null,
        rank: null
      },
      4: {
        done: false,
        left: 35, // 35 learned -> learning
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
      mistakeIds: new Set([1, 2]) // word 1 counted once even though in both sources
    });

    const n1 = map.nodes.find((n) => n.lessonId === 1)!;
    const n2 = map.nodes.find((n) => n.lessonId === 2)!;
    const n3 = map.nodes.find((n) => n.lessonId === 3)!;
    const n4 = map.nodes.find((n) => n.lessonId === 4)!;
    const n5 = map.nodes.find((n) => n.lessonId === 5)!;
    const n6 = map.nodes.find((n) => n.lessonId === 6)!;

    expect(n1.status).toBe('done');
    expect(n1.starTier).toBe('supernova');
    expect(n1.rank?.bg).toContain('#FF6F9C');
    expect(n1.rank?.fg).toBe('#FFFFFF');
    expect(n1.progressRatio).toBe(1);
    expect(n1.mistakeCount).toBe(2); // word 1 (deduped) + word 2

    expect(n2.status).toBe('done');
    expect(n2.starTier).toBe('purple');
    expect(n2.rank?.title).toBe('顶级');
    expect(n2.rank?.bg).toContain('#2A4FA8'); // enriched from rank title, not capped bestAvg
    expect(n2.mistakeCount).toBe(1);

    expect(n3.status).toBe('done');
    expect(n3.starTier).toBe('blue');
    expect(n3.rank).toBeNull();

    expect(n4.status).toBe('learning');
    expect(n4.starTier).toBe('glimmer');
    expect(n4.learned).toBe(35);
    expect(n4.progressRatio).toBeCloseTo(0.5);

    expect(n5.status).toBe('done');
    expect(n5.starTier).toBe('blue');
    expect(n5.rank?.title).toBe('不做评价');
    expect(n5.rank?.bg).toContain('#A7AEBE');
    expect(n5.mistakeCount).toBe(1);

    expect(n6.status).toBe('unstarted');
    expect(n6.starTier).toBe('dust');
    expect(n6.progressRatio).toBe(0);

    // Link 1-2 lit, 2-3 lit, 3-4 unlit, bridge 4-5 unlit
    expect(map.links.find((l) => l.fromId === 1 && l.toId === 2)?.lit).toBe(true);
    expect(map.links.find((l) => l.fromId === 2 && l.toId === 3)?.lit).toBe(true);
    expect(map.links.find((l) => l.fromId === 3 && l.toId === 4)?.lit).toBe(false);
    expect(map.links.find((l) => l.interUnit && l.fromId === 4 && l.toId === 5)?.lit).toBe(false);

    // Cluster 1 stats
    const u1 = map.clusters.find((c) => c.unitId === 1)!;
    expect(u1.litCount).toBe(3);
    expect(u1.totalCount).toBe(4);
    expect(u1.supernovaCount).toBe(1);

    // Summary stats
    expect(map.summary).toEqual({
      litCount: 4,
      learningCount: 1,
      totalCount: 40,
      supernovaCount: 1,
      overallPercent: 10
    });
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
      overallPercent: 0
    });
  });
});
