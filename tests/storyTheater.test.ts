import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { WordItem } from '@/utils/quiz';
import type { StoryRecord } from '@/utils/storyTheater';

const bucket = new Map<string, unknown>();
vi.stubGlobal('uni', {
  getStorageSync: (key: string) => (bucket.has(key) ? bucket.get(key) : ''),
  setStorageSync: (key: string, value: unknown) => void bucket.set(key, value),
  removeStorageSync: (key: string) => void bucket.delete(key)
});

const {
  STORY_HISTORY_LIMIT,
  STORY_STYLE_OPTIONS,
  normalizeStoryStyle,
  pickStoryWords,
  buildStoryPrompt,
  parseStorySegments
} = await import('@/utils/storyTheater');

const {
  SCHEMA_VERSION,
  STORAGE_KEYS,
  sanitizeStoryHistory,
  getStoryHistory,
  saveStoryHistory,
  appendStoryRecord,
  deleteStoryRecord,
  initStorage,
  exportBackup,
  importBackup
} = await import('@/utils/storage');

const mkWord = (id: number, word: string, meaning = `释义${id}`, pos = 'v.'): WordItem => ({
  id,
  word,
  phonetic: `/${word}/`,
  pos,
  meaning,
  unit: 1,
  lesson: 1
});

const sampleWords: WordItem[] = [
  mkWord(1, 'abandon', '放弃'),
  mkWord(2, 'create', '创造'),
  mkWord(3, 'study', '学习'),
  mkWord(4, 'act', '行动'),
  mkWord(5, 'action', '行为', 'n.'),
  mkWord(6, 'brave', '勇敢的', 'adj.'),
  mkWord(7, 'carry', '携带'),
  mkWord(8, 'decide', '决定'),
  mkWord(9, 'eager', '渴望的', 'adj.'),
  mkWord(10, 'focus', '专注')
];

describe('storyTheater 风格与归一化', () => {
  it('提供 4 套预设风格并正确归一化脏值', () => {
    expect(STORY_STYLE_OPTIONS.map((item) => item.value)).toEqual([
      'catgirl',
      'suspense',
      'office',
      'kaoyan'
    ]);
    expect(normalizeStoryStyle('suspense')).toBe('suspense');
    expect(normalizeStoryStyle('office')).toBe('office');
    expect(normalizeStoryStyle('kaoyan')).toBe('kaoyan');
    expect(normalizeStoryStyle('unknown')).toBe('catgirl');
    expect(normalizeStoryStyle(null)).toBe('catgirl');
  });
});

describe('pickStoryWords 选词优先级与避重', () => {
  it('严格按 今日错词 -> 错题本 -> 宿敌榜 -> allWords 优先级选词', () => {
    const picked = pickStoryWords({
      dailyWrongWords: { '10': 5, '9': 2 },
      mistakes: [
        { wordId: 8, wrongCount: 1, lastWrongAt: 2000, sources: ['study'] },
        { wordId: 7, wrongCount: 9, lastWrongAt: 1000, sources: ['quiz'] }
      ],
      wrongCounts: { '6': 12, '5': 3, '10': 99 },
      allWords: sampleWords,
      count: 6
    });
    expect(picked.map((w) => w.id)).toEqual([10, 9, 8, 7, 6, 5]);
  });

  it('count 钳制在 5..8，默认 6', () => {
    expect(pickStoryWords({ allWords: sampleWords }).length).toBe(6);
    expect(pickStoryWords({ allWords: sampleWords, count: 2 }).length).toBe(5);
    expect(pickStoryWords({ allWords: sampleWords, count: 20 }).length).toBe(8);
  });

  it('excludeIds 在换一批时优先避开上一批，候选不足时放宽', () => {
    const fresh = pickStoryWords({
      dailyWrongWords: { '1': 5, '2': 4, '3': 3, '4': 2, '5': 1 },
      allWords: sampleWords,
      count: 5,
      excludeIds: new Set([1, 2, 3, 4, 5])
    });
    expect(fresh.map((w) => w.id)).toEqual([6, 7, 8, 9, 10]);

    const smallPool = sampleWords.slice(0, 6);
    const relaxed = pickStoryWords({
      allWords: smallPool,
      count: 5,
      excludeIds: new Set([1, 2, 3, 4])
    });
    expect(relaxed.length).toBe(5);
    expect(relaxed.slice(0, 2).map((w) => w.id)).toEqual([5, 6]);
  });
});

describe('buildStoryPrompt 生成 4 套风格 Prompt', () => {
  it('每种风格都输出包含目标词、**word** 与字数约束的 Prompt', () => {
    const targets = sampleWords.slice(0, 5);
    for (const option of STORY_STYLE_OPTIONS) {
      const prompt = buildStoryPrompt(targets, option.value);
      expect(prompt.systemPrompt).toContain('**word**');
      expect(prompt.systemPrompt).toContain('180～320');
      expect(prompt.userPrompt).toContain(option.label);
      for (const item of targets) {
        expect(prompt.userPrompt).toContain(item.word);
      }
      expect(prompt.combinedPrompt).toBe(`${prompt.systemPrompt}\n\n${prompt.userPrompt}`);
    }
  });
});

describe('parseStorySegments 精准高亮与屈折匹配', () => {
  it('温和剥离成对 ** 并匹配词尾变形、去 e 加 ing、y 变 ied/ies，且不漏字符', () => {
    const text = '他 **abandoned** 旧计划，正在 **creating** 新方案，并 **carried** 和 studies 一起走，还采取了 **action** 与 act。';
    const segments = parseStorySegments(text, sampleWords);

    const joined = segments.map((seg) => seg.text).join('');
    expect(joined).toBe(text.replace(/\*\*([^*]+?)\*\*/g, '$1'));
    expect(joined).not.toContain('**');

    const hits = segments
      .filter((seg) => seg.word)
      .map((seg) => ({ text: seg.text, target: seg.word!.word }));

    expect(hits).toEqual([
      { text: 'abandoned', target: 'abandon' },
      { text: 'creating', target: 'create' },
      { text: 'carried', target: 'carry' },
      { text: 'studies', target: 'study' },
      { text: 'action', target: 'action' },
      { text: 'act', target: 'act' }
    ]);
  });

  it('按单词边界大小写不敏感匹配，不误伤无关长词', () => {
    const text = 'ABANDON this, not reaction or reabandonment, but Action.';
    const segments = parseStorySegments(text, [mkWord(1, 'abandon'), mkWord(4, 'act'), mkWord(5, 'action')]);
    const hits = segments.filter((seg) => seg.word).map((seg) => ({ text: seg.text, target: seg.word!.word }));
    expect(hits).toEqual([
      { text: 'ABANDON', target: 'abandon' },
      { text: 'Action', target: 'action' }
    ]);
  });

  it('空文本返回空数组，空目标词原样返回剥离后的单段', () => {
    expect(parseStorySegments('', sampleWords)).toEqual([]);
    expect(parseStorySegments('hello **world**', [])).toEqual([{ text: 'hello world' }]);
  });
});

describe('storyHistory 存储清洗与备份往返', () => {
  beforeEach(() => {
    bucket.clear();
  });

  const mkRecord = (idx: number, createdAt = idx * 1000): StoryRecord => ({
    id: `st_${idx}`,
    createdAt,
    style: idx % 2 === 0 ? 'catgirl' : 'kaoyan',
    wordIds: [1, 2, 3],
    words: ['abandon', 'create', 'study'],
    content: `故事内容 ${idx}`
  });

  it('initStorage 保持 SCHEMA_VERSION = 2 并初始化 storyHistory', () => {
    initStorage();
    expect(SCHEMA_VERSION).toBe(2);
    expect(bucket.get(STORAGE_KEYS.storyHistory)).toEqual([]);
  });

  it('sanitizeStoryHistory 丢弃脏条目、去重并截断最新 20 篇', () => {
    const raw = [
      null,
      { id: '', content: 'no id' },
      { id: 'bad', content: '   ' },
      ...Array.from({ length: 25 }, (_, i) => mkRecord(i + 1, (i + 1) * 100)),
      { ...mkRecord(25, 2500), style: 'invalid' }
    ];
    const clean = sanitizeStoryHistory(raw);
    expect(clean.length).toBe(STORY_HISTORY_LIMIT);
    expect(clean[0].id).toBe('st_25');
    expect(clean[clean.length - 1].id).toBe('st_6');
  });

  it('append / delete 与 export/importBackup 完整往返', () => {
    saveStoryHistory([mkRecord(1, 1000)]);
    const afterAppend = appendStoryRecord(mkRecord(2, 2000));
    expect(afterAppend.map((r) => r.id)).toEqual(['st_2', 'st_1']);

    const afterDelete = deleteStoryRecord('st_1');
    expect(afterDelete.map((r) => r.id)).toEqual(['st_2']);

    const exported = exportBackup();
    bucket.clear();
    importBackup(exported);
    expect(getStoryHistory().map((r) => r.id)).toEqual(['st_2']);

    // 备份内包含超过 20 篇时导入自动截断
    const big = JSON.parse(exported);
    big.data.storyHistory = Array.from({ length: 26 }, (_, i) => mkRecord(i + 1, i + 1));
    importBackup(JSON.stringify(big));
    expect(getStoryHistory().length).toBe(STORY_HISTORY_LIMIT);
  });
});

describe('aiRuntime 小剧场后台续跑与未读清零', () => {
  beforeEach(() => {
    bucket.clear();
    setActivePinia(createPinia());
  });

  it('最小化或关闭弹窗绝不中断 storyRunning，后台完成亮绿点，查看即清零', async () => {
    const { useAiRuntimeStore } = await import('@/stores/aiRuntime');
    const rt = useAiRuntimeStore();

    rt.storyOpen = true;
    rt.storyRunning = true;

    rt.minimizeStoryToOrb();
    expect(rt.storyOpen).toBe(false);
    expect(rt.storyMinimized).toBe(true);
    expect(rt.orbOpen).toBe(true);
    expect(rt.orbMode).toBe('story');
    expect(rt.storyRunning).toBe(true);

    rt.closeOrb();
    rt.closeStoryModal();
    expect(rt.storyRunning).toBe(true);

    // 后台完成（弹窗关、抽屉关）→ 未读绿点亮起
    rt.storyRunning = false;
    rt.recordStoryUnreadIfHidden();
    expect(rt.unreadStoryCount).toBe(1);
    expect(rt.hasUnread).toBe(true);
    expect(rt.hasBackgroundActivity).toBe(false);

    // 打开悬浮球到 story 模式 → 立即清零
    rt.openOrb('story');
    expect(rt.unreadStoryCount).toBe(0);
    expect(rt.hasUnread).toBe(false);

    // 再次后台完成并从弹窗查看 → 立即清零
    rt.closeOrb();
    rt.recordStoryUnreadIfHidden();
    expect(rt.unreadStoryCount).toBe(1);
    rt.openStoryModal(sampleWords.slice(0, 5));
    expect(rt.unreadStoryCount).toBe(0);
    expect(rt.hasUnread).toBe(false);
  });
});
