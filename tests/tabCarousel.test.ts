import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TAB_ORDER } from '@/config/tabs';
import { resolveAxisLock } from '@/utils/bouncePhysics';
import {
  CAROUSEL_AXIS_RATIO,
  CAROUSEL_BOUNDARY_MAX_RATIO,
  CAROUSEL_COMMIT_RULE,
  CAROUSEL_DEADZONE_PX,
  CAROUSEL_DIRECT_MS,
  CAROUSEL_EASING,
  CAROUSEL_EXEMPT_SELECTOR,
  CAROUSEL_MAX_ANGLE_DEG,
  CAROUSEL_MIN_OPACITY,
  CAROUSEL_MIN_SCALE,
  CAROUSEL_PERSPECTIVE_PX,
  CAROUSEL_REDUCED_MS,
  CAROUSEL_SETTLE_MAX_MS,
  CAROUSEL_SETTLE_MIN_MS,
  carouselDirectMs,
  carouselSettleMs,
  computeCarouselPose,
  dampCarouselBoundary,
  evalCarouselEasing,
  panelOffsetsForProgress,
  resolveCarouselAxis,
  resolveCarouselPair,
  shouldCommitCarousel
} from '@/utils/tabCarousel';

const ROOT = resolve(process.cwd());
const readSrc = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf8');
const stripComments = (src: string) =>
  src
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

const W = 390;

function parseCarouselTransform(t: string) {
  const persp = Number(t.match(/perspective\((\d+(?:\.\d+)?)px\)/)?.[1]);
  const tx = Number(t.match(/translate3d\((-?\d+(?:\.\d+)?)px,\s*0,\s*0\)/)?.[1]);
  const rotateY = Number(t.match(/rotateY\((-?\d+(?:\.\d+)?)deg\)/)?.[1]);
  const scale = Number(t.match(/scale\((\d+(?:\.\d+)?)\)/)?.[1]);
  return { persp, tx, rotateY, scale };
}

describe('Phase A3-4b-4 tabCarousel 2.5D 旋转木马纯函数引擎', () => {
  it('1. 旋转角度、缩放、透明度均落在零撕裂优雅甜点区间且对称单调', () => {
    expect(CAROUSEL_PERSPECTIVE_PX).toBe(1200);
    expect(CAROUSEL_MAX_ANGLE_DEG).toBeGreaterThanOrEqual(16);
    expect(CAROUSEL_MAX_ANGLE_DEG).toBeLessThanOrEqual(22);
    expect(CAROUSEL_MIN_SCALE).toBeGreaterThanOrEqual(0.9);
    expect(CAROUSEL_MIN_SCALE).toBeLessThan(1);
    expect(CAROUSEL_MIN_OPACITY).toBeGreaterThanOrEqual(0.68);
    expect(CAROUSEL_MIN_OPACITY).toBeLessThan(1);

    // 零位精确归零，无脏负零
    const center = computeCarouselPose(0, W);
    expect(center.transform).toBe('perspective(1200px) translate3d(0px, 0, 0) rotateY(0deg) scale(1)');
    expect(center.opacity).toBe(1);
    expect(center.zIndex).toBe(20);
    expect(computeCarouselPose(-0.00001, W).transform).not.toContain('-0px');
    expect(computeCarouselPose(-0.00001, W).transform).not.toContain('-0deg');

    // 内侧视觉枢纽：左页锚右缘(100% 50%)并负角后倾，右页锚左缘(0% 50%)并正角后倾
    const leftFull = computeCarouselPose(-1, W);
    const rightFull = computeCarouselPose(1, W);
    expect(leftFull.transformOrigin).toBe('100% 50%');
    expect(rightFull.transformOrigin).toBe('0% 50%');

    const lp = parseCarouselTransform(leftFull.transform);
    const rp = parseCarouselTransform(rightFull.transform);
    expect(lp.persp).toBe(1200);
    expect(lp.rotateY).toBe(-CAROUSEL_MAX_ANGLE_DEG);
    expect(rp.rotateY).toBe(CAROUSEL_MAX_ANGLE_DEG);
    expect(lp.scale).toBeCloseTo(CAROUSEL_MIN_SCALE, 4);
    expect(rp.scale).toBeCloseTo(CAROUSEL_MIN_SCALE, 4);
    expect(leftFull.opacity).toBeCloseTo(CAROUSEL_MIN_OPACITY, 4);
    expect(rightFull.opacity).toBeCloseTo(CAROUSEL_MIN_OPACITY, 4);
    // 末端完全离开视口（|tx| > W）
    expect(Math.abs(lp.tx)).toBeGreaterThan(W);
    expect(rp.tx).toBe(-lp.tx);

    // 单调性：|offset| 从 0 -> 1 过程中，|angle| 单调增、scale 与 opacity 单调降
    const steps = [0, 0.03, 0.15, 0.35, 0.55, 0.75, 0.9, 1];
    let prevAngle = -1;
    let prevScale = 2;
    let prevOpacity = 2;
    for (const s of steps) {
      const pose = computeCarouselPose(s, W);
      const parsed = parseCarouselTransform(pose.transform);
      expect(Math.abs(parsed.rotateY)).toBeGreaterThanOrEqual(prevAngle);
      expect(parsed.scale).toBeLessThanOrEqual(prevScale);
      expect(pose.opacity).toBeLessThanOrEqual(prevOpacity);
      // 左右对称
      const mirror = computeCarouselPose(-s, W);
      expect(mirror.opacity).toBe(pose.opacity);
      expect(parseCarouselTransform(mirror.transform).scale).toBe(parsed.scale);
      prevAngle = Math.abs(parsed.rotateY);
      prevScale = parsed.scale;
      prevOpacity = pose.opacity;
    }

    // 落定尾段（|offset| <= 0.03）提前收敛至 opacity=1，杜绝最后 1 帧 Backdrop Root 闪动
    expect(computeCarouselPose(0.025, W).opacity).toBe(1);
    expect(computeCarouselPose(-0.025, W).opacity).toBe(1);
  });

  it('2. 任何转场仅激活 2 张面板（含底栏跨页直达 AI ↔ 音乐），中间页绝不参与重绘', () => {
    // TAB_ORDER: [1(AI), 0(单词), 3(收藏), 2(音乐)]
    const adj = resolveCarouselPair(1, 0, TAB_ORDER);
    expect(adj).toEqual({ from: 1, to: 0, dir: 1, liveTabs: [1, 0], directJump: false, blocked: false });

    // 跨 3 格直达：AI(1) -> 音乐(2)，严禁把单词(0)/收藏(3)拉入 liveTabs
    const aiToMusic = resolveCarouselPair(1, 2, TAB_ORDER);
    expect(aiToMusic).toEqual({ from: 1, to: 2, dir: 1, liveTabs: [1, 2], directJump: true, blocked: false });
    expect(aiToMusic!.liveTabs).toHaveLength(2);
    expect(aiToMusic!.liveTabs).not.toContain(0);
    expect(aiToMusic!.liveTabs).not.toContain(3);

    // 反向跨 3 格直达：音乐(2) -> AI(1)
    const musicToAi = resolveCarouselPair(2, 1, TAB_ORDER);
    expect(musicToAi).toEqual({ from: 2, to: 1, dir: -1, liveTabs: [2, 1], directJump: true, blocked: false });

    // 进度与偏移映射：p=0 时 from=0 / to=dir；p=1 时 from=-dir / to=0
    expect(panelOffsetsForProgress(0, 1, false)).toEqual({ fromOffset: 0, toOffset: 1 });
    expect(panelOffsetsForProgress(0.5, 1, false)).toEqual({ fromOffset: -0.5, toOffset: 0.5 });
    expect(panelOffsetsForProgress(1, 1, false)).toEqual({ fromOffset: -1, toOffset: 0 });
    expect(panelOffsetsForProgress(0, -1, false)).toEqual({ fromOffset: 0, toOffset: -1 });
    expect(panelOffsetsForProgress(1, -1, false)).toEqual({ fromOffset: 1, toOffset: 0 });

    // 同页与非法 Tab 处理
    expect(resolveCarouselPair(0, 0, TAB_ORDER)?.blocked).toBe(true);
    expect(resolveCarouselPair(0, 99, TAB_ORDER)).toBeNull();
  });

  it('3. 首尾端渐近阻尼严格单调且阻力递增，柔和微倾不撞死墙', () => {
    expect(dampCarouselBoundary(0, W)).toBe(0);
    expect(dampCarouselBoundary(-80, W)).toBe(0);
    expect(dampCarouselBoundary(Number.NaN, W)).toBe(0);

    const drags = [20, 60, 140, 280, 600, 2000];
    let prev = 0;
    let prevSlope = Infinity;
    let prevDx = 0;
    for (const dx of drags) {
      const p = dampCarouselBoundary(dx, W);
      expect(p).toBeGreaterThan(prev);
      expect(p).toBeLessThan(CAROUSEL_BOUNDARY_MAX_RATIO);
      const slope = (p - prev) / (dx - prevDx);
      expect(slope).toBeLessThan(prevSlope);
      prevSlope = slope;
      prev = p;
      prevDx = dx;
    }
  });

  it('4. 速度阈值松手吸附、物理曲线求值与直达时长（300–360ms）', () => {
    // 距离过阈值即使慢速也翻页
    expect(shouldCommitCarousel(CAROUSEL_COMMIT_RULE.commitAt, 0)).toBe(true);
    expect(shouldCommitCarousel(0.55, 0)).toBe(true);

    // 距离未过半但快速轻甩达速度阈值即干脆翻页
    expect(shouldCommitCarousel(0.15, CAROUSEL_COMMIT_RULE.flickSpeed + 0.05)).toBe(true);
    // 慢速小幅拖动回弹原页
    expect(shouldCommitCarousel(0.15, 0.08)).toBe(false);
    // 位移过小连甩不翻，反向/零位移不翻
    expect(shouldCommitCarousel(CAROUSEL_COMMIT_RULE.flickAt - 0.02, 2.5)).toBe(false);
    expect(shouldCommitCarousel(0, 3)).toBe(false);
    expect(shouldCommitCarousel(-0.3, 3)).toBe(false);

    // cubic-bezier(0.22, 1, 0.36, 1) 求值精度与单调无过冲
    expect(CAROUSEL_EASING).toBe('cubic-bezier(0.22, 1, 0.36, 1)');
    expect(evalCarouselEasing(0)).toBe(0);
    expect(evalCarouselEasing(1)).toBe(1);
    let prev = 0;
    for (let i = 1; i <= 20; i += 1) {
      const v = evalCarouselEasing(i / 20);
      expect(v).toBeGreaterThanOrEqual(prev);
      expect(v).toBeLessThanOrEqual(1);
      prev = v;
    }
    // 快启柔收特征：t=0.25 时进度应明显超过线性 0.5
    expect(evalCarouselEasing(0.25)).toBeGreaterThan(0.5);

    // 直达与收尾时长落在规范区间
    expect(CAROUSEL_DIRECT_MS).toBeGreaterThanOrEqual(300);
    expect(CAROUSEL_DIRECT_MS).toBeLessThanOrEqual(360);
    expect(carouselDirectMs(false)).toBe(CAROUSEL_DIRECT_MS);
    expect(carouselDirectMs(true)).toBe(CAROUSEL_REDUCED_MS);
    expect(carouselSettleMs(0)).toBe(CAROUSEL_SETTLE_MIN_MS);
    expect(carouselSettleMs(1)).toBe(CAROUSEL_SETTLE_MAX_MS);
    expect(carouselSettleMs(0.6)).toBeGreaterThan(carouselSettleMs(0.2));
  });

  it('5. 方向锁与 useContentBounce 严格互斥，且白名单全覆盖拖拽/弹窗/横滚/输入/悬浮球/自定义标记', () => {
    expect(CAROUSEL_DEADZONE_PX).toBeGreaterThanOrEqual(6);
    expect(CAROUSEL_DEADZONE_PX).toBeLessThanOrEqual(8);
    expect(CAROUSEL_AXIS_RATIO).toBe(1.15);

    // 死区内保持 null
    expect(resolveCarouselAxis(0, 0)).toBeNull();
    expect(resolveCarouselAxis(6, 5)).toBeNull();

    // 明确横向滑动：旋转木马锁 'x'，同时橡皮筋同样锁 'x' 永久让权，零冲突
    expect(resolveCarouselAxis(16, 4)).toBe('x');
    expect(resolveAxisLock(16, 4)).toBe('x');
    expect(resolveCarouselAxis(-20, 6)).toBe('x');
    expect(resolveAxisLock(-20, 6)).toBe('x');

    // 明确纵向滑动或斜竖滑：旋转木马锁 'y' 永久让权给原生滚动与橡皮筋
    expect(resolveCarouselAxis(4, 16)).toBe('y');
    expect(resolveAxisLock(4, 16)).toBe('y');
    expect(resolveCarouselAxis(10, 10)).toBe('y');

    // 白名单选择器覆盖全部要求场景
    for (const token of [
      'input',
      'textarea',
      'select',
      '[role="slider"]',
      'uni-slider',
      '.player-slider',
      '[data-no-tab-swipe]',
      '[data-horizontal-scroll]',
      '.md-table',
      '.md-pre',
      '.fav-tabs',
      '.music-orb',
      '.ai-agent-orb-root',
      '.session-mistake-root',
      '.bottom-nav',
      '.composer',
      '.is-dragging',
      '.today-sort-list.is-dragging-list',
      '.story-theater-mask',
      '[role="dialog"]'
    ]) {
      expect(CAROUSEL_EXEMPT_SELECTOR, `CAROUSEL_EXEMPT_SELECTOR must include ${token}`).toContain(token);
    }
  });

  it('6. prefers-reduced-motion: reduce 退化为无 3D 旋转的极简柔和过渡', () => {
    const mid = computeCarouselPose(0.5, W, { reducedMotion: true });
    const far = computeCarouselPose(1, W, { reducedMotion: true });
    const center = computeCarouselPose(0, W, { reducedMotion: true });

    expect(center.transform).toBe('');
    expect(mid.transform).toBe('');
    expect(far.transform).toBe('');
    expect(mid.transform).not.toContain('rotateY');
    expect(mid.transform).not.toContain('perspective');
    expect(center.opacity).toBe(1);
    expect(mid.opacity).toBeCloseTo(0.5, 4);
    expect(far.opacity).toBe(0);
    expect(carouselSettleMs(0.8, true)).toBe(CAROUSEL_REDUCED_MS);
  });
});

describe('Phase A3-4b-4 index.vue 零闪屏架构与工程红线守卫', () => {
  it('7. 严禁 preserve-3d / 非法 CSS 过渡，底栏严格在变换容器之外，保护被动监听与各 Tab 滚动记忆', () => {
    const indexSrc = readSrc('src/pages/index/index.vue');
    const indexClean = stripComments(indexSrc);
    const carouselClean = stripComments(readSrc('src/utils/tabCarousel.ts'));

    // 工程红线：0 v-html/innerHTML、0 非法 CSS 过渡、0 transform-style: preserve-3d
    for (const [name, code] of [
      ['index.vue', indexClean],
      ['tabCarousel.ts', carouselClean]
    ]) {
      expect(code, `${name} must not use v-html/innerHTML`).not.toMatch(/v-html|\.innerHTML/);
      expect(code, `${name} must not transition backdrop-filter/border-radius/filter/box-shadow`).not.toMatch(
        /transition\s*:[^;]*(?:backdrop-filter|border-radius|\bfilter\b|box-shadow)/i
      );
      expect(code, `${name} must NEVER use preserve-3d`).not.toMatch(/preserve-3d/i);
    }

    // BottomNav 严格位于 .tab-track 之外（避免任何旋转/变换劫持 fixed 底栏）
    const templatePart = indexSrc.slice(0, indexSrc.indexOf('</template>'));
    const trackCloseIdx = templatePart.indexOf('</view>\n\n    <BottomNav') > -1
      ? templatePart.indexOf('</view>\n\n    <BottomNav')
      : templatePart.indexOf('<BottomNav');
    const lastTabPanelIdx = templatePart.lastIndexOf('class="tab-panel"');
    expect(trackCloseIdx).toBeGreaterThan(lastTabPanelIdx);
    expect(indexSrc).toContain('<BottomNav v-if="experimental" :current="tab" :preview="previewTab" :sync="turning" @pick="go" />');

    // 保持被动监听（120Hz 竖滑零阻塞）与各 Tab 滚动记忆、onHide/onBeforeUnmount 清理
    expect(indexSrc).toContain('@touchstart.passive="onTouchStart"');
    expect(indexSrc).toContain('@touchmove.passive="onTouchMove"');
    expect(indexSrc).toContain('@touchend.passive="onTouchEnd"');
    expect(indexSrc).toContain('@touchcancel.passive="resetGesture"');
    expect(indexSrc).toContain('createTabScrollMemory');
    expect(indexSrc).toContain('CAROUSEL_EXEMPT_SELECTOR');
    expect(indexSrc).toContain("el.style.transformOrigin = ''");
    expect(indexSrc).toContain("el.style.willChange = ''");
    expect(indexSrc).toContain('backface-visibility: hidden;');
  });
});
