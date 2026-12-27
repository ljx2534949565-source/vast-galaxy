import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  STORAGE_KEYS,
  exportBackup,
  getAiSessions,
  getFavoriteAiReplies,
  importBackup,
  sanitizeAiSessions,
  saveAiSessions,
  saveFavoriteAiReplies
} from '@/utils/storage';
import { CHAT_STORAGE_KEY, saveChat } from '@/utils/chat';
import { getImageDataUrl, resetImageStoreForTest, saveImage } from '@/utils/imageStore';

const memoryStorage = new Map<string, unknown>();

const mockUni = {
  getStorageSync(key: string) {
    return memoryStorage.has(key) ? memoryStorage.get(key) : '';
  },
  setStorageSync(key: string, value: unknown) {
    memoryStorage.set(key, value);
  },
  removeStorageSync(key: string) {
    memoryStorage.delete(key);
  },
  showToast: vi.fn(),
  showModal: vi.fn(),
  navigateTo: vi.fn(),
  navigateBack: vi.fn(),
  reLaunch: vi.fn()
};

(globalThis as unknown as { uni: typeof mockUni }).uni = mockUni;

vi.mock('@/utils/cloudStream', () => ({
  cancelCloudStream: vi.fn(async () => undefined),
  streamChat: vi.fn()
}));

import { streamChat } from '@/utils/cloudStream';
import { useAiRuntimeStore } from '@/stores/aiRuntime';
import { useLabStore } from '@/stores/lab';
import { useSettingsStore } from '@/stores/settings';

function makeDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('multi-session storage & backup hygiene', () => {
  beforeEach(() => {
    memoryStorage.clear();
    resetImageStoreForTest();
    setActivePinia(createPinia());
  });

  it('sanitizes pending messages and strips data: URLs from imageIds', () => {
    const cleaned = sanitizeAiSessions([
      {
        id: 's1',
        title: '  英语阅读提问  ',
        pinned: true,
        createdAt: 100,
        updatedAt: 200,
        messages: [
          { id: 'u1', role: 'user', content: '看图', at: 100, imageIds: [{ id: 'img_ok', width: 200, height: 100 }, { id: 'data:image/png;base64,BAD', width: 10, height: 10 }] },
          { id: 'a_pending', role: 'assistant', content: '一半', at: 101, pending: true },
          { id: 'a1', role: 'assistant', content: '完成了', at: 102 }
        ]
      }
    ]);
    expect(cleaned).toHaveLength(1);
    expect(cleaned[0].title).toBe('英语阅读提问');
    expect(cleaned[0].messages).toHaveLength(2);
    expect(cleaned[0].messages[0].imageIds).toEqual([{ id: 'img_ok', width: 200, height: 100 }]);
  });

  it('exports and imports aiSessions without API keys or image binaries', () => {
    saveAiSessions([
      {
        id: 's_bak',
        title: '备份话题',
        pinned: false,
        createdAt: 10,
        updatedAt: 20,
        messages: [
          { id: 'm1', role: 'user', content: '你好', at: 10, imageIds: [{ id: 'img_1', width: 100, height: 100 }] },
          { id: 'm2', role: 'assistant', content: '你好呀', at: 20 }
        ]
      }
    ]);
    const json = exportBackup();
    expect(json).not.toContain('data:image/');
    memoryStorage.clear();
    importBackup(json);
    const restored = getAiSessions();
    expect(restored).toHaveLength(1);
    expect(restored[0].id).toBe('s_bak');
    expect(restored[0].messages[0].imageIds).toEqual([{ id: 'img_1', width: 100, height: 100 }]);
  });
});

describe('aiRuntime multi-session migration, GC, and concurrent execution', () => {
  beforeEach(() => {
    memoryStorage.clear();
    resetImageStoreForTest();
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('migrates legacy ky_v1_chat into default session without touching favorite AI replies', () => {
    saveChat([
      { role: 'user', content: '请帮我区分 affect 和 effect 的高频用法', at: 1000 },
      { role: 'assistant', content: 'affect 作动词影响，effect 作名词效果。', at: 2000 }
    ]);
    saveFavoriteAiReplies([
      { id: 'fav_1', content: '珍藏的回复内容', createdAt: 1500, favoritedAt: 1600 }
    ]);

    const runtime = useAiRuntimeStore();
    runtime.initFromLab();

    expect(runtime.sessions).toHaveLength(1);
    expect(runtime.sessions[0].id).toBe('session_default');
    expect(runtime.sessions[0].messages).toHaveLength(2);
    expect(runtime.sessions[0].title).toContain('请帮我区分 affect');
    expect(getAiSessions()).toHaveLength(1);
    expect(getFavoriteAiReplies()).toHaveLength(1);
    expect(getFavoriteAiReplies()[0].content).toBe('珍藏的回复内容');
    expect(memoryStorage.has(CHAT_STORAGE_KEY)).toBe(true);
  });

  it('supports create, switch, rename, pin sorting, and delete fallback', () => {
    const runtime = useAiRuntimeStore();
    runtime.initFromLab();
    const idA = runtime.activeSessionId;
    runtime.renameSession(idA, '话题 A');

    const idB = runtime.createSession('话题 B');
    expect(runtime.activeSessionId).toBe(idB);
    expect(runtime.sessions).toHaveLength(2);

    runtime.togglePinSession(idA);
    expect(runtime.sortedSessions[0].id).toBe(idA);

    runtime.deleteSession(idB);
    expect(runtime.sessions).toHaveLength(1);
    expect(runtime.activeSessionId).toBe(idA);

    runtime.deleteSession(idA);
    expect(runtime.sessions).toHaveLength(1);
    expect(runtime.activeSessionId).not.toBe(idA);
    expect(runtime.messages).toHaveLength(0);
  });

  it('garbage-collects orphaned IndexedDB images when deleting a message or session', async () => {
    await saveImage({ id: 'img_shared', dataUrl: 'data:image/jpeg;base64,SHARED', width: 100, height: 100 });
    await saveImage({ id: 'img_only_a', dataUrl: 'data:image/jpeg;base64,ONLYA', width: 100, height: 100 });
    await saveImage({ id: 'img_only_b', dataUrl: 'data:image/jpeg;base64,ONLYB', width: 100, height: 100 });

    const runtime = useAiRuntimeStore();
    runtime.initFromLab();
    const idA = runtime.activeSessionId;
    const sessA = runtime.findSession(idA)!;
    sessA.messages.push({
      id: 'm_a1',
      role: 'user',
      content: '图 A',
      at: 1,
      imageIds: [
        { id: 'img_shared', width: 100, height: 100 },
        { id: 'img_only_a', width: 100, height: 100 }
      ]
    });
    const idB = runtime.createSession('会话 B');
    const sessB = runtime.findSession(idB)!;
    sessB.messages.push(
      { id: 'm_b1', role: 'user', content: '共享图', at: 2, imageIds: [{ id: 'img_shared', width: 100, height: 100 }] },
      { id: 'm_b2', role: 'user', content: '独占 B 图', at: 3, imageIds: [{ id: 'img_only_b', width: 100, height: 100 }] }
    );
    runtime.persistSessions();

    runtime.deleteMessage(idB, 'm_b2');
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 10));
    expect(await getImageDataUrl('img_only_b')).toBe('');
    expect(await getImageDataUrl('img_shared')).toBe('data:image/jpeg;base64,SHARED');
    expect(await getImageDataUrl('img_only_a')).toBe('data:image/jpeg;base64,ONLYA');

    runtime.deleteSession(idA);
    await new Promise((r) => setTimeout(r, 10));
    expect(await getImageDataUrl('img_only_a')).toBe('');
    expect(await getImageDataUrl('img_shared')).toBe('data:image/jpeg;base64,SHARED');
  });

  it('runs session A in background after switching to session B and tracks unread accurately', async () => {
    const lab = useLabStore();
    const settings = useSettingsStore();
    lab.init();
    lab.setNetwork(true);
    lab.saveCloud('sk-test-1234567890abcdef', 'https://api.example.com/v1', 'gpt-4o-mini');
    settings.setAiComplexityPreset('lite');

    const deferredA = makeDeferred<{ ok: boolean; text: string }>();
    const deferredB = makeDeferred<{ ok: boolean; text: string }>();
    vi.mocked(streamChat)
      .mockImplementationOnce(() => deferredA.promise as ReturnType<typeof streamChat>)
      .mockImplementationOnce(() => deferredB.promise as ReturnType<typeof streamChat>);

    const runtime = useAiRuntimeStore();
    runtime.initFromLab();
    runtime.setFullScreenAiActive(true);
    const idA = runtime.activeSessionId;

    const sendA = runtime.sendMessage('问题 A', { engine: 'cloud', source: 'panel' });
    expect(runtime.findSession(idA)?.running).toBe(true);
    expect(runtime.chatRunning).toBe(true);

    const idB = runtime.createSession('新话题 B');
    // 切到 B 后，当前视图不阻塞，A 仍在后台独立运行
    expect(runtime.chatRunning).toBe(false);
    expect(runtime.anyChatRunning).toBe(true);

    const sendB = runtime.sendMessage('问题 B', { engine: 'cloud', source: 'panel' });
    expect(runtime.findSession(idB)?.running).toBe(true);

    // B 完成（用户正在看 B）：不产生未读
    deferredB.resolve({ ok: true, text: '回答 B 完成' });
    await sendB;
    expect(runtime.findSession(idB)?.unreadCount).toBe(0);
    expect(runtime.unreadChatCount).toBe(0);

    // A 在后台完成（用户正在看 B）：A 点亮未读且悬浮球绿点汇总 unreadChatCount === 1
    deferredA.resolve({ ok: true, text: '回答 A 完成' });
    await sendA;
    expect(runtime.findSession(idA)?.unreadCount).toBe(1);
    expect(runtime.unreadChatCount).toBe(1);
    expect(runtime.hasUnread).toBe(true);
    expect(runtime.findSession(idA)?.messages.some((m) => m.content === '回答 A 完成')).toBe(true);
    expect(runtime.findSession(idB)?.messages.some((m) => m.content === '回答 B 完成')).toBe(true);

    // 切回 A：未读立刻清零
    runtime.switchSession(idA);
    expect(runtime.findSession(idA)?.unreadCount).toBe(0);
    expect(runtime.unreadChatCount).toBe(0);
    expect(runtime.hasUnread).toBe(false);
    expect(memoryStorage.has(STORAGE_KEYS.aiSessions)).toBe(true);
  });
});
