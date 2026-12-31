import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { inferModelSupportsVision } from '@/utils/ai';

const ROOT = resolve(process.cwd());
const readSrc = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf8');

describe('Phase A3-3a 结构与交互契约回归测试', () => {
  it('StoryTheaterModal：生成中隐藏角色胶囊 ×、独立词卡抽屉防截断平滑滚动、顶栏切换按钮文字垂直居中', () => {
    const sfc = readSrc('src/components/StoryTheaterModal.vue');

    // 1. 生成进行中隐藏角色胶囊 × 与清空按钮，切为锁定徽章态
    expect(sfc).toContain(":class=\"{ 'is-locked': generating }\"");
    expect(sfc).toMatch(/v-if="!generating"[\s\S]{0,120}class="st-lore-chip-x"/);
    expect(sfc).toMatch(/v-if="!generating"[\s\S]{0,120}class="st-lore-clear-btn"/);

    // 2. 底部展开词卡抽屉独立于 .st-scroll，采用 flex column + 固定标题栏 + 可滚词卡列表 + 底部安全留白 + 自动滚至最新词卡
    const scrollCloseIdx = sfc.indexOf('<!-- 底部独立词卡抽屉');
    const actionsIdx = sfc.indexOf('<!-- 底部主操作区 -->');
    expect(scrollCloseIdx).toBeGreaterThan(0);
    expect(actionsIdx).toBeGreaterThan(scrollCloseIdx);
    const drawerTemplate = sfc.slice(scrollCloseIdx, actionsIdx);
    expect(drawerTemplate).toContain('class="st-detail-panel"');
    expect(drawerTemplate).toContain('class="st-detail-bar"');
    expect(drawerTemplate).toContain('ref="detailStackRef"');
    expect(drawerTemplate).toContain('class="st-detail-stack"');

    expect(sfc).toMatch(/\.st-detail-panel\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;[^}]*max-height:/s);
    expect(sfc).toMatch(/\.st-detail-bar\s*\{[^}]*flex:\s*0 0 auto;/s);
    expect(sfc).toMatch(/\.st-detail-stack\s*\{[^}]*flex:\s*1;[^}]*min-height:\s*0;[^}]*overflow-y:\s*auto;[^}]*-webkit-overflow-scrolling:\s*touch;[^}]*padding-bottom:/s);
    expect(sfc).toMatch(/\.st-detail-card\s*\{[^}]*flex:\s*0 0 auto;/s);
    expect(sfc).toContain('scrollDetailStackToLatest()');

    // 3. 顶栏右上角「创作 / 往期」按钮文字居中（inline-flex + center + line-height: 1）
    expect(sfc).toMatch(/\.st-mode-tab\s*\{[^}]*display:\s*inline-flex;[^}]*align-items:\s*center;[^}]*justify-content:\s*center;[^}]*line-height:\s*1;/s);
  });

  it('DeepSeek 多模态识图启发式规则：纳入 deepseek-flash 及多模态变体，不误拦未知中转模型', () => {
    expect(inferModelSupportsVision('deepseek-flash')).toBe(true);
    expect(inferModelSupportsVision('deepseek-vl')).toBe(true);
    expect(inferModelSupportsVision('deepseek-vl2')).toBe(true);
    expect(inferModelSupportsVision('deepseek-v4')).toBe(true);
    expect(inferModelSupportsVision('deepseek-omni')).toBe(true);
    expect(inferModelSupportsVision('deepseek-ai/deepseek-flash')).toBe(true);
    expect(inferModelSupportsVision('relay-custom-2026')).toBe(true);

    expect(inferModelSupportsVision('deepseek-chat')).toBe(false);
    expect(inferModelSupportsVision('deepseek-reasoner')).toBe(false);
    expect(inferModelSupportsVision('deepseek-coder')).toBe(false);
    expect(inferModelSupportsVision('text-embedding-3-large')).toBe(false);
  });

  it('壁纸专属应援重构：功能页极简总开关、外观页就地收拢常驻入口不跳页、彻底移除默认预设与来源三选一', () => {
    const cheerCard = readSrc('src/components/settings/SettingsCheerCard.vue');
    const wpCard = readSrc('src/components/settings/SettingsWallpaperCard.vue');
    const settingsPage = readSrc('src/pages/settings/settings.vue');

    // 功能页仅保留总开关卡片，不堆砌壁纸词库、默认预设风格与来源切换器
    expect(cheerCard).toContain('学习应援彩蛋');
    expect(cheerCard).toContain('settings.cheerEnabled');
    expect(cheerCard).not.toContain('CHEER_STYLE_OPTIONS');
    expect(cheerCard).not.toContain('CHEER_SOURCE_OPTIONS');
    expect(cheerCard).not.toContain('傲娇猫娘');
    expect(cheerCard).not.toContain('壁纸专属优先');
    expect(cheerCard).not.toContain('wp-cheer-lines-list');

    // 外观页壁纸管理正下方收拢壁纸专属应援库：常驻识图入口、原地生成、展开/单删/试播/清空、缺 Key 提供前往配置入口
    expect(wpCard).toContain('壁纸专属应援库');
    expect(wpCard).toContain('triggerVisionGenerate');
    expect(wpCard).toContain('settings.generateWallpaperCheerFromCurrent');
    expect(wpCard).toContain('previewCheer');
    expect(wpCard).toContain('confirmClearWallpaperCheer');
    expect(wpCard).toContain('removeSingleLine');
    expect(wpCard).toContain('前往配置云端 API');
    expect(wpCard).not.toContain('showWallpaperCheerPrompt');
    expect(wpCard).not.toContain('CHEER_STYLE_OPTIONS');
    expect(wpCard).not.toContain('CHEER_SOURCE_OPTIONS');

    // settings.vue 不再在点击识图时把用户踢去功能页，且提供就地 AiSetupDialog
    expect(settingsPage).not.toContain('onRequestWallpaperCheer');
    expect(settingsPage).toContain('AiSetupDialog');
    expect(settingsPage).toContain('@open-ai-setup="openAiSetup"');
    expect(settingsPage).toContain('@preview-cheer="onPreviewCheer"');
  });

  it('SettingsHomeEntriesCard：默认折叠收起态、展示计数与箭头、展开查看 12 项与恢复默认顺序，并修正底部文案', () => {
    const card = readSrc('src/components/settings/SettingsHomeEntriesCard.vue');

    expect(card).toContain('const expanded = ref(false);');
    expect(card).toContain(':aria-expanded="expanded"');
    expect(card).toContain('{{ homeVisibleCount }}/{{ HOME_ENTRY_META.length }}');
    expect(card).toContain('home-vis-chevron');
    expect(card).toContain('v-if="expanded"');
    expect(card).toContain('恢复默认顺序');

    // 底部文案已去掉「或点击『排序』」
    expect(card).not.toContain('或点击「排序」');
    expect(card).toContain('在首页长按卡片可自由拖拽调整顺序，并随备份同步');
  });

  it('工程红线守卫：改动组件 0 v-html/innerHTML、0 backdrop-filter/border-radius/filter CSS 过渡', () => {
    const targets = [
      'src/components/StoryTheaterModal.vue',
      'src/components/settings/SettingsCheerCard.vue',
      'src/components/settings/SettingsWallpaperCard.vue',
      'src/components/settings/SettingsHomeEntriesCard.vue',
      'src/pages/settings/settings.vue'
    ];
    for (const rel of targets) {
      const content = readSrc(rel);
      expect(content).not.toMatch(/v-html|\.innerHTML/);
      expect(content).not.toMatch(/transition\s*:[^;]*(?:backdrop-filter|border-radius|\bfilter\b)/i);
    }
  });
});
