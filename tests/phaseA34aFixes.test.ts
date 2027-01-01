import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(process.cwd());
const readSrc = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf8');

const stripComments = (src: string) =>
  src
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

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
  const styles = [...sfc.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)]
    .map((m) => m[1])
    .join('\n');
  const out = new Set<string>();
  const re = /\.([a-zA-Z_-][a-zA-Z0-9_-]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(styles)) !== null) {
    out.add(m[1]);
  }
  return out;
}

describe('Phase A3-4a 五项旗舰 UI 颜值统一、布局重构与触感对齐回归测试', () => {
  it('1. 三颗悬浮球统一「星璃珠光」3D 球体家族质感，保留自由拖动与无滤镜过渡红线', () => {
    const musicOrb = readSrc('src/components/MusicOrb.vue');
    const aiOrb = readSrc('src/components/AiAgentOrb.vue');
    const mistakeOrb = readSrc('src/components/SessionMistakeOrb.vue');

    // 音乐悬浮球：加入柔和音符微光徽标，并清除原 .orb-core 的 filter 过渡违例
    expect(musicOrb).toContain('class="orb-emblem"');
    expect(musicOrb).toContain('name="music"');
    expect(musicOrb).not.toMatch(/transition\s*:[^;]*(?:backdrop-filter|border-radius|\bfilter\b)/i);

    // AI 悬浮球：3D 珠光球体层（aura + halo + sphere + pearl + sheen + rim + 白色星芒徽标），告别扁平粉饼黑星
    expect(aiOrb).toContain('class="aao-orb-aura"');
    expect(aiOrb).toContain('class="aao-orb-sphere"');
    expect(aiOrb).toContain('class="aao-orb-pearl"');
    expect(aiOrb).toContain('class="aao-orb-sheen"');
    expect(aiOrb).toContain('class="aao-orb-rim"');
    expect(aiOrb).toContain('class="aao-orb-emblem"');
    expect(aiOrb).toMatch(/\.aao-orb-emblem\s*\{[^}]*color:\s*#ffffff;/s);
    // 明暗、深色壁纸、液态、关闭玻璃均写在非 scoped <style> 并带 .ai-agent-orb-root 前缀
    expect(aiOrb).toContain('html[data-theme="dark"] .ai-agent-orb-root .aao-orb-sphere');
    expect(aiOrb).toContain('html.glass-liquid .ai-agent-orb-root .aao-orb-sphere');
    expect(aiOrb).toContain('html.glass-off .ai-agent-orb-root .aao-orb-sphere');
    // 100% 保留 A3-3b 全屏自由拖动与半屏高可读磨砂抽屉
    expect(aiOrb).toContain("from '@/utils/musicOrbMotion'");
    expect(aiOrb).toContain('aao-session-bar');

    // 错词悬浮球：绯珊瑚 3D 珠光球体 + 高光错词数字徽章，彻底告别灰扑扑平涂
    expect(mistakeOrb).toContain('class="mistake-orb-aura"');
    expect(mistakeOrb).toContain('class="mistake-orb-sphere"');
    expect(mistakeOrb).toContain('class="mistake-orb-pearl"');
    expect(mistakeOrb).toContain('class="mistake-orb-sheen"');
    expect(mistakeOrb).toContain('class="mistake-orb-rim"');
    expect(mistakeOrb).toContain('class="mistake-orb-emblem"');
    expect(mistakeOrb).toContain('class="mistake-orb-badge"');
    expect(mistakeOrb).toContain('html[data-theme="dark"] .session-mistake-root .mistake-orb-sphere');
    expect(mistakeOrb).toContain('html.glass-liquid .session-mistake-root .mistake-orb-sphere');
    expect(mistakeOrb).toContain('html.glass-off .session-mistake-root .mistake-orb-sphere');
    expect(mistakeOrb).toContain("from '@/utils/musicOrbMotion'");
  });

  it('2. WordRowItem 彻底重构为上下分层全宽卡片 + 全宽多行 textarea 笔记编辑器 + 底部操作栏收口', () => {
    const wordRow = readSrc('src/components/words/WordRowItem.vue');
    const customView = readSrc('src/components/words/CustomWordsView.vue');
    const knownView = readSrc('src/components/words/KnownWordsView.vue');

    // 废弃左右挤占的 .row-copy / .row-actions，升级为上下分层全宽结构
    expect(wordRow).toContain('class="row-top"');
    expect(wordRow).toContain('class="row-top-actions"');
    expect(wordRow).toContain('class="row-body"');
    expect(wordRow).toContain('class="row-footer"');
    expect(wordRow).not.toContain('class="row-actions"');
    expect(wordRow).not.toContain('class="row-actions-bottom"');
    expect(wordRow).toMatch(/\.word-row\s*\{[^}]*flex-direction:\s*column;/s);

    // 笔记编辑态升级为 100% 全宽自适应高度 textarea + 下方右侧「取消」「保存」按钮
    expect(wordRow).toContain('class="row-note-textarea"');
    expect(wordRow).toMatch(/<textarea[\s\S]*class="row-note-textarea"[\s\S]*auto-height/);
    expect(wordRow).toContain('class="row-note-editor-foot"');
    expect(wordRow).toContain('class="row-note-editor-acts"');
    expect(wordRow).not.toContain('class="row-note-input"');
    // 按钮顺序：取消在左，保存在右
    const editorIdx = wordRow.indexOf('class="row-note-editor-acts"');
    const editorSlice = wordRow.slice(editorIdx, editorIdx + 360);
    expect(editorSlice.indexOf('is-cancel')).toBeGreaterThan(-1);
    expect(editorSlice.indexOf('is-save')).toBeGreaterThan(editorSlice.indexOf('is-cancel'));

    // 扩展生词库开启添加笔记入口；已学会视图空态文案同步更新
    expect(customView).toContain(':show-note-add-button="true"');
    expect(knownView).not.toContain('点右侧「✓ 已会」');
    // 深色/关闭玻璃适配覆盖
    expect(wordRow).toContain('html[data-theme="dark"] .words-page .row-note-textarea');
    expect(wordRow).toContain('html.glass-off .words-page .row-note-editor');
  });

  it('3. 设置页顶栏常驻吸顶（无界渐变羽化遮罩、兼容 var(--pad-t) 安全区），外观/功能双页独立记忆滚动位置', () => {
    const settingsPage = readSrc('src/pages/settings/settings.vue');

    expect(settingsPage).toContain('class="settings-head"');
    expect(settingsPage).toContain('class="page-content settings-body"');
    expect(settingsPage).toMatch(/\.settings-head\s*\{[^}]*position:\s*fixed;[^}]*top:\s*0;[^}]*var\(--pad-t/s);
    expect(settingsPage).toMatch(/\.settings-head\s*\{[^}]*border-bottom:\s*0;/s);
    expect(settingsPage).toMatch(/\.settings-head::before\s*\{[^}]*background:\s*var\(--head-veil\);[^}]*mask-image:\s*linear-gradient\(/s);
    expect(settingsPage).toMatch(/\.settings-body\s*\{[^}]*padding-top:\s*108rpx;/s);
    expect(settingsPage).toContain('tabScrollY');
    expect(settingsPage).toContain('applySettingsScrollInstant');
    expect(settingsPage).toContain("behavior: 'auto'");
    expect(settingsPage).not.toContain("behavior: 'smooth'");
    expect(settingsPage).toContain('html[data-theme="dark"] .settings-page .settings-head::before');
    expect(settingsPage).toContain('html.glass-liquid .settings-page .settings-head::before');
    expect(settingsPage).toContain('html.glass-off .settings-page .settings-head::before');
    // 严格遵守红线：settings-head 仅对 ::before 渐变层做 opacity 过渡，绝不对 backdrop-filter 做过渡
    expect(settingsPage).not.toMatch(/transition\s*:[^;]*(?:backdrop-filter|border-radius|\bfilter\b)/i);
  });

  it('4. 全屏 AI 页删除顶部冗余模型窄条与重复管理配置，模型快捷切换迁入底部输入栏旁且保护防回退契约', () => {
    const aiPanel = readSrc('src/components/panels/AiPanel.vue');
    const composer = readSrc('src/components/chat/ChatComposer.vue');
    const aiOrb = readSrc('src/components/AiAgentOrb.vue');

    // AiPanel 彻底清除顶部 chat-profile-bar 及重复管理配置按钮
    expect(aiPanel).not.toContain('chat-profile-bar');
    expect(aiPanel).not.toContain('chat-profile-manage');
    expect(aiPanel).not.toContain('chat-profile-chip');
    // 将云端配置与菜单状态传入底部 ChatComposer
    expect(aiPanel).toContain('v-model:model-menu-open="modelMenuOpen"');
    expect(aiPanel).toContain(':model-profiles=');
    expect(aiPanel).toContain('@select-model-profile="quickSwitchProfile"');

    // ChatComposer 底部输入栏工具区旁自然集成模型切换胶囊与弹层（无重复管理配置）
    expect(composer).toContain('class="web-search-pill model-switch-pill"');
    expect(composer).toContain('class="composer-model-menu glass-card"');
    expect(composer).not.toContain('管理配置');
    // 防回退守卫：回到底部不关键盘、软键盘防拖拽穿透、半屏 orb 变体完整保留
    expect(composer).toContain('@touchstart.prevent="emit(\'scroll-bottom\')"');
    expect(composer).toContain('onComposerTouchMove');
    expect(composer).toContain('chat-composer-orb');
    expect(aiPanel).toContain('lockOuterScrollInKeyboard');
    expect(aiPanel).toContain('--head-veil');
    expect(aiOrb).toContain('aao-session-bar');
  });

  it('5. 全站高频按钮与卡片统一对齐纯 GPU 按压微缩回弹规范，且首页拖拽浮起态屏蔽 :active 冲突', () => {
    const appVue = readSrc('src/App.vue');
    const backBtn = readSrc('src/components/ui/BackButton.vue');
    const bottomNav = readSrc('src/components/BottomNav.vue');
    const hub = readSrc('src/components/home/HomeTodayHub.vue');
    const board = readSrc('src/components/home/HomeProgressBoard.vue');
    const confirmDialog = readSrc('src/components/ConfirmDialog.vue');
    const feedbackCard = readSrc('src/components/settings/SettingsFeedbackCard.vue');
    const labCard = readSrc('src/components/settings/SettingsLabCard.vue');
    const examTopBar = readSrc('src/components/exam/ExamTopBar.vue');
    const examQ = readSrc('src/components/exam/ExamQuestionsPane.vue');

    const curve = '0.14s cubic-bezier(0.22, 1, 0.36, 1)';
    for (const src of [appVue, backBtn, bottomNav, hub, board, confirmDialog, feedbackCard, labCard, examTopBar, examQ]) {
      expect(src).toContain(curve);
    }

    // 首页拖拽浮起态（scale(1.03)）与落位态严格屏蔽 :active 缩小，避免互相打架
    expect(hub).toContain('.today-sort-item.is-dragging > .glass-card:active');
    expect(hub).toContain('.today-sort-item.is-settling > .glass-card:active');
    expect(hub).toContain('.words-panel .today-sort-item.is-dragging > .glass-card:active');
    // 底栏拖拽胶囊时屏蔽 nav-item :active 缩小
    expect(bottomNav).toContain('.nav.is-dragging .nav-item:active { transform: none; }');
    // 设置页开关接入按压微缩
    expect(feedbackCard).toContain('.toggle:active { transform: scale(.94); }');
    expect(labCard).toContain('.row-line:active .toggle { transform: scale(.94); }');
    // 真题工坊新题型按钮接入按压微缩
    expect(examQ).toContain('.exam-newtype-btn:active { transform: scale(0.94); }');
  });

  it('6. 工程红线与样式自包含守卫：本轮改动组件 0 样式断联、0 v-html/innerHTML、0 非法 CSS 过渡', () => {
    const appVue = readSrc('src/App.vue');
    const globalClasses = extractStyleDefinedClasses(appVue);

    const selfContainedTargets = [
      'src/components/MusicOrb.vue',
      'src/components/AiAgentOrb.vue',
      'src/components/SessionMistakeOrb.vue',
      'src/components/words/WordRowItem.vue',
      'src/components/words/CustomWordsView.vue',
      'src/components/words/KnownWordsView.vue',
      'src/pages/settings/settings.vue',
      'src/components/chat/ChatComposer.vue',
      'src/components/ui/BackButton.vue',
      'src/components/BottomNav.vue',
      'src/components/ConfirmDialog.vue'
    ];

    // 少数仅作为语义定位/容器钩子且不依赖自身样式规则的类名白名单
    const hookOnlyClasses = new Set([
      'sat-a',
      'ai-agent-orb-root',
      'session-mistake-root',
      'word-browser',
      'custom-browser',
      'custom-controls',
      'known-browser',
      'settings-page',
      'chat-composer-panel',
      'chat-view',
      'nav-star-icon'
    ]);

    for (const rel of selfContainedTargets) {
      const sfc = readSrc(rel);
      const clean = stripComments(sfc);
      expect(clean, `${rel} must not use v-html/innerHTML`).not.toMatch(/v-html|\.innerHTML/);
      expect(clean, `${rel} must not transition backdrop-filter/border-radius/filter`).not.toMatch(
        /transition\s*:[^;]*(?:backdrop-filter|border-radius|\bfilter\b)/i
      );

      const used = extractStaticTemplateClasses(sfc);
      const defined = extractStyleDefinedClasses(sfc);
      const missing = used.filter(
        (cls) => !defined.has(cls) && !globalClasses.has(cls) && !hookOnlyClasses.has(cls)
      );
      expect(missing, `${rel} has undefined template CSS classes`).toEqual([]);
    }

    // 抽检其余改动的全站组件同样 0 工程红线违例
    const extraTargets = [
      'src/App.vue',
      'src/pages/words/words.vue',
      'src/components/panels/AiPanel.vue',
      'src/components/home/HomeTodayHub.vue',
      'src/components/home/HomeProgressBoard.vue',
      'src/components/words/WordScopePicker.vue',
      'src/components/exam/ExamTopBar.vue',
      'src/components/exam/ExamListTabs.vue',
      'src/components/exam/ExamReadingPane.vue',
      'src/components/exam/ExamQuestionsPane.vue',
      'src/components/exam/ExamSubjectiveWorkspace.vue',
      'src/components/AiSetupDialog.vue',
      'src/components/SystemPromptDialog.vue',
      'src/components/WordAiHelperModal.vue',
      'src/components/ExamCustomizerModal.vue',
      'src/components/exam/ExamLoreModal.vue',
      'src/components/ReadingImportModal.vue'
    ];
    for (const rel of extraTargets) {
      const clean = stripComments(readSrc(rel));
      expect(clean, `${rel} must not use v-html/innerHTML`).not.toMatch(/v-html|\.innerHTML/);
      expect(clean, `${rel} must not transition backdrop-filter/border-radius/filter`).not.toMatch(
        /transition\s*:[^;]*(?:backdrop-filter|border-radius|\bfilter\b)/i
      );
    }
  });
});
