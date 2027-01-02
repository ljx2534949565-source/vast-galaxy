/**
 * 考研英语（二）纯血写作种子库（v6.7）
 * - 24 条精选不烂大街的高分功能句（图表大作文三段式 16 条 + 小作文六大高频题型 8 条）
 * - 3 套完整可替换槽位考场骨架（动态趋势图 / 静态占比图 / 应用文建议信）
 * - 内置 [[高分短语]] 挖空标记与 {{可替换槽位}}，开箱即用，且支持用户自由改删与标星必背
 */

import type { WritingCorpusItem, WritingSkeletonItem } from '@/utils/writingVault';

const SEED_TS = 1735776000000;

export const BUILTIN_WRITING_CORPUS: ReadonlyArray<WritingCorpusItem> = [
  /* ════════ 一、图表大作文（15 分）· 首段描图（6 条） ════════ */
  {
    id: 'wv_big_intro_01',
    group: 'big',
    category: 'big_intro',
    sceneTag: '折线/柱状持续上升',
    english: 'As is clearly illustrated in the {{图表类型}}, {{核心指标}} [[witnessed a steady yet unmistakable climb]] between {{起始年份}} and {{终止年份}}, [[rising from]] {{起始数据}} [[to]] {{终止数据}}.',
    chinese: '正如该图表清晰所示，核心指标在起止年份间经历了稳健而显著的攀升，由……升至……（告别烂大街的 dramatic increase）。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS,
    updatedAt: SEED_TS
  },
  {
    id: 'wv_big_intro_02',
    group: 'big',
    category: 'big_intro',
    sceneTag: '暴跌与显著回落',
    english: 'By contrast, the figure for {{下降项}} [[experienced a steep downturn]], [[plummeting from]] {{高点数据}} in {{起始年份}} to a mere {{低点数据}} by {{终止年份}}.',
    chinese: '相比之下，某项指标出现陡峭下滑，从高点骤降至区区……（适合双线/多柱对比转折）。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 1,
    updatedAt: SEED_TS - 1
  },
  {
    id: 'wv_big_intro_03',
    group: 'big',
    category: 'big_intro',
    sceneTag: '交叉反超与格局逆转',
    english: 'Most notably, {{反超项}} [[overtook]] {{被反超项}} in {{节点年份}} [[to claim the top spot]], [[signaling a structural reversal]] in {{领域名称}}.',
    chinese: '尤为引人注目的是，A 在某年反超 B 跃居首位，标志着该领域出现结构性逆转。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 2,
    updatedAt: SEED_TS - 2
  },
  {
    id: 'wv_big_intro_04',
    group: 'big',
    category: 'big_intro',
    sceneTag: '静态饼图主导占比',
    english: 'According to the survey data, {{首要类别}} [[accounts for the lion’s share]] at {{首要占比}}, [[dwarfing]] {{次要类别}} ({{次要占比}}) [[by a wide margin]].',
    chinese: '调研数据显示，首要类别占据最大份额，大幅领先次要类别（静态饼图/单期柱状王牌句）。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 3,
    updatedAt: SEED_TS - 3
  },
  {
    id: 'wv_big_intro_05',
    group: 'big',
    category: 'big_intro',
    sceneTag: '表格多维分化对比',
    english: 'The table [[reveals a striking divergence]] across {{对比维度}}, with {{群体A}} [[standing in sharp contrast to]] {{群体B}}.',
    chinese: '该表格揭示了不同维度间的显著分化，群体 A 与群体 B 形成鲜明对照。',
    mustRecite: false,
    source: 'builtin',
    createdAt: SEED_TS - 4,
    updatedAt: SEED_TS - 4
  },
  {
    id: 'wv_big_intro_06',
    group: 'big',
    category: 'big_intro',
    sceneTag: '首段收尾引出析因',
    english: 'Far from being an isolated statistical fluctuation, this trend [[mirrors a broader shift in]] {{社会领域}} and [[merits closer examination]].',
    chinese: '这一趋势绝非孤立的数据波动，而是折射出更广泛的社会转向，值得深入剖析（首段末句丝滑过渡到二段）。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 5,
    updatedAt: SEED_TS - 5
  },

  /* ════════ 二、图表大作文（15 分）· 二段析因（6 条） ════════ */
  {
    id: 'wv_big_reason_01',
    group: 'big',
    category: 'big_reason',
    sceneTag: '二段总起引出多因',
    english: '[[Several interrelated factors account for]] this noticeable transformation, [[ranging from]] {{宏观因素}} [[to]] {{微观因素}}.',
    chinese: '若干相互交织的因素共同促成了这一显著转变，涵盖宏观与微观层面（替代烂大街的 There are three reasons as follows）。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 6,
    updatedAt: SEED_TS - 6
  },
  {
    id: 'wv_big_reason_02',
    group: 'big',
    category: 'big_reason',
    sceneTag: '经济与消费升级',
    english: 'First and foremost, [[rising disposable incomes]] and [[upgraded living standards]] have reshaped consumer priorities, prompting {{目标群体}} to invest more in {{核心方向}}.',
    chinese: '首先，可支配收入的增长与生活水平提升重塑了消费优先级，促使某群体在……上投入更多。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 7,
    updatedAt: SEED_TS - 7
  },
  {
    id: 'wv_big_reason_03',
    group: 'big',
    category: 'big_reason',
    sceneTag: '科技与数字赋能',
    english: 'Equally pivotal is the role of technology: [[digital platforms have lowered the threshold for]] {{核心行为}}, [[making it far more accessible and convenient]] than ever before.',
    chinese: '同样关键的是技术赋能：数字平台降低了……的门槛，使其比以往更加触手可及、便捷高效。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 8,
    updatedAt: SEED_TS - 8
  },
  {
    id: 'wv_big_reason_04',
    group: 'big',
    category: 'big_reason',
    sceneTag: '观念与代际转向',
    english: 'Furthermore, [[a generational shift in values]] cannot be overlooked, as younger cohorts [[attach greater weight to]] {{核心诉求}} rather than {{传统偏好}}.',
    chinese: '此外，代际价值观的转向不容忽视，年轻群体愈发看重……而非传统的……（万金油心理/文化论证）。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 9,
    updatedAt: SEED_TS - 9
  },
  {
    id: 'wv_big_reason_05',
    group: 'big',
    category: 'big_reason',
    sceneTag: '政策与基础设施',
    english: 'Meanwhile, [[targeted policy incentives]] and [[expanded public infrastructure]] have [[created fertile ground for]] the rapid expansion of {{行业或现象}}.',
    chinese: '与此同时，精准的政策激励与不断完善的公共基础设施为该行业/现象的快速壮大培育了沃土。',
    mustRecite: false,
    source: 'builtin',
    createdAt: SEED_TS - 10,
    updatedAt: SEED_TS - 10
  },
  {
    id: 'wv_big_reason_06',
    group: 'big',
    category: 'big_reason',
    sceneTag: '现实压力倒逼',
    english: 'Confronted with [[mounting pressures in modern]] {{场景}}, many individuals are actively turning to {{替代方式}} [[in a bid to]] relieve stress and regain focus.',
    chinese: '面对现代……中日益攀升的压力，许多人主动转向某替代方式，以缓解焦虑、重拾专注。',
    mustRecite: false,
    source: 'builtin',
    createdAt: SEED_TS - 11,
    updatedAt: SEED_TS - 11
  },

  /* ════════ 三、图表大作文（15 分）· 三段总结（4 条） ════════ */
  {
    id: 'wv_big_concl_01',
    group: 'big',
    category: 'big_conclusion',
    sceneTag: '积极趋势展望',
    english: 'Looking ahead, [[this upward trajectory is poised to continue]] in the coming years, [[injecting fresh vitality into]] {{行业或社会}}.',
    chinese: '展望未来，这一上升态势有望在未来数年持续延续，为相关领域注入新的活力。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 12,
    updatedAt: SEED_TS - 12
  },
  {
    id: 'wv_big_concl_02',
    group: 'big',
    category: 'big_conclusion',
    sceneTag: '多方合力建议',
    english: 'To maximize its benefits while curbing side effects, [[concerted efforts from]] {{主体A}} and {{主体B}} [[are indispensable]].',
    chinese: '为放大积极效应并抑制潜在副作用，来自 A 与 B 的协同发力不可或缺。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 13,
    updatedAt: SEED_TS - 13
  },
  {
    id: 'wv_big_concl_03',
    group: 'big',
    category: 'big_conclusion',
    sceneTag: '辩证平衡升华',
    english: 'Ultimately, the key lies in [[striking a sensible balance between]] {{维度A}} and {{维度B}}, [[rather than pursuing one at the expense of the other]].',
    chinese: '归根结底，关键在于在 A 与 B 之间取得明智平衡，而非以牺牲一方为代价追逐另一方。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 14,
    updatedAt: SEED_TS - 14
  },
  {
    id: 'wv_big_concl_04',
    group: 'big',
    category: 'big_conclusion',
    sceneTag: '冷静审慎定调',
    english: 'Viewed in this light, the shift [[warrants cautious optimism]], [[provided that proper safeguards remain in place]].',
    chinese: '从这一视角来看，只要相应的保障机制到位，这一趋势值得保持审慎乐观。',
    mustRecite: false,
    source: 'builtin',
    createdAt: SEED_TS - 15,
    updatedAt: SEED_TS - 15
  },

  /* ════════ 四、小作文功能句库（10 分应用文 · 六大高频题型 8 条） ════════ */
  {
    id: 'wv_small_sug_01',
    group: 'small',
    category: 'small_suggestion',
    stage: 'opening',
    sceneTag: '表达支持 + 引出建议',
    english: 'I am writing to [[express my enthusiastic support for]] {{活动名称}} and [[put forward two practical suggestions]] to make it even more engaging.',
    chinese: '我写信旨在表达对某活动的热烈支持，并提出两条切实建议以进一步提升参与感。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 16,
    updatedAt: SEED_TS - 16
  },
  {
    id: 'wv_small_sug_02',
    group: 'small',
    category: 'small_suggestion',
    stage: 'body',
    sceneTag: '礼貌提议 + 预期效果',
    english: 'First, [[it would be highly advisable to]] {{建议做法}}, [[which could substantially enhance]] both accessibility and participant satisfaction.',
    chinese: '首先，采取某做法会十分明智，这将显著提升便利性与参与者满意度（比 You should... 得体得多）。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 17,
    updatedAt: SEED_TS - 17
  },
  {
    id: 'wv_small_inv_01',
    group: 'small',
    category: 'small_invitation',
    stage: 'opening',
    sceneTag: '诚挚邀约 + 时间地点',
    english: 'On behalf of {{主办方}}, I am delighted to [[extend a cordial invitation to you]] for {{活动名称}}, [[scheduled to take place at]] {{地点}} on {{日期}}.',
    chinese: '谨代表某主办方，荣幸地向您发出诚挚邀请，诚邀您出席定于某时某地举行的某活动。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 18,
    updatedAt: SEED_TS - 18
  },
  {
    id: 'wv_small_apo_01',
    group: 'small',
    category: 'small_apology',
    stage: 'opening',
    sceneTag: '真诚致歉 + 简明缘由',
    english: 'I am writing to [[offer my sincere apologies for]] {{失约或失误事项}}, which occurred [[due to an unforeseen]] {{具体原因}}.',
    chinese: '我写信为某失约/失误致以诚挚歉意，此事系因突发意外情况所致。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 19,
    updatedAt: SEED_TS - 19
  },
  {
    id: 'wv_small_apo_02',
    group: 'small',
    category: 'small_apology',
    stage: 'body',
    sceneTag: '提出主动补救',
    english: '[[To make up for any inconvenience caused]], I would be more than happy to {{补救方案}} [[at a time convenient for you]].',
    chinese: '为弥补由此带来的任何不便，我非常乐意在您方便之时采取某补救措施。',
    mustRecite: false,
    source: 'builtin',
    createdAt: SEED_TS - 20,
    updatedAt: SEED_TS - 20
  },
  {
    id: 'wv_small_not_01',
    group: 'small',
    category: 'small_notice',
    stage: 'opening',
    sceneTag: '公告宣布 + 活动宗旨',
    english: 'The {{主办组织}} is pleased to announce that {{活动名称}} [[will be held on]] {{日期}}, [[aiming to foster]] {{活动宗旨}} among students.',
    chinese: '某组织欣然宣布某活动将于某日举行，旨在在同学们中弘扬/促进某宗旨。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 21,
    updatedAt: SEED_TS - 21
  },
  {
    id: 'wv_small_rec_01',
    group: 'small',
    category: 'small_recommendation',
    stage: 'body',
    sceneTag: '突出核心亮点',
    english: 'What makes {{推荐对象}} [[truly stand out is]] its {{核心优势}}, [[making it an ideal choice for]] anyone interested in {{目标领域}}.',
    chinese: '令该推荐对象真正脱颖而出的是其核心优势，使其成为所有对该领域感兴趣者的理想之选。',
    mustRecite: false,
    source: 'builtin',
    createdAt: SEED_TS - 22,
    updatedAt: SEED_TS - 22
  },
  {
    id: 'wv_small_thi_01',
    group: 'small',
    category: 'small_thanks_inquiry',
    stage: 'closing',
    sceneTag: '诚恳致谢 + 礼貌候复',
    english: 'I remain [[deeply grateful for your generous guidance]] and [[look forward to your favorable reply at your earliest convenience]].',
    chinese: '对您的慷慨指导深表感激，并热切期盼您在方便时尽早惠复（通用高分客套结尾句）。',
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 23,
    updatedAt: SEED_TS - 23
  }
];

export const BUILTIN_WRITING_SKELETONS: ReadonlyArray<WritingSkeletonItem> = [
  {
    id: 'wv_skel_big_dynamic',
    title: '动态趋势图大作文 · 15 分万能三段骨架',
    group: 'big',
    subLabel: '折线图 / 多年份柱状图通用',
    content: `As is clearly illustrated in the {{图表类型}}, {{调查主题}} [[underwent a remarkable shift]] between {{起始年份}} and {{终止年份}}. Specifically, {{上升项}} [[witnessed a steady yet unmistakable climb]], rising from {{起始数据}} to {{终止数据}}. By contrast, {{下降项}} [[experienced a noticeable decline]], edging down from {{对比起值}} to {{对比终值}}.

[[Several interrelated factors account for]] this striking transformation. First and foremost, {{驱动因素1}} has reshaped people’s everyday priorities, prompting {{核心群体}} to embrace {{积极行为}}. Equally pivotal is the role of {{驱动因素2}}, which has [[lowered the threshold for]] participation and made the transition far more accessible than before.

In my view, this trend [[warrants cautious optimism]] as it reflects a healthier and more forward-looking lifestyle. Looking ahead, as long as {{相关主体}} [[strike a sensible balance between]] {{平衡维度A}} and {{平衡维度B}}, [[this upward trajectory is poised to continue]] and inject lasting vitality into {{社会领域}}.`,
    guideNote: '适配考研英语二 70% 以上动态趋势大作文（折线/双期柱状）。首段抓“一升一降”核心对比，二段用“内因需求 + 外因供给/技术”两路展开，三段平衡定调收束，成文约 165–185 词。',
    sampleSlots: {
      图表类型: 'bar chart',
      调查主题: 'urban young adults’ weekend leisure preferences',
      起始年份: '2021',
      终止年份: '2025',
      上升项: 'the share choosing outdoor cycling and hiking',
      起始数据: '22%',
      终止数据: '47%',
      下降项: 'staying indoors to browse screens',
      对比起值: '68%',
      对比终值: '51%',
      驱动因素1: 'growing health awareness after prolonged desk work',
      核心群体: 'young professionals',
      积极行为: 'active offline leisure',
      驱动因素2: 'expanded urban greenways and community clubs',
      相关主体: 'individuals and city planners',
      平衡维度A: 'quiet rest',
      平衡维度B: 'outdoor exploration',
      社会领域: 'modern urban life'
    },
    pinned: true,
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS,
    updatedAt: SEED_TS
  },
  {
    id: 'wv_skel_big_static',
    title: '静态占比图大作文 · 15 分万能三段骨架',
    group: 'big',
    subLabel: '饼图 / 单期柱状 / 调研表格通用',
    content: `The {{图表类型}} vividly reveals how {{受访群体}} distribute their choices regarding {{调研主题}}. Most notably, {{首要选项}} [[accounts for the lion’s share]] at {{主占比}}, [[dwarfing]] {{末位选项}} ({{末位占比}}) [[by a wide margin]]. Meanwhile, {{次要选项}} ranks second at {{次占比}}, [[standing in sharp contrast to]] the remaining minor categories.

Far from being accidental, this pattern [[mirrors a broader shift in]] contemporary values. On the one hand, {{成因一}} compels {{受访群体}} to prioritize {{核心价值}} when making practical decisions. On the other hand, {{成因二}} reinforces this preference by offering tangible convenience and long-term returns.

Viewed in this light, the distribution is both rational and revealing. To foster healthier development, [[concerted efforts from]] {{主体A}} and {{主体B}} [[are indispensable]] so that diverse needs can be met without overlooking {{关注要点}}.`,
    guideNote: '专攻英语二静态饼图、单年柱状图或分类表格题：首段精准呈现“最大项 + 最小项 + 第二梯队”三层数据对比，避免平铺直叙罗列数字。',
    sampleSlots: {
      图表类型: 'pie chart',
      受访群体: 'college graduates',
      调研主题: 'primary factors in choosing a first job',
      首要选项: 'career growth opportunities',
      主占比: '44%',
      末位选项: 'brand prestige',
      末位占比: '11%',
      次要选项: 'work-life balance',
      次占比: '29%',
      成因一: 'rapid technological change in the job market',
      核心价值: 'transferable skills and long-term adaptability',
      成因二: 'a generational desire for sustainable well-being',
      主体A: 'universities',
      主体B: 'employers',
      关注要点: 'early-career mentorship'
    },
    pinned: false,
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 1,
    updatedAt: SEED_TS - 1
  },
  {
    id: 'wv_skel_small_suggestion',
    title: '小作文建议信 · 10 分高分三段骨架',
    group: 'small',
    subLabel: '建议信 / 校园活动 / 服务优化通用',
    content: `Dear {{收信对象}},

I am writing to [[express my enthusiastic support for]] {{活动或事项}} and [[put forward two practical suggestions]] that might further enrich the overall experience.

First, [[it would be highly advisable to]] {{建议一}}, [[which could substantially enhance]] {{预期效果一}}. Furthermore, setting up {{建议二}} would help participants {{预期效果二}} and avoid unnecessary inconvenience during peak hours.

Thank you for your tireless efforts in organizing {{活动或事项}}. I [[look forward to your favorable reply at your earliest convenience]] and sincerely wish it great success.

Yours sincerely,
Li Ming`,
    guideNote: '标准 105–120 词考研英语二应用文格式：首段支持+目的，中段两条“具体做法+预期效果”建议，尾段感谢+候复+署名 Li Ming，考场 12 分钟稳拿 8–9 分。',
    sampleSlots: {
      收信对象: 'Student Union Committee',
      活动或事项: 'the upcoming International Cultural Week',
      建议一: 'add hands-on craft corners such as calligraphy and origami',
      预期效果一: 'meaningful cross-cultural interaction',
      建议二: 'a bilingual online schedule with clear venue maps',
      预期效果二: 'locate workshops effortlessly'
    },
    pinned: false,
    mustRecite: true,
    source: 'builtin',
    createdAt: SEED_TS - 2,
    updatedAt: SEED_TS - 2
  }
];
