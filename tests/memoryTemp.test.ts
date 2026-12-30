import { describe, expect, it } from 'vitest';
import {
  MEMORY_TEMP_META,
  computeLessonTemperature,
  computeMemoryHalfLifeDays,
  computeUnitTemperature,
  computeWordTemperature,
  interpolateTempVisual
} from '@/utils/memoryTemp';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 26, 12, 0, 0);

describe('MEMORY_TEMP_META', () => {
  it('包含完整 5 档温度元数据', () => {
    expect(Object.keys(MEMORY_TEMP_META)).toEqual([
      'unlearned',
      'burning',
      'warm',
      'cool',
      'frozen'
    ]);
    expect(MEMORY_TEMP_META.unlearned.label).toBe('未点亮');
    expect(MEMORY_TEMP_META.burning.icon).toBe('🔥');
    expect(MEMORY_TEMP_META.warm.icon).toBe('☀️');
    expect(MEMORY_TEMP_META.cool.icon).toBe('❄️');
    expect(MEMORY_TEMP_META.frozen.icon).toBe('🧊');
  });
});

describe('computeWordTemperature', () => {
  it('无 progress 记录时返回 unlearned', () => {
    const info = computeWordTemperature(1, undefined, { now: NOW });
    expect(info.level).toBe('unlearned');
    expect(info.shortText).toBe('未点亮');
    expect(info.daysSince).toBeNull();
    expect(info.needsThaw).toBe(false);
  });

  it('24 小时内刚复习判为 burning（🔥 刚刚滚烫）', () => {
    const info = computeWordTemperature(
      1,
      {
        wordId: 1,
        status: 'mastered',
        interval: 6,
        repetitions: 2,
        dueDate: NOW + 6 * DAY_MS,
        lastReviewedAt: NOW - 4 * HOUR_MS,
        recentReviews: [NOW - 4 * HOUR_MS]
      },
      { now: NOW }
    );
    expect(info.level).toBe('burning');
    expect(info.shortText).toBe('🔥 刚刚滚烫');
    expect(info.daysSince).toBe(0);
    expect(info.needsThaw).toBe(false);
  });

  it('72 小时内高频复习 >= 2 次即使超过 24h 仍判为 burning（🔥 炽热燃烧）', () => {
    const info = computeWordTemperature(
      2,
      {
        wordId: 2,
        status: 'learning',
        interval: 1,
        repetitions: 1,
        dueDate: NOW,
        lastReviewedAt: NOW - 30 * HOUR_MS,
        recentReviews: [NOW - 60 * HOUR_MS, NOW - 30 * HOUR_MS]
      },
      { now: NOW }
    );
    expect(info.level).toBe('burning');
    expect(info.shortText).toBe('🔥 炽热燃烧');
    expect(info.daysSince).toBe(1);
    expect(info.needsThaw).toBe(false);
  });

  it('1～5 天内复习判为 warm', () => {
    const info = computeWordTemperature(
      3,
      {
        wordId: 3,
        status: 'mastered',
        interval: 6,
        dueDate: NOW + 3 * DAY_MS,
        lastReviewedAt: NOW - 3 * DAY_MS,
        recentReviews: [NOW - 3 * DAY_MS]
      },
      { now: NOW }
    );
    expect(info.level).toBe('warm');
    expect(info.shortText).toBe('☀️ 记忆尚温');
    expect(info.daysSince).toBe(3);
    expect(info.needsThaw).toBe(false);

    // 常温区间（42..61°）不使用多云天气图标
    const mildInfo = computeWordTemperature(
      30,
      {
        wordId: 30,
        status: 'learning',
        interval: 2,
        dueDate: NOW - DAY_MS,
        lastReviewedAt: NOW - 4 * DAY_MS
      },
      { now: NOW }
    );
    expect(mildInfo.icon).not.toBe('🌤️');
    expect(mildInfo.icon).not.toBe('⛅');
    expect(mildInfo.shortText).not.toContain('🌤️');
    expect(mildInfo.shortText).not.toContain('⛅');
  });

  it('6～13 天未碰判为 cool', () => {
    const info = computeWordTemperature(
      4,
      {
        wordId: 4,
        status: 'mastered',
        interval: 15,
        dueDate: NOW + 6 * DAY_MS,
        lastReviewedAt: NOW - 9 * DAY_MS
      },
      { now: NOW }
    );
    expect(info.level).toBe('cool');
    expect(info.shortText).toBe('❄️ 降温 9 天');
    expect(info.daysSince).toBe(9);
    expect(info.needsThaw).toBe(false);
  });

  it('>= 14 天未碰判为 frozen 且 needsThaw=true', () => {
    const info = computeWordTemperature(
      5,
      {
        wordId: 5,
        status: 'mastered',
        interval: 30,
        dueDate: NOW + 14 * DAY_MS,
        lastReviewedAt: NOW - 16 * DAY_MS
      },
      { now: NOW }
    );
    expect(info.level).toBe('frozen');
    expect(info.shortText).toBe('🧊 已冰封 16 天');
    expect(info.daysSince).toBe(16);
    expect(info.needsThaw).toBe(true);
  });

  it('未满 14 天但 SM-2 逾期 >= 10 天时判为 frozen', () => {
    const info = computeWordTemperature(
      6,
      {
        wordId: 6,
        status: 'learning',
        interval: 1,
        dueDate: NOW - 11 * DAY_MS,
        lastReviewedAt: NOW - 12 * DAY_MS
      },
      { now: NOW }
    );
    expect(info.level).toBe('frozen');
    expect(info.needsThaw).toBe(true);
    expect(info.shortText).toBe('🧊 已冰封 12 天');
  });

  it('高错词（wrongCount >= 3）逾期 >= 7 天判为 frozen', () => {
    const info = computeWordTemperature(
      7,
      {
        wordId: 7,
        status: 'learning',
        interval: 1,
        dueDate: NOW - 7 * DAY_MS,
        lastReviewedAt: NOW - 8 * DAY_MS
      },
      { now: NOW, wrongCount: 4 }
    );
    expect(info.level).toBe('frozen');
    expect(info.needsThaw).toBe(true);
    expect(info.shortText).toBe('🧊 已冰封 8 天');
  });

  it('历史旧卡缺失 lastReviewedAt 时按 dueDate - interval 回推，且未来日期夹紧到 now', () => {
    // dueDate = NOW - 4d, interval = 6 => 回推 lastAt = NOW - 10d => cool
    const coolLegacy = computeWordTemperature(
      8,
      {
        wordId: 8,
        status: 'mastered',
        interval: 6,
        dueDate: NOW - 4 * DAY_MS
      },
      { now: NOW }
    );
    expect(coolLegacy.level).toBe('cool');
    expect(coolLegacy.daysSince).toBe(10);

    // dueDate = NOW + 10d, interval = 2 => 回推 NOW + 8d > NOW => 夹紧到 NOW => burning
    const futureLegacy = computeWordTemperature(
      9,
      {
        wordId: 9,
        status: 'mastered',
        interval: 2,
        dueDate: NOW + 10 * DAY_MS
      },
      { now: NOW }
    );
    expect(futureLegacy.level).toBe('burning');
    expect(futureLegacy.daysSince).toBe(0);
  });
});

describe('computeLessonTemperature & computeUnitTemperature', () => {
  const words = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];

  it('全未学返回 unlearned', () => {
    const info = computeLessonTemperature(words, {}, { now: NOW });
    expect(info.level).toBe('unlearned');
    expect(info.shortText).toBe('未点亮');
  });

  it('最近学习在 24h 内返回 burning（🔥 刚刚滚烫）', () => {
    const info = computeLessonTemperature(
      words,
      {
        '1': { status: 'mastered', interval: 6, dueDate: NOW - 10 * DAY_MS, lastReviewedAt: NOW - 16 * DAY_MS },
        '2': { status: 'learning', interval: 1, dueDate: NOW + DAY_MS, lastReviewedAt: NOW - 2 * HOUR_MS }
      },
      { now: NOW }
    );
    expect(info.level).toBe('burning');
    expect(info.shortText).toBe('🔥 刚刚滚烫');
  });

  it('燃烧词占比高（>= 40%）即使最晚时间 > 24h 仍判 burning', () => {
    const info = computeLessonTemperature(
      words,
      {
        '1': { status: 'learning', interval: 1, dueDate: NOW, lastReviewedAt: NOW - 30 * HOUR_MS, recentReviews: [NOW - 50 * HOUR_MS, NOW - 30 * HOUR_MS] },
        '2': { status: 'mastered', interval: 6, dueDate: NOW + 3 * DAY_MS, lastReviewedAt: NOW - 3 * DAY_MS }
      },
      { now: NOW }
    );
    expect(info.level).toBe('burning');
    expect(info.shortText).toBe('🔥 炽热燃烧');
  });

  it('距上次学习 >= 14 天判为 frozen 且支持 lessonTimeAt 参与活跃时间', () => {
    const frozen = computeLessonTemperature(
      words,
      {
        '1': { status: 'mastered', interval: 20, dueDate: NOW + 2 * DAY_MS, lastReviewedAt: NOW - 18 * DAY_MS },
        '2': { status: 'mastered', interval: 20, dueDate: NOW + 5 * DAY_MS, lastReviewedAt: NOW - 15 * DAY_MS }
      },
      { now: NOW }
    );
    expect(frozen.level).toBe('frozen');
    expect(frozen.needsThaw).toBe(true);
    expect(frozen.shortText).toBe('🧊 已冰封 15 天');

    // 少数冰封词 + 近 2 天 lessonTimeAt -> 取最近活跃时间判 warm
    const warmed = computeLessonTemperature(
      words,
      {
        '1': { status: 'mastered', interval: 20, dueDate: NOW + 2 * DAY_MS, lastReviewedAt: NOW - 18 * DAY_MS },
        '2': { status: 'mastered', interval: 10, dueDate: NOW + 5 * DAY_MS, lastReviewedAt: NOW - 3 * DAY_MS },
        '3': { status: 'mastered', interval: 10, dueDate: NOW + 5 * DAY_MS, lastReviewedAt: NOW - 3 * DAY_MS }
      },
      { now: NOW, lessonTimeAt: NOW - 2 * DAY_MS }
    );
    expect(warmed.level).toBe('warm');
    expect(warmed.daysSince).toBe(2);
    expect(warmed.shortText).toBe('☀️ 记忆尚温');

    // 多数已学词仍冰封时保持 frozen，并展示真实冰封天数
    const stillFrozen = computeLessonTemperature(
      words,
      {
        '1': { status: 'mastered', interval: 20, dueDate: NOW + 2 * DAY_MS, lastReviewedAt: NOW - 18 * DAY_MS }
      },
      { now: NOW, lessonTimeAt: NOW - 2 * DAY_MS }
    );
    expect(stillFrozen.level).toBe('frozen');
    expect(stillFrozen.needsThaw).toBe(true);
    expect(stillFrozen.shortText).toBe('🧊 已冰封 18 天');

    // 仅 lessonTimeAt 在 24h 内无单卡记录也可判 burning
    const burningByLesson = computeLessonTemperature(
      words,
      {},
      { now: NOW, lessonTimeAt: NOW - 3 * HOUR_MS }
    );
    expect(burningByLesson.level).toBe('burning');
    expect(burningByLesson.shortText).toBe('🔥 刚刚滚烫');
  });

  it('6～13 天未复习判为 cool', () => {
    const info = computeLessonTemperature(
      words,
      {
        '1': { status: 'mastered', interval: 15, dueDate: NOW + 8 * DAY_MS, lastReviewedAt: NOW - 7 * DAY_MS }
      },
      { now: NOW }
    );
    expect(info.level).toBe('cool');
    expect(info.shortText).toBe('❄️ 渐凉 7 天');
  });

  it('computeUnitTemperature 复用同样聚合逻辑', () => {
    const unitInfo = computeUnitTemperature(
      [{ id: 10 }, { id: 11 }, { id: 12 }],
      {
        '10': { status: 'mastered', interval: 30, dueDate: NOW + 10 * DAY_MS, lastReviewedAt: NOW - 20 * DAY_MS },
        '11': { status: 'mastered', interval: 30, dueDate: NOW + 10 * DAY_MS, lastReviewedAt: NOW - 20 * DAY_MS }
      },
      { now: NOW }
    );
    expect(unitInfo.level).toBe('frozen');
    expect(unitInfo.needsThaw).toBe(true);
    expect(unitInfo.shortText).toBe('🧊 已冰封 20 天');
    expect(unitInfo.score).toBeGreaterThanOrEqual(1);
    expect(unitInfo.score).toBeLessThanOrEqual(23);
  });
});

describe('continuous thermal score & RGB interpolation', () => {
  it('score 随距上次复习时间连续单调递减（0d > 1d > 3d > 6d > 10d > 16d）', () => {
    const days = [0, 1, 3, 6, 10, 16];
    const scores = days.map((d) =>
      computeWordTemperature(
        101,
        {
          wordId: 101,
          status: 'mastered',
          interval: 6,
          repetitions: 1,
          dueDate: NOW + 30 * DAY_MS,
          lastReviewedAt: NOW - d * DAY_MS
        },
        { now: NOW }
      ).score
    );
    expect(scores[0]).toBe(100);
    for (let i = 1; i < scores.length; i += 1) {
      expect(scores[i]).toBeLessThan(scores[i - 1]);
    }
    expect(scores[scores.length - 1]).toBeGreaterThanOrEqual(1);
    expect(scores[scores.length - 1]).toBeLessThanOrEqual(23);
  });

  it('掌握程度（interval/repetitions/lapses/wrongCount）平滑调节记忆半衰期', () => {
    const weak = computeMemoryHalfLifeDays({ interval: 1, repetitions: 0, lapses: 3 }, 4);
    const base = computeMemoryHalfLifeDays({ interval: 6, repetitions: 1, lapses: 0 }, 0);
    const strong = computeMemoryHalfLifeDays({ interval: 30, repetitions: 5, lapses: 0 }, 0);
    expect(weak).toBeLessThan(base);
    expect(base).toBeLessThan(strong);

    const weakTemp = computeWordTemperature(
      201,
      { status: 'learning', interval: 1, repetitions: 0, lapses: 3, lastReviewedAt: NOW - 4 * DAY_MS, dueDate: NOW + 10 * DAY_MS },
      { now: NOW, wrongCount: 4 }
    );
    const strongTemp = computeWordTemperature(
      202,
      { status: 'mastered', interval: 30, repetitions: 5, lapses: 0, lastReviewedAt: NOW - 4 * DAY_MS, dueDate: NOW + 26 * DAY_MS },
      { now: NOW, wrongCount: 0 }
    );
    expect(strongTemp.score).toBeGreaterThan(weakTemp.score);
  });

  it('interpolateTempVisual 输出平滑连续 RGB 色彩与光晕透明度且无突变', () => {
    const parseHex = (hex: string) => [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16)
    ];

    const frozen = interpolateTempVisual(0);
    const chilly = interpolateTempVisual(0.16);
    const cool = interpolateTempVisual(0.32);
    const mild = interpolateTempVisual(0.52);
    const warm = interpolateTempVisual(0.72);
    const blazing = interpolateTempVisual(1);

    expect(frozen.color).toBe('#93C5FD');
    expect(blazing.color).toBe('#FF6B4A');
    expect(frozen.thermalStage).toBe('frozen');
    expect(chilly.thermalStage).toBe('chilly');
    expect(cool.thermalStage).toBe('cool');
    expect(mild.thermalStage).toBe('mild');
    expect(warm.thermalStage).toBe('warm');
    expect(blazing.thermalStage).toBe('blazing');

    expect(blazing.glowAlpha).toBeLessThanOrEqual(0.85);
    expect(frozen.glowAlpha).toBeGreaterThan(0);
    expect(blazing.glowAlpha).toBeGreaterThan(frozen.glowAlpha);

    // 相邻 0.02 步长插值 RGB 欧氏距离平滑，绝无断崖跳变
    let prev = parseHex(interpolateTempVisual(0).color);
    for (let step = 1; step <= 50; step += 1) {
      const vis = interpolateTempVisual(step / 50);
      expect(vis.color).toMatch(/^#[0-9A-F]{6}$/);
      expect(vis.borderColor).toContain('rgba(');
      expect(vis.glowColor).toContain('rgba(');
      expect(vis.bgColor).toContain('rgba(');
      const cur = parseHex(vis.color);
      const dist = Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]);
      expect(dist).toBeLessThan(35);
      prev = cur;
    }
  });

  it('未学习词保持 score=0, ratio=0, thermalStage=unlearned', () => {
    const info = computeWordTemperature(999, null, { now: NOW });
    expect(info.score).toBe(0);
    expect(info.ratio).toBe(0);
    expect(info.thermalStage).toBe('unlearned');
    expect(info.glowAlpha).toBe(0);
  });
});
