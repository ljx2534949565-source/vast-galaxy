/**
 * 内置考研英语（二）全真模拟整卷数据（100 分制完整结构）
 * - Section I 完形填空：20 题 × 0.5 分 = 10 分
 * - Section II Part A 阅读理解：4 篇 × 5 题 × 2 分 = 40 分
 * - Section II Part B 阅读新题型：5 题（A–G 7选5小标题）× 2 分 = 10 分
 * - Section III 英译汉：1 篇约 155 词外刊段落 = 15 分
 * - Section IV Part A 小作文：应用文建议信 = 10 分
 * - Section IV Part B 大作文：结构化柱状/趋势图分析 = 15 分
 */

import type { MockExamPaper } from '@/utils/mockExam';

export const BUILTIN_MOCK_PAPERS: ReadonlyArray<MockExamPaper> = [
  {
    id: 'mock_builtin_2026_sim1',
    title: '2026 考研英语（二）全真模拟卷 · 标准一卷',
    subtitle: '严格对标 100 分制 · 聚焦数字专注力、城市微交通、医疗 AI、职场节奏与消费转型',
    yearLabel: '内置全真卷',
    difficulty: '标准',
    source: 'builtin',
    createdAt: 1735689600000,
    cloze: {
      title: 'Why Slow Reading Still Matters in an Age of Skimming',
      topic: '数字阅读与深度专注',
      directions: 'Read the following text. Choose the best word(s) for each numbered blank and mark A, B, C or D. (10 points)',
      paragraphs: [
        'Over the past decade, digital screens have reshaped not only what we read, but [1] how our brains process complex arguments. When people scroll through newsfeeds filled with short alerts and hyperlinks, they naturally [2] a habit of rapid skimming—hunting for keywords [3] following a sustained line of reasoning. Cognitive researchers warn that this scanning pattern does not stay confined [4] smartphones; it quietly carries over when readers return to dense academic articles or printed books.',
        'In a recent series of experiments conducted across three European universities, students were asked to read an identical long-form essay [5] on paper or on a tablet. Although both groups performed [6] on factual recall questions, the print readers showed a clear [7] when asked to reconstruct the sequence of events and evaluate subtle shifts in the author’s tone. Researchers [8] this gap partly to physical cues: turning pages and sensing the thickness of a book provide spatial anchors that help memory [9] where an idea appeared.',
        'Screens, by [10], invite multitasking and frequent interruption. Even when notifications are silenced, the mere [11] of another open tab competes for limited working memory. [12], readers who expect instant summaries tend to underestimate how much effort comprehension actually [13]. As a result, they often move on before fully testing whether they have grasped the logic [14] a claim.',
        'This does not mean that digital reading is inherently [15]. Searchable archives, adjustable fonts, and instant dictionaries have widened access to knowledge on an unprecedented [16]. The real challenge is cultivating "bi-literate" habits—knowing when to skim for quick orientation and when to deliberately [17] down. Simple practices, such as reading long texts in full-screen mode, annotating key claims in the margins, and pausing to [18] each section in one’s own words, can restore depth [19] sacrificing convenience. In an economy that rewards speed, protecting unhurried attention may be the most [20] study skill of all.'
      ],
      translations: [
        '过去十年里，数字屏幕不仅重塑了我们阅读的内容，而且深刻改变了大脑处理复杂论证的方式。当人们浏览充斥着短讯与超链接的信息流时，会自然养成快速扫读的习惯——搜寻关键词，而非顺着连贯的推理脉络深入阅读。认知研究者警告，这种扫视模式并不会局限在智能手机上；当读者回到高密度学术文章或纸质书时，它也会悄然延续。',
        '在三所欧洲大学近期开展的一系列实验中，学生被要求在纸面或平板上阅读同一篇长文。尽管两组在事实记忆题上表现相近，但在重构事件顺序以及评估作者语气的微妙转变时，纸质阅读组展现出明显优势。研究者将这一差距部分归因于物理线索：翻页和感知书本厚度提供了空间锚点，帮助记忆定位某个观点出现的位置。',
        '相比之下，屏幕容易诱发多任务处理与频繁打断。即便关闭通知，另一个打开的标签页本身的存在也会争夺有限的工作记忆。此外，习惯即时摘要的读者往往会低估真正理解文本所需的精力。因此，他们常常还没检验自己是否掌握论点背后的逻辑，就匆匆翻向下一段。',
        '这并不意味着数字阅读本质上劣于纸质阅读。可检索档案、可调字体与即时词典以前所未有的规模拓宽了知识获取渠道。真正的挑战在于培养“双模态阅读”习惯——明白何时该快速浏览以把握方向，何时应主动放慢脚步。一些简单做法，例如全屏阅读长文、在页边批注核心论点、停下来用自己的话复述各段要点，就能在不牺牲便利性的前提下恢复阅读深度。在奖励速度的时代，守护从容的专注力或许是最具价值的学习能力。'
      ],
      questions: [
        {
          id: 'cloze_1', number: 1, type: 'cloze_logic', stem: 'Blank [1]',
          options: ['also', 'yet', 'otherwise', 'instead'],
          optionTranslations: ['而且', '然而', '否则', '相反'],
          answer: 0, evidenceParagraph: 0,
          evidenceSentence: 'digital screens have reshaped not only what we read, but also how our brains process complex arguments.',
          explanation: '固定并列结构 not only ... but also ...，表示递进关系“不仅……而且……”。'
        },
        {
          id: 'cloze_2', number: 2, type: 'cloze_collocation', stem: 'Blank [2]',
          options: ['invent', 'develop', 'manufacture', 'install'],
          optionTranslations: ['发明', '养成', '制造', '安装'],
          answer: 1, evidenceParagraph: 0,
          evidenceSentence: 'they naturally develop a habit of rapid skimming',
          explanation: 'develop a habit of... 为高频固定搭配，意为“养成……的习惯”。'
        },
        {
          id: 'cloze_3', number: 3, type: 'cloze_logic', stem: 'Blank [3]',
          options: ['other than', 'more than', 'rather than', 'less than'],
          optionTranslations: ['除了', '多于', '而不是', '少于'],
          answer: 2, evidenceParagraph: 0,
          evidenceSentence: 'hunting for keywords rather than following a sustained line of reasoning.',
          explanation: '前文是“搜寻关键词”，后文是“追随连贯推理”，两者形成取舍对比，选 rather than（而不是）。'
        },
        {
          id: 'cloze_4', number: 4, type: 'cloze_collocation', stem: 'Blank [4]',
          options: ['at', 'to', 'by', 'with'],
          optionTranslations: ['在', '于（局限到）', '被', '和'],
          answer: 1, evidenceParagraph: 0,
          evidenceSentence: 'this scanning pattern does not stay confined to smartphones',
          explanation: 'be/stay confined to... 为核心固定搭配，表示“局限于……”。'
        },
        {
          id: 'cloze_5', number: 5, type: 'cloze_logic', stem: 'Blank [5]',
          options: ['neither', 'both', 'whether', 'either'],
          optionTranslations: ['两者都不', '两者都', '是否', '或者（二者之一）'],
          answer: 3, evidenceParagraph: 1,
          evidenceSentence: 'students were asked to read an identical long-form essay either on paper or on a tablet.',
          explanation: '固定搭配 either ... or ...，与后文“both groups（两组）”相呼应，指分别在纸上或平板上阅读。'
        },
        {
          id: 'cloze_6', number: 6, type: 'cloze_vocab', stem: 'Blank [6]',
          options: ['similarly', 'poorly', 'rapidly', 'separately'],
          optionTranslations: ['相近地', '糟糕地', '迅速地', '分别地'],
          answer: 0, evidenceParagraph: 1,
          evidenceSentence: 'Although both groups performed similarly on factual recall questions, the print readers showed a clear advantage',
          explanation: 'Although 引导让步转折，后半句说纸质组有明显优势，故前半句应为“事实回忆题上两组表现相近”，选 similarly。'
        },
        {
          id: 'cloze_7', number: 7, type: 'cloze_vocab', stem: 'Blank [7]',
          options: ['excuse', 'advantage', 'burden', 'hesitation'],
          optionTranslations: ['借口', '优势', '负担', '犹豫'],
          answer: 1, evidenceParagraph: 1,
          evidenceSentence: 'the print readers showed a clear advantage when asked to reconstruct the sequence of events',
          explanation: '与下句“this gap（这一差距）”呼应，纸质组在重构事件顺序与判断语气上展现明显优势（advantage）。'
        },
        {
          id: 'cloze_8', number: 8, type: 'cloze_collocation', stem: 'Blank [8]',
          options: ['contribute', 'attribute', 'distribute', 'substitute'],
          optionTranslations: ['贡献', '归因于', '分配', '替代'],
          answer: 1, evidenceParagraph: 1,
          evidenceSentence: 'Researchers attribute this gap partly to physical cues',
          explanation: '形近词辨析 + 搭配：attribute A to B 意为“把 A 归因于 B”；contribute to 意为“有助于/导致”。'
        },
        {
          id: 'cloze_9', number: 9, type: 'cloze_vocab', stem: 'Blank [9]',
          options: ['locate', 'erase', 'forbid', 'ignore'],
          optionTranslations: ['定位', '抹去', '禁止', '忽视'],
          answer: 0, evidenceParagraph: 1,
          evidenceSentence: 'provide spatial anchors that help memory locate where an idea appeared.',
          explanation: '前文 spatial anchors（空间锚点）与后文 where an idea appeared（观点出现在哪）均指向“定位”，选 locate。'
        },
        {
          id: 'cloze_10', number: 10, type: 'cloze_collocation', stem: 'Blank [10]',
          options: ['chance', 'mistake', 'contrast', 'default'],
          optionTranslations: ['偶然', '错误地', '相比之下', '默认'],
          answer: 2, evidenceParagraph: 2,
          evidenceSentence: 'Screens, by contrast, invite multitasking and frequent interruption.',
          explanation: '上段讲纸质阅读，本段转而讨论屏幕阅读的干扰，by contrast（相比之下）衔接最自然。'
        },
        {
          id: 'cloze_11', number: 11, type: 'cloze_vocab', stem: 'Blank [11]',
          options: ['absence', 'presence', 'silence', 'failure'],
          optionTranslations: ['缺席', '存在', '沉默', '失败'],
          answer: 1, evidenceParagraph: 2,
          evidenceSentence: 'Even when notifications are silenced, the mere presence of another open tab competes for limited working memory.',
          explanation: 'the mere presence of... 意为“仅仅是……的存在”，呼应即便关掉通知，打开的标签页依然会分心。'
        },
        {
          id: 'cloze_12', number: 12, type: 'cloze_logic', stem: 'Blank [12]',
          options: ['However', 'Meanwhile', 'Moreover', 'Therefore'],
          optionTranslations: ['然而', '与此同时', '此外/而且', '因此'],
          answer: 2, evidenceParagraph: 2,
          evidenceSentence: 'Moreover, readers who expect instant summaries tend to underestimate how much effort comprehension actually requires.',
          explanation: '前句讲屏幕分散工作记忆，本句进一步补充屏幕读者的第二个认知偏差（低估理解成本），属递进关系，选 Moreover。'
        },
        {
          id: 'cloze_13', number: 13, type: 'cloze_vocab', stem: 'Blank [13]',
          options: ['requires', 'avoids', 'cancels', 'reduces'],
          optionTranslations: ['需要', '避免', '取消', '减少'],
          answer: 0, evidenceParagraph: 2,
          evidenceSentence: 'underestimate how much effort comprehension actually requires.',
          explanation: '搭配 how much effort ... requires，意为“理解文本实际需要多少精力”。'
        },
        {
          id: 'cloze_14', number: 14, type: 'cloze_vocab', stem: 'Blank [14]',
          options: ['against', 'behind', 'beyond', 'without'],
          optionTranslations: ['反对', '背后', '超越', '没有'],
          answer: 1, evidenceParagraph: 2,
          evidenceSentence: 'testing whether they have grasped the logic behind a claim.',
          explanation: 'the logic behind a claim 为地道表达，意为“某个论断背后的逻辑”。'
        },
        {
          id: 'cloze_15', number: 15, type: 'cloze_vocab', stem: 'Blank [15]',
          options: ['superior', 'inferior', 'identical', 'optional'],
          optionTranslations: ['更优的', '劣等的/不如的', '相同的', '可选的'],
          answer: 1, evidenceParagraph: 3,
          evidenceSentence: 'This does not mean that digital reading is inherently inferior.',
          explanation: '前两段指出了屏幕阅读的局限，本段转折平衡评价：“这并不意味着数字阅读天生低人一等（inherently inferior）”。'
        },
        {
          id: 'cloze_16', number: 16, type: 'cloze_collocation', stem: 'Blank [16]',
          options: ['scale', 'route', 'limit', 'angle'],
          optionTranslations: ['规模', '路线', '限度', '角度'],
          answer: 0, evidenceParagraph: 3,
          evidenceSentence: 'widened access to knowledge on an unprecedented scale.',
          explanation: 'on an unprecedented scale 为高频考研固定搭配，意为“以前所未有的规模”。'
        },
        {
          id: 'cloze_17', number: 17, type: 'cloze_collocation', stem: 'Blank [17]',
          options: ['break', 'turn', 'slow', 'cool'],
          optionTranslations: ['出故障', '调低/拒绝', '放慢', '冷静'],
          answer: 2, evidenceParagraph: 3,
          evidenceSentence: 'knowing when to skim for quick orientation and when to deliberately slow down.',
          explanation: '与前文 skim for quick orientation（快速扫读）形成反义对照，slow down 意为“主动放慢节奏”。'
        },
        {
          id: 'cloze_18', number: 18, type: 'cloze_vocab', stem: 'Blank [18]',
          options: ['summarize', 'memorize', 'delete', 'advertise'],
          optionTranslations: ['概括/总结', '死记', '删除', '宣传'],
          answer: 0, evidenceParagraph: 3,
          evidenceSentence: 'pausing to summarize each section in one’s own words',
          explanation: 'in one’s own words（用自己的话）与 summarize（概括总结）语义最契合。'
        },
        {
          id: 'cloze_19', number: 19, type: 'cloze_logic', stem: 'Blank [19]',
          options: ['through', 'despite', 'without', 'toward'],
          optionTranslations: ['通过', '尽管', '在不……的情况下', '朝向'],
          answer: 2, evidenceParagraph: 3,
          evidenceSentence: 'can restore depth without sacrificing convenience.',
          explanation: 'restore depth without sacrificing convenience 表示“在不牺牲便利性的前提下恢复阅读深度”。'
        },
        {
          id: 'cloze_20', number: 20, type: 'cloze_vocab', stem: 'Blank [20]',
          options: ['fragile', 'valuable', 'casual', 'temporary'],
          optionTranslations: ['脆弱的', '宝贵的/有价值的', '随意的', '暂时的'],
          answer: 1, evidenceParagraph: 3,
          evidenceSentence: 'protecting unhurried attention may be the most valuable study skill of all.',
          explanation: '全文结尾升华主旨：在崇尚速度的时代，守护从容的专注力或许是最宝贵（valuable）的学习能力。'
        }
      ]
    },
    readingA: [
      {
        id: 'reading_t1',
        label: 'Text 1',
        title: 'The Quiet Rethinking of Shared Micro-Mobility',
        topic: '城市交通与共享微出行',
        paragraphs: [
          'When dockless e-scooters and shared bikes first flooded major cities around 2018, tech investors promised a painless cure for urban gridlock. Within months, however, sidewalks were cluttered with toppled vehicles, emergency rooms reported spikes in minor injuries, and municipal officials scrambled to draft regulations from scratch. Several European capitals eventually banned rental scooters outright, fueling a widespread impression that shared micro-mobility had been little more than a Silicon Valley fad.',
          'Yet a closer look at recent transit data tells a far more nuanced story. In cities that replaced free-for-all deployment with disciplined governance—such as capped fleet sizes, mandatory parking corrals, and integration into public transit cards—ridership has grown steadily while complaints have plunged. Rather than competing with subways and buses, well-managed bike and scooter networks primarily solve the "first-and-last-mile" problem for commuters living just beyond comfortable walking distance from a station.',
          'Equity, however, remains the toughest test. Private operators naturally cluster their fleets in dense business districts and tourist corridors where trips are frequent and profitable. Outer residential neighborhoods, where bus intervals are long and car ownership is expensive, are often left underserved. To correct this imbalance, cities like Lyon and Minneapolis now tie permit renewals to geographic coverage targets, requiring companies to station a minimum share of vehicles in lower-income districts and to offer discounted passes for riders without credit cards.',
          'Financial sustainability is also forcing the industry to mature. Early startups burned through venture capital on fragile consumer-grade hardware that lasted barely a few months on city streets. Survivors have pivoted toward heavier, modular frames with swappable batteries, cutting maintenance costs and carbon footprints alike. Still, urban planners emphasize that hardware alone cannot carry the burden: without protected lanes separated from fast-moving traffic, cautious riders—especially older adults and parents with children—will remain reluctant to participate.',
          'The lesson from the past several years is neither naive enthusiasm nor blanket rejection. Shared micro-mobility works best not as a disruptive substitute for public infrastructure, but as a modest, carefully regulated extension of it. When cities treat streets as shared civic assets rather than testing grounds for private apps, two-wheeled transit quietly fulfills its original promise.'
        ],
        translations: [
          '2018年前后，无桩电动滑板车与共享单车初入各大城市时，科技投资人曾宣称这是治愈城市拥堵的无痛良方。然而短短几个月内，人行道便被倾倒的车辆挤满，急诊室轻微外伤激增，市政官员不得不仓促从零起草监管规则。几座欧洲首都最终干脆全面禁停租赁滑板车，令外界普遍以为共享微出行不过是硅谷的一阵虚火。',
          '然而仔细审视近期交通数据，呈现出的图景要复杂得多。在用规范治理取代野蛮投放的城市——例如限制车辆总量、划定强制停车框并与公交卡打通——骑行量稳步增长，投诉量却大幅回落。管理得当的单车与滑板车网络并非与地铁公交抢客，而是主要解决住在离站点略超舒适步行距离的通勤者的“最后一公里”难题。',
          '不过，公平性依然是最棘手的考验。私营运营商天然会把车辆集中在高频盈利的核心商圈与旅游廊道，而公交间隔长、养车成本高的外围居住区却常常服务不足。为纠正这种失衡，里昂和明尼阿波利斯等城市如今将牌照续期与地理覆盖指标挂钩，要求企业在低收入片区保持最低配车比例，并为无信用卡乘客提供优惠通票。',
          '财务可持续性也在倒逼行业走向成熟。早期创业公司把风投资金烧在脆弱的消费级硬件上，上街没几个月就报废。活下来的企业转向更结实、可换电的模块化车架，同时压低了运维成本与碳足迹。即便如此，城市规划师仍强调单靠硬件撑不起全局：若缺少与快车流隔离的受保护车道，谨慎型骑行者——尤其是长者和带娃家长——依然会望而却步。',
          '过去几年的教训既非盲目乐观，也非一棍子打死。共享微出行最理想的角色并非颠覆性的公共设施替代品，而是其克制且受规范的延伸。当城市把街道视为共享公共资产而非商业应用的试验场时，两轮出行才会悄然兑现最初的承诺。'
        ],
        questions: [
          {
            id: 'r1_1', number: 21, type: 'detail',
            stem: 'What led to the widespread impression that shared micro-mobility was merely a fad?',
            options: [
              'The sharp drop in venture capital across Silicon Valley.',
              'Disorderly early rollouts and strict bans in several European capitals.',
              'Stiff resistance from subway and bus operators.',
              'Lack of interest among commuters in dense business districts.'
            ],
            questionTranslation: '是什么导致人们普遍认为共享微出行只是一阵风潮？',
            answer: 1, evidenceParagraph: 0,
            evidenceSentence: 'Several European capitals eventually banned rental scooters outright, fueling a widespread impression that shared micro-mobility had been little more than a Silicon Valley fad.',
            explanation: '首段指出无序投放引发人行道拥堵、受伤增多，多座欧洲首都随后全面禁令，从而助长了“不过是一阵风潮”的印象。'
          },
          {
            id: 'r1_2', number: 22, type: 'detail',
            stem: 'According to Paragraph 2, well-regulated shared bikes and scooters mainly serve to ______.',
            options: [
              'replace overloaded subway lines during rush hours',
              'attract tourists away from crowded downtown streets',
              'bridge short gaps between residences and transit stations',
              'lower the operating budgets of municipal bus agencies'
            ],
            questionTranslation: '根据第二段，管理良好的共享单车和滑板车主要用于什么？',
            answer: 2, evidenceParagraph: 1,
            evidenceSentence: 'well-managed bike and scooter networks primarily solve the "first-and-last-mile" problem for commuters living just beyond comfortable walking distance from a station.',
            explanation: '第二段明确指出它们并非替代地铁公交，而是解决通勤者家与车站之间的“第一/最后一公里”短距离接驳。'
          },
          {
            id: 'r1_3', number: 23, type: 'inference',
            stem: 'Why do Lyon and Minneapolis link permit renewals to geographic coverage targets?',
            options: [
              'To encourage companies to abandon downtown tourist corridors.',
              'To ensure outer and lower-income communities receive fair access.',
              'To push smaller startups out of the municipal transit market.',
              'To persuade commuters without cars to apply for credit cards.'
            ],
            questionTranslation: '为什么里昂和明尼阿波利斯将牌照续期与地理覆盖目标挂钩？',
            answer: 1, evidenceParagraph: 2,
            evidenceSentence: 'To correct this imbalance, cities like Lyon and Minneapolis now tie permit renewals to geographic coverage targets, requiring companies to station a minimum share of vehicles in lower-income districts',
            explanation: '第三段说明私营企业偏重繁华商圈而忽视外围与低收入社区，此举正是为纠正不公平、保障覆盖面。'
          },
          {
            id: 'r1_4', number: 24, type: 'detail',
            stem: 'What do urban planners see as a major barrier to attracting more cautious riders?',
            options: [
              'High rental prices for modular electric scooters.',
              'The short lifespan of swappable batteries.',
              'The absence of dedicated lanes separated from fast traffic.',
              'Overly complicated registration rules on public transit cards.'
            ],
            questionTranslation: '城市规划师认为吸引谨慎型骑行者的主要障碍是什么？',
            answer: 2, evidenceParagraph: 3,
            evidenceSentence: 'without protected lanes separated from fast-moving traffic, cautious riders—especially older adults and parents with children—will remain reluctant to participate.',
            explanation: '第四段末句直接点出：若没有与快速车流隔开的保护车道，老人与家长等谨慎群体仍不愿使用。'
          },
          {
            id: 'r1_5', number: 25, type: 'attitude',
            stem: 'Which of the following best describes the author’s view of shared micro-mobility?',
            options: [
              'It works effectively when integrated as a regulated supplement to public transit.',
              'It will inevitably replace conventional buses once hardware improves.',
              'It should be operated solely by private apps without municipal limits.',
              'It creates more civic costs than benefits in most modern cities.'
            ],
            questionTranslation: '以下哪项最准确概括了作者对共享微出行的看法？',
            answer: 0, evidenceParagraph: 4,
            evidenceSentence: 'Shared micro-mobility works best not as a disruptive substitute for public infrastructure, but as a modest, carefully regulated extension of it.',
            explanation: '尾段主旨明确：既不盲目鼓吹也不全盘否定，作为公共交通受规范的延伸与补充最能发挥价值。'
          }
        ]
      },
      {
        id: 'reading_t2',
        label: 'Text 2',
        title: 'AI Triage Tools and the Human Side of Medicine',
        topic: '医疗 AI 与医患沟通',
        paragraphs: [
          'Walk into a busy community clinic today and you may notice physicians spending almost as much time typing into electronic health records as looking at their patients. Over the past two years, hospitals have begun deploying ambient AI scribes and symptom-triage assistants designed to lift this administrative load. Early trials look promising: doctors report leaving work earlier, and summary notes are often more structured than hurried handwritten entries.',
          'Still, clinicians who use these systems daily point out that automation rarely eliminates work; more often, it changes the shape of vigilance. When an algorithm drafts a patient summary or flags a likely diagnosis, the physician must verify every detail for subtle omissions or "plausible-sounding" hallucinations. Catching an error buried inside fluent prose can be mentally harder than writing a brief note from scratch—a phenomenon human-factors specialists call automation complacency.',
          'The stakes are especially clear in triage, where software helps decide which patients need urgent care and which can safely wait. Trained predominantly on historical hospital records, predictive models risk inheriting long-standing blind spots. If certain rural or elderly groups historically visited clinics less often due to transport barriers, an algorithm that equates fewer past visits with lower medical risk may systematically downplay their symptoms.',
          'Rather than halting adoption, leading health systems are experimenting with "human-in-the-loop" safeguards. At a network of teaching hospitals in Ontario, AI drafts remain strictly advisory and highlight the exact sentences from patient transcripts that support each suggestion, allowing doctors to trace conclusions in seconds. Nurses also participate in quarterly audits that compare algorithmic urgency scores against actual clinical outcomes across age and income brackets.',
          'Ultimately, patients rarely judge medical care solely by diagnostic speed. They notice whether a clinician pauses to listen, explains uncertainty honestly, and treats them as individuals rather than data points. If AI tools are designed to buy back that human attention—rather than merely squeeze extra appointments into an already packed schedule—technology may help medicine become more personal, not less.'
        ],
        translations: [
          '如今走进一家繁忙的社区诊所，你会发现医生敲击电子病历的时间几乎与注视患者一样多。过去两年里，医院开始部署环境式 AI 病历助手和症状分诊工具以减轻行政负担。早期试验颇具前景：医生反馈下班更早了，生成的摘要笔记也往往比匆忙手写更有条理。',
          '不过，每天使用这些系统的临床医生指出，自动化很少真正消灭工作，更多时候只是改变了警惕的形式。当算法起草病历摘要或标出疑似诊断时，医生必须核对每一处细节，防范细微遗漏或“听起来很合理”的幻觉。在流畅文本中揪出暗藏错误，在脑力上有时比从头简写更费神——人因工程专家称之为“自动化自满”。',
          '这种风险在分诊环节尤为明显，软件在此协助决定谁需紧急救治、谁可安全候诊。由于模型主要基于历史就医记录训练，很可能会继承由来已久的盲区。如果某些农村或老年群体过去因交通障碍较少就诊，把“历史就诊少”等同于“健康风险低”的算法就可能系统性地低估他们的症状。',
          '领先医疗机构并未因此叫停应用，而是探索“人在回路”的安全护栏。在安大略省的一组教学医院中，AI 草案严格限定为参考建议，并高亮标注患者原话中支撑每条判断的具体句子，方便医生几秒内溯源核查。护士还参与季度审计，按年龄和收入分层比对算法紧急度评分与真实临床结局。',
          '归根结底，患者很少仅以诊断速度评判医疗质量。他们会在意医生是否停下来倾听、坦诚解释不确定性，以及是否把自己当成鲜活的人而非数据点。如果 AI 工具旨在为医生赎回这份人文专注——而不仅仅是在排满的日程里多塞几个号——技术或许能让医学更有温度，而非更加冰冷。'
        ],
        questions: [
          {
            id: 'r2_1', number: 26, type: 'detail',
            stem: 'What problem were ambient AI scribes originally introduced to address?',
            options: [
              'Shortages of rural clinic buildings.',
              'Heavy documentation workloads distracting doctors from patients.',
              'Patients’ unwillingness to share symptom histories.',
              'High fees charged by teaching hospitals.'
            ],
            questionTranslation: '环境式 AI 病历助手最初引入是为了解决什么问题？',
            answer: 1, evidenceParagraph: 0,
            evidenceSentence: 'physicians spending almost as much time typing into electronic health records as looking at their patients... designed to lift this administrative load.',
            explanation: '首段说明医生花大量时间录入电子病历，AI 病历助手就是为了缓解这类文书行政负担。'
          },
          {
            id: 'r2_2', number: 27, type: 'vocab',
            stem: 'The phrase "automation complacency" (Para. 2) most probably refers to ______.',
            options: [
              'clinicians’ growing confidence in handwritten notes',
              'reduced critical alertness caused by fluent machine outputs',
              'hospital managers’ refusal to pay for software updates',
              'patients’ satisfaction with faster digital check-ins'
            ],
            questionTranslation: '第二段中的“automation complacency”最可能指什么？',
            answer: 1, evidenceParagraph: 1,
            evidenceSentence: 'Catching an error buried inside fluent prose can be mentally harder than writing a brief note from scratch—a phenomenon human-factors specialists call automation complacency.',
            explanation: '由破折号前文可知，流利合理的机器草稿会让人放松审慎核查，难以发现暗藏错误，即“过度依赖自动化导致的警惕下降”。'
          },
          {
            id: 'r2_3', number: 28, type: 'inference',
            stem: 'Why might a triage algorithm underestimate risks for some rural or elderly patients?',
            options: [
              'Their symptoms are usually milder than those of younger urban residents.',
              'They prefer private telehealth apps over community clinics.',
              'Historical visit data may reflect access barriers rather than true health needs.',
              'Nurses rarely record their medical history in electronic files.'
            ],
            questionTranslation: '为什么分诊算法可能会低估部分农村或老年患者的风险？',
            answer: 2, evidenceParagraph: 2,
            evidenceSentence: 'If certain rural or elderly groups historically visited clinics less often due to transport barriers, an algorithm that equates fewer past visits with lower medical risk may systematically downplay their symptoms.',
            explanation: '第三段指出历史就诊少可能是交通不便造成，而非真的健康，算法直接关联“少就诊=低风险”就会产生系统性误判。'
          },
          {
            id: 'r2_4', number: 29, type: 'detail',
            stem: 'How do Ontario teaching hospitals help doctors verify AI-generated drafts quickly?',
            options: [
              'By banning AI use during emergency triage shifts.',
              'By requiring patients to edit their own medical transcripts.',
              'By linking each AI suggestion to the exact source lines in transcripts.',
              'By replacing quarterly nurse audits with automated checks.'
            ],
            questionTranslation: '安大略省的教学医院如何帮助医生快速核验 AI 生成的草稿？',
            answer: 2, evidenceParagraph: 3,
            evidenceSentence: 'AI drafts remain strictly advisory and highlight the exact sentences from patient transcripts that support each suggestion, allowing doctors to trace conclusions in seconds.',
            explanation: '第四段明确提到高亮患者原话中支撑建议的具体句子，使医生能在数秒内完成溯源核查。'
          },
          {
            id: 'r2_5', number: 30, type: 'main_idea',
            stem: 'What is the author’s closing warning regarding the deployment of medical AI?',
            options: [
              'Saved time should deepen human care instead of merely increasing appointment volume.',
              'Diagnostic speed will soon matter more to patients than bedside empathy.',
              'Clinicians should write all patient notes manually to avoid legal disputes.',
              'Community clinics lack the funding required to audit AI software.'
            ],
            questionTranslation: '作者在结尾就医疗 AI 的部署提出了什么提醒？',
            answer: 0, evidenceParagraph: 4,
            evidenceSentence: 'If AI tools are designed to buy back that human attention—rather than merely squeeze extra appointments into an already packed schedule—technology may help medicine become more personal, not less.',
            explanation: '尾段强调 AI 省下的时间应用于换回医生的人文倾听与沟通，而非只为往日程里塞更多挂号量。'
          }
        ]
      },
      {
        id: 'reading_t3',
        label: 'Text 3',
        title: 'How Independent Bookshops Reinvented Themselves as Third Spaces',
        topic: '独立书店与社区第三空间',
        paragraphs: [
          'For nearly twenty years, retail analysts wrote obituaries for the independent bookstore. Faced with deep online discounts, overnight delivery, and rising urban rents, small bookshops appeared structurally doomed. Yet over the past five years, industry associations in North America, Britain, and East Asia have recorded a surprising rebound: hundreds of new neighborhood bookshops have opened, many run by younger owners who never experienced the pre-internet book trade.',
          'Crucially, these survivors are no longer trying to out-stock online megastores. Instead, they treat curation as their core product. A cramped shop holding six thousand carefully chosen titles can feel far less overwhelming than an algorithmic list of six million. Handwritten shelf cards—offering candid praise or playful warnings from staff—restore the pleasure of serendipitous discovery that recommendation engines, which mostly echo a buyer’s past clicks, rarely replicate.',
          'Equally vital is the transformation of bookstores into civic "third spaces"—welcoming gathering spots distinct from home and work. Evening author talks, translation workshops, neighborhood book swaps, and quiet late-night reading hours turn occasional shoppers into loyal regulars. While coffee counters and stationery often supply higher profit margins than paperbacks alone, owners note that books remain the cultural anchor giving the space its distinctive calm.',
          'This revival is not without friction. Social media fame can bring a sudden wave of visitors more eager to photograph aesthetic bookshelves than to browse or buy, leaving staff exhausted and shelves untouched. Meanwhile, landlords seeing increased foot traffic sometimes hike lease renewals sharply, threatening the very cultural anchors that made a street attractive in the first place. Some municipalities have responded by classifying long-standing bookshops as neighborhood cultural assets eligible for modest rent relief.',
          'Independent bookshops will never recapture their twentieth-century monopoly over book distribution, nor do they need to. Their resilience proves that commerce is not purely about frictionless logistics; when digital life grows louder and more transactional, physical spaces built around shared curiosity hold a durable appeal.'
        ],
        translations: [
          '近二十年来，零售分析师一直在为独立书店撰写讣告。面对线上大幅折扣、次日达物流和不断攀升的城市租金，小书店看似结构性注定消亡。然而过去五年间，北美、英国与东亚的行业协会均记录到出人意料的反弹：数百家社区新书店开业，其中不少主理人是压根没经历过前互联网图书时代的年轻人。',
          '关键在于，这些幸存者不再试图在库存规模上与线上巨头硬拼，而是把“选品策展”当作核心产品。一家仅陈列六千本精选好书的紧凑小店，远比塞满六百万本书的算法清单更让人轻松。店员手写的书架推荐卡——带着真诚赞美或俏皮避坑提示——重拾了偶遇惊喜的乐趣，而往往只复读过往点击记录的推荐算法很难复制这种体验。',
          '同样关键的是书店向城市“第三空间”的转型——独立于家庭与职场之外的友好聚会场所。夜间作者分享会、翻译工作坊、邻里换书与安静的深夜阅读时段，将偶发顾客转化为忠实常客。尽管咖啡吧台与文创常比纯平装书利润更高，店主们仍指出，书籍才是赋予空间独特静谧感的文化锚点。',
          '这场复兴也伴随摩擦。社交媒体走红可能带来一波急于打卡拍美照、却无心翻书购买的客流，让店员精疲力竭而书籍原封不动。同时，看到人流见涨的房东有时会大幅提高续租价格，反过来威胁当初让这条街充满魅力的文化地标。一些市政府已开始将老牌书店认定为社区文化资产，给予适度租金减免。',
          '独立书店永远不会夺回二十世纪在图书发行上的垄断地位，也无需如此。它们的韧性证明商业并非只关乎零摩擦物流；当数字生活愈发喧嚣和功利化，围绕共同好奇心搭建的实体空间拥有持久的吸引力。'
        ],
        questions: [
          {
            id: 'r3_1', number: 31, type: 'detail',
            stem: 'How do modern independent bookstores differentiate themselves from online megastores?',
            options: [
              'By matching overnight delivery speeds in urban neighborhoods.',
              'By focusing on thoughtful curation and personal staff recommendations.',
              'By stocking millions of rare academic titles unavailable online.',
              'By eliminating stationery and coffee sales to stay focused on books.'
            ],
            questionTranslation: '当代独立书店如何与线上图书巨头形成差异化？',
            answer: 1, evidenceParagraph: 1,
            evidenceSentence: 'Instead, they treat curation as their core product... Handwritten shelf cards—offering candid praise or playful warnings from staff—restore the pleasure of serendipitous discovery',
            explanation: '第二段指出独立书店不拼库存总量，而是以精选策展（curation）和手写店员推荐卡打造偶遇体验。'
          },
          {
            id: 'r3_2', number: 32, type: 'inference',
            stem: 'According to Paragraph 2, what is a limitation of online recommendation engines?',
            options: [
              'They charge independent publishers excessive listing fees.',
              'They tend to repeat a user’s existing tastes rather than spark surprise.',
              'They display too many handwritten reviews from anonymous readers.',
              'They fail to update stock levels for newly released paperbacks.'
            ],
            questionTranslation: '根据第二段，线上推荐引擎的一个局限是什么？',
            answer: 1, evidenceParagraph: 1,
            evidenceSentence: 'recommendation engines, which mostly echo a buyer’s past clicks, rarely replicate.',
            explanation: '定语从句点出算法推荐大多只回响用户过去的点击偏好（echo a buyer’s past clicks），难以带来跳出舒适圈的偶遇惊喜。'
          },
          {
            id: 'r3_3', number: 33, type: 'detail',
            stem: 'What role do books play even when coffee and stationery bring higher profit margins?',
            options: [
              'They qualify shops for tax-free online distribution.',
              'They serve as the cultural core that defines the space’s calm identity.',
              'They help reduce the workload of evening event organizers.',
              'They discourage social media tourists from taking photographs.'
            ],
            questionTranslation: '即便咖啡与文创利润更高，书籍依然扮演着什么角色？',
            answer: 1, evidenceParagraph: 2,
            evidenceSentence: 'owners note that books remain the cultural anchor giving the space its distinctive calm.',
            explanation: '第三段末句明确说明：书籍仍然是赋予空间独特宁静气质的文化锚点（cultural anchor）。'
          },
          {
            id: 'r3_4', number: 34, type: 'detail',
            stem: 'Which two challenges are mentioned in Paragraph 4 as threatening the bookstore rebound?',
            options: [
              'Declining literacy rates and rising printing paper costs.',
              'Photo-focused viral crowds and steep rent increases upon renewal.',
              'Strict municipal noise rules and shortages of young managers.',
              'Competition from public libraries and free e-book downloads.'
            ],
            questionTranslation: '第四段提到了哪两大威胁书店复兴的挑战？',
            answer: 1, evidenceParagraph: 3,
            evidenceSentence: 'Social media fame can bring a sudden wave of visitors more eager to photograph aesthetic bookshelves than to browse or buy... landlords seeing increased foot traffic sometimes hike lease renewals sharply',
            explanation: '第四段并列指出两大挑战：只拍照不买书的网红客流，以及房东趁客流上涨大幅涨租。'
          },
          {
            id: 'r3_5', number: 35, type: 'main_idea',
            stem: 'What broader insight does the author draw from the resilience of independent bookshops?',
            options: [
              'Digital retail will gradually lose ground to traditional neighborhood stores.',
              'Consumers still value tangible, curiosity-driven community spaces beyond convenience.',
              'Government rent subsidies are the only reliable way to sustain small businesses.',
              'Young entrepreneurs should avoid markets dominated by tech platforms.'
            ],
            questionTranslation: '作者从独立书店的韧性中提炼出了什么更深层的洞见？',
            answer: 1, evidenceParagraph: 4,
            evidenceSentence: 'commerce is not purely about frictionless logistics; when digital life grows louder and more transactional, physical spaces built around shared curiosity hold a durable appeal.',
            explanation: '尾段升华观点：商业不止于无摩擦物流，围绕共同好奇心建立的实体社区空间在喧嚣数字时代仍具长久吸引力。'
          }
        ]
      },
      {
        id: 'reading_t4',
        label: 'Text 4',
        title: 'The Hidden Friction Behind the Four-Day Workweek',
        topic: '四天工作制与职场效率',
        paragraphs: [
          'Over the past three years, high-profile trials of the four-day workweek in Britain, Iceland, and Japan have produced eye-catching headlines. Participating companies reported lower staff turnover, sharper declines in burnout, and stable or slightly higher revenue—all while preserving full pay. To many advocates, the conclusion seemed airtight: trimming one workday forces organizations to ditch pointless meetings and unlock hidden productivity.',
          'Yet longitudinal follow-ups conducted twelve to eighteen months after those pilots ended reveal a subtler reality. While a majority of firms kept some version of reduced hours, roughly a third quietly modified or scaled back the policy. The primary culprit was not employee laziness, but "work intensification." When teams try to pack five days of client expectations into four days without redesigning workflows, remaining workdays grow relentlessly compressed, leaving little breathing room for informal mentoring or creative reflection.',
          'The impact also varies sharply by job function. Software engineers and analysts who control their own deep-work blocks often thrived by batching emails and automating routine reports. By contrast, customer-support staff, hospital schedulers, and small manufacturing teams—whose value depends on continuous availability rather than solitary output—found that shorter weeks required hiring additional coverage or rotating days off, which raised payroll complexity.',
          'Interestingly, the most successful adopters treated the four-day pilot less as a calendar gimmick and more as an organizational audit. Before shortening hours, they mapped where time actually leaked: unclear approval chains, overly broad meeting invitations, and constant after-hours chat pings. Several firms discovered that adopting "quiet mornings" and trimming recurring meetings by half yielded nearly all the morale gains even when a strict four-day schedule proved impractical for client-facing units.',
          'The debate over shorter workweeks ultimately exposes a deeper truth about modern labor. Hours logged at a desk have always been a clumsy proxy for value created, yet simply slicing twenty percent off the clock does not magically cure disorganized management. Sustainable relief from burnout requires rethinking how work is structured, not merely compressing the same habits into fewer days.'
        ],
        translations: [
          '过去三年里，英国、冰岛和日本备受瞩目的四天工作制试点屡登头条。参与企业普遍报告员工流失率下降、职业倦怠显著缓解，同时在维持全薪的情况下营收持平甚至微增。在许多倡导者看来，结论似乎无懈可击：裁掉一个工作日能倒逼组织砍掉无效会议，释放隐藏生产力。',
          '然而在试点结束十二至十八个月后的追踪调查，却揭示了更为微妙的现实。尽管多数公司保留了某种形式的缩减工时方案，约三分之一的企业却悄然修改甚至回调了政策。头号元凶并非员工懈怠，而是“工作高密度化”。当团队在未重构流程的前提下把五天的客户预期硬塞进四天里，剩下的工作日就会变得高度压缩，几乎不留非正式带教或创意沉思的喘息空间。',
          '不同岗位受到的影响也差异显著。能自主掌控深度工作时段的软件工程师和分析师，常通过批量处理邮件和自动化常规报表游刃有余；相比之下，客服人员、医院排班员和小型制造团队——其价值取决于持续在岗响应而非独立产出——发现缩短工时必须额外招人补位或轮休，从而推高了人力排班复杂度。',
          '有趣的是，最成功的践行者并不把四天试点当成日历噱头，而是当成一次组织审计。缩短工时前，他们先梳理时间究竟漏在哪里：模糊的审批链、冗余的参会名单以及下班后不断的群消息提醒。多家公司发现，即便面向客户的部门无法严格实行四天制，推行“无干扰上午”并把例会砍半也能带来几乎同等的士气提升。',
          '关于缩短工作周的争论，归根结底揭示了现代劳动的深层真相。坐在工位上的时长历来是衡量产出价值的笨拙替代指标，但仅仅砍掉两成工时并不会神奇地治好混乱的管理。想持续缓解倦怠，必须重构工作组织方式，而不是把旧习惯硬生生压缩进更少的天数里。'
        ],
        questions: [
          {
            id: 'r4_1', number: 36, type: 'detail',
            stem: 'What made early four-day workweek trials look overwhelmingly successful?',
            options: [
              'Companies cut employee pay proportionally to save labor costs.',
              'Burnout and turnover fell while revenue remained stable or grew.',
              'Clients agreed to wait longer for responses on Fridays.',
              'Governments subsidized firms that eliminated weekly meetings.'
            ],
            questionTranslation: '是什么让早期的四天工作制试点看起来大获成功？',
            answer: 1, evidenceParagraph: 0,
            evidenceSentence: 'Participating companies reported lower staff turnover, sharper declines in burnout, and stable or slightly higher revenue—all while preserving full pay.',
            explanation: '首段直接列出早期亮眼数据：流失率降、倦怠降、全薪下营收持平或微涨。'
          },
          {
            id: 'r4_2', number: 37, type: 'detail',
            stem: 'Why did roughly a third of participating firms later adjust or scale back the policy?',
            options: [
              'Employees used the extra day off to take competing jobs.',
              'Compressing five days of work into four intensified daily stress and cut mentoring time.',
              'Software engineers objected to automating routine reports.',
              'Labor unions preferred traditional five-day overtime pay.'
            ],
            questionTranslation: '为什么约三分之一的参与企业后来调整或收缩了该政策？',
            answer: 1, evidenceParagraph: 1,
            evidenceSentence: 'The primary culprit was not employee laziness, but "work intensification." When teams try to pack five days of client expectations into four days without redesigning workflows, remaining workdays grow relentlessly compressed',
            explanation: '第二段明确指出主因是“工作高密度化（work intensification）”，把五天活硬塞进四天挤压了带教和思考空间。'
          },
          {
            id: 'r4_3', number: 38, type: 'inference',
            stem: 'What distinguishes customer-support staff from software engineers in Paragraph 3?',
            options: [
              'Customer-support teams rely more on continuous real-time availability.',
              'Software engineers generally face tighter client deadlines.',
              'Customer-support staff rarely attend recurring internal meetings.',
              'Software engineers require rotating shift schedules to stay productive.'
            ],
            questionTranslation: '根据第三段，客服人员与软件工程师的区别在于？',
            answer: 0, evidenceParagraph: 2,
            evidenceSentence: 'customer-support staff, hospital schedulers, and small manufacturing teams—whose value depends on continuous availability rather than solitary output',
            explanation: '第三段通过对比说明：工程师靠独立深度产出，而客服等岗位价值依赖持续在线响应（continuous availability）。'
          },
          {
            id: 'r4_4', number: 39, type: 'detail',
            stem: 'What did the most successful adopters do before shortening employee hours?',
            options: [
              'They outsourced all client-facing communication overseas.',
              'They audited and eliminated sources of wasted organizational time.',
              'They replaced full-time staff with rotating part-time workers.',
              'They banned internal email throughout the entire workweek.'
            ],
            questionTranslation: '最成功的采纳企业在缩短工时前做了什么？',
            answer: 1, evidenceParagraph: 3,
            evidenceSentence: 'Before shortening hours, they mapped where time actually leaked: unclear approval chains, overly broad meeting invitations, and constant after-hours chat pings.',
            explanation: '第四段指出成功企业将试点视为组织审计，提前排查并治理审批慢、会议多、下班群轰炸等时间漏洞。'
          },
          {
            id: 'r4_5', number: 40, type: 'main_idea',
            stem: 'Which statement best captures the main message of the final paragraph?',
            options: [
              'Long desk hours remain the most reliable indicator of employee dedication.',
              'True burnout relief depends on redesigning workflows rather than merely cutting days.',
              'Four-day workweeks are fundamentally unsuited to modern service economies.',
              'Managers should focus on strict time-tracking software before testing flexible hours.'
            ],
            questionTranslation: '哪项陈述最准确概括了最后一段的核心观点？',
            answer: 1, evidenceParagraph: 4,
            evidenceSentence: 'Sustainable relief from burnout requires rethinking how work is structured, not merely compressing the same habits into fewer days.',
            explanation: '尾段收束全文：可持续缓解倦怠关键在于重构工作方式，而非把糟糕旧习惯硬塞进更少工作日。'
          }
        ]
      }
    ],
    newType: {
      title: 'Building a Practical Right-to-Repair Economy',
      topic: '循环经济与电子产品维修权',
      subtype: 'headings',
      directions: 'Read the following text and choose the most suitable heading from A–G for each of the five paragraphs (41–45). There are two extra choices you do not need to use. (10 points)',
      paragraphs: [
        'For decades, consumers who bought a toaster, watch, or radio expected it to last through occasional fixes at a corner workshop. Today, glued batteries, proprietary screws, and software locks routinely turn minor component wear into a total replacement purchase. Environmental agencies estimate that global electronic waste now exceeds sixty million tons annually, with less than a quarter formally recycled.',
        'In response, lawmakers across the European Union and several U.S. states have passed "right-to-repair" rules requiring manufacturers to supply spare parts, diagnostic manuals, and fair pricing to independent shops for seven to ten years after a product leaves the market. Rather than letting warranties dictate a device’s lifespan, these statutes aim to make repair the default, affordable option again.',
        'Hardware manufacturers initially warned that broader repair access would threaten trade secrets, compromise cybersecurity, and expose amateur tinkerers to battery hazards. Yet real-world experience in regions with standardized repair manuals has shown that transparent safety guides and certified part supply chains actually reduce unsafe improvised fixes rather than increasing them.',
        'Still, legal access to parts accomplishes little if nobody knows how to perform the repairs. Decades of disposable electronics shrank the pool of skilled technicians, leaving many towns without a single appliance repair shop. Community colleges and civic "repair cafés" are now stepping in, pairing retired electricians with young trainees to rebuild local diagnostic skills and create steady green jobs.',
        'Ultimately, consumers themselves hold decisive leverage through purchasing choices. France’s mandatory "repairability index"—a simple score out of ten printed beside price tags on phones and laptops—has already nudged major brands to redesign housings with standard screws and replaceable batteries just to avoid losing shelf appeal against better-scoring rivals.'
      ],
      translations: [
        '几十年来，买烤面包机、手表或收音机的消费者都默认它们能在街角维修店修修补补用很久。如今，胶水封死的电池、专用异形螺丝与软件锁，动辄把小零件磨损变成整机报废换新。环保机构估算全球年电子垃圾已超六千万吨，而正规回收率不足四分之一。',
        '作为回应，欧盟及美国多个州的立法者通过了“维修权”法规，要求厂商在产品停售后七至十年内，以合理价格向独立维修店提供备件与诊断手册。这些法规不愿再由保修期决定设备寿命，而是力图让“维修”重新成为默认且负担得起的选择。',
        '硬件厂商起初警告，放开维修权限会威胁商业机密、危及网络安全，并让业余动手者面临电池风险。然而实行标准化维修手册地区的现实经验表明，透明的安全指南与认证配件供应链反而减少了危险的土法改装，而非增加隐患。',
        '不过，如果没人会修，光有法律保障配件供应也收效甚微。数十年的快消电子模式令熟练技师队伍大幅萎缩，许多城镇甚至找不到一家家电维修铺。社区学院和公益“维修咖啡馆”正补位发力，让退休电工结对指导年轻学徒，重建本土诊断技能并创造稳定的绿色就业。',
        '归根结底，消费者通过购买决策掌握着决定性筹码。法国强制推行的“可维修性指数”——印在手机与笔记本价签旁的十分制简明评分——已促使大牌厂商主动改用标准螺丝与可换电池设计机身，以免在货架上输给评分更高的竞争对手。'
      ],
      optionBank: [
        { key: 'A', text: 'Addressing corporate safety worries with transparent standards', translation: '以透明标准回应企业的安全担忧' },
        { key: 'B', text: 'How a culture of unrepairable gadgets fuels electronic waste', translation: '不可维修产品文化如何助长电子垃圾' },
        { key: 'C', text: 'Why recycling rare metals has become cheaper than repair', translation: '为何回收稀有金属已比维修更便宜（干扰项）' },
        { key: 'D', text: 'Rebuilding the technician workforce needed to fix devices', translation: '重建维修设备所需的技师人才队伍' },
        { key: 'E', text: 'Using transparent ratings to steer market demand toward durability', translation: '以透明评分引导市场需求转向耐用设计' },
        { key: 'F', text: 'New laws requiring long-term access to parts and repair manuals', translation: '要求长期提供配件与手册的新法规' },
        { key: 'G', text: 'Banning independent repair shops from selling used components', translation: '禁止独立维修店出售二手零件（干扰项）' }
      ],
      questions: [
        {
          id: 'nt_1', number: 41, type: 'new_headings', stem: 'Paragraph 1',
          options: [
            'Addressing corporate safety worries with transparent standards',
            'How a culture of unrepairable gadgets fuels electronic waste',
            'Why recycling rare metals has become cheaper than repair',
            'Rebuilding the technician workforce needed to fix devices',
            'Using transparent ratings to steer market demand toward durability',
            'New laws requiring long-term access to parts and repair manuals',
            'Banning independent repair shops from selling used components'
          ],
          questionTranslation: '为第 1 段选择最贴切的小标题',
          answer: 1, evidenceParagraph: 0,
          evidenceSentence: 'glued batteries, proprietary screws, and software locks routinely turn minor component wear into a total replacement purchase. Environmental agencies estimate that global electronic waste now exceeds sixty million tons annually',
          explanation: '第 1 段通过今昔对比指出胶封电池、软件锁等不可修设计导致电子垃圾激增，精准对应 [B]。'
        },
        {
          id: 'nt_2', number: 42, type: 'new_headings', stem: 'Paragraph 2',
          options: [
            'Addressing corporate safety worries with transparent standards',
            'How a culture of unrepairable gadgets fuels electronic waste',
            'Why recycling rare metals has become cheaper than repair',
            'Rebuilding the technician workforce needed to fix devices',
            'Using transparent ratings to steer market demand toward durability',
            'New laws requiring long-term access to parts and repair manuals',
            'Banning independent repair shops from selling used components'
          ],
          questionTranslation: '为第 2 段选择最贴切的小标题',
          answer: 5, evidenceParagraph: 1,
          evidenceSentence: 'lawmakers across the European Union and several U.S. states have passed "right-to-repair" rules requiring manufacturers to supply spare parts, diagnostic manuals, and fair pricing',
          explanation: '第 2 段围绕欧美新立法强制要求 7–10 年备件与维修手册供应展开，精准对应 [F]。'
        },
        {
          id: 'nt_3', number: 43, type: 'new_headings', stem: 'Paragraph 3',
          options: [
            'Addressing corporate safety worries with transparent standards',
            'How a culture of unrepairable gadgets fuels electronic waste',
            'Why recycling rare metals has become cheaper than repair',
            'Rebuilding the technician workforce needed to fix devices',
            'Using transparent ratings to steer market demand toward durability',
            'New laws requiring long-term access to parts and repair manuals',
            'Banning independent repair shops from selling used components'
          ],
          questionTranslation: '为第 3 段选择最贴切的小标题',
          answer: 0, evidenceParagraph: 2,
          evidenceSentence: 'Hardware manufacturers initially warned that broader repair access would threaten trade secrets, compromise cybersecurity... transparent safety guides and certified part supply chains actually reduce unsafe improvised fixes',
          explanation: '第 3 段先述厂商关于安全与泄密的顾虑，再用透明标准与认证配件的实践结果加以回应，精准对应 [A]。'
        },
        {
          id: 'nt_4', number: 44, type: 'new_headings', stem: 'Paragraph 4',
          options: [
            'Addressing corporate safety worries with transparent standards',
            'How a culture of unrepairable gadgets fuels electronic waste',
            'Why recycling rare metals has become cheaper than repair',
            'Rebuilding the technician workforce needed to fix devices',
            'Using transparent ratings to steer market demand toward durability',
            'New laws requiring long-term access to parts and repair manuals',
            'Banning independent repair shops from selling used components'
          ],
          questionTranslation: '为第 4 段选择最贴切的小标题',
          answer: 3, evidenceParagraph: 3,
          evidenceSentence: 'Decades of disposable electronics shrank the pool of skilled technicians... Community colleges and civic "repair cafés" are now stepping in... to rebuild local diagnostic skills',
          explanation: '第 4 段核心讨论维修技师人才断层以及社区学院与维修咖啡馆重启技能培训，精准对应 [D]。'
        },
        {
          id: 'nt_5', number: 45, type: 'new_headings', stem: 'Paragraph 5',
          options: [
            'Addressing corporate safety worries with transparent standards',
            'How a culture of unrepairable gadgets fuels electronic waste',
            'Why recycling rare metals has become cheaper than repair',
            'Rebuilding the technician workforce needed to fix devices',
            'Using transparent ratings to steer market demand toward durability',
            'New laws requiring long-term access to parts and repair manuals',
            'Banning independent repair shops from selling used components'
          ],
          questionTranslation: '为第 5 段选择最贴切的小标题',
          answer: 4, evidenceParagraph: 4,
          evidenceSentence: 'France’s mandatory "repairability index"—a simple score out of ten printed beside price tags—has already nudged major brands to redesign housings',
          explanation: '第 5 段以法国十分制“可维修性指数”为例，说明透明评分借消费者选择倒逼品牌改善耐用设计，精准对应 [E]。'
        }
      ]
    },
    translation: {
      title: 'The Art of Slow Observation in Modern Museums',
      topic: '博物馆慢看与专注体验',
      directions: 'Directions: Translate the following text into Chinese. Write your translation neatly. (15 points)',
      sourceParagraph: 'Many visitors enter a major museum with an ambitious checklist, determined to see every celebrated masterpiece before closing time. Yet studies of gallery behavior suggest that the average person pauses in front of a famous painting for fewer than fifteen seconds—barely long enough to take a quick photo and glance at the wall label. Recognizing that haste often leaves visitors exhausted rather than inspired, several curators now promote "slow looking," encouraging guests to spend ten uninterrupted minutes with a single work. When viewers resist the urge to rush onward, overlooked details gradually emerge: the subtle layering of brushstrokes, the quiet interplay of light and shadow, and the emotions hidden in a subject’s posture. More importantly, unhurried observation invites personal reflection, turning a passive tour into an active dialogue across centuries. In an era dominated by fleeting images, learning to linger before one object can refresh both perception and patience.',
      referenceTranslation: '许多参观者踏入大型博物馆时，都会带着一份雄心勃勃的清单，决心在闭馆前看完每一件知名杰作。然而，针对展厅行为的研究表明，普通观众在名画前平均停留不到十五秒——刚刚够匆匆拍张照片、扫一眼墙上的说明牌。认识到走马观花往往让人筋疲力尽而非深受启发，几位策展人如今开始倡导“慢看”理念，鼓励访客把十分钟不受打扰的时间留给同一件作品。当观众克制住急于赶往下一处的冲动时，原本被忽略的细节便会逐渐浮现：笔触间微妙的层次、光影之间静谧的呼应，以及隐藏在人物姿态中的情绪。更重要的是，从容的观察能唤起个人思考，将一场被动的游览转化为跨越数个世纪的主动对话。在这个被瞬逝影像主导的时代，学会在单一器物前驻足停留，既能焕新感知力，也能滋养耐心。',
      keyPoints: [
        '长难句拆分："barely long enough to..." 作十五秒的补充说明，顺译为“刚刚够……”。',
        '分词作原因状语："Recognizing that haste often leaves visitors exhausted rather than inspired" 宜前置译为“认识到走马观花往往让人疲惫而非受启发”。',
        '抽象名词具象化与熟词僻义：interplay（交织/呼应）、subject’s posture（画中人物的姿态）、fleeting images（转瞬即逝的影像）、linger（驻足停留）。',
        '尾句对仗收束："refresh both perception and patience" 译出“焕新感知力，滋养/涵养耐心”的汉语节奏感。'
      ]
    },
    writingSmall: {
      part: 'small',
      title: '给国际交流处关于校园文化周的建议信',
      genre: '建议信',
      directions: 'Directions:\nSuppose your university is planning to host an International Cultural Week next month. Write an email to the Student Union to\n1) express your support for the event, and\n2) offer two specific suggestions to make it more engaging.\nYou should write about 100 words neatly. Do not sign your own name; use "Li Ming" instead. (10 points)',
      requirements: [
        '明确表达对下月国际文化周活动的支持与期待',
        '提出两条具体、可落地的互动优化建议（如设置多语种手工体验摊位、增设线上预约与志愿者引导）',
        '书信格式规范、语气礼貌得体，署名 Li Ming，词数 100–120 词'
      ],
      wordLimit: { min: 100, max: 120 },
      sampleOutline: [
        '首段：称呼（Dear Student Union Committee,），表明身份，热烈支持国际文化周并点明写信目的。',
        '中段：分 First / Furthermore 提出两条具体建议并简述其提升参与度的作用。',
        '末段：感谢阅读，预祝活动圆满成功，礼貌落款 Yours sincerely, Li Ming。'
      ],
      referenceEssay: `Dear Student Union Committee,

I am writing to express my enthusiastic support for the upcoming International Cultural Week next month and to share two suggestions that might further enrich student participation.

First, alongside traditional food stalls and stage performances, we could add hands-on craft corners—such as calligraphy, origami, or brief language exchanges—so visitors can interact directly with international students rather than merely watching. Second, setting up a simple online schedule with bilingual maps would help attendees locate workshops easily and avoid crowding during peak hours.

Thank you for your tireless efforts in organizing this wonderful event. I sincerely wish the Cultural Week great success.

Yours sincerely,
Li Ming`
    },
    writingBig: {
      part: 'big',
      title: '2021–2025 青年周末休闲方式偏好变化调查',
      genre: '图表作文',
      directions: 'Directions:\nWrite an essay based on the chart below. In your essay, you should\n1) interpret the chart, and\n2) give your comments.\nYou should write about 150 words neatly. (15 points)',
      requirements: [
        '首段准确提炼柱状图核心数据对比与五年变化趋势（户外轻运动与公益/技能工作坊显著攀升，居家刷屏略有回落）',
        '中段从健康意识觉醒、线下社交与情绪解压需求、城市公共空间完善等维度分析 2–3 条原因',
        '尾段给出理性平衡的个人评价或未来展望，词数 150–200 词'
      ],
      wordLimit: { min: 150, max: 200 },
      chart: {
        type: 'bar',
        title: '2021 vs 2025 城市青年周末首选休闲方式占比',
        subtitle: '样本：国内一二线城市 18–35 岁青年抽样调查（多选折算占比）',
        unit: '%',
        categories: ['户外徒步/骑行', '线下展览/工作坊', '朋友聚餐逛街', '居家追剧刷屏'],
        series: [
          { name: '2021 年', values: [22, 18, 46, 68], color: '#5b6ef5' },
          { name: '2025 年', values: [47, 36, 42, 51], color: '#16a37f' }
        ],
        footnotes: ['数据来源：考研英语二全真模拟调研统计']
      },
      sampleOutline: [
        '第一段（图表描述）：开门见山点出柱状图反映 2021 至 2025 年城市青年周末休闲偏好转向，精准引用户外运动（22%→47%）、线下展览/工作坊（18%→36%）大涨与居家刷屏（68%→51%）回落的数据。',
        '第二段（成因剖析）：阐述三大动因——长期久坐与屏幕疲劳催生“数字排毒”和健康诉求；青年愈发看重沉浸式体验与真实线下连接；城市绿道、免费展馆与社区活动供给显著丰富。',
        '第三段（评论展望）：肯定这一积极趋势，并指出合理平衡静态休整与动态探索，将有助于年轻人在快节奏生活中保持身心韧性。'
      ],
      referenceEssay: `As is clearly illustrated in the bar chart, urban young adults’ weekend leisure preferences underwent a notable shift between 2021 and 2025. Specifically, the proportion choosing outdoor hiking or cycling more than doubled, jumping from 22% to 47%, while attendance at offline exhibitions and workshops doubled from 18% to 36%. Conversely, staying home to watch shows or browse screens declined from 68% to 51%, and conventional dining or shopping edged down slightly from 46% to 42%.

Several interrelated factors account for this encouraging transition. First, after spending entire workweeks staring at computers and phones, young professionals increasingly crave "digital detox" and physical movement to relieve mental fatigue. Second, expanded urban greenways, cycling paths, and affordable community workshops have lowered the barrier to active, experiential weekends. Moreover, younger generations now attach greater value to tangible personal growth and genuine face-to-face interaction than to passive screen consumption.

In my view, this trend reflects a healthier and more intentional approach to modern life. As long as individuals strike a sensible balance between quiet rest and outdoor exploration, active leisure will continue to strengthen both physical vitality and emotional resilience.`
    }
  }
];

export function getDefaultBuiltinMockPaper(): MockExamPaper {
  return BUILTIN_MOCK_PAPERS[0];
}
