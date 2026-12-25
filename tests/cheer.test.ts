import { describe, expect, it } from 'vitest';
import {
  CHEER_STYLE_OPTIONS,
  DEFAULT_CHEER_CUSTOM,
  isComboMilestone,
  normalizeCheerCustom,
  normalizeCheerStyle,
  pickCheerMessage,
  type CheerEventKind,
  type CheerStyle
} from '@/utils/cheer';

describe('cheer 应援台词与里程碑判定', () => {
  it('CHEER_STYLE_OPTIONS 包含 4 种风格且 normalize 对脏值兜底', () => {
    expect(CHEER_STYLE_OPTIONS.map((o) => o.value)).toEqual(['catgirl', 'gentle', 'coach', 'custom']);
    expect(normalizeCheerStyle('gentle')).toBe('gentle');
    expect(normalizeCheerStyle('coach')).toBe('coach');
    expect(normalizeCheerStyle('custom')).toBe('custom');
    expect(normalizeCheerStyle('unknown')).toBe('catgirl');
    expect(normalizeCheerStyle(null)).toBe('catgirl');

    expect(normalizeCheerCustom({ combo: '加油', record: 123 })).toEqual({
      combo: '加油',
      record: '',
      stumble: '',
      streak: ''
    });
    expect(normalizeCheerCustom(null)).toEqual(DEFAULT_CHEER_CUSTOM);
  });

  it('isComboMilestone 精确识别 5, 10, 15, 20, 30, 40, 50...', () => {
    const hits = [5, 10, 15, 20, 30, 40, 50, 100];
    const misses = [-5, 0, 1, 3, 4, 6, 9, 11, 19, 21, 25, 35, 45, 5.5, Number.NaN];
    for (const n of hits) expect(isComboMilestone(n)).toBe(true);
    for (const n of misses) expect(isComboMilestone(n)).toBe(false);
  });

  it('cheerEnabled 为 false 时返回 null', () => {
    const msg = pickCheerMessage(
      { kind: 'combo', combo: 10 },
      { cheerEnabled: false, cheerStyle: 'catgirl', cheerCustom: DEFAULT_CHEER_CUSTOM }
    );
    expect(msg).toBeNull();
  });

  it('3 套预设风格均可为全部 5 类事件生成消息并正确替换占位符', () => {
    const styles: CheerStyle[] = ['catgirl', 'gentle', 'coach'];
    const kinds: CheerEventKind[] = ['combo', 'record', 'nemesis', 'stumble', 'streak'];
    const ids = new Set<number>();

    for (const style of styles) {
      for (const kind of kinds) {
        const msg = pickCheerMessage(
          { kind, combo: 15, streak: 7, word: 'abandon' },
          { cheerEnabled: true, cheerStyle: style, cheerCustom: DEFAULT_CHEER_CUSTOM }
        );
        expect(msg).not.toBeNull();
        expect(msg!.kind).toBe(kind);
        expect(msg!.text.length).toBeGreaterThan(0);
        expect(msg!.text).not.toMatch(/\{combo\}|\{streak\}|\{word\}/);
        expect(msg!.tag.length).toBeGreaterThan(0);
        expect(ids.has(msg!.id)).toBe(false);
        ids.add(msg!.id);
      }
    }
  });

  it('传入 lastText 时尽量避开连续重复', () => {
    const config = {
      cheerEnabled: true,
      cheerStyle: 'custom' as const,
      cheerCustom: {
        ...DEFAULT_CHEER_CUSTOM,
        combo: '第一句 {combo}\n第二句 {combo}'
      }
    };
    const first = pickCheerMessage({ kind: 'combo', combo: 5 }, config)!;
    for (let i = 0; i < 10; i += 1) {
      const next = pickCheerMessage({ kind: 'combo', combo: 5 }, config, first.text)!;
      expect(next.text).not.toBe(first.text);
    }
  });

  it('custom 风格按换行抽选自定义台词，nemesis 复用 combo/record，留空回退 gentle', () => {
    const config = {
      cheerEnabled: true,
      cheerStyle: 'custom' as const,
      cheerCustom: {
        combo: ' 自定义连对A-{combo} \r\n\n 自定义连对B-{combo} ',
        record: '破纪录啦！',
        stumble: '',
        streak: '第{streak}天加油'
      }
    };

    const comboMsg = pickCheerMessage({ kind: 'combo', combo: 20 }, config)!;
    expect(['自定义连对A-20', '自定义连对B-20']).toContain(comboMsg.text);

    // nemesis 优先复用 combo
    const nemesisMsg = pickCheerMessage({ kind: 'nemesis', combo: 20, word: 'adapt' }, config)!;
    expect(['自定义连对A-20', '自定义连对B-20']).toContain(nemesisMsg.text);

    // nemesis 未传 combo 时自动跳过含 {combo} 的句子，回退到 record 或无占位符的 combo
    const nemesisNoCombo = pickCheerMessage(
      { kind: 'nemesis', word: 'adapt' },
      config
    )!;
    expect(nemesisNoCombo.text).toBe('破纪录啦！');

    // combo 为空时 nemesis 回退到 record
    const nemesisFallbackRecord = pickCheerMessage(
      { kind: 'nemesis', word: 'adapt' },
      { ...config, cheerCustom: { ...config.cheerCustom, combo: '' } }
    )!;
    expect(nemesisFallbackRecord.text).toBe('破纪录啦！');

    // stumble 留空回退 gentle 内置台词
    const stumbleMsg = pickCheerMessage({ kind: 'stumble', word: 'adapt' }, config)!;
    expect(stumbleMsg.text.length).toBeGreaterThan(0);
    expect(stumbleMsg.tone).toBe('warm');

    // streak 占位符替换
    const streakMsg = pickCheerMessage({ kind: 'streak', streak: 12 }, config)!;
    expect(streakMsg.text).toBe('第12天加油');
    expect(streakMsg.tag).toBe('坚持 12 天');
  });
});
