import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { wordById } from '@/utils/wordLookup';
import type { WordItem } from '@/utils/quiz';
import { containsBase64Image } from '@/utils/chatContracts';
import {
  DEFAULT_EXAM_CUSTOM_CONFIG,
  EXAM_PLUGINS,
  sanitizeWritingChartSpec,
  type WritingChartType
} from '@/utils/examStudio';
import {
  buildTranslationGradePrompt,
  buildTranslationPrompt,
  enrichVocabUpgradesWithLexicon,
  parseSubjectiveGradeJson,
  parseTranslationJson
} from '@/utils/examPlugins/translation';
import {
  buildWritingGradePrompt,
  buildWritingPrompt,
  collectLearnedVocabSample,
  parseWritingJson
} from '@/utils/examPlugins/writing';

const bucket = new Map<string, unknown>();
vi.stubGlobal('uni', {
  getStorageSync: (key: string) => (bucket.has(key) ? bucket.get(key) : ''),
  setStorageSync: (key: string, value: unknown) => void bucket.set(key, value),
  removeStorageSync: (key: string) => void bucket.delete(key)
});

const streamChatMock = vi.fn();
vi.mock('@/utils/cloudStream', () => ({
  streamChat: (...args: unknown[]) => streamChatMock(...args),
  cancelCloudStream: vi.fn().mockResolvedValue(undefined)
}));

const {
  STORAGE_KEYS,
  exportBackup,
  getExamArchive,
  getFavoriteExamReports,
  importBackup
} = await import('@/utils/storage');
const {
  clearAllImages,
  getImageDataUrl,
  saveImage
} = await import('@/utils/imageStore');
const { useExamStore } = await import('@/stores/exam');
const { useLabStore } = await import('@/stores/lab');
const { useProgressStore } = await import('@/stores/progress');

const SAMPLE_WORDS = Array.from(wordById.values()).slice(0, 12);
const FIRST_WORD = SAMPLE_WORDS[0];
const SECOND_WORD = SAMPLE_WORDS[1];
const THIRD_WORD = SAMPLE_WORDS[2];
const FOURTH_WORD = SAMPLE_WORDS[3];

describe('考研英语二全题型注册表与英译汉 Part C', () => {
  it('EXAM_PLUGINS 全部 5 个题型均已开放', () => {
    expect(EXAM_PLUGINS).toHaveLength(5);
    expect(EXAM_PLUGINS.every((p) => p.available === true)).toBe(true);
    expect(EXAM_PLUGINS.map((p) => p.id)).toEqual([
      'reading_part_a',
      'new_type',
      'cloze',
      'translation',
      'writing'
    ]);
  });

  it('buildTranslationPrompt 包含 150 词规范、黑名单与候选错词', () => {
    const prompt = buildTranslationPrompt({
      config: { ...DEFAULT_EXAM_CUSTOM_CONFIG, topic: '人工智能伦理', style: '经济学人社评' },
      blacklist: { titles: ['Old Title'], topics: ['旧题材'] },
      embeddedWords: ['alleviate', 'scrutiny'],
      loreCard: { id: 'l1', keyword: '林然', summary: '算法审计研究员', source: 'manual', updatedAt: 1 }
    });
    expect(prompt).toContain('15 分');
    expect(prompt).toContain('140–165');
    expect(prompt).toContain('alleviate');
    expect(prompt).toContain('Old Title');
    expect(prompt).toContain('林然');
  });

  it('parseTranslationJson 强容错去围栏、前后寒暄与尾逗号', () => {
    const raw = [
      '好的，这是为您命制的英译汉试题：',
      '```json',
      '{',
      '  "title": "Algorithmic Accountability in Transit",',
      '  "topic": "人工智能伦理",',
      '  "directions": "Directions: Translate the following text into Chinese.",',
      '  "sourceParagraph": "Public agencies increasingly rely on predictive models to allocate buses across crowded districts, yet efficiency gains often conceal uneven service.",',
      '  "referenceTranslation": "公共机构日益依赖预测模型在拥挤街区调配公交，但效率提升往往掩盖了服务不均。",',
      '  "keyPoints": ["allocate 译为调配", "conceal 译为掩盖",],',
      '  "embeddedWords": ["allocate", "conceal",],',
      '}',
      '```',
      '祝您备考顺利！'
    ].join('\n');

    const record = parseTranslationJson(raw, { createdAt: 1000 });
    expect(record.examType).toBe('translation');
    expect(record.questions).toEqual([]);
    expect(record.paragraphs).toHaveLength(1);
    expect(record.translations[0]).toContain('公共机构');
    expect(record.translationSpec?.sourceParagraph).toContain('predictive models');
    expect(record.translationSpec?.keyPoints).toHaveLength(2);
    expect(record.embeddedWords).toEqual(['allocate', 'conceal']);
    expect(record.wordCount).toBeGreaterThan(15);
  });

  it('parseTranslationJson 缺少 sourceParagraph 时抛错', () => {
    expect(() => parseTranslationJson('{"title":"Empty"}')).toThrow(/sourceParagraph/);
  });
});

describe('写作（应用文小作文 Part A + 图表大作文 Part B）与图表清洗', () => {
  it('buildWritingPrompt 区分小作文 10 分与大作文 15 分并包含指定图表类型', () => {
    const smallPrompt = buildWritingPrompt({
      config: { ...DEFAULT_EXAM_CUSTOM_CONFIG, writingPart: 'small', writingGenre: '推荐信' }
    });
    expect(smallPrompt).toContain('10 分');
    expect(smallPrompt).toContain('推荐信');
    expect(smallPrompt).toContain('"part": "small"');

    const bigPiePrompt = buildWritingPrompt({
      config: { ...DEFAULT_EXAM_CUSTOM_CONFIG, writingPart: 'big', chartType: 'pie' }
    });
    expect(bigPiePrompt).toContain('15 分');
    expect(bigPiePrompt).toContain('饼图');
    expect(bigPiePrompt).toContain('"type": "pie"');
  });

  it('parseWritingJson 支持小作文及 bar / line / pie / table 四种图表大作文', () => {
    const smallRaw = JSON.stringify({
      title: '图书馆开放时间建议信',
      topic: '校园服务',
      part: 'small',
      genre: '建议信',
      directions: 'Write an email to the university librarian suggesting extended study hours.',
      requirements: ['说明写信目的', '提出两条具体建议', '表达感谢'],
      wordLimit: { min: 100, max: 120 },
      sampleOutline: ['首段寒暄', '中段建议', '末段致谢']
    });
    const smallRec = parseWritingJson(smallRaw);
    expect(smallRec.examType).toBe('writing');
    expect(smallRec.writingSpec?.part).toBe('small');
    expect(smallRec.writingSpec?.genre).toBe('建议信');
    expect(smallRec.writingSpec?.wordLimit).toEqual({ min: 100, max: 120 });
    expect(smallRec.writingSpec?.chart).toBeUndefined();

    const chartTypes: WritingChartType[] = ['bar', 'line', 'pie', 'table'];
    for (const type of chartTypes) {
      const bigRaw = JSON.stringify({
        title: `2021–2024 调研 (${type})`,
        topic: '数字阅读',
        part: 'big',
        directions: 'Write an essay based on the chart below.',
        requirements: ['描述图表', '分析原因', '给出评论'],
        chart: {
          type,
          title: `大学生阅读偏好 (${type})`,
          unit: '%',
          labels: ['纸质书', '电子书', '有声书', '微阅读'],
          datasets: [{ label: '2024', data: [30, 35, 20, 15] }]
        }
      });
      const rec = parseWritingJson(bigRaw);
      expect(rec.writingSpec?.part).toBe('big');
      expect(rec.writingSpec?.chart?.type).toBe(type);
      expect(rec.writingSpec?.chart?.categories).toEqual(['纸质书', '电子书', '有声书', '微阅读']);
      expect(rec.writingSpec?.chart?.series[0].values).toEqual([30, 35, 20, 15]);
    }
  });

  it('大作文缺少合法 chart 数据时抛出清晰错误', () => {
    expect(() => parseWritingJson(JSON.stringify({
      part: 'big',
      directions: 'Write an essay based on the chart.'
    }))).toThrow(/chart/);
  });

  it('sanitizeWritingChartSpec 对齐缺失值、过滤非法颜色并剔除空图表', () => {
    expect(sanitizeWritingChartSpec({ title: 'No data', categories: [], series: [] })).toBeUndefined();
    const clean = sanitizeWritingChartSpec({
      type: 'bar',
      title: '某校就业去向',
      categories: ['升学', '就业', '创业'],
      series: [{ name: '比例', values: [42, 50], color: 'javascript:alert(1)' }]
    });
    expect(clean?.series[0].values).toEqual([42, 50, 0]);
    expect(clean?.series[0].color).toBeUndefined();
  });
});

describe('手写转录、精批报告解析与 2192 词库 Unit·Lesson 精准回填', () => {
  it('collectLearnedVocabSample 按 mastered > known > favorite > learning 顺序抽取并去重', () => {
    const sample = collectLearnedVocabSample({
      progress: {
        [String(FIRST_WORD.id)]: { wordId: FIRST_WORD.id, ef: 2.5, interval: 10, repetitions: 3, dueDate: 0, status: 'mastered', lapses: 0, lastQuality: 5 },
        [String(FOURTH_WORD.id)]: { wordId: FOURTH_WORD.id, ef: 2.3, interval: 1, repetitions: 1, dueDate: 0, status: 'learning', lapses: 0, lastQuality: 3 }
      },
      knownWords: { [String(SECOND_WORD.id)]: 2000 },
      wordFavorites: { [String(THIRD_WORD.id)]: { addedAt: 3000 }, [String(FIRST_WORD.id)]: { addedAt: 4000 } }
    }, 10);

    expect(sample.map((s) => s.id)).toEqual([
      FIRST_WORD.id,
      SECOND_WORD.id,
      THIRD_WORD.id,
      FOURTH_WORD.id
    ]);
    expect(sample[0].unit).toBe(FIRST_WORD.unit);
    expect(sample[0].lesson).toBe(FIRST_WORD.lesson);
  });

  it('enrichVocabUpgradesWithLexicon 用 2192 词库覆盖错误坐标并剥离词库外幻觉坐标', () => {
    const result = enrichVocabUpgradesWithLexicon([
      {
        original: 'give up',
        upgraded: FIRST_WORD.word,
        wordId: 999999,
        unit: 99,
        lesson: 99,
        reason: '替换为真题核心词'
      },
      {
        original: 'weird phrase',
        upgraded: 'nonexistentxyzword',
        wordId: 888,
        unit: 7,
        lesson: 25,
        reason: '词库外表达不可保留编造坐标'
      }
    ]);

    expect(result).toHaveLength(2);
    expect(result[0].wordId).toBe(FIRST_WORD.id);
    expect(result[0].unit).toBe(FIRST_WORD.unit);
    expect(result[0].lesson).toBe(FIRST_WORD.lesson);
    expect(result[0].meaning).toContain(FIRST_WORD.meaning);

    expect(result[1].wordId).toBeUndefined();
    expect(result[1].unit).toBeUndefined();
    expect(result[1].lesson).toBeUndefined();
  });

  it('parseSubjectiveGradeJson 解析手写转录稿、档位分数、红笔批改并自动回填 2192 坐标', () => {
    const raw = [
      '```json',
      '{',
      '  "score": 12.5,',
      '  "maxScore": 15,',
      '  "bandLabel": "第二档 10–12 分",',
      '  "transcript": "As is clearly illustrated in the bar chart, digital reading has grown steadily.",',
      '  "overallComment": "结构完整，数据准确，词汇有提升空间。",',
      '  "dimensions": {',
      '    "content": "数据提炼完整",',
      '    "structure": "三段式清晰",',
      '    "grammar": "偶有冠词小错",',
      '    "vocabulary": "可将普通动词替换为已背核心词"',
      '  },',
      '  "corrections": [',
      '    { "original": "More and more people uses phone.", "issue": "主谓不一致", "improved": "An increasing number of people rely on smartphones.", "category": "grammar" }',
      '  ],',
      '  "vocabUpgrades": [',
      `    { "original": "leave behind", "upgraded": "${FIRST_WORD.word}", "unit": 88, "lesson": 88, "reason": "更符合学术语域", "example": "We should not ${FIRST_WORD.word} deep reading." }`,
      '  ],',
      '  "referenceModel": "As is vividly depicted in the chart..."',
      '}',
      '```'
    ].join('\n');

    const report = parseSubjectiveGradeJson(raw, { maxScore: 15, isHandwritten: true });
    expect(report.score).toBe(12.5);
    expect(report.maxScore).toBe(15);
    expect(report.isHandwritten).toBe(true);
    expect(report.transcript).toContain('bar chart');
    expect(report.corrections).toHaveLength(1);
    expect(report.vocabUpgrades[0].wordId).toBe(FIRST_WORD.id);
    expect(report.vocabUpgrades[0].unit).toBe(FIRST_WORD.unit);
    expect(report.vocabUpgrades[0].lesson).toBe(FIRST_WORD.lesson);
  });

  it('buildTranslationGradePrompt 与 buildWritingGradePrompt 在手写模式要求透明输出 transcript', () => {
    const transPassage = parseTranslationJson(JSON.stringify({
      title: 'Test Translation',
      sourceParagraph: 'Technology transforms modern workplaces rapidly.',
      referenceTranslation: '技术正迅速重塑现代职场。'
    }));
    const tPrompt = buildTranslationGradePrompt({
      passage: transPassage,
      userDraft: '',
      isHandwritten: true,
      learnedWordsSample: [{ id: FIRST_WORD.id, word: FIRST_WORD.word, meaning: FIRST_WORD.meaning, unit: FIRST_WORD.unit, lesson: FIRST_WORD.lesson || 1 }]
    });
    expect(tPrompt).toContain('transcript');
    expect(tPrompt).toContain(FIRST_WORD.word);

    const writingPassage = parseWritingJson(JSON.stringify({
      title: 'Test Essay',
      part: 'small',
      genre: '道歉信',
      directions: 'Write an apology letter.'
    }));
    const wPrompt = buildWritingGradePrompt({
      passage: writingPassage,
      userDraft: '',
      isHandwritten: true,
      learnedWordsSample: [{ id: FIRST_WORD.id, word: FIRST_WORD.word, meaning: FIRST_WORD.meaning, unit: FIRST_WORD.unit, lesson: FIRST_WORD.lesson || 1 }]
    });
    expect(wPrompt).toContain('transcript');
    expect(wPrompt).toContain('10 分');
    expect(wPrompt).toContain(FIRST_WORD.word);
  });
});

describe('Exam Store 手写拍照精批、收藏闭环与备份零 Base64 校验', () => {
  beforeEach(async () => {
    bucket.clear();
    streamChatMock.mockReset();
    await clearAllImages();
    setActivePinia(createPinia());
  });

  it('非识图模型拒绝手写拍照精批；识图就绪时内存加载图片送 streamChat，落盘存档与备份零 Base64', async () => {
    const exam = useExamStore();
    const lab = useLabStore();
    const progress = useProgressStore();
    exam.init();
    lab.init();
    progress.init();

    const passage = parseWritingJson(JSON.stringify({
      title: '2024 大学生消费趋势',
      part: 'big',
      directions: 'Write an essay based on the chart.',
      chart: {
        type: 'bar',
        title: '消费占比',
        unit: '%',
        categories: ['学习', '饮食', '社交'],
        series: [{ name: '占比', values: [35, 45, 20] }]
      }
    }));
    exam.addPassage(passage);

    // 存入内存/IDB 图片仓库，仅将轻量 ChatImageRef 绑定到 passage
    const fakeBase64 = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA==';
    const ref = await saveImage({
      dataUrl: fakeBase64,
      thumbDataUrl: fakeBase64,
      width: 800,
      height: 1000,
      mimeType: 'image/jpeg',
      label: '手写作文第1页'
    });
    exam.attachHandwritingImages(passage.id, [ref]);

    // 1. 默认未配置识图模型时拦截手写精批
    const blocked = await exam.gradeSubjectivePassage(passage.id, { useHandwriting: true });
    expect(blocked.ok).toBe(false);
    expect(streamChatMock).not.toHaveBeenCalled();

    // 2. 配置支持识图的云端模型（如 gemini-2.5-flash）
    lab.setNetwork(true);
    lab.saveCloudProfile({
      name: 'Gemini Vision',
      apiKey: 'sk-test-vision-key-123456',
      apiBase: 'https://generativelanguage.googleapis.com/v1beta/openai',
      model: 'gemini-2.5-flash',
      supportsVision: true
    });
    expect(lab.visionSupported).toBe(true);

    streamChatMock.mockResolvedValueOnce({
      ok: true,
      text: JSON.stringify({
        score: 13,
        maxScore: 15,
        bandLabel: '第一档 13–15 分',
        transcript: 'The bar chart illustrates college students spending habits.',
        overallComment: '立意清晰、语言自然。',
        dimensions: { content: '全面', structure: '紧凑', grammar: '准确', vocabulary: '地道' },
        corrections: [
          { original: 'students spending', issue: '所有格漏撇号', improved: "students' spending", category: 'grammar' }
        ],
        vocabUpgrades: [
          { original: 'show', upgraded: FIRST_WORD.word, reason: '升级表达', example: `We should ${FIRST_WORD.word} waste.` }
        ],
        referenceModel: 'As is clearly revealed in the bar chart, university students allocate most of their budget to food and study.'
      })
    });

    const res = await exam.gradeSubjectivePassage(passage.id, { useHandwriting: true });
    expect(res.ok).toBe(true);
    expect(res.report?.score).toBe(13);
    expect(streamChatMock).toHaveBeenCalledTimes(1);
    const callOptions = streamChatMock.mock.calls[0][4] as { visionEnabled?: boolean; imageDataUrls?: Record<string, string> };
    expect(callOptions.visionEnabled).toBe(true);
    expect(callOptions.imageDataUrls?.[ref.imageId]).toBe(fakeBase64);

    // 验证持久化存档不含任何 Base64
    const storedArchive = getExamArchive();
    expect(containsBase64Image(storedArchive)).toBe(false);
    expect(storedArchive[0].handwritingImages?.[0].imageId).toBe(ref.imageId);
    expect(storedArchive[0].handwritingTranscript).toContain('bar chart');

    // 3. 收藏整篇精批与单句高分范句
    const updatedPassage = exam.archive.find((p) => p.id === passage.id)!;
    expect(exam.toggleFavoriteExamReport(updatedPassage)).toBe(true);
    expect(exam.isReportFavorited(passage.id)).toBe(true);
    expect(exam.addFavoriteExamSentence(updatedPassage, "students' spending")).toBe(true);
    expect(getFavoriteExamReports()[0].highlightSentences).toContain("students' spending");

    // 4. 备份导出与导入完整往返，且整份备份 JSON 严禁包含任何 Base64 图片
    const exportedJson = exportBackup();
    expect(containsBase64Image(exportedJson)).toBe(false);
    bucket.clear();
    importBackup(exportedJson);
    expect(getFavoriteExamReports()).toHaveLength(1);
    expect(getFavoriteExamReports()[0].score).toBe(13);
    expect(getExamArchive()[0].gradeReport?.score).toBe(13);

    // 5. 移除手写图会同步清理 IndexedDB / 内存仓库
    expect(await getImageDataUrl(ref.imageId)).toBe(fakeBase64);
    exam.removeHandwritingImage(passage.id, ref.imageId);
    expect(await getImageDataUrl(ref.imageId)).toBeNull();
    expect(bucket.get(STORAGE_KEYS.examArchive)).toBeDefined();
  });
});

describe('工程安全红线：绝对零 v-html / innerHTML', () => {
  it('WritingChartView.vue / exam.vue / FavoritesPanel.vue 不含 v-html 或 innerHTML', () => {
    const files = [
      'src/components/WritingChartView.vue',
      'src/pages/exam/exam.vue',
      'src/components/panels/FavoritesPanel.vue'
    ];
    for (const rel of files) {
      const content = readFileSync(resolve(process.cwd(), rel), 'utf8');
      expect(content).not.toMatch(/\bv-html\s*=/i);
      expect(content).not.toMatch(/\.innerHTML\b/i);
    }
  });
});
