import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  POSE,
  TAB_SETTLE_EASING,
  createTabScrollMemory,
  dampBeyond,
  flatSlideTransform,
  horizontalEdgeTransform,
  panelOpacity,
  pillBlendProgress,
  poseTransform,
  resolveHorizontalEdgeTargets,
  settleMs,
  shouldCommit,
  spanMs,
  transitionSurfaceOpacity,
  TURN_RULE
} from '@/utils/tabMotion';

const W = 393;

/** 从 transform 字符串里掏出数字，断言用（注意 translate3d 里的 3 别被当成数值） */
function parse(t: string) {
  const [x, y, z] = t.match(/translate3d\(([^)]+)\)/)![1].split(',').map((v) => parseFloat(v));
  return {
    x,
    y,
    z,
    rotate: parseFloat(t.match(/rotateY\(([^)]+)\)/)![1]),
    scale: parseFloat(t.match(/scale\(([^)]+)\)/)![1])
  };
}

describe('poseTransform：旋转木马的摆位', () => {
  it('正对镜头时是干净的零位', () => {
    expect(poseTransform(0, W)).toBe('translate3d(0px, 0, 0px) rotateY(0deg) scale(1)');
  });

  it('页面在左边时右边缘朝向观众（正角度），不能转反', () => {
    expect(parse(poseTransform(-1, W)).rotate).toBe(POSE.angle);
    expect(parse(poseTransform(1, W)).rotate).toBe(-POSE.angle);
    expect(parse(poseTransform(-0.4, W)).rotate).toBeCloseTo(POSE.angle * 0.4, 4);
  });

  it('横向位移跟手指走，方向和位置一致（中间段一页略小于一屏，让两页贴住）', () => {
    expect(parse(poseTransform(-0.5, W)).x).toBe((-W / 2) * POSE.spread);
    expect(parse(poseTransform(0.5, W)).x).toBe((W / 2) * POSE.spread);
    expect(parse(poseTransform(-0.3, W)).x).toBe((-W * 0.3) * POSE.spread);
  });

  it('终点必须把旧页完全推出屏幕：透视会缩水，位移要大于一屏', () => {
    const end = Math.abs(parse(poseTransform(-1, W)).x);
    expect(end).toBeCloseTo(W * (POSE.spread + POSE.tail), 1);
    expect(end).toBeGreaterThan(W);
    // 补位移只发生在最后 12%：0.88 之前必须还是标准 spread，别提前推
    expect(parse(poseTransform(-0.88, W)).x).toBe(-W * 0.88 * POSE.spread);
    const a = Math.abs(parse(poseTransform(-0.9, W)).x);
    const b = Math.abs(parse(poseTransform(-0.91, W)).x);
    expect(b - a).toBeLessThan(W * 0.03);
  });

  it('缩放必须连续：手指每动 0.8px 都要有变化（两位小数只剩五级台阶）', () => {
    for (let i = 1; i < 12; i++) {
      const p = i / 20;
      const q = p + 2 / W; // 约 0.8px 手指
      expect(parse(poseTransform(p, W)).scale).not.toBe(parse(poseTransform(q, W)).scale);
    }
  });

  it('越往侧面越退、越小，且两侧对称', () => {
    const near = parse(poseTransform(0.2, W));
    const far = parse(poseTransform(0.9, W));
    expect(near.z).toBeGreaterThan(far.z);
    expect(near.scale).toBeGreaterThan(far.scale);
    expect(parse(poseTransform(-0.9, W)).scale).toBe(far.scale);
    expect(parse(poseTransform(-0.9, W)).z).toBe(far.z);
    expect(parse(poseTransform(-0.9, W)).x).toBe(-far.x);
  });

  it('缩放有下限，页面不会缩成一条线；4 Tab 跨格旋转角不翻转过 ±90°', () => {
    expect(parse(poseTransform(20, W)).scale).toBe(0.6);
    expect(parse(poseTransform(3, W)).rotate).toBe(-90);
    expect(parse(poseTransform(-3, W)).rotate).toBe(90);
    expect(parse(poseTransform(5, W)).rotate).toBe(-90);
    expect(parse(poseTransform(-5, W)).rotate).toBe(90);
  });

  it('不出 -0 这种脏值（会影响字符串比较和测试）', () => {
    expect(poseTransform(-0.001, W)).not.toContain('-0px');
    expect(poseTransform(-0.001, W)).not.toContain('rotateY(-0deg)');
  });
});

describe('dampBeyond：到头之后的阻尼', () => {
  it('默认只跟两成', () => {
    expect(dampBeyond(100)).toBe(20);
    expect(dampBeyond(-100)).toBe(-20);
  });
  it('手指走多远都不会真的翻过去', () => {
    const W = 393;
    expect(dampBeyond(W * 3) / W).toBeLessThan(1);
  });
});

describe('shouldCommit：松手判定', () => {
  it('拖过半屏一定翻（慢也算）', () => {
    expect(shouldCommit(0.5, 0)).toBe(true);
    expect(shouldCommit(0.3, 0)).toBe(true);
  });

  it('刚动一点又没速度，弹回去', () => {
    expect(shouldCommit(0.1, 0)).toBe(false);
    expect(shouldCommit(0.2, 0.05)).toBe(false);
  });

  it('甩得够快就翻，不用拖很远', () => {
    expect(shouldCommit(TURN_RULE.flickAt + 0.01, TURN_RULE.flickSpeed + 0.05)).toBe(true);
  });

  it('位移太小连甩都不算', () => {
    expect(shouldCommit(TURN_RULE.flickAt - 0.02, 3)).toBe(false);
  });

  it('没拖动 / 反向都不翻', () => {
    expect(shouldCommit(0, 5)).toBe(false);
    expect(shouldCommit(-0.4, 5)).toBe(false);
  });
});

describe('收尾时长与舒缓曲线', () => {
  it('导出统一的舒缓减速贝塞尔曲线常量', () => {
    expect(TAB_SETTLE_EASING).toBe('cubic-bezier(0.22, 1, 0.36, 1)');
  });

  it('走得越远收得越久，平滑落在 340~400ms 区间', () => {
    expect(settleMs(0)).toBe(340);
    expect(settleMs(0.5)).toBe(370);
    expect(settleMs(1)).toBe(400);
    expect(settleMs(0.5)).toBeGreaterThan(settleMs(0.2));
    expect(settleMs(0.2)).toBeGreaterThanOrEqual(340);
    expect(settleMs(1.5)).toBe(400);
  });

  it('跨格多给一点时间（覆盖 4 Tab 跨 1/2/3 格，一格 350ms 起）', () => {
    expect(spanMs(1)).toBe(350);
    expect(spanMs(2)).toBe(390);
    expect(spanMs(3)).toBe(430);
    expect(spanMs(2)).toBeGreaterThan(spanMs(1));
    expect(spanMs(3)).toBeGreaterThan(spanMs(2));
  });
});

describe('panelOpacity：切页透明度五次平滑衰减（smootherstep）', () => {
  it('正对镜头为 1，侧退到 |offset|>=1 柔和落在 0.78', () => {
    expect(panelOpacity(0)).toBe(1);
    expect(panelOpacity(1)).toBeCloseTo(0.78, 4);
    expect(panelOpacity(-1)).toBeCloseTo(0.78, 4);
    expect(panelOpacity(2)).toBeCloseTo(0.78, 4);
    expect(panelOpacity(-2)).toBeCloseTo(0.78, 4);
  });

  it('左右严格对称、中点精确平分且在 [0, 1] 单调递减', () => {
    const samples = [0, 0.15, 0.35, 0.5, 0.75, 0.9, 1];
    for (let i = 0; i < samples.length; i += 1) {
      const s = samples[i];
      expect(panelOpacity(s)).toBe(panelOpacity(-s));
      if (i > 0) {
        expect(panelOpacity(s)).toBeLessThan(panelOpacity(samples[i - 1]));
      }
    }
    expect(panelOpacity(0.5)).toBeCloseTo(0.89, 4);
  });

  it('smootherstep 起手与落地两端极柔和且相邻微步连续无跳变', () => {
    expect(1 - panelOpacity(0.05)).toBeLessThan(0.001);
    expect(panelOpacity(0.95) - 0.78).toBeLessThan(0.001);
    for (let i = 0; i < 50; i += 1) {
      const a = i / 50;
      const b = (i + 1) / 50;
      expect(Math.abs(panelOpacity(b) - panelOpacity(a))).toBeLessThan(0.015);
    }
  });
});

describe('transitionSurfaceOpacity：滑动渐变遮罩系数（smootherstep）', () => {
  it('起点与终点均为 0，中点 0.5 达到柔和峰值 0.14 且严格对称', () => {
    expect(transitionSurfaceOpacity(0)).toBe(0);
    expect(transitionSurfaceOpacity(1)).toBe(0);
    expect(transitionSurfaceOpacity(-0.3)).toBe(0);
    expect(transitionSurfaceOpacity(1.4)).toBe(0);
    expect(transitionSurfaceOpacity(0.5)).toBeCloseTo(0.14, 4);
    expect(transitionSurfaceOpacity(0.25)).toBeCloseTo(transitionSurfaceOpacity(0.75), 4);
    expect(transitionSurfaceOpacity(0.025)).toBeLessThan(0.001);
    expect(transitionSurfaceOpacity(0.975)).toBeLessThan(0.001);
  });

  it('前半段单调上升，后半段单调下降且全程连续', () => {
    for (let i = 0; i < 20; i += 1) {
      const a = i / 40;
      const b = (i + 1) / 40;
      expect(transitionSurfaceOpacity(b)).toBeGreaterThanOrEqual(transitionSurfaceOpacity(a));
      expect(transitionSurfaceOpacity(b) - transitionSurfaceOpacity(a)).toBeLessThan(0.02);
    }
    for (let i = 20; i < 40; i += 1) {
      const a = i / 40;
      const b = (i + 1) / 40;
      expect(transitionSurfaceOpacity(b)).toBeLessThanOrEqual(transitionSurfaceOpacity(a));
    }
  });
});

describe('pillBlendProgress：底栏胶囊平滑插值', () => {
  it('起点严格等于 fromIndex，终点严格等于 toIndex，中点精确居中', () => {
    expect(pillBlendProgress(0, 0, 1)).toBe(0);
    expect(pillBlendProgress(1, 0, 1)).toBe(1);
    expect(pillBlendProgress(0.5, 0, 1)).toBeCloseTo(0.5, 4);
    expect(pillBlendProgress(0, 2, 0)).toBe(2);
    expect(pillBlendProgress(1, 2, 0)).toBe(0);
    expect(pillBlendProgress(0.5, 2, 0)).toBeCloseTo(1, 4);
  });

  it('越界 progress 被钳制在端点，且正向单调递增、反向单调递减', () => {
    expect(pillBlendProgress(-0.5, 1, 2)).toBe(1);
    expect(pillBlendProgress(1.5, 1, 2)).toBe(2);

    let prevFwd = pillBlendProgress(0, 0, 2);
    let prevRev = pillBlendProgress(0, 2, 0);
    for (let i = 1; i <= 10; i += 1) {
      const p = i / 10;
      const fwd = pillBlendProgress(p, 0, 2);
      const rev = pillBlendProgress(p, 2, 0);
      expect(fwd).toBeGreaterThan(prevFwd);
      expect(rev).toBeLessThan(prevRev);
      prevFwd = fwd;
      prevRev = rev;
    }
  });

  it('4 Tab 跨 3 格（0↔3）起点/中点/终点与单调性正确', () => {
    expect(pillBlendProgress(0, 0, 3)).toBe(0);
    expect(pillBlendProgress(0.5, 0, 3)).toBeCloseTo(1.5, 4);
    expect(pillBlendProgress(1, 0, 3)).toBe(3);
    expect(pillBlendProgress(0, 3, 0)).toBe(3);
    expect(pillBlendProgress(0.5, 3, 0)).toBeCloseTo(1.5, 4);
    expect(pillBlendProgress(1, 3, 0)).toBe(0);

    let prev = pillBlendProgress(0, 0, 3);
    for (let i = 1; i <= 12; i += 1) {
      const next = pillBlendProgress(i / 12, 0, 3);
      expect(next).toBeGreaterThan(prev);
      prev = next;
    }
  });
});

describe('4 Tab 跨格摆位与遮罩一致性（span=1/2/3）', () => {
  it('3 格远端面板完全出屏且透明度与遮罩两端严格对齐稳态', () => {
    const pos3 = parse(poseTransform(3, W));
    const neg3 = parse(poseTransform(-3, W));
    expect(Math.abs(pos3.x)).toBeGreaterThan(W * 3);
    expect(neg3.x).toBe(-pos3.x);
    expect(pos3.z).toBeLessThan(parse(poseTransform(2, W)).z);
    expect(panelOpacity(3)).toBeCloseTo(0.78, 4);
    expect(panelOpacity(-3)).toBeCloseTo(0.78, 4);
    expect(transitionSurfaceOpacity(0)).toBe(0);
    expect(transitionSurfaceOpacity(1)).toBe(0);
    expect(transitionSurfaceOpacity(1.5 / 3)).toBeCloseTo(0.14, 4);
  });
});

describe('v6.2.6 恒定玻璃纯 2D 平推摆位与全 Tab 独立滚动记忆', () => {
  it('flatSlideTransform 严格输出纯 2D translate3d 水平平推，不含 rotateY / scale / Z 轴与 -0px', () => {
    expect(flatSlideTransform(0, W)).toBe('translate3d(0px, 0, 0)');
    expect(flatSlideTransform(1, W)).toBe(`translate3d(${W}px, 0, 0)`);
    expect(flatSlideTransform(-1, W)).toBe(`translate3d(-${W}px, 0, 0)`);
    expect(flatSlideTransform(0.5, 400)).toBe('translate3d(200px, 0, 0)');
    expect(flatSlideTransform(-0.0001, W)).not.toContain('-0px');
    expect(flatSlideTransform(0.4, W)).not.toContain('rotateY');
    expect(flatSlideTransform(0.4, W)).not.toContain('scale');
  });

  it('单词主页(tab 0)与 AI/收藏/音乐平等拥有独立 scrollTop 记忆，互不污染', () => {
    const memo = createTabScrollMemory();
    expect(memo.get(0)).toBe(0);
    expect(memo.get(1)).toBe(0);

    // 主页滚动到 680px 后切去 AI（AI 滚到底部 2800px），切回主页严格还原 680px
    memo.save(0, 680.4);
    memo.save(1, 2800);
    memo.save(3, 420);
    memo.save(2, 190);

    expect(memo.get(0)).toBe(680);
    expect(memo.get(1)).toBe(2800);
    expect(memo.get(3)).toBe(420);
    expect(memo.get(2)).toBe(190);

    // 负数与 NaN 被安全钳制到 0，不影响其他 Tab
    memo.save(1, -50);
    memo.save(2, Number.NaN);
    expect(memo.get(1)).toBe(0);
    expect(memo.get(2)).toBe(0);
    expect(memo.get(0)).toBe(680);

    memo.clear(1);
    expect(memo.get(1)).toBe(0);
    expect(memo.get(0)).toBe(680);
  });
});

describe('横向边界橡皮筋无暗幕无缝回归（最左 AI 右拉 / 最右音乐左拉）', () => {
  it('horizontalEdgeTransform 仅输出纯 GPU translate3d(x, 0, 0) 且不产生 -0px / NaN', () => {
    expect(horizontalEdgeTransform(0)).toBe('translate3d(0px, 0, 0)');
    expect(horizontalEdgeTransform(48.126)).toBe('translate3d(48.13px, 0, 0)');
    expect(horizontalEdgeTransform(-52.4)).toBe('translate3d(-52.4px, 0, 0)');
    expect(horizontalEdgeTransform(-0.0001)).toBe('translate3d(0px, 0, 0)');
    expect(horizontalEdgeTransform(Number.NaN)).toBe('translate3d(0px, 0, 0)');
  });

  it('resolveHorizontalEdgeTargets 在 AI / 音乐面板只命中前景内容节点，严禁命中 .tab-panel 或含 --head-veil 的 .ai-head 外壳', () => {
    const aiContent = { id: 'ai-content' } as unknown as HTMLElement;
    const aiHead = { id: 'ai-head' } as unknown as HTMLElement;
    const aiTopBar = { id: 'ai-top-bar' } as unknown as HTMLElement;
    const aiPanel = {
      id: 'tab-1',
      classList: { contains: () => false },
      querySelector: (sel: string) => {
        if (sel === '.page-content') return aiContent;
        if (sel === '.ai-head .top-bar') return aiTopBar;
        return null;
      }
    } as unknown as HTMLElement;
    const aiTargets = resolveHorizontalEdgeTargets(aiPanel);
    expect(aiTargets).toEqual([aiContent, aiTopBar]);
    expect(aiTargets).not.toContain(aiPanel);
    expect(aiTargets).not.toContain(aiHead);

    const musicContent = { id: 'music-content' } as unknown as HTMLElement;
    const playerCard = { id: 'player-card' } as unknown as HTMLElement;
    const musicPanel = {
      id: 'tab-2',
      classList: { contains: () => false },
      querySelector: (sel: string) => {
        if (sel === '.page-content') return musicContent;
        if (sel === '.player-card') return playerCard;
        return null;
      }
    } as unknown as HTMLElement;
    const musicTargets = resolveHorizontalEdgeTargets(musicPanel);
    expect(musicTargets).toEqual([musicContent, playerCard]);
    expect(musicTargets).not.toContain(musicPanel);

    expect(resolveHorizontalEdgeTargets(null)).toEqual([]);
  });

  it('App.vue 与 index.vue 源码契约：壁纸与雾化层稳居 .tab-track 之外、面板全透明零阴影、禁用横向原生 overscroll，且边界回弹不启 .is-live 全屏裁切', () => {
    const root = resolve(process.cwd());
    const appVue = readFileSync(resolve(root, 'src/App.vue'), 'utf8');
    const indexVue = readFileSync(resolve(root, 'src/pages/index/index.vue'), 'utf8');

    // 壁纸与压暗遮罩固定在 html 根伪元素，不在 .tab-track 内部
    expect(appVue).toMatch(/html\.has-photo::before\s*\{[^}]*position:\s*fixed;[^}]*z-index:\s*-1;/s);
    expect(appVue).toMatch(/html\s*\{[^}]*overscroll-behavior-x:\s*none;/s);
    expect(appVue).toMatch(/page,\s*body\s*\{[^}]*overscroll-behavior-x:\s*none;/s);
    expect(appVue).toMatch(/\.page\s*\{[^}]*overscroll-behavior-x:\s*none;[^}]*background:\s*transparent;/s);

    // .tab-track / .tab-panel 强制透明、0 box-shadow、禁用横向原生 overscroll
    expect(indexVue).toMatch(/\.tab-track\s*\{[^}]*background:\s*transparent;[^}]*box-shadow:\s*none;[^}]*overscroll-behavior-x:\s*none;/s);
    expect(indexVue).toMatch(/\.tab-panel\s*\{[^}]*background:\s*transparent;[^}]*box-shadow:\s*none;[^}]*overscroll-behavior-x:\s*none;/s);

    // blocked 横向边界橡皮筋仅平移前景目标节点，不激活 .page.is-turning / .tab-panel.is-live，归位彻底清空 transform/will-change
    expect(indexVue).toContain('resolveHorizontalEdgeTargets');
    expect(indexVue).toContain('horizontalEdgeTransform');
    expect(indexVue).toContain("el.style.willChange = ''");
    expect(indexVue).toMatch(/\.tab-panel\.is-live\s*\{[^}]*background:\s*transparent;[^}]*box-shadow:\s*none;[^}]*overflow:\s*visible;/s);
    expect(indexVue).not.toMatch(/v-html|\.innerHTML/);
    expect(indexVue).not.toMatch(/transition\s*:[^;]*(?:backdrop-filter|border-radius|\bfilter\b)/i);

    // AI 首页（非对话态）彻底剥离 --head-veil 顶部暗罩与固定顶栏，对话态（view === 'chat'）100% 保留无界渐变顶栏
    const aiPanelVue = readFileSync(resolve(root, 'src/components/panels/AiPanel.vue'), 'utf8');
    expect(aiPanelVue).toContain('<view v-if="view === \'chat\'" class="ai-head is-chat"');
    expect(aiPanelVue).toContain('class="top-bar ai-home-top-bar"');
    expect(aiPanelVue).not.toContain('.ai-head.is-solid::before');
    expect(aiPanelVue).toMatch(/\.ai-head\.is-chat::before\s*\{[^}]*background:\s*var\(--head-veil\);[^}]*opacity:\s*1;/s);
    expect(aiPanelVue).toMatch(/\.ai-page\.is-chat-view\s+\.page-content\s*\{\s*padding-top:\s*176rpx;\s*\}/);
    expect(aiPanelVue).not.toMatch(/v-html|\.innerHTML/);
    expect(aiPanelVue).not.toMatch(/transition\s*:[^;]*(?:backdrop-filter|border-radius|\bfilter\b)/i);
  });
});
