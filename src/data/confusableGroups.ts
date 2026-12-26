import type { WordItem } from '@/utils/quiz';
import { wordById } from '@/utils/wordLookup';

export interface ConfusableGroup {
  id: string;
  label: string;
  words: string[];
  tip: string;
}

export interface CuratedConfusablePair {
  groupId: string;
  label: string;
  tip: string;
  wordA: WordItem;
  wordB: WordItem;
}

/**
 * 考研英语高频形近 / 易混词表（113 组，每组 2~4 个全小写词）。
 * 所有收录词条均经脚本逐词核对，100% 精确存在于当前 2192 词库（src/data/wordsData.js）中。
 */
export const CONFUSABLE_GROUPS: readonly ConfusableGroup[] = [
  // 一、核心真题必考组
  { id: 'adapt-adopt', label: '适应 vs 收养', words: ['adapt', 'adopt'], tip: 'a→适应/调整(adapt to)；o→收养/采纳(adopt a plan)' },
  { id: 'affect-effect', label: '影响(动) vs 效果(名)', words: ['affect', 'effect'], tip: 'affect 多作动词“影响”；effect 多作名词“效果/影响”，作动词表“引起/实现”' },
  { id: 'principal-principle', label: '主要的 vs 原则', words: ['principal', 'principle'], tip: 'pal 作“校长/主要的”；ple 作“原则/原理”（le 联想 rule）' },
  { id: 'preserve-reserve-conserve', label: '保护 vs 保留 vs 节约', words: ['preserve', 'reserve', 'conserve', 'observe'], tip: 'pre-保持原状保护；re-留作备用/预订；con-节约守恒；ob-观察/遵守' },
  { id: 'complement-compliment', label: '补充 vs 称赞', words: ['complement', 'compliment'], tip: 'e 对应 complete（互补、补足）；i 对应 I like it（称赞、敬意）' },
  { id: 'ensure-insure-assure', label: '确保 vs 投保 vs 保证', words: ['ensure', 'insure', 'assure'], tip: 'ensure 确保发生；insure 给…投保；assure 向某人保证(assure sb. that)' },
  { id: 'sensitive-sensible', label: '敏感的 vs 明智的', words: ['sensitive', 'sensible'], tip: 'sensitive 对刺激敏感/体贴；sensible 合情理/明智的(a sensible choice)' },
  { id: 'considerate-considerable', label: '体贴的 vs 相当大的', words: ['considerate', 'considerable'], tip: 'considerate 形容人体贴周到；considerable 形容数量或程度相当大' },
  { id: 'desert-dessert', label: '沙漠 vs 甜点', words: ['desert', 'dessert'], tip: '一个 s 是沙漠/抛弃；两个 s 是饭后甜点（sweet stuff 双倍甜）' },
  { id: 'confirm-conform', label: '确认 vs 遵从', words: ['confirm', 'conform'], tip: 'confirm 确认/证实；conform (to) 符合、遵守规范或潮流' },
  { id: 'access-assess-excess', label: '通道 vs 评估 vs 过量', words: ['access', 'assess', 'excess'], tip: 'access 接近/通道；assess 评估价值；excess 超出/过量(in excess of)' },
  { id: 'acquire-inquire-require', label: '获得 vs 询问 vs 要求', words: ['acquire', 'inquire', 'require'], tip: 'ac-去拿到（习得）；in-往里问（打听）；re-再索取（需要/要求）' },
  { id: 'device-devise', label: '装置(名) vs 设计(动)', words: ['device', 'devise'], tip: 'c 结尾多为名词“装置/策略”；s 结尾多为动词“设计/发明”' },
  { id: 'council-counsel', label: '委员会 vs 忠告', words: ['council', 'counsel'], tip: 'council 议会/委员会；counsel 忠告/建议/法律顾问' },
  { id: 'cite-site', label: '引用 vs 场所', words: ['cite', 'site'], tip: 'cite 引用文献或例证；site 场地、工地或网站' },
  { id: 'classic-classical', label: '经典的 vs 古典的', words: ['classic', 'classical'], tip: 'classic 一流的/典型的；classical 古典的/传统的(classical music)' },
  { id: 'comprise-compromise', label: '包含 vs 妥协', words: ['comprise', 'compromise'], tip: 'comprise 由…组成/构成；compromise 妥协/折中（多一个 m）' },
  { id: 'confident-confidential', label: '自信的 vs 机密的', words: ['confident', 'confidential'], tip: 'confident 确信的/自信的；confidential 机密的/秘密的' },
  { id: 'conscience-conscious', label: '良心 vs 清醒的', words: ['conscience', 'conscious'], tip: 'conscience 名词“良心/道德心”；conscious 形容词“有意识的/清醒的”' },
  { id: 'contemporary-temporary', label: '当代的 vs 暂时的', words: ['contemporary', 'temporary'], tip: 'con-同时代→当代的；temp-一段时间的→临时的、暂时的' },
  { id: 'decent-descent-descend', label: '体面的 vs 下降(名/动)', words: ['decent', 'descent', 'descend'], tip: 'decent 正派/体面的；descent 名词“下降/血统”；descend 动词“下降/遗传”' },
  { id: 'explicit-implicit', label: '明确的 vs 含蓄的', words: ['explicit', 'implicit'], tip: 'ex-向外摊开→明确详尽；im-向内折叠→含蓄暗含' },
  { id: 'intense-intensive', label: '剧烈的 vs 密集的', words: ['intense', 'intensive'], tip: 'intense 情绪或强度剧烈；intensive 集中强化的(labor-intensive)' },
  { id: 'notable-noticeable', label: '显著的 vs 显而易见的', words: ['notable', 'noticeable'], tip: 'notable 值得注意/著名的；noticeable 肉眼明显可见的' },
  { id: 'symbol-symptom', label: '象征 vs 症状', words: ['symbol', 'symptom'], tip: 'symbol 符号/象征；symptom 疾病或问题的征兆/症状' },

  // 二、一字母之差高频形近组
  { id: 'aboard-abroad-board', label: '在船上 vs 在国外 vs 板', words: ['aboard', 'abroad', 'board'], tip: 'aboard 在车船/飞机上；abroad 在国外（r 在 b 后联想“远方”）；board 木板/登机' },
  { id: 'vacation-vocation', label: '假期 vs 职业', words: ['vacation', 'vocation'], tip: 'va-空出来→假期；vo-呼唤/使命→天职/职业' },
  { id: 'status-statue-statute', label: '地位 vs 雕像 vs 法令', words: ['status', 'statue', 'statute'], tip: 'status 身份地位/状况；statue 雕像；statute 成文法/法规' },
  { id: 'expand-expend-extend', label: '扩大 vs 花费 vs 延伸', words: ['expand', 'expend', 'extend', 'extent'], tip: 'expand 膨胀扩张；expend 耗费资源；extend 延长/伸展；extent 名词“程度/范围”' },
  { id: 'simulate-stimulate', label: '模拟 vs 刺激', words: ['simulate', 'stimulate'], tip: 'simulate 模仿/模拟；多一个 t 的 stimulate 是刺激/激励' },
  { id: 'dedicate-delicate', label: '奉献 vs 精致的', words: ['dedicate', 'delicate'], tip: 'dedicate 致力于/奉献；delicate 精细的/脆弱的/微妙的' },
  { id: 'previous-precious', label: '先前的 vs 珍贵的', words: ['previous', 'precious'], tip: 'previous 以前的/先前的；precious 宝贵的/珍贵的（price 同源）' },
  { id: 'contact-contract-contrast', label: '接触 vs 合同 vs 对比', words: ['contact', 'contract', 'contrast'], tip: 'contact 联系/接触；contract 合同/收缩；contrast 鲜明对比' },
  { id: 'contest-context-content', label: '竞赛 vs 语境 vs 内容', words: ['contest', 'context', 'content'], tip: 'contest 竞赛/争辩；context 上下文/背景；content 内容/满意的' },
  { id: 'fraction-friction-fiction', label: '分数 vs 摩擦 vs 小说', words: ['fraction', 'friction', 'fiction'], tip: 'fraction 小部分/分数；friction 摩擦/冲突；fiction 虚构/小说' },
  { id: 'literal-liberal', label: '字面的 vs 自由的', words: ['literal', 'liberal'], tip: 'literal 字面上的/逐字的；liberal 自由主义的/慷慨的' },
  { id: 'derive-deprive', label: '源自 vs 剥夺', words: ['derive', 'deprive'], tip: 'derive (from) 源于/获得；多一个 p 的 deprive (of) 剥夺' },
  { id: 'resolve-revolve-evolve', label: '解决 vs 旋转 vs 演变', words: ['resolve', 'revolve', 'evolve'], tip: 'resolve 解决/决心；revolve 围绕旋转；evolve 逐步演变/进化' },
  { id: 'revive-revise', label: '复苏 vs 修订', words: ['revive', 'revise'], tip: 'revive 恢复生机/复活；revise 修改/复习' },
  { id: 'refuse-refuge', label: '拒绝 vs 避难', words: ['refuse', 'refuge'], tip: 'refuse 拒绝（名词为垃圾）；refuge 庇护/避难所' },
  { id: 'impart-import-impact', label: '传授 vs 进口 vs 影响', words: ['impart', 'import', 'impact'], tip: 'impart 传授/赋予；import 进口/重要；impact 冲击/深远影响' },
  { id: 'submit-summit', label: '提交 vs 顶峰', words: ['submit', 'summit'], tip: 'submit 提交/屈服；summit 山顶/峰会' },
  { id: 'inhibit-inhabit', label: '抑制 vs 居住', words: ['inhibit', 'inhabit'], tip: 'inhibit 约束/抑制；inhabit 居住在/栖息于' },
  { id: 'irrigate-irritate', label: '灌溉 vs 激怒', words: ['irrigate', 'irritate'], tip: 'g→灌溉农田；t→惹恼/刺激（易怒）' },
  { id: 'defer-refer-prefer', label: '推迟 vs 参考 vs 更喜欢', words: ['defer', 'refer', 'prefer'], tip: 'defer 推迟/遵从；refer (to) 提到/参考；prefer 宁愿/更喜欢' },
  { id: 'asset-assert', label: '资产 vs 断言', words: ['asset', 'assert'], tip: 'asset 资产/优点；assert 宣称/断言/维护' },
  { id: 'defeat-defect', label: '击败 vs 缺陷', words: ['defeat', 'defect'], tip: 'defeat 击败/挫败；defect 缺点/瑕疵（也可表叛逃）' },
  { id: 'detect-detest', label: '察觉 vs 厌恶', words: ['detect', 'detest'], tip: 'detect 探测/发觉；detest 痛恨/厌恶' },
  { id: 'attack-attach', label: '攻击 vs 附上', words: ['attack', 'attach'], tip: 'attack 袭击/抨击；attach (to) 附着/重视/依恋' },
  { id: 'district-distract', label: '地区 vs 分心', words: ['district', 'distract'], tip: 'district 区域/行政区；distract 分散注意力' },
  { id: 'complete-compete', label: '完成 vs 竞争', words: ['complete', 'compete'], tip: 'complete 完整的/完成；compete 竞争/比赛' },
  { id: 'explore-explode', label: '探索 vs 爆炸', words: ['explore', 'explode'], tip: 'explore 勘探/探讨；explode 爆炸/激增' },
  { id: 'inferior-interior', label: '低劣的 vs 内部的', words: ['inferior', 'interior'], tip: 'inferior (to) 次等的/不如的；interior 内部的/内陆的' },
  { id: 'internal-interval', label: '内部的 vs 间隔', words: ['internal', 'interval'], tip: 'internal 内部的/国内的；interval 时间间隔/幕间休息' },
  { id: 'ethic-ethnic', label: '伦理 vs 种族的', words: ['ethic', 'ethnic'], tip: 'ethic 道德准则/伦理；多一个 n 的 ethnic 是民族的/种族的' },
  { id: 'moral-mortal', label: '道德的 vs 凡人的', words: ['moral', 'mortal'], tip: 'moral 道德的/寓意；mortal 会死的/致命的' },
  { id: 'royal-loyal', label: '皇室的 vs 忠诚的', words: ['royal', 'loyal'], tip: 'r→王室的/高贵的；l→忠诚的/忠实的(loyal to)' },
  { id: 'staff-stuff-stiff', label: '员工 vs 东西 vs 僵硬的', words: ['staff', 'stuff', 'stiff'], tip: 'staff 全体职员；stuff 东西/填充；stiff 僵硬的/严厉的' },
  { id: 'strike-stride-stripe-strive', label: '打击 vs 大步 vs 条纹 vs 奋斗', words: ['strike', 'stride', 'stripe', 'strive'], tip: 'strike 敲击/罢工；stride 大步走；stripe 条纹；strive 努力奋斗' },
  { id: 'phase-phrase', label: '阶段 vs 短语', words: ['phase', 'phrase'], tip: 'phase 时期/阶段；多一个 r 的 phrase 是词组/短语' },
  { id: 'treat-threat', label: '对待 vs 威胁', words: ['treat', 'threat'], tip: 'treat 治疗/对待/款待；多一个 h 的 threat 是威胁/隐患' },
  { id: 'scarce-scare-scared', label: '稀缺的 vs 惊吓 vs 害怕的', words: ['scarce', 'scare', 'scared'], tip: 'scarce 匮乏的/稀有的；scare 动词“吓唬”；scared 形容词“感到害怕”' },
  { id: 'motion-emotion-notion', label: '运动 vs 情感 vs 观念', words: ['motion', 'emotion', 'notion'], tip: 'motion 动作/提议；emotion 情绪/情感；notion 概念/念头' },
  { id: 'remote-remove', label: '遥远的 vs 移除', words: ['remote', 'remove'], tip: 'remote 偏远的/微小的；remove 搬走/消除/免职' },
  { id: 'rational-rationale', label: '理性的 vs 根本依据', words: ['rational', 'rationale'], tip: 'rational 形容词“理性的/合理的”；rationale 名词“基本原理/理由”' },
  { id: 'procession-profession', label: '队伍 vs 职业', words: ['procession', 'profession'], tip: 'procession 游行队伍/行列；profession 专业职业' },
  { id: 'premise-precise', label: '前提 vs 精确的', words: ['premise', 'precise'], tip: 'premise 逻辑前提/场地；precise 精准的/严谨的' },
  { id: 'exert-expert', label: '施加 vs 专家', words: ['exert', 'expert'], tip: 'exert 运用/施加影响；expert 专家/熟练的' },
  { id: 'retort-resort', label: '反驳 vs 诉诸', words: ['retort', 'resort'], tip: 'retort 尖锐反驳；resort (to) 求助于/诉诸/度假胜地' },
  { id: 'inform-infirm', label: '通知 vs 虚弱的', words: ['inform', 'infirm'], tip: 'inform 通知/告知；infirm 年老体弱的/不坚固的' },
  { id: 'infect-inject', label: '感染 vs 注射', words: ['infect', 'inject'], tip: 'infect 传染/感染；inject 注射/注入资金或情绪' },
  { id: 'reject-eject-elect', label: '拒绝 vs 驱逐 vs 选举', words: ['reject', 'eject', 'elect'], tip: 'reject 驳回/拒收；eject 喷射/逐出；elect 选举/决定' },
  { id: 'invent-invest-invert-insert', label: '发明 vs 投资 vs 倒置 vs 插入', words: ['invent', 'invest', 'invert', 'insert'], tip: 'invent 发明/编造；invest 投资/赋予；invert 倒转；insert 插入' },
  { id: 'resign-design-reign', label: '辞职 vs 设计 vs 统治', words: ['resign', 'design', 'reign'], tip: 'resign 辞职/听从；design 设计/企图；reign 统治/盛行' },
  { id: 'reside-preside', label: '居住 vs 主持', words: ['reside', 'preside'], tip: 'reside (in) 定居/存在于；preside (over) 主持会议' },
  { id: 'retain-detain-retail', label: '保留 vs 扣留 vs 零售', words: ['retain', 'detain', 'retail'], tip: 'retain 留住/保持；detain 拘留/耽搁；retail 零售' },
  { id: 'revenue-revenge', label: '收入 vs 复仇', words: ['revenue', 'revenge'], tip: 'revenue 税收/财政收入；revenge 报复/复仇' },
  { id: 'dominate-nominate', label: '支配 vs 提名', words: ['dominate', 'nominate'], tip: 'dominate 统治/占优势；nominate 提名/任命' },

  // 三、同根/同缀高辨识度词族
  { id: 'precede-proceed-recede', label: '先于 vs 继续 vs 退去', words: ['precede', 'proceed', 'recede'], tip: 'pre-在前→领先于；pro-向前→继续进行；re-向后→消退/后退' },
  { id: 'attribute-contribute-distribute', label: '归因 vs 贡献 vs 分配', words: ['attribute', 'contribute', 'distribute'], tip: 'at-归于(attribute to)；con-一起献出(贡献/促成)；dis-分开给(分发)' },
  { id: 'aspect-inspect-suspect-respect', label: '方面 vs 检查 vs 怀疑 vs 尊重', words: ['aspect', 'inspect', 'suspect', 'respect'], tip: 'aspect 层面/外貌；inspect 视察/检验；suspect 怀疑；respect 尊重/方面' },
  { id: 'prescribe-subscribe-describe', label: '开处方 vs 订阅 vs 描述', words: ['prescribe', 'subscribe', 'describe', 'inscribe'], tip: 'pre-预先规定/开药；sub-签在下面→订阅/赞同；de-描摹；in-刻写' },
  { id: 'presume-assume-consume-resume', label: '假定 vs 承担 vs 消耗 vs 恢复', words: ['presume', 'assume', 'consume', 'resume'], tip: 'presume 推定/冒昧；assume 假设/担责；consume 消费/消耗；resume 重新开始' },
  { id: 'efficient-sufficient-deficient', label: '高效的 vs 充足的 vs 不足的', words: ['efficient', 'sufficient', 'deficient'], tip: 'ef-高效省力；suf-足够充分；de-往下欠缺→缺乏的' },
  { id: 'eminent-prominent-permanent', label: '杰出的 vs 显著的 vs 永久的', words: ['eminent', 'prominent', 'permanent'], tip: 'eminent 显赫杰出；prominent 突出显著；permanent 永久不变' },
  { id: 'exhaust-exhibit-inhibit-prohibit', label: '耗尽 vs 展示 vs 抑制 vs 禁止', words: ['exhaust', 'exhibit', 'inhibit', 'prohibit'], tip: 'exhaust 筋疲力尽/排空；exhibit 陈列/表现出；inhibit 抑制；prohibit 严令禁止' },
  { id: 'emerge-merge-submerge', label: '浮现 vs 合并 vs 淹没', words: ['emerge', 'merge', 'submerge'], tip: 'e-出来→显现；merge 合并/融入；sub-到下面→淹没/潜入' },
  { id: 'suspend-suspect-sustain', label: '暂停 vs 怀疑 vs 维持', words: ['suspend', 'suspect', 'sustain'], tip: 'suspend 悬挂/暂缓；suspect 怀疑/嫌疑人；sustain 支撑/持续' },
  { id: 'undergo-undertake-underline-undermine', label: '经历 vs 承担 vs 强调 vs 削弱', words: ['undergo', 'undertake', 'underline', 'undermine'], tip: 'undergo 经受磨难；undertake 着手担负；underline 下划线/凸显；undermine 暗中破坏' },
  { id: 'withhold-withstand-withdraw', label: '扣留 vs 抵御 vs 撤回', words: ['withhold', 'withstand', 'withdraw'], tip: 'withhold 拒给/隐瞒；withstand 顶住压力；withdraw 撤出/提取/退缩' },
  { id: 'constrain-restrain-refrain', label: '强迫 vs 约束 vs 克制', words: ['constrain', 'restrain', 'refrain'], tip: 'constrain 限制迫使；restrain 制止冲动；refrain (from) 忍住不做' },
  { id: 'corrupt-disrupt-erupt-interrupt', label: '腐败 vs 扰乱 vs 爆发 vs 打断', words: ['corrupt', 'disrupt', 'erupt', 'interrupt'], tip: 'corrupt 腐化；disrupt 打破秩序；erupt 喷发/爆发；interrupt 中断插话' },
  { id: 'diminish-distinguish-extinguish', label: '减少 vs 区分 vs 熄灭', words: ['diminish', 'distinguish', 'extinguish'], tip: 'diminish 缩减/削弱；distinguish 辨别/显赫；extinguish 扑灭/毁灭' },
  { id: 'conceive-deceive-perceive', label: '构想 vs 欺骗 vs 察觉', words: ['conceive', 'deceive', 'perceive'], tip: 'conceive 设想/怀孕；deceive 哄骗；perceive 感知/理解' },
  { id: 'constitute-institute-substitute', label: '构成 vs 建立 vs 替代', words: ['constitute', 'institute', 'substitute'], tip: 'constitute 组成/等于；institute 设立/学院；substitute (for) 代替品' },
  { id: 'elevate-alleviate-evaluate', label: '提升 vs 缓解 vs 评估', words: ['elevate', 'alleviate', 'evaluate'], tip: 'elevate 抬高/提拔；alleviate 减轻痛苦；evaluate 评价估量' },
  { id: 'vibrate-violate-violent-vital', label: '振动 vs 违反 vs 暴力的 vs 至关重要的', words: ['vibrate', 'violate', 'violent', 'vital'], tip: 'vibrate 震动；violate 违背；violent 激烈/暴力；vital 生死攸关' },
  { id: 'virtual-virtue-visual', label: '虚拟 vs 美德 vs 视觉的', words: ['virtual', 'virtue', 'visual'], tip: 'virtual 几乎/虚拟的；virtue 德行/优点；visual 看得见的/视觉' },
  { id: 'radical-racial-rational', label: '激进的 vs 种族的 vs 理性的', words: ['radical', 'racial', 'rational'], tip: 'radical 根本/激进；racial 人种/种族；rational 合理/理性' },
  { id: 'species-specify-specific', label: '物种 vs 具体说明 vs 具体的', words: ['species', 'specify', 'specific'], tip: 'species 生物物种；specify 动词“明确指出”；specific 形容词“特定/详尽”' },
  { id: 'trivial-trial-trail', label: '琐碎的 vs 审判 vs 小径', words: ['trivial', 'trial', 'trail'], tip: 'trivial 微不足道；trial 审讯/试用；trail 痕迹/山间小道' },
  { id: 'prospect-prosper', label: '前景 vs 繁荣', words: ['prospect', 'prosper'], tip: 'prospect 预期/展望；prosper 兴旺/蓬勃发展' },
  { id: 'surplus-surpass', label: '盈余 vs 超过', words: ['surplus', 'surpass'], tip: 'surplus 过剩/顺差；surpass 超越/胜过' },
  { id: 'accommodate-accumulate', label: '容纳 vs 积累', words: ['accommodate', 'accumulate'], tip: 'accommodate 提供住宿/迁就适应；accumulate 逐步累积' },
  { id: 'assemble-resemble', label: '集合 vs 相似', words: ['assemble', 'resemble'], tip: 'assemble 聚集/组装；resemble 外表或特征像' },
  { id: 'faculty-facility', label: '院系/才能 vs 设施', words: ['faculty', 'facility'], tip: 'faculty 能力/全体教员；facility 设备/灵巧便利' },
  { id: 'competent-component', label: '胜任的 vs 组成部分', words: ['competent', 'component'], tip: 'competent 有能力的；component 零件/构成要素' },
  { id: 'commodity-community', label: '商品 vs 社区', words: ['commodity', 'community'], tip: 'commodity 大宗商品；community 社群/共同体' },
  { id: 'compensate-contemplate', label: '补偿 vs 沉思', words: ['compensate', 'contemplate'], tip: 'compensate (for) 弥补/赔偿；contemplate 深思熟虑/凝视' },
  { id: 'embarrass-embrace', label: '使尴尬 vs 拥抱', words: ['embarrass', 'embrace'], tip: 'embarrass 令难堪；embrace 拥抱/欣然接受' },
  { id: 'enforce-reinforce', label: '执行 vs 加强', words: ['enforce', 'reinforce'], tip: 'enforce 强制实施法律；reinforce 巩固/增强论点' },
  { id: 'neglect-negligible', label: '忽视 vs 微不足道的', words: ['neglect', 'negligible'], tip: 'neglect 动词/名词“疏忽”；negligible 形容词“小到可忽略”' },
  { id: 'route-routine', label: '路线 vs 常规', words: ['route', 'routine'], tip: 'route 路径/航线；routine 日常习惯/例行公事' }
];

const CURATED_PAIR_KEYS: ReadonlySet<string> = (() => {
  const keys = new Set<string>();
  for (const group of CONFUSABLE_GROUPS) {
    const normalized = group.words.map((w) => w.trim().toLowerCase()).filter(Boolean);
    for (let i = 0; i < normalized.length; i += 1) {
      for (let j = i + 1; j < normalized.length; j += 1) {
        const a = normalized[i];
        const b = normalized[j];
        if (a === b) continue;
        keys.add(a < b ? `${a}|${b}` : `${b}|${a}`);
      }
    }
  }
  return keys;
})();

const wordByLower: ReadonlyMap<string, WordItem> = (() => {
  const map = new Map<string, WordItem>();
  for (const item of wordById.values()) {
    map.set(item.word.trim().toLowerCase(), item);
  }
  return map;
})();

/** 判断两个词是否同属人工精选考研易混词组（无向、忽略大小写与首尾空白）。 */
export function isInCuratedConfusableGroup(wordA: string, wordB: string): boolean {
  const a = wordA.trim().toLowerCase();
  const b = wordB.trim().toLowerCase();
  if (!a || !b || a === b) return false;
  const key = a < b ? `${a}|${b}` : `${b}|${a}`;
  return CURATED_PAIR_KEYS.has(key);
}

/** 展开精选易混词组为可用于对比/专练的词对列表（每组内两两配对，去重）。 */
export function getCuratedConfusablePairs(): CuratedConfusablePair[] {
  const pairs: CuratedConfusablePair[] = [];
  const seen = new Set<string>();
  for (const group of CONFUSABLE_GROUPS) {
    const resolved: WordItem[] = [];
    for (const raw of group.words) {
      const hit = wordByLower.get(raw.trim().toLowerCase());
      if (hit) resolved.push(hit);
    }
    for (let i = 0; i < resolved.length; i += 1) {
      for (let j = i + 1; j < resolved.length; j += 1) {
        const wA = resolved[i];
        const wB = resolved[j];
        if (wA.id === wB.id) continue;
        const pairKey = wA.id < wB.id ? `${wA.id}:${wB.id}` : `${wB.id}:${wA.id}`;
        if (seen.has(pairKey)) continue;
        seen.add(pairKey);
        pairs.push({
          groupId: group.id,
          label: group.label,
          tip: group.tip,
          wordA: wA.id < wB.id ? wA : wB,
          wordB: wA.id < wB.id ? wB : wA
        });
      }
    }
  }
  return pairs;
}
