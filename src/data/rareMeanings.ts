import words from '@/data/wordsData';
import type { WordItem } from '@/utils/quiz';

export interface RareMeaningInfo {
  common: string;    // 常见熟义（简短，如「小说」「长篇小说」）
  highlight: string; // 考研高频僻义（简短精准，如「新颖的」「诉讼」）
  tip: string;       // 一句话真题避坑提示（严格 <= 28 字）
}

/**
 * 考研英语一/二高频「熟词僻义」精选词表（125 词）
 * 每一个 key 均为全小写，且精确存在于 src/data/wordsData.js 中。
 */
export const RARE_MEANINGS: Readonly<Record<string, RareMeaningInfo>> = {
  action: { common: '行动', highlight: '诉讼', tip: '法律语境 legal action 常指提起诉讼。' },
  appreciate: { common: '感激；欣赏', highlight: '升值；理解', tip: '经济语境作不及物动词指货币或资产升值。' },
  appropriate: { common: '适当的', highlight: '挪用；拨款', tip: '作动词读重音移后，财政治理文常译挪用款项。' },
  bar: { common: '酒吧', highlight: '阻挡；禁止', tip: 'bar sb. from 固定搭配译禁止某人做。' },
  bear: { common: '熊', highlight: '承受；承担', tip: '考研几乎不考动物义，多考忍受、承担责任或支撑。' },
  bill: { common: '账单；钞票', highlight: '议案；法案', tip: '政治与立法阅读高频指提交审议的法案或议案。' },
  board: { common: '木板', highlight: '董事会；上船', tip: '商业新闻 the board 指董事会，勿直译成木板。' },
  brand: { common: '品牌', highlight: '加污名于', tip: '作动词常译把…打上坏烙印或贴上负面标签。' },
  breed: { common: '繁殖', highlight: '酿成；培养', tip: '接负面结果时译引发酿成，如滋生怨恨或危机。' },
  cast: { common: '扔，抛', highlight: '投射；全体演员', tip: 'cast doubt on 译使怀疑，影视指阵容。' },
  cement: { common: '水泥', highlight: '巩固；加强', tip: '作动词接关系/合作/联盟时，译为巩固加强。' },
  champion: { common: '冠军', highlight: '捍卫；拥护', tip: '作动词高频指大力拥护、支持或捍卫某项主张。' },
  check: { common: '检查', highlight: '抑制；支票', tip: 'in check 表示控制抑制，勿一律译检查。' },
  cite: { common: '引用', highlight: '传讯；列举', tip: '除引证文献外，法律语境指传讯传唤当事方。' },
  claim: { common: '声称', highlight: '索赔；夺去', tip: '商业与灾难语境常译索赔、索要，或夺去生命。' },
  commercial: { common: '商业的', highlight: '广告', tip: '作可数名词单数或复数时，常指电视/广播商业广告。' },
  commission: { common: '委员会', highlight: '佣金；委托', tip: '商贸指佣金抽成，作动词指委托创作或调查。' },
  commute: { common: '通勤', highlight: '减刑', tip: '除上下班通勤外，司法语境常译为减轻刑罚。' },
  complimentary: { common: '赞美的', highlight: '免费赠送的', tip: '遇到门票/早餐/样本搭配，优先译作免费赠送的。' },
  conduct: { common: '行为', highlight: '实施；传导', tip: 'conduct a study 指开展实施研究。' },
  contract: { common: '合同', highlight: '收缩；感染', tip: '作动词在经济/物理中指收缩，医疗语境指染病。' },
  court: { common: '法庭；球场', highlight: '讨好；招致', tip: '作动词接人物指讨好追求，接风险/批评常译招致。' },
  critical: { common: '批判的', highlight: '关键的；危急的', tip: '不要见词就译批判，先看是否指至关重要或危急。' },
  current: { common: '当前的', highlight: '水流；电流', tip: '作名词指水流、气流或电流，引申为社会思潮。' },
  default: { common: '默认值', highlight: '违约；拖欠', tip: '金融新闻指债务违约，绝非电脑设置默认值。' },
  deliver: { common: '递送', highlight: '发表；履行', tip: '接演讲译发表，接承诺译兑现，医学指接生。' },
  desert: { common: '沙漠', highlight: '抛弃；遗弃', tip: '作动词重音在后，表示抛弃人或擅离职守岗位。' },
  digest: { common: '消化', highlight: '领会；摘要', tip: '抽象语境指理解领会，作名词常指文摘或要点摘要。' },
  discharge: { common: '排出', highlight: '准许离开；履行', tip: '接责任义务译履行，医院语境常译准许出院。' },
  discipline: { common: '纪律', highlight: '学科；处罚', tip: '高校与科研语境高频指学科，动词可译为惩戒训练。' },
  dismiss: { common: '解雇', highlight: '不予考虑', tip: '后接观点/担忧/提议时，常译不予理会或驳回。' },
  draft: { common: '草稿', highlight: '征兵；起草', tip: '政治与军事语境指征兵，作动词常译起草法案文件。' },
  employ: { common: '雇用', highlight: '使用；运用', tip: '宾语若是方法/策略/技术，直接译为采用或运用。' },
  engage: { common: '参加；订婚', highlight: '吸引；从事', tip: '后接注意译吸引，engage in 译从事参加。' },
  enterprise: { common: '企业', highlight: '进取心；事业', tip: '不可数抽象义指进取心、事业心，也可指大型项目。' },
  entertain: { common: '娱乐', highlight: '款待；怀有', tip: '可译为招待宾客，接想法/怀疑时常指心存怀有。' },
  fashion: { common: '时尚', highlight: '方式；塑造', tip: 'in a ... fashion 译以某方式。' },
  feature: { common: '特征', highlight: '以…为特色', tip: '作动词常译以…为特色，媒体语境也指专题报道。' },
  firm: { common: '坚定的', highlight: '公司；事务所', tip: '财经语境 a firm 指公司或事务所。' },
  forge: { common: '锻造', highlight: '缔造；伪造', tip: '可褒可贬：接合作关系译缔造，接文件译伪造。' },
  fraction: { common: '分数', highlight: '少量；一点儿', tip: 'a fraction of 在阅读中常强调极小一部分。' },
  frame: { common: '框架', highlight: '制定；陷害', tip: '作动词除装框外，常指制定政策或构建论证体系。' },
  grace: { common: '优雅', highlight: '增色；宽限', tip: '作动词常译为使生色增光，法律商贸可指宽限期。' },
  grave: { common: '坟墓', highlight: '严重的；严肃的', tip: '作形容词修饰后果或威胁，译为严重或严峻的。' },
  host: { common: '主人', highlight: '许多；主办', tip: 'a host of 是固定搭配，表示大量、许多。' },
  issue: { common: '问题', highlight: '发行；期号', tip: '杂志语境指期刊期号，作动词常译发布或颁发。' },
  lean: { common: '倾斜', highlight: '精瘦的；精简的', tip: '商业语境指精简高效的，修饰肉类或身材指精瘦。' },
  license: { common: '许可证', highlight: '批准；放纵', tip: '作动词译许可批准，抽象名词还可指言行放纵。' },
  literature: { common: '文学', highlight: '文献；资料', tip: '科研语境 literature 特指学术文献。' },
  maintain: { common: '维持；维修', highlight: '坚称；供养', tip: '后接 that 从句时，多译为坚持认为或主张。' },
  margin: { common: '边缘', highlight: '差额；利润', tip: '财经阅读高频指利润率，投票语境常指票数差额。' },
  mean: { common: '意思是', highlight: '小气的；平均的', tip: '作形容词常指吝啬刻薄，科技文可指平均的。' },
  measure: { common: '测量', highlight: '措施；程度', tip: 'take measures 指采取措施，不可数可指程度。' },
  medium: { common: '中等的', highlight: '媒介；手段', tip: '复数 media 指媒体，单数常指传播媒介或工具。' },
  novel: { common: '长篇小说', highlight: '新颖的', tip: '作形容词修饰观点/方法时，译为新颖的而非小说。' },
  object: { common: '物体', highlight: '反对；目标', tip: 'object to 是坚决反对，作名词也可指追求目标。' },
  obscure: { common: '模糊的', highlight: '鲜为人知的；掩盖', tip: '修饰作者人物指默默无闻，作动词译掩盖真相。' },
  observe: { common: '观察', highlight: '遵守；评论', tip: '后接法律/规则译为遵守，接引语常译为评论说。' },
  operate: { common: '操作', highlight: '运转；动手术', tip: '机器/制度语境指运转，医院语境指做手术。' },
  overlook: { common: '俯视', highlight: '忽略；忽视', tip: '考研阅读极高频考忽视漏掉，远高于字面俯视。' },
  plot: { common: '故事情节', highlight: '阴谋；密谋', tip: '政治与历史语境多指阴谋密谋，少指小说情节。' },
  prescribe: { common: '开药', highlight: '规定；指示', tip: '法律与制度语境指明文规定或要求遵循准则。' },
  present: { common: '礼物', highlight: '当前的；在场的', tip: '作前置定语译目前的，作表语常译出席、在场。' },
  press: { common: '按，压', highlight: '新闻界；催促', tip: 'the press 指新闻界，作动词常译催促。' },
  prime: { common: '首要的', highlight: '鼎盛时期', tip: "in one's prime 指壮年或鼎盛时期。" },
  prompt: { common: '迅速的', highlight: '促使；提示', tip: 'prompt sb. to do 高频译促使做。' },
  raise: { common: '举起', highlight: '筹募；提出', tip: '接资金译筹集，接疑问/反对译提出，也可译抚养。' },
  rate: { common: '比率；速度', highlight: '评估；费用', tip: '作动词指评价定级，复数 rates 常指费用标准。' },
  raw: { common: '生的', highlight: '未加工的；原始的', tip: 'raw data/material 常译原始的。' },
  reflect: { common: '反射', highlight: '思考；反映', tip: 'reflect on 译反思深思，不止物理反射。' },
  regard: { common: '尊重', highlight: '看待；关注', tip: 'regard...as 是把…看作，复数可作问候语。' },
  register: { common: '注册', highlight: '登记；察觉', tip: '除登记外，阅读中常指表现出情绪或被注意到。' },
  relative: { common: '亲戚', highlight: '相对的', tip: 'relative to 表示与…相比，勿误译成亲戚。' },
  release: { common: '释放', highlight: '发布；发行', tip: '接报告/新版本/消息时，常译为公开发布。' },
  render: { common: '给予', highlight: '使得；致使', tip: 'render + 宾语 + 宾补是高频结构，译为使变得。' },
  reserve: { common: '预订', highlight: '保留；保护区', tip: '自然科普文常指自然保护区，财经指储备金。' },
  resolve: { common: '决心', highlight: '解决；分解', tip: '后接分歧/冲突/问题时，直接译为解决消除。' },
  resort: { common: '度假胜地', highlight: '诉诸；求助', tip: 'resort to 译为诉诸或不得不采用某种手段。' },
  respect: { common: '尊重', highlight: '方面', tip: 'in this respect 固定短语表示在这方面。' },
  resume: { common: '简历', highlight: '重新开始', tip: '作动词常译恢复或继续中断的活动或谈判。' },
  retire: { common: '退休', highlight: '退出；退役', tip: '除职业退休外，也可指退出竞争或运动员退役。' },
  review: { common: '复习', highlight: '审查；评论', tip: '司法与政策语境译复审审查，媒体指书评影评。' },
  sample: { common: '样本', highlight: '抽样；品尝', tip: '作动词常指抽样调查检测，或浅尝体验新事物。' },
  sanction: { common: '制裁', highlight: '许可；批准', tip: '经典正反同词：既指官方制裁，也指正式许可。' },
  scale: { common: '规模', highlight: '攀登；刻度', tip: '作动词常译攀登或按比例缩放，名词也指刻度。' },
  screen: { common: '屏幕', highlight: '筛查；放映', tip: '医疗和招聘语境常译筛选筛查，影视指放映。' },
  secure: { common: '安全的', highlight: '获得；确保', tip: '作动词是高频考点，表示设法获得或牢固确保。' },
  sense: { common: '感觉', highlight: '意思；觉察', tip: 'make sense 是有道理，作动词常译意识到。' },
  settle: { common: '定居', highlight: '解决；和解', tip: '法律与争议语境译和解裁定，也可指结清账款。' },
  sharp: { common: '锋利的', highlight: '急剧的；敏锐的', tip: '描述曲线变化译急剧的，修饰头脑眼光译敏锐。' },
  sheer: { common: '陡峭的', highlight: '纯粹的；十足的', tip: 'sheer luck 中译纯粹的，而非陡峭的。' },
  shift: { common: '转移', highlight: '轮班；转变', tip: '职场语境常指轮班倒班，社科文多指态度转变。' },
  single: { common: '单身的', highlight: '挑出；单个的', tip: 'single out 固定搭配表示专门挑出或单独点名。' },
  slip: { common: '滑倒', highlight: '差错；下滑', tip: '作名词常指小失误或纸条，数字下降也常用。' },
  sober: { common: '未醉的', highlight: '冷静的；严肃的', tip: '社科评论里多指清醒理智的、冷静审慎的评估。' },
  spot: { common: '斑点', highlight: '发现；地点', tip: '作动词高频译为认出或发现，on the spot 当场。' },
  stake: { common: '赌注', highlight: '股份；利害关系', tip: 'at stake 表示处于危险中，商业语境指股权。' },
  stem: { common: '茎，秆', highlight: '源于；遏制', tip: 'stem from 是源于，作及物动词常译遏制或阻止。' },
  stiff: { common: '僵硬的', highlight: '激烈的；严厉的', tip: '修饰竞争译激烈的，修饰处罚译严厉的。' },
  stock: { common: '库存', highlight: '股票；存货', tip: '金融新闻高频指股票，in stock 指有现货供应。' },
  strain: { common: '紧张', highlight: '拉伤；负担', tip: 'put strain on 指给…造成压力负担。' },
  strip: { common: '条状物', highlight: '剥夺；除去', tip: 'strip sb. of 译剥夺某人权益资格。' },
  submit: { common: '提交', highlight: '顺从；屈服', tip: 'submit to 表示屈服或服从，勿与提交文件混淆。' },
  subscribe: { common: '订阅', highlight: '同意；赞同', tip: 'subscribe to 常译赞同或支持某观点。' },
  substance: { common: '物质', highlight: '主旨；根据', tip: '论证语境指实质内容或依据，少指物理化学物质。' },
  sum: { common: '总和', highlight: '金额；总结', tip: 'a sum of money 指一笔款项或金额。' },
  suspend: { common: '悬挂', highlight: '暂停；中止', tip: '政策/赛事/职权语境常译暂停、中止或停职。' },
  sustain: { common: '维持', highlight: '遭受；支撑', tip: 'sustain losses 译遭受损失或伤害。' },
  tailor: { common: '裁缝', highlight: '定做；调整', tip: 'tailor to 常译量身定制或针对性调整。' },
  tap: { common: '水龙头', highlight: '开发；利用', tip: 'tap into 表示发掘或充分利用潜在资源市场。' },
  temper: { common: '脾气', highlight: '使缓和；调和', tip: '作动词常译缓和、减轻激烈情绪或极端措施。' },
  tend: { common: '倾向于', highlight: '照顾；照料', tip: '后接人或伤病/事物时常译照料，非倾向趋势。' },
  tender: { common: '温柔的', highlight: '投标；提供', tip: '作动词和商贸名词常指招标、投标或正式报价。' },
  term: { common: '学期；术语', highlight: '称为；期限', tip: '作动词 be termed 指被称为，还可指任期条款。' },
  terminal: { common: '终点站', highlight: '晚期的；致命的', tip: '医学语境 terminal 指晚期的或绝症。' },
  toast: { common: '烤面包', highlight: '干杯；敬酒', tip: '社交与叙述语境多作动词敬酒或举杯祝贺。' },
  utility: { common: '效用', highlight: '公用事业', tip: '复数 utilities 常指水电气等公共事业设施。' },
  vacant: { common: '空的', highlight: '空缺的；茫然的', tip: '修饰职位译空缺，修饰眼神表情译茫然空洞。' },
  vehicle: { common: '车辆', highlight: '手段；工具', tip: 'a vehicle for 常译传播载体或手段。' },
  vessel: { common: '船只；容器', highlight: '血管', tip: '医学文 blood vessels 常译为血管。' },
  virtual: { common: '虚拟的', highlight: '实际上的；几乎', tip: '作修饰语常译实质上的，并非互联网虚拟含义。' },
  volume: { common: '音量；体积', highlight: '卷，册；量', tip: '出版语境指卷册，数据语境指数量或交易额。' },
  warrant: { common: '授权令', highlight: '使必要；正当理由', tip: '作动词常译使…有必要，证明某举措合理正当。' },
  withhold: { common: '扣留', highlight: '拒绝给予；隐瞒', tip: '接信息/证据译隐瞒不报，接支持/经费译拒给。' },
  yield: { common: '产量', highlight: '出产；屈服', tip: 'yield to 是屈服让步，及物动词常译产生/带来。' }
};

function normalizeWord(word: string): string {
  return String(word ?? '').trim().toLowerCase();
}

export function getRareMeaning(word: string): RareMeaningInfo | null {
  const key = normalizeWord(word);
  if (!key || !Object.prototype.hasOwnProperty.call(RARE_MEANINGS, key)) {
    return null;
  }
  return RARE_MEANINGS[key];
}

export function hasRareMeaning(word: string): boolean {
  return getRareMeaning(word) !== null;
}

export function getRareMeaningWords(): WordItem[] {
  return (words as WordItem[]).filter((item) => hasRareMeaning(item.word));
}

export function getRareMeaningWordIds(): number[] {
  return getRareMeaningWords().map((item) => item.id);
}
