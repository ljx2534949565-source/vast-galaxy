/**
 * 分区 1：语法积木图谱（考研英语二高频速通 4 大骨架卡片）
 * 严格使用结构化高亮分段数组，杜绝 v-html / innerHTML。
 */
import type { SyntaxChunkRole, SyntaxGrammarTag } from '@/utils/syntaxLab';

export interface BlueprintHighlightSpan {
  text: string;
  role?: SyntaxChunkRole;
  tag?: string;
}

export interface BlueprintExample {
  spans: BlueprintHighlightSpan[];
  trunk: string;
  translation: string;
}

export interface SyntaxBlueprintCard {
  id: SyntaxGrammarTag;
  order: string;
  title: string;
  subtitle: string;
  accentColor: string;
  accentSoft: string;
  mnemonic: string;
  checklist: string[];
  examples: BlueprintExample[];
  translationTips: string[];
}

export const SYNTAX_BLUEPRINTS: ReadonlyArray<SyntaxBlueprintCard> = [
  {
    id: 'core_trunk',
    order: '01',
    title: '简单句核心主干',
    subtitle: '主谓宾 / 主系表 · 成分一眼定乾坤',
    accentColor: '#2563EB',
    accentSoft: 'rgba(37, 99, 235, 0.14)',
    mnemonic: '一山不容二虎：一个完整句子若无连词，核心谓语动词只能有一个；先锁谓语，再找主干！',
    checklist: [
      '排除介词短语（in/of/for/with…）与逗号间的插入语，主语多在第一处介词前。',
      '系动词（be / remain / appear / prove）后接表语，常考「主语 + 长定语 + 系动词 + 表语」远距配对。',
      '遇到 and / but / while 时先看并列的是两个谓语、两个宾语，还是两个独立分句。'
    ],
    examples: [
      {
        spans: [
          { text: 'The rapid expansion ', role: 'subject', tag: '主语' },
          { text: 'of digital payment platforms across rural regions ', role: 'attributive', tag: '介词定语' },
          { text: 'has fundamentally reshaped ', role: 'predicate', tag: '核心谓语' },
          { text: 'small-business financing.', role: 'object', tag: '宾语' }
        ],
        trunk: 'The rapid expansion has reshaped small-business financing.',
        translation: '数字支付平台在农村地区的迅速扩张，从根本上重塑了小微企业的融资模式。'
      },
      {
        spans: [
          { text: 'Whether remote work ', role: 'subject', tag: '主语从句' },
          { text: 'boosts long-term innovation ', role: 'subject' },
          { text: 'remains ', role: 'predicate', tag: '核心系动词' },
          { text: 'a fiercely debated issue among executives.', role: 'object', tag: '表语' }
        ],
        trunk: 'Whether... remains a debated issue.',
        translation: '远程办公能否促进长期创新，在企业高管中仍是一个争论激烈的话题。'
      }
    ],
    translationTips: [
      '主干是翻译的「定海神针」：先用中文说出「谁做了什么 / 谁是什么」，再把修饰语装进去。',
      '遇到抽象名词作主语（expansion / emergence / reliance），翻译时可转化为动词短语，读起来更地道。'
    ]
  },
  {
    id: 'clauses',
    order: '02',
    title: '三大从句全速通',
    subtitle: '定语从句 · 状语从句 · 名词性从句',
    accentColor: '#D97706',
    accentSoft: 'rgba(217, 119, 6, 0.14)',
    mnemonic: '看位置定身世：跟在名词后多是定从，放句首尾表逻辑是状从，占住主宾表同位就是名从！',
    checklist: [
      '定语从句：which / that / who / where / in which 修饰先行词，从句里往往缺成分（where/when 除外）。',
      '状语从句：although / while / whereas / unless / so that 交代转折、让步、条件与因果逻辑。',
      '名词性从句：that 引导同位语从句时，前面常是 fact / idea / belief / evidence 等抽象名词，且从句成分完整。'
    ],
    examples: [
      {
        spans: [
          { text: 'While automation eliminates routine tasks, ', role: 'adverbial', tag: '让步状从' },
          { text: 'it ', role: 'subject', tag: '主语' },
          { text: 'creates ', role: 'predicate', tag: '核心谓语' },
          { text: 'new roles ', role: 'object', tag: '宾语' },
          { text: 'that demand emotional intelligence and cross-disciplinary judgment.', role: 'attributive', tag: '定语从句' }
        ],
        trunk: 'It creates new roles.',
        translation: '尽管自动化淘汰了重复性工作，但它也创造了需要情商与跨学科判断力的新岗位。'
      },
      {
        spans: [
          { text: 'The assumption ', role: 'subject', tag: '主语' },
          { text: 'that higher salaries alone guarantee loyalty ', role: 'appositive', tag: '同位语从句' },
          { text: 'has been challenged ', role: 'predicate', tag: '核心谓语' },
          { text: 'by recent workplace surveys.', role: 'adverbial', tag: '方式状语' }
        ],
        trunk: 'The assumption has been challenged.',
        translation: '「单靠高薪就能保证员工忠诚度」这一假设，近来受到了职场调查的挑战。'
      }
    ],
    translationTips: [
      '短定语从句前置（……的），超过 8 词的长定语从句直接「顺译拆句」，重复先行词或用「它/这」衔接。',
      '英语二翻译高频考 while（尽管/然而）和 whereas（然而），优先把让步/转折状语放在中文前半句。'
    ]
  },
  {
    id: 'non_finite',
    order: '03',
    title: '非谓语动词三大件',
    subtitle: 'doing 主动 · done 被动 · to do 目的/将来',
    accentColor: '#EA580C',
    accentSoft: 'rgba(234, 88, 12, 0.14)',
    mnemonic: '没有助动词，doing/done/to do 绝不做谓语！它们都是「动词变身修饰块」，负责当定语、状语或补语。',
    checklist: [
      '放句首带逗号（Driven by... / Facing...）：作状语，逻辑主语通常是后面主句的主语。',
      '紧贴名词之后（policies aimed at... / firms adopting...）：作后置定语，相当于简化版定语从句。',
      '句尾逗号 + doing（..., resulting in / allowing...）：多表示自然而然的结果或伴随动作。'
    ],
    examples: [
      {
        spans: [
          { text: 'Faced with rising energy costs, ', role: 'non_finite', tag: '过去分词状语' },
          { text: 'manufacturers ', role: 'subject', tag: '主语' },
          { text: 'are investing ', role: 'predicate', tag: '核心谓语' },
          { text: 'in smart grids ', role: 'object', tag: '宾语' },
          { text: 'designed to cut peak electricity consumption.', role: 'non_finite', tag: '过去分词后置定语' }
        ],
        trunk: 'Manufacturers are investing in smart grids.',
        translation: '面对不断上涨的能源成本，制造商正投资建设旨在削减用电高峰能耗的智能电网。'
      },
      {
        spans: [
          { text: 'The startup ', role: 'subject', tag: '主语' },
          { text: 'simplified ', role: 'predicate', tag: '核心谓语' },
          { text: 'its subscription model, ', role: 'object', tag: '宾语' },
          { text: 'making the service accessible to budget-conscious students.', role: 'non_finite', tag: '现在分词结果状语' }
        ],
        trunk: 'The startup simplified its subscription model.',
        translation: '这家初创公司简化了订阅模式，从而让预算有限的学生也能用上这项服务。'
      }
    ],
    translationTips: [
      '英文爱用非谓语压缩信息，中文爱用「流水动词」：把句尾 `, doing...` 顺译为「从而…… / 并使……」。',
      '句首过去分词（Driven by / Inspired by / Built on）常译为「在……驱动下 / 受……启发 / 基于……」。'
    ]
  },
  {
    id: 'special',
    order: '04',
    title: '高频特殊结构破局',
    subtitle: '倒装 · 强调 · 插入语 · 成分分隔',
    accentColor: '#DB2777',
    accentSoft: 'rgba(219, 39, 119, 0.14)',
    mnemonic: '双逗号/双破折号先挖掉；It is...that 去掉能成句就是强调；否定副词放句首要还原倒装！',
    checklist: [
      '插入语（, however, / — far from being neutral —）：先打括号藏起来，主语和谓语立刻手拉手。',
      '部分倒装（Not only does... / Only when... can... / Seldom have...）：把提前的助动词放回主语后读就顺了。',
      '强调句（It is A that/who B）vs 形式主语（It is clear that...）：删掉 It is 和 that 仍通顺即强调句。'
    ],
    examples: [
      {
        spans: [
          { text: 'Not only ', role: 'adverbial', tag: '否定前置' },
          { text: 'does urban greening ', role: 'predicate', tag: '倒装助动词+主语' },
          { text: 'lower ', role: 'predicate', tag: '核心谓语' },
          { text: 'summer temperatures, ', role: 'object', tag: '宾语' },
          { text: 'but it also eases psychological stress among commuters.', role: 'adverbial', tag: '递进分句' }
        ],
        trunk: 'Urban greening not only lowers temperatures, but also eases stress.',
        translation: '城市绿化不仅能降低夏季气温，还能缓解通勤者的心理压力。'
      },
      {
        spans: [
          { text: 'Consumer trust, ', role: 'subject', tag: '主语' },
          { text: 'once eroded by opaque pricing practices, ', role: 'appositive', tag: '插入语分隔' },
          { text: 'takes ', role: 'predicate', tag: '核心谓语' },
          { text: 'years of transparent action to rebuild.', role: 'object', tag: '宾语' }
        ],
        trunk: 'Consumer trust takes years to rebuild.',
        translation: '消费者信任一旦被不透明的定价行为侵蚀，就需要多年的透明举措才能重建。'
      }
    ],
    translationTips: [
      '遇到「主语 + 双逗号插入语 + 谓语」，中文可直接按「主语 + 条件/转折插入语 + 谓语」顺译，不必硬套英文语序。',
      'It is...that 强调句在英语二翻译中常用「正是……才……」或「恰恰是……」来体现语气重心。'
    ]
  }
];
