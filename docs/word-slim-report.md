# 词库瘦身构建报告

> 由 `scripts/buildSlimWords.mjs` 自动生成 · 基线来源：`git show HEAD:src/data/wordsData.js`

## 1. 全库总览

| 指标 | 瘦身前 (v1) | 瘦身后 (v2) | 变化 |
| --- | ---: | ---: | ---: |
| 总词数 | 2931 | 2192 | -739 |
| 瘦身比例 | — | — | 25.21% |
| Chunk 数（每 500 词） | 6 | 5 | -1 |
| 释义微调条数 | — | 150 | +150 |
| 保序均衡重排 Unit | — | Unit 5、Unit 7、Unit 8、Unit 10 | — |

## 2. 各 Unit 瘦身与 Lesson 分布

> 均衡策略：默认保留原 Lesson 归属；仅当某 Unit 内 4 个 Lesson 极差 `max - min > 18` 或存在某 Lesson `< 25` 词时，在严格保持原词顺序的前提下均匀重排到该 Unit 的 4 课（前 rem 课多 1 词）。

| Unit | 原词数 | 删词数 | 保留词 | 瘦身率 | 原 4 课分布 | 瘦身后 4 课分布 | 极差(前→后) | 保序重排 |
| --- | ---: | ---: | ---: | ---: | --- | --- | --- | --- |
| Unit 1 | 310 | 86 | 224 | 27.7% | L1:69 / L2:77 / L3:84 / L4:80 | L1:47 / L2:53 / L3:63 / L4:61 | 16 → 16 | 否 |
| Unit 2 | 284 | 76 | 208 | 26.8% | L5:69 / L6:74 / L7:74 / L8:67 | L5:49 / L6:57 / L7:50 / L8:52 | 8 → 8 | 否 |
| Unit 3 | 290 | 61 | 229 | 21.0% | L9:69 / L10:71 / L11:77 / L12:73 | L9:51 / L10:55 / L11:62 / L12:61 | 11 → 11 | 否 |
| Unit 4 | 277 | 62 | 215 | 22.4% | L13:73 / L14:68 / L15:75 / L16:61 | L13:59 / L14:49 / L15:56 / L16:51 | 10 → 10 | 否 |
| Unit 5 | 247 | 69 | 178 | 27.9% | L17:65 / L18:81 / L19:61 / L20:40 | L17:45 / L18:45 / L19:44 / L20:44（重排前：L17:49 / L18:54 / L19:44 / L20:31） | 23 → 1 | 是（保序均衡） |
| Unit 6 | 299 | 70 | 229 | 23.4% | L21:73 / L22:74 / L23:86 / L24:66 | L21:59 / L22:55 / L23:63 / L24:52 | 11 → 11 | 否 |
| Unit 7 | 320 | 77 | 243 | 24.1% | L25:67 / L26:79 / L27:70 / L28:104 | L25:61 / L26:61 / L27:61 / L28:60（重排前：L25:54 / L26:56 / L27:53 / L28:80） | 27 → 1 | 是（保序均衡） |
| Unit 8 | 340 | 93 | 247 | 27.4% | L29:70 / L30:71 / L31:76 / L32:123 | L29:62 / L30:62 / L31:62 / L32:61（重排前：L29:54 / L30:50 / L31:58 / L32:85） | 35 → 1 | 是（保序均衡） |
| Unit 9 | 263 | 65 | 198 | 24.7% | L33:66 / L34:61 / L35:63 / L36:73 | L33:51 / L34:50 / L35:45 / L36:52 | 7 → 7 | 否 |
| Unit 10 | 301 | 80 | 221 | 26.6% | L37:84 / L38:90 / L39:61 / L40:66 | L37:56 / L38:55 / L39:55 / L40:55（重排前：L37:54 / L38:68 / L39:49 / L40:50） | 19 → 1 | 是（保序均衡） |

## 3. 释义微调列表（meaningTweaks）

| Unit | oldId → newId | 单词 | 原释义 | 新释义 | 字数 | 原因 |
| --- | --- | --- | --- | --- | ---: | --- |
| Unit 1 | 140 → 97 | `acquire` | 获得；购得，得到 | 获得；购得；收购 | 8 | 补回被删词 acquisition 的高频义项「收购」 |
| Unit 1 | 284 → 203 | `divide` | 分开，分成；除以 | 分开，分成；分歧；除以 | 11 | 补回被删词 division 的高频义项「分歧」 |
| Unit 2 | 336 → 240 | `emit` | 发射；发出，散发 | 发射；散发；排放 | 8 | 补回被删词 emission 的高频义项「排放」 |
| Unit 2 | 344 → 245 | `commit` | 犯错或罪；承诺 | 犯错或罪；承诺；投入 | 10 | 补回被删词 commitment 的高频义项「投入」 |
| Unit 2 | 367 → 265 | `apparent` | 显然的；表面上的 | 显然的；表面上的；看来 | 11 | 补回被删词 apparently 的高频语用义「看来」 |
| Unit 2 | 403 → 293 | `employ` | 雇用；使用，运用 | 雇用；就业；使用，运用 | 11 | 补回被删词 employment 的高频义项「就业」 |
| Unit 2 | 440 → 320 | `addition` | 增添，添加物；加法 | 增添，添加物；附加；加法 | 12 | 补回被删词 additional 的义项「附加」 |
| Unit 2 | 443 → 322 | `complement` | 补充，补足 | 补充，补足；互补 | 8 | 补回被删词 complementary 的义项「互补」 |
| Unit 2 | 459 → 335 | `haste` | 匆忙，仓促 | 匆忙，仓促；草率 | 8 | 补回被删词 hasty 的义项「草率」 |
| Unit 2 | 470 → 345 | `convention` | 习俗，惯例；大会；公约 | 习俗，惯例；传统；大会；公约 | 14 | 补回被删词 conventional 的义项「传统」 |
| Unit 2 | 478 → 352 | `withdraw` | 撤回，撤离；退出 | 撤回，撤离；退出；取款 | 11 | 补回被删词 withdrawal 的高频义项「取款」 |
| Unit 2 | 533 → 385 | `conceive` | 设想，构想；怀孕 | 设想，构想；概念；怀孕 | 11 | 补回被删词 conception 的高频义项「概念」 |
| Unit 2 | 590 → 430 | `literal` | 字面上的；刻板的 | 字面上的；刻板的；简直 | 11 | 补回被删词 literally 的高频语用义「简直」 |
| Unit 3 | 607 → 444 | `compensate` | 弥补，补偿；赔偿 | 弥补，补偿；赔偿；薪酬 | 11 | 补回被删词 compensation 的高频义项「薪酬」 |
| Unit 3 | 617 → 452 | `imitate` | 模仿；仿效，模拟 | 模仿；仿效，模拟；仿制品 | 12 | 补回被删词 imitation 的义项「仿制品」 |
| Unit 3 | 636 → 464 | `even` | 甚至；adj. 均匀的；偶数的 | 甚至；adj. 均匀/平坦的；偶数的 | 18 | 补回 uneven 对应的「平坦的」义项 |
| Unit 3 | 661 → 483 | `prefer` | 更喜欢，偏好 | 更喜欢，偏好；优先，优待 | 12 | 补回被删词 preference 的义项「优待」 |
| Unit 3 | 665 → 485 | `prior` | 先前的；优先的；n. 前科 | 先前的；优先的；优先权；n. 前科 | 17 | 补回被删词 priority 的高频义项「优先权」 |
| Unit 3 | 711 → 518 | `illustrate` | 说明，阐明；加插图 | 说明，阐明；例证；加插图 | 12 | 补回被删词 illustration 的义项「例证」 |
| Unit 3 | 714 → 520 | `indicate` | 表明，暗示；指示 | 表明，暗示；指示；迹象 | 11 | 补回被删词 indication 的义项「迹象」 |
| Unit 3 | 768 → 564 | `organize` | 组织，筹备；整理 | 组织，筹备；整理；机构 | 11 | 补回被删词 organization 的高频义项「机构」 |
| Unit 3 | 791 → 583 | `defend` | 防御，保卫；辩护 | 防御，保卫；国防；辩护 | 11 | 补回被删词 defense 的高频义项「国防」 |
| Unit 3 | 819 → 607 | `desperate` | 绝望的；孤注一掷的 | 绝望的；拼命的；孤注一掷的 | 13 | 补回 desperately/desperation 的义项「拼命」 |
| Unit 3 | 829 → 614 | `scan` | 扫描；审视；浏览；n. 扫描 | 扫描；扫描仪；审视；浏览 | 12 | 补回被删词 scanner 的具象工具义项 |
| Unit 3 | 837 → 621 | `browse` | 随便看看；浏览 | 随便看看；浏览；浏览器 | 11 | 补回被删词 browser 的具象工具义项 |
| Unit 3 | 849 → 632 | `origin` | 源头，起因；出身 | 源头，起因；出身；发源 | 11 | 补回被删词 originate 的动词义项「发源」 |
| Unit 3 | 867 → 648 | `accomplish` | 完成，达成 | 完成，达成；成就 | 8 | 补回被删词 accomplishment 的高频义项「成就」 |
| Unit 3 | 870 → 650 | `achieve` | 达到，获得；vi. 成功 | 达到，获得；成就；成功 | 11 | 补回被删词 achievement 的高频义项「成就」 |
| Unit 4 | 886 → 662 | `patient` | 有耐心的；n. 病人 | 有耐心的；耐心；n. 病人 | 13 | 补回被删词 patience 的名词义项「耐心」 |
| Unit 4 | 890 → 666 | `apply` | 申请；适用；使用 | 申请；适用；使用；应用程序 | 13 | 补回被删词 application 的高频义项「应用程序」 |
| Unit 4 | 897 → 670 | `equip` | 装备，配备；使有能力 | 装备，配备；设备；使有能力 | 13 | 补回被删词 equipment 的高频义项「设备」 |
| Unit 4 | 929 → 699 | `elevate` | 提拔，提升；举起；提高 | 提拔，提升；举起；海拔，高度 | 14 | 补回被删词 elevation 的地理义项「海拔，高度」 |
| Unit 4 | 934 → 703 | `qualify` | 使合格；vi. 取得资格 | 使合格；取得资格；资历/学历 | 14 | 补回被删词 qualification 的高频义项「资历/学历」 |
| Unit 4 | 937 → 704 | `ally` | 同盟国；盟友；vt./vi. 结盟 | 同盟国；盟友；联盟；结盟 | 12 | 补回被删词 alliance 的义项「联盟」 |
| Unit 4 | 945 → 709 | `incredible` | 极好的；难以置信的 | 难以置信的；极好的；极其 | 12 | 补回被删词 incredibly 的程度副词义项「极其」 |
| Unit 4 | 965 → 726 | `threat` | 威胁；坏事发生的可能 | 威胁；危害到；坏事发生的可能 | 14 | 补回被删词 threaten 的动词义项「危害到」 |
| Unit 4 | 967 → 727 | `frighten` | 使害怕，吓唬 | 使害怕，吓唬；n. 惊骇，恐惧 | 15 | 补回被删词 fright 的名词义项「惊骇，恐惧」 |
| Unit 4 | 970 → 728 | `terror` | 恐惧；恐怖活动 | 恐惧；恐怖活动；vt. 使恐惧 | 15 | 补回被删词 terrify 的动词义项「使恐惧」 |
| Unit 4 | 994 → 747 | `publish` | 出版；发表；公布 | 出版，出版物；发表；公布 | 12 | 补回被删词 publication 的义项「出版物」 |
| Unit 4 | 997 → 748 | `private` | 私人的；私下的；私营的 | 私人的；私下的；私营的；隐私 | 14 | 补回被删词 privacy 的高频义项「隐私」 |
| Unit 4 | 1015 → 760 | `marvel` | 奇迹；vi. 感到惊奇 | 奇迹；感到惊奇；极好的 | 11 | 补回被删词 marvelous 的形容词义项「极好的」 |
| Unit 4 | 1027 → 770 | `criticize` | 批评，指责 | 批评，指责；评论；评论家 | 12 | 补回 critic/criticism 的义项「评论/评论家」 |
| Unit 4 | 1043 → 782 | `consult` | 咨询，求教；商量 | 咨询，求教；商量；顾问 | 11 | 补回被删词 consultant 的高频义项「顾问」 |
| Unit 4 | 1056 → 791 | `motivate` | 成为动机；激发，激励 | 激发，激励；成为… 动机；n. 动机 | 18 | 补回被删词 motive 的名词义项「动机」 |
| Unit 4 | 1057 → 792 | `remove` | 移走；去除；免除 | 移走；去除；免除，免职 | 11 | 补回被删词 removal 的义项「免职」 |
| Unit 4 | 1066 → 796 | `reasonable` | 合理的；理智的；公道的 | 合理的；理智的；公道的；尚可 | 14 | 补回被删词 reasonably 的高频义项「尚可」 |
| Unit 4 | 1112 → 836 | `deliberate` | 故意的；vi./vt. 慎重考虑 | 故意的；慎重考虑，审议 | 11 | 补回被删词 deliberation 的义项「审议」 |
| Unit 4 | 1115 → 837 | `devote` | 奉献，献身；把… 用于 | 奉献，献身；挚爱的；把… 用于 | 15 | 补回被删词 devoted 的高频义项「挚爱的」 |
| Unit 4 | 1117 → 838 | `dedicate` | 献身，致力于；献给 | 献身，致力于；献给；专用的 | 13 | 补回被删词 dedicated 的高频义项「专用的」 |
| Unit 4 | 1133 → 852 | `turbulent` | 动荡的，混乱的；湍急的 | 动荡的，混乱的；湍急的；涡流 | 14 | 补回被删词 turbulence 的义项「涡流」 |
| Unit 4 | 1154 → 871 | `opt` | 选择，作出抉择 | 选择，抉择；选项；期权；可选的 | 15 | 补回 option/optional 的高频义项「选项/期权/可选的」 |
| Unit 5 | 1167 → 881 | `extend` | 延长；扩大；提供；vi. 延伸 | 延长；扩大；扩建；提供；延伸 | 14 | 补回 extension 的「扩建部分」义项 |
| Unit 5 | 1174 → 886 | `attend` | 出席，参加；vt. 陪同 | 出席，参加；陪同；n. 出席人数 | 16 | 补回 attendance 的高频义项「出席人数」 |
| Unit 5 | 1180 → 891 | `intend` | 打算，计划；vt. 意指 | 打算，计划；意指；有意为之 | 13 | 补回 intentional 的「故意的，有意的」义项 |
| Unit 5 | 1190 → 899 | `reveal` | 揭示，揭露；展现 | 揭示，揭露；展现；n. 真相 | 14 | 补回 revelation 的「被揭示的真相」义项 |
| Unit 5 | 1195 → 903 | `enclose` | 围住；随信附上 | 围住；随信附上；附件；围场 | 13 | 补回 enclosure 的「围场；附件」义项 |
| Unit 5 | 1214 → 916 | `furnish` | 布置家具；提供 | 布置家具；提供；n. 家具 | 13 | 补回 furniture 的「家具」义项 |
| Unit 5 | 1237 → 934 | `sensation` | 知觉，感觉；轰动 | 知觉，感觉；轰动；耸人听闻的 | 14 | 补回 sensational 的「耸人听闻的」义项 |
| Unit 5 | 1263 → 950 | `specialize` | 专门从事，专门研究 | 专门从事/研究；n. 专家；专长，特产 | 19 | 补回 specialist/specialty 的「专家；专长，特产」义项 |
| Unit 5 | 1266 → 951 | `expert` | 专家，行家；adj. 熟练的 | 专家，行家；熟练的；n. 专长 | 15 | 补回 expertise 的「专长，专门技术」义项 |
| Unit 5 | 1270 → 954 | `specify` | 具体指明，明确说明 | 具体指明，明确说明；n. 规格，具体要求 | 20 | 补回 specification 的「规格，具体要求」义项 |
| Unit 5 | 1305 → 978 | `religion` | 宗教信仰；宗教 | 宗教信仰；宗教；(形)虔诚的 | 14 | 补回 religious 的「虔诚的」义项 |
| Unit 5 | 1308 → 980 | `relate` | 联系；叙述；vi. 涉及 | 联系；叙述；涉及；n. 关系，亲戚 | 17 | 补回 relation/relationship 的「关系，亲戚」义项 |
| Unit 5 | 1318 → 984 | `regulate` | 管理，约束；调节 | 管理，约束；调节；n. 规章制度 | 16 | 补回 regulation 的「规章，制度」义项 |
| Unit 5 | 1362 → 1019 | `correspond` | 相符，一致；通信 | 相符，一致；通信；n. 往来书信 | 16 | 补回 correspondence 的「往来书信」义项 |
| Unit 5 | 1375 → 1029 | `probable` | 可能的，大概的 | 可能的，大概的；n. 概率，可能性 | 17 | 补回 probability 的高频义项「概率」 |
| Unit 5 | 1399 → 1049 | `circulate` | 循环，流通；流传 | 循环，流通；流传；n. 发行量 | 15 | 补回 circulation 的考研高频义项「发行量」 |
| Unit 5 | 1404 → 1052 | `calculate` | 计算，核算；预测 | 计算，核算；预测；n. 算计，估计 | 17 | 补回 calculation 的「算计；估计」义项 |
| Unit 6 | 1416 → 1060 | `irritate` | 使烦躁；激怒；刺激 | 使烦躁；激怒；刺激；(形)易怒的 | 16 | 补回 irritable 的「易怒的；急躁的」义项 |
| Unit 6 | 1480 → 1113 | `charity` | 慈善机构；慈善；仁爱 | 慈善机构；慈善；仁爱；(形)宽容的 | 17 | 补回 charitable 的「宽容的」义项 |
| Unit 6 | 1500 → 1130 | `productive` | 多产的；有成效的 | 多产的；有成效的；n. 生产力/率 | 17 | 补回 productivity 的高频义项「生产力；生产率」 |
| Unit 6 | 1531 → 1156 | `bless` | 求上帝降福；祝福 | 祝福；保佑；n. 幸事，祷告 | 14 | 补回 blessing 的「幸事；祷告」义项 |
| Unit 6 | 1533 → 1157 | `possess` | 拥有；具有；支配 | 拥有；具有；支配；n. 个人财产 | 16 | 补回 possession 的「个人财产」义项 |
| Unit 6 | 1537 → 1160 | `settle` | 解决；和解；定居 | 解决；和解；定居；n. 协议，定居点 | 18 | 补回 settlement 的「协议；定居点」义项 |
| Unit 6 | 1539 → 1161 | `dwell` | 居住 | 居住；n. 居民；住宅，住所 | 14 | 补回 dweller/dwelling 的「居民；住宅」义项 |
| Unit 6 | 1549 → 1166 | `solve` | 解决；解答 | 解决；解答；n. 办法，溶液 | 14 | 补回 solution 的「溶液」义项 |
| Unit 6 | 1552 → 1167 | `resolve` | 解决；决心；分解 | 解决；决心；分解；n. 决议 | 14 | 补回 resolution 的「决议」义项 |
| Unit 6 | 1558 → 1171 | `mature` | 成熟的；vi./vt. 成熟 | 成熟的；v. 成熟；n. 到期 | 15 | 补回 maturity 的金融高频义项「到期」 |
| Unit 6 | 1564 → 1175 | `mortal` | 终有一死的；致命的 | 终有一死的；致命的；n. 死亡率 | 16 | 补回 mortality 的高频义项「死亡率」 |
| Unit 6 | 1569 → 1178 | `concentrate` | 全神贯注；集中 | 全神贯注；集中；n. 浓度 | 13 | 补回 concentration 的「浓度」义项 |
| Unit 6 | 1573 → 1180 | `addict` | 成瘾者；入迷的人 | 成瘾者；入迷的人；(形)上瘾的 | 15 | 补回 addicted 的「上瘾的」义项 |
| Unit 6 | 1589 → 1190 | `distinct` | 截然不同的；清晰的 | 截然不同的；清晰的；n. 差别，卓越 | 18 | 补回 distinction 的「差别；卓越」义项 |
| Unit 6 | 1628 → 1222 | `surgery` | 外科手术；手术室 | 外科手术；手术室；(形)精确的 | 15 | 补回 surgical 的「精确的」义项 |
| Unit 6 | 1684 → 1265 | `pollute` | 污染，弄脏 | 污染，弄脏；n. 污染物 | 12 | 补回 pollutant 的「污染物」义项 |
| Unit 7 | 1828 → 1373 | `summary` | 总结，概要 | 总结，概要；vt. 概括 | 12 | 补回被删词 summarize 的动词用法 |
| Unit 7 | 1847 → 1388 | `perform` | 演出；执行；表现 | 演出；执行；表现（性能） | 12 | 补回被删词 performance 的高频义项「性能」 |
| Unit 7 | 1864 → 1403 | `insure` | 投保；确保 | 投保；确保；n. 保险（费） | 14 | 补回被删词 insurance 的高频名词义项 |
| Unit 7 | 1877 → 1414 | `convenient` | 方便的；附近的 | 方便的；附近的；n. 便利设施 | 15 | 补回被删词 convenience 的高频义项「便利设施」 |
| Unit 7 | 1913 → 1439 | `fault` | 过错；缺点；责任 | 过错；缺点；故障；责任 | 11 | 补回被删词 faulty 的高频义项「故障」 |
| Unit 7 | 1920 → 1443 | `merge` | 合并；融入 | 合并（机构/企业）；融入 | 12 | 补回被删词 merger 的高频商业义项 |
| Unit 7 | 1948 → 1468 | `economy` | 经济；经济体；节约 | 经济；经济体；经济学；节约 | 13 | 补回被删词 economics 的学科义项 |
| Unit 7 | 1970 → 1484 | `refuge` | 庇护，避难；避难所 | 庇护，避难；避难所；难民 | 12 | 补回被删词 refugee 的高频义项「难民」 |
| Unit 7 | 1972 → 1485 | `reside` | 居住，定居；存在于 | 居住，定居；存在于；n. 居民/住宅 | 18 | 补回被删词 residence/resident 的名词义项 |
| Unit 7 | 1994 → 1499 | `locate` | 确定位置；使位于 | 确定位置；使位于；n. 地点 | 14 | 补回被删词 location 的高频名词义项 |
| Unit 7 | 2006 → 1508 | `relieve` | 减轻，缓和；换班 | 减轻，缓和；换班；n. 宽慰/救济金 | 18 | 补回被删词 relief 的高频义项「宽慰/救济金」 |
| Unit 8 | 2032 → 1529 | `contribute` | 捐赠；做贡献；促使 | 捐赠；做贡献；促使；n. 稿件 | 15 | 补回被删词 contribution 的高频义项「稿件」 |
| Unit 8 | 2038 → 1534 | `record` | 记录；纪录；vt. 记录 | 记录；纪录；录音（机/带） | 13 | 补回被删词 recording/recorder 的高频义项 |
| Unit 8 | 2070 → 1558 | `contract` | 合同；vi./vt. 收缩 | 合同；承包（商）；vi./vt. 收缩 | 19 | 补回被删词 contractor 的高频义项 |
| Unit 8 | 2074 → 1560 | `distract` | 分散注意力，使分心 | 分散注意力；使分心；n. 娱乐 | 15 | 补回被删词 distraction 的高频义项「娱乐」 |
| Unit 8 | 2078 → 1561 | `academy` | 学院；学会，研究院 | 学院；研究院；adj. 学术的；学者 | 18 | 补回被删词 academic 的高频词性与义项 |
| Unit 8 | 2111 → 1592 | `volunteer` | 志愿者；vt./vi. 自愿做 | 志愿者；自愿做；adj. 无偿的 | 16 | 补回被删词 voluntary 的高频义项「无偿的」 |
| Unit 8 | 2124 → 1602 | `account` | 账户；账目；叙述 | 账户；账目；叙述；n. 会计师 | 15 | 补回被删词 accountant 的职业义项 |
| Unit 8 | 2140 → 1612 | `define` | 给… 下定义；阐明 | 给…下定义；阐明；n. 释义/清晰度 | 18 | 补回被删词 definition 的高频义项「清晰」 |
| Unit 8 | 2145 → 1615 | `limited` | 有限的；限量的 | 有限的；限量的；n. 限制/局限性 | 17 | 补回被删词 limitation 的高频名词义项 |
| Unit 8 | 2163 → 1626 | `distant` | 遥远的；疏远的 | 遥远的；疏远的；n. 距离/差距 | 16 | 补回被删词 distance 的高频名词义项 |
| Unit 8 | 2190 → 1646 | `corporation` | 大公司；大企业 | 大公司；大企业；adj. 全体的 | 16 | 补回被删词 corporate 的高频义项「全体的」 |
| Unit 8 | 2205 → 1658 | `propose` | 提议；打算；求婚 | 提议；主张；打算；求婚 | 11 | 补回被删词 proposition 的高频义项「主张」 |
| Unit 8 | 2208 → 1659 | `compose` | 组成；使平静；创作 | 组成；使平静；创作；n. 作品 | 15 | 补回被删词 composition 的高频义项「作品」 |
| Unit 8 | 2249 → 1692 | `depart` | 离开；启程；离职 | 离开；启程；离职；n. 违背 | 14 | 补回被删词 departure 的高频义项「违背」 |
| Unit 8 | 2259 → 1698 | `visual` | 视觉的；视力的 | 视觉的；视力的；vt. 使形象化 | 16 | 补回被删词 visualize 的动词义项 |
| Unit 8 | 2329 → 1749 | `process` | 过程；流程；vt. 加工 | 过程；流程；vt. 加工；处理器 | 16 | 补回被删词 processor 的高频义项「处理器」 |
| Unit 8 | 2332 → 1751 | `ancestor` | 祖先；原种；原型 | 祖先；血统，世系；原种；原型 | 14 | 补回被删词 ancestry 的高频义项「血统/世系」 |
| Unit 8 | 2335 → 1752 | `succession` | 一连串；继承 | 一连串；继承（者/权） | 11 | 补回被删词 successor 的高频义项「继承者」 |
| Unit 8 | 2338 → 1753 | `concede` | 承认；认输；vi. 承认 | 承认；认输；n. 让步；特许 | 14 | 补回被删词 concession 的高频义项「让步/特许」 |
| Unit 8 | 2349 → 1761 | `progress` | 进步；进展；vi. 取得进步 | 进步；进展；adj. 逐步的 | 14 | 补回被删词 progressive 的高频义项「逐步的」 |
| Unit 8 | 2354 → 1764 | `senate` | 参议院；大学评议会 | 参议院（员）；大学评议会 | 12 | 补回被删词 senator 的高频义项「参议员」 |
| Unit 8 | 2363 → 1772 | `administer` | 管理；实施；给药 | 管理；实施；给药；n. 行政/政府 | 17 | 补回被删词 administration 的高频义项 |
| Unit 8 | 2366 → 1773 | `delegate` | 代表；vt. 委托某人 | 代表（团）；vt. 委托，授权 | 15 | 补回被删词 delegation 的高频义项 |
| Unit 9 | 2376 → 1781 | `expend` | 花费，耗费 | 花费，耗费；开支 | 8 | 补回被合并词 expenditure 的开支义项 |
| Unit 9 | 2380 → 1784 | `consume` | 消耗，耗费；吃，喝 | 消费，消耗；耗费；吃，喝 | 12 | 补回被合并词 consumption 的消费义项 |
| Unit 9 | 2389 → 1790 | `assign` | 分配，分派；指派 | 分配，分派；指派（任务、作业） | 15 | 补回被合并词 assignment 的高频义项任务、作业 |
| Unit 9 | 2391 → 1791 | `appoint` | 任命，指派；约定 | 任命，指派；约定，约会 | 11 | 补回被合并词 appointment 的高频义项约会 |
| Unit 9 | 2393 → 1792 | `accommodate` | 容纳；提供住宿；适应 | 容纳；提供住宿；适应；调解 | 13 | 补回被合并词 accommodation 的调解义项 |
| Unit 9 | 2464 → 1849 | `minimum` | 最小值；adj. 最小的 | 最小值；adj. 最小的；使最小化 | 17 | 补回被合并词 minimize 的动词义项 |
| Unit 9 | 2467 → 1851 | `maximum` | 最大量；adj. 最大的 | 最大量；adj. 最大的；使最大化 | 17 | 补回被合并词 maximize 的动词义项 |
| Unit 9 | 2495 → 1875 | `vary` | 不同，有差异；变化 | 变化，有差异；各种各样；多样化 | 15 | 补回被合并词 various/variety 的高频义项 |
| Unit 9 | 2508 → 1884 | `divert` | 使转向；使分心 | 使转向，转移；使分心；消遣 | 13 | 补回被合并词 diversion 的消遣义项 |
| Unit 9 | 2566 → 1925 | `society` | 社会；社团；上流社会 | 社会；社团；上流社会；adj. 社交的 | 19 | 补回被合并词 social 的社交义项 |
| Unit 9 | 2582 → 1937 | `migrate` | 迁徙，移居；转移 | 迁徙，移居；转移；移居者，候鸟 | 15 | 补回被合并词 migrant 的候鸟义项 |
| Unit 9 | 2588 → 1942 | `unify` | 使统一，使成一体 | 使统一，使成一体；团结，协调 | 14 | 补回被合并词 unity 的团结、协调义项 |
| Unit 9 | 2602 → 1952 | `coincide` | 同时发生；相同；重叠 | 同时发生；一致；巧合 | 10 | 补回被合并词 coincidence 的巧合义项 |
| Unit 9 | 2617 → 1961 | `arrange` | 整理，排列；布置；筹备 | 安排，筹备；整理，排列；布置 | 14 | 补回被合并词 arrangement 的安排义项 |
| Unit 9 | 2628 → 1971 | `orient` | 东方；vt. 使朝向；确定方位 | 东方；使朝向；定位，取向；迎新 | 15 | 补回被合并词 orientation 的取向、迎新义项 |
| Unit 10 | 2638 → 1977 | `prescribe` | 开药；规定 | 开药；规定；n. 处方，处方药 | 15 | 补回被合并词 prescription 的处方义项 |
| Unit 10 | 2684 → 2008 | `bankrupt` | 破产的；n. 破产者 | 破产的；破产，倒闭；n. 破产者 | 16 | 补回被合并词 bankruptcy 的倒闭义项 |
| Unit 10 | 2692 → 2012 | `rot` | 腐烂；衰败；n. 腐烂 | 腐烂；衰败；adj. 腐烂的，恶劣的 | 18 | 补回被合并词 rotten 的恶劣义项 |
| Unit 10 | 2736 → 2044 | `advertise` | 做广告；宣传 | 做广告；宣传；n. 广告 | 12 | 补回被合并词 advertisement 的名词义项 |
| Unit 10 | 2741 → 2046 | `profession` | 职业；专业；声明 | 职业；专业；声明；专业人士 | 13 | 补回被合并词 professional 的专业人士义项 |
| Unit 10 | 2776 → 2070 | `reserve` | 保留；预订；n. 储备 | 保留；预订；储备；保护区 | 12 | 补回被合并词 reservation 的保护区义项 |
| Unit 10 | 2800 → 2090 | `weigh` | 称重；权衡；有分量 | 称重；权衡；n. 重量，分量 | 14 | 补回被合并词 weight 的名词义项 |
| Unit 10 | 2828 → 2113 | `characteristic` | 特色；特点；adj. 典型的 | 特点，特性；典型的；以…为特征，描绘 | 18 | 补回被合并词 characterize 的以…为特征及描绘义项 |
| Unit 10 | 2834 → 2117 | `legislate` | 立法；制定法律 | 立法；制定法律；n. 法律，法规 | 16 | 补回被合并词 legislation 的法律、法规义项 |
| Unit 10 | 2866 → 2143 | `valid` | 有效的；正当合理的 | 有效的；正当合理的；证实 | 12 | 补回被合并词 validate 的证实义项 |
| Unit 10 | 2873 → 2149 | `testify` | 出庭作证；证实 | 出庭作证；证实；n. 证词，证据 | 16 | 补回被合并词 testimony 的证词义项 |
| Unit 10 | 2877 → 2151 | `plead` | 恳求；认罪；申辩 | 恳求；认罪；申辩；借口 | 11 | 补回被合并词 plea 的借口义项 |
| Unit 10 | 2881 → 2155 | `clarify` | 阐明；阐释 | 阐明，澄清；n. 清晰，清楚 | 14 | 补回被合并词 clarity 的清晰义项 |
| Unit 10 | 2895 → 2165 | `judge` | 法官；裁判员；vt./vi. 判断 | 法官；裁判；vt. 判断；判决，看法 | 18 | 补回被合并词 judgment 的判决、看法义项 |
| Unit 10 | 2905 → 2173 | `crime` | 犯罪活动；罪行 | 罪行，犯罪活动；罪犯；adj. 犯罪的 | 19 | 补回被合并词 criminal 的罪犯/犯罪的义项 |
| Unit 10 | 2907 → 2174 | `discriminate` | 歧视；区别对待 | 歧视；区别对待；鉴别力 | 11 | 补回被合并词 discrimination 的鉴别力义项 |
| Unit 10 | 2922 → 2184 | `percentage` | 百分比；百分率 | 百分比，百分率；百分之… | 12 | 补回被合并词 percent 的义项 |

## 4. 合并对照表（按 Unit 分组：保留词 ← 被删词）

### Unit 1（合并删除 86 词）

| 保留词（oldId → newId） | 被删词（oldId，原因） |
| --- | --- |
| **ambition** (#1 → #1) | `ambitious` (#2，纯 -ous 形容词派生) |
| **active** (#5 → #4) | `actively` (#7，纯 -ly 副词派生) |
| **react** (#8 → #6) | `reaction` (#9，纯 -tion 行为名词派生) |
| **exact** (#11 → #8) | `exactly` (#12，纯 -ly 副词派生) |
| **actual** (#13 → #9) | `actually` (#14，纯 -ly 副词派生) |
| **interact** (#15 → #10) | `interaction` (#16，纯 -ion 行为名词派生) |
| **behave** (#17 → #11) | `behavior` (#18，纯 -ior 行为名词派生) |
| **direct** (#22 → #15) | `directly` (#23，纯 -ly 副词派生) |
| **implement** (#24 → #16) | `implementation` (#25，纯 -ation 行为名词派生) |
| **anticipate** (#27 → #18) | `anticipation` (#28，纯 -ation 行为名词派生) |
| **participate** (#29 → #19) | `participant` (#30，透明 -ant 人称名词派生)；`participation` (#31，纯 -ation 行为名词派生) |
| **refresh** (#34 → #22) | `refreshing` (#36，纯 -ing 分词形容词派生) |
| **restore** (#39 → #26) | `restoration` (#40，纯 -ation 行为名词派生) |
| **renovate** (#43 → #29) | `renovation` (#44，纯 -ation 行为名词派生) |
| **innovate** (#45 → #30) | `innovation` (#46，纯 -ation 行为名词派生)；`innovational` (#47，纯 -al 形容词派生) |
| **recur** (#48 → #31) | `recurrence` (#50，纯 -ence 抽象名词派生) |
| **dominate** (#55 → #37) | `dominant` (#56，同词族形容词派生合并)；`domination` (#57，纯 -ation 行为名词派生) |
| **sovereign** (#63 → #43) | `sovereignty` (#64，纯 -ty 抽象名词派生) |
| **monarch** (#65 → #44) | `monarchy` (#66，透明制度名词 -y 派生) |
| **embarrass** (#70 → #48) | `embarrassing` (#71，纯 -ing 分词形容词派生)；`embarrassed` (#72，纯 -ed 分词形容词派生)；`embarrassment` (#73，纯 -ment 抽象名词派生) |
| **applaud** (#93 → #68) | `applause` (#94，纯行为名词派生) |
| **astonish** (#98 → #72) | `astonishing` (#99，纯 -ing 分词形容词派生) |
| **amaze** (#101 → #74) | `amazing` (#102，纯 -ing 分词形容词派生) |
| **amuse** (#104 → #76) | `amusement` (#105，纯 -ment 抽象名词派生) |
| **entertain** (#107 → #78) | `entertainment` (#108，纯 -ment 抽象名词派生) |
| **attain** (#109 → #79) | `attainment` (#110，纯 -ment 抽象名词派生) |
| **sustain** (#112 → #81) | `sustainable` (#113，纯 -able 形容词派生)；`sustainability` (#114，纯 -ity 抽象名词派生) |
| **maintain** (#115 → #82) | `maintenance` (#116，纯 -ance 行为名词派生) |
| **retire** (#122 → #88) | `retiree` (#123，透明 -ee 人称名词派生)；`retirement` (#124，纯 -ment 抽象名词派生) |
| **entire** (#125 → #89) | `entirely` (#126，纯 -ly 副词派生) |
| **exhaust** (#127 → #90) | `exhausted` (#128，纯 -ed 分词形容词派生)；`exhausting` (#129，纯 -ing 分词形容词派生) |
| **drain** (#130 → #91) | `drained` (#131，纯 -ed 分词形容词派生) |
| **obese** (#134 → #94) | `obesity` (#135，纯 -ity 抽象名词派生) |
| **weary** (#136 → #95) | `weariness` (#137，纯 -ness 抽象名词派生) |
| **mere** (#138 → #96) | `merely` (#139，纯 -ly 副词派生) |
| **acquire** (#140 → #97) | `acquisition` (#141，纯 -ition 行为名词派生) |
| **require** (#143 → #99) | `requirement` (#144，纯 -ment 抽象名词派生) |
| **inquire** (#145 → #100) | `inquiry` (#146，纯 -y 行为名词派生) |
| **subsidy** (#155 → #109) | `subsidize` (#156，透明 -ize 动词化派生) |
| **benefit** (#157 → #110) | `beneficial` (#158，纯 -ial 形容词派生) |
| **profit** (#162 → #114) | `profitable` (#163，纯 -able 形容词派生) |
| **profound** (#166 → #117) | `profoundly` (#167，纯 -ly 副词派生) |
| **capital** (#171 → #121) | `capitalism` (#172，透明 -ism 制度/主义派生)；`capitalize` (#173，透明 -ize 动词化派生) |
| **loom** (#174 → #122) | `looming` (#175，纯 -ing 分词形容词派生) |
| **boom** (#176 → #123) | `booming` (#177，纯 -ing 分词形容词派生) |
| **gloom** (#181 → #127) | `gloomy` (#182，纯 -y 形容词派生) |
| **dense** (#189 → #134) | `density` (#190，纯 -ity 抽象名词派生) |
| **influence** (#194 → #138) | `influential` (#195，纯 -ial 形容词派生) |
| **fluctuate** (#196 → #139) | `fluctuation` (#197，纯 -ation 行为名词派生) |
| **democracy** (#204 → #145) | `democratic` (#203，纯 -ic 形容词派生（留核心名词）) |
| **freeze** (#215 → #156) | `freezing` (#216，纯 -ing 分词形容词派生)；`freezer` (#217，透明 -er 工具名词派生) |
| **frustrate** (#218 → #157) | `frustration` (#219，纯 -ation 抽象名词派生) |
| **discourage** (#221 → #159) | `discouraging` (#222，纯 -ing 分词形容词派生)；`discouraged` (#223，纯 -ed 分词形容词派生) |
| **encourage** (#224 → #160) | `encouragement` (#225，纯 -ment 抽象名词派生) |
| **confident** (#226 → #161) | `confidence` (#227，纯 -ence 抽象名词派生) |
| **bold** (#229 → #163) | `boldness` (#230，纯 -ness 抽象名词派生) |
| **leak** (#233 → #166) | `leakage` (#234，纯 -age 行为名词派生) |
| **drama** (#249 → #181) | `dramatist` (#250，透明 -ist 职业名词派生) |
| **dramatic** (#251 → #182) | `dramatically` (#252，纯 -ly 副词派生) |
| **tragedy** (#254 → #184) | `tragic` (#255，纯 -ic 形容词派生) |
| **comedy** (#256 → #185) | `comic` (#257，同词族形容词/人称派生合并) |
| **novel** (#260 → #188) | `novelty` (#261，纯 -ty 抽象名词派生) |
| **mystery** (#262 → #189) | `mysterious` (#263，纯 -ous 形容词派生) |
| **moist** (#265 → #191) | `moisture` (#266，纯 -ure 抽象名词派生) |
| **humiliate** (#272 → #197) | `humiliating` (#273，纯 -ing 分词形容词派生)；`humiliation` (#274，纯 -ation 抽象名词派生) |
| **humour** (#276 → #199) | `humorous` (#277，纯 -ous 形容词派生) |
| **humane** (#279 → #201) | `inhumane` (#280，规律否定前缀 in- 派生) |
| **individual** (#281 → #202) | `individualism` (#282，透明 -ism 主义派生)；`individualist` (#283，透明 -ist 人称派生) |
| **divide** (#284 → #203) | `division` (#285，纯 -sion 行为名词派生) |
| **chaos** (#292 → #210) | `chaotic` (#293，纯 -ic 形容词派生) |
| **compatible** (#300 → #217) | `incompatible` (#301，规律否定前缀 in- 派生) |
| **create** (#306 → #222) | `creation` (#307，纯 -ation 行为名词派生)；`creative` (#308，纯 -ive 形容词派生) |

### Unit 2（合并删除 76 词）

| 保留词（oldId → newId） | 被删词（oldId，原因） |
| --- | --- |
| **absent** (#311 → #225) | `absence` (#312，纯 -ence 抽象名词派生) |
| **present** (#313 → #226) | `presence` (#314，纯 -ence 抽象名词派生) |
| **represent** (#315 → #227) | `representation` (#316，纯 -ation 行为名词派生) |
| **representative** (#317 → #228) | `unrepresentative` (#318，规律否定前缀 un- 派生) |
| **resent** (#319 → #229) | `resentful` (#320，纯 -ful 形容词派生)；`resentment` (#321，纯 -ment 抽象名词派生) |
| **submit** (#323 → #231) | `submission` (#324，纯 -sion 行为名词派生)；`submissive` (#325，纯 -ive 形容词派生) |
| **dismiss** (#326 → #232) | `dismissal` (#327，纯 -al 行为名词派生) |
| **admit** (#328 → #233) | `admission` (#330，纯 -sion 行为名词派生) |
| **emit** (#336 → #240) | `emission` (#337，纯 -sion 行为名词派生) |
| **omit** (#338 → #241) | `omission` (#339，纯 -sion 行为名词派生) |
| **permit** (#340 → #242) | `permission` (#341，纯 -sion 抽象名词派生) |
| **commit** (#344 → #245) | `commitment` (#345，纯 -ment 抽象名词派生) |
| **transmit** (#349 → #249) | `transmission` (#350，纯 -sion 行为名词派生) |
| **ephemeral** (#362 → #261) | `ephemera` (#363，同源低频名词派生（留高频核心形容词）) |
| **apparent** (#367 → #265) | `apparently` (#368，纯 -ly 副词派生) |
| **striking** (#369 → #266) | `strikingly` (#370，纯 -ly 副词派生（指向已分化的 striking）) |
| **evident** (#372 → #268) | `evidently` (#373，纯 -ly 副词派生) |
| **approve** (#378 → #273) | `approval` (#379，纯 -al 行为名词派生) |
| **sharp** (#380 → #274) | `sharply` (#381，纯 -ly 副词派生) |
| **frank** (#384 → #277) | `frankly` (#385，纯 -ly 副词派生) |
| **sincere** (#391 → #283) | `sincerely` (#392，纯 -ly 副词派生) |
| **employ** (#403 → #293) | `employment` (#401，纯 -ment 抽象名词派生)；`employee` (#404，透明 -ee 人称名词派生)；`employer` (#405，透明 -er 人称名词派生) |
| **anxious** (#414 → #302) | `anxiety` (#415，纯 -ety 抽象名词派生) |
| **giant** (#418 → #305) | `gigantic` (#419，同源 -ic 形容词派生) |
| **immense** (#420 → #306) | `immensely` (#421，纯 -ly 副词派生) |
| **enormous** (#423 → #308) | `enormously` (#424，纯 -ly 副词派生) |
| **abundant** (#430 → #314) | `abundance` (#431，纯 -ance 抽象名词派生) |
| **extravagant** (#434 → #317) | `extravagantly` (#435，纯 -ly 副词派生)；`extravagance` (#436，纯 -ance 抽象名词派生) |
| **luxury** (#437 → #318) | `luxurious` (#438，纯 -ous 形容词派生) |
| **addition** (#440 → #320) | `additional` (#441，纯 -al 形容词派生) |
| **complement** (#443 → #322) | `complementary` (#444，纯 -ary 形容词派生) |
| **hostile** (#452 → #330) | `hostility` (#453，纯 -ity 抽象名词派生) |
| **persuade** (#454 → #331) | `persuasion` (#455，纯 -sion 行为名词派生) |
| **haste** (#459 → #335) | `hasty` (#461，纯 -y 形容词派生) |
| **convention** (#470 → #345) | `conventional` (#471，纯 -al 形容词派生) |
| **withdraw** (#478 → #352) | `withdrawal` (#479，纯 -al 行为名词派生) |
| **rough** (#480 → #353) | `roughly` (#481，纯 -ly 副词派生) |
| **thorough** (#482 → #354) | `thoroughly` (#483，纯 -ly 副词派生) |
| **absolute** (#484 → #355) | `absolutely` (#485，纯 -ly 副词派生) |
| **optimistic** (#489 → #359) | `optimism` (#490，纯 -ism 抽象名词派生) |
| **pessimistic** (#491 → #360) | `pessimism` (#492，纯 -ism 抽象名词派生)；`pessimist` (#493，透明 -ist 人称名词派生) |
| **passion** (#495 → #362) | `passionate` (#496，纯 -ate 形容词派生) |
| **compassion** (#497 → #363) | `compassionate` (#498，纯 -ate 形容词派生) |
| **excitement** (#499 → #364) | `excited` (#500，同源纯 -ed 分词派生（本单元无 excite）)；`exciting` (#501，同源纯 -ing 分词派生（本单元无 excite）) |
| **enthusiastic** (#502 → #365) | `enthusiast` (#503，透明 -ist 人称名词派生)；`enthusiasm` (#504，纯 -ism 抽象名词派生) |
| **energy** (#507 → #368) | `energetic` (#508，纯 -etic 形容词派生) |
| **vigor** (#510 → #369) | `vigorous` (#509，纯 -ous 形容词派生) |
| **ignorant** (#516 → #375) | `ignorance` (#517，纯 -ance 抽象名词派生（指向 ignorant）) |
| **emphasize** (#518 → #376) | `emphasis` (#519，纯抽象名词派生（留核心动词）) |
| **annoy** (#520 → #377) | `annoyed` (#521，纯 -ed 分词形容词派生) |
| **bore** (#523 → #379) | `bored` (#524，纯 -ed 分词形容词派生)；`boring` (#525，纯 -ing 分词形容词派生) |
| **tedious** (#526 → #380) | `tedium` (#527，纯抽象名词派生（留高频形容词）) |
| **deceive** (#530 → #383) | `deception` (#531，纯 -tion 行为名词派生) |
| **conceive** (#533 → #385) | `conception` (#534，纯 -tion 抽象名词派生) |
| **flatter** (#539 → #390) | `flattering` (#540，纯 -ing 分词形容词派生) |
| **idle** (#541 → #391) | `idleness` (#542，纯 -ness 抽象名词派生) |
| **adolescent** (#543 → #392) | `adolescence` (#544，纯 -ence 抽象名词派生) |
| **recruit** (#552 → #400) | `recruiter` (#553，透明 -er 人称名词派生) |
| **register** (#554 → #401) | `registration` (#555，纯 -ation 行为名词派生) |
| **charm** (#567 → #413) | `charming` (#568，纯 -ing 分词形容词派生) |
| **elegant** (#569 → #414) | `elegance` (#570，纯 -ance 抽象名词派生) |
| **grace** (#571 → #415) | `graceful` (#572，纯 -ful 形容词派生) |
| **disgrace** (#573 → #416) | `disgraceful` (#574，纯 -ful 形容词派生) |
| **glowing** (#576 → #418) | `glowingly` (#577，纯 -ly 副词派生（指向已分化的 glowing）) |
| **literature** (#588 → #429) | `literary` (#589，纯 -ary 形容词派生) |
| **literal** (#590 → #430) | `literally` (#591，纯 -ly 副词派生) |
| **literacy** (#592 → #431) | `literate` (#593，同源形容词派生（留高频名词 literacy）) |

### Unit 3（合并删除 61 词）

| 保留词（oldId → newId） | 被删词（oldId，原因） |
| --- | --- |
| **scarce** (#595 → #433) | `scarcity` (#598，纯 -ity 抽象名词派生) |
| **compensate** (#607 → #444) | `compensation` (#608，纯 -tion 抽象名词派生) |
| **hesitate** (#610 → #446) | `hesitation` (#611，纯 -tion 抽象名词派生) |
| **imitate** (#617 → #452) | `imitation` (#618，纯 -tion 行为名词派生) |
| **analogy** (#619 → #453) | `analogous` (#620，纯 -ous 形容词派生) |
| **simultaneous** (#625 → #458) | `simultaneously` (#626，纯 -ly 副词派生) |
| **similar** (#627 → #459) | `similarly` (#628，纯 -ly 副词派生) |
| **assimilate** (#629 → #460) | `assimilation` (#630，纯 -tion 抽象名词派生) |
| **equal** (#633 → #463) | `equally` (#634，纯 -ly 副词派生)；`equality` (#635，纯 -ity 抽象名词派生) |
| **even** (#636 → #464) | `uneven` (#637，规律 un- 否定前缀派生) |
| **adequate** (#639 → #466) | `inadequate` (#640，规律 in- 否定前缀派生) |
| **differ** (#645 → #471) | `different` (#646，纯 -ent 形容词派生) |
| **indifferent** (#648 → #473) | `indifference` (#649，纯 -ence 抽象名词派生) |
| **suffer** (#650 → #474) | `suffering` (#651，纯 -ing 动名词/抽象名词派生) |
| **infer** (#652 → #475) | `inference` (#653，纯 -ence 抽象名词派生) |
| **prefer** (#661 → #483) | `preferable` (#662，纯 -able 形容词派生)；`preference` (#663，纯 -ence 抽象名词派生) |
| **prior** (#665 → #485) | `priority` (#666，纯 -ity 抽象名词派生)；`prioritize` (#667，透明 -ize 动词化派生) |
| **prevail** (#668 → #486) | `prevailing` (#669，纯 -ing 分词形容词派生)；`prevalent` (#672，纯 -ent 同义形容词派生) |
| **generous** (#676 → #492) | `generosity` (#677，纯 -ity 抽象名词派生) |
| **style** (#679 → #494) | `stylish` (#680，纯 -ish 形容词派生) |
| **fashion** (#681 → #495) | `fashionable` (#682，纯 -able 形容词派生)；`unfashionable` (#683，规律 un- 否定前缀派生) |
| **modest** (#692 → #504) | `modesty` (#693，纯 -y 抽象名词派生) |
| **tolerate** (#699 → #510) | `tolerant` (#700，纯 -ant 形容词派生)；`tolerance` (#701，纯 -ance 抽象名词派生) |
| **endure** (#703 → #512) | `endurance` (#704，纯 -ance 抽象名词派生) |
| **demonstrate** (#709 → #517) | `demonstration` (#710，纯 -tion 行为名词派生) |
| **illustrate** (#711 → #518) | `illustration` (#712，纯 -tion 名词派生) |
| **indicate** (#714 → #520) | `indication` (#716，纯 -tion 抽象名词派生) |
| **exhibit** (#729 → #534) | `exhibition` (#730，纯 -ion 行为名词派生) |
| **invent** (#738 → #542) | `inventor` (#739，透明人称 -or 派生)；`invention` (#740，纯 -tion 名词派生) |
| **invest** (#742 → #544) | `investor` (#743，透明人称 -or 派生)；`investment` (#744，纯 -ment 抽象名词派生) |
| **investigate** (#745 → #545) | `investigation` (#746，纯 -tion 抽象名词派生) |
| **analyze** (#755 → #554) | `analysis` (#756，纯 -sis 抽象名词派生) |
| **statistic** (#758 → #556) | `statistics` (#759，同词单复数重复（释义完全一致）) |
| **deliver** (#763 → #560) | `delivery` (#764，纯 -y 行为名词派生) |
| **organize** (#768 → #564) | `organization` (#769，纯 -tion 名词派生)；`disorganized` (#770，规律 dis- 否定派生形容词) |
| **silence** (#772 → #566) | `silent` (#773，纯词性形容词派生) |
| **conquer** (#785 → #578) | `conquest` (#786，纯抽象名词派生) |
| **defend** (#791 → #583) | `defender` (#792，透明人称 -er 派生)；`defense` (#794，纯抽象名词派生) |
| **compare** (#809 → #598) | `comparison` (#807，纯抽象名词派生) |
| **desirable** (#812 → #601) | `undesirable` (#813，规律 un- 否定前缀派生) |
| **desperate** (#819 → #607) | `desperately` (#820，纯 -ly 副词派生)；`desperation` (#821，纯 -tion 抽象名词派生) |
| **disaster** (#822 → #608) | `disastrous` (#823，纯 -ous 形容词派生) |
| **scan** (#829 → #614) | `scanner` (#830，透明工具名词 -er 派生) |
| **browse** (#837 → #621) | `browser` (#838，透明工具名词 -er 派生) |
| **origin** (#849 → #632) | `originate` (#852，透明 -ate 动词化派生) |
| **original** (#850 → #633) | `originally` (#851，纯 -ly 副词派生) |
| **accomplish** (#867 → #648) | `accomplishment` (#869，纯 -ment 抽象名词派生) |
| **achieve** (#870 → #650) | `achievement` (#871，纯 -ment 抽象名词派生) |
| **complete** (#873 → #652) | `completely` (#874，纯 -ly 副词派生) |
| **slight** (#881 → #659) | `slightly` (#882，纯 -ly 副词派生) |

### Unit 4（合并删除 62 词）

| 保留词（oldId → newId） | 被删词（oldId，原因） |
| --- | --- |
| **patient** (#886 → #662) | `patience` (#885，纯 -ence 抽象名词派生（保留含 n. 病人义的 patient）) |
| **apply** (#890 → #666) | `application` (#891，纯 -tion 名词派生)；`applicable` (#892，纯 -able 形容词派生)；`applicant` (#893，透明人称 -ant 派生) |
| **equip** (#897 → #670) | `equipment` (#898，纯 -ment 名词派生) |
| **lame** (#906 → #678) | `lameness` (#907，纯 -ness 抽象名词派生) |
| **accuse** (#911 → #682) | `accusation` (#912，纯 -tion 抽象名词派生) |
| **elevate** (#929 → #699) | `elevation` (#931，纯 -tion 抽象名词派生) |
| **qualify** (#934 → #703) | `qualified` (#935，纯 -ed 分词形容词派生)；`qualification` (#936，纯 -tion 抽象名词派生) |
| **ally** (#937 → #704) | `alliance` (#938，纯 -ance 抽象名词派生) |
| **rely** (#939 → #705) | `reliable` (#940，纯 -able 形容词派生)；`reliance` (#941，纯 -ance 抽象名词派生) |
| **incredible** (#945 → #709) | `incredibly` (#946，纯 -ly 副词派生（保留已语义偏移的 incredible）) |
| **fierce** (#959 → #722) | `fiercely` (#960，纯 -ly 副词派生) |
| **intimidate** (#963 → #725) | `intimidation` (#964，纯 -tion 抽象名词派生) |
| **threat** (#965 → #726) | `threaten` (#966，透明 -en 动词化派生) |
| **frighten** (#967 → #727) | `frightened` (#968，纯 -ed 分词形容词派生)；`fright` (#969，纯词性抽象名词（保留高频核心动词 frighten）) |
| **terror** (#970 → #728) | `terrify` (#972，透明 -ify 动词化派生) |
| **rebel** (#973 → #730) | `rebellious` (#974，纯 -ous 形容词派生)；`rebellion` (#975，纯 -ion 抽象名词派生) |
| **caution** (#979 → #734) | `cautious` (#980，纯 -ous 形容词派生) |
| **rent** (#988 → #742) | `rental` (#989，纯 -al 抽象名词派生) |
| **publish** (#994 → #747) | `publication` (#995，纯 -tion 名词派生)；`publisher` (#996，透明人称/机构 -er 派生) |
| **private** (#997 → #748) | `privately` (#998，纯 -ly 副词派生)；`privacy` (#999，纯 -cy 抽象名词派生) |
| **punish** (#1000 → #749) | `punishment` (#1001，纯 -ment 抽象名词派生) |
| **brilliant** (#1005 → #753) | `brilliance` (#1006，纯 -ance 抽象名词派生) |
| **fabricate** (#1011 → #758) | `fabrication` (#1012，纯 -tion 抽象名词派生) |
| **marvel** (#1015 → #760) | `marvelous` (#1014，纯 -ous 形容词派生) |
| **remarkable** (#1023 → #768) | `remarkably` (#1024，纯 -ly 副词派生（保留已语义偏移的 remarkable）) |
| **criticize** (#1027 → #770) | `critic` (#1026，透明人称/职业名词派生)；`criticism` (#1028，纯 -ism 抽象名词派生) |
| **irony** (#1031 → #773) | `ironic` (#1032，纯 -ic 形容词派生) |
| **satire** (#1033 → #774) | `satirize` (#1034，透明 -ize 动词化派生)；`satirical` (#1035，纯 -ical 形容词派生) |
| **consult** (#1043 → #782) | `consultant` (#1044，透明职业 -ant 派生)；`consultancy` (#1045，纯 -ancy 抽象/机构名词派生) |
| **promote** (#1048 → #785) | `promotion` (#1049，纯 -tion 抽象名词派生) |
| **motivate** (#1056 → #791) | `motive` (#1055，同义名词派生（保留高频核心动词 motivate）) |
| **remove** (#1057 → #792) | `removal` (#1058，纯 -al 行为名词派生) |
| **emotion** (#1059 → #793) | `emotional` (#1060，纯 -al 形容词派生) |
| **rational** (#1061 → #794) | `rationally` (#1062，纯 -ly 副词派生)；`rationalization` (#1063，纯 -ization 抽象名词派生)；`irrational` (#1064，规律 ir- 否定前缀派生) |
| **reasonable** (#1066 → #796) | `reasonably` (#1067，纯 -ly 副词派生) |
| **loyal** (#1085 → #814) | `loyalty` (#1086，纯 -ty 抽象名词派生) |
| **stress** (#1089 → #817) | `stressful` (#1090，纯 -ful 形容词派生) |
| **distress** (#1091 → #818) | `distressing` (#1092，纯 -ing 分词形容词派生) |
| **misery** (#1094 → #820) | `miserable` (#1095，纯 -able 形容词派生) |
| **liberal** (#1110 → #835) | `liberalism` (#1111，透明 -ism 主义派生) |
| **deliberate** (#1112 → #836) | `deliberately` (#1113，纯 -ly 副词派生)；`deliberation` (#1114，纯 -tion 抽象名词派生) |
| **devote** (#1115 → #837) | `devoted` (#1116，纯 -ed 分词形容词派生) |
| **dedicate** (#1117 → #838) | `dedicated` (#1118，纯 -ed 分词形容词派生) |
| **advocate** (#1122 → #842) | `advocation` (#1123，纯 -tion 抽象名词派生) |
| **turbulent** (#1133 → #852) | `turbulence` (#1134，纯 -ence 抽象名词派生) |
| **contest** (#1146 → #864) | `contestant` (#1147，透明人称 -ant 派生) |
| **opt** (#1154 → #871) | `option` (#1155，纯 -tion 抽象名词派生)；`optional` (#1156，纯 -al 形容词派生) |

### Unit 5（合并删除 69 词）

| 保留词（oldId → newId） | 被删词（oldId，原因） |
| --- | --- |
| **expand** (#1162 → #877) | `expansion` (#1163，纯 -sion 抽象名词派生) |
| **extend** (#1167 → #881) | `extension` (#1169，纯 -sion 行为/抽象名词派生) |
| **tend** (#1171 → #884) | `tendency` (#1172，纯 -ency 抽象名词派生) |
| **attend** (#1174 → #886) | `attendance` (#1175，纯 -ance 行为名词派生) |
| **intend** (#1180 → #891) | `intention` (#1181，纯 -tion 抽象名词派生)；`intentional` (#1182，纯 -al 形容词派生) |
| **reveal** (#1190 → #899) | `revelation` (#1191，纯 -tion 行为/抽象名词派生) |
| **enclose** (#1195 → #903) | `enclosure` (#1196，纯 -ure 名词派生) |
| **detect** (#1197 → #904) | `detector` (#1198，透明 -or 工具名词派生) |
| **certify** (#1201 → #907) | `certified` (#1202，纯 -ed 分词形容词派生)；`certification` (#1203，纯 -tion 行为/抽象名词派生) |
| **decorate** (#1209 → #913) | `decoration` (#1210，纯 -tion 抽象名词派生)；`decorative` (#1211，纯 -ive 形容词派生) |
| **furnish** (#1214 → #916) | `furniture` (#1215，透明 -ure 集合名词派生（家具）) |
| **perpetual** (#1219 → #920) | `perpetually` (#1220，纯 -ly 副词派生) |
| **permeate** (#1221 → #921) | `permeation` (#1222，纯 -tion 抽象名词派生) |
| **intensive** (#1228 → #927) | `intensively` (#1229，纯 -ly 副词派生) |
| **intense** (#1230 → #928) | `intensity` (#1231，纯 -ity 抽象名词派生) |
| **sensation** (#1237 → #934) | `sensational` (#1238，纯 -al 形容词派生（源于 sensation 轰动）) |
| **curious** (#1242 → #938) | `curiosity` (#1243，纯 -ity 抽象名词派生) |
| **current** (#1244 → #939) | `currently` (#1245，纯 -ly 副词派生) |
| **accurate** (#1247 → #941) | `accuracy` (#1248，纯 -acy 抽象名词派生)；`inaccurate` (#1249，规律否定前缀 in- 直接取反) |
| **secure** (#1250 → #942) | `security` (#1251，纯 -ity 抽象名词派生) |
| **harm** (#1252 → #943) | `harmful` (#1253，纯 -ful 形容词派生) |
| **injure** (#1256 → #946) | `injury` (#1257，纯 -y 抽象/行为名词派生)；`injurious` (#1258，纯 -ious 形容词派生) |
| **particular** (#1261 → #949) | `particularly` (#1262，纯 -ly 副词派生) |
| **specialize** (#1263 → #950) | `specialist` (#1264，透明 -ist 职业/人称名词派生)；`specialty` (#1265，纯 -ty 抽象名词派生) |
| **expert** (#1266 → #951) | `expertise` (#1267，纯 -ise 抽象名词派生) |
| **specify** (#1270 → #954) | `specification` (#1271，纯 -tion 抽象名词派生（源于 specify）) |
| **peculiar** (#1272 → #955) | `peculiarity` (#1273，纯 -ity 抽象名词派生) |
| **exquisite** (#1280 → #962) | `exquisitely` (#1281，纯 -ly 副词派生) |
| **explore** (#1286 → #967) | `explorer` (#1287，透明 -er 人称名词派生)；`exploration` (#1288，纯 -tion 行为名词派生) |
| **explode** (#1291 → #970) | `explosion` (#1292，纯 -sion 行为/抽象名词派生) |
| **coordinate** (#1293 → #971) | `coordinator` (#1294，透明 -or 人称名词派生)；`coordination` (#1295，纯 -tion 抽象名词派生) |
| **inferior** (#1297 → #973) | `inferiority` (#1298，纯 -ity 抽象名词派生) |
| **superior** (#1299 → #974) | `superiority` (#1302，纯 -ity 抽象名词派生) |
| **superstition** (#1303 → #977) | `superstitious` (#1304，纯 -ous 形容词派生) |
| **religion** (#1305 → #978) | `religious` (#1306，纯 -ous 形容词派生) |
| **relate** (#1308 → #980) | `related` (#1309，纯 -ed 分词形容词派生)；`unrelated` (#1310，规律否定前缀 un- 直接取反)；`relation` (#1311，纯 -tion 抽象名词派生)；`relationship` (#1314，纯 -ship 抽象名词派生) |
| **relative** (#1312 → #981) | `relativity` (#1313，纯 -ity 抽象名词派生（源于 relative 相对的）) |
| **relevant** (#1316 → #983) | `relevance` (#1317，纯 -ance 抽象名词派生) |
| **regulate** (#1318 → #984) | `regulation` (#1319，纯 -tion 行为/抽象名词派生) |
| **regular** (#1320 → #985) | `regularly` (#1321，纯 -ly 副词派生) |
| **frequent** (#1322 → #986) | `frequency` (#1323，纯 -ency 抽象名词派生)；`frequently` (#1324，纯 -ly 副词派生) |
| **vital** (#1345 → #1007) | `vitality` (#1346，纯 -ity 抽象名词派生) |
| **inevitable** (#1350 → #1011) | `inevitably` (#1351，纯 -ly 副词派生) |
| **decisive** (#1353 → #1013) | `decisively` (#1354，纯 -ly 副词派生) |
| **respond** (#1358 → #1017) | `response` (#1359，纯行为/抽象名词派生) |
| **responsible** (#1360 → #1018) | `responsibility` (#1361，纯 -ity 抽象名词派生) |
| **correspond** (#1362 → #1019) | `correspondence` (#1363，纯 -ence 行为/抽象名词派生)；`corresponding` (#1364，纯 -ing 分词形容词派生) |
| **likely** (#1370 → #1025) | `likelihood` (#1371，纯 -hood 抽象名词派生) |
| **probable** (#1375 → #1029) | `probability` (#1376，纯 -ity 抽象名词派生) |
| **intimate** (#1383 → #1036) | `intimately` (#1384，纯 -ly 副词派生) |
| **ultimate** (#1385 → #1037) | `ultimately` (#1386，纯 -ly 副词派生) |
| **approximate** (#1387 → #1038) | `approximately` (#1388，纯 -ly 副词派生) |
| **circulate** (#1399 → #1049) | `circulation` (#1400，纯 -tion 抽象名词派生) |
| **ventilate** (#1401 → #1050) | `ventilation` (#1402，纯 -tion 行为/抽象名词派生) |
| **calculate** (#1404 → #1052) | `calculator` (#1405，透明 -or 工具名词派生)；`calculation` (#1406，纯 -tion 行为/抽象名词派生) |

### Unit 6（合并删除 70 词）

| 保留词（oldId → newId） | 被删词（oldId，原因） |
| --- | --- |
| **agriculture** (#1409 → #1055) | `agricultural` (#1410，纯 -al 形容词派生) |
| **irritate** (#1416 → #1060) | `irritable` (#1415，纯 -able 形容词派生) |
| **insight** (#1420 → #1064) | `insightful` (#1421，纯 -ful 形容词派生) |
| **overwhelm** (#1423 → #1066) | `overwhelming` (#1424，纯 -ing 分词形容词派生) |
| **fortnight** (#1433 → #1075) | `fortnightly` (#1434，纯 -ly 形容词/副词派生) |
| **scare** (#1447 → #1088) | `scary` (#1448，纯 -y 形容词派生) |
| **spite** (#1450 → #1090) | `spiteful` (#1451，纯 -ful 形容词派生) |
| **destroy** (#1459 → #1098) | `destruction` (#1460，纯 -tion 抽象/行为名词派生)；`destructive` (#1461，纯 -ive 形容词派生) |
| **poison** (#1463 → #1100) | `poisonous` (#1464，纯 -ous 形容词派生) |
| **vibrate** (#1469 → #1105) | `vibration` (#1470，纯 -tion 抽象名词派生) |
| **violent** (#1471 → #1106) | `violence` (#1472，纯 -ence 抽象名词派生) |
| **navigate** (#1474 → #1108) | `navigation` (#1475，纯 -tion 行为名词派生) |
| **charity** (#1480 → #1113) | `charitable` (#1481，纯 -able 形容词派生) |
| **retail** (#1482 → #1114) | `retailer` (#1483，透明 -er 人称/商业主体名词派生) |
| **wholesale** (#1485 → #1116) | `wholesaler` (#1486，透明 -er 人称/商业主体名词派生) |
| **productive** (#1500 → #1130) | `productivity` (#1501，纯 -ity 抽象名词派生（源于 productive）) |
| **accompany** (#1509 → #1138) | `accompanying` (#1510，纯 -ing 分词形容词派生) |
| **gamble** (#1513 → #1141) | `gambler` (#1514，透明 -er 人称名词派生) |
| **appropriate** (#1520 → #1147) | `inappropriate` (#1522，规律否定前缀 in- 直接取反) |
| **wealth** (#1526 → #1152) | `wealthy` (#1527，纯 -y 形容词派生) |
| **bless** (#1531 → #1156) | `blessing` (#1532，纯 -ing 行为/抽象名词派生) |
| **possess** (#1533 → #1157) | `possession` (#1534，纯 -sion 抽象名词派生) |
| **settle** (#1537 → #1160) | `settlement` (#1538，纯 -ment 行为/抽象名词派生) |
| **dwell** (#1539 → #1161) | `dweller` (#1540，透明 -er 人称名词派生)；`dwelling` (#1541，透明 -ing 处所名词派生) |
| **manage** (#1543 → #1163) | `management` (#1544，纯 -ment 行为/抽象名词派生)；`manager` (#1545，透明 -er 职业名词派生)；`manageable` (#1546，纯 -able 形容词派生) |
| **solve** (#1549 → #1166) | `solution` (#1550，纯 -tion 抽象名词派生)；`unsolved` (#1551，规律否定前缀 un- 直接取反) |
| **resolve** (#1552 → #1167) | `resolved` (#1553，纯 -ed 分词形容词派生)；`resolution` (#1554，纯 -tion 抽象名词派生) |
| **mature** (#1558 → #1171) | `maturity` (#1559，纯 -ity 抽象名词派生) |
| **moral** (#1562 → #1174) | `morality` (#1563，纯 -ity 抽象名词派生) |
| **mortal** (#1564 → #1175) | `mortality` (#1565，纯 -ity 抽象名词派生)；`immortal` (#1566，规律否定前缀 im- 直接取反) |
| **concentrate** (#1569 → #1178) | `concentration` (#1570，纯 -tion 抽象名词派生) |
| **indulge** (#1571 → #1179) | `indulgence` (#1572，纯 -ence 抽象名词派生) |
| **addict** (#1573 → #1180) | `addicted` (#1574，纯 -ed 分词形容词派生) |
| **predict** (#1575 → #1181) | `prediction` (#1576，纯 -tion 抽象名词派生) |
| **dictate** (#1578 → #1183) | `dictation` (#1579，纯 -tion 行为名词派生) |
| **contradict** (#1581 → #1185) | `contradiction` (#1582，纯 -tion 抽象名词派生)；`contradictory` (#1583，纯 -ory 形容词派生) |
| **extinguish** (#1584 → #1186) | `extinguisher` (#1585，透明 -er 工具名词派生) |
| **distinct** (#1589 → #1190) | `distinction` (#1590，纯 -tion 抽象名词派生)；`distinctly` (#1591，纯 -ly 副词派生) |
| **intrude** (#1598 → #1197) | `intruder` (#1599，透明 -er 人称名词派生) |
| **invade** (#1600 → #1198) | `invasion` (#1601，纯 -sion 行为/抽象名词派生) |
| **vocation** (#1611 → #1208) | `vocational` (#1612，纯 -al 形容词派生) |
| **diagnose** (#1617 → #1213) | `diagnosis` (#1618，纯 -sis 抽象名词派生)；`diagnostic` (#1619，纯 -ic 形容词派生) |
| **surgery** (#1628 → #1222) | `surgical` (#1629，纯 -al 形容词派生) |
| **therapy** (#1631 → #1224) | `therapist` (#1632，透明 -ist 职业/人称名词派生) |
| **survive** (#1639 → #1231) | `survivor` (#1640，透明 -or 人称名词派生)；`survival` (#1641，纯 -al 抽象名词派生) |
| **strain** (#1647 → #1237) | `strained` (#1648，纯 -ed 分词形容词派生) |
| **restrain** (#1649 → #1238) | `restrained` (#1650，纯 -ed 分词形容词派生)；`restraint` (#1651，纯抽象名词派生) |
| **hinder** (#1654 → #1241) | `hindrance` (#1655，纯 -ance 抽象名词派生) |
| **obstruct** (#1657 → #1243) | `obstruction` (#1658，纯 -tion 行为/抽象名词派生) |
| **sympathy** (#1667 → #1252) | `sympathize` (#1668，透明 -ize 动词化派生)；`sympathetic` (#1669，纯 -ic 形容词派生) |
| **symbol** (#1671 → #1254) | `symbolic` (#1672，纯 -ic 形容词派生)；`symbolize` (#1673，透明 -ize 动词化派生) |
| **pollute** (#1684 → #1265) | `pollution` (#1685，纯 -tion 抽象名词派生)；`pollutant` (#1686，透明 -ant 物质名词派生) |
| **contaminate** (#1687 → #1266) | `contamination` (#1688，纯 -tion 抽象名词派生) |
| **cultivate** (#1690 → #1268) | `cultivation` (#1691，纯 -tion 行为/抽象名词派生) |
| **nutrition** (#1702 → #1279) | `nutritious` (#1703，纯 -ous 形容词派生) |

### Unit 7（合并删除 77 词）

| 保留词（oldId → newId） | 被删词（oldId，原因） |
| --- | --- |
| **illusion** (#1710 → #1286) | `illusory` (#1711，纯 -ory 形容词派生) |
| **indignant** (#1716 → #1291) | `indignation` (#1717，纯 -tion 抽象名词派生) |
| **diligent** (#1728 → #1302) | `diligence` (#1729，纯 -ence 抽象名词派生) |
| **hospitable** (#1730 → #1303) | `hospitality` (#1731，纯 -ity 抽象名词派生) |
| **radical** (#1732 → #1304) | `radicalism` (#1733，纯 -ism 主义名词派生) |
| **racism** (#1735 → #1306) | `racist` (#1736，纯 -ist 人称/形容词派生) |
| **collide** (#1743 → #1313) | `collision` (#1744，纯 -sion 行为名词派生) |
| **harmony** (#1748 → #1317) | `harmonious` (#1749，纯 -ous 形容词派生)；`harmonization` (#1750，纯 -ization 抽象名词派生) |
| **virtual** (#1754 → #1321) | `virtually` (#1755，纯 -ly 副词派生，virtual 已含几乎/实际上的义项) |
| **reality** (#1756 → #1322) | `realistic` (#1757，纯 -istic 形容词派生)；`realist` (#1758，纯 -ist 人称/主义派生) |
| **authority** (#1764 → #1328) | `authoritative` (#1765，纯 -ative 形容词派生) |
| **cognition** (#1776 → #1338) | `cognitive` (#1775，纯 -ive 形容词派生，保留原形名词 cognition) |
| **recognize** (#1777 → #1339) | `recognition` (#1778，纯 -tion 行为名词派生) |
| **identify** (#1779 → #1340) | `identifiable` (#1780，纯 -able 形容词派生)；`identification` (#1781，纯 -tion 行为名词派生) |
| **complicate** (#1789 → #1348) | `complicated` (#1790，纯 -ed 分词形容词派生) |
| **perplex** (#1792 → #1350) | `perplexed` (#1793，纯 -ed 分词形容词派生) |
| **puzzle** (#1794 → #1351) | `puzzling` (#1795，纯 -ing 分词形容词派生)；`puzzled` (#1796，纯 -ed 分词形容词派生) |
| **mourn** (#1802 → #1357) | `mourner` (#1803，纯 -er 人称名词派生)；`mournful` (#1804，纯 -ful 形容词派生) |
| **confuse** (#1805 → #1358) | `confusion` (#1806，纯 -sion 抽象名词派生)；`confusing` (#1807，纯 -ing 分词形容词派生)；`confused` (#1808，纯 -ed 分词形容词派生) |
| **refuse** (#1809 → #1359) | `refusal` (#1810，纯 -al 行为名词派生) |
| **diffuse** (#1811 → #1360) | `diffusion` (#1812，纯 -sion 抽象名词派生) |
| **mislead** (#1815 → #1363) | `misleading` (#1816，纯 -ing 分词形容词派生) |
| **disgust** (#1824 → #1371) | `disgusting` (#1825，纯 -ing 分词形容词派生)；`disgusted` (#1826，纯 -ed 分词形容词派生) |
| **summary** (#1828 → #1373) | `summarize` (#1829，纯 -ize 动词化派生，保留原形名词 summary) |
| **formal** (#1837 → #1381) | `formally` (#1838，纯 -ly 副词派生)；`informal` (#1839，规律否定前缀 in- 直接取反) |
| **conform** (#1841 → #1383) | `conformity` (#1842，纯 -ity 抽象名词派生) |
| **perform** (#1847 → #1388) | `performance` (#1848，纯 -ance 行为名词派生) |
| **assure** (#1860 → #1400) | `assurance` (#1861，纯 -ance 抽象名词派生) |
| **insure** (#1864 → #1403) | `insurance` (#1865，纯 -ance 抽象名词派生) |
| **convenient** (#1877 → #1414) | `convenience` (#1876，纯 -ence 抽象名词派生)；`inconvenience` (#1878，规律否定前缀 in- 直接取反派生名词) |
| **manufacture** (#1881 → #1417) | `manufacturer` (#1882，纯 -er 职业名词派生) |
| **defect** (#1889 → #1424) | `defective` (#1890，纯 -ive 形容词派生) |
| **effect** (#1891 → #1425) | `effective` (#1892，纯 -ive 形容词派生) |
| **infect** (#1895 → #1428) | `infection` (#1896，纯 -tion 行为名词派生)；`infectious` (#1897，纯 -ious 形容词派生) |
| **perfect** (#1898 → #1429) | `perfection` (#1899，纯 -tion 抽象名词派生)；`perfectly` (#1900，纯 -ly 副词派生) |
| **advantage** (#1903 → #1432) | `disadvantage` (#1904，规律否定前缀 dis- 直接取反) |
| **flaw** (#1907 → #1435) | `flawless` (#1908，纯否定后缀 -less 直接取反) |
| **error** (#1911 → #1438) | `erroneous` (#1912，纯 -ous 形容词派生) |
| **fault** (#1913 → #1439) | `faulty` (#1914，纯 -y 形容词派生) |
| **emerge** (#1917 → #1442) | `emerging` (#1918，纯 -ing 分词形容词派生) |
| **merge** (#1920 → #1443) | `merger` (#1919，纯 -er 行为/结果名词派生) |
| **disappear** (#1925 → #1448) | `disappearance` (#1926，纯 -ance 行为名词派生) |
| **finance** (#1937 → #1459) | `financial` (#1938，纯 -ial 形容词派生) |
| **aim** (#1944 → #1465) | `aimless` (#1945，纯否定后缀 -less 直接取反) |
| **economy** (#1948 → #1468) | `economic` (#1949，纯 -ic 形容词派生)；`economist` (#1950，纯 -ist 职业名词派生)；`economics` (#1953，纯 -ics 学科名词派生) |
| **economical** (#1951 → #1469) | `economically` (#1952，纯 -ly 副词派生) |
| **autonomy** (#1955 → #1471) | `autonomous` (#1956，纯 -ous 形容词派生) |
| **paradox** (#1961 → #1476) | `paradoxical` (#1962，纯 -ical 形容词派生) |
| **refuge** (#1970 → #1484) | `refugee` (#1971，纯 -ee 人称名词派生) |
| **reside** (#1972 → #1485) | `residence` (#1973，纯 -ence 行为/场所名词派生)；`resident` (#1974，纯 -ent 人称/形容词派生) |
| **inhabit** (#1977 → #1488) | `inhabitant` (#1978，纯 -ant 人称名词派生) |
| **civilization** (#1982 → #1491) | `civilize` (#1981，纯 -ize 动词化派生，保留核心名词 civilization) |
| **urban** (#1985 → #1494) | `urbanization` (#1986，纯 -ization 抽象名词派生) |
| **suburb** (#1987 → #1495) | `suburban` (#1988，纯 -an 形容词派生)；`suburbanization` (#1989，纯 -ization 抽象名词派生) |
| **metropolis** (#1991 → #1497) | `metropolitan` (#1992，纯 -an 形容词派生) |
| **locate** (#1994 → #1499) | `location` (#1995，纯 -tion 行为/场所名词派生) |
| **allocate** (#1996 → #1500) | `allocation` (#1997，纯 -tion 行为名词派生) |
| **continent** (#1998 → #1501) | `continental` (#1999，纯 -al 形容词派生) |
| **relieve** (#2006 → #1508) | `relief` (#2007，纯名词派生) |
| **grateful** (#2011 → #1512) | `gratitude` (#2012，纯 -itude 抽象名词派生) |
| **tangible** (#2017 → #1517) | `intangible` (#2018，规律否定前缀 in- 直接取反) |

### Unit 8（合并删除 93 词）

| 保留词（oldId → newId） | 被删词（oldId，原因） |
| --- | --- |
| **donate** (#2028 → #1527) | `donor` (#2029，纯 -or 人称名词派生)；`donation` (#2030，纯 -tion 行为/物品名词派生) |
| **contribute** (#2032 → #1529) | `contribution` (#2033，纯 -tion 行为名词派生) |
| **record** (#2038 → #1534) | `recording` (#2039，纯 -ing 动名词派生)；`recorder` (#2040，纯 -er 工具名词派生) |
| **accord** (#2043 → #1537) | `accordance` (#2044，纯 -ance 抽象名词派生) |
| **conscious** (#2055 → #1548) | `consciousness` (#2056，纯 -ness 抽象名词派生)；`unconscious` (#2057，规律否定前缀 un- 直接取反) |
| **adore** (#2060 → #1551) | `adorable` (#2061，纯 -able 形容词派生) |
| **worship** (#2062 → #1552) | `worshiper` (#2063，纯 -er 人称名词派生) |
| **admire** (#2064 → #1553) | `admirable` (#2065，纯 -able 形容词派生) |
| **contract** (#2070 → #1558) | `contractor` (#2071，纯 -or 职业/人称名词派生) |
| **attract** (#2072 → #1559) | `attractive` (#2073，纯 -ive 形容词派生) |
| **distract** (#2074 → #1560) | `distracting` (#2075，纯 -ing 分词形容词派生)；`distraction` (#2076，纯 -tion 行为/抽象名词派生) |
| **academy** (#2078 → #1561) | `academic` (#2077，纯 -ic 形容词派生，保留原形名词 academy) |
| **tempt** (#2098 → #1581) | `temptation` (#2099，纯 -tion 抽象名词派生) |
| **contempt** (#2104 → #1586) | `contemptuous` (#2105，纯 -uous 形容词派生) |
| **volunteer** (#2111 → #1592) | `voluntary` (#2112，纯 -ary 形容词派生) |
| **consequence** (#2114 → #1593) | `consequently` (#2113，纯 -ly 副词派生) |
| **subsequent** (#2117 → #1596) | `subsequently` (#2118，纯 -ly 副词派生) |
| **account** (#2124 → #1602) | `accountant` (#2125，纯 -ant 职业名词派生) |
| **compete** (#2130 → #1607) | `competitor` (#2131，纯 -or 人称名词派生)；`competition` (#2132，纯 -tion 行为名词派生)；`competitive` (#2133，纯 -ive 形容词派生) |
| **competent** (#2134 → #1608) | `competently` (#2135，纯 -ly 副词派生) |
| **confine** (#2137 → #1610) | `confined` (#2138，纯 -ed 分词形容词派生) |
| **define** (#2140 → #1612) | `definition` (#2143，纯 -tion 行为名词派生) |
| **definite** (#2141 → #1613) | `definitely` (#2142，纯 -ly 副词派生) |
| **limited** (#2145 → #1615) | `unlimited` (#2146，规律否定前缀 un- 直接取反)；`limitation` (#2147，纯 -ation 抽象名词派生) |
| **restrict** (#2150 → #1618) | `restriction` (#2151，纯 -tion 行为名词派生)；`restrictive` (#2152，纯 -ive 形容词派生) |
| **constant** (#2158 → #1624) | `constantly` (#2159，纯 -ly 副词派生) |
| **instant** (#2160 → #1625) | `instantly` (#2161，纯 -ly 副词派生)；`instantaneous` (#2162，纯 -aneous 形容词派生) |
| **distant** (#2163 → #1626) | `distance` (#2164，纯 -ance 抽象名词派生) |
| **stable** (#2170 → #1632) | `stability` (#2171，纯 -ity 抽象名词派生) |
| **operate** (#2183 → #1644) | `operative` (#2184，纯 -ive 形容词派生)；`operation` (#2185，纯 -tion 行为名词派生)；`operational` (#2186，纯 -al 形容词派生) |
| **cooperate** (#2187 → #1645) | `cooperation` (#2188，纯 -tion 行为名词派生)；`cooperative` (#2189，纯 -ive 形容词派生) |
| **corporation** (#2190 → #1646) | `corporate` (#2191，纯 -ate 形容词派生，保留核心名词 corporation) |
| **expose** (#2196 → #1651) | `exposure` (#2197，纯 -ure 行为名词派生) |
| **dispose** (#2199 → #1653) | `disposal` (#2201，纯 -al 行为名词派生) |
| **propose** (#2205 → #1658) | `proposition` (#2206，纯 -tion 抽象名词派生)；`proposal` (#2207，纯 -al 行为名词派生) |
| **compose** (#2208 → #1659) | `composition` (#2210，纯 -tion 行为/结果名词派生) |
| **envy** (#2218 → #1668) | `envious` (#2219，纯 -ous 形容词派生) |
| **jealous** (#2220 → #1669) | `jealousy` (#2221，纯 -y 抽象名词派生) |
| **visible** (#2223 → #1671) | `invisible` (#2224，规律否定前缀 in- 直接取反) |
| **review** (#2228 → #1675) | `reviewer` (#2229，纯 -er 职业/人称名词派生) |
| **bias** (#2238 → #1684) | `biased` (#2239，纯 -ed 分词形容词派生) |
| **independent** (#2241 → #1686) | `independence` (#2242，纯 -ence 抽象名词派生) |
| **partner** (#2247 → #1691) | `partnership` (#2248，纯 -ship 抽象关系名词派生) |
| **depart** (#2249 → #1692) | `departure` (#2250，纯 -ure 行为名词派生) |
| **supervise** (#2254 → #1696) | `supervision` (#2255，纯 -sion 行为名词派生)；`supervisor` (#2256，纯 -or 职业/人称名词派生) |
| **visual** (#2259 → #1698) | `visualize` (#2258，纯 -ize 动词化派生，保留原形形容词 visual) |
| **depress** (#2265 → #1704) | `depressed` (#2267，纯 -ed 分词形容词派生)；`depressing` (#2268，纯 -ing 分词形容词派生) |
| **impress** (#2271 → #1708) | `impressive` (#2272，纯 -ive 形容词派生)；`impression` (#2273，纯 -sion 抽象名词派生) |
| **oppress** (#2277 → #1712) | `oppression` (#2278，纯 -sion 行为名词派生)；`oppressive` (#2279，纯 -ive 形容词派生) |
| **conclude** (#2285 → #1718) | `conclusive` (#2286，纯 -ive 形容词派生)；`conclusion` (#2287，纯 -sion 抽象名词派生) |
| **cease** (#2288 → #1719) | `ceaseless` (#2289，纯否定后缀 -less 直接取反) |
| **inspire** (#2293 → #1723) | `inspiration` (#2294，纯 -tion 抽象名词派生) |
| **aspire** (#2295 → #1724) | `aspiration` (#2296，纯 -tion 抽象名词派生)；`aspiring` (#2297，纯 -ing 分词形容词派生) |
| **perspire** (#2298 → #1725) | `perspiration` (#2299，纯 -tion 抽象名词派生) |
| **access** (#2302 → #1728) | `accessible` (#2303，纯 -ible 形容词派生)；`inaccessible` (#2304，规律否定前缀 in- 直接取反派生) |
| **assess** (#2305 → #1729) | `assessment` (#2306，纯 -ment 行为名词派生) |
| **excess** (#2313 → #1736) | `excessive` (#2314，纯 -ive 形容词派生) |
| **transcend** (#2320 → #1742) | `transcendence` (#2321，纯 -ence 抽象名词派生) |
| **precede** (#2324 → #1745) | `preceding` (#2325，纯 -ing 分词形容词派生) |
| **process** (#2329 → #1749) | `processor` (#2330，纯 -or 工具/人称名词派生) |
| **ancestor** (#2332 → #1751) | `ancestry` (#2333，纯 -y 抽象/集合名词派生)；`ancestral` (#2334，纯 -al 形容词派生) |
| **succession** (#2335 → #1752) | `successive` (#2336，纯 -ive 形容词派生)；`successor` (#2337，纯 -or 人称名词派生) |
| **concede** (#2338 → #1753) | `concession` (#2339，纯 -sion 行为名词派生) |
| **aggressive** (#2346 → #1760) | `aggression` (#2347，纯 -sion 抽象名词派生)；`aggressor` (#2348，纯 -or 人称名词派生) |
| **progress** (#2349 → #1761) | `progressive` (#2350，纯 -ive 形容词派生) |
| **senate** (#2354 → #1764) | `senator` (#2353，纯 -or 成员名词派生) |
| **bureaucracy** (#2359 → #1768) | `bureaucratic` (#2358，纯 -ic 形容词派生) |
| **administer** (#2363 → #1772) | `administration` (#2364，纯 -tion 行为名词派生)；`administrator` (#2365，纯 -or 职业/人称名词派生) |
| **delegate** (#2366 → #1773) | `delegation` (#2367，纯 -tion 行为/集合名词派生) |

### Unit 9（合并删除 65 词）

| 保留词（oldId → newId） | 被删词（oldId，原因） |
| --- | --- |
| **evaluate** (#2368 → #1774) | `evaluation` (#2369，纯 -tion 行为名词派生) |
| **expend** (#2376 → #1781) | `expenditure` (#2378，纯 -iture 行为名词派生) |
| **consume** (#2380 → #1784) | `consumer` (#2381，透明 -er 人称名词派生)；`consumption` (#2382，纯 -tion 行为名词派生) |
| **assume** (#2384 → #1786) | `assumption` (#2385，纯 -tion 抽象名词派生) |
| **assign** (#2389 → #1790) | `assignment` (#2390，纯 -ment 行为名词派生（已补回任务/作业义项）) |
| **appoint** (#2391 → #1791) | `appointment` (#2392，纯 -ment 抽象名词派生（已补回约会义项）) |
| **accommodate** (#2393 → #1792) | `accommodation` (#2394，纯 -tion 行为/抽象名词派生（已补回调解义项）) |
| **resign** (#2397 → #1795) | `resignation` (#2398，纯 -tion 抽象名词派生) |
| **design** (#2400 → #1797) | `designer` (#2401，透明 -er 职业名词派生) |
| **significant** (#2405 → #1801) | `significance` (#2406，纯 -ce 抽象名词派生) |
| **privilege** (#2420 → #1815) | `privileged` (#2421，纯 -ed 分词形容词派生) |
| **honor** (#2423 → #1817) | `honorable` (#2424，纯 -able 形容词派生)；`dishonor` (#2425，规律 dis- 否定前缀直接取反) |
| **reflect** (#2429 → #1821) | `reflection` (#2430，纯 -tion 行为/抽象名词派生) |
| **object** (#2437 → #1828) | `objection` (#2438，纯 -tion 行为名词派生) |
| **reject** (#2440 → #1830) | `rejection` (#2441，纯 -tion 行为名词派生) |
| **inject** (#2442 → #1831) | `injection` (#2443，纯 -tion 行为名词派生) |
| **deficient** (#2450 → #1838) | `deficiency` (#2451，纯 -cy 抽象名词派生) |
| **proficient** (#2452 → #1839) | `proficiency` (#2453，纯 -cy 抽象名词派生) |
| **efficient** (#2457 → #1843) | `efficiency` (#2458，纯 -cy 抽象名词派生) |
| **minimum** (#2464 → #1849) | `minimize` (#2465，透明 -ize 动词化派生) |
| **maximum** (#2467 → #1851) | `maximize` (#2468，透明 -ize 动词化派生) |
| **esteem** (#2486 → #1869) | `esteemed` (#2487，纯 -ed 分词形容词派生) |
| **monopoly** (#2490 → #1872) | `monopolize` (#2491，透明 -ize 动词化派生) |
| **politics** (#2493 → #1874) | `political` (#2494，纯 -al 形容词派生) |
| **vary** (#2495 → #1875) | `various` (#2497，纯 -ous 形容词派生（已补回各种各样义项）)；`variety` (#2498，纯 -ty 抽象名词派生（已补回多样化义项）)；`variation` (#2499，纯 -tion 抽象名词派生) |
| **convert** (#2505 → #1882) | `conversion` (#2506，纯 -sion 行为名词派生) |
| **divert** (#2508 → #1884) | `diversion` (#2509，纯 -sion 行为名词派生（已补回消遣义项）) |
| **controversy** (#2517 → #1892) | `controversial` (#2518，纯 -al 形容词派生) |
| **evolve** (#2520 → #1894) | `evolution` (#2521，纯 -tion 行为名词派生) |
| **revolution** (#2523 → #1896) | `revolutionary` (#2524，纯 -ary 形容词/人称派生) |
| **suspect** (#2530 → #1902) | `suspicion` (#2531，纯 -ion 抽象名词派生)；`suspicious` (#2532，纯 -ious 形容词派生) |
| **inspect** (#2534 → #1904) | `inspector` (#2535，透明 -or 职业名词派生)；`inspection` (#2536，纯 -tion 行为名词派生) |
| **respective** (#2538 → #1906) | `respectively` (#2539，纯 -ly 副词派生) |
| **speculate** (#2541 → #1908) | `speculation` (#2542，纯 -tion 行为名词派生)；`speculator` (#2543，透明 -or 人称名词派生) |
| **prosper** (#2550 → #1915) | `prosperous` (#2551，纯 -ous 形容词派生)；`prosperity` (#2552，纯 -ity 抽象名词派生) |
| **expectation** (#2555 → #1918) | `expectancy` (#2556，纯 -ancy 同源抽象名词派生) |
| **communicate** (#2558 → #1920) | `communication` (#2559，纯 -tion 行为名词派生) |
| **commute** (#2560 → #1921) | `commuter` (#2561，透明 -er 人称名词派生) |
| **society** (#2566 → #1925) | `social` (#2565，纯 -al 形容词派生（已补回社交的义项）)；`socialism` (#2568，透明 -ism 主义名词派生) |
| **combine** (#2573 → #1931) | `combination` (#2574，纯 -tion 行为名词派生) |
| **integrate** (#2577 → #1934) | `integration` (#2579，纯 -tion 行为名词派生) |
| **emigrate** (#2580 → #1936) | `emigration` (#2581，纯 -tion 行为名词派生) |
| **migrate** (#2582 → #1937) | `migrant` (#2584，透明 -ant 人称名词派生（已补回移居者/候鸟义项）) |
| **unify** (#2588 → #1942) | `unity` (#2589，纯 -ty 抽象名词派生（已补回团结/协调义项）) |
| **adjoin** (#2592 → #1945) | `adjoining` (#2593，纯 -ing 分词形容词派生) |
| **isolate** (#2594 → #1946) | `isolation` (#2595，纯 -tion 行为名词派生) |
| **insulate** (#2596 → #1947) | `insulation` (#2597，纯 -tion 行为名词派生) |
| **coincide** (#2602 → #1952) | `coincidence` (#2603，纯 -ence 抽象名词派生（已补回巧合义项）) |
| **precise** (#2608 → #1957) | `precisely` (#2609，纯 -ly 副词派生)；`precision` (#2610，纯 -ion 抽象名词派生) |
| **concise** (#2611 → #1958) | `concisely` (#2612，纯 -ly 副词派生) |
| **subtle** (#2613 → #1959) | `subtly` (#2614，纯 -ly 副词派生)；`subtlety` (#2615，纯 -ty 抽象名词派生) |
| **arrange** (#2617 → #1961) | `arrangement` (#2618，纯 -ment 行为/抽象名词派生（已补回安排义项）) |
| **orient** (#2628 → #1971) | `oriental` (#2629，纯 -al 形容词派生)；`orientation` (#2630，纯 -tion 行为/抽象名词派生（已补回取向/迎新义项）) |

### Unit 10（合并删除 80 词）

| 保留词（oldId → newId） | 被删词（oldId，原因） |
| --- | --- |
| **describe** (#2631 → #1972) | `description` (#2632，纯 -tion 行为名词派生) |
| **subscribe** (#2633 → #1973) | `subscriber` (#2634，透明 -er 人称名词派生) |
| **prescribe** (#2638 → #1977) | `prescription` (#2639，纯 -tion 行为/结果名词派生（已补回处方义项）) |
| **graduate** (#2641 → #1979) | `graduation` (#2642，纯 -tion 行为名词派生) |
| **gradual** (#2643 → #1980) | `gradually` (#2644，纯 -ly 副词派生) |
| **pursue** (#2654 → #1990) | `pursuit` (#2655，纯 -uit 行为名词派生) |
| **track** (#2659 → #1994) | `tracker` (#2660，透明 -er 人称名词派生) |
| **kidnap** (#2663 → #1997) | `kidnapper` (#2664，透明 -er 人称名词派生) |
| **resist** (#2666 → #1999) | `resistant` (#2667，纯 -ant 形容词派生)；`resistance` (#2668，纯 -ance 抽象名词派生) |
| **assist** (#2669 → #2000) | `assistant` (#2670，透明 -ant 人称/辅助形容词派生)；`assistance` (#2671，纯 -ance 抽象名词派生) |
| **persist** (#2672 → #2001) | `persistent` (#2673，纯 -ent 形容词派生)；`persistence` (#2674，纯 -ence 抽象名词派生) |
| **persevere** (#2675 → #2002) | `perseverance` (#2676，纯 -ance 抽象名词派生) |
| **consistent** (#2678 → #2004) | `consistently` (#2679，纯 -ly 副词派生)；`inconsistent` (#2680，规律 in- 否定前缀直接取反) |
| **bankrupt** (#2684 → #2008) | `bankruptcy` (#2685，纯 -cy 抽象名词派生) |
| **disrupt** (#2686 → #2009) | `disruption` (#2687，纯 -tion 行为名词派生) |
| **erupt** (#2688 → #2010) | `eruption` (#2689，纯 -tion 行为名词派生) |
| **corrupt** (#2690 → #2011) | `corruption` (#2691，纯 -tion 抽象名词派生) |
| **rot** (#2692 → #2012) | `rotten` (#2693，纯 -en 形容词派生（已补回恶劣的义项）) |
| **rotate** (#2694 → #2013) | `rotation` (#2695，纯 -tion 行为名词派生) |
| **interrupt** (#2697 → #2015) | `interruption` (#2698，纯 -tion 行为名词派生) |
| **interfere** (#2699 → #2016) | `interference` (#2700，纯 -ence 行为名词派生) |
| **interpret** (#2703 → #2019) | `interpreter` (#2704，透明 -er 职业名词派生) |
| **interview** (#2705 → #2020) | `interviewer` (#2706，透明 -er 人称名词派生)；`interviewee` (#2707，透明 -ee 人称名词派生) |
| **journalism** (#2710 → #2022) | `journalist` (#2709，透明 -ist 职业名词派生（与 journal 语义分化故归入 journalism）) |
| **edit** (#2711 → #2023) | `editor` (#2713，透明 -or 职业名词派生) |
| **insert** (#2720 → #2031) | `insertion` (#2721，纯 -tion 行为名词派生) |
| **declare** (#2731 → #2041) | `declaration` (#2732，纯 -tion 行为名词派生) |
| **announce** (#2733 → #2042) | `announcement` (#2734，纯 -ment 行为名词派生) |
| **advertise** (#2736 → #2044) | `advertisement` (#2737，纯 -ment 行为名词派生（已补回名词广告义项）)；`advertiser` (#2738，透明 -er 职业名词派生) |
| **confess** (#2739 → #2045) | `confession` (#2740，纯 -sion 行为名词派生) |
| **profession** (#2741 → #2046) | `professional` (#2742，纯 -al 形容词派生（已补回专业人士义项）) |
| **sophisticated** (#2750 → #2054) | `sophisticate` (#2751，低频原形，保留考研高频核心形容词 sophisticated) |
| **sane** (#2752 → #2055) | `insane` (#2753，规律 in- 否定前缀直接取反) |
| **wise** (#2757 → #2059) | `wisdom` (#2758，纯 -dom 抽象名词派生) |
| **collect** (#2762 → #2063) | `collection` (#2763，纯 -tion 行为名词派生)；`collector` (#2764，透明 -or 人称名词派生) |
| **select** (#2766 → #2065) | `selection` (#2767，纯 -tion 行为名词派生)；`selective` (#2768，纯 -ive 形容词派生) |
| **elect** (#2769 → #2066) | `election` (#2770，纯 -tion 行为名词派生)；`electoral` (#2771，纯 -al 形容词派生) |
| **deny** (#2774 → #2069) | `denial` (#2775，纯 -al 行为名词派生) |
| **reserve** (#2776 → #2070) | `reservation` (#2777，纯 -tion 行为名词派生（已补回保护区义项）) |
| **observe** (#2778 → #2071) | `observer` (#2779，透明 -er 人称名词派生)；`observation` (#2780，纯 -tion 行为名词派生) |
| **conserve** (#2782 → #2073) | `conservation` (#2784，纯 -tion 行为名词派生) |
| **weigh** (#2800 → #2090) | `weight` (#2801，纯名词派生（已补回重量义项）) |
| **foresee** (#2807 → #2096) | `foreseeable` (#2809，纯 -able 形容词派生) |
| **forecast** (#2812 → #2100) | `forecaster` (#2813，透明 -er 职业名词派生) |
| **broadcast** (#2815 → #2102) | `broadcaster` (#2816，透明 -er 职业/机构名词派生) |
| **proportion** (#2820 → #2106) | `disproportionately` (#2821，规律 dis- 否定与 -ly 副词透明派生) |
| **characteristic** (#2828 → #2113) | `characterize` (#2829，透明 -ize 动词化派生（保留与 character 分化的 characteristic）) |
| **legislate** (#2834 → #2117) | `legislation` (#2833，纯 -tion 行为名词派生（已补回法律/法规义项）) |
| **statute** (#2837 → #2120) | `statutory` (#2838，纯 -ory 形容词派生) |
| **replace** (#2856 → #2138) | `replacement` (#2857，纯 -ment 行为名词派生) |
| **displace** (#2858 → #2139) | `displacement` (#2859，纯 -ment 行为名词派生) |
| **obedient** (#2860 → #2140) | `obedience` (#2861，纯 -ence 抽象名词派生) |
| **comply** (#2863 → #2142) | `compliance` (#2864，纯 -ance 行为名词派生)；`compliant` (#2865，纯 -ant 形容词派生) |
| **valid** (#2866 → #2143) | `validate` (#2867，透明 -ate 动词化派生) |
| **testify** (#2873 → #2149) | `testimony` (#2874，纯 -mony 行为/结果名词派生（已补回证词义项）) |
| **plead** (#2877 → #2151) | `plea` (#2876，同源名词，保留核心动词 plead) |
| **clarify** (#2881 → #2155) | `clarification` (#2882，纯 -tion 行为名词派生)；`clarity` (#2883，纯 -ity 抽象名词派生（已补回清晰义项）) |
| **appeal** (#2884 → #2156) | `appealing` (#2885，纯 -ing 分词形容词派生) |
| **judge** (#2895 → #2165) | `judgment` (#2894，纯 -ment 抽象/行为名词派生（已补回判决/看法义项）) |
| **penalty** (#2899 → #2169) | `penalize` (#2900，透明 -ize 动词化派生) |
| **execute** (#2901 → #2170) | `execution` (#2902，纯 -tion 行为名词派生) |
| **crime** (#2905 → #2173) | `criminal` (#2906，纯 -al 形容词/人称派生（已补回罪犯/犯罪的义项）) |
| **discriminate** (#2907 → #2174) | `discrimination` (#2908，纯 -tion 行为名词派生（已补回鉴别力义项）) |
| **guilt** (#2914 → #2179) | `guilty` (#2913，纯 -y 形容词派生) |
| **innocent** (#2916 → #2181) | `innocently` (#2917，纯 -ly 副词派生)；`innocence` (#2918，纯 -ence 抽象名词派生) |
| **decent** (#2920 → #2183) | `indecent` (#2921，规律 in- 否定前缀直接取反) |
| **percentage** (#2922 → #2184) | `percent` (#2923，同源基数表达，保留考研核心名词 percentage) |
