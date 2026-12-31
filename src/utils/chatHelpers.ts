import type { AiChatReceiptItem } from '@/stores/aiRuntime';
import { formatToolReceiptDisplay } from '@/utils/aiAgentTools';
import { extractTranscribedReading, stripExamImportBlock } from '@/utils/chatContracts';
import { findAnyWordByText, isCustomWord } from '@/utils/wordLookup';

export interface ReceiptWordTarget {
  word: string;
  custom: boolean;
  lesson?: number;
}

const WORD_RECEIPT_TOOLS = new Set([
  'add_custom_word',
  'favorite_word',
  'add_word_mistake',
  'lookup_word_location'
]);

export function formatDisplayContent(raw: string): string {
  return stripExamImportBlock(raw);
}

export function hasTranscribedReading(content: string): boolean {
  return extractTranscribedReading(content) !== null;
}

export function receiptDisplay(rc: AiChatReceiptItem) {
  return formatToolReceiptDisplay(rc);
}

export function resolveReceiptWordTarget(rc: AiChatReceiptItem): ReceiptWordTarget | null {
  if (!rc.ok || rc.undone) return null;
  if (!WORD_RECEIPT_TOOLS.has(rc.toolId)) return null;
  const rawWord = (
    (typeof rc.targetWord === 'string' && rc.targetWord.trim())
    || (typeof rc.undoPayload?.word === 'string' && String(rc.undoPayload.word).trim())
    || (() => {
      const m = /「([A-Za-z][A-Za-z\s'-]{0,40})」/.exec(rc.summary || '');
      return m ? m[1].trim() : '';
    })()
  );
  if (!rawWord) return null;
  const hit = findAnyWordByText(rawWord);
  if (hit) {
    return {
      word: hit.word,
      custom: isCustomWord(hit),
      lesson: typeof hit.lesson === 'number' && hit.lesson > 0 ? hit.lesson : undefined
    };
  }
  return {
    word: rawWord,
    custom: rc.toolId === 'add_custom_word'
  };
}

export function isReceiptClickable(rc: AiChatReceiptItem): boolean {
  return resolveReceiptWordTarget(rc) !== null;
}

export function buildReceiptWordUrl(target: ReceiptWordTarget): string {
  if (target.custom) {
    return `/pages/words/words?tab=custom&word=${encodeURIComponent(target.word)}`;
  }
  const lessonParam = target.lesson ? `&scope=lesson:${target.lesson}` : '';
  return `/pages/words/words?word=${encodeURIComponent(target.word)}${lessonParam}`;
}

export function formatSourceHost(url?: string): string {
  if (!url) return '';
  try {
    return new URL(url).host.replace(/^www\./i, '');
  } catch {
    return url.slice(0, 28);
  }
}

export function formatSessionTime(ts: number, nowTs = Date.now()): string {
  if (!Number.isFinite(ts) || ts <= 0) return '';
  const d = new Date(ts);
  const now = new Date(nowTs);
  const sameDay = d.getFullYear() === now.getFullYear()
    && d.getMonth() === now.getMonth()
    && d.getDate() === now.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (sameDay) return `${hh}:${mm}`;
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`;
}

export function stripMarkdownForSpeech(raw: string): string {
  return String(raw || '')
    .replace(/```[a-zA-Z]*\n?/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_~`#>`]/g, '')
    .replace(/^\s*[-+]\s+/gm, '')
    .replace(/\n{2,}/g, '\n')
    .trim();
}
