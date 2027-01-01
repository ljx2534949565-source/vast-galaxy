import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveBounceTargets } from '@/composables/useContentBounce';

const ROOT = resolve(process.cwd());
const readSrc = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf8');

const stripComments = (src: string) =>
  src
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

function makeMockEl(opts: {
  id: string;
  classes?: string[];
  visible?: boolean;
  childContent?: HTMLElement | null;
  firstChild?: HTMLElement | null;
  hasNavChild?: boolean;
}): HTMLElement {
  const classSet = new Set(opts.classes ?? []);
  return {
    id: opts.id,
    classList: {
      contains: (c: string) => classSet.has(c)
    },
    getClientRects: () => (opts.visible === false ? [] : [{}]),
    querySelector: (sel: string) => {
      if (sel === '.page-content') return opts.childContent ?? null;
      if (sel.includes('.nav-layer') && opts.hasNavChild) return {} as HTMLElement;
      return null;
    },
    firstElementChild: opts.firstChild ?? null
  } as unknown as HTMLElement;
}

describe('Phase A3-4a-fix 六项真机收尾问题回归测试', () => {
  it('1. 多壁纸独立应援缓存：store 与设置页组件均走 wallpaperCheerMap 字典，无 Base64 落盘', () => {
    const cheerUtil = readSrc('src/utils/cheer.ts');
    const settingsStorage = readSrc('src/utils/storage/settingsStorage.ts');
    const settingsStore = readSrc('src/stores/settings.ts');
    const wpCard = readSrc('src/components/settings/SettingsWallpaperCard.vue');
    const cheerCard = readSrc('src/components/settings/SettingsCheerCard.vue');

    expect(cheerUtil).toContain('export type WallpaperCheerMap');
    expect(cheerUtil).toContain('export function sanitizeWallpaperCheerMap');
    expect(cheerUtil).toContain('export function resolveWallpaperCheerPack');
    expect(settingsStorage).toContain('wallpaperCheerMap: WallpaperCheerMap');
    expect(settingsStore).toContain('wallpaperCheerMap: {} as WallpaperCheerMap');
    expect(settingsStore).toContain('cachedWallpaperCheerCount');
    expect(wpCard).toContain('otherCachedCount');
    expect(wpCard).toContain('仅清空当前壁纸的专属应援词库');
    expect(cheerCard).toContain('cachedWallpaperCheerCount');
  });

  it('2. 收藏页底栏包含块根治：FavoritesPanel 内嵌态具备 .page-content，且 useContentBounce 严禁劫持包含 BottomNav 的 .page', () => {
    const favPanel = readSrc('src/components/panels/FavoritesPanel.vue');
    expect(favPanel).toContain(":class=\"{ 'is-embedded': embedded, 'page-content': embedded }\"");

    // 场景 A：收藏 Tab 内嵌态带有 .page-content -> 精准命中 .favorites-panel.page-content，绝不碰外层 .page
    const favContent = makeMockEl({ id: 'fav-panel', classes: ['favorites-panel', 'page-content'], visible: true });
    const activePanel = makeMockEl({ id: 'tab-3', classes: ['tab-panel', 'is-on'], visible: true, childContent: favContent, firstChild: favContent });
    const homePage = makeMockEl({ id: 'home-page', classes: ['page', 'home-index-page', 'has-nav'], visible: true, hasNavChild: true });
    const docWithContent = {
      querySelector: (sel: string) => (sel === '.tab-panel.is-on' ? activePanel : null),
      querySelectorAll: (sel: string) => (sel === '.page-content' ? [favContent] : [homePage])
    } as unknown as Document;
    expect(resolveBounceTargets(docWithContent)).toEqual([favContent]);

    // 场景 B：即使未来某个 Tab 面板遗漏 .page-content -> 回退到面板首子节点，也绝不落到外层 .page.home-index-page
    const bareChild = makeMockEl({ id: 'future-panel-root', classes: ['future-panel'], visible: true });
    const activeBarePanel = makeMockEl({ id: 'tab-future', classes: ['tab-panel', 'is-on'], visible: true, childContent: null, firstChild: bareChild });
    const docBareTab = {
      querySelector: (sel: string) => (sel === '.tab-panel.is-on' ? activeBarePanel : null),
      querySelectorAll: (sel: string) => (sel === '.page-content' ? [] : [homePage])
    } as unknown as Document;
    expect(resolveBounceTargets(docBareTab)).toEqual([bareChild]);

    // 场景 C：兜底查询 .page 时严格过滤 .has-nav / .home-index-page
    const docNavOnly = {
      querySelector: () => null,
      querySelectorAll: (sel: string) => (sel === '.page-content' ? [] : [homePage])
    } as unknown as Document;
    expect(resolveBounceTargets(docNavOnly)).toEqual([]);
  });

  it('3. AI 首页（非对话态）不误套 320rpx 聊天输入栏留白，且保留对话态与软键盘锁死留白契约', () => {
    const aiPanel = readSrc('src/components/panels/AiPanel.vue');
    expect(aiPanel).toContain("'is-chat-view': view === 'chat'");
    expect(aiPanel).toMatch(/\.ai-page\s*\{\s*padding-bottom:\s*(?:0|12rpx|16rpx|20rpx);/);
    expect(aiPanel).toMatch(/\.ai-page\.is-chat-view\s*\{\s*padding-bottom:\s*320rpx;\s*\}/);
    expect(aiPanel).toMatch(/\.ai-page\.is-chat-view\.is-chat-empty\s*\{\s*padding-bottom:\s*180rpx;\s*\}/);
    expect(aiPanel).toMatch(/\.ai-page\.is-chat-view\.has-pending-images\s*\{\s*padding-bottom:\s*430rpx;\s*\}/);
    expect(aiPanel).toContain('html.keyboard-chat .ai-page.is-chat-view');
  });

  it('4 & 5. 设置页渐变羽化吸顶顶栏（无硬边）与双分页独立滚动记忆（零 smooth 回顶动画）', () => {
    const settingsPage = readSrc('src/pages/settings/settings.vue');
    // 顶部无界羽化遮罩
    expect(settingsPage).toMatch(/\.settings-head\s*\{[^}]*background:\s*transparent;[^}]*border-bottom:\s*0;/s);
    expect(settingsPage).toMatch(/\.settings-head::before\s*\{[^}]*background:\s*var\(--head-veil\);[^}]*-webkit-mask-image:\s*linear-gradient\([^;]*transparent 100%\);[^}]*mask-image:\s*linear-gradient\([^;]*transparent 100%\);/s);
    expect(settingsPage).toContain('html.glass-off .settings-page .settings-head::before');
    // 独立记忆外观/功能两页滚动位置，切页瞬间恢复
    expect(settingsPage).toMatch(/tabScrollY:\s*Record<SettingsTab,\s*number>/);
    expect(settingsPage).toContain("behavior: 'auto'");
    expect(settingsPage).not.toContain("behavior: 'smooth'");
    expect(settingsPage).not.toContain('scrollToSettingsTop');
  });

  it('6. 扩展生词库 / 词表非语义按钮全面接入全局主题色变量（无硬编码蓝紫/粉紫渐变），保留语义绿与警示红', () => {
    const customView = readSrc('src/components/words/CustomWordsView.vue');
    const wordRow = readSrc('src/components/words/WordRowItem.vue');
    const wordsPage = readSrc('src/pages/words/words.vue');

    // 扩展生词顶部「刷扩展生词」主按钮 & 遮挡自测/分类筛选胶囊全接主题色
    expect(customView).toMatch(/\.custom-action-btn\.is-primary\s*\{[^}]*background:\s*var\(--accent-gradient\);[^}]*color:\s*var\(--accent-contrast\);/s);
    expect(customView).toMatch(/\.mask-pill\.on\s*\{[^}]*background:\s*var\(--accent-gradient\);/s);
    expect(wordsPage).toMatch(/\.mask-pill\.on\s*\{[^}]*background:\s*var\(--accent-gradient\);/s);

    // 词条底部「切为扩展词 / 切为超纲词」与「有助记」接入主题色变量
    expect(wordRow).toMatch(/\.row-tier-switch-btn\s*\{[^}]*border:\s*1rpx solid rgba\(var\(--accent-rgb\)/s);
    expect(wordRow).toMatch(/\.row-tier-switch-btn\s*\{[^}]*color:\s*var\(--accent-ink\);/s);
    expect(wordRow).toMatch(/\.row-ai-btn\.has-note\s*\{[^}]*background:\s*var\(--accent-gradient-soft\);[^}]*color:\s*var\(--accent-ink\);/s);

    // 严禁残留硬编码蓝紫渐变/色值
    const forbiddenHardcoded = [
      '#6366f1',
      '#8b5cf6',
      '#4f6ef7',
      '#7c5ce6',
      '#4f46e5',
      '#6d28d9',
      '#748ffc',
      '#9775fa',
      '#a5b4fc',
      '#ddd6fe',
      'rgba(99, 102, 241',
      'rgba(139, 92, 246'
    ];
    for (const token of forbiddenHardcoded) {
      expect(customView, `CustomWordsView should not hardcode ${token}`).not.toContain(token);
      expect(wordRow, `WordRowItem should not hardcode ${token}`).not.toContain(token);
      expect(wordsPage, `words.vue should not hardcode ${token}`).not.toContain(token);
    }

    // 语义绿（✓ 已会）与警示红（删除）保持不变
    expect(wordRow).toMatch(/\.row-known-btn\.is-mark\s*\{[^}]*color:\s*#157a55;/s);
    expect(wordRow).toMatch(/\.row-del-btn\s*\{[^}]*color:\s*var\(--danger\);/s);
  });

  it('7. 工程红线守卫：所有改动文件 0 v-html/innerHTML、0 非法 CSS 过渡动画', () => {
    const touched = [
      'src/utils/cheer.ts',
      'src/utils/storage/settingsStorage.ts',
      'src/stores/settings.ts',
      'src/components/settings/SettingsWallpaperCard.vue',
      'src/components/settings/SettingsCheerCard.vue',
      'src/components/panels/FavoritesPanel.vue',
      'src/components/panels/AiPanel.vue',
      'src/composables/useContentBounce.ts',
      'src/pages/settings/settings.vue',
      'src/components/words/CustomWordsView.vue',
      'src/components/words/WordRowItem.vue',
      'src/pages/words/words.vue'
    ];
    for (const rel of touched) {
      const clean = stripComments(readSrc(rel));
      expect(clean, `${rel} must not use v-html/innerHTML`).not.toMatch(/v-html|\.innerHTML/);
      expect(clean, `${rel} must not transition backdrop-filter/border-radius/filter`).not.toMatch(
        /transition\s*:[^;]*(?:backdrop-filter|border-radius|\bfilter\b)/i
      );
    }
  });
});
