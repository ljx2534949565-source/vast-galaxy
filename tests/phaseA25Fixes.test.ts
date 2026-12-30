import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { canEngageEdgeDrag } from '@/composables/useContentBounce';

const bucket = new Map<string, unknown>();
vi.stubGlobal('uni', {
  getStorageSync: (key: string) => (bucket.has(key) ? bucket.get(key) : ''),
  setStorageSync: (key: string, value: unknown) => void bucket.set(key, value),
  removeStorageSync: (key: string) => void bucket.delete(key)
});

const ROOT = path.resolve(__dirname, '..');
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function extractStaticTemplateClasses(sfc: string): string[] {
  const tplMatch = sfc.match(/<template>([\s\S]*?)<\/template>/);
  if (!tplMatch) return [];
  const tpl = tplMatch[1];
  const out = new Set<string>();
  const re = /\sclass="([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tpl)) !== null) {
    for (const token of m[1].split(/\s+/)) {
      if (token.trim()) out.add(token.trim());
    }
  }
  return [...out];
}

function extractStyleDefinedClasses(sfc: string): Set<string> {
  const styles = [...sfc.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
  const out = new Set<string>();
  const re = /\.([a-zA-Z_-][a-zA-Z0-9_-]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(styles)) !== null) {
    out.add(m[1]);
  }
  return out;
}

describe('Phase A2.5 fixes & contracts', () => {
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

  it('#2 实验室关闭时强制隐藏全局 AI 悬浮球，开启后恢复并完整保留老用户配置', async () => {
    const { createPinia, setActivePinia } = await import('pinia');
    const { useSettingsStore } = await import('@/stores/settings');

    setActivePinia(createPinia());
    const store = useSettingsStore();
    store.init();

    // 首次安装默认实验室关闭，即使 aiOrbEnabled 默认 true，实际生效态必须为 false
    expect(store.experimental).toBe(false);
    expect(store.aiOrbEnabled).toBe(true);
    expect(store.aiOrbEffectiveEnabled).toBe(false);

    // 打开实验室后悬浮球生效
    store.setExperimental(true);
    expect(store.aiOrbEffectiveEnabled).toBe(true);

    // 实验室开启期间可独立关闭/打开悬浮球并配置 AI 复杂度
    store.setAiComplexityPreset('pro');
    store.setAiOrbEnabled(false);
    expect(store.aiOrbEffectiveEnabled).toBe(false);
    store.setAiOrbEnabled(true);
    expect(store.aiOrbEffectiveEnabled).toBe(true);

    // 再次关闭实验室：悬浮球强制隐藏，但原有 AI 偏好完整保留
    store.setExperimental(false);
    expect(store.aiOrbEffectiveEnabled).toBe(false);
    expect(store.aiOrbEnabled).toBe(true);
    expect(store.aiComplexityPreset).toBe('pro');

    // 老用户重新开启实验室即刻恢复原样
    store.setExperimental(true);
    expect(store.aiOrbEffectiveEnabled).toBe(true);
    expect(store.aiComplexityPreset).toBe('pro');
  });

  it('#4 useContentBounce 严禁在浏览器合成器已接管原生滚动时插入拖拽拉伸抢夺手势', () => {
    expect(canEngageEdgeDrag(false, false)).toBe(false);
    expect(canEngageEdgeDrag(true, false)).toBe(true);
    expect(canEngageEdgeDrag(false, true)).toBe(true);
    expect(canEngageEdgeDrag(true, true)).toBe(true);
  });

  it('#4 & #5 全屏 AiPanel 移除冗余会话条且空态不滚底，半屏 AiAgentOrb 100% 保留会话条', () => {
    const aiPanel = readSrc('src/components/panels/AiPanel.vue');
    expect(aiPanel).not.toContain('chat-session-bar');
    expect(aiPanel).toContain('resetEmptyChatScroll');
    expect(aiPanel).toContain('if (aiRuntime.messages.length === 0) return;');

    const aiOrb = readSrc('src/components/AiAgentOrb.vue');
    expect(aiOrb).toContain('aao-session-bar');
    expect(aiOrb).toContain('settings.aiOrbEffectiveEnabled');
  });

  it('#1 GlassModal 标准顶栏与 HomeBackupModal 关闭按钮右对齐契约', () => {
    const glassModal = readSrc('src/components/ui/GlassModal.vue');
    expect(glassModal).toContain('ui-glass-modal-head');
    expect(glassModal).toContain('width: 100%');
    expect(glassModal).toContain('justify-content: space-between');
    expect(glassModal).toContain('ui-glass-modal-close');

    const backupModal = readSrc('src/components/home/HomeBackupModal.vue');
    expect(backupModal).toContain(':title="mode === \'export\' ? \'导出备份\' : \'导入备份\'"');
    expect(backupModal).not.toContain('modal-head');
  });

  it('#6 index.vue 返回动效仅作用于 page-content 且不污染固定顶栏；#7 MusicPanel 移除重复开关卡片', () => {
    const indexVue = readSrc('src/pages/index/index.vue');
    expect(indexVue).toContain('.tab-track.is-returning > .tab-panel.is-on :deep(.page-content)');
    expect(indexVue).toContain('calc(100vh - var(--pad-t, 0px)');

    const musicPanel = readSrc('src/components/panels/MusicPanel.vue');
    expect(musicPanel).not.toContain('music-mood-bar');
    expect(musicPanel).toContain('music-mood-pills');
  });

  it('#3 & #8 settings.vue 拆分为外观/功能双页，子组件样式 100% 自包含且零工程红线违例', () => {
    const settingsPage = readSrc('src/pages/settings/settings.vue');
    expect(settingsPage).toContain('BackButton');
    expect(settingsPage).toContain('外观');
    expect(settingsPage).toContain('功能');
    expect(settingsPage).toContain('SettingsLabCard');
    expect(settingsPage).toContain('HomeBackupModal');
    expect(settingsPage).not.toContain('SettingsAiCoachPanel');

    const labCard = readSrc('src/components/settings/SettingsLabCard.vue');
    expect(labCard).toContain('v-if="settings.experimental"');
    expect(labCard).toContain('<SettingsAiCoachPanel />');

    const appCss = readSrc('src/App.vue');
    const globalClasses = extractStyleDefinedClasses(appCss);

    const settingsDir = path.join(ROOT, 'src/components/settings');
    const subFiles = fs.readdirSync(settingsDir).filter((f) => f.endsWith('.vue'));
    expect(subFiles.length).toBeGreaterThanOrEqual(9);

    for (const file of subFiles) {
      const sfc = fs.readFileSync(path.join(settingsDir, file), 'utf8');
      const used = extractStaticTemplateClasses(sfc);
      const defined = extractStyleDefinedClasses(sfc);
      const missing = used.filter((cls) => !defined.has(cls) && !globalClasses.has(cls));
      expect(missing, `${file} has missing CSS classes`).toEqual([]);

      // 红线校验：0 v-html / innerHTML，0 backdrop-filter/border-radius/filter 过渡动画
      expect(sfc).not.toMatch(/v-html|\.innerHTML/);
      expect(sfc).not.toMatch(/transition\s*:[^;]*(backdrop-filter|border-radius|\bfilter\b)/);
    }

    const aiOrb = readSrc('src/components/AiAgentOrb.vue');
    expect(aiOrb).toContain('blur(24px) saturate(150%)');
    expect(aiOrb).toContain('rgba(22, 31, 44, 0.93)');
    expect(aiOrb).not.toMatch(/transition\s*:[^;]*(backdrop-filter|border-radius|\bfilter\b)/);
  });
});
