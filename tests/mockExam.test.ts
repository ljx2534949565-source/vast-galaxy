import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { BUILTIN_MOCK_PAPERS, getDefaultBuiltinMockPaper } from '@/data/mockExamPapers';
import { useExamStore } from '@/stores/exam';
import { useMockExamStore } from '@/stores/mockExam';
import { useSyntaxStore } from '@/stores/syntax';
import { useAiRuntimeStore } from '@/stores/aiRuntime';
import type { ReadingPassageRecord } from '@/utils/examStudio';
import {
  MOCK_SECTIONS,
  MOCK_TOTAL_SECONDS,
  assembleSmartMockPaper,
  diagnoseExamPace,
  gradeMockObjective,
  inspectWorkshopCoverage,
  parseMockExamPaperJson
} from '@/utils/mockExam';
import {
  MOCK_EXAM_STORAGE_KEYS,
  STORAGE_KEYS,
  SYNTAX_STORAGE_KEYS,
  exportBackup,
  getCustomMockPapers,
  getMockExamDraft,
  getMockExamRecords,
  importBackup,
  initStorage
} from '@/utils/storage';

function createMemoryStorage() {
  const map = new Map<string, unknown>();
  return {
    map,
    getStorageSync(key: string) {
      return map.has(key) ? JSON.parse(JSON.stringify(map.get(key))) : '';
    },
    setStorageSync(key: string, value: unknown) {
      map.set(key, JSON.parse(JSON.stringify(value)));
    },
    removeStorageSync(key: string) {
      map.delete(key);
    },
    getSystemInfoSync() {
      return { theme: 'light' };
    },
    clear() {
      map.clear();
    }
  };
}

describe('v6.6: 180 分钟整卷计时模考与套卷管理全链路', () => {
  const mem = createMemoryStorage();

  beforeEach(() => {
    mem.clear();
    vi.stubGlobal('uni', mem);
    setActivePinia(createPinia());
    initStorage();
  });

  it('内置标准全真卷严格符合考研英语二 100 分制完整结构', () => {
    expect(BUILTIN_MOCK_PAPERS.length).toBeGreaterThanOrEqual(1);
    const paper = getDefaultBuiltinMockPaper();

    // 完形 20 题 × 0.5 = 10 分，且正文包含 [1]..[20]
    expect(paper.cloze.questions).toHaveLength(20);
    const clozeFull = paper.cloze.paragraphs.join(' ');
    for (let i = 1; i <= 20; i += 1) {
      expect(clozeFull).toContain(`[${i}]`);
    }
    expect(paper.cloze.questions.every((q) => q.options.length === 4 && q.answer >= 0 && q.answer <= 3)).toBe(true);

    // 阅读 A 4 篇 × 5 题 × 2 = 40 分
    expect(paper.readingA).toHaveLength(4);
    const totalReadingA = paper.readingA.reduce((acc, p) => acc + p.questions.length, 0);
    expect(totalReadingA).toBe(20);
    for (const passage of paper.readingA) {
      expect(passage.paragraphs.length).toBeGreaterThanOrEqual(4);
      expect(passage.questions).toHaveLength(5);
      expect(passage.questions.every((q) => q.options.length === 4 && q.answer >= 0 && q.answer <= 3)).toBe(true);
    }

    // 新题型 A-G 7 选 5 × 2 = 10 分
    expect(paper.newType.optionBank).toHaveLength(7);
    expect(paper.newType.questions).toHaveLength(5);
    expect(paper.newType.questions.every((q) => q.answer >= 0 && q.answer <= 6)).toBe(true);

    // 翻译 15 分 + 小作文 10 分 + 图表大作文 15 分
    expect(paper.translation.sourceParagraph.split(/\s+/).length).toBeGreaterThanOrEqual(120);
    expect(paper.translation.referenceTranslation.length).toBeGreaterThan(80);
    expect(paper.writingSmall.directions.length).toBeGreaterThan(40);
    expect(paper.writingSmall.referenceEssay.length).toBeGreaterThan(100);
    expect(paper.writingBig.directions.length).toBeGreaterThan(40);
    expect(paper.writingBig.chart).toBeTruthy();
    expect(paper.writingBig.chart?.categories.length).toBeGreaterThanOrEqual(3);
    expect(paper.writingBig.referenceEssay.length).toBeGreaterThan(150);

    // 6 大板块满分之和 = 100 分，建议时间之和 + 5m 机动 = 180 分钟
    const maxSum = MOCK_SECTIONS.reduce((acc, s) => acc + s.maxScore, 0);
    const recMinSum = MOCK_SECTIONS.reduce((acc, s) => acc + s.recommendedMinutes, 0);
    expect(maxSum).toBe(100);
    expect(recMinSum + 5).toBe(180);
  });

  it('客观题 60 分精准秒判：全对得 60 分、部分正确精准按 0.5/2 分核算', () => {
    const paper = getDefaultBuiltinMockPaper();
    const allCorrect: Record<string, number> = {};
    for (const q of paper.cloze.questions) allCorrect[q.id] = q.answer;
    for (const p of paper.readingA) {
      for (const q of p.questions) allCorrect[q.id] = q.answer;
    }
    for (const q of paper.newType.questions) allCorrect[q.id] = q.answer;

    const perfect = gradeMockObjective(paper, allCorrect);
    expect(perfect.clozeScore).toBe(10);
    expect(perfect.readingAScore).toBe(40);
    expect(perfect.newTypeScore).toBe(10);
    expect(perfect.objectiveScore).toBe(60);
    expect(perfect.wrongQuestionIds).toEqual([]);

    // 故意改错 3 道完形（-1.5）、2 道阅读A（-4）、1 道新题型（-2）
    const partial = { ...allCorrect };
    partial[paper.cloze.questions[0].id] = (paper.cloze.questions[0].answer + 1) % 4;
    partial[paper.cloze.questions[1].id] = (paper.cloze.questions[1].answer + 1) % 4;
    delete partial[paper.cloze.questions[2].id];
    partial[paper.readingA[0].questions[0].id] = (paper.readingA[0].questions[0].answer + 1) % 4;
    partial[paper.readingA[2].questions[3].id] = (paper.readingA[2].questions[3].answer + 1) % 4;
    partial[paper.newType.questions[4].id] = (paper.newType.questions[4].answer + 1) % 7;

    const res = gradeMockObjective(paper, partial);
    expect(res.clozeScore).toBe(8.5);
    expect(res.readingAScore).toBe(36);
    expect(res.newTypeScore).toBe(8);
    expect(res.objectiveScore).toBe(52.5);
    expect(res.wrongQuestionIds).toHaveLength(6);
  });

  it('自由做题顺序、分题型自动计秒、严格模式禁暂停与断点续考落盘恢复', () => {
    const store = useMockExamStore();
    store.init();
    const paper = getDefaultBuiltinMockPaper();

    const draft = store.startNewExam(paper.id, 'strict');
    expect(draft).not.toBeNull();
    expect(draft?.remainingSeconds).toBe(MOCK_TOTAL_SECONDS);

    // 考生先写大作文（自由切题），耗时 600 秒
    store.setActiveSection('writingBig');
    store.updateSubjectiveDraft('writingBig', 'As is shown in the bar chart, outdoor leisure surged.');
    store.tickTimer(600, { persist: true });

    // 严格模式禁止暂停
    store.setPaused(true);
    expect(store.draft?.paused).toBe(false);

    // 再切到阅读 A Text 2，答一题、插旗、高亮，耗时 420 秒
    store.setActiveSection('readingA', 1);
    const q = paper.readingA[1].questions[0];
    store.setObjectiveAnswer(q.id, q.answer);
    store.toggleFlag(q.id);
    store.toggleHighlight('readingA:1:p0:s0');
    store.tickTimer(420, { persist: true });

    // 模拟 App 重启：重建 Pinia 并重新初始化 store
    setActivePinia(createPinia());
    const reloaded = useMockExamStore();
    reloaded.init();

    expect(reloaded.draft).not.toBeNull();
    expect(reloaded.draft?.remainingSeconds).toBe(MOCK_TOTAL_SECONDS - 1020);
    expect(reloaded.draft?.sectionSeconds.writingBig).toBe(600);
    expect(reloaded.draft?.sectionSeconds.readingA).toBe(420);
    expect(reloaded.draft?.sectionSeconds.cloze).toBe(0);
    expect(reloaded.draft?.activeSection).toBe('readingA');
    expect(reloaded.draft?.activeReadingIndex).toBe(1);
    expect(reloaded.draft?.objectiveAnswers[q.id]).toBe(q.answer);
    expect(reloaded.draft?.flaggedIds).toContain(q.id);
    expect(reloaded.draft?.highlights).toContain('readingA:1:p0:s0');
    expect(reloaded.draft?.subjectiveDrafts.writingBig).toContain('outdoor leisure');
  });

  it('交卷秒判、手动自评合计总分、耗时基准诊断与一键错题本同步闭环', () => {
    const mockStore = useMockExamStore();
    const examStore = useExamStore();
    mockStore.init();
    examStore.init();
    const paper = getDefaultBuiltinMockPaper();

    mockStore.startNewExam(paper.id, 'practice');
    // 练习模式支持暂停
    mockStore.setPaused(true);
    expect(mockStore.draft?.paused).toBe(true);
    mockStore.setPaused(false);

    // 完形超时严重（25m vs 15m）
    mockStore.setActiveSection('cloze');
    mockStore.tickTimer(25 * 60, { persist: true });
    // 阅读 A 正常（68m vs 70m），答对前 15 题、答错第 16 题
    mockStore.setActiveSection('readingA', 0);
    mockStore.tickTimer(68 * 60, { persist: true });
    const flatReading = paper.readingA.flatMap((p) => p.questions);
    flatReading.slice(0, 15).forEach((q) => mockStore.setObjectiveAnswer(q.id, q.answer));
    mockStore.setObjectiveAnswer(flatReading[15].id, (flatReading[15].answer + 1) % 4);

    // 新题型偏快（5m vs 15m）且答错多题
    mockStore.setActiveSection('newType');
    mockStore.tickTimer(5 * 60, { persist: true });
    mockStore.setObjectiveAnswer(paper.newType.questions[0].id, paper.newType.questions[0].answer);

    // 交卷
    const attempt = mockStore.submitCurrentDraft();
    expect(attempt).not.toBeNull();
    expect(mockStore.draft).toBeNull();
    expect(attempt!.readingAScore).toBe(30);
    expect(attempt!.newTypeScore).toBe(2);
    expect(attempt!.objectiveScore).toBe(32);
    expect(attempt!.subjectiveFullyGraded).toBe(false);

    // 耗时节奏诊断精准识别严重超时与偏快需防粗心
    const pace = diagnoseExamPace(attempt!);
    const clozePace = pace.items.find((i) => i.sectionId === 'cloze');
    const readingPace = pace.items.find((i) => i.sectionId === 'readingA');
    const newTypePace = pace.items.find((i) => i.sectionId === 'newType');
    expect(clozePace?.status).toBe('overtime_severe');
    expect(readingPace?.status).toBe('balanced');
    expect(newTypePace?.status).toBe('fast_risk');

    // 离线自评 3 项主观题，总分动态累加至 100 分制
    mockStore.saveManualSubjectiveScore(attempt!.id, 'translation', 11.5, '长难句通顺');
    mockStore.saveManualSubjectiveScore(attempt!.id, 'writingSmall', 8, '要点齐全');
    const finalAtt = mockStore.saveManualSubjectiveScore(attempt!.id, 'writingBig', 12, '图表数据准确');
    expect(finalAtt?.subjectiveFullyGraded).toBe(true);
    expect(finalAtt?.totalScore).toBe(32 + 11.5 + 8 + 12);

    // 一键同步客观错题到现有错题本体系（幂等不重复）
    const sync1 = mockStore.syncWrongQuestionsToMistakeBook(attempt!.id);
    expect(sync1.syncedCount).toBe(attempt!.wrongQuestionIds.length);
    expect(examStore.wrongQuestions.length).toBe(attempt!.wrongQuestionIds.length);
    const archiveLenAfter1 = examStore.archive.length;

    const sync2 = mockStore.syncWrongQuestionsToMistakeBook(attempt!.id);
    expect(sync2.syncedCount).toBe(attempt!.wrongQuestionIds.length);
    expect(examStore.archive.length).toBe(archiveLenAfter1);
  });

  it('智能拼卷复用真题工坊数据并用内置高质量题补齐缺口', () => {
    const fallback = getDefaultBuiltinMockPaper();
    const customReading: ReadingPassageRecord = {
      id: 'ws_read_1',
      examType: 'reading_part_a',
      createdAt: 1735700000000,
      title: 'Workshop Reading Passage Alpha',
      topic: 'AI Ethics',
      structure: '对比评述',
      wordCount: 380,
      paragraphs: ['Para 1.', 'Para 2.', 'Para 3.', 'Para 4.'],
      translations: ['段1', '段2', '段3', '段4'],
      questions: Array.from({ length: 5 }, (_, idx) => ({
        id: `wq_${idx}`,
        index: idx,
        type: 'detail',
        stem: `Question ${idx + 1}?`,
        options: ['Opt A', 'Opt B', 'Opt C', 'Opt D'],
        answer: idx % 4,
        evidenceParagraph: 0,
        evidenceSentence: 'Para 1.',
        explanation: '解析说明'
      })),
      embeddedWords: [],
      userAnswers: [null, null, null, null, null],
      submitted: false,
      score: 0,
      favorite: false,
      favoriteQuestionIds: [],
      wrongQuestionIds: []
    };
    const customTrans: ReadingPassageRecord = {
      id: 'ws_trans_1',
      examType: 'translation',
      createdAt: 1735700000001,
      title: 'Workshop Translation Beta',
      topic: '科技与文化',
      structure: '英译汉',
      wordCount: 150,
      paragraphs: ['Sample translation English paragraph from workshop.'],
      translations: ['来自真题工坊的参考译文。'],
      questions: [],
      embeddedWords: [],
      translationSpec: {
        directions: 'Translate into Chinese.',
        sourceParagraph: 'Sample translation English paragraph from workshop.',
        referenceTranslation: '来自真题工坊的参考译文。',
        keyPoints: ['要点1']
      },
      userAnswers: [],
      submitted: false,
      score: 0,
      favorite: false,
      favoriteQuestionIds: [],
      wrongQuestionIds: []
    };

    const coverage = inspectWorkshopCoverage([customReading, customTrans]);
    expect(coverage.readingACount).toBe(1);
    expect(coverage.translationCount).toBe(1);
    expect(coverage.reusableSlots).toBe(2);

    const assembled = assembleSmartMockPaper([customReading, customTrans], fallback, { rng: () => 0 });
    expect(assembled.source).toBe('assembled');
    expect(assembled.assemblyMeta?.fromWorkshopCount).toBe(2);
    expect(assembled.assemblyMeta?.fromBuiltinCount).toBe(7);
    expect(assembled.readingA[0].title).toBe('Workshop Reading Passage Alpha');
    expect(assembled.readingA[1].title).toBe(fallback.readingA[1].title);
    expect(assembled.translation.title).toBe('Workshop Translation Beta');
    expect(assembled.cloze.questions).toHaveLength(20);
  });

  it('自定义 JSON 套卷解析器支持完整导入、字母答案映射与错误拦截', () => {
    const builtin = getDefaultBuiltinMockPaper();
    const rawObj = {
      ...builtin,
      id: '2024_real',
      title: '2024年考研英语（二）真题导入测试卷',
      yearLabel: '2024真题',
      cloze: {
        ...builtin.cloze,
        questions: builtin.cloze.questions.map((q) => ({ ...q, answer: ['A', 'B', 'C', 'D'][q.answer] }))
      }
    };
    const fenced = `\`\`\`json\n${JSON.stringify(rawObj)}\n\`\`\``;
    const imported = parseMockExamPaperJson(fenced);
    expect(imported.source).toBe('custom');
    expect(imported.title).toBe('2024年考研英语（二）真题导入测试卷');
    expect(imported.cloze.questions[0].answer).toBe(builtin.cloze.questions[0].answer);
    expect(imported.readingA).toHaveLength(4);

    // 缺少完形 20 题时应抛出清晰校验错误
    expect(() =>
      parseMockExamPaperJson(JSON.stringify({ title: '坏卷', cloze: { paragraphs: ['x'], questions: [] } }))
    ).toThrow(/20/);
  });

  it('独立存储键零污染 + 全量备份导出导入往返 + v6.5 旧备份向后兼容平滑初始化', () => {
    // 独立命名空间与既有 24 键、v6.5 句法键零冲突
    const existingKeys = new Set<string>([
      ...Object.values(STORAGE_KEYS),
      ...Object.values(SYNTAX_STORAGE_KEYS)
    ]);
    for (const k of Object.values(MOCK_EXAM_STORAGE_KEYS)) {
      expect(existingKeys.has(k)).toBe(false);
    }

    const store = useMockExamStore();
    store.init();
    const assembled = store.createSmartAssembledPaper('备份验证拼卷');
    store.startNewExam(assembled.id, 'strict');
    store.tickTimer(120, { persist: true });
    const attempt = store.submitCurrentDraft();
    expect(attempt).not.toBeNull();
    // 再开一份未交卷草稿一起测试往返
    store.startNewExam(getDefaultBuiltinMockPaper().id, 'practice');
    store.tickTimer(45, { persist: true });

    const exportedJson = exportBackup();
    const parsedExport = JSON.parse(exportedJson);
    expect(parsedExport.data.mockExamRecords).toHaveLength(1);
    expect(parsedExport.data.mockExamCustomPapers).toHaveLength(1);
    expect(parsedExport.data.mockExamDraft?.remainingSeconds).toBe(MOCK_TOTAL_SECONDS - 45);

    // 清空存储后导入完整 v6.6 备份：记录、套卷与草稿 100% 恢复
    mem.clear();
    initStorage();
    importBackup(exportedJson);
    expect(getMockExamRecords()).toHaveLength(1);
    expect(getCustomMockPapers()).toHaveLength(1);
    expect(getMockExamDraft()?.remainingSeconds).toBe(MOCK_TOTAL_SECONDS - 45);

    // 模拟导入 v6.5 及更早版本旧备份（不含 mockExam* 字段）：平滑初始化为空不报错
    const legacyV65Backup = JSON.parse(exportedJson);
    delete legacyV65Backup.data.mockExamRecords;
    delete legacyV65Backup.data.mockExamCustomPapers;
    delete legacyV65Backup.data.mockExamDraft;

    expect(() => importBackup(JSON.stringify(legacyV65Backup))).not.toThrow();
    expect(getMockExamRecords()).toEqual([]);
    expect(getCustomMockPapers()).toEqual([]);
    expect(getMockExamDraft()).toBeNull();
  });

  it('跨模块联动：严格模式屏蔽 AI 悬浮球 + 难句带入句法拆解室预填', () => {
    const aiRuntime = useAiRuntimeStore();
    expect(aiRuntime.orbVisibleToUser).toBe(true);
    aiRuntime.setStrictExamMuted(true);
    expect(aiRuntime.orbVisibleToUser).toBe(false);
    aiRuntime.setStrictExamMuted(false);
    expect(aiRuntime.orbVisibleToUser).toBe(true);

    const syntax = useSyntaxStore();
    syntax.init();
    syntax.queueAnalyzeSentence('Recognizing that haste often leaves visitors exhausted, curators promote slow looking.');
    expect(syntax.activeSection).toBe('analyze');
    expect(syntax.consumePendingAnalyzeSentence()).toContain('Recognizing that haste');
    expect(syntax.consumePendingAnalyzeSentence()).toBe('');
  });
});
