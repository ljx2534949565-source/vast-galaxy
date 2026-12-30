import { beforeEach, describe, expect, it, vi } from 'vitest';

const bucket = new Map<string, unknown>();
vi.stubGlobal('uni', {
  getStorageSync: (key: string) => (bucket.has(key) ? bucket.get(key) : ''),
  setStorageSync: (key: string, value: unknown) => void bucket.set(key, value),
  removeStorageSync: (key: string) => void bucket.delete(key)
});

const { getSettings, saveSettings, exportBackup, importBackup } = await import('@/utils/storage');

describe('答对自动下一题设置', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('默认关闭——自动翻页会改变答题节奏，得用户自己开', () => {
    expect(getSettings().autoNext).toBe(false);
  });

  it('打开后能读回，且不影响主题字段', () => {
    saveSettings({ theme: 'system', glassMode: 'fog', glass: 50, haptic: true, bgDim: 25, dimMode: 'preset', autoNext: true, direction: 'zh2en' });
    const saved = getSettings();
    expect(saved.autoNext).toBe(true);
    expect(saved.theme).toBe('system');
    expect(saved.bgDim).toBe(25);
    expect(saved.direction).toBe('zh2en');
  });

  it('旧存档没有这个字段时按关闭处理', () => {
    bucket.set('ky_v1_settings', { theme: 'light', bgDim: 'normal' });
    expect(getSettings().autoNext).toBe(false);
  });

  it('脏数据不会被当成开启', () => {
    bucket.set('ky_v1_settings', { theme: 'light', bgDim: 'normal', autoNext: 'yes' });
    expect(getSettings().autoNext).toBe(false);
  });
});

describe('背诵方向设置', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('默认是看英文选中文——和以前的行为一致', () => {
    expect(getSettings().direction).toBe('en2zh');
  });

  it('切成中→英之后能读回，且不碰其它字段', () => {
    saveSettings({ theme: 'system', glassMode: 'fog', glass: 50, haptic: true, bgDim: 75, dimMode: 'custom', autoNext: true, direction: 'zh2en' });
    const saved = getSettings();
    expect(saved.direction).toBe('zh2en');
    expect(saved.autoNext).toBe(true);
    expect(saved.bgDim).toBe(75);
  });

  it('老存档没有方向字段，按看英文选中文处理', () => {
    bucket.set('ky_v1_settings', { theme: 'dark', bgDim: 'normal', autoNext: false });
    expect(getSettings().direction).toBe('en2zh');
  });

  it('认不出的值一律回落到默认方向', () => {
    bucket.set('ky_v1_settings', { direction: 'ZH2EN' });
    expect(getSettings().direction).toBe('en2zh');
    bucket.set('ky_v1_settings', { direction: 1 });
    expect(getSettings().direction).toBe('en2zh');
  });
});

describe('背景与玻璃浓度滑块', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('默认落在滑轨正中', () => {
    expect(getSettings().bgDim).toBe(50);
  });

  it('旧版三档自动换算为滑块位置', () => {
    bucket.set('ky_v1_settings', { bgDim: 'soft' });
    expect(getSettings().bgDim).toBe(25);
    bucket.set('ky_v1_settings', { bgDim: 'normal' });
    expect(getSettings().bgDim).toBe(50);
    bucket.set('ky_v1_settings', { bgDim: 'strong' });
    expect(getSettings().bgDim).toBe(75);
  });

  it('新的数值刻度可以自由落在两端', () => {
    saveSettings({ theme: 'system', glassMode: 'fog', glass: 50, haptic: true, bgDim: 0, dimMode: 'custom', autoNext: false, direction: 'en2zh' });
    expect(getSettings().bgDim).toBe(0);
    saveSettings({ theme: 'system', glassMode: 'fog', glass: 50, haptic: true, bgDim: 100, dimMode: 'custom', autoNext: false, direction: 'en2zh' });
    expect(getSettings().bgDim).toBe(100);
  });

  it('越界数字会夹回 0–100，小数取整', () => {
    bucket.set('ky_v1_settings', { bgDim: 137 });
    expect(getSettings().bgDim).toBe(100);
    bucket.set('ky_v1_settings', { bgDim: -9 });
    expect(getSettings().bgDim).toBe(0);
    bucket.set('ky_v1_settings', { bgDim: 62.4 });
    expect(getSettings().bgDim).toBe(62);
  });

  it('脏值和旧版认不出的值回落默认', () => {
    bucket.set('ky_v1_settings', { bgDim: 'glass' });
    expect(getSettings().bgDim).toBe(50);
    bucket.set('ky_v1_settings', { bgDim: '' });
    expect(getSettings().bgDim).toBe(50);
    bucket.set('ky_v1_settings', { bgDim: null });
    expect(getSettings().bgDim).toBe(50);
  });
});

describe('深色模式三档', () => {
  beforeEach(() => {
    bucket.clear();
  });

  const write = (theme: unknown) =>
    saveSettings({ theme: theme as 'system', glassMode: 'fog', bgDim: 50, dimMode: 'preset', autoNext: false, direction: 'en2zh' });

  it('自动 / 浅色 / 深色都能存能读', () => {
    write('light');
    expect(getSettings().theme).toBe('light');
    write('dark');
    expect(getSettings().theme).toBe('dark');
    write('system');
    expect(getSettings().theme).toBe('system');
  });

  it('老存档里的手动值原样认回来，不会被强行改回自动', () => {
    bucket.set('ky_v1_settings', { theme: 'dark', bgDim: 'normal' });
    expect(getSettings().theme).toBe('dark');
  });

  it('认不出的值回到自动', () => {
    bucket.set('ky_v1_settings', { theme: 'AUTO', bgDim: 'normal' });
    expect(getSettings().theme).toBe('system');
    bucket.set('ky_v1_settings', { theme: 1, bgDim: 'normal' });
    expect(getSettings().theme).toBe('system');
  });
});

describe('三档预设与滑块两种操控方式', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('默认是预设模式，落在「标准」50', () => {
    const settings = getSettings();
    expect(settings.dimMode).toBe('preset');
    expect(settings.bgDim).toBe(50);
  });

  it('旧版三档字符串迁移为预设模式', () => {
    bucket.set('ky_v1_settings', { bgDim: 'soft' });
    expect(getSettings().dimMode).toBe('preset');
    bucket.set('ky_v1_settings', { bgDim: 'strong' });
    expect(getSettings().bgDim).toBe(75);
    expect(getSettings().dimMode).toBe('preset');
  });

  it('v2.4.x 的数字刻度迁移为手动模式', () => {
    bucket.set('ky_v1_settings', { bgDim: 37 });
    const settings = getSettings();
    expect(settings.bgDim).toBe(37);
    expect(settings.dimMode).toBe('custom');
  });

  it('显式写入的模式优先于推断', () => {
    bucket.set('ky_v1_settings', { bgDim: 80, dimMode: 'preset' });
    expect(getSettings().dimMode).toBe('preset');
    bucket.set('ky_v1_settings', { bgDim: 50, dimMode: 'custom' });
    expect(getSettings().dimMode).toBe('custom');
  });

  it('认不出的模式按旧数据推断', () => {
    bucket.set('ky_v1_settings', { bgDim: 'glass', dimMode: 'auto' });
    expect(getSettings().dimMode).toBe('preset');
  });
});

describe('雾化与玻璃拆成两个滑块', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('两个值默认都是 50，各自独立', () => {
    const settings = getSettings();
    expect(settings.bgDim).toBe(50);
    expect(settings.glass).toBe(50);
  });

  it('老存档只有一个 bgDim：玻璃按同一个刻度补齐，观感不变', () => {
    bucket.set('ky_v1_settings', { bgDim: 72, autoNext: false });
    const settings = getSettings();
    expect(settings.bgDim).toBe(72);
    expect(settings.glass).toBe(72);
  });

  it('写入后两个滑块互不覆盖', () => {
    saveSettings({ theme: 'system', glassMode: 'fog', bgDim: 12, glass: 88, dimMode: 'custom', autoNext: false, haptic: true, direction: 'en2zh' });
    const settings = getSettings();
    expect(settings.bgDim).toBe(12);
    expect(settings.glass).toBe(88);
  });

  it('玻璃的脏值回落默认，而不是拖累雾化', () => {
    bucket.set('ky_v1_settings', { bgDim: 30, glass: 'glass' });
    const settings = getSettings();
    expect(settings.bgDim).toBe(30);
    expect(settings.glass).toBe(50);
  });
});

describe('触感反馈开关', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('默认开启——老用户升级后手感不该突然消失', () => {
    expect(getSettings().haptic).toBe(true);
  });

  it('关掉后能读回 false', () => {
    saveSettings({ theme: 'system', glassMode: 'fog', bgDim: 50, glass: 50, dimMode: 'preset', autoNext: false, haptic: false, direction: 'en2zh' });
    expect(getSettings().haptic).toBe(false);
  });

  it('脏数据不会被当成关闭', () => {
    bucket.set('ky_v1_settings', { haptic: 'off' });
    expect(getSettings().haptic).toBe(true);
  });
});

describe('玻璃质感切换', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('默认是雾玻璃，和升级前的观感一致', () => {
    expect(getSettings().glassMode).toBe('fog');
  });

  it('切到液态玻璃后能读回', () => {
    saveSettings({ theme: 'system', glassMode: 'liquid', bgDim: 50, glass: 60, dimMode: 'preset', autoNext: false, haptic: true, direction: 'en2zh' });
    const settings = getSettings();
    expect(settings.glassMode).toBe('liquid');
    // 质感与透明度互不干扰
    expect(settings.glass).toBe(60);
  });

  it('脏值回到雾玻璃，不会留一个不存在的模式', () => {
    bucket.set('ky_v1_settings', { glassMode: 'crystal', glass: 40 });
    expect(getSettings().glassMode).toBe('fog');
    expect(getSettings().glass).toBe(40);
  });

  it('老存档没有这个字段时也按雾玻璃处理', () => {
    bucket.set('ky_v1_settings', { bgDim: 30, glass: 30, dimMode: 'preset' });
    expect(getSettings().glassMode).toBe('fog');
  });
});

describe('实验性功能总开关', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('默认关闭——新东西不该在升级后自己冒出来', () => {
    expect(getSettings().experimental).toBe(false);
  });

  it('打开后能读回，且不影响主题与触感', () => {
    saveSettings({
      theme: 'dark', glassMode: 'liquid', glass: 75, haptic: false,
      bgDim: 25, dimMode: 'preset', autoNext: false, direction: 'en2zh', experimental: true
    });
    const saved = getSettings();
    expect(saved.experimental).toBe(true);
    expect(saved.theme).toBe('dark');
    expect(saved.haptic).toBe(false);
  });

  it('脏数据不会被当成开启', () => {
    bucket.set('ky_v1_settings', { theme: 'system', experimental: 'yes' });
    expect(getSettings().experimental).toBe(false);
  });

  it('老存档没有这个字段，按关闭处理', () => {
    bucket.set('ky_v1_settings', { theme: 'light', autoNext: true });
    expect(getSettings().experimental).toBe(false);
    expect(getSettings().autoNext).toBe(true);
  });
});

describe('turnBlur 已彻底移除（v3.7.1）', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('设置对象里不再有这个字段', () => {
    expect('turnBlur' in getSettings()).toBe(false);
  });

  it('老存档里残留 true 也不会被读回来，其他字段照常', () => {
    bucket.set('ky_v1_settings', { theme: 'light', experimental: true, turnBlur: true });
    const saved = getSettings();
    expect('turnBlur' in saved).toBe(false);
    expect(saved.experimental).toBe(true);
    expect(saved.theme).toBe('light');
  });

  it('重新保存一次之后，存档里的残留字段被整体覆盖掉', () => {
    bucket.set('ky_v1_settings', { theme: 'light', turnBlur: true });
    saveSettings({ ...getSettings(), theme: 'dark' });
    const raw = bucket.get('ky_v1_settings') as Record<string, unknown>;
    expect(raw.turnBlur).toBeUndefined();
    expect(raw.theme).toBe('dark');
  });
});

describe('答题音效设置（v3.10）', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('默认关闭，答对答错都是第一种', () => {
    const s = getSettings();
    expect(s.sound).toBe(false);
    expect(s.correctSound).toBe('warm_pop');
    expect(s.wrongSound).toBe('muted_double');
  });

  it('保存后能读出开启状态和选择', () => {
    saveSettings({ ...getSettings(), sound: true, correctSound: 'triple_chime', wrongSound: 'soft_wood_tap' });
    const s = getSettings();
    expect(s.sound).toBe(true);
    expect(s.correctSound).toBe('triple_chime');
    expect(s.wrongSound).toBe('soft_wood_tap');
  });

  it('认不出的音效名回落到默认，不吞掉开启状态', () => {
    bucket.set('ky_v1_settings', { sound: true, correctSound: 'hacked', wrongSound: 'xxx' });
    const s = getSettings();
    expect(s.sound).toBe(true);
    expect(s.correctSound).toBe('warm_pop');
    expect(s.wrongSound).toBe('muted_double');
  });
});

describe('玻璃质感总开关（v3.10.1）', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('默认开启——老用户升级后观感不变', () => {
    expect(getSettings().glassEffect).toBe(true);
  });

  it('关掉后能读回，且不碰玻璃浓度那些字段', () => {
    saveSettings({ ...getSettings(), glassEffect: false, glass: 75, bgDim: 50 });
    const s = getSettings();
    expect(s.glassEffect).toBe(false);
    expect(s.glass).toBe(75);
    expect(s.bgDim).toBe(50);
  });

  it('老存档没有这个字段时按开启处理', () => {
    bucket.set('ky_v1_settings', { theme: 'light', glassMode: 'fog' });
    expect(getSettings().glassEffect).toBe(true);
  });

  it('只有明确的 false 才算关闭，脏值一律按开启', () => {
    bucket.set('ky_v1_settings', { glassEffect: 'no' });
    expect(getSettings().glassEffect).toBe(true);
    bucket.set('ky_v1_settings', { glassEffect: 0 });
    expect(getSettings().glassEffect).toBe(true);
    bucket.set('ky_v1_settings', { glassEffect: false });
    expect(getSettings().glassEffect).toBe(false);
  });
});

describe('控件渐变主题色设置', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('老存档默认星云紫，升级后观感不变', () => {
    bucket.set('ky_v1_settings', { theme: 'light', bgDim: 50 });
    expect(getSettings().accent).toBe('violet');
  });

  it('选择后能保存读回，不影响深浅色和玻璃设置', () => {
    saveSettings({ ...getSettings(), accent: 'rose', theme: 'dark', glass: 66 });
    const saved = getSettings();
    expect(saved.accent).toBe('rose');
    expect(saved.theme).toBe('dark');
    expect(saved.glass).toBe(66);
  });

  it('不存在的主题名和已删除的灰色回到默认，不把非法颜色写进界面', () => {
    bucket.set('ky_v1_settings', { accent: 'hacked' });
    expect(getSettings().accent).toBe('violet');
    bucket.set('ky_v1_settings', { accent: 'slate' });
    expect(getSettings().accent).toBe('violet');
  });
});

describe('切换下一题自动朗读设置', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('默认关闭——避免打扰未准备离线语音或习惯静音的用户', () => {
    expect(getSettings().autoSpeak).toBe(false);
  });

  it('打开保存后能读回，且不影响自动下一题、主题与方向字段', () => {
    saveSettings({
      ...getSettings(),
      autoSpeak: true,
      autoNext: true,
      theme: 'dark',
      direction: 'zh2en'
    });
    const saved = getSettings();
    expect(saved.autoSpeak).toBe(true);
    expect(saved.autoNext).toBe(true);
    expect(saved.theme).toBe('dark');
    expect(saved.direction).toBe('zh2en');
  });

  it('老存档没有 autoSpeak 字段或为脏值时按关闭处理', () => {
    bucket.set('ky_v1_settings', { theme: 'light', autoNext: true });
    expect(getSettings().autoSpeak).toBe(false);
    bucket.set('ky_v1_settings', { autoSpeak: 'yes' });
    expect(getSettings().autoSpeak).toBe(false);
    bucket.set('ky_v1_settings', { autoSpeak: 1 });
    expect(getSettings().autoSpeak).toBe(false);
  });

  it('导出与导入备份正确往返保留 autoSpeak 状态，旧备份缺省按关闭处理', () => {
    saveSettings({ ...getSettings(), autoSpeak: true });
    const exportedTrue = exportBackup();
    bucket.clear();
    importBackup(exportedTrue);
    expect(getSettings().autoSpeak).toBe(true);

    saveSettings({ ...getSettings(), autoSpeak: false });
    const exportedFalse = exportBackup();
    bucket.set('ky_v1_settings', { ...getSettings(), autoSpeak: true });
    importBackup(exportedFalse);
    expect(getSettings().autoSpeak).toBe(false);

    const legacy = JSON.parse(exportedFalse);
    delete legacy.data.settings.autoSpeak;
    bucket.set('ky_v1_settings', { ...getSettings(), autoSpeak: true });
    importBackup(JSON.stringify(legacy));
    expect(getSettings().autoSpeak).toBe(false);
  });
});

describe('学习应援设置（cheerEnabled / cheerStyle / cheerCustom）', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('默认值：开启 + catgirl + 空自定义台词', () => {
    const s = getSettings();
    expect(s.cheerEnabled).toBe(true);
    expect(s.cheerStyle).toBe('catgirl');
    expect(s.cheerCustom).toEqual({ combo: '', record: '', stumble: '', streak: '' });
  });

  it('保存后能完整读回，仅明确 false 才关闭，脏值兜底', () => {
    saveSettings({
      ...getSettings(),
      cheerEnabled: false,
      cheerStyle: 'coach',
      cheerCustom: { combo: '冲啊', record: '新高', stumble: '稳住', streak: '坚持' }
    });
    const saved = getSettings();
    expect(saved.cheerEnabled).toBe(false);
    expect(saved.cheerStyle).toBe('coach');
    expect(saved.cheerCustom).toEqual({ combo: '冲啊', record: '新高', stumble: '稳住', streak: '坚持' });

    bucket.set('ky_v1_settings', {
      cheerEnabled: 'off',
      cheerStyle: 'invalid',
      cheerCustom: { combo: 'ok', record: 42 }
    });
    const dirty = getSettings();
    expect(dirty.cheerEnabled).toBe(true);
    expect(dirty.cheerStyle).toBe('catgirl');
    expect(dirty.cheerCustom).toEqual({ combo: 'ok', record: '', stumble: '', streak: '' });
  });

  it('导入导出备份正确往返保留应援配置，老备份缺失时沿用本机', () => {
    saveSettings({
      ...getSettings(),
      cheerEnabled: false,
      cheerStyle: 'custom',
      cheerCustom: { combo: '线1\n线2', record: '破啦', stumble: '没事', streak: '第{streak}天' }
    });
    const exported = exportBackup();
    bucket.clear();
    importBackup(exported);
    const restored = getSettings();
    expect(restored.cheerEnabled).toBe(false);
    expect(restored.cheerStyle).toBe('custom');
    expect(restored.cheerCustom).toEqual({
      combo: '线1\n线2',
      record: '破啦',
      stumble: '没事',
      streak: '第{streak}天'
    });

    const legacy = JSON.parse(exported);
    delete legacy.data.settings.cheerEnabled;
    delete legacy.data.settings.cheerStyle;
    delete legacy.data.settings.cheerCustom;
    importBackup(JSON.stringify(legacy));
    const afterLegacy = getSettings();
    expect(afterLegacy.cheerEnabled).toBe(false);
    expect(afterLegacy.cheerStyle).toBe('custom');
    expect(afterLegacy.cheerCustom.combo).toBe('线1\n线2');
  });
});

describe('BGM 心情自动切换设置与 store 动作', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('默认值：关闭 + 空曲目池', () => {
    const s = getSettings();
    expect(s.bgmAutoSwitch).toBe(false);
    expect(s.bgmChillIds).toEqual([]);
    expect(s.bgmHypeIds).toEqual([]);
  });

  it('保存后读回并对字符串数组去重清洗', () => {
    bucket.set('ky_v1_settings', {
      bgmAutoSwitch: 'yes',
      bgmChillIds: ['c1', ' c1 ', '', 123, 'c2'],
      bgmHypeIds: ['h1', null, 'h2', 'h1']
    });
    const dirty = getSettings();
    expect(dirty.bgmAutoSwitch).toBe(false);
    expect(dirty.bgmChillIds).toEqual(['c1', 'c2']);
    expect(dirty.bgmHypeIds).toEqual(['h1', 'h2']);

    saveSettings({
      ...dirty,
      bgmAutoSwitch: true,
      bgmChillIds: ['c1', 'c2'],
      bgmHypeIds: ['h1']
    });
    const saved = getSettings();
    expect(saved.bgmAutoSwitch).toBe(true);
    expect(saved.bgmChillIds).toEqual(['c1', 'c2']);
    expect(saved.bgmHypeIds).toEqual(['h1']);
  });

  it('导出与导入备份正确往返保留 bgmAutoSwitch / bgmChillIds / bgmHypeIds', () => {
    saveSettings({
      ...getSettings(),
      bgmAutoSwitch: true,
      bgmChillIds: ['c1', 'c2'],
      bgmHypeIds: ['h1']
    });
    const exported = exportBackup();
    bucket.clear();
    importBackup(exported);
    const restored = getSettings();
    expect(restored.bgmAutoSwitch).toBe(true);
    expect(restored.bgmChillIds).toEqual(['c1', 'c2']);
    expect(restored.bgmHypeIds).toEqual(['h1']);

    const legacy = JSON.parse(exported);
    delete legacy.data.settings.bgmAutoSwitch;
    delete legacy.data.settings.bgmChillIds;
    delete legacy.data.settings.bgmHypeIds;
    importBackup(JSON.stringify(legacy));
    const afterLegacy = getSettings();
    expect(afterLegacy.bgmAutoSwitch).toBe(true);
    expect(afterLegacy.bgmChillIds).toEqual(['c1', 'c2']);
    expect(afterLegacy.bgmHypeIds).toEqual(['h1']);
  });

  it('toggleTrackMood 支持单选、双选与独立取消及 pruneBgmMoodIds 清理', async () => {
    const { createPinia, setActivePinia } = await import('pinia');
    const { useSettingsStore } = await import('@/stores/settings');
    setActivePinia(createPinia());
    const store = useSettingsStore();

    store.setBgmAutoSwitch(true);
    expect(store.bgmAutoSwitch).toBe(true);
    expect(getSettings().bgmAutoSwitch).toBe(true);

    // 单选舒缓
    store.toggleTrackMood('t1', 'chill');
    expect(store.bgmChillIds).toEqual(['t1']);
    expect(store.bgmHypeIds).toEqual([]);

    // 再点燃曲：支持双选，两池互不清空
    store.toggleTrackMood('t1', 'hype');
    expect(store.bgmChillIds).toEqual(['t1']);
    expect(store.bgmHypeIds).toEqual(['t1']);

    // 独立取消舒缓，燃曲保留
    store.toggleTrackMood('t1', 'chill');
    expect(store.bgmChillIds).toEqual([]);
    expect(store.bgmHypeIds).toEqual(['t1']);

    // 再点燃曲则完全取消
    store.toggleTrackMood('t1', 'hype');
    expect(store.bgmChillIds).toEqual([]);
    expect(store.bgmHypeIds).toEqual([]);

    store.toggleTrackMood('c_keep', 'chill');
    store.toggleTrackMood('c_drop', 'chill');
    store.toggleTrackMood('h_drop', 'hype');
    store.pruneBgmMoodIds(new Set(['c_keep']));
    expect(store.bgmChillIds).toEqual(['c_keep']);
    expect(store.bgmHypeIds).toEqual([]);
    expect(getSettings().bgmChillIds).toEqual(['c_keep']);
    expect(getSettings().bgmHypeIds).toEqual([]);
  });
});

describe('AI 复杂度预设、工具联动与联网查设密钥保护', () => {
  beforeEach(() => {
    bucket.clear();
    const classList = { toggle: () => {}, add: () => {}, remove: () => {} };
    const style = { colorScheme: '', setProperty: () => {}, removeProperty: () => {} };
    vi.stubGlobal('window', {
      matchMedia: () => ({ matches: false, addEventListener: () => {} }),
      addEventListener: () => {}
    });
    vi.stubGlobal('document', {
      documentElement: { dataset: {}, style, classList },
      querySelector: () => null
    });
  });

  it('默认值：悬浮球开、standard 预设（5 个只读工具含联网搜索）、联网查设关', async () => {
    const { createPinia, setActivePinia } = await import('pinia');
    const { useSettingsStore } = await import('@/stores/settings');
    setActivePinia(createPinia());
    const store = useSettingsStore();
    store.init();

    expect(store.aiOrbEnabled).toBe(true);
    expect(store.aiComplexityPreset).toBe('standard');
    expect(store.activeAiToolCount).toBe(5);
    expect(store.activeAiToolIds).toEqual([
      'get_study_summary',
      'get_current_context',
      'lookup_word_location',
      'get_exam_mistakes',
      'web_search'
    ]);
    expect(store.webSearchEnabled).toBe(false);
    expect(store.webSearchProvider).toBe('tavily');
    expect(store.webSearchEndpoint).toBe('');
    expect(store.webSearchKey).toBe('');
  });

  it('三档预设一键切换与单项微调自动联动 custom / 恢复预设名', async () => {
    const { createPinia, setActivePinia } = await import('pinia');
    const { useSettingsStore } = await import('@/stores/settings');
    setActivePinia(createPinia());
    const store = useSettingsStore();
    store.init();

    store.setAiComplexityPreset('lite');
    expect(store.aiComplexityPreset).toBe('lite');
    expect(store.activeAiToolCount).toBe(0);
    expect(getSettings().aiComplexityPreset).toBe('lite');

    store.setAiComplexityPreset('pro');
    expect(store.aiComplexityPreset).toBe('pro');
    expect(store.activeAiToolCount).toBe(10);
    expect(store.aiFeatures.webSearchLore).toBe(true);

    // 关闭单个工具 -> 自动识别为 custom
    store.setAiToolEnabled('favorite_passage', false);
    expect(store.aiComplexityPreset).toBe('custom');
    expect(store.activeAiToolCount).toBe(9);

    // 重新打开 -> 自动恢复为 pro
    store.setAiToolEnabled('favorite_passage', true);
    expect(store.aiComplexityPreset).toBe('pro');
    expect(store.activeAiToolCount).toBe(10);

    // 关闭写入分组总开关 -> custom，且运行时只剩 5 个只读工具，子项勾选记忆保留
    store.setAiFeature('aiWriteToolsEnabled', false);
    expect(store.aiComplexityPreset).toBe('custom');
    expect(store.activeAiToolCount).toBe(5);
    expect(store.aiFeatures.aiEnabledTools.favorite_word).toBe(true);

    // 切回 standard 并确认 aiOrbEnabled 独立落盘
    store.setAiOrbEnabled(false);
    store.setAiComplexityPreset('standard');
    expect(store.aiOrbEnabled).toBe(false);
    expect(store.aiComplexityPreset).toBe('standard');
    const saved = getSettings();
    expect(saved.aiOrbEnabled).toBe(false);
    expect(saved.aiComplexityPreset).toBe('standard');
  });

  it('exportBackup 剥离 webSearchKey，importBackup 在备份为空时保留本机密钥且兼容老备份', async () => {
    const { createPinia, setActivePinia } = await import('pinia');
    const { useSettingsStore } = await import('@/stores/settings');
    setActivePinia(createPinia());
    const store = useSettingsStore();
    store.init();

    store.setAiOrbEnabled(false);
    store.setAiComplexityPreset('pro');
    store.setWebSearchConfig({
      webSearchEnabled: true,
      webSearchProvider: 'custom',
      webSearchEndpoint: 'https://search.example.com/api',
      webSearchKey: 'tvly-secret-12345'
    });

    const exported = exportBackup();
    const parsed = JSON.parse(exported);
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.data.settings.webSearchKey).toBe('');
    expect(parsed.data.settings.webSearchProvider).toBe('custom');
    expect(parsed.data.settings.webSearchEndpoint).toBe('https://search.example.com/api');
    expect(parsed.data.settings.aiComplexityPreset).toBe('pro');

    // 本机保留密钥时导入刚导出的备份（webSearchKey 为空）-> 保留本机密钥
    importBackup(exported);
    expect(getSettings().webSearchKey).toBe('tvly-secret-12345');
    expect(getSettings().webSearchProvider).toBe('custom');
    expect(getSettings().aiComplexityPreset).toBe('pro');
    expect(getSettings().aiOrbEnabled).toBe(false);

    // 备份不含 AI / 联网查设新字段时 -> 老备份向后兼容，保留本机当前配置
    const legacy = JSON.parse(exported);
    delete legacy.data.settings.aiOrbEnabled;
    delete legacy.data.settings.aiComplexityPreset;
    delete legacy.data.settings.aiFeatures;
    delete legacy.data.settings.webSearchEnabled;
    delete legacy.data.settings.webSearchProvider;
    delete legacy.data.settings.webSearchEndpoint;
    delete legacy.data.settings.webSearchKey;
    importBackup(JSON.stringify(legacy));
    const afterLegacy = getSettings();
    expect(afterLegacy.aiOrbEnabled).toBe(false);
    expect(afterLegacy.aiComplexityPreset).toBe('pro');
    expect(afterLegacy.webSearchEnabled).toBe(true);
    expect(afterLegacy.webSearchKey).toBe('tvly-secret-12345');
  });

  it('老存档缺省 aiOrbEnabled / aiFeatures 时安全回落默认值', () => {
    bucket.set('ky_v1_settings', { theme: 'dark', bgDim: 40 });
    const s = getSettings();
    expect(s.aiOrbEnabled).toBe(true);
    expect(s.aiComplexityPreset).toBe('standard');
    expect(s.webSearchEnabled).toBe(false);
    expect(s.webSearchProvider).toBe('tavily');
    expect(s.webSearchKey).toBe('');

    bucket.set('ky_v1_settings', { aiOrbEnabled: 'no', webSearchProvider: 'unknown' });
    const dirty = getSettings();
    expect(dirty.aiOrbEnabled).toBe(true);
    expect(dirty.webSearchProvider).toBe('tavily');
  });
});

describe('已学会闭环（knownWords）与 AI 助记（wordAiNotes）持久化及备份往返', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('sanitizeKnownWords 兼容数组与对象，sanitizeWordAiNotes 限制长度与来源', async () => {
    const {
      sanitizeKnownWords,
      getKnownWords,
      saveKnownWords,
      sanitizeWordAiNotes,
      getWordAiNotes,
      saveWordAiNotes
    } = await import('@/utils/storage');

    expect(sanitizeKnownWords([1, 2, 2, 0, -3, 1.5, 'x'])).toEqual({ '1': 0, '2': 0 });
    expect(sanitizeKnownWords({ '1': 1234.9, '0': 100, bad: 200, '3': -5 })).toEqual({ '1': 1234, '3': 0 });

    saveKnownWords({ '10': 5000, '20': 6000 });
    expect(getKnownWords()).toEqual({ '10': 5000, '20': 6000 });

    const longText = 'A'.repeat(4500);
    const cleanedNotes = sanitizeWordAiNotes({
      '1': { content: `  ${longText}  `, updatedAt: 999.8, source: 'cloud' },
      '2': { content: '   ', updatedAt: 100, source: 'local' },
      '3': { content: 'ok', updatedAt: 200, source: 'unknown' },
      '0': { content: 'bad key', updatedAt: 1, source: 'local' }
    });
    expect(cleanedNotes['1'].content.length).toBe(4000);
    expect(cleanedNotes['1'].updatedAt).toBe(999);
    expect(cleanedNotes['1'].source).toBe('cloud');
    expect(cleanedNotes['2']).toBeUndefined();
    expect(cleanedNotes['3']).toEqual({ content: 'ok', updatedAt: 200, source: 'local' });
    expect(cleanedNotes['0']).toBeUndefined();

    saveWordAiNotes(cleanedNotes);
    expect(getWordAiNotes()).toEqual(cleanedNotes);
  });

  it('答错 / 我蒙的 / recordMistake 自动把词从已学会拉回未学会，且记录复习时间戳', async () => {
    const { createPinia, setActivePinia } = await import('pinia');
    const { useProgressStore } = await import('@/stores/progress');
    const { getKnownWords, getWordAiNotes } = await import('@/utils/storage');
    setActivePinia(createPinia());
    const store = useProgressStore();
    store.init();

    // 已学会切换与落盘
    expect(store.isWordKnown(1)).toBe(false);
    expect(store.toggleWordKnown(1)).toBe(true);
    expect(store.isWordKnown(1)).toBe(true);
    expect(getKnownWords()['1']).toBeGreaterThan(0);

    // gradeWord('forgot') 自动拉回未学会，并写入 lastReviewedAt 与 recentReviews
    const forgotCard = store.gradeWord(1, 'forgot') as { lastReviewedAt?: number; recentReviews?: number[] };
    expect(store.isWordKnown(1)).toBe(false);
    expect(getKnownWords()['1']).toBeUndefined();
    expect(forgotCard.lastReviewedAt).toBeGreaterThan(0);
    expect(forgotCard.recentReviews?.length).toBe(1);

    // guessWord('我蒙的') 自动拉回未学会，并追加 recentReviews
    store.markWordKnown(1);
    expect(store.isWordKnown(1)).toBe(true);
    const guessCard = store.guessWord(1) as { lastReviewedAt?: number; recentReviews?: number[] };
    expect(store.isWordKnown(1)).toBe(false);
    expect(guessCard.lastReviewedAt).toBeGreaterThan(0);
    expect(guessCard.recentReviews?.length).toBe(2);

    // recordMistake('quiz') 返回 true 表示拉回成功，再次调用返回 false
    store.markWordKnown(2);
    expect(store.recordMistake(2, 'quiz')).toBe(true);
    expect(store.isWordKnown(2)).toBe(false);
    expect(store.recordMistake(2, 'quiz')).toBe(false);

    // AI 助记增删改查与排序
    store.saveWordAiNote(1, '词根 ambi 表示双向', 'cloud');
    store.saveWordAiNote(2, '谐音联想', 'local');
    expect(store.getWordAiNote(1)?.content).toBe('词根 ambi 表示双向');
    expect(store.getWordAiNote(1)?.source).toBe('cloud');
    expect(store.allAiNoteWordIds).toHaveLength(2);
    expect(store.aiNoteWords).toHaveLength(2);
    expect(getWordAiNotes()['1'].content).toBe('词根 ambi 表示双向');

    store.deleteWordAiNote(1);
    expect(store.getWordAiNote(1)).toBeNull();
    expect(getWordAiNotes()['1']).toBeUndefined();
  });

  it('exportBackup / importBackup 往返保留 knownWords 与 wordAiNotes，并兼容老备份', async () => {
    const { saveKnownWords, getKnownWords, saveWordAiNotes, getWordAiNotes } = await import('@/utils/storage');

    saveKnownWords({ '1': 1111, '2': 2222 });
    saveWordAiNotes({
      '1': { content: '云端助记', updatedAt: 3333, source: 'cloud' },
      '2': { content: '本地助记', updatedAt: 4444, source: 'local' }
    });

    const exported = exportBackup();
    bucket.clear();
    importBackup(exported);

    expect(getKnownWords()).toEqual({ '1': 1111, '2': 2222 });
    expect(getWordAiNotes()).toEqual({
      '1': { content: '云端助记', updatedAt: 3333, source: 'cloud' },
      '2': { content: '本地助记', updatedAt: 4444, source: 'local' }
    });

    // 老备份不含 knownWords / wordAiNotes 字段时不冲掉本机数据
    const legacy = JSON.parse(exported);
    delete legacy.data.knownWords;
    delete legacy.data.wordAiNotes;
    importBackup(JSON.stringify(legacy));
    expect(getKnownWords()).toEqual({ '1': 1111, '2': 2222 });
    expect(getWordAiNotes()['1'].content).toBe('云端助记');
  });
});

describe('AI 输出长度档位、自定义 token 与场景解析', () => {
  beforeEach(() => {
    bucket.clear();
    const classList = { toggle: () => {}, add: () => {}, remove: () => {} };
    const style = { colorScheme: '', setProperty: () => {}, removeProperty: () => {} };
    vi.stubGlobal('window', {
      matchMedia: () => ({ matches: false, addEventListener: () => {} }),
      addEventListener: () => {}
    });
    vi.stubGlobal('document', {
      documentElement: { dataset: {}, style, classList },
      querySelector: () => null
    });
  });

  it('默认 standard / 4096，三档切换同步 aiMaxTokens 并正确解析各场景', async () => {
    const { createPinia, setActivePinia } = await import('pinia');
    const { useSettingsStore } = await import('@/stores/settings');
    setActivePinia(createPinia());
    const store = useSettingsStore();
    store.init();

    expect(store.aiOutputLength).toBe('standard');
    expect(store.aiMaxTokens).toBe(4096);
    expect(store.resolvedCloudMaxTokens('chat')).toBe(4096);
    expect(store.resolvedCloudMaxTokens('exam')).toBe(6144);
    expect(store.resolvedLocalPredict).toBe(1024);

    store.setAiOutputLength('concise');
    expect(store.aiOutputLength).toBe('concise');
    expect(store.aiMaxTokens).toBe(1536);
    expect(store.resolvedCloudMaxTokens('chat')).toBe(1536);
    expect(store.resolvedCloudMaxTokens('helper')).toBe(1536);
    expect(store.resolvedCloudMaxTokens('exam')).toBe(4096);
    expect(store.resolvedLocalPredict).toBe(512);
    expect(getSettings().aiOutputLength).toBe('concise');
    expect(getSettings().aiMaxTokens).toBe(1536);

    store.setAiOutputLength('long');
    expect(store.aiOutputLength).toBe('long');
    expect(store.aiMaxTokens).toBe(8192);
    expect(store.resolvedCloudMaxTokens('orb')).toBe(8192);
    expect(store.resolvedCloudMaxTokens('exam')).toBe(8192);
    expect(store.resolvedLocalPredict).toBe(2048);
  });

  it('自定义 aiMaxTokens 自动切换 custom、钳制越界值并可回对齐预设', async () => {
    const { createPinia, setActivePinia } = await import('pinia');
    const { useSettingsStore } = await import('@/stores/settings');
    setActivePinia(createPinia());
    const store = useSettingsStore();
    store.init();

    store.setAiMaxTokens(6000);
    expect(store.aiOutputLength).toBe('custom');
    expect(store.aiMaxTokens).toBe(6000);
    expect(store.resolvedCloudMaxTokens('chat')).toBe(6000);
    expect(store.resolvedCloudMaxTokens('exam')).toBe(6000);
    expect(store.resolvedLocalPredict).toBe(2048);

    store.setAiMaxTokens(100);
    expect(store.aiMaxTokens).toBe(512);
    expect(store.aiOutputLength).toBe('custom');
    expect(store.resolvedCloudMaxTokens('exam')).toBe(4096);
    expect(store.resolvedLocalPredict).toBe(512);

    store.setAiMaxTokens(99999);
    expect(store.aiMaxTokens).toBe(65536);
    expect(store.aiOutputLength).toBe('custom');

    store.setAiMaxTokens(4096);
    expect(store.aiOutputLength).toBe('standard');
    expect(store.aiMaxTokens).toBe(4096);

    store.setAiMaxTokens(10240);
    bucket.set('ky_v1_settings', { ...getSettings() });
    store.restore();
    expect(store.aiOutputLength).toBe('custom');
    expect(store.aiMaxTokens).toBe(10240);
  });

  it('旧存档与旧备份安全回落默认值，新字段完整往返备份', () => {
    bucket.set('ky_v1_settings', { theme: 'light', bgDim: 50 });
    expect(getSettings().aiOutputLength).toBe('standard');
    expect(getSettings().aiMaxTokens).toBe(4096);

    bucket.set('ky_v1_settings', { aiOutputLength: 'invalid', aiMaxTokens: -10 });
    expect(getSettings().aiOutputLength).toBe('standard');
    expect(getSettings().aiMaxTokens).toBe(4096);

    bucket.set('ky_v1_settings', { aiOutputLength: 'concise' });
    expect(getSettings().aiOutputLength).toBe('concise');
    expect(getSettings().aiMaxTokens).toBe(1536);

    saveSettings({ ...getSettings(), aiOutputLength: 'custom', aiMaxTokens: 7000 });
    const exported = exportBackup();
    bucket.clear();
    importBackup(exported);
    expect(getSettings().aiOutputLength).toBe('custom');
    expect(getSettings().aiMaxTokens).toBe(7000);

    // 备份不含输出长度字段时保留本机值
    const legacy = JSON.parse(exported);
    delete legacy.data.settings.aiOutputLength;
    delete legacy.data.settings.aiMaxTokens;
    importBackup(JSON.stringify(legacy));
    expect(getSettings().aiOutputLength).toBe('custom');
    expect(getSettings().aiMaxTokens).toBe(7000);

    // 备份仅带预设档位时自动对齐对应 token 上限
    const presetOnly = JSON.parse(exported);
    presetOnly.data.settings.aiOutputLength = 'long';
    delete presetOnly.data.settings.aiMaxTokens;
    importBackup(JSON.stringify(presetOnly));
    expect(getSettings().aiOutputLength).toBe('long');
    expect(getSettings().aiMaxTokens).toBe(8192);
  });
});

describe('多套云端配置管理与备份零 API Key 泄漏审计', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('exportBackup 严格零泄漏：不导出 ky_v1_ai / profiles / 任何云端或联网密钥', async () => {
    const { createPinia, setActivePinia } = await import('pinia');
    const { useLabStore } = await import('@/stores/lab');
    setActivePinia(createPinia());
    const lab = useLabStore();
    lab.init();

    const secretA = 'sk-secret-gemini-987654321';
    const secretB = 'sk-secret-deepseek-123456789';
    const secretSearch = 'tvly-secret-search-555555';

    lab.saveCloudProfile({
      name: 'Gemini 主力',
      apiKey: secretA,
      apiBase: 'https://generativelanguage.googleapis.com/v1beta/openai',
      model: 'gemini-3.5-flash-lite',
      modelsCache: ['gemini-3.5-flash-lite', 'gemini-2.5-pro']
    });
    lab.saveCloudProfile({
      name: 'DeepSeek 备胎',
      apiKey: secretB,
      apiBase: 'https://api.deepseek.com',
      model: 'deepseek-flash'
    });
    saveSettings({
      ...getSettings(),
      webSearchEnabled: true,
      webSearchKey: secretSearch
    });

    const exported = exportBackup();
    const parsed = JSON.parse(exported);
    expect(exported).not.toContain(secretA);
    expect(exported).not.toContain(secretB);
    expect(exported).not.toContain(secretSearch);
    expect(exported).not.toContain('ky_v1_ai');
    expect(exported).not.toContain('activeProfileId');
    expect(parsed.data.settings.webSearchKey).toBe('');
    expect(parsed.data.profiles).toBeUndefined();
    expect(parsed.data.ai).toBeUndefined();

    // 导入备份不会覆盖本机多配置
    importBackup(exported);
    const storedAi = bucket.get('ky_v1_ai') as { profiles?: Array<{ apiKey: string }> };
    expect(storedAi.profiles?.map((p) => p.apiKey)).toEqual([secretA, secretB]);
  });

  it('旧单配置无损迁移、saveCloud 兼容及多配置增删切复制缓存闭环', async () => {
    const { createPinia, setActivePinia } = await import('pinia');
    const { useLabStore } = await import('@/stores/lab');

    // 模拟老版本单配置存档（无 profiles 与 activeProfileId）
    bucket.set('ky_v1_ai', {
      provider: 'cloud',
      network: true,
      apiKey: 'sk-legacy-deepseek-key',
      apiBase: 'https://api.deepseek.com',
      model: 'deepseek-flash',
      guideAt: 0,
      decidedAt: 1000
    });

    setActivePinia(createPinia());
    const lab = useLabStore();
    lab.init();

    // 自动迁移为第一条配置且保持顶层镜像
    expect(lab.cloudProfiles).toHaveLength(1);
    expect(lab.activeCloudProfile?.apiKey).toBe('sk-legacy-deepseek-key');
    expect(lab.ai.apiKey).toBe('sk-legacy-deepseek-key');
    expect(lab.ai.activeProfileId).toBe(lab.cloudProfiles[0].id);

    // saveCloud 向后兼容：更新当前激活配置并保持其 ID
    const migratedId = lab.cloudProfiles[0].id;
    const compatRes = lab.saveCloud('sk-legacy-updated', 'https://api.deepseek.com', 'deepseek-reasoner');
    expect(compatRes.ok).toBe(true);
    expect(lab.cloudProfiles).toHaveLength(1);
    expect(lab.cloudProfiles[0].id).toBe(migratedId);
    expect(lab.ai.apiKey).toBe('sk-legacy-updated');
    expect(lab.ai.model).toBe('deepseek-reasoner');

    // 校验拦截非法参数
    expect(lab.saveCloudProfile({ name: '空Key', apiKey: '', apiBase: 'https://api.openai.com/v1', model: 'gpt-4o-mini' }).ok).toBe(false);
    expect(lab.saveCloudProfile({ name: '错URL', apiKey: 'sk-ok', apiBase: 'not-a-url', model: 'gpt-4o-mini' }).ok).toBe(false);

    // 新增第二套配置并自动激活
    const created = lab.saveCloudProfile({
      name: 'Gemini 主力',
      apiKey: 'AIza-test-gemini-key',
      apiBase: 'https://generativelanguage.googleapis.com/v1beta/openai',
      model: 'gemini-3.5-flash-lite'
    });
    expect(created.ok).toBe(true);
    expect(created.profileId).toBeTruthy();
    expect(lab.cloudProfiles).toHaveLength(2);
    expect(lab.activeCloudProfile?.id).toBe(created.profileId);
    expect(lab.ai.provider).toBe('cloud');
    expect(lab.ai.apiKey).toBe('AIza-test-gemini-key');

    // 缓存模型列表（去重清洗）并落盘
    lab.updateProfileModelsCache(created.profileId!, ['gemini-3.5-flash-lite', ' gemini-3.5-flash-lite ', 'gemini-2.5-pro', 'bad model']);
    expect(lab.activeCloudProfile?.modelsCache).toEqual(['gemini-3.5-flash-lite', 'gemini-2.5-pro']);

    // 切换配置
    expect(lab.selectCloudProfile('missing')).toBe(false);
    expect(lab.selectCloudProfile(migratedId)).toBe(true);
    expect(lab.activeCloudProfile?.id).toBe(migratedId);
    expect(lab.ai.apiKey).toBe('sk-legacy-updated');

    // 复制配置（自动命名副本 + 克隆 modelsCache）
    expect(lab.duplicateCloudProfile('missing')).toBeNull();
    const copy1 = lab.duplicateCloudProfile(created.profileId!);
    const copy2 = lab.duplicateCloudProfile(created.profileId!);
    expect(copy1?.name).toBe('Gemini 主力 (副本)');
    expect(copy1?.modelsCache).toEqual(['gemini-3.5-flash-lite', 'gemini-2.5-pro']);
    expect(copy2?.name).toBe('Gemini 主力 (副本 2)');
    expect(lab.cloudProfiles).toHaveLength(4);

    // 删除当前激活项 -> 自动切回剩余第一条
    lab.deleteCloudProfile(migratedId);
    expect(lab.cloudProfiles).toHaveLength(3);
    expect(lab.activeCloudProfile?.id).toBe(created.profileId);
    expect(lab.ai.apiKey).toBe('AIza-test-gemini-key');

    // 全部删空 -> 安全清空顶层 apiKey/model/activeProfileId
    const remainingIds = lab.cloudProfiles.map((p) => p.id);
    for (const id of remainingIds) lab.deleteCloudProfile(id);
    expect(lab.cloudProfiles).toEqual([]);
    expect(lab.activeCloudProfile).toBeNull();
    expect(lab.ai.activeProfileId).toBe('');
    expect(lab.ai.apiKey).toBe('');
    expect(lab.ai.model).toBe('gpt-4o-mini');
  });
});

describe('AI 回复收藏与小剧场收藏持久化、备份往返与零泄漏审计', () => {
  beforeEach(() => {
    bucket.clear();
  });

  it('sanitizeFavoriteAiReplies 与 sanitizeFavoriteStories 防脏、去重、排序并限制 200 条', async () => {
    const {
      sanitizeFavoriteAiReplies,
      sanitizeFavoriteStories
    } = await import('@/utils/storage');

    const overflowReplies = Array.from({ length: 205 }, (_, idx) => ({
      id: `r_${idx}`,
      content: `内容 ${idx}`,
      createdAt: idx,
      favoritedAt: idx
    }));
    const cappedReplies = sanitizeFavoriteAiReplies([
      ...overflowReplies,
      { id: 'dup_id', content: '  内容   204  ', createdAt: 999, favoritedAt: 100 }, // 与 r_204 归一化正文重复
      { id: 'r_204', content: '重复 ID', createdAt: 1, favoritedAt: 1 },
      { id: ' ', content: '无效ID', createdAt: 1, favoritedAt: 1 },
      { id: 'empty', content: '   ', createdAt: 1, favoritedAt: 1 },
      { id: 'meta', content: 'A'.repeat(17000), createdAt: 500, favoritedAt: 999, contextLabel: '  真题精读  ', model: '  gpt-4o  ', source: 'orb' },
      { id: 'bad_source', content: '来源非法测试', createdAt: 10, favoritedAt: 998, source: 'unknown' }
    ]);
    expect(cappedReplies).toHaveLength(200);
    expect(cappedReplies[0].id).toBe('meta');
    expect(cappedReplies[0].content.length).toBe(16000);
    expect(cappedReplies[0].contextLabel).toBe('真题精读');
    expect(cappedReplies[0].model).toBe('gpt-4o');
    expect(cappedReplies[0].source).toBe('orb');
    expect(cappedReplies[1].id).toBe('bad_source');
    expect(cappedReplies[1].source).toBeUndefined();
    expect(cappedReplies.some((item) => item.id === 'dup_id')).toBe(false);

    const overflowStories = Array.from({ length: 205 }, (_, idx) => ({
      id: `s_${idx}`,
      createdAt: idx,
      favoritedAt: idx,
      style: 'invalid',
      wordIds: [1, 1, 0, -2, 3],
      words: [' alpha ', '', 'beta'],
      content: `故事正文 ${idx}`
    }));
    const cappedStories = sanitizeFavoriteStories([
      ...overflowStories,
      { id: 's_204', createdAt: 1, favoritedAt: 1, style: 'suspense', wordIds: [9], words: ['x'], content: '重复 id' },
      { id: 'bad', createdAt: 1, favoritedAt: 1, style: 'office', wordIds: [], words: [], content: '   ' }
    ]);
    expect(cappedStories).toHaveLength(200);
    expect(cappedStories[0].id).toBe('s_204');
    expect(cappedStories[0].style).toBe('catgirl');
    expect(cappedStories[0].wordIds).toEqual([1, 3]);
    expect(cappedStories[0].words).toEqual(['alpha', 'beta']);
  });

  it('progress store 支持 AI 回复与小剧场收藏增删切查及归一化匹配', async () => {
    const { createPinia, setActivePinia } = await import('pinia');
    const { useProgressStore } = await import('@/stores/progress');
    const { getFavoriteAiReplies, getFavoriteStories } = await import('@/utils/storage');

    setActivePinia(createPinia());
    const store = useProgressStore();
    store.init();

    // AI 回复收藏 toggle / find / is / remove
    expect(store.toggleFavoriteAiReply({ id: 'msg-1', content: 'abandon 表示放弃', contextLabel: '背词页', model: 'gemini', source: 'panel' })).toBe(true);
    expect(store.isAiReplyFavorite('msg-1')).toBe(true);
    expect(store.isAiReplyFavorite('  abandon   表示放弃 ')).toBe(true);
    expect(store.findFavoriteAiReply('abandon 表示放弃')?.id).toBe('msg-1');
    expect(getFavoriteAiReplies()).toHaveLength(1);

    // 通过归一化 content 再次 toggle 应取消收藏
    expect(store.toggleFavoriteAiReply({ content: 'abandon   表示放弃' })).toBe(false);
    expect(store.isAiReplyFavorite('msg-1')).toBe(false);
    expect(getFavoriteAiReplies()).toHaveLength(0);

    // removeFavoriteAiReply
    store.toggleFavoriteAiReply({ id: 'msg-2', content: 'second reply', source: 'orb' });
    expect(store.favoriteAiReplies).toHaveLength(1);
    store.removeFavoriteAiReply('msg-2');
    expect(store.favoriteAiReplies).toHaveLength(0);
    expect(getFavoriteAiReplies()).toHaveLength(0);

    // 小剧场收藏 toggle / is / remove
    const story = {
      id: 'story-1',
      createdAt: 1000,
      style: 'suspense' as const,
      wordIds: [1, 2],
      words: ['abandon', 'ability'],
      content: '雨夜里他没有 abandon 自己的 ability。'
    };
    expect(store.toggleFavoriteStory(story)).toBe(true);
    expect(store.isStoryFavorite('story-1')).toBe(true);
    expect(store.isStoryFavorite('雨夜里他没有   abandon 自己的 ability。')).toBe(true);
    expect(getFavoriteStories()).toHaveLength(1);

    // 再次 toggle 取消
    expect(store.toggleFavoriteStory(story)).toBe(false);
    expect(store.isStoryFavorite('story-1')).toBe(false);
    expect(getFavoriteStories()).toHaveLength(0);

    // removeFavoriteStory
    store.toggleFavoriteStory(story);
    store.removeFavoriteStory('story-1');
    expect(store.favoriteStories).toHaveLength(0);
    expect(getFavoriteStories()).toHaveLength(0);
  });

  it('exportBackup / importBackup 往返保留两类收藏、兼容老备份，且零 API Key 泄漏', async () => {
    const { createPinia, setActivePinia } = await import('pinia');
    const { useLabStore } = await import('@/stores/lab');
    const {
      saveFavoriteAiReplies,
      getFavoriteAiReplies,
      saveFavoriteStories,
      getFavoriteStories
    } = await import('@/utils/storage');

    setActivePinia(createPinia());
    const lab = useLabStore();
    lab.init();
    const secretCloud = 'sk-cloud-must-not-leak-99999';
    const secretSearch = 'tvly-search-must-not-leak-88888';
    lab.saveCloudProfile({
      name: '秘密配置',
      apiKey: secretCloud,
      apiBase: 'https://api.deepseek.com',
      model: 'deepseek-chat'
    });
    saveSettings({ ...getSettings(), webSearchKey: secretSearch });

    saveFavoriteAiReplies([
      {
        id: 'fav-1',
        content: '核心搭配解析',
        createdAt: 100,
        favoritedAt: 200,
        contextLabel: '阅读精读',
        model: 'deepseek-chat',
        source: 'orb'
      }
    ]);
    saveFavoriteStories([
      {
        id: 'st-1',
        createdAt: 300,
        favoritedAt: 400,
        style: 'kaoyan',
        wordIds: [1, 2],
        words: ['alpha', 'beta'],
        content: '学术短文内容'
      }
    ]);

    const exported = exportBackup();
    const parsed = JSON.parse(exported);
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.data.settings.webSearchKey).toBe('');
    expect(exported).not.toContain(secretCloud);
    expect(exported).not.toContain(secretSearch);
    expect(exported).not.toContain('ky_v1_ai');

    bucket.clear();
    importBackup(exported);
    expect(getFavoriteAiReplies()).toEqual([
      {
        id: 'fav-1',
        content: '核心搭配解析',
        createdAt: 100,
        favoritedAt: 200,
        contextLabel: '阅读精读',
        model: 'deepseek-chat',
        source: 'orb'
      }
    ]);
    expect(getFavoriteStories()).toEqual([
      {
        id: 'st-1',
        createdAt: 300,
        favoritedAt: 400,
        style: 'kaoyan',
        wordIds: [1, 2],
        words: ['alpha', 'beta'],
        content: '学术短文内容'
      }
    ]);

    // 老备份不含两类收藏字段时无损保留本机数据
    const legacy = JSON.parse(exported);
    delete legacy.data.favoriteAiReplies;
    delete legacy.data.favoriteStories;
    importBackup(JSON.stringify(legacy));
    expect(getFavoriteAiReplies()).toHaveLength(1);
    expect(getFavoriteStories()).toHaveLength(1);
  });

  it('useAiRuntimeStore 契约骨架：同步、未读清除、显隐与后台不中断语义', async () => {
    const { createPinia, setActivePinia } = await import('pinia');
    const { useLabStore } = await import('@/stores/lab');
    const { useAiRuntimeStore } = await import('@/stores/aiRuntime');

    setActivePinia(createPinia());
    const lab = useLabStore();
    lab.init();
    lab.appendChat({ role: 'user', content: '你好', at: 100 });
    lab.appendChat({ role: 'assistant', content: '你好，请问要查哪个词？', at: 200 });

    const rt = useAiRuntimeStore();
    rt.initFromLab();
    expect(rt.messages).toHaveLength(2);
    expect(rt.orbVisibleToUser).toBe(true);

    rt.unreadChatCount = 2;
    rt.unreadStoryCount = 1;
    expect(rt.hasUnread).toBe(true);
    expect(rt.unreadTotal).toBe(3);

    rt.openOrb('chat', '帮我造句');
    expect(rt.orbOpen).toBe(true);
    expect(rt.pendingDraft).toBe('帮我造句');
    expect(rt.unreadChatCount).toBe(0);
    expect(rt.unreadStoryCount).toBe(1);

    rt.storyRunning = true;
    rt.closeOrb();
    expect(rt.orbOpen).toBe(false);
    expect(rt.storyRunning).toBe(true);
    expect(rt.hasBackgroundActivity).toBe(true);

    rt.setOrbMode('story');
    expect(rt.unreadStoryCount).toBe(0);

    rt.setFullScreenAiActive(true);
    expect(rt.orbVisibleToUser).toBe(false);
    rt.minimizeFullScreenAiToOrb();
    expect(rt.fullScreenAiActive).toBe(false);
    expect(rt.orbOpen).toBe(true);
    expect(rt.consumeRequestedTab()).toBe(0);
    expect(rt.consumeRequestedTab()).toBeNull();

    rt.expandOrbToFullScreenAi();
    expect(rt.orbOpen).toBe(false);
    expect(rt.consumeRequestedTab()).toBe(1);

    rt.openStoryModal();
    expect(rt.storyOpen).toBe(true);
    rt.closeStoryModal();
    expect(rt.storyOpen).toBe(false);
    expect(rt.storyMinimized).toBe(true);
    expect(rt.storyRunning).toBe(true);

    rt.clearConversation();
    expect(rt.messages).toEqual([]);
    expect(lab.chat).toEqual([]);
  });

  it('homeEntries 主界面功能条目显示开关持久化与 JSON 备份往返', async () => {
    const { createPinia, setActivePinia } = await import('pinia');
    const { useSettingsStore } = await import('@/stores/settings');

    bucket.clear();
    setActivePinia(createPinia());
    const store = useSettingsStore();
    store.init();

    // 默认 12 项全显
    expect(store.homeEntries.review).toBe(true);
    expect(store.homeEntries.storyTheater).toBe(true);
    expect(store.homeEntries.customLexicon).toBe(true);

    // 关闭若干条目并持久化
    store.setHomeEntryVisible('storyTheater', false);
    store.setHomeEntryVisible('radio', false);
    expect(getSettings().homeEntries?.storyTheater).toBe(false);
    expect(getSettings().homeEntries?.radio).toBe(false);
    expect(getSettings().homeEntries?.exam).toBe(true);

    // 导出/导入备份完整往返
    const exported = exportBackup();
    bucket.clear();
    importBackup(exported);
    expect(getSettings().homeEntries?.storyTheater).toBe(false);
    expect(getSettings().homeEntries?.radio).toBe(false);
    expect(getSettings().homeEntries?.review).toBe(true);

    // 一键恢复全显
    store.restore();
    expect(store.homeEntries.storyTheater).toBe(false);
    store.resetHomeEntryVisibility();
    expect(store.homeEntries.storyTheater).toBe(true);
    expect(store.homeEntries.radio).toBe(true);
  });
});
