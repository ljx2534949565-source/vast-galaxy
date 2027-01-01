/**
 * 纯前端离线壁纸主色提取 + 浅/暗双模式对比度自动校准引擎。
 *
 * 工程铁律：
 * 1. 0 联网、0 Token、0 Base64 进 localStorage：仅在内存离屏小 Canvas（64×64）采样图像像素；
 * 2. 持久化缓存仅存极轻量纯文本 HEX 色值（WallpaperAccentMap），兼容 JSON 备份导入导出；
 * 3. 过滤过暗、过亮与近中性灰低饱和杂色；纯黑白/低饱和壁纸优雅回退柔和星云紫，绝不抽出脏泥巴色；
 * 4. 按 WCAG 相对亮度分别校准浅色与暗色两套完整 AccentPalette，确保浅色不发白、暗色不发脏。
 */
import type { AccentPalette } from '@/utils/accentTheme';

export const WALLPAPER_ACCENT_CANVAS_SIZE = 64;
export const WALLPAPER_ACCENT_MAX_ENTRIES = 50;
export const WALLPAPER_ACCENT_FALLBACK_SEED = '#5D62D9';
export const WALLPAPER_ACCENT_FALLBACK_SECONDARY = '#8E72DB';

const FALLBACK_LIGHT_PALETTE: AccentPalette = {
  accent: '#5D62D9',
  accent2: '#8E72DB',
  accent3: '#5BBECF',
  contrast: '#FFFFFF',
  ink: '#5D62D9'
};

const FALLBACK_DARK_PALETTE: AccentPalette = {
  accent: '#9A9DF7',
  accent2: '#B08DEB',
  accent3: '#77D6DF',
  contrast: '#111827',
  ink: '#9A9DF7'
};

const LIGHT_SURFACE_REF = '#F4F7FC';
const DARK_SURFACE_REF = '#111D2C';
const HEX_COLOR_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
const DATA_IMAGE_RE = /data:image\//i;

export interface WallpaperAccentRecord {
  /** 提取到的壁纸主色 HEX（如 "#4A78D6"） */
  seedHex: string;
  /** 邻近和谐副色 HEX（用于渐变第二色参考） */
  secondaryHex?: string;
  /** 整图偏黑白灰或低饱和时触发柔和回退的标记 */
  fallback?: boolean;
  /** 采样时间戳 */
  updatedAt?: number;
}

/** 按壁纸轻量 ID 索引的色值缓存（仅 HEX 与极轻量元信息，0 Base64） */
export type WallpaperAccentMap = Record<string, WallpaperAccentRecord>;

export interface WallpaperAccentThemePair {
  light: AccentPalette;
  dark: AccentPalette;
  seedHex: string;
  fallback: boolean;
}

export interface HslColor {
  /** 色相 [0, 360) */
  h: number;
  /** 饱和度 [0, 1] */
  s: number;
  /** 亮度 [0, 1] */
  l: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function wrapHue(h: number): number {
  const mod = h % 360;
  return mod < 0 ? mod + 360 : mod;
}

function shortestHueDelta(from: number, to: number): number {
  const diff = ((to - from + 540) % 360) - 180;
  return diff;
}

export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || DATA_IMAGE_RE.test(trimmed)) return null;
  const match = HEX_COLOR_RE.exec(trimmed);
  if (!match) return null;
  const raw = match[1];
  const expanded = raw.length === 3
    ? raw.split('').map((ch) => ch + ch).join('')
    : raw;
  return `#${expanded.toUpperCase()}`;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = (normalizeHexColor(hex) ?? WALLPAPER_ACCENT_FALLBACK_SEED).slice(1);
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16)
  ];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0').toUpperCase();
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

export function rgbToHsl(r: number, g: number, b: number): HslColor {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  if (delta === 0) {
    return { h: 0, s: 0, l };
  }

  const s = delta / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (max === rn) {
    h = 60 * (((gn - bn) / delta) % 6);
  } else if (max === gn) {
    h = 60 * ((bn - rn) / delta + 2);
  } else {
    h = 60 * ((rn - gn) / delta + 4);
  }
  return { h: wrapHue(h), s: clamp(s, 0, 1), l: clamp(l, 0, 1) };
}

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = wrapHue(h);
  const sat = clamp(s, 0, 1);
  const light = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hue < 60) {
    r1 = c; g1 = x; b1 = 0;
  } else if (hue < 120) {
    r1 = x; g1 = c; b1 = 0;
  } else if (hue < 180) {
    r1 = 0; g1 = c; b1 = x;
  } else if (hue < 240) {
    r1 = 0; g1 = x; b1 = c;
  } else if (hue < 300) {
    r1 = x; g1 = 0; b1 = c;
  } else {
    r1 = c; g1 = 0; b1 = x;
  }

  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255)
  ];
}

export function hslToHex(h: number, s: number, l: number): string {
  const [r, g, b] = hslToRgb(h, s, l);
  return rgbToHex(r, g, b);
}

/** 计算 WCAG 2.1 相对亮度（0..1） */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** 计算两个 HEX 颜色之间的 WCAG 对比度（1..21） */
export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function defaultFallbackAccentRecord(updatedAt = Date.now()): WallpaperAccentRecord {
  return {
    seedHex: WALLPAPER_ACCENT_FALLBACK_SEED,
    secondaryHex: WALLPAPER_ACCENT_FALLBACK_SECONDARY,
    fallback: true,
    updatedAt
  };
}

interface HueBucket {
  weight: number;
  count: number;
  sinH: number;
  cosH: number;
  sumS: number;
  sumL: number;
}

const HUE_BUCKET_COUNT = 24;
const HUE_BUCKET_SPAN = 360 / HUE_BUCKET_COUNT;

/**
 * 纯函数像素主色提取器：
 * - 过滤过暗（L < 0.14）、过亮（L > 0.88）与近中性灰低饱和像素（S < 0.18 或色度 < 0.10）；
 * - 24 桶色相分桶 + 饱和度/鲜艳度/中间亮度/空间权重综合打分，并做邻桶平滑防止边界割裂；
 * - 若整图偏黑白灰或低饱和（有效彩色像素占比 < 3%），返回 fallback: true 优雅回退星云紫。
 */
export function extractDominantColorFromPixels(
  pixels: Uint8ClampedArray | readonly number[],
  width = 0,
  height = 0,
  now = Date.now()
): WallpaperAccentRecord {
  const buckets: HueBucket[] = Array.from({ length: HUE_BUCKET_COUNT }, () => ({
    weight: 0,
    count: 0,
    sinH: 0,
    cosH: 0,
    sumS: 0,
    sumL: 0
  }));

  let validPixels = 0;
  let chromaticPixels = 0;
  const totalPixels = Math.floor(pixels.length / 4);
  const hasGrid = width > 0 && height > 0 && width * height <= totalPixels;

  for (let p = 0; p < totalPixels; p += 1) {
    const offset = p * 4;
    const a = pixels[offset + 3];
    if (a < 128) continue;
    validPixels += 1;

    const r = pixels[offset];
    const g = pixels[offset + 1];
    const b = pixels[offset + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const chroma = (maxC - minC) / 255;
    if (chroma < 0.10) continue;

    const { h, s, l } = rgbToHsl(r, g, b);
    // 剔除过暗阴影、过亮高光、灰白杂色与暗浑浊色
    if (l < 0.14 || l > 0.88 || s < 0.18) continue;
    if (l < 0.24 && s < 0.30) continue;

    chromaticPixels += 1;

    let spatialWeight = 1;
    if (hasGrid) {
      const px = (p % width) / width;
      const py = Math.floor(p / width) / height;
      const inCore = px >= 0.12 && px <= 0.88 && py >= 0.12 && py <= 0.88;
      spatialWeight = inCore ? 1.15 : 0.85;
    }

    const lightnessScore = clamp(1 - Math.abs(l - 0.52) * 1.4, 0.25, 1);
    const weight = (0.35 + chroma * 1.65) * (0.40 + s * 0.80) * lightnessScore * spatialWeight;

    const bucketIdx = Math.floor(wrapHue(h) / HUE_BUCKET_SPAN) % HUE_BUCKET_COUNT;
    const rad = (h * Math.PI) / 180;
    const bucket = buckets[bucketIdx];
    bucket.weight += weight;
    bucket.count += 1;
    bucket.sinH += Math.sin(rad) * weight;
    bucket.cosH += Math.cos(rad) * weight;
    bucket.sumS += s * weight;
    bucket.sumL += l * weight;
  }

  if (validPixels === 0 || chromaticPixels === 0 || chromaticPixels / validPixels < 0.03) {
    return defaultFallbackAccentRecord(now);
  }

  let bestIdx = -1;
  let bestScore = 0;
  for (let i = 0; i < HUE_BUCKET_COUNT; i += 1) {
    const prev = buckets[(i + HUE_BUCKET_COUNT - 1) % HUE_BUCKET_COUNT];
    const curr = buckets[i];
    const next = buckets[(i + 1) % HUE_BUCKET_COUNT];
    const smoothed = curr.weight + 0.35 * prev.weight + 0.35 * next.weight;
    if (smoothed > bestScore && curr.weight > 0) {
      bestScore = smoothed;
      bestIdx = i;
    }
  }

  if (bestIdx < 0 || bestScore <= 0.01) {
    return defaultFallbackAccentRecord(now);
  }

  const center = buckets[bestIdx];
  const prev = buckets[(bestIdx + HUE_BUCKET_COUNT - 1) % HUE_BUCKET_COUNT];
  const next = buckets[(bestIdx + 1) % HUE_BUCKET_COUNT];

  let totalW = center.weight;
  let sinSum = center.sinH;
  let cosSum = center.cosH;
  let satSum = center.sumS;
  let lightSum = center.sumL;

  for (const neighbor of [prev, next]) {
    if (neighbor.weight >= center.weight * 0.25) {
      const factor = 0.5;
      totalW += neighbor.weight * factor;
      sinSum += neighbor.sinH * factor;
      cosSum += neighbor.cosH * factor;
      satSum += neighbor.sumS * factor;
      lightSum += neighbor.sumL * factor;
    }
  }

  const primaryH = wrapHue((Math.atan2(sinSum, cosSum) * 180) / Math.PI);
  let primaryS = clamp(satSum / totalW, 0.42, 0.86);
  let primaryL = clamp(lightSum / totalW, 0.38, 0.60);

  // 黄橄榄区间防止偏脏泥巴色：适当拉高纯净度
  if (primaryH >= 42 && primaryH <= 76 && primaryS < 0.58) {
    primaryS = 0.58;
  }

  // 寻找和谐副色（与主色相距 30°..120° 且具备一定占比）
  let bestSecondaryIdx = -1;
  let bestSecondaryWeight = 0;
  for (let i = 0; i < HUE_BUCKET_COUNT; i += 1) {
    const b = buckets[i];
    if (b.weight < center.weight * 0.18) continue;
    const bHue = wrapHue((Math.atan2(b.sinH, b.cosH) * 180) / Math.PI);
    const dist = Math.abs(shortestHueDelta(primaryH, bHue));
    if (dist >= 30 && dist <= 120 && b.weight > bestSecondaryWeight) {
      bestSecondaryWeight = b.weight;
      bestSecondaryIdx = i;
    }
  }

  let secondaryH = wrapHue(primaryH + 28);
  let secondaryS = clamp(primaryS * 0.96, 0.42, 0.84);
  let secondaryL = clamp(primaryL + 0.06, 0.44, 0.66);

  if (bestSecondaryIdx >= 0) {
    const secBucket = buckets[bestSecondaryIdx];
    const rawSecH = wrapHue((Math.atan2(secBucket.sinH, secBucket.cosH) * 180) / Math.PI);
    const delta = clamp(shortestHueDelta(primaryH, rawSecH), -68, 68);
    secondaryH = wrapHue(primaryH + (Math.abs(delta) < 18 ? (delta >= 0 ? 24 : -24) : delta));
    secondaryS = clamp(secBucket.sumS / secBucket.weight, 0.42, 0.84);
    secondaryL = clamp(secBucket.sumL / secBucket.weight, 0.44, 0.66);
  }

  return {
    seedHex: hslToHex(primaryH, primaryS, primaryL),
    secondaryHex: hslToHex(secondaryH, secondaryS, secondaryL),
    fallback: false,
    updatedAt: now
  };
}

/**
 * 仅在内存中通过离屏 64×64 Canvas 采样壁纸主色（0 联网、0 Token、0 Base64 落盘）。
 * 无法在当前运行环境解码图像或 Canvas 不可用时返回 null（调用方自动回退默认星云紫，且不污染持久化缓存）。
 */
export function extractWallpaperAccentFromDataUrl(
  dataUrl: string,
  size = WALLPAPER_ACCENT_CANVAS_SIZE
): Promise<WallpaperAccentRecord | null> {
  const safeUrl = typeof dataUrl === 'string' ? dataUrl.trim() : '';
  if (!safeUrl || !safeUrl.startsWith('data:image/')) {
    return Promise.resolve(null);
  }

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(null);
  }

  const edge = clamp(Math.round(size), 16, 128);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = edge;
        canvas.height = edge;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, edge, edge);
        const data = ctx.getImageData(0, 0, edge, edge).data;
        resolve(extractDominantColorFromPixels(data, edge, edge));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = safeUrl;
  });
}

function pickDistinctHue(baseH: number, candidateH: number, fallbackShift: number): number {
  const delta = shortestHueDelta(baseH, candidateH);
  if (Math.abs(delta) >= 18 && Math.abs(delta) <= 75) {
    return wrapHue(candidateH);
  }
  return wrapHue(baseH + fallbackShift);
}

/**
 * 根据提取的主色生成浅色/暗色双模式对比度校准后的完整 AccentPalette：
 * - 浅色模式：深邃饱满不发白；黄/青柠高频高亮色域自动改配深字对比色 + 独立可读 ink；其余色域保证白字对比度 >= 4.5；
 * - 暗色模式：通透明亮不发脏；在深海玻璃底（#111D2C）上对比度 >= 6.0，按钮文字改配同色系深墨色（contrastRatio >= 6.0）。
 */
export function buildWallpaperAccentTheme(
  input?: WallpaperAccentRecord | string | null
): WallpaperAccentThemePair {
  if (!input) {
    return {
      light: { ...FALLBACK_LIGHT_PALETTE },
      dark: { ...FALLBACK_DARK_PALETTE },
      seedHex: WALLPAPER_ACCENT_FALLBACK_SEED,
      fallback: true
    };
  }

  const record: WallpaperAccentRecord | null = typeof input === 'string'
    ? (normalizeHexColor(input) ? { seedHex: normalizeHexColor(input)!, fallback: false } : null)
    : sanitizeWallpaperAccentRecord(input);

  if (!record || record.fallback === true) {
    return {
      light: { ...FALLBACK_LIGHT_PALETTE },
      dark: { ...FALLBACK_DARK_PALETTE },
      seedHex: WALLPAPER_ACCENT_FALLBACK_SEED,
      fallback: true
    };
  }

  const [r, g, b] = hexToRgb(record.seedHex);
  const seedHsl = rgbToHsl(r, g, b);

  // 二次保险：即使手动塞入极低饱和灰黑/纯白，也优雅回退柔和星云紫
  if (seedHsl.s < 0.12) {
    return {
      light: { ...FALLBACK_LIGHT_PALETTE },
      dark: { ...FALLBACK_DARK_PALETTE },
      seedHex: WALLPAPER_ACCENT_FALLBACK_SEED,
      fallback: true
    };
  }

  const h1 = seedHsl.h;
  const secNormalized = record.secondaryHex ? normalizeHexColor(record.secondaryHex) : null;
  const secHsl = secNormalized ? rgbToHsl(...hexToRgb(secNormalized)) : null;
  const h2 = secHsl && secHsl.s >= 0.18
    ? pickDistinctHue(h1, secHsl.h, 28)
    : wrapHue(h1 + 28);
  const h2Delta = shortestHueDelta(h1, h2);
  const h3 = wrapHue(h1 + (h2Delta >= 0 ? -28 : 28));

  // ── 浅色模式校准（不发白、高对比） ──
  const isBrightYellowBand = h1 >= 46 && h1 <= 82;
  let lightAccent: string;
  let lightContrast: string;
  let lightInk: string;
  let lightS: number;
  let lightL: number;

  if (isBrightYellowBand) {
    // 亮黄/嫩芽色域保留明快清亮质感（避免压暗成浑浊橄榄泥色），改用深墨对比字 + 独立高可读 ink
    lightS = clamp(Math.max(seedHsl.s, 0.74), 0.74, 0.88);
    lightL = h1 <= 68 ? 0.56 : 0.48;
    lightAccent = hslToHex(h1, lightS, lightL);
    lightContrast = hslToHex(h1, 0.56, 0.12);
    if (contrastRatio(lightAccent, lightContrast) < 6.0) {
      lightContrast = '#1D2206';
    }
    let inkL = 0.36;
    lightInk = hslToHex(h1, clamp(lightS, 0.68, 0.88), inkL);
    while (inkL > 0.20 && contrastRatio(lightInk, LIGHT_SURFACE_REF) < 4.5) {
      inkL -= 0.02;
      lightInk = hslToHex(h1, clamp(lightS, 0.68, 0.88), inkL);
    }
  } else {
    lightS = clamp(seedHsl.s, 0.54, 0.82);
    lightL = 0.49;
    lightAccent = hslToHex(h1, lightS, lightL);
    while (
      lightL > 0.28 &&
      (contrastRatio(lightAccent, '#FFFFFF') < 4.5 || contrastRatio(lightAccent, LIGHT_SURFACE_REF) < 4.2)
    ) {
      lightL -= 0.015;
      lightAccent = hslToHex(h1, lightS, lightL);
    }
    lightContrast = '#FFFFFF';
    lightInk = lightAccent;
    let inkL = lightL;
    while (inkL > 0.24 && contrastRatio(lightInk, LIGHT_SURFACE_REF) < 4.5) {
      inkL -= 0.015;
      lightInk = hslToHex(h1, lightS, inkL);
    }
  }

  let lightAccent2 = hslToHex(
    h2,
    clamp(lightS * 0.94, 0.48, 0.84),
    clamp(lightL + (isBrightYellowBand ? 0.12 : 0.10), 0.42, 0.72)
  );
  if (lightAccent2 === lightAccent) {
    lightAccent2 = hslToHex(wrapHue(h1 + 32), lightS, clamp(lightL + 0.12, 0.44, 0.74));
  }
  let lightAccent3 = hslToHex(
    h3,
    clamp(lightS * 0.86, 0.44, 0.78),
    clamp(lightL + (isBrightYellowBand ? 0.18 : 0.15), 0.48, 0.78)
  );
  if (lightAccent3 === lightAccent || lightAccent3 === lightAccent2) {
    lightAccent3 = hslToHex(wrapHue(h1 - 36), clamp(lightS * 0.85, 0.44, 0.78), clamp(lightL + 0.18, 0.50, 0.80));
  }

  // ── 深色模式校准（通透明亮不发脏） ──
  const darkS = clamp(seedHsl.s * 1.06, 0.62, 0.90);
  let darkL = 0.71;
  let darkAccent = hslToHex(h1, darkS, darkL);
  while (darkL < 0.83 && contrastRatio(darkAccent, DARK_SURFACE_REF) < 6.0) {
    darkL += 0.015;
    darkAccent = hslToHex(h1, darkS, darkL);
  }
  let contrastL = 0.12;
  let darkContrast = hslToHex(h1, 0.44, contrastL);
  while (contrastL > 0.05 && contrastRatio(darkAccent, darkContrast) < 6.0) {
    contrastL -= 0.015;
    darkContrast = hslToHex(h1, 0.44, contrastL);
  }

  let darkAccent2 = hslToHex(
    h2,
    clamp(darkS * 0.95, 0.58, 0.88),
    clamp(darkL + 0.05, 0.72, 0.85)
  );
  if (darkAccent2 === darkAccent) {
    darkAccent2 = hslToHex(wrapHue(h1 + 32), darkS, clamp(darkL + 0.06, 0.74, 0.86));
  }
  let darkAccent3 = hslToHex(
    h3,
    clamp(darkS * 0.90, 0.54, 0.85),
    clamp(darkL + 0.09, 0.75, 0.88)
  );
  if (darkAccent3 === darkAccent || darkAccent3 === darkAccent2) {
    darkAccent3 = hslToHex(wrapHue(h1 - 36), clamp(darkS * 0.88, 0.54, 0.85), clamp(darkL + 0.10, 0.76, 0.89));
  }

  return {
    light: {
      accent: lightAccent,
      accent2: lightAccent2,
      accent3: lightAccent3,
      contrast: lightContrast,
      ink: lightInk
    },
    dark: {
      accent: darkAccent,
      accent2: darkAccent2,
      accent3: darkAccent3,
      contrast: darkContrast,
      ink: darkAccent
    },
    seedHex: record.seedHex,
    fallback: false
  };
}

export function sanitizeWallpaperAccentRecord(value: unknown): WallpaperAccentRecord | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const seedHex = normalizeHexColor(raw.seedHex);
  if (!seedHex) return null;
  const secondaryHex = normalizeHexColor(raw.secondaryHex);
  const fallback = raw.fallback === true;
  const updatedAt = typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt >= 0
    ? Math.floor(raw.updatedAt)
    : 0;
  return {
    seedHex,
    ...(secondaryHex ? { secondaryHex } : {}),
    ...(fallback ? { fallback: true } : {}),
    ...(updatedAt > 0 ? { updatedAt } : {})
  };
}

/**
 * 清洗多壁纸取色缓存字典（wallpaperId → WallpaperAccentRecord）：
 * 严禁任何 data:image/ Base64 键或非法色值，按 updatedAt 限制最大条目数保护本机配额。
 */
export function sanitizeWallpaperAccentMap(value: unknown): WallpaperAccentMap {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const entries: Array<[string, WallpaperAccentRecord]> = [];
  const seen = new Set<string>();

  for (const [rawKey, rawVal] of Object.entries(value as Record<string, unknown>)) {
    const key = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!key || key.length > 80 || DATA_IMAGE_RE.test(key) || /^data:/i.test(key)) continue;
    if (seen.has(key)) continue;
    const clean = sanitizeWallpaperAccentRecord(rawVal);
    if (!clean) continue;
    seen.add(key);
    entries.push([key, clean]);
  }

  const bounded = entries.length > WALLPAPER_ACCENT_MAX_ENTRIES
    ? [...entries]
      .sort((a, b) => (b[1].updatedAt ?? 0) - (a[1].updatedAt ?? 0))
      .slice(0, WALLPAPER_ACCENT_MAX_ENTRIES)
    : entries;

  const out: WallpaperAccentMap = {};
  for (const [key, rec] of bounded) {
    out[key] = rec;
  }
  return out;
}

export function resolveWallpaperAccent(
  map: WallpaperAccentMap | null | undefined,
  wallpaperId?: string | null
): WallpaperAccentRecord | null {
  if (!map || typeof map !== 'object') return null;
  const key = typeof wallpaperId === 'string' ? wallpaperId.trim() : '';
  if (!key || DATA_IMAGE_RE.test(key) || /^data:/i.test(key)) return null;
  return sanitizeWallpaperAccentRecord(map[key]);
}
