import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { clampOrbPosition, snapOrbToEdge } from '@/utils/musicOrbMotion';

const ROOT = resolve(process.cwd());
const readSrc = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf8');

const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('Phase A3-3b 纯 Bug 修复、性能掉帧根治与悬浮球自由边界回归测试', () => {
  it('1. 无壁纸纯色背景改为视口级 fixed 合成层，彻底移除 .page 高度耦合的径向渐变与 .page::before', () => {
    const appVue = stripComments(readSrc('src/App.vue'));

    expect(appVue).toContain('html:not(.has-photo)::before');
    expect(appVue).toMatch(/html:not\(\.has-photo\)::before\s*\{[^}]*position:\s*fixed;[^}]*inset:\s*0;[^}]*z-index:\s*-1;/s);
    expect(appVue).not.toContain('.page::before');
    expect(appVue).not.toContain('filter: blur(18rpx)');
    // .page 本体保持透明，不因 .page.is-turning 收缩至 100vh 产生 1 帧背景跳变
    expect(appVue).toMatch(/\.page\s*\{[^}]*background:\s*transparent;/s);
    // 100% 保留壁纸与玻璃 CSS 变量链路
    expect(appVue).toContain('html.has-photo::before');
    expect(appVue).toContain('--glass-blur');
    expect(appVue).toContain('--glass-sat');
    expect(appVue).toContain('--glass-bright');
  });

  it('2. HomeTodayHub 精简冗余排序 UI，外层拖拽壳与内层 fade-up 解耦且切回单词 Tab 复位渐入', () => {
    const hub = readSrc('src/components/home/HomeTodayHub.vue');
    const wordsPanel = readSrc('src/components/panels/WordsPanel.vue');
    const indexPage = readSrc('src/pages/index/index.vue');

    // 移除「排序 / 完成」按钮、顶部提示横条与六点拖拽把手
    expect(hub).not.toContain('sort-toggle-pill');
    expect(hub).not.toContain('sort-mode-tip');
    expect(hub).not.toContain('today-drag-handle');
    expect(hub).not.toContain('today-drag-dots');
    expect(hub).not.toContain('toggleSortMode');

    // 外层 .today-sort-item 管拖拽位移，内层 .glass-card.fade-up 管阶梯入场
    expect(hub).toContain('class="today-sort-item"');
    expect(hub).toContain('class="entry glass-card fade-up"');
    expect(hub).toContain('.today-sort-item:nth-child(1) .glass-card { --fade-delay: 240ms; }');
    expect(hub).toContain('.today-sort-item:nth-child(12) .glass-card { --fade-delay: 460ms; }');

    // 切离单词 Tab 时复位 suppressFade，切回时 12 卡与上下模块同频播放 fade-up
    expect(indexPage).toContain('<WordsPanel :panel-active="tab === 0 || liveTabs.includes(0)" />');
    expect(wordsPanel).toContain(':panel-active="props.panelActive"');
    expect(hub).toContain('suppressFade.value = false;');
  });

  it('3. 首页 5 张元老入口卡片（今日复习/学新词/看单词/错题本/快速测验）统一接入点击轻震动反馈', () => {
    const wordsPanel = readSrc('src/components/panels/WordsPanel.vue');
    const openEntryMatch = wordsPanel.match(/function openEntry\(key: string\)\s*\{[\s\S]*?\n\}/);
    expect(openEntryMatch).not.toBeNull();
    expect(openEntryMatch![0]).toContain("review: '/pages/study/study?mode=review'");
    expect(openEntryMatch![0]).toContain("new: '/pages/study/study?mode=new'");
    expect(openEntryMatch![0]).toContain("words: '/pages/words/words'");
    expect(openEntryMatch![0]).toContain("mistakes: '/pages/mistakes/mistakes'");
    expect(openEntryMatch![0]).toContain("quiz: '/pages/quiz/quiz'");
    expect(openEntryMatch![0]).toContain('void playTapFeedback();');
  });

  it('4. AI 悬浮球与错词悬浮球拆除上下空气墙，统一采用音乐悬浮球自由全屏拖动与边缘吸附算法', () => {
    const aiOrb = readSrc('src/components/AiAgentOrb.vue');
    const mistakeOrb = readSrc('src/components/SessionMistakeOrb.vue');

    // 源码契约：移除隐形上下死区常量，统一复用 musicOrbMotion
    expect(aiOrb).toContain("from '@/utils/musicOrbMotion'");
    expect(aiOrb).not.toContain('TOP_SAFE_GAP');
    expect(aiOrb).not.toContain('BOTTOM_SAFE_GAP');

    expect(mistakeOrb).toContain("from '@/utils/musicOrbMotion'");
    expect(mistakeOrb).not.toContain('SAFE_TOP_GAP_PX');
    expect(mistakeOrb).not.toContain('SAFE_BOTTOM_GAP_PX');
    expect(mistakeOrb).toContain('snapOrbToEdge');
    expect(mistakeOrb).toContain('clampOrbPosition');

    // 算法行为校验：390×844 屏幕、48×48 / 46×46 球体、10px 最小边缘安全留白，可直达顶部 y=10 与底部 y=vh-h-10 且左右自由停靠
    const vw = 390;
    const vh = 844;
    const margin = 10;

    // 顶部极限（此前被 72px+inset 空气墙拦住）
    expect(clampOrbPosition({ x: 20, y: 0 }, vw, vh, 48, 48, margin)).toEqual({ x: 20, y: 10 });
    expect(snapOrbToEdge({ x: 20, y: 10 }, vw, vh, 48, 48, margin, 0)).toEqual({
      edge: 'left',
      point: { x: 10, y: 10 }
    });

    // 底部极限（此前被 140px/92px+inset 空气墙拦住）
    expect(clampOrbPosition({ x: 360, y: 900 }, vw, vh, 48, 48, margin)).toEqual({
      x: 332,
      y: 786
    });
    expect(snapOrbToEdge({ x: 300, y: 786 }, vw, vh, 48, 48, margin, 0)).toEqual({
      edge: 'right',
      point: { x: 332, y: 786 }
    });

    // 错词悬浮球 46×46 也可自由停靠右侧顶/底边
    expect(snapOrbToEdge({ x: 310, y: 12 }, vw, vh, 46, 46, margin, 0)).toEqual({
      edge: 'right',
      point: { x: 334, y: 12 }
    });
    expect(snapOrbToEdge({ x: 15, y: 900 }, vw, vh, 46, 46, margin, 0)).toEqual({
      edge: 'left',
      point: { x: 10, y: 788 }
    });
  });

  it('5. 首页 12 卡滚动性能优化：非拖拽态零非 passive 触摸阻塞、单代理监听、contain 隔离与无常驻 will-change', () => {
    const hub = readSrc('src/components/home/HomeTodayHub.vue');
    const indexPage = readSrc('src/pages/index/index.vue');

    // index.vue .tab-track 全程使用 passive 监听，严禁阻塞合成线程竖向滚动
    expect(indexPage).toContain('@touchstart.passive="onTouchStart"');
    expect(indexPage).toContain('@touchmove.passive="onTouchMove"');
    expect(indexPage).toContain('@touchend.passive="onTouchEnd"');
    expect(indexPage).toContain('@touchcancel.passive="resetGesture"');

    // HomeTodayHub 模板内 0 处每卡 @touchstart 绑定，改为列表级单一 { passive: true } 代理监听
    const templatePart = hub.slice(0, hub.indexOf('<script'));
    expect(templatePart).not.toContain('@touchstart');
    expect(hub).toContain("el.addEventListener('touchstart', onListTouchStart, { passive: true });");

    // 仅在长按真正激活拖拽（startActiveDrag）内部才动态挂载 { passive: false } touchmove，并在结束/取消时卸载
    const activeDragStart = hub.indexOf('function startActiveDrag(');
    const activeDragEnd = hub.indexOf('function finishActiveDrag(');
    const activeDragCode = hub.slice(activeDragStart, activeDragEnd);
    expect(activeDragCode).toContain("document.addEventListener('touchmove', onDocTouchMove, { passive: false });");
    expect(activeDragCode).toContain("document.removeEventListener('touchmove', onDocTouchMove);");
    // 整个组件代码仅有一处 passive: false（且严格位于 startActiveDrag 内）
    expect(stripComments(hub).match(/passive:\s*false/g)?.length ?? 0).toBe(1);

    // 单卡轻量渲染隔离（仅 layout style，不设 paint 防裁切投影）且基础态无常驻 will-change
    expect(hub).toMatch(/\.today-sort-item\s*\{[^}]*contain:\s*layout style;/s);
    const baseItemRule = hub.match(/\.today-sort-item\s*\{[^}]*\}/s)?.[0] ?? '';
    expect(baseItemRule).not.toContain('will-change');
  });

  it('工程红线守卫：本轮改动文件 0 v-html/innerHTML、0 backdrop-filter/border-radius/filter 过渡动画', () => {
    const targets = [
      'src/App.vue',
      'src/pages/index/index.vue',
      'src/components/panels/WordsPanel.vue',
      'src/components/home/HomeTodayHub.vue',
      'src/components/AiAgentOrb.vue',
      'src/components/SessionMistakeOrb.vue'
    ];
    for (const rel of targets) {
      const content = readSrc(rel);
      expect(content).not.toMatch(/v-html|\.innerHTML/);
      expect(content).not.toMatch(/transition\s*:[^;]*(?:backdrop-filter|border-radius|\bfilter\b)/i);
    }
  });
});
