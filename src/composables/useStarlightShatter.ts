/**
 * 「星璃爆散（Starlight Shatter）」统一答题动效引擎 Composable。
 *
 * 职责：
 * - 统一协调 Layer 1（DOM 选项纯 GPU 物理迸散 + 正确项星光反馈）与 Layer 2（单实例复用 Canvas 位置取色毛玻璃碎晶爆发）；
 * - 自动在内存中维护当前自定义壁纸的 64×64 像素采样表（~16KB，0 持久化），供每颗碎晶 O(1) 就地取色；
 * - 选对瞬间在启动 rAF 前一次性批量读取各选项 getBoundingClientRect()，rAF 内 0 布局读取；
 * - 平时静默 0 帧循环；粒子寿命结束或切题/重开/卸载时立即 cancelAnimationFrame + 清空画布 + 状态归零；
 * - 自动遵循 prefers-reduced-motion: reduce 退化策略，并提供配套自动切题延迟（700ms / 300ms）。
 */
import { getCurrentInstance, onBeforeUnmount, readonly, ref } from 'vue';
import type { AccentPalette } from '@/utils/accentTheme';
import {
  AUTO_NEXT_REDUCED_MS,
  AUTO_NEXT_SHATTER_MS,
  SHATTER_MAX_DURATION_MS,
  buildOptionBurstCssVars,
  clampDpr,
  clearWallpaperSampleGridCache,
  computeOptionBurstVectors,
  createShatterParticles,
  drawShatterParticles,
  getCachedWallpaperSampleGrid,
  loadWallpaperSampleGrid,
  readDomSurfaceContext,
  resolveShatterPalette,
  stepShatterParticles,
  type DistractorTargetRect,
  type OptionBurstVector,
  type RectLike,
  type ShatterPalette,
  type ShatterParticle,
  type ShatterSurfaceContext,
  type WallpaperSampleGrid
} from '@/utils/starlightShatter';

export interface ShatterCanvasLike {
  width: number;
  height: number;
  getContext: (contextId: '2d') => CanvasRenderingContext2D | null;
}

export interface WallpaperSourceSnapshot {
  key: string;
  dataUrl: string;
}

export interface ShatterRuntimeAdapters {
  requestAnimationFrame?: (cb: FrameRequestCallback) => number;
  cancelAnimationFrame?: (id: number) => void;
  now?: () => number;
  prefersReducedMotion?: () => boolean;
  getDevicePixelRatio?: () => number;
  getViewportSize?: () => { width: number; height: number };
  readSurfaceContext?: () => ShatterSurfaceContext;
  /** 可选注入预置壁纸采样表（便于单测确定性验证位置取色） */
  getWallpaperGrid?: () => WallpaperSampleGrid | null;
  rng?: () => number;
}

export interface UseStarlightShatterOptions {
  getAccentPalette: () => AccentPalette | null | undefined;
  /** 返回当前自定义壁纸（仅用于内存中预热 64×64 像素采样表，绝不持久化）；无壁纸返回 null */
  getWallpaperSource?: () => WallpaperSourceSnapshot | null;
  runtime?: ShatterRuntimeAdapters;
}

export interface TriggerShatterParams {
  optionCount: number;
  correctIndex: number;
  /** 批量测量的选项节点列表（与 options 顺序一致）；也可直接传预测量 rects 便于单测 */
  optionElements?: ReadonlyArray<{ getBoundingClientRect: () => RectLike } | null | undefined>;
  optionRects?: ReadonlyArray<RectLike | null | undefined>;
}

function defaultPrefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function defaultViewportSize(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: 0, height: 0 };
  return {
    width: Math.max(0, window.innerWidth || document.documentElement?.clientWidth || 0),
    height: Math.max(0, window.innerHeight || document.documentElement?.clientHeight || 0)
  };
}

function defaultNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export function useStarlightShatter(options: UseStarlightShatterOptions) {
  const runtime = options.runtime ?? {};
  const rafFn =
    runtime.requestAnimationFrame ??
    ((cb: FrameRequestCallback) =>
      typeof requestAnimationFrame === 'function' ? requestAnimationFrame(cb) : 0);
  const cancelRafFn =
    runtime.cancelAnimationFrame ??
    ((id: number) => {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id);
    });
  const nowFn = runtime.now ?? defaultNow;
  const reducedMotionFn = runtime.prefersReducedMotion ?? defaultPrefersReducedMotion;
  const dprFn =
    runtime.getDevicePixelRatio ??
    (() => (typeof window !== 'undefined' ? window.devicePixelRatio : 1));
  const viewportFn = runtime.getViewportSize ?? defaultViewportSize;
  const surfaceFn = runtime.readSurfaceContext ?? readDomSurfaceContext;

  const shattering = ref(false);
  const correctIndex = ref(-1);
  const burstVectors = ref<OptionBurstVector[]>([]);
  const reducedMotionActive = ref(false);

  let canvasEl: ShatterCanvasLike | null = null;
  let canvasCtx: CanvasRenderingContext2D | null = null;
  let backingWidth = 0;
  let backingHeight = 0;
  let currentDpr = 1;

  let rafId = 0;
  let particles: ShatterParticle[] = [];
  let activePalette: ShatterPalette | null = null;
  let burstStartedAt = 0;
  let lastFrameAt = 0;

  /**
   * 预热或同步当前自定义壁纸的内存 64×64 像素采样表（约 16KB，绝不落盘）；
   * 当关闭/清除壁纸时立即释放内存缓存，自动切回无壁纸底色回退采样。
   */
  function syncWallpaperSampleGrid(): Promise<WallpaperSampleGrid | null> {
    if (runtime.getWallpaperGrid) {
      return Promise.resolve(runtime.getWallpaperGrid());
    }
    const source = options.getWallpaperSource?.() ?? null;
    if (!source || !source.dataUrl) {
      clearWallpaperSampleGridCache();
      return Promise.resolve(null);
    }
    return loadWallpaperSampleGrid(source.key, source.dataUrl);
  }

  function resolveActiveWallpaperGrid(): WallpaperSampleGrid | null {
    if (runtime.getWallpaperGrid) {
      return runtime.getWallpaperGrid();
    }
    const source = options.getWallpaperSource?.() ?? null;
    if (!source || !source.dataUrl) return null;
    const hit = getCachedWallpaperSampleGrid(source.key);
    if (!hit) {
      // 首次尚未预热完成时异步补热，当前帧平滑回退底色采样，绝不阻塞主线程
      void loadWallpaperSampleGrid(source.key, source.dataUrl);
    }
    return hit;
  }

  function clearCanvasBuffer() {
    if (!canvasCtx || !canvasEl) return;
    canvasCtx.save();
    canvasCtx.setTransform(1, 0, 0, 1, 0, 0);
    canvasCtx.clearRect(0, 0, canvasEl.width, canvasEl.height);
    canvasCtx.restore();
  }

  function stopLoopAndClearCanvas() {
    if (rafId !== 0) {
      cancelRafFn(rafId);
      rafId = 0;
    }
    particles = [];
    activePalette = null;
    burstStartedAt = 0;
    lastFrameAt = 0;
    clearCanvasBuffer();
  }

  function syncCanvasResolution(): { ok: boolean; width: number; height: number } {
    if (!canvasEl) return { ok: false, width: 0, height: 0 };
    const { width, height } = viewportFn();
    if (width <= 0 || height <= 0) return { ok: false, width: 0, height: 0 };
    const dpr = clampDpr(dprFn());
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);

    if (backingWidth !== targetW || backingHeight !== targetH || currentDpr !== dpr) {
      canvasEl.width = targetW;
      canvasEl.height = targetH;
      backingWidth = targetW;
      backingHeight = targetH;
      currentDpr = dpr;
    }
    if (!canvasCtx) {
      canvasCtx = canvasEl.getContext('2d');
    }
    return { ok: !!canvasCtx, width, height };
  }

  function attachCanvas(canvas: ShatterCanvasLike | null) {
    if (canvas === canvasEl) return;
    stopLoopAndClearCanvas();
    canvasEl = canvas;
    canvasCtx = canvas ? canvas.getContext('2d') : null;
    backingWidth = 0;
    backingHeight = 0;
    currentDpr = 1;
  }

  function renderLoop(timestamp: number) {
    rafId = 0;
    if (!canvasCtx || !activePalette || particles.length === 0) {
      stopLoopAndClearCanvas();
      return;
    }

    const now = Number.isFinite(timestamp) && timestamp > 0 ? timestamp : nowFn();
    const dtMs = lastFrameAt > 0 ? Math.max(0, now - lastFrameAt) : 16.67;
    lastFrameAt = now;
    const elapsedTotal = burstStartedAt > 0 ? now - burstStartedAt : 0;

    if (elapsedTotal >= SHATTER_MAX_DURATION_MS + 60) {
      stopLoopAndClearCanvas();
      return;
    }

    const stepped = stepShatterParticles(particles, dtMs);
    particles = stepped.active;

    clearCanvasBuffer();

    if (!stepped.hasAlive) {
      stopLoopAndClearCanvas();
      return;
    }

    canvasCtx.save();
    canvasCtx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
    drawShatterParticles(canvasCtx, particles, activePalette);
    canvasCtx.restore();

    rafId = rafFn(renderLoop);
  }

  /**
   * 选对瞬间触发双层「星璃爆散」：
   * 1. 先停掉任何残余上一题动画，杜绝连点串帧；
   * 2. 启动 rAF 前一次性批量读取各选项的 getBoundingClientRect()；
   * 3. 同步写入 Layer 1 DOM 迸散向量与启动 Layer 2 单层 Canvas 位置取色毛玻璃碎晶爆发。
   */
  function triggerShatter(params: TriggerShatterParams) {
    stopLoopAndClearCanvas();

    const count = Math.max(0, Math.floor(params.optionCount));
    if (count === 0 || params.correctIndex < 0 || params.correctIndex >= count) {
      shattering.value = false;
      correctIndex.value = -1;
      burstVectors.value = [];
      return;
    }

    const reduced = reducedMotionFn();
    reducedMotionActive.value = reduced;

    const vectors = computeOptionBurstVectors(count, params.correctIndex, reduced);
    burstVectors.value = vectors;
    correctIndex.value = params.correctIndex;
    shattering.value = true;

    // 低动效偏好：仅触发温和淡出，不生成粒子、不启动 rAF
    if (reduced) return;

    // 启动前一次性批量测量所有选项几何矩形（严禁在 rAF 内读布局）
    const measuredRects: Array<RectLike | null> = [];
    if (params.optionRects && params.optionRects.length > 0) {
      for (let i = 0; i < count; i += 1) {
        measuredRects.push(params.optionRects[i] ?? null);
      }
    } else if (params.optionElements && params.optionElements.length > 0) {
      for (let i = 0; i < count; i += 1) {
        const el = params.optionElements[i];
        measuredRects.push(el ? el.getBoundingClientRect() : null);
      }
    }

    const epicenterRect = measuredRects[params.correctIndex] ?? null;
    const distractorRects: DistractorTargetRect[] = [];
    for (let i = 0; i < vectors.length; i += 1) {
      const vec = vectors[i];
      if (vec.relativeIndex === 0) continue;
      const rect = measuredRects[i];
      if (!rect) continue;
      distractorRects.push({
        rect,
        delayMs: vec.delayMs,
        relativeIndex: vec.relativeIndex
      });
    }

    if (distractorRects.length === 0) return;
    const canvasReady = syncCanvasResolution();
    if (!canvasReady.ok) return;

    const palette = resolveShatterPalette(options.getAccentPalette(), surfaceFn());
    const wallpaperGrid = resolveActiveWallpaperGrid();
    const spawned = createShatterParticles({
      distractorRects,
      epicenterRect,
      palette,
      wallpaperGrid,
      viewport: { width: canvasReady.width, height: canvasReady.height },
      rng: runtime.rng,
      reducedMotion: false
    });

    if (spawned.length === 0) return;

    particles = spawned;
    activePalette = palette;
    const startTs = nowFn();
    burstStartedAt = startTs;
    lastFrameAt = startTs;
    rafId = rafFn(renderLoop);
  }

  /** 切题、重开、退页或卸载时调用：瞬间 cancelAnimationFrame、清空画布并重置所有选项动画态 */
  function resetShatter() {
    stopLoopAndClearCanvas();
    shattering.value = false;
    correctIndex.value = -1;
    burstVectors.value = [];
  }

  /** 与当前动效节奏匹配的自动切题等待时间（正常 700ms 完整舒展，低动效 300ms 保持原速） */
  function getAutoNextDelayMs(): number {
    return reducedMotionFn() ? AUTO_NEXT_REDUCED_MS : AUTO_NEXT_SHATTER_MS;
  }

  function optionBurstStyle(position: number, entryDelayMs = 90): Record<string, string> {
    const vec = shattering.value ? burstVectors.value[position] : undefined;
    return {
      '--fly-delay': `${entryDelayMs}ms`,
      ...buildOptionBurstCssVars(vec)
    };
  }

  function isRunning(): boolean {
    return rafId !== 0;
  }

  function getActiveParticleCount(): number {
    return particles.length;
  }

  if (getCurrentInstance()) {
    onBeforeUnmount(() => {
      resetShatter();
      canvasEl = null;
      canvasCtx = null;
    });
  }

  return {
    shattering: readonly(shattering),
    correctIndex: readonly(correctIndex),
    burstVectors: readonly(burstVectors),
    reducedMotionActive: readonly(reducedMotionActive),
    attachCanvas,
    syncWallpaperSampleGrid,
    triggerShatter,
    resetShatter,
    getAutoNextDelayMs,
    optionBurstStyle,
    isRunning,
    getActiveParticleCount
  };
}
