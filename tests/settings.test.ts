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

  it('默认值：悬浮球开、standard 预设（4 个只读工具）、联网查设关', async () => {
    const { createPinia, setActivePinia } = await import('pinia');
    const { useSettingsStore } = await import('@/stores/settings');
    setActivePinia(createPinia());
    const store = useSettingsStore();
    store.init();

    expect(store.aiOrbEnabled).toBe(true);
    expect(store.aiComplexityPreset).toBe('standard');
    expect(store.activeAiToolCount).toBe(4);
    expect(store.activeAiToolIds).toEqual([
      'get_study_summary',
      'get_current_context',
      'lookup_word_location',
      'get_exam_mistakes'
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
    expect(store.activeAiToolCount).toBe(8);
    expect(store.aiFeatures.webSearchLore).toBe(true);

    // 关闭单个工具 -> 自动识别为 custom
    store.setAiToolEnabled('favorite_passage', false);
    expect(store.aiComplexityPreset).toBe('custom');
    expect(store.activeAiToolCount).toBe(7);

    // 重新打开 -> 自动恢复为 pro
    store.setAiToolEnabled('favorite_passage', true);
    expect(store.aiComplexityPreset).toBe('pro');
    expect(store.activeAiToolCount).toBe(8);

    // 关闭写入分组总开关 -> custom，且运行时只剩 4 个只读工具，子项勾选记忆保留
    store.setAiFeature('aiWriteToolsEnabled', false);
    expect(store.aiComplexityPreset).toBe('custom');
    expect(store.activeAiToolCount).toBe(4);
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
