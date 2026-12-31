import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import {
  DEFAULT_HOME_ENTRY_ORDER,
  HOME_ENTRY_META,
  defaultHomeEntryOrder,
  defaultHomeEntryVisibility,
  exportBackup,
  getSettings,
  importBackup,
  isDefaultHomeEntryOrder,
  normalizeHomeEntryOrder,
  saveSettings,
  type HomeEntryKey
} from '@/utils/storage';
import {
  computeDragTargetIndex,
  computeSettleDeltaY,
  computeSiblingShiftY,
  reorderVisibleHomeEntries,
  resolveVisibleHomeEntryOrder
} from '@/utils/homeEntryOrder';
import { useSettingsStore } from '@/stores/settings';

function createMemoryStorage() {
  const map = new Map<string, unknown>();
  return {
    getStorageSync(key: string) {
      return map.has(key) ? map.get(key) : '';
    },
    setStorageSync(key: string, value: unknown) {
      map.set(key, value);
    },
    removeStorageSync(key: string) {
      map.delete(key);
    },
    getSystemInfoSync() {
      return { theme: 'light' };
    },
    clear() {
      map.clear();
    }
  };
}

describe('Phase A3-1: homeEntryOrder 归一化、重排纯函数与备份兼容', () => {
  const mem = createMemoryStorage();

  beforeEach(() => {
    mem.clear();
    const classList = { toggle: () => {}, add: () => {}, remove: () => {} };
    const style = { colorScheme: '', setProperty: () => {}, removeProperty: () => {} };
    vi.stubGlobal('uni', mem);
    vi.stubGlobal('window', {
      matchMedia: () => ({ matches: false, addEventListener: () => {} }),
      addEventListener: () => {}
    });
    vi.stubGlobal('document', {
      documentElement: { dataset: {}, style, classList },
      querySelector: () => null
    });
    setActivePinia(createPinia());
  });

  it('normalizeHomeEntryOrder 对缺失/非法输入安全回落为完整默认顺位', () => {
    expect(normalizeHomeEntryOrder(undefined)).toEqual([...DEFAULT_HOME_ENTRY_ORDER]);
    expect(normalizeHomeEntryOrder(null)).toEqual([...DEFAULT_HOME_ENTRY_ORDER]);
    expect(normalizeHomeEntryOrder('exam')).toEqual([...DEFAULT_HOME_ENTRY_ORDER]);
    expect(normalizeHomeEntryOrder({})).toEqual([...DEFAULT_HOME_ENTRY_ORDER]);
    expect(normalizeHomeEntryOrder([])).toEqual([...DEFAULT_HOME_ENTRY_ORDER]);
    expect(DEFAULT_HOME_ENTRY_ORDER.length).toBe(HOME_ENTRY_META.length);
  });

  it('normalizeHomeEntryOrder 支持去重、剔除非法项并按默认顺位自动补齐缺失项', () => {
    const normalized = normalizeHomeEntryOrder([
      'exam',
      '  radio  ',
      'exam',
      'not_a_valid_key',
      123,
      null,
      '',
      'starmap',
      'radio'
    ]);

    expect(normalized.slice(0, 3)).toEqual(['exam', 'radio', 'starmap']);
    expect(normalized.length).toBe(DEFAULT_HOME_ENTRY_ORDER.length);
    expect(new Set(normalized).size).toBe(DEFAULT_HOME_ENTRY_ORDER.length);
    // 缺失项保持原有相对默认顺位补齐在末尾
    const rest = normalized.slice(3);
    const expectedRest = DEFAULT_HOME_ENTRY_ORDER.filter(
      (key) => key !== 'exam' && key !== 'radio' && key !== 'starmap'
    );
    expect(rest).toEqual(expectedRest);
  });

  it('isDefaultHomeEntryOrder 准确判断当前是否处于默认顺序', () => {
    expect(isDefaultHomeEntryOrder(undefined)).toBe(true);
    expect(isDefaultHomeEntryOrder(defaultHomeEntryOrder())).toBe(true);
    const custom = [...DEFAULT_HOME_ENTRY_ORDER];
    [custom[0], custom[1]] = [custom[1], custom[0]];
    expect(isDefaultHomeEntryOrder(custom)).toBe(false);
  });

  it('reorderVisibleHomeEntries 移动可见卡片时保留隐藏项原槽位，重新开启不错乱不丢失', () => {
    const full = defaultHomeEntryOrder();
    const vis = defaultHomeEntryVisibility();
    // 隐藏第 3 项 words 与第 8 项 radio
    vis.words = false;
    vis.radio = false;

    const visibleBefore = resolveVisibleHomeEntryOrder(full, vis);
    expect(visibleBefore).not.toContain('words');
    expect(visibleBefore).not.toContain('radio');

    // 将可见列表中排在后面的 exam 拖到最顶部（visible index 0）
    const examVisibleIndex = visibleBefore.indexOf('exam');
    const reordered = reorderVisibleHomeEntries(full, visibleBefore, examVisibleIndex, 0);

    // 完整 12 项无丢失无重复
    expect(reordered.length).toBe(DEFAULT_HOME_ENTRY_ORDER.length);
    expect(new Set(reordered).size).toBe(DEFAULT_HOME_ENTRY_ORDER.length);
    // exam 已移至首位
    expect(reordered[0]).toBe('exam');
    // 隐藏项 words（原 idx=2）与 radio（原 idx=7）仍在各自原始槽位，不乱飞
    expect(reordered[2]).toBe('words');
    expect(reordered[7]).toBe('radio');

    // 模拟在设置页重新开启 words 与 radio：立即恢复且不破坏新排序
    vis.words = true;
    vis.radio = true;
    const restoredVisible = resolveVisibleHomeEntryOrder(reordered, vis);
    expect(restoredVisible[0]).toBe('exam');
    expect(restoredVisible[2]).toBe('words');
    expect(restoredVisible[7]).toBe('radio');
  });

  it('reorderVisibleHomeEntries 对越界或原地放置返回安全归一化结果', () => {
    const full = defaultHomeEntryOrder();
    const vis = defaultHomeEntryVisibility();
    const visible = resolveVisibleHomeEntryOrder(full, vis);

    expect(reorderVisibleHomeEntries(full, visible, 2, 2)).toEqual(full);
    expect(reorderVisibleHomeEntries(full, visible, -1, 2)).toEqual(full);
    expect(reorderVisibleHomeEntries(full, visible, 0, 99)).toEqual(full);
  });

  it('computeDragTargetIndex / computeSiblingShiftY / computeSettleDeltaY 精确处理不等高卡片上下拖拽', () => {
    // 4 张不等高卡片，间距 gap = 10
    const gap = 10;
    const rects = [
      { top: 100, height: 80 },  // 0: [100, 180], mid=140
      { top: 190, height: 120 }, // 1: [190, 310], mid=250
      { top: 320, height: 70 },  // 2: [320, 390], mid=355
      { top: 400, height: 90 }   // 3: [400, 490], mid=445
    ];

    // 向下拖拽第 0 张（mid0=140）：
    // deltaY=+100 -> center=240 (< 250)，仍在 0
    expect(computeDragTargetIndex(rects, 0, 100)).toBe(0);
    // deltaY=+120 -> center=260 (> 250 且 < 355)，目标变为 1
    expect(computeDragTargetIndex(rects, 0, 120)).toBe(1);
    // deltaY=+230 -> center=370 (> 355 且 < 445)，目标变为 2
    expect(computeDragTargetIndex(rects, 0, 230)).toBe(2);
    // deltaY=+350 -> center=490 (> 445)，目标变为 3
    expect(computeDragTargetIndex(rects, 0, 350)).toBe(3);

    // 向下拖 0 -> 2 时，span0 = 80 + 10 = 90：卡片 1 和 2 各上移 -90，卡片 3 不动
    const span0 = rects[0].height + gap;
    expect(computeSiblingShiftY(0, 0, 2, span0)).toBe(0);
    expect(computeSiblingShiftY(1, 0, 2, span0)).toBe(-90);
    expect(computeSiblingShiftY(2, 0, 2, span0)).toBe(-90);
    expect(computeSiblingShiftY(3, 0, 2, span0)).toBe(0);

    // 0 -> 2 落位后：卡片 1 占 [100,220]，卡片 2 占 [230,300]，卡片 0 落槽 [310,390]，delta = 310 - 100 = 210
    expect(computeSettleDeltaY(rects, 0, 2)).toBe(210);

    // 向上拖拽第 3 张（mid3=445）：
    // deltaY=-200 -> center=245 (< 250 且 > 140)，目标变为 1
    expect(computeDragTargetIndex(rects, 3, -200)).toBe(1);
    const span3 = rects[3].height + gap; // 100
    expect(computeSiblingShiftY(0, 3, 1, span3)).toBe(0);
    expect(computeSiblingShiftY(1, 3, 1, span3)).toBe(100);
    expect(computeSiblingShiftY(2, 3, 1, span3)).toBe(100);
    expect(computeSiblingShiftY(3, 3, 1, span3)).toBe(0);
    // 3 -> 1 落位：卡片 3 落到原卡片 1 顶部 190，delta = 190 - 400 = -210
    expect(computeSettleDeltaY(rects, 3, 1)).toBe(-210);
  });

  it('Settings Store 与 JSON 备份导出/导入往返 100% 兼容（含旧版无 homeEntryOrder 备份）', () => {
    const store = useSettingsStore();
    store.init();
    expect(store.homeEntryOrder).toEqual([...DEFAULT_HOME_ENTRY_ORDER]);

    // 自定义排序 + 隐藏 1 项
    const customOrder: HomeEntryKey[] = [
      'exam',
      'storyTheater',
      'review',
      'new',
      'words',
      'mistakes',
      'quiz',
      'customLexicon',
      'rareMeanings',
      'radio',
      'starmap',
      'emergency'
    ];
    store.setHomeEntryOrder(customOrder);
    store.setHomeEntryVisible('quiz', false);
    expect(getSettings().homeEntryOrder).toEqual(customOrder);

    // 导出备份并清空本地后导入，验证完整往返恢复
    const exportedJson = exportBackup();
    const parsedExport = JSON.parse(exportedJson);
    expect(parsedExport.data.settings.homeEntryOrder).toEqual(customOrder);

    store.resetHomeEntryOrder();
    store.resetHomeEntryVisibility();
    expect(store.homeEntryOrder).toEqual([...DEFAULT_HOME_ENTRY_ORDER]);

    importBackup(exportedJson);
    store.restore();
    expect(store.homeEntryOrder).toEqual(customOrder);
    expect(store.homeEntries.quiz).toBe(false);

    // 模拟导入不含 homeEntryOrder 的旧版备份（v6.2.7 / v6.3.0）：不覆盖为损坏值且保持合法排列
    const legacyBackup = JSON.parse(exportedJson);
    delete legacyBackup.data.settings.homeEntryOrder;
    importBackup(JSON.stringify(legacyBackup));
    store.restore();
    expect(store.homeEntryOrder).toEqual(customOrder);

    // 模拟导入带脏数据（重复/非法/缺项）的 homeEntryOrder 备份：自动归一化补齐
    const dirtyBackup = JSON.parse(exportedJson);
    dirtyBackup.data.settings.homeEntryOrder = ['radio', 'radio', 'bogus_entry', 'starmap'];
    importBackup(JSON.stringify(dirtyBackup));
    store.restore();
    expect(store.homeEntryOrder.slice(0, 2)).toEqual(['radio', 'starmap']);
    expect(store.homeEntryOrder.length).toBe(DEFAULT_HOME_ENTRY_ORDER.length);
    expect(new Set(store.homeEntryOrder).size).toBe(DEFAULT_HOME_ENTRY_ORDER.length);

    // saveSettings / getSettings 直接读取也保持一致
    saveSettings({ ...getSettings(), homeEntryOrder: undefined });
    expect(getSettings().homeEntryOrder).toEqual([...DEFAULT_HOME_ENTRY_ORDER]);
  });
});
