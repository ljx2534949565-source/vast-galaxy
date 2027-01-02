/**
 * 长难句拆解室（v6.5）独立存储模块。
 * 使用专属命名空间 ky_syntax_v1_*，绝不污染既有单词进度 STORAGE_KEYS 与热力图存储。
 */
import {
  INITIAL_EASE,
  MIN_EASE,
  startOfDay
} from '@/utils/sm2';
import {
  sanitizeSyntaxSentence,
  type SyntaxSentence,
  type SyntaxSm2Card
} from '@/utils/syntaxLab';
import {
  read,
  sanitizeTimestamp,
  stripBase64DataImage,
  toNonNegInt,
  write
} from './core';

export const SYNTAX_STORAGE_KEYS = {
  progress: 'ky_syntax_v1_progress',
  customSentences: 'ky_syntax_v1_custom'
} as const;

export const CUSTOM_SYNTAX_LIMIT = 120;

export function sanitizeSyntaxProgress(raw: unknown): Record<string, SyntaxSm2Card> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, SyntaxSm2Card> = {};
  for (const [key, item] of Object.entries(raw as Record<string, unknown>)) {
    const id = String(key || '').trim();
    if (!id || !item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const efRaw = Number(obj.ef);
    const ef = Number.isFinite(efRaw) ? Math.max(MIN_EASE, Number(efRaw.toFixed(4))) : INITIAL_EASE;
    const dueRaw = Number(obj.dueDate);
    const dueDate = Number.isFinite(dueRaw) && dueRaw > 0 ? Math.floor(dueRaw) : startOfDay();
    const status = obj.status === 'learning' || obj.status === 'mastered' ? obj.status : 'new';
    const qRaw = obj.lastQuality;
    const lastQuality = qRaw === 0 || qRaw === 3 || qRaw === 5 ? qRaw : null;
    result[id] = {
      sentenceId: id,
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

export function sanitizeCustomSyntaxSentences(raw: unknown): SyntaxSentence[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const clean: SyntaxSentence[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    // 防御：剥离可能混入的 data:image base64 文本，严守 0 Base64 落盘红线
    const cleanedRaw = JSON.parse(stripBase64DataImage(JSON.stringify(entry))) as Record<string, unknown>;
    const item = sanitizeSyntaxSentence({ ...cleanedRaw, source: 'custom' });
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    clean.push(item);
    if (clean.length >= CUSTOM_SYNTAX_LIMIT) break;
  }
  return clean.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function getSyntaxProgress(): Record<string, SyntaxSm2Card> {
  return sanitizeSyntaxProgress(read<unknown>(SYNTAX_STORAGE_KEYS.progress, {}));
}

export function saveSyntaxProgress(progress: Record<string, SyntaxSm2Card>): void {
  write(SYNTAX_STORAGE_KEYS.progress, sanitizeSyntaxProgress(progress));
}

export function getCustomSyntaxSentences(): SyntaxSentence[] {
  return sanitizeCustomSyntaxSentences(read<unknown>(SYNTAX_STORAGE_KEYS.customSentences, []));
}

export function saveCustomSyntaxSentences(sentences: SyntaxSentence[]): void {
  write(SYNTAX_STORAGE_KEYS.customSentences, sanitizeCustomSyntaxSentences(sentences));
}
