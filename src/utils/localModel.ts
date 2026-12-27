/**
 * 本地模型的原生能力封装。
 *
 * 建目录、列模型、加载、生成、卸载都走 LocalModelPlugin。
 * 浏览器（H5 调试）没有这些能力，全部降级成明确的"不支持"提示，绝不让页面崩。
 */
import { Capacitor, registerPlugin } from '@capacitor/core';

interface LocalTokenEvent {
  text: string;
  index: number;
  done: boolean;
  truncated?: boolean;
  finishReason?: string;
  error?: string;
}

interface LocalModelPluginApi {
  ensureModelDir(): Promise<{ code?: string; path?: string }>;
  listModels(): Promise<{ models?: ModelFile[]; raw?: number; note?: string }>;
  loadModel(options: { path: string; ctxSize?: number }): Promise<{ ok?: boolean; path?: string }>;
  pickModel(): Promise<{ cancelled?: boolean; path?: string; name?: string }>;
  generate(options: { prompt: string; maxTokens?: number; nPredict?: number }): Promise<{ text?: string; truncated?: boolean; finishReason?: string }>;
  unload(): Promise<void>;
  status(): Promise<{ loaded?: boolean; path?: string }>;
  listLocalModels(): Promise<{ models?: StoredModel[] }>;
  deleteLocalModel(options: { name: string }): Promise<{ ok?: boolean }>;
  addListener(eventName: string, listenerFunc: (event: LocalTokenEvent) => void): { remove: () => void };
  removeAllListeners(): Promise<void>;
}

const LocalModel = registerPlugin<LocalModelPluginApi>('LocalModel');

export interface LocalModelRecommendation {
  id: string;
  title: string;
  file: string;
  sizeLabel: string;
  ramRequirement: string;
  recommendedComplexity: 'lite' | 'standard';
  complexityLabel: string;
  badge: string;
  scenario: string;
  note: string;
  url: string;
}

/**
 * 本地模型推荐列表单一事实源（v6.1.1 换代瘦身）：
 * 仅保留 3 款通用稳定、Q4_K_M 量化的轻量级离线应急模型，
 * 淘汰过重（7B/8B）或易踩坑的特化/实验架构模型。
 */
export const LOCAL_MODEL_RECOMMENDATIONS: readonly LocalModelRecommendation[] = [
  {
    id: 'qwen2.5-1.5b-instruct',
    title: 'Qwen2.5-1.5B-Instruct（轻量应急）',
    file: 'qwen2.5-1.5b-instruct-q4_k_m.gguf',
    sizeLabel: '约 1.1 GB',
    ramRequirement: '4GB+ 内存',
    recommendedComplexity: 'lite',
    complexityLabel: '推荐：极简轻量',
    badge: '轻量应急',
    scenario: '离线/断网应急备胎：老机秒开查词，占用内存最低。',
    note: '阿里官方仓库，体积最小、加载最快，适合内存紧张或仅需断网速查释义的场景。',
    url: 'https://www.modelscope.cn/models/qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/master/qwen2.5-1.5b-instruct-q4_k_m.gguf'
  },
  {
    id: 'qwen2.5-3b-instruct',
    title: 'Qwen2.5-3B-Instruct（稳妥首选）',
    file: 'qwen2.5-3b-instruct-q4_k_m.gguf',
    sizeLabel: '约 2.1 GB',
    ramRequirement: '6GB+ 内存',
    recommendedComplexity: 'lite',
    complexityLabel: '推荐：极简 / 标准',
    badge: '稳妥首选',
    scenario: '离线/断网应急主力：通用稳定不挑引擎，兼顾速度与准确度。',
    note: '阿里官方仓库，兼容性最稳；日常建议优先用云端，断网时用它应急最为可靠。',
    url: 'https://www.modelscope.cn/models/qwen/Qwen2.5-3B-Instruct-GGUF/resolve/master/qwen2.5-3b-instruct-q4_k_m.gguf'
  },
  {
    id: 'qwen3-4b-instruct-2507',
    title: 'Qwen3-4B-Instruct-2507（进阶清晰）',
    file: 'Qwen3-4B-Instruct-2507-Q4_K_M.gguf',
    sizeLabel: '约 2.5 GB',
    ramRequirement: '8GB+ 内存',
    recommendedComplexity: 'standard',
    complexityLabel: '推荐：标准刷题',
    badge: '进阶清晰',
    scenario: '离线进阶助记：中英例句与助记表达更自然，适合 8GB+ 机型断网备胎。',
    note: '2025 新版 4B 指令模型，表达清晰度明显更好；若发热或内存吃紧请切回 3B 档。',
    url: 'https://www.modelscope.cn/models/voconly/Qwen3-4B-Instruct-2507-Q4_K_M-GGUF/resolve/master/Qwen3-4B-Instruct-2507-Q4_K_M.gguf'
  }
];

export interface ModelFile {
  name: string;
  size: number;
  path: string;
}

/** App 私有目录里已存的一份模型副本（占"应用数据"空间，可删除） */
export interface StoredModel {
  name: string;
  size: number;
  path: string;
  active: boolean;
}

export interface EnsureDirResult {
  kind: 'ok' | 'needManual' | 'unsupported';
  path: string;
}

/** 教程里统一展示的目标目录 */
export const MODEL_DIR = 'Download/yanci-models';

function native(): boolean {
  return Capacitor.isNativePlatform();
}

/** 建好模型目录 */
export async function ensureModelDir(): Promise<EnsureDirResult> {
  if (!native()) return { kind: 'unsupported', path: MODEL_DIR };
  try {
    const res = await LocalModel.ensureModelDir();
    return res?.code === 'OK'
      ? { kind: 'ok', path: res.path || MODEL_DIR }
      : { kind: 'needManual', path: res?.path || MODEL_DIR };
  } catch {
    return { kind: 'needManual', path: MODEL_DIR };
  }
}

export interface ScanResult {
  models: ModelFile[];
  /** 媒体库扫描到的原始记录数（含非 gguf），用于诊断 */
  raw: number;
  /** 原生层返回的诊断说明，空字符串表示正常 */
  note: string;
}

/** 列出手机上可用的 gguf 模型（带诊断信息） */
export async function scanModels(): Promise<ScanResult> {
  if (!native()) return { models: [], raw: 0, note: '当前不是安卓环境' };
  try {
    const res = await LocalModel.listModels();
    const arr = Array.isArray(res?.models) ? res.models : [];
    const models = arr
      .filter((m) => m && typeof m.path === 'string' && typeof m.name === 'string')
      .map((m) => ({ name: m.name, size: Number(m.size) || 0, path: m.path }));
    return {
      models,
      raw: Number(res?.raw) || 0,
      note: typeof res?.note === 'string' ? res.note : ''
    };
  } catch (e) {
    return { models: [], raw: 0, note: '扫描调用失败：' + ((e as Error)?.message || '未知错误') };
  }
}

/** 只取模型列表，保留旧调用方式 */
export async function listModels(): Promise<ModelFile[]> {
  return (await scanModels()).models;
}

export interface PickResult {
  cancelled: boolean;
  path: string;
  name: string;
}

/** 打开系统文件选择器，让用户自己挑一个 gguf（扫描不到时的兜底） */
export async function pickModel(): Promise<PickResult> {
  if (!native()) return { cancelled: true, path: '', name: '' };
  try {
    const res = await LocalModel.pickModel();
    return {
      cancelled: res?.cancelled === true,
      path: typeof res?.path === 'string' ? res.path : '',
      name: typeof res?.name === 'string' ? res.name : ''
    };
  } catch {
    return { cancelled: true, path: '', name: '' };
  }
}

export interface LoadResult {
  ok: boolean;
  path: string;
  error?: string;
}

export interface LoadOptions {
  ctxSize?: number;
}

export interface GenerateOptions {
  maxTokens?: number;
}

export interface LocalGenerateResult {
  ok: boolean;
  text: string;
  truncated?: boolean;
  finishReason?: string;
  error?: string;
}

/** 加载模型（可能耗时数秒） */
export async function loadModel(path: string, options?: LoadOptions): Promise<LoadResult> {
  if (!native()) return { ok: false, path, error: '当前环境不支持本地模型' };
  try {
    const payload: { path: string; ctxSize?: number } = { path };
    if (options?.ctxSize !== undefined && Number.isFinite(Number(options.ctxSize))) {
      payload.ctxSize = Math.round(Number(options.ctxSize));
    }
    const res = await LocalModel.loadModel(payload);
    return { ok: res?.ok === true, path: res?.path || path };
  } catch (e) {
    return { ok: false, path, error: (e as Error)?.message || '加载失败' };
  }
}

/** 生成一句话回答（一次性返回，保留给不需要流式的调用方） */
export async function generate(prompt: string, options?: GenerateOptions): Promise<LocalGenerateResult> {
  if (!native()) return { ok: false, text: '', error: '当前环境不支持本地模型' };
  try {
    const payload: { prompt: string; maxTokens?: number } = { prompt };
    if (options?.maxTokens !== undefined && Number.isFinite(Number(options.maxTokens))) {
      payload.maxTokens = Math.round(Number(options.maxTokens));
    }
    const res = await LocalModel.generate(payload);
    const finishReason = typeof res?.finishReason === 'string' && res.finishReason.trim()
      ? res.finishReason.trim()
      : undefined;
    const truncated = res?.truncated === true || finishReason?.toLowerCase() === 'length';
    return {
      ok: true,
      text: String(res?.text ?? ''),
      truncated,
      ...(finishReason ? { finishReason } : {})
    };
  } catch (e) {
    return { ok: false, text: '', error: (e as Error)?.message || '生成失败' };
  }
}

/**
 * 流式生成：原生每吐出一块就回调一次 onChunk，界面边收边显示。
 *
 * 原生端 generate() 在推理过程中通过 notifyListeners("localToken") 推送增量块，
 * 最后再 resolve 完整文本与截断标记。这里把两条路都收口：
 *  - 监听 localToken，逐块拼文本并回调，同时收集 finishReason/truncated；
 *  - 等 generate() 的 Promise 落地（整段生成结束）后移除监听、返回全文与截断信息。
 *
 * onChunk 只在有增量文本时调用；done 事件不带文本。error 由 generate() 的拒绝
 * 统一处理，这里不重复报错，避免和前端的错误气泡打架。
 */
export async function generateStream(
  prompt: string,
  onChunk: (piece: string, fullText: string) => void,
  options?: GenerateOptions
): Promise<LocalGenerateResult> {
  if (!native()) return { ok: false, text: '', error: '当前环境不支持本地模型' };

  let full = '';
  let eventTruncated = false;
  let eventFinishReason: string | undefined;
  let handle: { remove: () => void } | null = null;
  try {
    handle = LocalModel.addListener('localToken', (event: LocalTokenEvent) => {
      if (!event) return;
      if (event.truncated === true) eventTruncated = true;
      if (typeof event.finishReason === 'string' && event.finishReason.trim()) {
        eventFinishReason = event.finishReason.trim();
      }
      if (typeof event.text === 'string' && event.text) {
        full += event.text;
        onChunk(event.text, full);
      }
    });
    const payload: { prompt: string; maxTokens?: number } = { prompt };
    if (options?.maxTokens !== undefined && Number.isFinite(Number(options.maxTokens))) {
      payload.maxTokens = Math.round(Number(options.maxTokens));
    }
    const res = await LocalModel.generate(payload);
    const finishReason = (typeof res?.finishReason === 'string' && res.finishReason.trim())
      ? res.finishReason.trim()
      : eventFinishReason;
    const truncated = res?.truncated === true || eventTruncated || finishReason?.toLowerCase() === 'length';
    return {
      ok: true,
      text: String(res?.text ?? full),
      truncated,
      ...(finishReason ? { finishReason } : {})
    };
  } catch (e) {
    return { ok: false, text: full, error: (e as Error)?.message || '生成失败' };
  } finally {
    if (handle) {
      try { handle.remove(); } catch { /* 忽略 */ }
    }
  }
}

export async function unloadModel(): Promise<void> {
  if (!native()) return;
  try { await LocalModel.unload(); } catch { /* 忽略 */ }
}

export async function modelStatus(): Promise<{ loaded: boolean; path: string }> {
  if (!native()) return { loaded: false, path: '' };
  try {
    const res = await LocalModel.status();
    return { loaded: res?.loaded === true, path: res?.path || '' };
  } catch {
    return { loaded: false, path: '' };
  }
}

/** 列出 App 私有目录里已存的模型副本（这些才是占"应用数据"空间的大头） */
export async function listStoredModels(): Promise<StoredModel[]> {
  if (!native()) return [];
  try {
    const res = await LocalModel.listLocalModels();
    const arr = Array.isArray(res?.models) ? res.models : [];
    return arr
      .filter((m) => m && typeof m.name === 'string')
      .map((m) => ({
        name: m.name,
        size: Number(m.size) || 0,
        path: typeof m.path === 'string' ? m.path : '',
        active: m.active === true
      }));
  } catch {
    return [];
  }
}

/** 删除一个私有模型副本，释放它占的存储空间；返回是否删成功 */
export async function deleteStoredModel(name: string): Promise<boolean> {
  if (!native()) return false;
  try {
    const res = await LocalModel.deleteLocalModel({ name });
    return res?.ok === true;
  } catch {
    return false;
  }
}

/** 把字节数格式化成给人看的大小 */
export function formatModelSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(0)} MB`;
}

/**
 * 全应用共享的本地模型串行互斥锁。
 * 保证 AI 面板、小剧场等调用方绝不并发冲撞原生 JNI llama.cpp。
 */
let localTail: Promise<unknown> = Promise.resolve();
export function runLocalExclusive<T>(task: () => Promise<T>): Promise<T> {
  const run = localTail.then(task, task);
  localTail = run.then(() => undefined, () => undefined);
  return run;
}
