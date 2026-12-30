/**
 * 英语二真题工坊：题型插件注册表、数据结构、论证结构、避重黑名单与防淘汰存档清洗。
 */
import { sanitizeChatImageRefs, type ChatImageRef } from '@/utils/chatContracts';

export type ExamTypeId = 'reading_part_a' | 'new_type' | 'cloze' | 'translation' | 'writing';

export type WritingPart = 'small' | 'big';
export type WritingChartType = 'bar' | 'line' | 'pie' | 'table';

export const WRITING_GENRE_OPTIONS: readonly string[] = [
  '建议信',
  '道歉信',
  '推荐信',
  '邀请信',
  '感谢信',
  '咨询信',
  '投诉信',
  '活动通知',
  '招募告示',
  '电子邮件'
];

export const WRITING_CHART_OPTIONS: ReadonlyArray<{ id: WritingChartType; label: string }> = [
  { id: 'bar', label: '柱状图' },
  { id: 'line', label: '折线图' },
  { id: 'pie', label: '饼图' },
  { id: 'table', label: '对比表格' }
];

export interface ExamTypePlugin {
  id: ExamTypeId;
  label: string;
  shortLabel: string;
  badge: string;
  description: string;
  scorePerQuestion: number;
  questionCount: number;
  totalScore: number;
  practiceScoreLabel?: string;
  paperScoreNote?: string;
  available: boolean;
}

export const EXAM_PLUGINS: readonly ExamTypePlugin[] = [
  {
    id: 'reading_part_a',
    label: '阅读理解 Part A',
    shortLabel: '阅读',
    badge: '已开放',
    description: '对标英语二传统阅读：350–420 词、4–5 段、5 道四选一学术评述题。',
    scorePerQuestion: 2,
    questionCount: 5,
    totalScore: 10,
    practiceScoreLabel: '10分/篇',
    paperScoreNote: '单篇 10 分（英语二卷面 4 篇共 40 分）',
    available: true
  },
  {
    id: 'new_type',
    label: '阅读新题型 Part B',
    shortLabel: '新题型',
    badge: '已开放',
    description: '多项对应与小标题匹配训练（5 题匹配 A–G 7 选项池，每题 2 分）。',
    scorePerQuestion: 2,
    questionCount: 5,
    totalScore: 10,
    practiceScoreLabel: '10分',
    paperScoreNote: '5 题 × 2 分 = 10 分',
    available: true
  },
  {
    id: 'cloze',
    label: '英语知识运用（完形）',
    shortLabel: '完形',
    badge: '已开放',
    description: '语篇衔接与词汇辨析专项（默认 10 空速刷 / 可选 20 空全真，满分 10 分）。',
    scorePerQuestion: 0.5,
    questionCount: 20,
    totalScore: 10,
    practiceScoreLabel: '10分',
    paperScoreNote: '20 空 × 0.5 分（速刷 10 空 × 1 分）共 10 分',
    available: true
  },
  {
    id: 'translation',
    label: '英译汉（Part C）',
    shortLabel: '翻译',
    badge: '已开放',
    description: '英语二 150 词外刊段落汉译（15 分）：支持键盘作答、手写拍照交卷与已背词库点拨。',
    scorePerQuestion: 15,
    questionCount: 1,
    totalScore: 15,
    practiceScoreLabel: '15分',
    paperScoreNote: '英译汉 Part C 共 15 分',
    available: true
  },
  {
    id: 'writing',
    label: '写作（小作文 / 大作文）',
    shortLabel: '写作',
    badge: '已开放',
    description: '应用文小作文（10 分）与 SVG 图表大作文（15 分）：支持手写拍照精批与已背词升级替换。',
    scorePerQuestion: 15,
    questionCount: 1,
    totalScore: 15,
    practiceScoreLabel: '10+15分',
    paperScoreNote: '小作文 10 分 + 图表大作文 15 分（共 25 分）',
    available: true
  }
];

export function getExamPlugin(id: ExamTypeId): ExamTypePlugin {
  return EXAM_PLUGINS.find((plugin) => plugin.id === id) ?? EXAM_PLUGINS[0];
}

export interface ExamCustomConfig {
  style: string;
  topic: string;
  worldview: string;
  protagonist: string;
  plot: string;
  embedMistakes: boolean;
  /** 标记来自「🎲 随机摇梗」的一次性临时设定，严禁自动联网或缓存入自定义角色卡库 */
  fromRandomRoll?: boolean;
  selectedLoreCardIds?: string[];
  clozeBlankCount?: 10 | 20;
  newTypeSubtype?: 'headings' | 'matching';
  writingPart?: WritingPart;
  writingGenre?: string;
  chartType?: WritingChartType;
}

export interface WritingChartSeries {
  name: string;
  values: number[];
  color?: string;
}

export interface WritingChartSpec {
  type: WritingChartType;
  title: string;
  subtitle?: string;
  unit?: string;
  categories: string[];
  series: WritingChartSeries[];
  footnotes?: string[];
}

export interface WritingPromptSpec {
  part: WritingPart;
  genre: string;
  directions: string;
  requirements: string[];
  wordLimit: { min: number; max: number };
  chart?: WritingChartSpec;
  sampleOutline?: string[];
}

export interface TranslationPromptSpec {
  directions: string;
  sourceParagraph: string;
  referenceTranslation: string;
  keyPoints?: string[];
}

export interface SentenceCorrectionItem {
  original: string;
  issue: string;
  improved: string;
  category?: 'grammar' | 'vocab' | 'logic' | 'style';
}

export interface VocabUpgradeItem {
  original: string;
  upgraded: string;
  wordId?: number;
  unit?: number;
  lesson?: number;
  meaning?: string;
  example?: string;
  reason?: string;
}

export interface SubjectiveDimensionScore {
  content?: string;
  structure?: string;
  grammar?: string;
  vocabulary?: string;
  accuracy?: string;
  fluency?: string;
}

export interface SubjectiveGradeReport {
  score: number;
  maxScore: number;
  bandLabel: string;
  overallComment: string;
  dimensions: SubjectiveDimensionScore;
  transcript?: string;
  isHandwritten?: boolean;
  corrections: SentenceCorrectionItem[];
  vocabUpgrades: VocabUpgradeItem[];
  referenceModel: string;
  gradedAt: number;
}

export interface FavoriteExamReportItem {
  id: string;
  passageId: string;
  examType: 'translation' | 'writing';
  writingPart?: WritingPart;
  title: string;
  score: number;
  maxScore: number;
  bandLabel: string;
  overallComment?: string;
  referenceModel: string;
  highlightSentences?: string[];
  vocabUpgrades?: VocabUpgradeItem[];
  createdAt: number;
  favoritedAt: number;
}

export interface ExamPreset {
  id: string;
  name: string;
  config: ExamCustomConfig;
  updatedAt: number;
}

export interface LoreCard {
  id: string;
  keyword: string;
  summary: string;
  source: 'web' | 'manual';
  updatedAt: number;
}

export interface WordFavoriteItem {
  addedAt: number;
  note?: string;
}

export type ReadingQuestionType =
  | 'detail'
  | 'vocab'
  | 'inference'
  | 'attitude'
  | 'main_idea'
  | 'cloze_vocab'
  | 'cloze_logic'
  | 'cloze_collocation'
  | 'new_headings'
  | 'new_matching';

export interface OptionBankItem {
  key: string;
  text: string;
  translation?: string;
}

export interface ReadingQuestion {
  id: string;
  index: number;
  type: ReadingQuestionType;
  stem: string;
  options: string[];
  questionTranslation?: string;
  optionTranslations?: string[];
  answer: number;
  evidenceParagraph: number;
  evidenceSentence: string;
  explanation: string;
}

export interface ReadingPassageRecord {
  id: string;
  examType: ExamTypeId;
  createdAt: number;
  title: string;
  topic: string;
  structure: string;
  wordCount: number;
  paragraphs: string[];
  translations: string[];
  questions: ReadingQuestion[];
  embeddedWords: string[];
  newTypeSubtype?: 'headings' | 'matching';
  optionBank?: OptionBankItem[];
  blankCount?: number;
  customConfig?: ExamCustomConfig;
  translationSpec?: TranslationPromptSpec;
  writingSpec?: WritingPromptSpec;
  /** 主观题作答正文（键盘作答或核对后的手写转录稿） */
  userDraft?: string;
  /** 手写拍照交卷的轻量图片引用（仅存 IndexedDB imageId，绝不含 Base64） */
  handwritingImages?: ChatImageRef[];
  /** 模型识别的手写稿转录正文，支持核对修改后重批 */
  handwritingTranscript?: string;
  /** 翻译/写作精批报告 */
  gradeReport?: SubjectiveGradeReport;
  userAnswers: Array<number | null>;
  submitted: boolean;
  submittedAt?: number;
  score: number;
  favorite: boolean;
  favoriteQuestionIds: string[];
  wrongQuestionIds: string[];
}

export interface ArgumentStructure {
  id: string;
  label: string;
  promptHint: string;
}

export const ARGUMENT_STRUCTURES: readonly ArgumentStructure[] = [
  {
    id: 'contrast_review',
    label: '对比评述',
    promptHint: '先呈现两种对立观点或政策路径，再通过数据/案例比较各自得失，末段给出冷静审慎的折中判断。'
  },
  {
    id: 'phenomenon_reversal',
    label: '现象反转',
    promptHint: '首段抛出现象与大众直觉，中段以新研究或现实反例推翻常识假设，末段揭示深层动因与启示。'
  },
  {
    id: 'culture_industry',
    label: '文化产业剖析',
    promptHint: '以某作品、平台或文化现象为切口，剖析商业模式、受众心理与制度约束，评估其长期价值。'
  },
  {
    id: 'empirical_synthesis',
    label: '实证综述',
    promptHint: '围绕一项核心议题串联两至三组研究发现，辩证分析方法局限与变量干扰，得出克制结论。'
  }
];

export const EXAM_ARCHIVE_LIMIT = 60;

export const STYLE_OPTIONS: readonly string[] = [
  '经济学人社评',
  '大西洋月刊深描',
  '连线科技观察',
  '职场案例复盘',
  '历史镜鉴叙事',
  '社会学田野观察',
  '轻幽默讽刺专栏',
  '文化产业剖析',
  '心理科普随笔',
  '政策辩论视角'
];

export const TOPIC_OPTIONS: readonly string[] = [
  '人工智能伦理',
  '平台与零工经济',
  '远程办公与职场倦怠',
  '青年心理与情绪消费',
  '高等教育与职业技能',
  '城市更新与微社区',
  '气候政策与绿色转型',
  '老龄化与银发经济',
  '注意力经济与短视频',
  '文化IP与独立音乐产业',
  '医疗科技与隐私边界',
  '食品供应链与消费主义',
  '算法推荐与信息茧房',
  '公共图书馆与第三空间'
];

export const DEFAULT_EXAM_CUSTOM_CONFIG: ExamCustomConfig = {
  style: STYLE_OPTIONS[0],
  topic: TOPIC_OPTIONS[0],
  worldview: '',
  protagonist: '',
  plot: '',
  embedMistakes: true
};

export const RANDOM_SCENARIO_SEEDS: readonly Omit<ExamCustomConfig, 'embedMistakes'>[] = [
  {
    style: '经济学人社评',
    topic: '人工智能伦理',
    worldview: '大都市公共交通调度与独立算法审计制度',
    protagonist: '公共政策研究员林然',
    plot: '市政公交引入预测式调度系统显著缓解早高峰拥堵，却因弱势社区班次被悄然削减而引发透明度听证'
  },
  {
    style: '文化产业剖析',
    topic: '文化IP与独立音乐产业',
    worldview: '东京下北泽 Livehouse 生态与流媒体分账改革',
    protagonist: '独立音乐厂牌运营人佐藤晴',
    plot: '一支靠线下演出积累口碑的少女乐队在短视频平台意外走红后，面临快餐化剪辑与完整专辑创作的商业拉锯'
  },
  {
    style: '连线科技观察',
    topic: '平台与零工经济',
    worldview: '即时配送平台的动态定价与骑手自治协作网',
    protagonist: '劳动经济学者陈舒',
    plot: '某城市试点由算法公开派单权重并引入最低时段保障，订单准时率未降反升，打破了平台原本的效率担忧'
  },
  {
    style: '职场案例复盘',
    topic: '远程办公与职场倦怠',
    worldview: '跨时区混合办公时代的初级员工培养体系',
    protagonist: '组织行为学者 Dr. Hayes',
    plot: '一项跨国企业追踪调查显示，完全远程实习扩大了地域招聘公平，却让新人失去了非正式观察与隐性技能习得机会'
  },
  {
    style: '大西洋月刊深描',
    topic: '城市更新与微社区',
    worldview: '老工业区滨水改造与气候韧性海绵公园',
    protagonist: '城市规划师沈岳',
    plot: '改造后的生态湿地在极端暴雨中成功承接内涝，但随之飙升的周边租金正将原住工人家庭挤出熟悉街区'
  },
  {
    style: '心理科普随笔',
    topic: '注意力经济与短视频',
    worldview: '当代“数字极简”风潮与低干扰硬件市场',
    protagonist: '行为经济学家 Maya Lin',
    plot: '越来越多年轻人购入极简墨水屏手机试图夺回专注力，科技厂商顺势将其包装为高溢价的身份消费品'
  },
  {
    style: '社会学田野观察',
    topic: '公共图书馆与第三空间',
    worldview: '商业化高密度街区中仅存的免费公共阅读室',
    protagonist: '社区图书馆馆长周明',
    plot: '当咖啡馆普遍限流插座并提高低消门槛时，社区图书馆悄然承担起自由职业者办公与老年防孤独的复合角色'
  },
  {
    style: '文化产业剖析',
    topic: '文化IP与独立音乐产业',
    worldview: '五人独立游戏工作室与玩家众筹共创模式',
    protagonist: '叙事设计师陆沉',
    plot: '一款像素风独立游戏因坚持免费更新赢得极高社区声誉，却在续作立项时遭遇核心玩家反对商业化的两难'
  },
  {
    style: '大西洋月刊深描',
    topic: '城市更新与微社区',
    worldview: '地铁站旁通宵营业的独立深夜书店与街坊文化',
    protagonist: '书店合伙人顾念',
    plot: '面对电商折扣与房租上涨，深夜书店通过举办冷门主题读书会与旧书置换扭亏为盈，却引发是否过度小众化的讨论'
  },
  {
    style: '轻幽默讽刺专栏',
    topic: '食品供应链与消费主义',
    worldview: '复古胶片冲印店与“慢生活”手工消费回潮',
    protagonist: '暗房技师老梁',
    plot: '原本濒临倒闭的胶片冲印铺因年轻群体追求“不修图的真实感”重获新生，但昂贵耗材反而让怀旧变成奢侈品'
  },
  {
    style: '政策辩论视角',
    topic: '高等教育与职业技能',
    worldview: '高校校园辩论社与生成式工具普及后的评估改革',
    protagonist: '大学通识课讲师 Prof. Carter',
    plot: '当论文查重难以分辨机器润色时，部分院系重启口头答辩与现场辩论考核，却引发内向学生评分公平性的争论'
  },
  {
    style: '经济学人社评',
    topic: '气候政策与绿色转型',
    worldview: '欧洲边境碳调节机制与中小企业绿色合规成本',
    protagonist: '贸易政策顾问安娜',
    plot: '碳关税倒逼大型制造企业加快绿电改造，却因繁琐的碳足迹核查流程让资金有限的小型出口商陷入合规困境'
  },
  {
    style: '社会学田野观察',
    topic: '老龄化与银发经济',
    worldview: '老龄化社区的“时间银行”互助养老试点',
    protagonist: '社工项目负责人许慧',
    plot: '低龄退休老人通过陪伴高龄独居邻居积攒志愿时长以兑换未来照护，但跨区迁徙时的信用折算难题制约了推广'
  },
  {
    style: '连线科技观察',
    topic: '医疗科技与隐私边界',
    worldview: '可穿戴睡眠监测设备与商业健康险动态定价',
    protagonist: '数字医疗法学者 Dr. Patel',
    plot: '保险公司以保费折扣鼓励用户共享手环心率与作息数据，隐私倡导者警告“自愿让渡”正在演变为隐性歧视'
  },
  {
    style: '心理科普随笔',
    topic: '青年心理与情绪消费',
    worldview: '都市“陪伴型”宠物咖啡馆与轻量化情绪解压服务',
    protagonist: '消费心理研究者唐悦',
    plot: '年轻人愿意为短时情绪抚慰支付溢价，但临床心理学家担忧标准化情绪消费难以替代深度现实人际支持'
  },
  {
    style: '政策辩论视角',
    topic: '算法推荐与信息茧房',
    worldview: '新闻聚合平台的“随机视角”推荐权重实验',
    protagonist: '媒介研究者苏航',
    plot: '平台尝试强制在信息流中插入对立观点文章以打破回音室，结果却意外激化了部分用户的抵触情绪与极化评论'
  },
  {
    style: '历史镜鉴叙事',
    topic: '高等教育与职业技能',
    worldview: '工业自动化浪潮下的学徒制复兴与技能重塑',
    protagonist: '经济史学者 Dr. Reid',
    plot: '对比十九世纪机械化与当下软件自动化，研究发现真正缓冲失业冲击的并非延长通识学制，而是模块化在职再培训'
  },
  {
    style: '职场案例复盘',
    topic: '远程办公与职场倦怠',
    worldview: '试行“每周四天工作制”的中型软件与设计公司',
    protagonist: '人力资源顾问宋哲',
    plot: '缩减工时初期员工满意度与专注产出双双攀升，但半年后压缩会议带来的高密度节奏开始引发新的隐性疲惫'
  },
  {
    style: '经济学人社评',
    topic: '食品供应链与消费主义',
    worldview: '超市“临期余粮盲盒”与餐饮减损激励机制',
    protagonist: '可持续商业分析师 Claire',
    plot: '打折盲盒应用有效减少了烘焙与熟食浪费，但部分商家为维持客流刻意多备货，反而偏离了源头减量的初衷'
  },
  {
    style: '连线科技观察',
    topic: '人工智能伦理',
    worldview: '智能家电的云端订阅锁与消费者“维修权”立法',
    protagonist: '消费者权益律师赵明远',
    plot: '家电厂商通过固件校验限制第三方零件更换并推行功能订阅，引发消费者围绕硬件所有权与电子垃圾的集体抗议'
  },
  {
    style: '历史镜鉴叙事',
    topic: '公共图书馆与第三空间',
    worldview: '百年市政公园的长椅设计与公共空间包容性演变',
    protagonist: '建筑史评论员梁夏',
    plot: '回顾城市公共设施从开放共享到防滞留“敌意设计”的变迁，探讨安全管理与城市温度之间究竟该如何划界'
  },
  {
    style: '大西洋月刊深描',
    topic: '老龄化与银发经济',
    worldview: '适老化改造的社区大学与跨代际合住公寓',
    protagonist: '人口学者林晓岚',
    plot: '欧洲多城推行大学生低租入住空巢老人家庭并提供日常协助的互助项目，运行三年后呈现出意想不到的代际沟通课题'
  },
  {
    style: '轻幽默讽刺专栏',
    topic: '注意力经济与短视频',
    worldview: '景点打卡文化与博物馆“十秒出片路线”热潮',
    protagonist: '艺术史策展人程默',
    plot: '传统博物馆为吸引年轻客群设立网红拍照点后客流暴涨，却发现多数访客在名画前停留不足八秒便匆匆离开'
  },
  {
    style: '社会学田野观察',
    topic: '平台与零工经济',
    worldview: '老城街区独立修鞋铺、裁缝店与本地生活点评体系',
    protagonist: '都市人类学博士生温宁',
    plot: '手艺娴熟的老铺因不擅长经营线上评分而在地图搜索中逐渐隐身，促使社区志愿者自发绘制线下口碑指南'
  },
  {
    style: '政策辩论视角',
    topic: '气候政策与绿色转型',
    worldview: '城市低排放通行区与老旧燃油车置换补贴争议',
    protagonist: '交通政策研究员韩川',
    plot: '中心城区划定低排放收费区后空气质量明显改善，但依赖旧车通勤的郊区蓝领认为补贴门槛未能覆盖真实换车成本'
  },
  {
    style: '心理科普随笔',
    topic: '青年心理与情绪消费',
    worldview: '城市天文爱好者协会与夜间“暗夜保护区”观星热',
    protagonist: '科普专栏作家叶舟',
    plot: '远离光污染的集体观星活动成为高压职场人的新解压方式，研究指出短暂的“敬畏体验”比被动刷屏更能恢复心理韧性'
  }
];

const RANDOM_SEED_KEYWORD_SET: ReadonlySet<string> = (() => {
  const set = new Set<string>();
  for (const seed of RANDOM_SCENARIO_SEEDS) {
    const p = seed.protagonist.trim().toLowerCase();
    const w = seed.worldview.trim().toLowerCase();
    if (p) set.add(p);
    if (w) set.add(w);
  }
  return set;
})();

/** 判断关键词是否属于内置随机摇梗种子（一次性临时题材，绝不写入自定义角色卡库） */
export function isRandomSeedKeyword(keyword: string): boolean {
  const clean = String(keyword ?? '').trim().toLowerCase();
  return clean.length > 0 && RANDOM_SEED_KEYWORD_SET.has(clean);
}

function cleanText(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function normalizeExamCustomConfig(value: unknown): ExamCustomConfig {
  if (!value || typeof value !== 'object') {
    return { ...DEFAULT_EXAM_CUSTOM_CONFIG };
  }
  const raw = value as Record<string, unknown>;
  const style = cleanText(raw.style, 40) || DEFAULT_EXAM_CUSTOM_CONFIG.style;
  const topic = cleanText(raw.topic, 40) || DEFAULT_EXAM_CUSTOM_CONFIG.topic;
  const clozeBlankCount: 10 | 20 | undefined = raw.clozeBlankCount === 10 || raw.clozeBlankCount === 20
    ? raw.clozeBlankCount
    : undefined;
  const newTypeSubtype: 'headings' | 'matching' | undefined =
    raw.newTypeSubtype === 'headings' || raw.newTypeSubtype === 'matching'
      ? raw.newTypeSubtype
      : undefined;
  const writingPart: WritingPart | undefined = raw.writingPart === 'small' || raw.writingPart === 'big'
    ? raw.writingPart
    : undefined;
  const writingGenre = cleanText(raw.writingGenre, 40);
  const chartType: WritingChartType | undefined =
    raw.chartType === 'bar' || raw.chartType === 'line' || raw.chartType === 'pie' || raw.chartType === 'table'
      ? raw.chartType
      : undefined;
  let selectedLoreCardIds: string[] | undefined;
  if (Array.isArray(raw.selectedLoreCardIds)) {
    const seenIds = new Set<string>();
    const ids: string[] = [];
    for (const entry of raw.selectedLoreCardIds) {
      const id = cleanText(entry, 80);
      if (!id || seenIds.has(id)) continue;
      seenIds.add(id);
      ids.push(id);
      if (ids.length >= 12) break;
    }
    if (ids.length > 0) {
      selectedLoreCardIds = ids;
    }
  }
  return {
    style,
    topic,
    worldview: cleanText(raw.worldview, 120),
    protagonist: cleanText(raw.protagonist, 60),
    plot: cleanText(raw.plot, 180),
    embedMistakes: typeof raw.embedMistakes === 'boolean' ? raw.embedMistakes : true,
    ...(raw.fromRandomRoll === true ? { fromRandomRoll: true } : {}),
    ...(selectedLoreCardIds ? { selectedLoreCardIds } : {}),
    ...(clozeBlankCount ? { clozeBlankCount } : {}),
    ...(newTypeSubtype ? { newTypeSubtype } : {}),
    ...(writingPart ? { writingPart } : {}),
    ...(writingGenre ? { writingGenre } : {}),
    ...(chartType ? { chartType } : {})
  };
}

export function scenarioSeedKey(
  seed: Pick<ExamCustomConfig, 'style' | 'topic' | 'worldview' | 'protagonist' | 'plot'>
): string {
  return `${seed.topic}::${seed.protagonist}::${seed.worldview}`;
}

export interface NextRandomScenarioResult {
  config: ExamCustomConfig;
  key: string;
  cycleReset: boolean;
}

/**
 * 洗牌去重随机抽样器：
 * - 优先从未在 recentKeys 中出现过的种子里随机抽取，确保一轮内绝不重复；
 * - 一轮抽完后自动开启新一轮（cycleReset = true），并避免与上一轮最后一条连续撞车。
 */
export function pickNextRandomScenario(
  recentKeys: readonly string[] = [],
  rng: () => number = Math.random
): NextRandomScenarioResult {
  const entries = RANDOM_SCENARIO_SEEDS.map((seed) => ({
    seed,
    key: scenarioSeedKey(seed)
  }));
  const seen = new Set(recentKeys.map((k) => String(k ?? '').trim()).filter(Boolean));
  let candidates = entries.filter((entry) => !seen.has(entry.key));
  let cycleReset = false;

  if (candidates.length === 0) {
    cycleReset = true;
    const lastKey = recentKeys.length > 0 ? String(recentKeys[recentKeys.length - 1] ?? '').trim() : '';
    candidates = lastKey && entries.length > 1
      ? entries.filter((entry) => entry.key !== lastKey)
      : [...entries];
  }

  // Fisher-Yates 洗牌候选队列后取首项，保证随机分布均匀
  const shuffled = [...candidates];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const raw = Number(rng());
    const normalized = Number.isFinite(raw) ? Math.min(0.999999, Math.max(0, raw)) : 0;
    const j = Math.floor(normalized * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  const picked = shuffled[0] ?? entries[0];
  return {
    config: {
      ...picked.seed,
      embedMistakes: true
    },
    key: picked.key,
    cycleReset
  };
}

export function pickRandomScenario(rng: () => number = Math.random): ExamCustomConfig {
  const raw = Number(rng());
  const normalized = Number.isFinite(raw) ? Math.min(0.999999, Math.max(0, raw)) : 0;
  const index = Math.floor(normalized * RANDOM_SCENARIO_SEEDS.length);
  const seed = RANDOM_SCENARIO_SEEDS[index] ?? RANDOM_SCENARIO_SEEDS[0];
  return {
    ...seed,
    embedMistakes: true
  };
}

export interface RecentBlacklist {
  titles: string[];
  topics: string[];
  structures: string[];
}

export function extractRecentBlacklist(
  archive: ReadingPassageRecord[],
  limit = 10
): RecentBlacklist {
  if (!Array.isArray(archive) || archive.length === 0 || limit <= 0) {
    return { titles: [], topics: [], structures: [] };
  }
  const sorted = [...archive].sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  const recent = sorted.slice(0, limit);
  const unique = (items: string[]) => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of items) {
      const cleaned = item.trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(cleaned);
    }
    return out;
  };
  return {
    titles: unique(recent.map((r) => String(r.title ?? ''))),
    topics: unique(recent.map((r) => String(r.topic ?? ''))),
    structures: unique(recent.map((r) => String(r.structure ?? '')))
  };
}

export function pickNextStructure(
  recentStructures: string[],
  rng: () => number = Math.random
): ArgumentStructure {
  const used = new Set(recentStructures.map((item) => item.trim().toLowerCase()).filter(Boolean));
  let candidates = ARGUMENT_STRUCTURES.filter(
    (s) => !used.has(s.id.toLowerCase()) && !used.has(s.label.toLowerCase())
  );
  if (candidates.length === 0) {
    const last = recentStructures[0]?.trim().toLowerCase() ?? '';
    candidates = last
      ? ARGUMENT_STRUCTURES.filter(
        (s) => s.id.toLowerCase() !== last && s.label.toLowerCase() !== last
      )
      : [...ARGUMENT_STRUCTURES];
  }
  if (candidates.length === 0) candidates = [...ARGUMENT_STRUCTURES];
  const raw = Number(rng());
  const normalized = Number.isFinite(raw) ? Math.min(0.999999, Math.max(0, raw)) : 0;
  return candidates[Math.floor(normalized * candidates.length)] ?? ARGUMENT_STRUCTURES[0];
}

export function findLoreCardByKeyword(
  cards: LoreCard[],
  ...queries: Array<string | undefined | null>
): LoreCard | null {
  if (!Array.isArray(cards) || cards.length === 0) return null;
  const normalizedQueries = queries
    .map((q) => (typeof q === 'string' ? q.trim().toLowerCase() : ''))
    .filter((q) => q.length >= 2);
  if (!normalizedQueries.length) return null;

  // 第一轮：精确匹配
  for (const query of normalizedQueries) {
    const exact = cards.find((card) => card.keyword.trim().toLowerCase() === query);
    if (exact) return exact;
  }
  // 第二轮：子串双向匹配
  for (const query of normalizedQueries) {
    const partial = cards.find((card) => {
      const key = card.keyword.trim().toLowerCase();
      return key.length >= 2 && (query.includes(key) || key.includes(query));
    });
    if (partial) return partial;
  }
  return null;
}

/**
 * 解析当前出题生效的设定卡列表：
 * 1. 先按 config.selectedLoreCardIds 顺序提取仍存活的设定卡；
 * 2. 再按 protagonist / worldview 自动匹配本地卡并去重补齐。
 */
export function resolveSelectedLoreCards(
  allCards: LoreCard[],
  config?: ExamCustomConfig
): LoreCard[] {
  if (!Array.isArray(allCards) || allCards.length === 0) return [];
  const byId = new Map<string, LoreCard>();
  for (const card of allCards) {
    if (!card || typeof card.id !== 'string') continue;
    const id = card.id.trim();
    if (!id || !card.keyword?.trim() || !card.summary?.trim()) continue;
    if (!byId.has(id)) byId.set(id, card);
  }

  const out: LoreCard[] = [];
  const seenIds = new Set<string>();
  const seenKeywords = new Set<string>();

  const pushCard = (card: LoreCard | null | undefined) => {
    if (!card) return;
    const id = card.id.trim();
    const kwKey = card.keyword.trim().toLowerCase();
    if (!id || !kwKey || seenIds.has(id) || seenKeywords.has(kwKey)) return;
    seenIds.add(id);
    seenKeywords.add(kwKey);
    out.push(card);
  };

  if (Array.isArray(config?.selectedLoreCardIds)) {
    for (const rawId of config.selectedLoreCardIds) {
      const id = typeof rawId === 'string' ? rawId.trim() : '';
      if (!id) continue;
      pushCard(byId.get(id));
    }
  }

  const autoQueries = [config?.protagonist, config?.worldview]
    .map((q) => (typeof q === 'string' ? q.trim() : ''))
    .filter((q) => q.length >= 2);
  for (const query of autoQueries) {
    pushCard(findLoreCardByKeyword(allCards, query));
  }

  return out;
}

export interface FormatLoreContextOptions {
  maxCards?: number;
  maxTotalChars?: number;
  maxItemChars?: number;
}

export interface FormattedLoreContextBlock {
  text: string;
  usedCount: number;
  omittedCount: number;
  totalChars: number;
}

function truncateAtSentenceBoundary(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (maxLen <= 0) return '';
  if (clean.length <= maxLen) return clean;

  const head = clean.slice(0, maxLen);
  const minSentenceCut = Math.floor(maxLen * 0.4);
  let bestSentenceCut = -1;
  for (let i = head.length - 1; i >= minSentenceCut; i -= 1) {
    const ch = head[i];
    if (ch === '。' || ch === '！' || ch === '？' || ch === '；') {
      bestSentenceCut = i;
      break;
    }
    if ((ch === '.' || ch === '!' || ch === '?' || ch === ';') && (i === head.length - 1 || /\s/.test(head[i + 1]))) {
      bestSentenceCut = i;
      break;
    }
  }
  if (bestSentenceCut >= minSentenceCut) {
    return head.slice(0, bestSentenceCut + 1).trim();
  }

  const minClauseCut = Math.floor(maxLen * 0.55);
  for (let i = head.length - 1; i >= minClauseCut; i -= 1) {
    const ch = head[i];
    if (ch === '，' || ch === '、' || ch === ',') {
      return `${head.slice(0, i).trimEnd()}…`;
    }
  }

  if (maxLen <= 1) return head.slice(0, maxLen);
  return `${head.slice(0, maxLen - 1).trimEnd()}…`;
}

/**
 * 将多张设定卡格式化为受字数预算控制的 Prompt 背景块：
 * - 默认最多 5 张卡、总字数 <= 600 字、单条 <= 160 字；
 * - 单条超长按句末标点优雅裁剪；
 * - 超出数量或字数预算时附加 `（另有 N 张设定卡因长度预算略去）`。
 */
export function formatLoreContextBlock(
  cards: LoreCard[],
  options?: FormatLoreContextOptions
): FormattedLoreContextBlock {
  if (!Array.isArray(cards) || cards.length === 0) {
    return { text: '', usedCount: 0, omittedCount: 0, totalChars: 0 };
  }

  const maxCards = Math.max(1, Math.floor(options?.maxCards ?? 5));
  const maxTotalChars = Math.max(40, Math.floor(options?.maxTotalChars ?? 600));
  const maxItemChars = Math.max(20, Math.floor(options?.maxItemChars ?? 160));

  const validCards: LoreCard[] = [];
  const seenIds = new Set<string>();
  const seenKeywords = new Set<string>();
  for (const card of cards) {
    if (!card) continue;
    const keyword = cleanText(card.keyword, 80);
    const summary = cleanText(card.summary, 400);
    if (!keyword || !summary) continue;
    const id = cleanText(card.id, 80) || keyword.toLowerCase();
    const kwKey = keyword.toLowerCase();
    if (seenIds.has(id) || seenKeywords.has(kwKey)) continue;
    seenIds.add(id);
    seenKeywords.add(kwKey);
    validCards.push({ ...card, id, keyword, summary });
  }

  if (validCards.length === 0) {
    return { text: '', usedCount: 0, omittedCount: 0, totalChars: 0 };
  }

  const lines: string[] = [];
  let currentLen = 0;
  let usedCount = 0;

  for (let i = 0; i < validCards.length && usedCount < maxCards; i += 1) {
    const card = validCards[i];
    const prefix = `- ${card.keyword}：`;
    const maxSummaryLen = Math.max(12, maxItemChars - prefix.length);
    const line = `${prefix}${truncateAtSentenceBoundary(card.summary, maxSummaryLen)}`;

    const remainingAfterThis = validCards.length - (i + 1);
    const footerReserve = remainingAfterThis > 0
      ? (`\n（另有 ${remainingAfterThis} 张设定卡因长度预算略去）`).length
      : 0;
    const sepLen = lines.length > 0 ? 1 : 0;

    if (currentLen + sepLen + line.length + footerReserve <= maxTotalChars) {
      lines.push(line);
      currentLen += sepLen + line.length;
      usedCount += 1;
      continue;
    }

    if (lines.length === 0) {
      const availableForSummary = Math.max(8, maxTotalChars - footerReserve - prefix.length);
      const shrunk = `${prefix}${truncateAtSentenceBoundary(card.summary, availableForSummary)}`;
      lines.push(shrunk);
      currentLen = shrunk.length;
      usedCount = 1;
    }
    break;
  }

  const omittedCount = validCards.length - usedCount;
  if (omittedCount > 0) {
    lines.push(`（另有 ${omittedCount} 张设定卡因长度预算略去）`);
  }

  const text = lines.join('\n');
  return {
    text,
    usedCount,
    omittedCount,
    totalChars: text.length
  };
}

function isProtectedPassage(record: ReadingPassageRecord): boolean {
  return Boolean(
    record.favorite
    || (Array.isArray(record.favoriteQuestionIds) && record.favoriteQuestionIds.length > 0)
    || (Array.isArray(record.wrongQuestionIds) && record.wrongQuestionIds.length > 0)
  );
}

function cleanOptionLabelPrefix(value: string): string {
  return value
    .replace(/^\s*(?:[\(\[（【]\s*[A-Ga-g]\s*[\)\]）】]|[A-Ga-g]\s*[\.、\)）:：\-])\s*/, '')
    .trim();
}

const VALID_QUESTION_TYPES = new Set<ReadingQuestionType>([
  'detail',
  'vocab',
  'inference',
  'attitude',
  'main_idea',
  'cloze_vocab',
  'cloze_logic',
  'cloze_collocation',
  'new_headings',
  'new_matching'
]);

function sanitizeOptionBank(raw: unknown): OptionBankItem[] | undefined {
  if (!Array.isArray(raw) || raw.length < 4 || raw.length > 7) return undefined;
  const out: OptionBankItem[] = [];
  raw.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const obj = entry as Record<string, unknown>;
    const key = cleanText(obj.key, 4).toUpperCase() || String.fromCharCode(65 + idx);
    const text = cleanText(obj.text, 320);
    if (!text) return;
    const translation = cleanText(obj.translation, 320);
    out.push({ key, text, ...(translation ? { translation } : {}) });
  });
  return out.length >= 4 ? out : undefined;
}

function sanitizeQuestion(raw: unknown, fallbackIndex: number, maxParagraph: number): ReadingQuestion | null {
  if (!raw || typeof raw !== 'object') return null;
  const q = raw as Record<string, unknown>;
  const stem = cleanText(q.stem, 400);
  if (!stem || !Array.isArray(q.options) || q.options.length < 4 || q.options.length > 7) return null;
  const options = q.options.map((opt) => cleanText(opt, 320));
  if (options.some((opt) => !opt)) return null;
  const answerNum = Number(q.answer);
  if (!Number.isInteger(answerNum) || answerNum < 0 || answerNum >= options.length) return null;
  const typeRaw = q.type as ReadingQuestionType;
  const type: ReadingQuestionType = VALID_QUESTION_TYPES.has(typeRaw) ? typeRaw : 'detail';
  const rawPara = Number(q.evidenceParagraph);
  const clampedPara = Number.isFinite(rawPara)
    ? Math.max(0, Math.min(maxParagraph, Math.floor(rawPara)))
    : 0;

  const questionTranslation = cleanText(q.questionTranslation, 400);
  let optionTranslations: string[] | undefined;
  if (Array.isArray(q.optionTranslations) && q.optionTranslations.length === options.length) {
    const cleanedTrans = q.optionTranslations.map((item) =>
      cleanOptionLabelPrefix(cleanText(item, 320))
    );
    if (cleanedTrans.every(Boolean)) {
      optionTranslations = cleanedTrans;
    }
  }

  return {
    id: cleanText(q.id, 64) || `q_${fallbackIndex + 1}`,
    index: Number.isInteger(Number(q.index)) ? Number(q.index) : fallbackIndex,
    type,
    stem,
    options,
    ...(questionTranslation ? { questionTranslation } : {}),
    ...(optionTranslations ? { optionTranslations } : {}),
    answer: answerNum,
    evidenceParagraph: clampedPara,
    evidenceSentence: cleanText(q.evidenceSentence, 400),
    explanation: cleanText(q.explanation, 600)
  };
}

const DATA_IMAGE_URI_STRIP_RE = /data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi;

function cleanMultilineText(value: unknown, maxLen = 4000): string {
  if (typeof value !== 'string') return '';
  return value.replace(DATA_IMAGE_URI_STRIP_RE, '').trim().slice(0, maxLen);
}

export function sanitizeWritingChartSpec(raw: unknown): WritingChartSpec | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const type: WritingChartType =
    obj.type === 'bar' || obj.type === 'line' || obj.type === 'pie' || obj.type === 'table'
      ? obj.type
      : 'bar';
  const title = cleanText(obj.title, 140);
  const categories = Array.isArray(obj.categories)
    ? obj.categories.map((c) => cleanText(c, 48)).filter(Boolean).slice(0, 12)
    : [];
  const rawSeries = Array.isArray(obj.series) ? obj.series : [];
  const series: WritingChartSeries[] = [];
  for (const entry of rawSeries.slice(0, 6)) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const name = cleanText(item.name, 48) || `系列 ${series.length + 1}`;
    const values = Array.isArray(item.values)
      ? item.values.map((v) => {
        const num = Number(v);
        return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
      })
      : [];
    if (!values.length) continue;
    const aligned = categories.length > 0
      ? categories.map((_, idx) => (idx < values.length ? values[idx] : 0))
      : values.slice(0, 12);
    const color = typeof item.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(item.color.trim())
      ? item.color.trim()
      : undefined;
    series.push({ name, values: aligned, ...(color ? { color } : {}) });
  }
  if (!title || !categories.length || !series.length) return undefined;
  const subtitle = cleanText(obj.subtitle, 160);
  const unit = cleanText(obj.unit, 24);
  const footnotes = Array.isArray(obj.footnotes)
    ? obj.footnotes.map((f) => cleanText(f, 160)).filter(Boolean).slice(0, 4)
    : [];
  return {
    type,
    title,
    ...(subtitle ? { subtitle } : {}),
    ...(unit ? { unit } : {}),
    categories,
    series,
    ...(footnotes.length ? { footnotes } : {})
  };
}

function sanitizeTranslationSpec(raw: unknown): TranslationPromptSpec | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const sourceParagraph = cleanMultilineText(obj.sourceParagraph, 3000);
  if (!sourceParagraph) return undefined;
  const directions = cleanMultilineText(obj.directions, 600)
    || 'Translate the following text into Chinese. Write your translation neatly.';
  const referenceTranslation = cleanMultilineText(obj.referenceTranslation, 3000);
  const keyPoints = Array.isArray(obj.keyPoints)
    ? obj.keyPoints.map((k) => cleanText(k, 220)).filter(Boolean).slice(0, 8)
    : [];
  return {
    directions,
    sourceParagraph,
    referenceTranslation,
    ...(keyPoints.length ? { keyPoints } : {})
  };
}

function sanitizeWritingSpec(raw: unknown): WritingPromptSpec | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const part: WritingPart = obj.part === 'small' ? 'small' : 'big';
  const directions = cleanMultilineText(obj.directions, 1500);
  if (!directions) return undefined;
  const genre = cleanText(obj.genre, 60) || (part === 'small' ? '应用文' : '图表作文');
  const requirements = Array.isArray(obj.requirements)
    ? obj.requirements.map((r) => cleanText(r, 240)).filter(Boolean).slice(0, 8)
    : [];
  const rawLimit = obj.wordLimit as Record<string, unknown> | undefined;
  const min = Number.isFinite(Number(rawLimit?.min)) && Number(rawLimit?.min) > 0
    ? Math.round(Number(rawLimit?.min))
    : (part === 'small' ? 100 : 150);
  const max = Number.isFinite(Number(rawLimit?.max)) && Number(rawLimit?.max) >= min
    ? Math.round(Number(rawLimit?.max))
    : (part === 'small' ? 120 : 200);
  const chart = sanitizeWritingChartSpec(obj.chart);
  const sampleOutline = Array.isArray(obj.sampleOutline)
    ? obj.sampleOutline.map((o) => cleanText(o, 220)).filter(Boolean).slice(0, 6)
    : [];
  return {
    part,
    genre,
    directions,
    requirements,
    wordLimit: { min, max },
    ...(chart ? { chart } : {}),
    ...(sampleOutline.length ? { sampleOutline } : {})
  };
}

export function sanitizeVocabUpgrades(raw: unknown): VocabUpgradeItem[] {
  if (!Array.isArray(raw)) return [];
  const out: VocabUpgradeItem[] = [];
  for (const entry of raw.slice(0, 12)) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const original = cleanText(item.original, 160);
    const upgraded = cleanText(item.upgraded, 160);
    if (!original || !upgraded) continue;
    const wordId = Number.isInteger(Number(item.wordId)) && Number(item.wordId) > 0
      ? Number(item.wordId)
      : undefined;
    const unit = Number.isInteger(Number(item.unit)) && Number(item.unit) > 0
      ? Number(item.unit)
      : undefined;
    const lesson = Number.isInteger(Number(item.lesson)) && Number(item.lesson) > 0
      ? Number(item.lesson)
      : undefined;
    const meaning = cleanText(item.meaning, 160);
    const example = cleanText(item.example, 320);
    const reason = cleanText(item.reason, 220);
    out.push({
      original,
      upgraded,
      ...(wordId !== undefined ? { wordId } : {}),
      ...(unit !== undefined ? { unit } : {}),
      ...(lesson !== undefined ? { lesson } : {}),
      ...(meaning ? { meaning } : {}),
      ...(example ? { example } : {}),
      ...(reason ? { reason } : {})
    });
  }
  return out;
}

export function sanitizeSubjectiveGradeReport(raw: unknown): SubjectiveGradeReport | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const maxScore = Number.isFinite(Number(obj.maxScore)) && Number(obj.maxScore) > 0
    ? Math.round(Number(obj.maxScore) * 10) / 10
    : 15;
  const rawScore = Number(obj.score);
  const score = Number.isFinite(rawScore)
    ? Math.max(0, Math.min(maxScore, Math.round(rawScore * 10) / 10))
    : 0;
  const bandLabel = cleanText(obj.bandLabel, 40) || '综合评定';
  const overallComment = cleanMultilineText(obj.overallComment, 1500);
  const referenceModel = cleanMultilineText(obj.referenceModel, 4000);
  if (!overallComment && !referenceModel) return undefined;

  const rawDims = (obj.dimensions && typeof obj.dimensions === 'object')
    ? (obj.dimensions as Record<string, unknown>)
    : {};
  const dimensions: SubjectiveDimensionScore = {};
  for (const key of ['content', 'structure', 'grammar', 'vocabulary', 'accuracy', 'fluency'] as const) {
    const text = cleanText(rawDims[key], 320);
    if (text) dimensions[key] = text;
  }

  const corrections: SentenceCorrectionItem[] = [];
  if (Array.isArray(obj.corrections)) {
    for (const entry of obj.corrections.slice(0, 15)) {
      if (!entry || typeof entry !== 'object') continue;
      const item = entry as Record<string, unknown>;
      const original = cleanText(item.original, 360);
      const improved = cleanText(item.improved, 360);
      const issue = cleanText(item.issue, 300);
      if (!original && !improved) continue;
      const category =
        item.category === 'grammar' || item.category === 'vocab' || item.category === 'logic' || item.category === 'style'
          ? item.category
          : undefined;
      corrections.push({
        original,
        issue,
        improved,
        ...(category ? { category } : {})
      });
    }
  }

  const transcript = cleanMultilineText(obj.transcript, 6000);
  const gradedAt = Number.isFinite(Number(obj.gradedAt)) && Number(obj.gradedAt) > 0
    ? Math.floor(Number(obj.gradedAt))
    : Date.now();

  return {
    score,
    maxScore,
    bandLabel,
    overallComment,
    dimensions,
    ...(transcript ? { transcript } : {}),
    ...(obj.isHandwritten === true ? { isHandwritten: true } : {}),
    corrections,
    vocabUpgrades: sanitizeVocabUpgrades(obj.vocabUpgrades),
    referenceModel,
    gradedAt
  };
}

function sanitizePassageRecord(raw: unknown): ReadingPassageRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const id = cleanText(item.id, 80);
  if (!id) return null;

  const examTypeRaw = item.examType;
  const examType: ExamTypeId =
    examTypeRaw === 'reading_part_a'
    || examTypeRaw === 'new_type'
    || examTypeRaw === 'cloze'
    || examTypeRaw === 'translation'
    || examTypeRaw === 'writing'
      ? examTypeRaw
      : 'reading_part_a';

  const isSubjective = examType === 'translation' || examType === 'writing';
  const translationSpec = sanitizeTranslationSpec(item.translationSpec);
  const writingSpec = sanitizeWritingSpec(item.writingSpec);

  const rawParagraphs = Array.isArray(item.paragraphs)
    ? item.paragraphs.map((p) => (typeof p === 'string' ? cleanMultilineText(p, 4000) : '')).filter(Boolean)
    : [];
  const paragraphs = rawParagraphs.length > 0
    ? rawParagraphs
    : translationSpec
      ? [translationSpec.sourceParagraph]
      : writingSpec
        ? [writingSpec.directions]
        : [];
  if (!paragraphs.length) return null;

  const maxParagraph = Math.max(0, paragraphs.length - 1);
  const questions = Array.isArray(item.questions)
    ? item.questions
      .map((q, idx) => sanitizeQuestion(q, idx, maxParagraph))
      .filter((q): q is ReadingQuestion => q !== null)
    : [];
  if (!isSubjective && !questions.length) return null;

  const rawTranslations = Array.isArray(item.translations) ? item.translations : [];
  const translations = paragraphs.map((_, idx) =>
    typeof rawTranslations[idx] === 'string' ? cleanMultilineText(rawTranslations[idx], 4000) : ''
  );

  const questionIdSet = new Set(questions.map((q) => q.id));
  const sanitizeIdList = (list: unknown): string[] => {
    if (!Array.isArray(list)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const entry of list) {
      const qid = typeof entry === 'string' ? entry.trim() : '';
      if (!qid || seen.has(qid) || !questionIdSet.has(qid)) continue;
      seen.add(qid);
      out.push(qid);
    }
    return out;
  };

  const userAnswers = questions.map((q, idx) => {
    const val = Array.isArray(item.userAnswers) ? item.userAnswers[idx] : null;
    if (val === null || val === undefined) return null;
    const n = Number(val);
    return Number.isInteger(n) && n >= 0 && n < q.options.length ? n : null;
  });

  const optionBank = sanitizeOptionBank(item.optionBank);
  const newTypeSubtype = item.newTypeSubtype === 'headings' || item.newTypeSubtype === 'matching'
    ? item.newTypeSubtype
    : undefined;
  const blankCount = Number.isFinite(Number(item.blankCount)) && Number(item.blankCount) > 0
    ? Math.round(Number(item.blankCount))
    : undefined;

  const userDraft = cleanMultilineText(item.userDraft, 8000);
  const handwritingImages = sanitizeChatImageRefs(item.handwritingImages, 2);
  const handwritingTranscript = cleanMultilineText(item.handwritingTranscript, 8000);
  const gradeReport = sanitizeSubjectiveGradeReport(item.gradeReport);

  const computedWordCount = paragraphs
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;

  return {
    id,
    examType,
    createdAt: Number.isFinite(Number(item.createdAt)) ? Number(item.createdAt) : 0,
    title: cleanText(item.title, 160) || 'Untitled Passage',
    topic: cleanText(item.topic, 80) || '综合评述',
    structure: cleanText(item.structure, 60) || (examType === 'translation' ? '英译汉' : examType === 'writing' ? '英语二写作' : '对比评述'),
    wordCount: Number.isFinite(Number(item.wordCount)) && Number(item.wordCount) > 0
      ? Math.round(Number(item.wordCount))
      : computedWordCount,
    paragraphs,
    translations,
    questions,
    embeddedWords: Array.isArray(item.embeddedWords)
      ? item.embeddedWords.map((w) => cleanText(w, 40)).filter(Boolean)
      : [],
    ...(newTypeSubtype ? { newTypeSubtype } : {}),
    ...(optionBank ? { optionBank } : {}),
    ...(blankCount ? { blankCount } : {}),
    ...(item.customConfig ? { customConfig: normalizeExamCustomConfig(item.customConfig) } : {}),
    ...(translationSpec ? { translationSpec } : {}),
    ...(writingSpec ? { writingSpec } : {}),
    ...(userDraft ? { userDraft } : {}),
    ...(handwritingImages.length ? { handwritingImages } : {}),
    ...(handwritingTranscript ? { handwritingTranscript } : {}),
    ...(gradeReport ? { gradeReport } : {}),
    userAnswers,
    submitted: item.submitted === true,
    ...(Number.isFinite(Number(item.submittedAt)) && Number(item.submittedAt) > 0
      ? { submittedAt: Number(item.submittedAt) }
      : {}),
    score: Number.isFinite(Number(item.score)) ? Number(item.score) : 0,
    favorite: item.favorite === true,
    favoriteQuestionIds: sanitizeIdList(item.favoriteQuestionIds),
    wrongQuestionIds: sanitizeIdList(item.wrongQuestionIds)
  };
}

/**
 * 清洗并裁剪真题存档：
 * - 过滤非法记录并按 id 去重，按 createdAt 倒序排列；
 * - 保留最新 limit（默认 60）篇；
 * - 只要文章满足 favorite || favoriteQuestionIds.length > 0 || wrongQuestionIds.length > 0，
 *   无论多早都永不因超限而淘汰。
 */
export function sanitizeExamArchive(
  value: unknown,
  limit = EXAM_ARCHIVE_LIMIT
): ReadingPassageRecord[] {
  if (!Array.isArray(value)) return [];
  const byId = new Map<string, ReadingPassageRecord>();
  for (const entry of value) {
    const clean = sanitizePassageRecord(entry);
    if (!clean) continue;
    const prev = byId.get(clean.id);
    if (!prev || clean.createdAt >= prev.createdAt) {
      byId.set(clean.id, clean);
    }
  }
  const sorted = [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
  const keepLimit = Math.max(0, Math.floor(limit));
  return sorted.filter((record, index) => index < keepLimit || isProtectedPassage(record));
}

export function sanitizeLoreCards(value: unknown): LoreCard[] {
  if (!Array.isArray(value)) return [];
  const byKey = new Map<string, LoreCard>();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as Record<string, unknown>;
    const keyword = cleanText(raw.keyword, 80);
    const summary = cleanText(raw.summary, 400);
    if (!keyword || !summary) continue;
    const id = cleanText(raw.id, 80) || `lore_${keyword.toLowerCase().replace(/\s+/g, '_')}`;
    const source: 'web' | 'manual' = raw.source === 'web' ? 'web' : 'manual';
    const updatedAt = Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : 0;
    const key = keyword.toLowerCase();
    const prev = byKey.get(key);
    if (!prev || updatedAt >= prev.updatedAt) {
      byKey.set(key, { id, keyword, summary, source, updatedAt });
    }
  }
  return [...byKey.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}

export function sanitizeExamPresets(value: unknown): ExamPreset[] {
  if (!Array.isArray(value)) return [];
  const byId = new Map<string, ExamPreset>();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as Record<string, unknown>;
    const id = cleanText(raw.id, 80);
    const name = cleanText(raw.name, 60);
    if (!id || !name) continue;
    const updatedAt = Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : 0;
    const config = normalizeExamCustomConfig(raw.config);
    const prev = byId.get(id);
    if (!prev || updatedAt >= prev.updatedAt) {
      byId.set(id, { id, name, config, updatedAt });
    }
  }
  return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}

/* ── 两段式流水线出题与思考纪律（消除单次巨型 JSON 截断，满血保留高思考档位） ── */

export const EXAM_ANTI_THINKING_DUP_RULE =
  '【思考预算纪律（务必遵守）】若你是推理/思考链模型，思考阶段仅做简洁大纲规划、埋词筛选与干扰项逻辑推演，严禁在思考过程中预演或草拟完整英文正文、中文译文或 JSON 代码块；请直接把完整内容输出在正式 JSON 回复中，杜绝思考内复读浪费 Token。';

export function isTwoStageExamType(examType: ExamTypeId): boolean {
  return examType === 'reading_part_a' || examType === 'cloze' || examType === 'new_type';
}

/**
 * Step 1 提示词：专注生成英文正文、埋词与题干/选项/答案，暂不输出译文与解析，
 * 把全部思考力集中在高质量英文外刊行文与干扰项设计上。
 */
export function buildExamStage1Prompt(examType: ExamTypeId, basePrompt: string): string {
  if (!isTwoStageExamType(examType)) return basePrompt;
  const extraHint = examType === 'new_type'
    ? '（optionBank 中仅需保留 key 与 text，translation 留空或不输出；questions 中仅需保留 index、type、stem、answer、evidenceParagraph，暂不输出 questionTranslation、evidenceSentence、explanation；顶层 translations 留空数组 []）'
    : '（questions 中仅需保留 index、type、stem、options、answer、evidenceParagraph，暂不输出 questionTranslation、optionTranslations、evidenceSentence、explanation；顶层 translations 留空数组 []）';

  return [
    basePrompt,
    '',
    '【两段式流水线 · 当前为第 1/2 步（核心命题阶段）】',
    `- 本步骤只需专注写出高质量英文正文（paragraphs）、精准埋词（embeddedWords）以及高质量题干/选项/标准答案，暂不生成中文译文与题目解析${extraHint}。`,
    '- 严禁省略英文段落或题目数量；第 2/2 步会基于本步结果自动补全逐段精译、选项译文、定位证据句与完整中文解析。',
    EXAM_ANTI_THINKING_DUP_RULE
  ].join('\n');
}

/**
 * Step 2 提示词：基于 Step 1 产出的英文正文与题干，专注生成逐段精译、选项译文、
 * 原文定位证据句与高质量中文解析，再由程序无损合并。
 */
export function buildExamStage2EnrichPrompt(record: ReadingPassageRecord): string {
  const skeleton = {
    examType: record.examType,
    title: record.title,
    paragraphs: record.paragraphs,
    ...(record.optionBank && record.optionBank.length > 0
      ? { optionBank: record.optionBank.map((o) => ({ key: o.key, text: o.text })) }
      : {}),
    questions: record.questions.map((q) => ({
      index: q.index,
      type: q.type,
      stem: q.stem,
      ...(record.examType !== 'new_type' ? { options: q.options } : {}),
      answer: q.answer
    }))
  };

  const optionBankSchemaLine = record.examType === 'new_type'
    ? '  "optionBankTranslations": ["与 optionBank 7 项 A–G 一一对应的中文译文（不带 A./B. 前缀）"],'
    : '';
  const optTransSchemaLine = record.examType === 'new_type'
    ? ''
    : '      "optionTranslations": ["A 中文义", "B 中文义", "C 中文义", "D 中文义"],';

  return [
    '你是考研英语（二）真题精讲与翻译专家。当前为两段式命题的第 2/2 步：请为下方已定稿的英文真题补全逐段中文精译、逐题定位证据句与深度中文解析。',
    EXAM_ANTI_THINKING_DUP_RULE,
    '',
    '【已定稿真题骨架（严格保持段落数、题号、选项与答案不变）】',
    JSON.stringify(skeleton, null, 2),
    '',
    '【输出格式要求（严格只输出一个合法 JSON 对象，不要 markdown 代码围栏或多余寒暄）】',
    '{',
    `  "translations": ["与 paragraphs 严格等长（共 ${record.paragraphs.length} 段）的逐段完整中文精译"],`,
    optionBankSchemaLine,
    '  "questionEnrichments": [',
    '    {',
    '      "index": 0,',
    '      "questionTranslation": "题干中文翻译",',
    optTransSchemaLine,
    '      "evidenceParagraph": 0,',
    '      "evidenceSentence": "从对应英文段落中逐字摘录的关键定位原句",',
    '      "explanation": "精准中文解析（明确正解依据 + 逐项剖析主要干扰项错因）"',
    '    }',
    '  ]',
    '}'
  ].filter(Boolean).join('\n');
}

function stripStage2TrailingCommas(input: string): string {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === ',') {
      let j = i + 1;
      while (j < input.length && /\s/.test(input[j])) j += 1;
      if (input[j] === '}' || input[j] === ']') continue;
    }
    out += ch;
  }
  return out;
}

function extractStage2Json(raw: string): string {
  let text = String(raw ?? '').replace(/^\uFEFF/, '').trim();
  if (!text) throw new Error('第 2 步精译解析输出为空。');
  const fenced = text.match(/```(?:json|JSON)?\s*([\s\S]*?)\s*```/);
  if (fenced && fenced[1]) text = fenced[1].trim();
  const start = text.indexOf('{');
  if (start === -1) throw new Error('第 2 步未输出有效 JSON 对象。');
  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end <= start) throw new Error('第 2 步 JSON 大括号未闭合，可能被截断。');
  return stripStage2TrailingCommas(text.slice(start, end + 1));
}

function stripPrefixForMerge(text: string): string {
  return String(text ?? '')
    .trim()
    .replace(/^\s*(?:[\(\[（【]\s*[A-Ga-g]\s*[\)\]）】]|[A-Ga-g]\s*[\.、\)）:：\-])\s*/, '')
    .trim();
}

/**
 * 将 Step 2 生成的逐段译文、选项译文、定位证据句与解析无损合并到 Step 1 真题记录中。
 */
export function mergeExamStage2Enrichment(
  base: ReadingPassageRecord,
  rawStage2: string
): ReadingPassageRecord {
  const jsonText = extractStage2Json(rawStage2);
  let data: Record<string, unknown>;
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('第 2 步 JSON 顶层必须是对象。');
    }
    data = parsed as Record<string, unknown>;
  } catch (err) {
    throw new Error(`第 2 步精译解析 JSON 解析失败：${(err as Error)?.message ?? String(err)}`);
  }

  const rawTrans = Array.isArray(data.translations) ? data.translations : [];
  const translations = base.paragraphs.map((_, idx) => {
    const incoming = typeof rawTrans[idx] === 'string' ? String(rawTrans[idx]).trim() : '';
    return incoming || base.translations[idx] || '';
  });

  // 合并新题型 optionBank 译文
  let optionBank = base.optionBank;
  let bankTransList: string[] | undefined;
  if (base.optionBank && base.optionBank.length > 0) {
    const rawBankTrans = Array.isArray(data.optionBankTranslations)
      ? data.optionBankTranslations
      : Array.isArray(data.optionBank)
        ? data.optionBank
        : [];
    optionBank = base.optionBank.map((item, idx) => {
      const entry = rawBankTrans[idx];
      let tr = '';
      if (typeof entry === 'string') tr = stripPrefixForMerge(entry);
      else if (entry && typeof entry === 'object') {
        tr = stripPrefixForMerge(String((entry as Record<string, unknown>).translation ?? ''));
      }
      return { ...item, ...(tr ? { translation: tr } : {}) };
    });
    if (optionBank.every((item) => Boolean(item.translation))) {
      bankTransList = optionBank.map((item) => item.translation || '');
    }
  }

  const rawEnrich = Array.isArray(data.questionEnrichments)
    ? data.questionEnrichments
    : Array.isArray(data.questions)
      ? data.questions
      : [];
  const byIndex = new Map<number, Record<string, unknown>>();
  rawEnrich.forEach((entry, arrIdx) => {
    if (!entry || typeof entry !== 'object') return;
    const obj = entry as Record<string, unknown>;
    const idxNum = Number(obj.index);
    const key = Number.isInteger(idxNum) && idxNum >= 0 && idxNum < base.questions.length ? idxNum : arrIdx;
    byIndex.set(key, obj);
  });

  const maxPara = Math.max(0, base.paragraphs.length - 1);
  const questions: ReadingQuestion[] = base.questions.map((q, idx) => {
    const extra = byIndex.get(q.index) ?? byIndex.get(idx);
    if (!extra) {
      return bankTransList ? { ...q, optionTranslations: [...bankTransList] } : q;
    }
    const qTrans = typeof extra.questionTranslation === 'string' && extra.questionTranslation.trim()
      ? extra.questionTranslation.trim()
      : q.questionTranslation;
    let optTrans = q.optionTranslations;
    if (bankTransList) {
      optTrans = [...bankTransList];
    } else if (Array.isArray(extra.optionTranslations) && extra.optionTranslations.length === q.options.length) {
      const cleaned = extra.optionTranslations.map((o) => stripPrefixForMerge(String(o ?? '')));
      if (cleaned.every(Boolean)) optTrans = cleaned;
    }
    const evParaRaw = Number(extra.evidenceParagraph);
    const evidenceParagraph = Number.isFinite(evParaRaw)
      ? Math.max(0, Math.min(maxPara, Math.floor(evParaRaw)))
      : q.evidenceParagraph;
    const evidenceSentence = typeof extra.evidenceSentence === 'string' && extra.evidenceSentence.trim()
      ? extra.evidenceSentence.trim()
      : q.evidenceSentence;
    const explanation = typeof extra.explanation === 'string' && extra.explanation.trim()
      ? extra.explanation.trim()
      : q.explanation;

    return {
      ...q,
      ...(qTrans ? { questionTranslation: qTrans } : {}),
      ...(optTrans ? { optionTranslations: optTrans } : {}),
      evidenceParagraph,
      evidenceSentence,
      explanation
    };
  });

  return {
    ...base,
    translations,
    ...(optionBank ? { optionBank } : {}),
    questions
  };
}
