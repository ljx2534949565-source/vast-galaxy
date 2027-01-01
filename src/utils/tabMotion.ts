/**
 * 左右切板块的 3D 摆位（旋转木马）。
 *
 * 三个板块像贴在一个竖着的圆筒侧面：当前页正对镜头，邻页转到侧后方，
 * 越远越斜、越退、越小。所有计算都只跟「相对当前进度的页偏移」有关，
 * 所以拖到一半、回弹、点击切换共用同一套坐标，不会出现两种手感。
 *
 * 这里是纯函数，不碰 DOM —— 手势和样式都从这几个函数取值，单测直接覆盖。
 */

export interface PoseOptions {
  /** 相邻一页的最大旋转角（度）：越大越像圆筒，越小越像平移 */
  angle: number;
  /** 一页的横向位移倍数：中间段用来让两页贴住（小于 1 才不会互相压） */
  spread: number;
  /** 末端额外多推的距离（屏宽倍数）：补掉透视缩水，旧页在终点必须完全出屏 */
  tail: number;
  /** 转到侧面时额外后退的距离（px），配合透视产生近大远小 */
  depth: number;
  /** 转到侧面时额外缩小的比例（每页） */
  shrink: number;
}

/** 调参入口：改这里就能整体改手感 */
export const POSE: PoseOptions = {
  angle: 30,
  spread: 0.92,
  tail: 0.16,
  depth: 110,
  shrink: 0.055
};

/* 透视距离写在 index.vue 的 .tab-track 上：越小越夸张。
   它属于舞台样式而不是摆位计算，所以不在这里重复一份常量。 */

/* 精度必须给够：scale 只要保留两位小数，整段转场的缩放就只有五六级台阶
   （总变化 5.5%，每级 1% ≈ 4px），慢速拖动时会看见页面一跳一跳地胀缩。
   px/deg 用不到这么细，但统一取四位省得以后再踩同一个坑。 */
const round = (n: number, digits = 4) => {
  const p = 10 ** digits;
  const v = Math.round(n * p) / p;
  return v === 0 ? 0 : v;
};

/**
 * 页偏移 → CSS transform。
 * offset 以「页」为单位：0 = 正对镜头，-1 = 退到左边一屏，+1 = 右边一屏。
 */
export function poseTransform(offset: number, width: number, opt: PoseOptions = POSE): string {
  const abs = Math.abs(offset);
  /* 透视会把位移按 d/(d-z) 缩掉一成多：0.92 屏在终点只剩 0.82 屏，
     旧页会留十几像素的边在屏幕里，落地清理前一直看得见。
     最后 12% 把位移补到 1.08 屏；smoothstep 两端导数为 0，中间段
     完全不动，两页照样贴得住，也不会突然加速。 */
  const t = Math.min(1, Math.max(0, (abs - 0.88) / 0.12));
  const push = opt.spread + opt.tail * t * t * (3 - 2 * t);
  const x = round(offset * width * push);
  const z = round(-abs * opt.depth);
  // 负角度 = 右侧远处；页面在左时右边缘朝向观众，所以角度随 offset 反号
  // 4 Tab 跨 3 格时限制在 ±90° 内，避免侧退面板翻转露出背面
  const rotate = round(Math.max(-90, Math.min(90, -offset * opt.angle)));
  const scale = round(Math.max(0.6, 1 - abs * opt.shrink));
  return `translate3d(${x}px, 0, ${z}px) rotateY(${rotate}deg) scale(${scale})`;
}

/**
 * 到头了还继续拖：位移打个折，手指走了 100px 页面只挪 20px，
 * 松手再弹回去 —— 和上下撞墙的橡皮筋是同一个意思。
 */
export function dampBeyond(raw: number, ratio = 0.2): number {
  return raw * ratio;
}

export interface TurnRule {
  /** 拖过屏幕宽度的这个比例就直接翻页（不看好坏，只看距离） */
  commitAt: number;
  /** 距离不够但甩得够快也算：至少要拖过这么多 */
  flickAt: number;
  /** 「甩」的判定速度（px/ms，沿拖动方向） */
  flickSpeed: number;
}

export const TURN_RULE: TurnRule = {
  commitAt: 0.3,
  flickAt: 0.11,
  flickSpeed: 0.16
};

/**
 * 松手这一下：翻过去还是弹回来。
 * progress 是当前已经拖出的页数（0~1），speed 是沿拖动方向的速度（px/ms）。
 */
export function shouldCommit(progress: number, speed: number, rule: TurnRule = TURN_RULE): boolean {
  if (!(progress > 0)) return false;
  if (progress >= rule.commitAt) return true;
  return progress >= rule.flickAt && speed >= rule.flickSpeed;
}

/**
 * 纯 2D 水平平推摆位（无 rotateY / 无 perspective / 无 opacity 降级）：
 * 左右滑切 Tab 全程维持用户当前「雾化与玻璃」参数不变，不创建 Backdrop Root，
 * 彻底消除 Android WebView 3D 重采样导致的整屏闪空与卡片闪烁。
 */
export function flatSlideTransform(offset: number, width: number): string {
  const safeOffset = Number.isFinite(offset) ? offset : 0;
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 0;
  const x = round(safeOffset * safeWidth, 2);
  return `translate3d(${x}px, 0, 0)`;
}

/**
 * 横向边界橡皮筋位移（最左 AI 继续右拉 / 最右音乐继续左拉）：
 * 仅按纯 GPU translate3d(x, 0, 0) 输出阻尼位移，不做任何全屏面板切换或阴影裁切。
 */
export function horizontalEdgeTransform(dxPx: number): string {
  const safe = Number.isFinite(dxPx) ? round(dxPx, 2) : 0;
  return `translate3d(${safe}px, 0, 0)`;
}

/**
 * 解析横向边界橡皮筋允许平移的前景目标节点：
 * - 绝不返回 .tab-panel 本身，也绝不返回承载全宽 --head-veil 顶部压暗遮罩的 .ai-head 外壳，
 *   确保壁纸、雾化暗层与顶部渐隐遮罩 100% 静止覆盖全屏，彻底消除左右拉出的明暗竖向切线；
 * - 仅平移前景内容区（.page-content）、AI 顶栏内容行（.ai-head .top-bar）及音乐悬浮播放卡（.player-card）。
 */
export function resolveHorizontalEdgeTargets(panel: HTMLElement | null): HTMLElement[] {
  if (!panel || typeof panel.querySelector !== 'function') return [];
  const targets: HTMLElement[] = [];
  const pushUnique = (el: HTMLElement | null) => {
    if (!el || targets.includes(el)) return;
    targets.push(el);
  };
  const content = panel.classList?.contains('page-content')
    ? panel
    : panel.querySelector<HTMLElement>('.page-content');
  pushUnique(content);
  pushUnique(panel.querySelector<HTMLElement>('.ai-head .top-bar'));
  pushUnique(panel.querySelector<HTMLElement>('.player-card'));
  return targets;
}

/** 统一舒缓减速曲线：平滑减速、零回弹抖动，页面与底栏胶囊共用 */
export const TAB_SETTLE_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * 各 Tab 独立的滚动位置记忆器（涵盖单词主页 tab 0、AI tab 1、音乐 tab 2、收藏 tab 3）：
 * 所有 Tab 平等拥有独立隔离的 scrollTop 记忆，切走再划回均精确还原离开时位置，
 * 既不重置到顶部，也不被其他 Tab（尤其是 AI 聊天滚底）污染。
 */
export interface TabScrollMemory {
  save: (tabId: number, scrollTop: number) => number;
  get: (tabId: number) => number;
  clear: (tabId?: number) => void;
  snapshot: () => Record<number, number>;
}

export function createTabScrollMemory(): TabScrollMemory {
  const positions: Record<number, number> = {};
  const clamp = (value: number): number =>
    Number.isFinite(value) && value > 0 ? Math.round(value) : 0;

  return {
    save(tabId: number, scrollTop: number): number {
      const safe = clamp(scrollTop);
      positions[tabId] = safe;
      return safe;
    },
    get(tabId: number): number {
      return positions[tabId] ?? 0;
    },
    clear(tabId?: number): void {
      if (typeof tabId === 'number') {
        delete positions[tabId];
        return;
      }
      for (const key of Object.keys(positions)) {
        delete positions[Number(key)];
      }
    },
    snapshot(): Record<number, number> {
      return { ...positions };
    }
  };
}

/**
 * 收尾动画时长：走得越远收得越久，统一落在 340~400ms 之间，
 * 轻甩与远距收尾均围绕 350ms 左右平滑落定，柔顺不急促也不拖沓。
 */
export function settleMs(remaining: number): number {
  const d = Math.min(1, Math.abs(remaining));
  return Math.round(340 + 60 * d);
}

/** 点底栏的收尾时长：一格 350ms，跨 2 格 390ms，跨 3 格 430ms */
export function spanMs(span: number): number {
  return Math.round(350 + 40 * Math.max(0, Math.abs(span) - 1));
}

/** 五次平滑曲线（smootherstep）：起手与落地两端一阶、二阶导数均为 0 */
function smootherstep01(value: number): number {
  const t = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * 面板相对镜头的透明度插值：
 * 正对镜头 (offset = 0) 为 1，侧退到 |offset| >= 1 时经 smootherstep 柔和落至 0.78，
 * 起手与落定两端一/二阶导数均为 0，消除边缘与亮度突变感。
 */
export function panelOpacity(offset: number): number {
  const abs = Math.abs(Number.isFinite(offset) ? offset : 0);
  const eased = smootherstep01(abs);
  return round(1 - eased * 0.22);
}

/**
 * 转场遮罩/浮层的平滑不透明度系数：
 * progress ∈ [0, 1] 时从 0 经 smootherstep 柔和升至峰值 0.14 (0.5 处)，再平滑回落至 0，
 * 彻底消除透明 → 半透明的边缘跳变。
 */
export function transitionSurfaceOpacity(progress: number): number {
  const p = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  const tri = p <= 0.5 ? p * 2 : (1 - p) * 2;
  const eased = smootherstep01(tri);
  return round(eased * 0.14);
}

/**
 * 底栏液态玻璃胶囊在两个索引间的平滑插值进度：
 * 支持相邻与跨格、正向与反向切换，起点/终点严格对齐整数索引。
 */
export function pillBlendProgress(progress: number, fromIndex: number, toIndex: number): number {
  const eased = smootherstep01(progress);
  return round(fromIndex + (toIndex - fromIndex) * eased);
}
