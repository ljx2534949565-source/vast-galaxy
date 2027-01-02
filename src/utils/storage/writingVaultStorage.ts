/**
 * 纯血「写作个人模板与语料库」（v6.7）独立存储模块。
 * 使用专属命名空间 ky_writing_v1_*，绝不污染既有词汇收藏 STORAGE_KEYS、热力图、长难句与模考存储。
 * 严格遵循 0 Base64 落盘红线与旧备份向后兼容。
 */

import { BUILTIN_WRITING_CORPUS, BUILTIN_WRITING_SKELETONS } from '@/data/writingVaultSeeds';
import { INITIAL_EASE, MIN_EASE, startOfDay } from '@/utils/sm2';
import {
  groupOfCategory,
  isValidWritingCategory,
  normalizeSmallStage,
  type WritingCorpusItem,
  type WritingCorpusSource,
  type WritingSkeletonItem,
  type WritingSm2Card
} from '@/utils/writingVault';
import {
  clone,
  isEmpty,
  read,
  sanitizeTimestamp,
  stripBase64DataImage,
  toNonNegInt,
  write
} from './core';

export const WRITING_VAULT_STORAGE_KEYS = {
  corpus: 'ky_writing_v1_corpus',
  skeletons: 'ky_writing_v1_skeletons',
  progress: 'ky_writing_v1_sm2',
  meta: 'ky_writing_v1_meta'
} as const;

export const WRITING_CORPUS_LIMIT = 300;
export const WRITING_SKELETON_LIMIT = 60;

interface WritingVaultMeta {
  seeded: boolean;
  seedVersion: number;
}

function cleanStr(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return stripBase64DataImage(raw).trim().slice(0, maxLen);
}

function cleanMultiline(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return stripBase64DataImage(raw).replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

export function sanitizeWritingCorpus(raw: unknown): WritingCorpusItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: WritingCorpusItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const obj = entry as Record<string, unknown>;
    const id = cleanStr(obj.id, 80);
    const english = cleanMultiline(obj.english, 1600);
    if (!id || !english || seen.has(id)) continue;
    seen.add(id);

    const category = isValidWritingCategory(obj.category) ? obj.category : 'big_reason';
    const group = groupOfCategory(category);
    const stage = group === 'small' ? (normalizeSmallStage(obj.stage) ?? 'body') : undefined;
    const srcRaw = obj.source;
    const source: WritingCorpusSource =
      srcRaw === 'builtin' || srcRaw === 'exam_ai' || srcRaw === 'mock_ai' ? srcRaw : 'custom';
    const sceneTag = cleanStr(obj.sceneTag, 48);
    const createdAt = sanitizeTimestamp(obj.createdAt);
    const updatedAt = sanitizeTimestamp(obj.updatedAt) || createdAt;

    out.push({
      id,
      group,
      category,
      ...(stage ? { stage } : {}),
      english,
      chinese: cleanMultiline(obj.chinese, 600),
      ...(sceneTag ? { sceneTag } : {}),
      mustRecite: obj.mustRecite === true,
      source,
      createdAt,
      updatedAt
    });
    if (out.length >= WRITING_CORPUS_LIMIT) break;
  }
  return out;
}

export function sanitizeWritingSkeletons(raw: unknown): WritingSkeletonItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: WritingSkeletonItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const obj = entry as Record<string, unknown>;
    const id = cleanStr(obj.id, 80);
    const title = cleanStr(obj.title, 100);
    const content = cleanMultiline(obj.content, 6000);
    if (!id || !title || !content || seen.has(id)) continue;
    seen.add(id);

    const group: 'big' | 'small' = obj.group === 'small' ? 'small' : 'big';
    const source: 'builtin' | 'custom' = obj.source === 'builtin' ? 'builtin' : 'custom';
    let sampleSlots: Record<string, string> | undefined;
    if (obj.sampleSlots && typeof obj.sampleSlots === 'object' && !Array.isArray(obj.sampleSlots)) {
      const cleanSlots: Record<string, string> = {};
      for (const [k, v] of Object.entries(obj.sampleSlots as Record<string, unknown>)) {
        const key = cleanStr(k, 40);
        const val = cleanStr(v, 160);
        if (key && val) cleanSlots[key] = val;
      }
      if (Object.keys(cleanSlots).length > 0) sampleSlots = cleanSlots;
    }

    const createdAt = sanitizeTimestamp(obj.createdAt);
    const updatedAt = sanitizeTimestamp(obj.updatedAt) || createdAt;

    out.push({
      id,
      title,
      group,
      subLabel: cleanStr(obj.subLabel, 60) || (group === 'small' ? '应用文通用' : '图表作文通用'),
      content,
      guideNote: cleanMultiline(obj.guideNote, 600),
      ...(sampleSlots ? { sampleSlots } : {}),
      pinned: obj.pinned === true,
      mustRecite: obj.mustRecite === true,
      source,
      createdAt,
      updatedAt
    });
    if (out.length >= WRITING_SKELETON_LIMIT) break;
  }
  return out;
}

export function sanitizeWritingSm2Progress(raw: unknown): Record<string, WritingSm2Card> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, WritingSm2Card> = {};
  for (const [key, item] of Object.entries(raw as Record<string, unknown>)) {
    const id = cleanStr(key, 80);
    if (!id || !item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const efRaw = Number(obj.ef);
    const ef = Number.isFinite(efRaw) ? Math.max(MIN_EASE, Number(efRaw.toFixed(4))) : INITIAL_EASE;
    const dueRaw = Number(obj.dueDate);
    const dueDate = Number.isFinite(dueRaw) && dueRaw > 0 ? Math.floor(dueRaw) : startOfDay();
    const status = obj.status === 'learning' || obj.status === 'mastered' ? obj.status : 'new';
    const qRaw = obj.lastQuality;
    const lastQuality = qRaw === 0 || qRaw === 3 || qRaw === 5 ? qRaw : null;
    const targetKind: 'corpus' | 'skeleton' = obj.targetKind === 'skeleton' ? 'skeleton' : 'corpus';

    result[id] = {
      targetId: id,
      targetKind,
      ef,
      interval: toNonNegInt(obj.interval),
      repetitions: toNonNegInt(obj.repetitions),
      dueDate,
      status,
      lapses: toNonNegInt(obj.lapses),
      lastQuality,
      lastReviewedAt: sanitizeTimestamp(obj.lastReviewedAt)
    };
  }
  return result;
}

/** 首次初始化写入内置高质种子库；已初始化过的用户即使删除部分内置条目也不会被反复覆盖 */
export function ensureWritingVaultSeeded(): void {
  const meta = read<Partial<WritingVaultMeta>>(WRITING_VAULT_STORAGE_KEYS.meta, {});
  const hasCorpus = !isEmpty(uni.getStorageSync(WRITING_VAULT_STORAGE_KEYS.corpus));
  const hasSkeletons = !isEmpty(uni.getStorageSync(WRITING_VAULT_STORAGE_KEYS.skeletons));
  const hasProgress = !isEmpty(uni.getStorageSync(WRITING_VAULT_STORAGE_KEYS.progress));

  if (!meta.seeded) {
    if (!hasCorpus) {
      write(WRITING_VAULT_STORAGE_KEYS.corpus, clone([...BUILTIN_WRITING_CORPUS]));
    }
    if (!hasSkeletons) {
      write(WRITING_VAULT_STORAGE_KEYS.skeletons, clone([...BUILTIN_WRITING_SKELETONS]));
    }
    if (!hasProgress) {
      write(WRITING_VAULT_STORAGE_KEYS.progress, {});
    }
    write(WRITING_VAULT_STORAGE_KEYS.meta, { seeded: true, seedVersion: 1 } as WritingVaultMeta);
    return;
  }

  if (!hasProgress) {
    write(WRITING_VAULT_STORAGE_KEYS.progress, {});
  }
}

export function getWritingVaultCorpus(): WritingCorpusItem[] {
  ensureWritingVaultSeeded();
  return sanitizeWritingCorpus(read<unknown>(WRITING_VAULT_STORAGE_KEYS.corpus, []));
}

export function saveWritingVaultCorpus(items: WritingCorpusItem[]): void {
  write(WRITING_VAULT_STORAGE_KEYS.corpus, sanitizeWritingCorpus(items));
  write(WRITING_VAULT_STORAGE_KEYS.meta, { seeded: true, seedVersion: 1 } as WritingVaultMeta);
}

export function getWritingVaultSkeletons(): WritingSkeletonItem[] {
  ensureWritingVaultSeeded();
  return sanitizeWritingSkeletons(read<unknown>(WRITING_VAULT_STORAGE_KEYS.skeletons, []));
}

export function saveWritingVaultSkeletons(items: WritingSkeletonItem[]): void {
  write(WRITING_VAULT_STORAGE_KEYS.skeletons, sanitizeWritingSkeletons(items));
  write(WRITING_VAULT_STORAGE_KEYS.meta, { seeded: true, seedVersion: 1 } as WritingVaultMeta);
}

export function getWritingVaultProgress(): Record<string, WritingSm2Card> {
  ensureWritingVaultSeeded();
  return sanitizeWritingSm2Progress(read<unknown>(WRITING_VAULT_STORAGE_KEYS.progress, {}));
}

export function saveWritingVaultProgress(progress: Record<string, WritingSm2Card>): void {
  write(WRITING_VAULT_STORAGE_KEYS.progress, sanitizeWritingSm2Progress(progress));
}

/** 供旧备份导入恢复：重置为干净的内置种子默认状态 */
export function resetWritingVaultToDefaults(): void {
  write(WRITING_VAULT_STORAGE_KEYS.corpus, clone([...BUILTIN_WRITING_CORPUS]));
  write(WRITING_VAULT_STORAGE_KEYS.skeletons, clone([...BUILTIN_WRITING_SKELETONS]));
  write(WRITING_VAULT_STORAGE_KEYS.progress, {});
  write(WRITING_VAULT_STORAGE_KEYS.meta, { seeded: true, seedVersion: 1 } as WritingVaultMeta);
}
