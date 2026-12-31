import { describe, expect, it } from 'vitest';
import {
  isComboMilestone,
  pickCheerMessage,
  sanitizeWallpaperCheerPack,
  type CheerEventKind,
  type WallpaperCheerPack
} from '@/utils/cheer';

function makePack(overrides?: Partial<WallpaperCheerPack>): WallpaperCheerPack {
  return {
    wallpaperId: 'wp_test_1',
    personaName: '芙宁娜',
    personaTone: '优雅傲娇 · 戏剧感',
    generatedAt: 1735600000000,
    lines: [
      { id: 'l1', text: '连对 {combo} 题，本水神批准你继续闪耀！', scene: 'combo' },
      { id: 'l2', text: '刷新纪录啦，今天状态超神！', scene: 'record' },
      { id: 'l3', text: '别慌，把 {word} 记住下次稳稳拿下。', scene: 'stumble' },
      { id: 'l4', text: '连续打卡第 {streak} 天，前排为你鼓掌！', scene: 'streak' },
      { id: 'l5', text: '喝口水歇一歇，继续冲刺考研英语二！', scene: 'rest' },
      { id: 'l6', text: '保持节奏，这一轮手感很稳。', scene: 'general' }
    ],
    ...overrides
  };
}

describe('cheer 应援台词与里程碑判定（纯壁纸专属词库）', () => {
  it('isComboMilestone 精确识别 5, 10, 15, 20, 30, 40, 50...', () => {
    const hits = [5, 10, 15, 20, 30, 40, 50, 100];
    const misses = [-5, 0, 1, 3, 4, 6, 9, 11, 19, 21, 25, 35, 45, 5.5, Number.NaN];
    for (const n of hits) expect(isComboMilestone(n)).toBe(true);
    for (const n of misses) expect(isComboMilestone(n)).toBe(false);
  });

  it('cheerEnabled 为 false 或尚未生成壁纸词库时，优雅静默返回 null（不弹临时默认预设）', () => {
    const pack = makePack();
    expect(
      pickCheerMessage({ kind: 'combo', combo: 10 }, { cheerEnabled: false, wallpaperCheer: pack })
    ).toBeNull();
    expect(
      pickCheerMessage({ kind: 'combo', combo: 10 }, { cheerEnabled: true, wallpaperCheer: null })
    ).toBeNull();
    expect(
      pickCheerMessage({ kind: 'record' }, { cheerEnabled: true, wallpaperCheer: undefined })
    ).toBeNull();
    expect(
      pickCheerMessage(
        { kind: 'streak', streak: 7 },
        { cheerEnabled: true, wallpaperCheer: { ...pack, lines: [] } }
      )
    ).toBeNull();
  });

  it('有壁纸专属词库时可为全部 5 类事件生成消息、携带角色称谓并正确替换占位符', () => {
    const pack = makePack();
    const kinds: CheerEventKind[] = ['combo', 'record', 'nemesis', 'stumble', 'streak'];
    const ids = new Set<number>();

    for (const kind of kinds) {
      const msg = pickCheerMessage(
        { kind, combo: 15, streak: 7, word: 'abandon' },
        { cheerEnabled: true, wallpaperCheer: pack },
        undefined,
        () => 0
      );
      expect(msg).not.toBeNull();
      expect(msg!.kind).toBe(kind);
      expect(msg!.source).toBe('wallpaper');
      expect(msg!.persona).toBe('芙宁娜');
      expect(msg!.text.length).toBeGreaterThan(0);
      expect(msg!.text).not.toMatch(/\{combo\}|\{streak\}|\{word\}/);
      expect(msg!.tag.length).toBeGreaterThan(0);
      expect(ids.has(msg!.id)).toBe(false);
      ids.add(msg!.id);
    }
  });

  it('传入 lastText 时尽量避开连续重复', () => {
    const pack = sanitizeWallpaperCheerPack({
      wallpaperId: 'wp_2',
      personaName: '星河猫',
      lines: [
        { id: 'a', text: '第一句 {combo}', scene: 'combo' },
        { id: 'b', text: '第二句 {combo}', scene: 'combo' }
      ]
    })!;
    const config = { cheerEnabled: true, wallpaperCheer: pack };
    const first = pickCheerMessage({ kind: 'combo', combo: 5 }, config)!;
    for (let i = 0; i < 10; i += 1) {
      const next = pickCheerMessage({ kind: 'combo', combo: 5 }, config, first.text)!;
      expect(next.text).not.toBe(first.text);
    }
  });
});
