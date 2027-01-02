/**
 * 考研英语二风格长难句内置题库（首批 24 句）
 * 题材均衡覆盖：经济商业（6）、科技前沿（6）、社会文化（6）、人物心理（6）
 * 考点均衡覆盖：简单句核心主干 / 三大从句 / 非谓语动词 / 高频特殊结构
 * 难度分级：1=基础进阶（6句）、2=真题标准（12句）、3=高频硬骨头（6句）
 */
import type { SyntaxSentence } from '@/utils/syntaxLab';

export const BUILTIN_SYNTAX_SENTENCES: ReadonlyArray<SyntaxSentence> = [
  /* ══════════════ 经济商业（6 句） ══════════════ */
  {
    id: 'syn_01',
    source: 'builtin',
    topic: 'economy',
    topicLabel: '经济商业',
    difficulty: 1,
    tags: ['core_trunk', 'non_finite'],
    tagLabels: ['主谓远距分隔', '介词后置定语', '不定式定语'],
    sentence:
      'The growing reliance of mid-sized retailers on data-driven pricing models has narrowed their room to absorb sudden supply shocks.',
    chunks: [
      { id: 'c1', text: 'The growing reliance', role: 'subject', label: '核心主语', isCore: true, note: '抽象名词作主语核心词' },
      { id: 'c2', text: 'of mid-sized retailers on data-driven pricing models', role: 'attributive', label: '双介词后置定语', isCore: false, foldable: true, note: '修饰 reliance，交代「谁对什么的依赖」' },
      { id: 'c3', text: 'has narrowed', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: '现在完成时主句谓语，隔着长定语与 reliance 配对' },
      { id: 'c4', text: 'their room', role: 'object', label: '核心宾语', isCore: true, note: 'room 此处作熟词僻义「空间/余地」' },
      { id: 'c5', text: 'to absorb sudden supply shocks.', role: 'non_finite', label: '不定式后置定语', isCore: false, foldable: true, note: '修饰 room，说明是什么样的缓冲余地' }
    ],
    trunkEn: 'The growing reliance has narrowed their room.',
    trunkZh: '日益增长的依赖缩窄了它们的余地。',
    tree: [
      { level: 0, badge: '核心主干', role: 'predicate', text: 'The growing reliance has narrowed their room', explain: '主谓宾骨架：依赖（reliance）压缩了空间（room）。' },
      { level: 1, badge: '介词定语', role: 'attributive', text: 'of mid-sized retailers on data-driven pricing models', explain: 'of 引出动作发出者（中型零售商），on 引出依赖对象（数据驱动定价模型）。' },
      { level: 1, badge: '不定式定语', role: 'non_finite', text: 'to absorb sudden supply shocks', explain: '修饰 room，说明「消化突发供应冲击的余地」。' }
    ],
    literalZh: '中型零售商对数据驱动定价模型日益增长的依赖，已经缩窄了它们消化突发供应冲击的空间。',
    idiomaticZh: '中型零售商愈发依赖数据驱动的定价模型，这反而压缩了它们应对突发供应冲击的缓冲余地。',
    translationTip: '把抽象名词主语 reliance 转化为动词「愈发依赖……」，再用「这反而压缩了……」顺接谓语，彻底告别英文翻译腔。',
    keyPoint: '越过介词短语 of...on...，把主语 reliance 直接连到远处的谓语 has narrowed。'
  },
  {
    id: 'syn_02',
    source: 'builtin',
    topic: 'economy',
    topicLabel: '经济商业',
    difficulty: 2,
    tags: ['clauses', 'non_finite'],
    tagLabels: ['让步状语从句', '定语从句', '现在分词定语'],
    sentence:
      'While gig platforms promise workers flexible schedules, the algorithms governing daily task allocation often penalize anyone who declines peak-hour orders.',
    chunks: [
      { id: 'c1', text: 'While gig platforms promise workers flexible schedules,', role: 'adverbial', label: '让步状语从句', isCore: false, foldable: true, note: 'While 放句首表「尽管」，引出对比背景' },
      { id: 'c2', text: 'the algorithms', role: 'subject', label: '主句主语', isCore: true, note: '主句核心主语' },
      { id: 'c3', text: 'governing daily task allocation', role: 'non_finite', label: '现在分词后置定语', isCore: false, foldable: true, note: '主动修饰 algorithms，相当于 which govern...' },
      { id: 'c4', text: 'often penalize', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: '主句核心谓语动词' },
      { id: 'c5', text: 'anyone', role: 'object', label: '核心宾语', isCore: true, note: 'penalize 的直接宾语' },
      { id: 'c6', text: 'who declines peak-hour orders.', role: 'attributive', label: '定语从句', isCore: false, foldable: true, note: '限定 anyone：拒绝高峰期订单的人' }
    ],
    trunkEn: 'The algorithms often penalize anyone.',
    trunkZh: '算法往往会惩罚任何人。',
    tree: [
      { level: 1, badge: '让步状从', role: 'adverbial', text: 'While gig platforms promise workers flexible schedules', explain: '句首 While 引导让步状语从句：尽管零工平台承诺弹性排班。' },
      { level: 0, badge: '核心主干', role: 'predicate', text: 'the algorithms often penalize anyone', explain: '主句骨架：算法常常惩罚任何人。' },
      { level: 1, badge: '分词定语', role: 'non_finite', text: 'governing daily task allocation', explain: '后置修饰 algorithms：控制日常派单的算法。' },
      { level: 2, badge: '定语从句', role: 'attributive', text: 'who declines peak-hour orders', explain: '修饰宾语 anyone：拒绝高峰时段订单的接单者。' }
    ],
    literalZh: '尽管零工平台向劳动者承诺灵活的时间表，控制日常任务分配的算法却经常惩罚任何拒绝高峰时段订单的人。',
    idiomaticZh: '尽管零工平台向从业者承诺弹性工作时间，但主导日常派单的算法往往会对拒绝高峰期订单的人加以惩罚。',
    translationTip: '句首 While 优先译作「尽管……但……」；governing 分词短语短小精炼，直接前置译为「主导日常派单的」。',
    keyPoint: '别把分词 governing 当谓语！它在给 algorithms 当后置定语，真正的谓语是后面的 penalize。'
  },
  {
    id: 'syn_03',
    source: 'builtin',
    topic: 'economy',
    topicLabel: '经济商业',
    difficulty: 2,
    tags: ['special', 'clauses'],
    tagLabels: ['双逗号插入语', '主谓分隔', '同位语从句'],
    sentence:
      'Small family-owned bookstores, far from disappearing under the pressure of online discounts, are proving that curated community spaces still command steady consumer loyalty.',
    chunks: [
      { id: 'c1', text: 'Small family-owned bookstores,', role: 'subject', label: '核心主语', isCore: true, note: '主句主语' },
      { id: 'c2', text: 'far from disappearing under the pressure of online discounts,', role: 'appositive', label: '双逗号插入语', isCore: false, foldable: true, note: 'far from doing 表「远非/非但没有……」，插在主谓之间' },
      { id: 'c3', text: 'are proving', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: '主句核心谓语' },
      { id: 'c4', text: 'that curated community spaces still command steady consumer loyalty.', role: 'object', label: '宾语从句', isCore: true, note: 'that 引导完整宾语从句，说明证明的内容' }
    ],
    trunkEn: 'Small family-owned bookstores are proving that curated community spaces still command steady consumer loyalty.',
    trunkZh: '小型家族书店正在证明，精心策划的社区空间依然赢得稳定的消费者忠诚。',
    tree: [
      { level: 0, badge: '核心主干', role: 'predicate', text: 'Small family-owned bookstores are proving that...', explain: '主句主干：小型家族书店正在证明一件事。' },
      { level: 1, badge: '插入语', role: 'appositive', text: 'far from disappearing under the pressure of online discounts', explain: '双逗号插入语作让步补充：非但没有在网购低价压力下消失。' },
      { level: 1, badge: '宾语从句', role: 'object', text: 'curated community spaces still command steady consumer loyalty', explain: 'command 此处为考研熟词僻义「赢得/博得」。' }
    ],
    literalZh: '小型家族经营的书店，远没有在网购折扣的压力下消失，正在证明精心策划的社区空间仍然赢得稳定的消费者忠诚度。',
    idiomaticZh: '小型家族书店非但没有在电商低价潮的冲击下消亡，反而用事实证明，精心打造的社区文化空间依然能够赢得稳定的读者青睐。',
    translationTip: '双逗号内的 far from... 与主句谓语构成天然的「非但没有……反而……」逻辑，顺译时补出「反而」极其加分。',
    keyPoint: '先把双逗号插入语 far from... 挖掉，bookstores 立刻接上 are proving，同时注意 command=「赢得」。'
  },
  {
    id: 'syn_04',
    source: 'builtin',
    topic: 'economy',
    topicLabel: '经济商业',
    difficulty: 2,
    tags: ['non_finite', 'clauses'],
    tagLabels: ['过去分词状语', '方式状语', '非限定性定语从句'],
    sentence:
      'Confronted with tightening green regulations, European automakers have accelerated battery-recycling alliances, which could cut raw-material dependence within a decade.',
    chunks: [
      { id: 'c1', text: 'Confronted with tightening green regulations,', role: 'non_finite', label: '过去分词状语', isCore: false, foldable: true, note: '表被动背景「面对日益收紧的环保法规」' },
      { id: 'c2', text: 'European automakers', role: 'subject', label: '核心主语', isCore: true, note: '也是句首 Confronted 的逻辑主语' },
      { id: 'c3', text: 'have accelerated', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: '主句核心谓语' },
      { id: 'c4', text: 'battery-recycling alliances,', role: 'object', label: '核心宾语', isCore: true, note: '电池回收联盟' },
      { id: 'c5', text: 'which could cut raw-material dependence within a decade.', role: 'attributive', label: '非限定性定从', isCore: false, foldable: true, note: 'which 指代整个主句举措（加速结盟），表潜在效果' }
    ],
    trunkEn: 'European automakers have accelerated battery-recycling alliances.',
    trunkZh: '欧洲车企加快了电池回收联盟的步伐。',
    tree: [
      { level: 1, badge: '分词状语', role: 'non_finite', text: 'Confronted with tightening green regulations', explain: '句首过去分词短语作条件/原因状语。' },
      { level: 0, badge: '核心主干', role: 'predicate', text: 'European automakers have accelerated battery-recycling alliances', explain: '核心主干：欧洲车企加快推进电池回收合作联盟。' },
      { level: 1, badge: '非限定定从', role: 'attributive', text: 'which could cut raw-material dependence within a decade', explain: '逗号+which 承接前句整件事，表递进结果。' }
    ],
    literalZh: '面对趋严的绿色法规，欧洲汽车制造商加速了电池回收联盟，这可能会在十年内削减原材料依赖。',
    idiomaticZh: '面对日趋严格的环保法规，欧洲车企纷纷加快组建电池回收联盟，此举有望在十年内降低对上游原材料的依赖。',
    translationTip: '逗号后的非限定性定语从句 which... 切忌倒装前置，直接顺译为「此举有望…… / 这将……」。',
    keyPoint: '句首 Confronted 是过去分词状语而非谓语，真正主干谓语是 have accelerated。'
  },
  {
    id: 'syn_05',
    source: 'builtin',
    topic: 'economy',
    topicLabel: '经济商业',
    difficulty: 3,
    tags: ['special', 'clauses'],
    tagLabels: ['部分倒装', '时间状语从句', '宾语补足'],
    sentence:
      'Only when subscription fatigue began eroding renewal rates did streaming executives realize that endless content volume could no longer substitute for memorable storytelling.',
    chunks: [
      { id: 'c1', text: 'Only when subscription fatigue began eroding renewal rates', role: 'adverbial', label: 'Only+时间状从前置', isCore: false, foldable: true, note: 'Only+状语从句置句首，触发主句部分倒装' },
      { id: 'c2', text: 'did', role: 'predicate', label: '倒装助动词', isCore: true, isPredicate: true, note: '提前到主语前的助动词，与 realize 共同构成核心谓语' },
      { id: 'c3', text: 'streaming executives', role: 'subject', label: '主句主语', isCore: true, note: '流媒体高管' },
      { id: 'c4', text: 'realize', role: 'predicate', label: '核心谓语实义动词', isCore: true, isPredicate: true, note: '与 did 合并还原为 realized' },
      { id: 'c5', text: 'that endless content volume could no longer substitute for memorable storytelling.', role: 'object', label: 'that 宾语从句', isCore: true, note: '说明高管意识到的真相' }
    ],
    trunkEn: 'Streaming executives realized that endless content volume could no longer substitute for memorable storytelling.',
    trunkZh: '流媒体高管意识到，无休止的内容数量已无法替代令人难忘的叙事。',
    tree: [
      { level: 1, badge: 'Only 状从', role: 'adverbial', text: 'Only when subscription fatigue began eroding renewal rates', explain: '「只有当订阅疲劳开始侵蚀续费率时」，触发主句倒装。' },
      { level: 0, badge: '倒装主干', role: 'predicate', text: 'did streaming executives realize that...', explain: '还原正常语序为 streaming executives realized that...。' },
      { level: 1, badge: '宾语从句', role: 'object', text: 'endless content volume could no longer substitute for memorable storytelling', explain: 'substitute for = 替代，交代内容堆量失效的本质。' }
    ],
    literalZh: '只有当订阅疲劳开始侵蚀续费率时，流媒体高管才意识到无尽的内容体量再也无法替代难忘的讲故事能力。',
    idiomaticZh: '直到「订阅疲劳」开始拉低续费率，流媒体高管们才恍然大悟：靠无限堆砌内容数量，早已无法替代真正打动人心的好故事。',
    translationTip: 'Only when... did... 译作「直到……才……」，比生硬的「只有当……才……」更贴合中文商业评论语感。',
    keyPoint: '识别 Only+状从 引发的 did + 主语 + realize 部分倒装，别把从句里的 began 当成主句谓语。'
  },
  {
    id: 'syn_06',
    source: 'builtin',
    topic: 'economy',
    topicLabel: '经济商业',
    difficulty: 3,
    tags: ['clauses', 'special'],
    tagLabels: ['主语从句', 'It 形式主语', '对比状语'],
    sentence:
      'What unsettles central bankers is not merely the headline inflation figure itself, but the stubborn persistence of service-sector costs even after supply chains have stabilized.',
    chunks: [
      { id: 'c1', text: 'What unsettles central bankers', role: 'subject', label: 'What 主语从句', isCore: true, note: '整个从句充当主句主语：「令央行官员不安的」' },
      { id: 'c2', text: 'is', role: 'predicate', label: '核心系动词', isCore: true, isPredicate: true, note: '主句核心系动词' },
      { id: 'c3', text: 'not merely the headline inflation figure itself,', role: 'object', label: '并列表语 A', isCore: true, note: 'not merely... but... 递进对比结构前半段' },
      { id: 'c4', text: 'but the stubborn persistence of service-sector costs', role: 'object', label: '并列表语 B（重心）', isCore: true, note: '真正语义重心所在：服务业成本的顽固粘性' },
      { id: 'c5', text: 'even after supply chains have stabilized.', role: 'adverbial', label: '让步时间状从', isCore: false, foldable: true, note: '补充背景：即便在供应链趋稳之后' }
    ],
    trunkEn: 'What unsettles central bankers is not merely the figure, but the persistence of costs.',
    trunkZh: '令央行官员不安的不仅是通胀数字本身，更是服务业成本的顽固持续。',
    tree: [
      { level: 0, badge: 'What 主语从句', role: 'subject', text: 'What unsettles central bankers', explain: '名词性从句作主语：让央行决策者感到棘手的。' },
      { level: 0, badge: '核心系表主干', role: 'predicate', text: 'is not merely A, but B', explain: 'not merely... but... 突出后半段 B 才是核心痛点。' },
      { level: 1, badge: '让步时间状从', role: 'adverbial', text: 'even after supply chains have stabilized', explain: '修饰 persistence：哪怕供应链已恢复平稳，成本仍居高不下。' }
    ],
    literalZh: '让央行官员不安的不仅仅是整体通胀数字本身，而是即使在供应链稳定之后服务业成本的顽固持续。',
    idiomaticZh: '真正令各国央行感到棘手的，并不仅仅是表面的整体通胀数据，而是在供应链已然企稳之后，服务业成本仍旧居高不下。',
    translationTip: '英文末尾的 even after... 在中文里前置到「服务业成本」之前，句意层层推进、毫不拗口。',
    keyPoint: 'What 从句整体作主语，is 是唯一核心系动词，not merely... but... 的后半段才是出题人最爱考的重点。'
  },

  /* ══════════════ 科技前沿（6 句） ══════════════ */
  {
    id: 'syn_07',
    source: 'builtin',
    topic: 'tech',
    topicLabel: '科技前沿',
    difficulty: 1,
    tags: ['core_trunk', 'clauses'],
    tagLabels: ['定语从句', '简单句主干', '宾语识别'],
    sentence:
      'Open-source AI models that run smoothly on personal laptops are lowering the technical barrier for independent researchers worldwide.',
    chunks: [
      { id: 'c1', text: 'Open-source AI models', role: 'subject', label: '核心主语', isCore: true, note: '开源 AI 模型' },
      { id: 'c2', text: 'that run smoothly on personal laptops', role: 'attributive', label: '定语从句', isCore: false, foldable: true, note: '修饰 models，run 是从句谓语而非主句谓语' },
      { id: 'c3', text: 'are lowering', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: '主句现在进行时谓语，与 models 主谓一致' },
      { id: 'c4', text: 'the technical barrier', role: 'object', label: '核心宾语', isCore: true, note: '技术门槛' },
      { id: 'c5', text: 'for independent researchers worldwide.', role: 'adverbial', label: '对象状语', isCore: false, foldable: true, note: '说明受益对象：全球独立研究者' }
    ],
    trunkEn: 'Open-source AI models are lowering the technical barrier.',
    trunkZh: '开源 AI 模型正在降低技术门槛。',
    tree: [
      { level: 0, badge: '核心主干', role: 'predicate', text: 'Open-source AI models are lowering the technical barrier', explain: '主谓宾骨架非常清晰。' },
      { level: 1, badge: '定语从句', role: 'attributive', text: 'that run smoothly on personal laptops', explain: '限定什么样的模型：能在个人笔记本上流畅运行的。' },
      { level: 1, badge: '介词状语', role: 'adverbial', text: 'for independent researchers worldwide', explain: '指出降低门槛的对象是全球独立研究者。' }
    ],
    literalZh: '能在个人笔记本电脑上流畅运行的开源人工智能模型，正在为全世界的独立研究者降低技术壁垒。',
    idiomaticZh: '能够在个人笔记本上流畅运行的开源 AI 模型，正在大幅降低全球独立科研人员的技术门槛。',
    translationTip: '短定语从句（6 词）直接放名词前作「……的」前置定语，顺滑自然。',
    keyPoint: '遇到名词+that+动词，立刻识别 that 从句边界，往后继续找真正的第二个谓语动词 are lowering。'
  },
  {
    id: 'syn_08',
    source: 'builtin',
    topic: 'tech',
    topicLabel: '科技前沿',
    difficulty: 2,
    tags: ['non_finite', 'clauses'],
    tagLabels: ['现在分词结果状语', '宾语从句', '动名词短语'],
    sentence:
      'Healthcare startups have embedded privacy-preserving encryption into wearable sensors, enabling clinics to monitor chronic patients without exposing raw biometric records.',
    chunks: [
      { id: 'c1', text: 'Healthcare startups', role: 'subject', label: '核心主语', isCore: true, note: '医疗科技初创公司' },
      { id: 'c2', text: 'have embedded', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: '主句核心谓语：嵌入/集成' },
      { id: 'c3', text: 'privacy-preserving encryption into wearable sensors,', role: 'object', label: '宾语+去向补足', isCore: true, note: 'embed A into B 结构' },
      { id: 'c4', text: 'enabling clinics to monitor chronic patients', role: 'non_finite', label: '分词结果状语', isCore: false, foldable: true, note: '逗号+enabling 引出自然结果：从而使诊所能够监测慢病患者' },
      { id: 'c5', text: 'without exposing raw biometric records.', role: 'adverbial', label: '伴随条件状语', isCore: false, foldable: true, note: 'without doing 表「在不暴露……的前提下」' }
    ],
    trunkEn: 'Healthcare startups have embedded privacy-preserving encryption into wearable sensors.',
    trunkZh: '医疗初创公司已将隐私保护加密技术嵌入可穿戴传感器。',
    tree: [
      { level: 0, badge: '核心主干', role: 'predicate', text: 'Healthcare startups have embedded encryption into wearable sensors', explain: '核心动作：把隐私加密技术集成进可穿戴传感器。' },
      { level: 1, badge: '分词结果状语', role: 'non_finite', text: 'enabling clinics to monitor chronic patients', explain: '逗号+doing 表达前句带来的直接成果。' },
      { level: 2, badge: '方式状语', role: 'adverbial', text: 'without exposing raw biometric records', explain: '修饰 monitor：全程无需暴露原始生物特征数据。' }
    ],
    literalZh: '医疗初创公司已将隐私保护加密技术嵌入可穿戴传感器，使诊所能够在不暴露原始生物特征记录的情况下监测慢性病患者。',
    idiomaticZh: '医疗科技初创企业已将隐私保护加密技术融入可穿戴传感器，使诊所无需接触原始生物数据，就能持续监测慢病患者状况。',
    translationTip: '句尾「enabling... without...」拆成顺承分句，把 without 提前译为「无需……就能……」，节奏更轻快。',
    keyPoint: '逗号后紧跟 enabling 是典型的现在分词结果状语，不是并列谓语。'
  },
  {
    id: 'syn_09',
    source: 'builtin',
    topic: 'tech',
    topicLabel: '科技前沿',
    difficulty: 2,
    tags: ['clauses', 'special'],
    tagLabels: ['形式主语 It', '主语从句', '定语从句'],
    sentence:
      'It remains uncertain whether synthetic training datasets, however carefully filtered, can prevent generative systems from amplifying subtle errors over successive iterations.',
    chunks: [
      { id: 'c1', text: 'It', role: 'subject', label: '形式主语', isCore: true, note: '占位形式主语，真正主语是后面的 whether 从句' },
      { id: 'c2', text: 'remains', role: 'predicate', label: '核心系动词', isCore: true, isPredicate: true, note: '主句核心系动词' },
      { id: 'c3', text: 'uncertain', role: 'object', label: '核心表语', isCore: true, note: '仍不确定' },
      { id: 'c4', text: 'whether synthetic training datasets', role: 'subject', label: '真正主语从句（前半）', isCore: true, note: 'whether 引导主语从句：合成训练数据集能否……' },
      { id: 'c5', text: ', however carefully filtered,', role: 'appositive', label: '让步插入语', isCore: false, foldable: true, note: '省略形式 = however carefully they are filtered（无论筛选得多精细）' },
      { id: 'c6', text: 'can prevent generative systems from amplifying subtle errors over successive iterations.', role: 'subject', label: '真正主语从句（后半）', isCore: true, note: 'prevent A from doing B 结构' }
    ],
    trunkEn: 'It remains uncertain whether synthetic training datasets can prevent generative systems from amplifying subtle errors.',
    trunkZh: '合成训练数据集能否阻止生成式系统放大细微误差，目前仍不确定。',
    tree: [
      { level: 0, badge: '形式主语主干', role: 'predicate', text: 'It remains uncertain whether...', explain: 'It 作形式主语，防止句子「头重脚轻」，核心判断是「仍未可知」。' },
      { level: 1, badge: '真正主语从句', role: 'subject', text: 'whether synthetic training datasets can prevent generative systems from amplifying subtle errors', explain: '说明不确定的具体问题。' },
      { level: 2, badge: '省略让步插入语', role: 'appositive', text: 'however carefully filtered', explain: '插入在从句主谓之间：无论经过多么严格的筛选。' }
    ],
    literalZh: '目前仍不确定，合成训练数据集无论过滤得多仔细，能否阻止生成系统在连续迭代中放大细微错误。',
    idiomaticZh: '合成训练数据集即便经过再精细的筛选，究竟能否避免生成式系统在多轮迭代中不断放大细微误差，目前仍是未知数。',
    translationTip: 'It remains uncertain whether... 翻译时常把 whether 从句前置说清事情，句尾再用「目前仍是未知数 / 尚无定论」收尾。',
    keyPoint: '先认出 It remains uncertain whether... 形式主语框架，再把双逗号里的 however carefully filtered 折起来。'
  },
  {
    id: 'syn_10',
    source: 'builtin',
    topic: 'tech',
    topicLabel: '科技前沿',
    difficulty: 2,
    tags: ['non_finite', 'core_trunk'],
    tagLabels: ['过去分词后置定语', '不定式目的状语', '比较结构'],
    sentence:
      'Algorithms trained exclusively on historical hiring records tend to mistake past workplace biases for objective indicators of future competence.',
    chunks: [
      { id: 'c1', text: 'Algorithms', role: 'subject', label: '核心主语', isCore: true, note: '算法' },
      { id: 'c2', text: 'trained exclusively on historical hiring records', role: 'non_finite', label: '过去分词后置定语', isCore: false, foldable: true, note: '被动修饰 Algorithms：仅用历史招聘记录训练出来的' },
      { id: 'c3', text: 'tend to mistake', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: 'tend to do + mistake A for B（误把 A 当作 B）' },
      { id: 'c4', text: 'past workplace biases', role: 'object', label: '宾语 A', isCore: true, note: '过往职场偏见' },
      { id: 'c5', text: 'for objective indicators', role: 'object', label: '介词补足 B', isCore: true, note: '客观指标' },
      { id: 'c6', text: 'of future competence.', role: 'attributive', label: '介词后置定语', isCore: false, foldable: true, note: '修饰 indicators：衡量未来能力的指标' }
    ],
    trunkEn: 'Algorithms tend to mistake past biases for objective indicators.',
    trunkZh: '算法往往会误把过往偏见当作客观指标。',
    tree: [
      { level: 0, badge: '核心主干', role: 'predicate', text: 'Algorithms tend to mistake past workplace biases for objective indicators', explain: '固定搭配 mistake A for B：错把 A 认作 B。' },
      { level: 1, badge: '过去分词定语', role: 'non_finite', text: 'trained exclusively on historical hiring records', explain: '后置修饰 Algorithms，切勿把 trained 当作过去时主句谓语！' },
      { level: 1, badge: '介词定语', role: 'attributive', text: 'of future competence', explain: '限定 indicators：未来胜任力的客观指标。' }
    ],
    literalZh: '专门在历史招聘记录上训练的算法倾向于把过去的职场偏见误认为未来能力的客观指标。',
    idiomaticZh: '仅凭历史招聘数据训练出来的算法，往往容易将过往的职场偏见误判为衡量未来能力的客观标尺。',
    translationTip: '看清 mistake A for B 的黄金搭配，直接译为「将 A 误判为 B」，瞬间抓住全句逻辑。',
    keyPoint: 'trained 是被动非谓语（算法是被训练的），跳过它才能精准锁定主句谓语 tend to mistake。'
  },
  {
    id: 'syn_11',
    source: 'builtin',
    topic: 'tech',
    topicLabel: '科技前沿',
    difficulty: 3,
    tags: ['clauses', 'non_finite'],
    tagLabels: ['介词+which 定语从句', '动名词主语', '非谓语伴随'],
    sentence:
      'Building transparent audit trails through which independent labs can verify model behavior has emerged as a prerequisite for deploying autonomous tools in public transit.',
    chunks: [
      { id: 'c1', text: 'Building transparent audit trails', role: 'subject', label: '动名词核心主语', isCore: true, note: '动名词短语作主语（单数概念），决定谓语用 has' },
      { id: 'c2', text: 'through which independent labs can verify model behavior', role: 'attributive', label: '介词+which 定从', isCore: false, foldable: true, note: '修饰 audit trails：「独立实验室借以验证模型行为的」审计追踪' },
      { id: 'c3', text: 'has emerged as', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: '主句谓语：已显现/成为' },
      { id: 'c4', text: 'a prerequisite', role: 'object', label: '核心宾/表语', isCore: true, note: '先决条件' },
      { id: 'c5', text: 'for deploying autonomous tools in public transit.', role: 'attributive', label: '介词后置定语', isCore: false, foldable: true, note: '修饰 prerequisite：在公共交通部署自动化工具的前提' }
    ],
    trunkEn: 'Building transparent audit trails has emerged as a prerequisite.',
    trunkZh: '建立透明的审计追踪机制已成为一项先决条件。',
    tree: [
      { level: 0, badge: '动名词主语+主干', role: 'predicate', text: 'Building transparent audit trails has emerged as a prerequisite', explain: 'Building... 动名词作主语配单数谓语 has emerged as。' },
      { level: 1, badge: '介词+which 定从', role: 'attributive', text: 'through which independent labs can verify model behavior', explain: 'through which = through these audit trails，让独立实验室能够核验模型行为。' },
      { level: 1, badge: '介词定语', role: 'attributive', text: 'for deploying autonomous tools in public transit', explain: '修饰 prerequisite：公共交通部署自动化工具的先决条件。' }
    ],
    literalZh: '建立独立实验室可以通过它来验证模型行为的透明审计追踪，已经作为在公共交通中部署自主工具的先决条件而出现。',
    idiomaticZh: '建立透明的审计追踪机制、让独立实验室得以核验模型行为，已成为在公共交通领域部署自动化工具的先决条件。',
    translationTip: 'through which 定语从句较长，不必硬塞进「……的机制」里，顺译为「建立……机制，使独立实验室得以……」最清爽。',
    keyPoint: '动名词 Building... 作主语遇到超长定从拦路，一直往后扫到单数助动词 has emerged 才算找到主干谓语。'
  },
  {
    id: 'syn_12',
    source: 'builtin',
    topic: 'tech',
    topicLabel: '科技前沿',
    difficulty: 3,
    tags: ['special', 'clauses'],
    tagLabels: ['强调句 It is...that', '定语从句', '对比逻辑'],
    sentence:
      'It is the frictionless habit of algorithmic recommendation, rather than a sudden lack of curiosity, that gradually traps readers inside narrower information echo chambers.',
    chunks: [
      { id: 'c1', text: 'It is', role: 'connector', label: '强调句开头', isCore: true, note: '与后面的 that 组成 It is...that... 强调框架' },
      { id: 'c2', text: 'the frictionless habit of algorithmic recommendation,', role: 'subject', label: '被强调主语', isCore: true, note: '还原句子的真正主语：算法推荐的无阻力惯性' },
      { id: 'c3', text: 'rather than a sudden lack of curiosity,', role: 'appositive', label: '对比插入语', isCore: false, foldable: true, note: '排除干扰因素：而非好奇心的突然匮乏' },
      { id: 'c4', text: 'that', role: 'connector', label: '强调句标志词', isCore: true, note: '删去 It is 与 that，原句完全成立' },
      { id: 'c5', text: 'gradually traps', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: '真正语义核心谓语动词：逐渐困住' },
      { id: 'c6', text: 'readers inside narrower information echo chambers.', role: 'object', label: '核心宾语+补足', isCore: true, note: '把读者困在越来越窄的信息茧房中' }
    ],
    trunkEn: 'The frictionless habit of algorithmic recommendation gradually traps readers inside narrower echo chambers.',
    trunkZh: '算法推荐的无阻力惯性逐渐将读者困在更狭窄的信息茧房里。',
    tree: [
      { level: 0, badge: '强调句骨架', role: 'predicate', text: 'It is [the habit] that gradually traps readers inside echo chambers', explain: '检验法：去掉 It is 和 that，句子依然语法完整，确认为强调句。' },
      { level: 1, badge: '对比插入语', role: 'appositive', text: 'rather than a sudden lack of curiosity', explain: '双逗号对比补充：而不是因为读者突然丧失了好奇心。' }
    ],
    literalZh: '正是算法推荐的无摩擦习惯，而不是好奇心的突然缺乏，逐渐把读者困在更狭窄的信息回声室里。',
    idiomaticZh: '正是算法推荐带来的「顺滑惯性」——而非读者突然失去了好奇心——在不知不觉中将人们困进了愈发狭窄的信息茧房。',
    translationTip: 'It is A, rather than B, that... 用中文「正是 A——而非 B——才让……」能精准还原强调语气与对比层次。',
    keyPoint: '遇到 It is...that 先用「删除检验法」区分强调句和形式主语，再把双逗号 rather than 插入语折起看主干。'
  },

  /* ══════════════ 社会文化（6 句） ══════════════ */
  {
    id: 'syn_13',
    source: 'builtin',
    topic: 'society',
    topicLabel: '社会文化',
    difficulty: 1,
    tags: ['core_trunk', 'non_finite'],
    tagLabels: ['主系表结构', '现在分词后置定语', '介词短语'],
    sentence:
      'Public libraries offering evening workshops and quiet coworking desks have become vital social anchors for young newcomers in megacities.',
    chunks: [
      { id: 'c1', text: 'Public libraries', role: 'subject', label: '核心主语', isCore: true, note: '公共图书馆' },
      { id: 'c2', text: 'offering evening workshops and quiet coworking desks', role: 'non_finite', label: '现在分词后置定语', isCore: false, foldable: true, note: '修饰 libraries：提供晚间工坊和安静共享工位的' },
      { id: 'c3', text: 'have become', role: 'predicate', label: '核心系动词', isCore: true, isPredicate: true, note: '主句核心系动词' },
      { id: 'c4', text: 'vital social anchors', role: 'object', label: '核心表语', isCore: true, note: '重要的社会归属支点' },
      { id: 'c5', text: 'for young newcomers in megacities.', role: 'adverbial', label: '对象状语', isCore: false, foldable: true, note: '针对超大城市的年轻新市民' }
    ],
    trunkEn: 'Public libraries have become vital social anchors.',
    trunkZh: '公共图书馆已成为重要的社会支点。',
    tree: [
      { level: 0, badge: '核心主系表', role: 'predicate', text: 'Public libraries have become vital social anchors', explain: '核心骨架：公共图书馆成了关键的社会情感支点。' },
      { level: 1, badge: '分词定语', role: 'non_finite', text: 'offering evening workshops and quiet coworking desks', explain: '后置说明图书馆提供的新型服务。' },
      { level: 1, badge: '对象状语', role: 'adverbial', text: 'for young newcomers in megacities', explain: '限定受众：大城市里的年轻新来者。' }
    ],
    literalZh: '提供夜间工作坊和安静共享办公桌的公共图书馆，已经成为超大城市年轻新来者的重要社会锚点。',
    idiomaticZh: '开设夜间工作坊与安静共享工位的公共图书馆，已成为超大城市中年轻「新市民」重要的社交归属地。',
    translationTip: 'social anchors 若直译「社会锚点」稍显生硬，在语境下意译为「社交归属地 / 情感支点」更贴合英语二高分译文。',
    keyPoint: '先识别 offering... 是修饰 libraries 的非谓语定语，紧接着抓住主句系动词 have become。'
  },
  {
    id: 'syn_14',
    source: 'builtin',
    topic: 'society',
    topicLabel: '社会文化',
    difficulty: 1,
    tags: ['clauses', 'core_trunk'],
    tagLabels: ['原因状语从句', '宾语从句', '主干识别'],
    sentence:
      'Because museum visitors increasingly seek participatory experiences, curators are redesigning traditional galleries so that artifacts can tell stories across multiple senses.',
    chunks: [
      { id: 'c1', text: 'Because museum visitors increasingly seek participatory experiences,', role: 'adverbial', label: '原因状语从句', isCore: false, foldable: true, note: '交代背景原因：观众愈发追求参与感' },
      { id: 'c2', text: 'curators', role: 'subject', label: '主句主语', isCore: true, note: '策展人' },
      { id: 'c3', text: 'are redesigning', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: '主句核心谓语' },
      { id: 'c4', text: 'traditional galleries', role: 'object', label: '核心宾语', isCore: true, note: '传统展厅' },
      { id: 'c5', text: 'so that artifacts can tell stories across multiple senses.', role: 'adverbial', label: '目的状语从句', isCore: false, foldable: true, note: 'so that 引出改造目的：让文物调动多重感官讲故事' }
    ],
    trunkEn: 'Curators are redesigning traditional galleries.',
    trunkZh: '策展人正在重新设计传统展厅。',
    tree: [
      { level: 1, badge: '原因状从', role: 'adverbial', text: 'Because museum visitors increasingly seek participatory experiences', explain: '由于博物馆观众越来越看重互动参与体验。' },
      { level: 0, badge: '核心主干', role: 'predicate', text: 'curators are redesigning traditional galleries', explain: '主干动作：策展人正在改造传统展厅。' },
      { level: 1, badge: '目的状从', role: 'adverbial', text: 'so that artifacts can tell stories across multiple senses', explain: '以便文物能够通过多重感官讲述背后的故事。' }
    ],
    literalZh: '因为博物馆参观者越来越多地寻求参与式体验，策展人正在重新设计传统展厅，以便文物能跨越多种感官讲故事。',
    idiomaticZh: '随着博物馆观众越来越看重沉浸式参与体验，策展人正着手改造传统展厅，让文物得以调动多重感官「开口讲故事」。',
    translationTip: '「前因（Because）+ 中主干 + 后目的（so that）」与中文流水句天然同序，顺着翻译即可一气呵成。',
    keyPoint: '先区分 Because 和 so that 两个从句，把中间独立无连词的 curators are redesigning galleries 拎出来作主干。'
  },
  {
    id: 'syn_15',
    source: 'builtin',
    topic: 'society',
    topicLabel: '社会文化',
    difficulty: 2,
    tags: ['clauses', 'non_finite'],
    tagLabels: ['同位语从句', '非谓语后置定语', '被动语态'],
    sentence:
      'The widespread belief that digital archives make physical preservation obsolete has been repeatedly disproved by historians struggling to recover files stored on outdated formats.',
    chunks: [
      { id: 'c1', text: 'The widespread belief', role: 'subject', label: '核心主语', isCore: true, note: '抽象名词作主语，后接同位语从句解释内容' },
      { id: 'c2', text: 'that digital archives make physical preservation obsolete', role: 'appositive', label: '同位语从句', isCore: false, foldable: true, note: '解释 belief 的具体内容，从句成分完整' },
      { id: 'c3', text: 'has been repeatedly disproved', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: '主句现在完成被动谓语：屡次被证伪' },
      { id: 'c4', text: 'by historians', role: 'adverbial', label: '施动者状语', isCore: true, note: '被历史学家证伪' },
      { id: 'c5', text: 'struggling to recover files stored on outdated formats.', role: 'non_finite', label: '双层非谓语定语', isCore: false, foldable: true, note: 'struggling 修饰 historians；stored 修饰 files' }
    ],
    trunkEn: 'The widespread belief has been repeatedly disproved by historians.',
    trunkZh: '这种普遍观念已被历史学家屡次证伪。',
    tree: [
      { level: 0, badge: '核心主干', role: 'predicate', text: 'The widespread belief has been repeatedly disproved by historians', explain: '核心主干：普遍看法屡屡被历史学家证伪。' },
      { level: 1, badge: '同位语从句', role: 'appositive', text: 'that digital archives make physical preservation obsolete', explain: '说明 belief 的内容：数字档案会让实体保存过时。' },
      { level: 1, badge: '现在分词定语', role: 'non_finite', text: 'struggling to recover files', explain: '修饰 historians：正苦苦恢复文件的历史学家。' },
      { level: 2, badge: '过去分词定语', role: 'non_finite', text: 'stored on outdated formats', explain: '嵌套修饰 files：储存在过时格式里的文件。' }
    ],
    literalZh: '数字档案使实体保存过时这一广泛信念，已经被努力恢复存储在过时格式中的文件的历史学家反复证伪。',
    idiomaticZh: '人们普遍认为「有了数字档案，实体保存便已过时」，但历史学家在艰难抢救陈旧格式文件的过程中，屡屡证伪了这一看法。',
    translationTip: '英文被动句「主语 + has been disproved by 施动者 + 长定语」译成中文时，可先亮出「普遍观念」，再转折为主动句「历史学家……屡屡证伪了这一看法」。',
    keyPoint: '先识别 belief + that 完整句是同位语从句，再看清句尾 struggling 与 stored 是两层嵌套非谓语。'
  },
  {
    id: 'syn_16',
    source: 'builtin',
    topic: 'society',
    topicLabel: '社会文化',
    difficulty: 2,
    tags: ['special', 'non_finite'],
    tagLabels: ['插入语分隔', '不定式表语', '定语修饰'],
    sentence:
      'Urban planners, rather than treating aging neighborhoods as blank slates for luxury towers, are increasingly turning to micro-renovations that preserve everyday street life.',
    chunks: [
      { id: 'c1', text: 'Urban planners,', role: 'subject', label: '核心主语', isCore: true, note: '城市规划者' },
      { id: 'c2', text: 'rather than treating aging neighborhoods as blank slates for luxury towers,', role: 'appositive', label: '双逗号对比插入语', isCore: false, foldable: true, note: '插入在主谓之间，否定旧做法' },
      { id: 'c3', text: 'are increasingly turning to', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: '越来越倾向于/转向' },
      { id: 'c4', text: 'micro-renovations', role: 'object', label: '核心宾语', isCore: true, note: '微改造' },
      { id: 'c5', text: 'that preserve everyday street life.', role: 'attributive', label: '定语从句', isCore: false, foldable: true, note: '修饰 micro-renovations：保留日常烟火气的微改造' }
    ],
    trunkEn: 'Urban planners are increasingly turning to micro-renovations.',
    trunkZh: '城市规划者正越来越多地转向微改造。',
    tree: [
      { level: 0, badge: '核心主干', role: 'predicate', text: 'Urban planners are increasingly turning to micro-renovations', explain: '核心动作：规划者转向「微改造」。' },
      { level: 1, badge: '对比插入语', role: 'appositive', text: 'rather than treating aging neighborhoods as blank slates for luxury towers', explain: '不再把老旧街区当成推倒建豪宅的「白板」。' },
      { level: 1, badge: '定语从句', role: 'attributive', text: 'that preserve everyday street life', explain: '限定微改造的特征：留住日常街巷烟火气。' }
    ],
    literalZh: '城市规划者，而不是把老旧街区当作建造豪华高楼的白板，正越来越多地转向保留日常街头生活的微改造。',
    idiomaticZh: '城市规划者不再将老旧街区视作推倒重来、兴建豪宅的空白画布，而是愈发倾向于采用能够留住街巷烟火气的「微改造」。',
    translationTip: '把主谓间的 rather than... 顺译为「不再……而是……」，主语只出现一次，节奏非常干脆。',
    keyPoint: '双逗号包裹的 rather than... 是插入对比块，跳过它立刻对接主句谓语 are increasingly turning to。'
  },
  {
    id: 'syn_17',
    source: 'builtin',
    topic: 'society',
    topicLabel: '社会文化',
    difficulty: 2,
    tags: ['clauses', 'non_finite'],
    tagLabels: ['定语从句嵌套', '条件逻辑', '过去分词修饰'],
    sentence:
      'Universities that measure academic excellence solely through publication counts risk discouraging long-term projects whose real-world impact takes years to materialize.',
    chunks: [
      { id: 'c1', text: 'Universities', role: 'subject', label: '核心主语', isCore: true, note: '高校' },
      { id: 'c2', text: 'that measure academic excellence solely through publication counts', role: 'attributive', label: '主语定语从句', isCore: false, foldable: true, note: '修饰 Universities：仅凭发文量衡量学术水平的高校' },
      { id: 'c3', text: 'risk discouraging', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: 'risk doing sth = 冒着……的风险' },
      { id: 'c4', text: 'long-term projects', role: 'object', label: '核心宾语', isCore: true, note: '长期研究项目' },
      { id: 'c5', text: 'whose real-world impact takes years to materialize.', role: 'attributive', label: 'whose 定语从句', isCore: false, foldable: true, note: '修饰 projects：其现实影响需要多年才能显现的项目' }
    ],
    trunkEn: 'Universities risk discouraging long-term projects.',
    trunkZh: '高校可能会打击长期项目。',
    tree: [
      { level: 0, badge: '核心主干', role: 'predicate', text: 'Universities risk discouraging long-term projects', explain: '主干很短：这类高校有挫伤长期项目的风险。' },
      { level: 1, badge: '主语定从', role: 'attributive', text: 'that measure academic excellence solely through publication counts', explain: '限定什么样的高校：唯论文数量论英雄的高校。' },
      { level: 1, badge: 'whose 定从', role: 'attributive', text: 'whose real-world impact takes years to materialize', explain: '修饰 long-term projects，whose = the projects’。' }
    ],
    literalZh: '仅仅通过发表数量来衡量学术卓越的大学，有打击其现实影响需要多年才能显现的长期项目的风险。',
    idiomaticZh: '那些仅以论文数量衡量学术水准的高校，很可能会挫伤长期科研项目的积极性——而这类项目的现实价值往往需要多年沉淀才会显现。',
    translationTip: '句尾 whose 定从较长，切忌硬挤在「……的长期项目」里，拆出后半句用「而这类项目的……」衔接最地道。',
    keyPoint: '前后各挂一个定语从句夹住主干，先锁中间无引导词的 risk discouraging！'
  },
  {
    id: 'syn_18',
    source: 'builtin',
    topic: 'society',
    topicLabel: '社会文化',
    difficulty: 3,
    tags: ['special', 'clauses'],
    tagLabels: ['定语后置分隔', '比较结构', '非限定定从'],
    sentence:
      'A growing gap has opened between what vocational schools currently teach and the hybrid digital skills that regional employers actually demand, a mismatch that slows youth employment.',
    chunks: [
      { id: 'c1', text: 'A growing gap', role: 'subject', label: '核心主语', isCore: true, note: '日益扩大的鸿沟' },
      { id: 'c2', text: 'has opened', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: '主句谓语：已经出现/拉开' },
      { id: 'c3', text: 'between what vocational schools currently teach and the hybrid digital skills', role: 'adverbial', label: 'between...and 范围修饰', isCore: false, foldable: true, note: '修饰 gap 的具体双方（后置防头重脚轻）' },
      { id: 'c4', text: 'that regional employers actually demand,', role: 'attributive', label: '嵌套定语从句', isCore: false, foldable: true, note: '修饰 hybrid digital skills：当地雇主真正需要的' },
      { id: 'c5', text: 'a mismatch that slows youth employment.', role: 'appositive', label: '概括性同位语+定从', isCore: false, foldable: true, note: '用名词短语 a mismatch 总结前整句话，再接定从说明后果' }
    ],
    trunkEn: 'A growing gap has opened.',
    trunkZh: '一道日益扩大的鸿沟已经拉开。',
    tree: [
      { level: 0, badge: '核心主干', role: 'predicate', text: 'A growing gap has opened', explain: '主语修饰成分 between... 被移到谓语之后（成分分隔），让主干极简。' },
      { level: 1, badge: '后置分隔修饰', role: 'adverbial', text: 'between what vocational schools currently teach and the hybrid digital skills', explain: '点明鸿沟存在于「职校所教」与「复合数字技能」之间。' },
      { level: 2, badge: '定语从句', role: 'attributive', text: 'that regional employers actually demand', explain: '修饰 skills：地区用人单位真正渴求的技能。' },
      { level: 1, badge: '概括同位语', role: 'appositive', text: 'a mismatch that slows youth employment', explain: '逗号+抽象名词 a mismatch 总结前句，译为「这种错配拖慢了……」。' }
    ],
    literalZh: '一道不断扩大的鸿沟已经在职业学校目前教授的内容和地区雇主实际需要的混合数字技能之间打开，这是一种放缓青年就业的不匹配。',
    idiomaticZh: '职业院校现有的教学内容，与当地用人单位真正需要的复合数字技能之间，已出现一道日益扩大的鸿沟，这种供需错配正拖慢青年群体的就业步伐。',
    translationTip: '英文把「主语+has opened」放句首，中文习惯把「between A and B 之间」提到前面铺垫，再用「出现鸿沟，这种错配……」顺承。',
    keyPoint: '识别「主语 + 谓语 + between...」的修饰后置分隔，以及句尾逗号+抽象名词 a mismatch 概括前句的高频考法。'
  },

  /* ══════════════ 人物心理（6 句） ══════════════ */
  {
    id: 'syn_19',
    source: 'builtin',
    topic: 'biography',
    topicLabel: '人物心理',
    difficulty: 1,
    tags: ['core_trunk', 'non_finite'],
    tagLabels: ['主谓宾核心', '过去分词状语', '介词短语'],
    sentence:
      'Raised in a coastal fishing town with scarce academic resources, Lin developed an extraordinary habit of turning everyday setbacks into structured notebooks.',
    chunks: [
      { id: 'c1', text: 'Raised in a coastal fishing town with scarce academic resources,', role: 'non_finite', label: '过去分词状语', isCore: false, foldable: true, note: '交代人物成长背景，逻辑主语是 Lin' },
      { id: 'c2', text: 'Lin', role: 'subject', label: '核心主语', isCore: true, note: '传主主语' },
      { id: 'c3', text: 'developed', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: '主句核心谓语：养成' },
      { id: 'c4', text: 'an extraordinary habit', role: 'object', label: '核心宾语', isCore: true, note: '非同寻常的习惯' },
      { id: 'c5', text: 'of turning everyday setbacks into structured notebooks.', role: 'attributive', label: 'of 动名词定语', isCore: false, foldable: true, note: '解释 habit 的具体内容：把日常挫折整理成体系笔记' }
    ],
    trunkEn: 'Lin developed an extraordinary habit.',
    trunkZh: '林养成了一个非凡的习惯。',
    tree: [
      { level: 1, badge: '分词背景状语', role: 'non_finite', text: 'Raised in a coastal fishing town with scarce academic resources', explain: '过去分词放句首，人物传记题材超高频起手式。' },
      { level: 0, badge: '核心主干', role: 'predicate', text: 'Lin developed an extraordinary habit', explain: '核心动作：林养成了一个了不起的习惯。' },
      { level: 1, badge: 'of 动名词定语', role: 'attributive', text: 'of turning everyday setbacks into structured notebooks', explain: 'turn A into B：将日常挫折梳理成条理清晰的笔记。' }
    ],
    literalZh: '在学术资源匮乏的沿海渔镇长大，林养成了把日常挫折变成结构化笔记本的非凡习惯。',
    idiomaticZh: '林成长于教育资源匮乏的海滨渔村，却养成了一个了不起的习惯：把日常碰到的每一次挫折，都梳理成条理分明的复盘笔记。',
    translationTip: '人物传记里的「of + 动名词长定语」拆成冒号解释句「养成了一个习惯：把……」，读起来极有传记画面感。',
    keyPoint: '句首 Raised 是人物传记最常见的过去分词背景状语，直接往逗号后找主语 Lin 和谓语 developed。'
  },
  {
    id: 'syn_20',
    source: 'builtin',
    topic: 'biography',
    topicLabel: '人物心理',
    difficulty: 1,
    tags: ['clauses', 'core_trunk'],
    tagLabels: ['宾语从句', '对比状语从句', '定语修饰'],
    sentence:
      'Psychologists observe that people who treat momentary anxiety as useful feedback recover far faster than those who view every nervous heartbeat as proof of failure.',
    chunks: [
      { id: 'c1', text: 'Psychologists', role: 'subject', label: '核心主语', isCore: true, note: '心理学家' },
      { id: 'c2', text: 'observe', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: '主句核心谓语：观察到/发现' },
      { id: 'c3', text: 'that people', role: 'object', label: '宾语从句主语', isCore: true, note: 'that 引导宾语从句，内含比较结构' },
      { id: 'c4', text: 'who treat momentary anxiety as useful feedback', role: 'attributive', label: '定语从句 A', isCore: false, foldable: true, note: '修饰第一类人：把短暂焦虑视为有益反馈的人' },
      { id: 'c5', text: 'recover far faster', role: 'object', label: '宾从核心谓语', isCore: true, note: '恢复得快得多' },
      { id: 'c6', text: 'than those who view every nervous heartbeat as proof of failure.', role: 'adverbial', label: '比较状语+定从 B', isCore: false, foldable: true, note: '对比第二类人：把紧张心跳当成失败证明的人' }
    ],
    trunkEn: 'Psychologists observe that people recover far faster than those.',
    trunkZh: '心理学家发现，一类人比另一类人恢复得快得多。',
    tree: [
      { level: 0, badge: '核心主干', role: 'predicate', text: 'Psychologists observe that [people recover far faster]', explain: '主干极清晰：心理学家观察到某类人恢复得远比另一类快。' },
      { level: 1, badge: '定语从句 A', role: 'attributive', text: 'who treat momentary anxiety as useful feedback', explain: '修饰 people：将一时焦虑当作有效反馈的人。' },
      { level: 1, badge: '比较对象+定从 B', role: 'adverbial', text: 'than those who view every nervous heartbeat as proof of failure', explain: 'those 指代 people，与前文构成工整对称比较。' }
    ],
    literalZh: '心理学家观察到，把短暂焦虑当作有用反馈的人，比那些把每一次紧张心跳视为失败证明的人恢复得快得多。',
    idiomaticZh: '心理学家发现，相比那些一感到心慌就自认失败的人，能把短暂焦虑视作有益信号的人，心理复原的速度要快得多。',
    translationTip: '英文「A 比 B 快得多」当 A 和 B 都有长定从时，可用「相比 B，A 的……要快得多」平衡句子重心。',
    keyPoint: '主句谓语是开头的 observe；that 宾语从句里用两个对称的 who 定语从句做人群对比。'
  },
  {
    id: 'syn_21',
    source: 'builtin',
    topic: 'biography',
    topicLabel: '人物心理',
    difficulty: 2,
    tags: ['non_finite', 'clauses'],
    tagLabels: ['现在分词原因状语', '宾语从句', '不定式补足'],
    sentence:
      'Realizing that constant multitasking was eroding her creative depth, the novelist set aside two offline hours every morning to draft chapters without interruption.',
    chunks: [
      { id: 'c1', text: 'Realizing that constant multitasking was eroding her creative depth,', role: 'non_finite', label: '分词原因状语+宾从', isCore: false, foldable: true, note: '现在分词 Realizing 自带宾语从句，表原因' },
      { id: 'c2', text: 'the novelist', role: 'subject', label: '核心主语', isCore: true, note: '这位小说家' },
      { id: 'c3', text: 'set aside', role: 'predicate', label: '核心谓语短语', isCore: true, isPredicate: true, note: '短语动词作核心谓语：留出/专门腾出' },
      { id: 'c4', text: 'two offline hours every morning', role: 'object', label: '核心宾语+时间', isCore: true, note: '每天清晨两小时离线时间' },
      { id: 'c5', text: 'to draft chapters without interruption.', role: 'non_finite', label: '不定式目的状语', isCore: false, foldable: true, note: '交代留出时间的目的：不受打扰地起草章节' }
    ],
    trunkEn: 'The novelist set aside two offline hours every morning.',
    trunkZh: '这位小说家每天早上留出两小时离线时间。',
    tree: [
      { level: 1, badge: '分词状语', role: 'non_finite', text: 'Realizing that constant multitasking was eroding her creative depth', explain: '意识到频繁多任务切换正在蚕食创作深度。' },
      { level: 0, badge: '核心主干', role: 'predicate', text: 'the novelist set aside two offline hours every morning', explain: 'set aside 留出（时间/资金），过去式与原形同形。' },
      { level: 1, badge: '目的状语', role: 'non_finite', text: 'to draft chapters without interruption', explain: '专心致志、不受打扰地撰写章节初稿。' }
    ],
    literalZh: '意识到持续的多任务处理正在侵蚀她的创作深度，这位小说家每天早上留出两个离线小时来不受打扰地起草章节。',
    idiomaticZh: '意识到长期多线程切换正在消耗自己的创作深度后，这位小说家决定每天清晨专门留出两小时断网时段，心无旁骛地撰写书稿。',
    translationTip: '句首 Realizing that... 顺译为「意识到……后」，句尾 to draft... 译作动作衔接，自然流畅。',
    keyPoint: '别被 Realizing 从句里的 was eroding 迷惑，逗号后 the novelist 后的短语动词 set aside 才是主句谓语！'
  },
  {
    id: 'syn_22',
    source: 'builtin',
    topic: 'biography',
    topicLabel: '人物心理',
    difficulty: 2,
    tags: ['special', 'clauses'],
    tagLabels: ['双破折号插入语', '宾语从句', '对比转折'],
    sentence:
      'Longitudinal studies of elite musicians — far from validating the myth of effortless genius — reveal that deliberate feedback matters far more than sheer hours of repetition.',
    chunks: [
      { id: 'c1', text: 'Longitudinal studies of elite musicians', role: 'subject', label: '核心主语', isCore: true, note: '对顶尖音乐家的长期追踪研究' },
      { id: 'c2', text: '— far from validating the myth of effortless genius —', role: 'appositive', label: '双破折号插入语', isCore: false, foldable: true, note: '强语气插入语：非但没有印证「毫不费力的天才」神话' },
      { id: 'c3', text: 'reveal', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: '主句核心谓语：揭示' },
      { id: 'c4', text: 'that deliberate feedback matters far more than sheer hours of repetition.', role: 'object', label: 'that 宾语从句', isCore: true, note: '揭示的核心结论：刻意反馈远胜单纯堆砌时长' }
    ],
    trunkEn: 'Longitudinal studies reveal that deliberate feedback matters far more than sheer hours.',
    trunkZh: '长期追踪研究揭示，刻意反馈远比单纯的时长更重要。',
    tree: [
      { level: 0, badge: '核心主干', role: 'predicate', text: 'Longitudinal studies of elite musicians reveal that...', explain: '主语 studies 跨过破折号插入语直连复数谓语 reveal。' },
      { level: 1, badge: '破折号插入语', role: 'appositive', text: '— far from validating the myth of effortless genius —', explain: '打破刻板印象：远未证实所谓「天生不费力」的神话。' },
      { level: 1, badge: '宾语从句', role: 'object', text: 'deliberate feedback matters far more than sheer hours of repetition', explain: 'matter 作动词表示「至关重要」。' }
    ],
    literalZh: '对精英音乐家的纵向研究——远非验证轻松天才的神话——揭示了刻意反馈比单纯的重复小时数重要得多。',
    idiomaticZh: '针对顶尖音乐家的长期追踪研究非但没有印证所谓「天赋毫不费力」的神话，反而表明：有针对性的刻意反馈，远比单纯机械地堆砌练习时长重要得多。',
    translationTip: '双破折号与双逗号功能相同，翻译时同样用「非但没有……反而表明……」无缝融入中文主线。',
    keyPoint: '先折叠双破折号之间的插入语，主语 studies 立刻牵手核心谓语 reveal。'
  },
  {
    id: 'syn_23',
    source: 'builtin',
    topic: 'biography',
    topicLabel: '人物心理',
    difficulty: 3,
    tags: ['special', 'non_finite'],
    tagLabels: ['Not only 部分倒装', '非谓语结果', '双谓语递进'],
    sentence:
      'Not only did stepping back from a high-pressure career restore his sleep and focus, but it also gave him the clarity to mentor younger engineers facing similar burnout.',
    chunks: [
      { id: 'c1', text: 'Not only', role: 'adverbial', label: '否定副词前置', isCore: false, foldable: true, note: 'Not only 置句首触发前半句部分倒装' },
      { id: 'c2', text: 'did', role: 'predicate', label: '倒装助动词', isCore: true, isPredicate: true, note: '提前至动名词主语前的助动词，与 restore 组成谓语' },
      { id: 'c3', text: 'stepping back from a high-pressure career', role: 'subject', label: '动名词主语', isCore: true, note: '暂别高压职业生涯' },
      { id: 'c4', text: 'restore', role: 'predicate', label: '核心谓语 1', isCore: true, isPredicate: true, note: '与 did 还原为 restored' },
      { id: 'c5', text: 'his sleep and focus,', role: 'object', label: '核心宾语 1', isCore: true, note: '睡眠与专注力' },
      { id: 'c6', text: 'but it also gave him the clarity to mentor younger engineers facing similar burnout.', role: 'adverbial', label: '递进并列分句', isCore: false, foldable: true, note: '正常语序递进分句，内含不定式定语 to mentor 与分词定语 facing' }
    ],
    trunkEn: 'Stepping back from a high-pressure career not only restored his sleep and focus, but also gave him clarity.',
    trunkZh: '暂别高压职场不仅恢复了他的睡眠和专注力，还赋予了他清醒的头脑。',
    tree: [
      { level: 0, badge: '倒装主干', role: 'predicate', text: 'Not only did [stepping back...] restore his sleep and focus', explain: '还原为：Stepping back from a high-pressure career not only restored...。' },
      { level: 1, badge: '递进分句', role: 'adverbial', text: 'but it also gave him the clarity', explain: 'it 指代前文的 stepping back 这一决定。' },
      { level: 2, badge: '双层非谓语定语', role: 'non_finite', text: 'to mentor younger engineers facing similar burnout', explain: 'to mentor 修饰 clarity；facing 修饰 younger engineers。' }
    ],
    literalZh: '从高压职业生涯中退后一步不仅恢复了他的睡眠和专注力，还给了他指导面临类似倦怠的年轻工程师的清晰头脑。',
    idiomaticZh: '从高压职场中暂时抽身，不仅让他找回了安稳睡眠与专注力，也赋予了他一份清醒与从容，去指导那些正深陷类似职业倦怠的年轻工程师。',
    translationTip: '把句尾「the clarity to mentor... facing...」拆成顺承动作「赋予了他清醒与从容，去指导……」，自然不累赘。',
    keyPoint: 'Not only did + 动名词长主语 + restore 是倒装叠加动名词主语的双重陷阱，把 did 归位立刻看穿！'
  },
  {
    id: 'syn_24',
    source: 'builtin',
    topic: 'biography',
    topicLabel: '人物心理',
    difficulty: 3,
    tags: ['clauses', 'non_finite', 'special'],
    tagLabels: ['让步状语从句', '非限定定从', '现在分词伴随'],
    sentence:
      'Although early critics dismissed her field notes as overly anecdotal, her patient documentation of everyday habits eventually laid the groundwork for behavioral economics, reshaping how policymakers design nudges.',
    chunks: [
      { id: 'c1', text: 'Although early critics dismissed her field notes as overly anecdotal,', role: 'adverbial', label: '让步状语从句', isCore: false, foldable: true, note: 'dismiss A as B：把 A 轻视为 B' },
      { id: 'c2', text: 'her patient documentation', role: 'subject', label: '核心主语', isCore: true, note: '她耐心的记录' },
      { id: 'c3', text: 'of everyday habits', role: 'attributive', label: '介词后置定语', isCore: false, foldable: true, note: '修饰 documentation：对日常习惯的记录' },
      { id: 'c4', text: 'eventually laid', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: 'lay the groundwork for = 为……奠定基础' },
      { id: 'c5', text: 'the groundwork for behavioral economics,', role: 'object', label: '核心宾语', isCore: true, note: '行为经济学的基础' },
      { id: 'c6', text: 'reshaping how policymakers design nudges.', role: 'non_finite', label: '现在分词结果状语+宾从', isCore: false, foldable: true, note: '逗号+reshaping 引出深远影响，内嵌 how 宾语从句' }
    ],
    trunkEn: 'Her patient documentation eventually laid the groundwork for behavioral economics.',
    trunkZh: '她耐心的记录最终为行为经济学奠定了基础。',
    tree: [
      { level: 1, badge: '让步状从', role: 'adverbial', text: 'Although early critics dismissed her field notes as overly anecdotal', explain: '尽管早期批评者嗤之以鼻，认为她的田野笔记过于零散琐碎。' },
      { level: 0, badge: '核心主干', role: 'predicate', text: 'her patient documentation of everyday habits eventually laid the groundwork for behavioral economics', explain: '核心主干：她对日常习惯的耐心记录最终奠定了行为经济学的基石。' },
      { level: 1, badge: '分词结果状语', role: 'non_finite', text: 'reshaping how policymakers design nudges', explain: '逗号+reshaping 表长远后果，并重塑了政策制定者设计「助推」机制的方式。' }
    ],
    literalZh: '尽管早期批评者将她的田野笔记贬为过于轶事化，但她对日常习惯的耐心记录最终为行为经济学奠定了基础，重塑了政策制定者如何设计助推。',
    idiomaticZh: '尽管早期评论者曾轻视她的田野笔记，认为不过是零散轶事，但她对日常习惯的耐心记录最终为行为经济学奠定了基石，并深刻重塑了政策制定者设计「助推」策略的方式。',
    translationTip: '全句呈「让步转折（Although）→ 核心转折成就（laid）→ 深远余波（reshaping）」三段式，中文按原序分三小句顺译即可拿满分。',
    keyPoint: '先锁中间主句谓语 laid，前后 Although 从句与句尾 reshaping 分词状语一折即清。'
  }
];
