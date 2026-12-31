import { CHAT_KEEP, type ChatTurn } from '@/utils/chat';
import {
  MAX_CHAT_ATTACHMENTS,
  containsBase64Image,
  sanitizeChatImageRefs,
  type ChatImageRef
} from '@/utils/chatContracts';
import { getImageDataUrl } from '@/utils/imageStore';
import {
  AUTO_TITLE_MAX_LEN,
  DATA_IMAGE_URI_GLOBAL_RE,
  DEFAULT_SESSION_TITLE,
  MAX_SESSIONS_KEEP,
  MAX_SESSION_TITLE_LEN,
  type AiChatSession,
  type AiRuntimeMessage,
  type SessionRunState
} from './types';

export function createEmptyRunState(): SessionRunState {
  return {
    phase: 'idle',
    sending: false,
    activeToolName: '',
    statusText: '',
    lastError: '',
    startedAt: 0
  };
}

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function stripBase64FromText(text: string): string {
  if (!text || !containsBase64Image(text)) return text;
  return text.replace(DATA_IMAGE_URI_GLOBAL_RE, '[图片]');
}

export function deriveAutoTitle(prompt: string, images?: ChatImageRef[]): string {
  const cleaned = stripBase64FromText(String(prompt ?? ''))
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned) {
    return cleaned.slice(0, AUTO_TITLE_MAX_LEN);
  }
  const firstLabel = images?.[0]?.label?.trim();
  if (firstLabel) {
    return stripBase64FromText(firstLabel).slice(0, AUTO_TITLE_MAX_LEN) || '识图对话';
  }
  return '识图对话';
}

export function createBlankSession(title?: string, now = Date.now()): AiChatSession {
  const trimmed = typeof title === 'string'
    ? stripBase64FromText(title).replace(/\s+/g, ' ').trim().slice(0, MAX_SESSION_TITLE_LEN)
    : '';
  return {
    id: makeId('sess'),
    title: trimmed || DEFAULT_SESSION_TITLE,
    autoTitled: !trimmed,
    pinned: false,
    createdAt: now,
    updatedAt: now,
    unread: false,
    messages: []
  };
}

export function sanitizeRuntimeMessageForStorage(msg: AiRuntimeMessage): AiRuntimeMessage | null {
  if (!msg || (msg.role !== 'user' && msg.role !== 'assistant')) return null;
  if (msg.pending) return null;
  const content = stripBase64FromText(typeof msg.content === 'string' ? msg.content : '');
  const images = sanitizeChatImageRefs(msg.images, MAX_CHAT_ATTACHMENTS);
  if (!content.trim() && images.length === 0) return null;

  const followUps = Array.isArray(msg.followUps)
    ? msg.followUps
      .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
      .map((q) => stripBase64FromText(q.trim()))
      .slice(0, 2)
    : undefined;

  const receipts = Array.isArray(msg.receipts)
    ? msg.receipts
      .filter((r) => r && typeof r === 'object' && typeof r.summary === 'string')
      .map((r) => ({
        id: typeof r.id === 'string' && r.id ? r.id : makeId('rc'),
        toolId: r.toolId,
        group: r.group === 'write' ? 'write' as const : 'read' as const,
        ok: Boolean(r.ok),
        summary: stripBase64FromText(r.summary),
        ...(r.blocked ? { blocked: true } : {}),
        ...(r.undoLabel ? { undoLabel: stripBase64FromText(r.undoLabel) } : {}),
        ...(r.undoPayload && !containsBase64Image(r.undoPayload) ? { undoPayload: r.undoPayload } : {}),
        ...(r.undone ? { undone: true } : {}),
        ...(typeof r.targetWord === 'string' && r.targetWord.trim()
          ? { targetWord: stripBase64FromText(r.targetWord.trim()) }
          : {}),
        ...(Number.isFinite(Number(r.targetWordId)) && Number(r.targetWordId) > 0
          ? { targetWordId: Math.floor(Number(r.targetWordId)) }
          : {}),
        ...(r.targetTier === 'extended' || r.targetTier === 'beyond'
          ? { targetTier: r.targetTier }
          : {})
      }))
    : undefined;

  const sources = Array.isArray(msg.sources)
    ? msg.sources
      .filter((s) => s && typeof s === 'object' && (s.title || s.url))
      .map((s) => ({
        title: stripBase64FromText(String(s.title ?? '')),
        ...(typeof s.url === 'string' && s.url ? { url: stripBase64FromText(s.url) } : {}),
        ...(typeof s.snippet === 'string' && s.snippet ? { snippet: stripBase64FromText(s.snippet) } : {})
      }))
      .slice(0, 8)
    : undefined;

  return {
    id: typeof msg.id === 'string' && msg.id.trim() ? msg.id.trim() : makeId(msg.role === 'user' ? 'u' : 'a'),
    role: msg.role,
    content,
    at: Number.isFinite(Number(msg.at)) && Number(msg.at) >= 0 ? Math.floor(Number(msg.at)) : 0,
    ...(msg.failed ? { failed: true } : {}),
    ...(msg.truncated ? { truncated: true } : {}),
    ...(followUps && followUps.length ? { followUps } : {}),
    ...(receipts && receipts.length ? { receipts } : {}),
    ...(sources && sources.length ? { sources } : {}),
    ...(typeof msg.contextLabel === 'string' && msg.contextLabel.trim()
      ? { contextLabel: stripBase64FromText(msg.contextLabel.trim()) }
      : {}),
    ...(typeof msg.model === 'string' && msg.model.trim()
      ? { model: stripBase64FromText(msg.model.trim()) }
      : {}),
    ...(images.length > 0 ? { images } : {})
  };
}

export function sanitizeStoredSessions(raw: unknown): AiChatSession[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: AiChatSession[] = [];
  const fallbackNow = Date.now();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<AiChatSession>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 80) : makeId('sess');
    if (seen.has(id)) continue;
    seen.add(id);

    const rawMsgs = Array.isArray(obj.messages) ? obj.messages : [];
    const cleanMsgs: AiRuntimeMessage[] = [];
    for (const m of rawMsgs) {
      const cleaned = sanitizeRuntimeMessageForStorage(m as AiRuntimeMessage);
      if (cleaned) cleanMsgs.push(cleaned);
    }
    const slicedMsgs = cleanMsgs.slice(-CHAT_KEEP);
    while (slicedMsgs.length && slicedMsgs[0].role !== 'user') slicedMsgs.shift();

    const createdAt = Number.isFinite(Number(obj.createdAt)) && Number(obj.createdAt) >= 0
      ? Math.floor(Number(obj.createdAt))
      : (slicedMsgs[0]?.at || fallbackNow);
    const updatedAt = Number.isFinite(Number(obj.updatedAt)) && Number(obj.updatedAt) >= 0
      ? Math.floor(Number(obj.updatedAt))
      : (slicedMsgs[slicedMsgs.length - 1]?.at || createdAt);

    const rawTitle = typeof obj.title === 'string'
      ? stripBase64FromText(obj.title).replace(/\s+/g, ' ').trim().slice(0, MAX_SESSION_TITLE_LEN)
      : '';

    out.push({
      id,
      title: rawTitle || DEFAULT_SESSION_TITLE,
      autoTitled: obj.autoTitled !== false,
      pinned: obj.pinned === true,
      createdAt,
      updatedAt,
      unread: obj.unread === true,
      messages: slicedMsgs
    });

    if (out.length >= MAX_SESSIONS_KEEP) break;
  }

  return out;
}

export function turnsToRuntimeMessages(turns: ChatTurn[]): AiRuntimeMessage[] {
  const result: AiRuntimeMessage[] = [];
  for (let idx = 0; idx < turns.length; idx += 1) {
    const turn = turns[idx];
    if (turn.role !== 'user' && turn.role !== 'assistant') continue;
    const at = Number.isFinite(turn.at) && turn.at >= 0 ? Math.floor(turn.at) : 0;
    const images = sanitizeChatImageRefs(turn.images, MAX_CHAT_ATTACHMENTS);
    const content = stripBase64FromText(typeof turn.content === 'string' ? turn.content : '');
    if (!content.trim() && images.length === 0) continue;
    result.push({
      id: `lab_${at}_${idx}_${turn.role}`,
      role: turn.role,
      content,
      at,
      ...(turn.failed ? { failed: true } : {}),
      ...(turn.truncated ? { truncated: true } : {}),
      ...(turn.followUps?.length ? { followUps: [...turn.followUps] } : {}),
      ...(images.length > 0 ? { images } : {})
    });
  }
  return result;
}

export function runtimeMessagesToTurns(messages: AiRuntimeMessage[]): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (const msg of messages) {
    if (msg.pending) continue;
    const content = stripBase64FromText(typeof msg.content === 'string' ? msg.content : '');
    const images = sanitizeChatImageRefs(msg.images, MAX_CHAT_ATTACHMENTS);
    if (!content.trim() && images.length === 0) continue;
    turns.push({
      role: msg.role,
      content,
      at: msg.at,
      ...(msg.failed ? { failed: true } : {}),
      ...(msg.truncated ? { truncated: true } : {}),
      ...(msg.followUps?.length ? { followUps: [...msg.followUps] } : {}),
      ...(images.length > 0 ? { images } : {})
    });
  }
  const sliced = turns.slice(-CHAT_KEEP);
  while (sliced.length && sliced[0].role !== 'user') sliced.shift();
  return sliced;
}

export function collectSessionImageIds(messages: AiRuntimeMessage[]): string[] {
  const ids = new Set<string>();
  for (const msg of messages) {
    if (!Array.isArray(msg.images)) continue;
    for (const ref of msg.images) {
      if (ref?.imageId) ids.add(ref.imageId);
    }
  }
  return Array.from(ids);
}

export function collectReferencedImageIds(sessions: AiChatSession[], excludeSessionId?: string): Set<string> {
  const kept = new Set<string>();
  for (const sess of sessions) {
    if (excludeSessionId && sess.id === excludeSessionId) continue;
    for (const msg of sess.messages) {
      if (!Array.isArray(msg.images)) continue;
      for (const ref of msg.images) {
        if (ref?.imageId) kept.add(ref.imageId);
      }
    }
  }
  return kept;
}

export async function loadImageDataUrlsMap(turns: ChatTurn[]): Promise<Map<string, string>> {
  const needed = new Set<string>();
  for (const turn of turns) {
    if (!Array.isArray(turn.images)) continue;
    for (const ref of turn.images) {
      if (ref?.imageId) needed.add(ref.imageId);
    }
  }
  const map = new Map<string, string>();
  if (needed.size === 0) return map;
  const entries = await Promise.all(
    Array.from(needed).map(async (id) => {
      try {
        const url = await getImageDataUrl(id);
        return [id, url] as const;
      } catch {
        return [id, null] as const;
      }
    })
  );
  for (const [id, url] of entries) {
    if (typeof url === 'string' && url.trim()) {
      map.set(id, url.trim());
    }
  }
  return map;
}

export function sortSessions(sessions: AiChatSession[]): AiChatSession[] {
  return [...sessions].sort((a, b) => {
    const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    if (b.updatedAt !== a.updatedAt) return b.updatedAt - a.updatedAt;
    return b.createdAt - a.createdAt;
  });
}
