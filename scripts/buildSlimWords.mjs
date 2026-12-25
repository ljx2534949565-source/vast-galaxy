#!/usr/bin/env node

/**
 * 词库瘦身构建脚本（ESM）
 *
 * 用法：
 *   node scripts/buildSlimWords.mjs           完整构建（校验 + 写入分片/映射/报告 + 合并生成 wordsData.js）
 *   node scripts/buildSlimWords.mjs --apply   同上
 *   node scripts/buildSlimWords.mjs --check   仅校验与模拟计算，不写任何文件
 *   node scripts/buildSlimWords.mjs --help    显示帮助
 */

import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { main as expandWordsMain } from './expandWords.mjs';

const scriptPath = fileURLToPath(import.meta.url);
const rootDir = path.resolve(path.dirname(scriptPath), '..');
const wordsDataPath = path.join(rootDir, 'src', 'data', 'wordsData.js');
const rulesDir = path.join(rootDir, 'scripts', 'slim-rules');
const fragmentsDir = path.join(rootDir, 'src', 'data', 'words');
const idMapPath = path.join(rootDir, 'src', 'data', 'wordIdMapV1ToV2.ts');
const reportPath = path.join(rootDir, 'docs', 'word-slim-report.md');

const EXPECTED_V1_COUNT = 2931;
const UNIT_COUNT = 10;
const LESSONS_PER_UNIT = 4;
const TOTAL_LESSONS = UNIT_COUNT * LESSONS_PER_UNIT;
const MAX_MEANING_LENGTH = 24;
const CHUNK_SIZE = 500;
const REBALANCE_SPREAD_THRESHOLD = 18;
const REBALANCE_MIN_LESSON_WORDS = 25;

const usage = `用法：node scripts/buildSlimWords.mjs [--check | --apply]

无参数   校验规则并执行完整构建（同 --apply）。
--apply  生成分片、ID 映射表、瘦身报告，并调用 expandWords.mjs --merge 生成 wordsData.js。
--check  仅校验与打印汇总，不写入任何文件。
--help   显示本帮助。`;

function charLength(text) {
  return Array.from(text).length;
}

function unitFileName(unit, ext) {
  return `unit${String(unit).padStart(2, '0')}.${ext}`;
}

function isWordsDataModified() {
  try {
    execFileSync('git', ['diff', '--quiet', 'HEAD', '--', 'src/data/wordsData.js'], {
      cwd: rootDir,
      stdio: 'ignore'
    });
    return false;
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && error.status === 1) {
      return true;
    }
    return false;
  }
}

async function readBaselineSource() {
  try {
    const headSource = execFileSync('git', ['show', 'HEAD:src/data/wordsData.js'], {
      cwd: rootDir,
      encoding: 'utf8',
      maxBuffer: 20 * 1024 * 1024
    });
    return { source: headSource, origin: 'git show HEAD:src/data/wordsData.js' };
  } catch (gitError) {
    if (isWordsDataModified()) {
      throw new Error(`当前 src/data/wordsData.js 已变更，但无法读取 git HEAD 基线：${gitError.message}`);
    }
    const source = await readFile(wordsDataPath, 'utf8');
    return { source, origin: 'src/data/wordsData.js' };
  }
}

async function loadBaselineWords() {
  const { source, origin } = await readBaselineSource();
  const encoded = Buffer.from(source, 'utf8').toString('base64');
  const mod = await import(`data:text/javascript;base64,${encoded}`);
  const list = Array.isArray(mod.words) ? mod.words : mod.default;
  if (!Array.isArray(list)) {
    throw new Error(`无法从 ${origin} 解析 words 数组。`);
  }
  if (list.length !== EXPECTED_V1_COUNT) {
    throw new Error(`基线词数断言失败：期望 ${EXPECTED_V1_COUNT} 词，实际从 ${origin} 读取到 ${list.length} 词。`);
  }
  for (let i = 0; i < list.length; i += 1) {
    const entry = list[i];
    if (!entry || entry.id !== i + 1) {
      throw new Error(`基线词表第 ${i + 1} 条 id 不连续：实际为 ${entry?.id}。`);
    }
  }
  return { words: list.map((item) => ({ ...item })), origin };
}

async function loadAndValidateRules(baseline) {
  const byId = new Map(baseline.map((entry) => [entry.id, entry]));
  const errors = [];
  const rules = [];
  const deletedMap = new Map(); // oldId -> { targetOldId, word, targetWord, reason, unit }
  const tweakMap = new Map(); // oldId -> { oldId, word, meaning, reason, unit }

  for (let unit = 1; unit <= UNIT_COUNT; unit += 1) {
    const fileName = unitFileName(unit, 'json');
    const filePath = path.join(rulesDir, fileName);
    let raw;
    try {
      raw = await readFile(filePath, 'utf8');
    } catch {
      errors.push(`缺少规则文件：scripts/slim-rules/${fileName}`);
      continue;
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      errors.push(`${fileName} JSON 解析失败：${error.message}`);
      continue;
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      errors.push(`${fileName} 根节点必须是 JSON 对象。`);
      continue;
    }
    if (parsed.unit !== unit) {
      errors.push(`${fileName} 的 unit 字段应为 ${unit}，实际为 ${parsed.unit}。`);
    }
    if (!Array.isArray(parsed.merges)) {
      errors.push(`${fileName} 缺少合法的 merges 数组。`);
      continue;
    }
    const meaningTweaks = parsed.meaningTweaks === undefined ? [] : parsed.meaningTweaks;
    if (!Array.isArray(meaningTweaks)) {
      errors.push(`${fileName} 的 meaningTweaks 必须是数组。`);
      continue;
    }

    const unitDeleted = new Set();
    for (let i = 0; i < parsed.merges.length; i += 1) {
      const m = parsed.merges[i];
      const ctx = `${fileName} merges[${i}]`;
      if (!m || typeof m !== 'object' || Array.isArray(m)) {
        errors.push(`${ctx} 必须是对象。`);
        continue;
      }
      if (!Number.isInteger(m.oldId) || !Number.isInteger(m.targetOldId)) {
        errors.push(`${ctx} 的 oldId/targetOldId 必须是整数。`);
        continue;
      }
      if (m.oldId === m.targetOldId) {
        errors.push(`${ctx} 禁止自合并：${m.oldId} (${m.word})。`);
        continue;
      }
      const oldEntry = byId.get(m.oldId);
      const targetEntry = byId.get(m.targetOldId);
      if (!oldEntry) {
        errors.push(`${ctx} oldId=${m.oldId} 不在基线词表中。`);
        continue;
      }
      if (!targetEntry) {
        errors.push(`${ctx} targetOldId=${m.targetOldId} 不在基线词表中。`);
        continue;
      }
      if (oldEntry.unit !== unit) {
        errors.push(`${ctx} oldId=${m.oldId} (${oldEntry.word}) 属于 Unit ${oldEntry.unit}，不在 Unit ${unit}。`);
      }
      if (targetEntry.unit !== unit) {
        errors.push(`${ctx} targetOldId=${m.targetOldId} (${targetEntry.word}) 属于 Unit ${targetEntry.unit}，不在 Unit ${unit}。`);
      }
      if (oldEntry.word !== m.word) {
        errors.push(`${ctx} oldId=${m.oldId} 词形不匹配：规则为 "${m.word}"，原表为 "${oldEntry.word}"。`);
      }
      if (targetEntry.word !== m.targetWord) {
        errors.push(`${ctx} targetOldId=${m.targetOldId} 词形不匹配：规则为 "${m.targetWord}"，原表为 "${targetEntry.word}"。`);
      }
      if (unitDeleted.has(m.oldId) || deletedMap.has(m.oldId)) {
        errors.push(`${ctx} 重复的 oldId=${m.oldId} (${m.word})。`);
        continue;
      }
      const reason = typeof m.reason === 'string' ? m.reason.trim() : '';
      if (!reason) {
        errors.push(`${ctx} oldId=${m.oldId} (${m.word}) 缺少 reason。`);
      }

      unitDeleted.add(m.oldId);
      deletedMap.set(m.oldId, {
        oldId: m.oldId,
        word: m.word,
        targetOldId: m.targetOldId,
        targetWord: m.targetWord,
        reason,
        unit
      });
    }

    // 检查链式合并
    for (const m of parsed.merges) {
      if (m && Number.isInteger(m.targetOldId) && unitDeleted.has(m.targetOldId)) {
        errors.push(`${fileName} 存在链式合并：oldId=${m.oldId} (${m.word}) -> targetOldId=${m.targetOldId} (${m.targetWord})，后者已被删除。`);
      }
    }

    // 检查 meaningTweaks
    const unitTweaks = new Set();
    for (let i = 0; i < meaningTweaks.length; i += 1) {
      const t = meaningTweaks[i];
      const ctx = `${fileName} meaningTweaks[${i}]`;
      if (!t || typeof t !== 'object' || Array.isArray(t)) {
        errors.push(`${ctx} 必须是对象。`);
        continue;
      }
      if (!Number.isInteger(t.oldId)) {
        errors.push(`${ctx} 的 oldId 必须是整数。`);
        continue;
      }
      const entry = byId.get(t.oldId);
      if (!entry) {
        errors.push(`${ctx} oldId=${t.oldId} 不在基线词表中。`);
        continue;
      }
      if (entry.unit !== unit) {
        errors.push(`${ctx} oldId=${t.oldId} (${entry.word}) 属于 Unit ${entry.unit}，不在 Unit ${unit}。`);
      }
      if (entry.word !== t.word) {
        errors.push(`${ctx} oldId=${t.oldId} 词形不匹配：规则为 "${t.word}"，原表为 "${entry.word}"。`);
      }
      if (unitDeleted.has(t.oldId) || deletedMap.has(t.oldId)) {
        errors.push(`${ctx} 目标 oldId=${t.oldId} (${t.word}) 已被删除，不能微调释义。`);
      }
      if (unitTweaks.has(t.oldId) || tweakMap.has(t.oldId)) {
        errors.push(`${ctx} 重复的 meaningTweak oldId=${t.oldId} (${t.word})。`);
        continue;
      }
      const meaning = typeof t.meaning === 'string' ? t.meaning.trim() : '';
      if (!meaning) {
        errors.push(`${ctx} oldId=${t.oldId} (${t.word}) 的 meaning 不能为空。`);
      } else if (charLength(meaning) > MAX_MEANING_LENGTH) {
        errors.push(`${ctx} oldId=${t.oldId} (${t.word}) 的 meaning 长度 ${charLength(meaning)} 超过 ${MAX_MEANING_LENGTH} 字符。`);
      }
      const reason = typeof t.reason === 'string' ? t.reason.trim() : '';
      unitTweaks.add(t.oldId);
      tweakMap.set(t.oldId, {
        oldId: t.oldId,
        word: t.word,
        oldMeaning: entry.meaning,
        meaning,
        reason,
        unit
      });
    }

    rules.push({ unit, merges: parsed.merges, meaningTweaks });
  }

  // 全局二次确认无链式合并 & 40 课瘦身后均非空
  for (const [oldId, info] of deletedMap.entries()) {
    if (deletedMap.has(info.targetOldId)) {
      errors.push(`全局链式合并：oldId=${oldId} -> targetOldId=${info.targetOldId}。`);
    }
  }

  if (errors.length === 0) {
    const lessonCounts = new Array(TOTAL_LESSONS + 1).fill(0);
    for (const entry of baseline) {
      if (!deletedMap.has(entry.id)) lessonCounts[entry.lesson] += 1;
    }
    for (let lesson = 1; lesson <= TOTAL_LESSONS; lesson += 1) {
      if (lessonCounts[lesson] === 0) {
        errors.push(`瘦身后 Lesson ${lesson} 为空，请调整对应 Unit 规则。`);
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(`规则校验失败（${errors.length} 项）：\n- ${errors.join('\n- ')}`);
  }

  return { rules, deletedMap, tweakMap };
}

function lessonCountsOf(entries, unit) {
  const startLesson = (unit - 1) * LESSONS_PER_UNIT + 1;
  const counts = [0, 0, 0, 0];
  for (const entry of entries) {
    const offset = entry.lesson - startLesson;
    if (offset >= 0 && offset < LESSONS_PER_UNIT) counts[offset] += 1;
  }
  return counts;
}

function spreadOf(counts) {
  return Math.max(...counts) - Math.min(...counts);
}

function buildSlimData(baseline, deletedMap, tweakMap) {
  const unitStats = [];
  const keptWithOldId = [];

  for (let unit = 1; unit <= UNIT_COUNT; unit += 1) {
    const origUnitEntries = baseline.filter((entry) => entry.unit === unit);
    const beforeLessons = lessonCountsOf(origUnitEntries, unit);

    const keptUnit = origUnitEntries
      .filter((entry) => !deletedMap.has(entry.id))
      .map((entry) => {
        const tweak = tweakMap.get(entry.id);
        return {
          oldId: entry.id,
          id: 0,
          word: entry.word,
          phonetic: entry.phonetic,
          pos: entry.pos,
          meaning: tweak ? tweak.meaning : entry.meaning,
          unit: entry.unit,
          lesson: entry.lesson
        };
      });

    const rawAfterLessons = lessonCountsOf(keptUnit, unit);
    const rawSpread = spreadOf(rawAfterLessons);
    const rawMin = Math.min(...rawAfterLessons);
    const needsRebalance = rawSpread > REBALANCE_SPREAD_THRESHOLD || rawMin < REBALANCE_MIN_LESSON_WORDS;

    let finalLessons = rawAfterLessons;
    if (needsRebalance) {
      // 严格保持原顺序，均匀分配到本 Unit 的 4 个 Lesson（前 rem 课多 1 词）
      const startLesson = (unit - 1) * LESSONS_PER_UNIT + 1;
      const base = Math.floor(keptUnit.length / LESSONS_PER_UNIT);
      const rem = keptUnit.length % LESSONS_PER_UNIT;
      let cursor = 0;
      for (let i = 0; i < LESSONS_PER_UNIT; i += 1) {
        const size = base + (i < rem ? 1 : 0);
        for (let k = 0; k < size; k += 1) {
          keptUnit[cursor].lesson = startLesson + i;
          cursor += 1;
        }
      }
      finalLessons = lessonCountsOf(keptUnit, unit);
    }

    const deletedCount = origUnitEntries.length - keptUnit.length;
    unitStats.push({
      unit,
      beforeCount: origUnitEntries.length,
      afterCount: keptUnit.length,
      deletedCount,
      ratio: origUnitEntries.length > 0 ? (deletedCount / origUnitEntries.length) * 100 : 0,
      beforeLessons,
      rawAfterLessons,
      rawSpread,
      rawMin,
      rebalanced: needsRebalance,
      afterLessons: finalLessons,
      afterSpread: spreadOf(finalLessons)
    });

    keptWithOldId.push(...keptUnit);
  }

  // 按原顺序重排 id 为 1..N
  keptWithOldId.sort((a, b) => a.oldId - b.oldId);
  const oldToNew = new Map();
  const keptByOldId = new Map();
  for (let i = 0; i < keptWithOldId.length; i += 1) {
    const newId = i + 1;
    keptWithOldId[i].id = newId;
    oldToNew.set(keptWithOldId[i].oldId, newId);
    keptByOldId.set(keptWithOldId[i].oldId, keptWithOldId[i]);
  }

  // 被合并删除词映射到对应代表词的新 ID
  for (const [oldId, info] of deletedMap.entries()) {
    const targetNewId = oldToNew.get(info.targetOldId);
    if (!Number.isInteger(targetNewId) || targetNewId < 1) {
      throw new Error(`内部错误：无法解析被删词 oldId=${oldId} 的目标代表词 targetOldId=${info.targetOldId} 的新 ID。`);
    }
    oldToNew.set(oldId, targetNewId);
  }

  // 生成长度 2931 的 0-based 映射表
  const idMap = new Array(EXPECTED_V1_COUNT);
  for (let oldId = 1; oldId <= EXPECTED_V1_COUNT; oldId += 1) {
    const newId = oldToNew.get(oldId);
    if (!Number.isInteger(newId) || newId < 1 || newId > keptWithOldId.length) {
      throw new Error(`内部错误：oldId=${oldId} 映射值非法：${newId}。`);
    }
    idMap[oldId - 1] = newId;
  }

  // 二次断言：重排后所有 40 个 Lesson 均非空
  const finalLessonCounts = new Array(TOTAL_LESSONS + 1).fill(0);
  for (const entry of keptWithOldId) finalLessonCounts[entry.lesson] += 1;
  for (let lesson = 1; lesson <= TOTAL_LESSONS; lesson += 1) {
    if (finalLessonCounts[lesson] === 0) {
      throw new Error(`重排均衡后 Lesson ${lesson} 为空。`);
    }
  }

  return { keptWithOldId, keptByOldId, oldToNew, idMap, unitStats };
}

function serializeUnitFragment(unit, entries) {
  const lines = [
    `// Unit ${unit} 瘦身后词库分片（由 scripts/buildSlimWords.mjs 生成，勿手改）`,
    `// 共 ${entries.length} 词`,
    '',
    'export default ['
  ];
  entries.forEach((entry, index) => {
    const comma = index === entries.length - 1 ? '' : ',';
    lines.push(
      `  { id: ${entry.id}, word: ${JSON.stringify(entry.word)}, phonetic: ${JSON.stringify(entry.phonetic)}, ` +
        `pos: ${JSON.stringify(entry.pos)}, meaning: ${JSON.stringify(entry.meaning)}, unit: ${entry.unit}, lesson: ${entry.lesson} }${comma}`
    );
  });
  lines.push('];', '');
  return lines.join('\n');
}

function serializeIdMap(idMap, newCount) {
  const perLine = 20;
  const rows = [];
  for (let i = 0; i < idMap.length; i += perLine) {
    rows.push(`  ${idMap.slice(i, i + perLine).join(', ')}`);
  }
  return [
    '/**',
    ` * v1（原始 ${EXPECTED_V1_COUNT} 词）到 v2（瘦身后 ${newCount} 词）的单词 ID 映射表。`,
    ' * 由 scripts/buildSlimWords.mjs 自动生成，勿手改。',
    ' */',
    `export const V1_WORD_COUNT = ${EXPECTED_V1_COUNT};`,
    '',
    '/** 0-based 索引：WORD_ID_MAP_V1_TO_V2[oldId - 1] === newId */',
    'export const WORD_ID_MAP_V1_TO_V2: readonly number[] = [',
    rows.join(',\n'),
    '];',
    '',
    '/** 将 v1 的 wordId 映射为 v2 的 wordId；非法或越界 ID 返回 null。 */',
    'export function mapWordIdV1ToV2(oldId: number): number | null {',
    '  if (!Number.isInteger(oldId) || oldId < 1 || oldId > V1_WORD_COUNT) return null;',
    '  const mapped = WORD_ID_MAP_V1_TO_V2[oldId - 1];',
    '  return Number.isInteger(mapped) && mapped >= 1 ? mapped : null;',
    '}',
    ''
  ].join('\n');
}

function formatLessons(unit, counts) {
  const start = (unit - 1) * LESSONS_PER_UNIT + 1;
  return counts.map((count, i) => `L${start + i}:${count}`).join(' / ');
}

function buildReport({ origin, baselineCount, keptCount, unitStats, deletedMap, tweakMap, keptByOldId, oldToNew }) {
  const deletedTotal = baselineCount - keptCount;
  const slimPercent = ((deletedTotal / baselineCount) * 100).toFixed(2);
  const oldChunks = Math.ceil(baselineCount / CHUNK_SIZE);
  const newChunks = Math.ceil(keptCount / CHUNK_SIZE);
  const rebalancedUnits = unitStats.filter((stat) => stat.rebalanced).map((stat) => `Unit ${stat.unit}`);

  const lines = [
    '# 词库瘦身构建报告',
    '',
    `> 由 \`scripts/buildSlimWords.mjs\` 自动生成 · 基线来源：\`${origin}\``,
    '',
    '## 1. 全库总览',
    '',
    '| 指标 | 瘦身前 (v1) | 瘦身后 (v2) | 变化 |',
    '| --- | ---: | ---: | ---: |',
    `| 总词数 | ${baselineCount} | ${keptCount} | -${deletedTotal} |`,
    `| 瘦身比例 | — | — | ${slimPercent}% |`,
    `| Chunk 数（每 ${CHUNK_SIZE} 词） | ${oldChunks} | ${newChunks} | ${newChunks - oldChunks} |`,
    `| 释义微调条数 | — | ${tweakMap.size} | +${tweakMap.size} |`,
    `| 保序均衡重排 Unit | — | ${rebalancedUnits.length ? rebalancedUnits.join('、') : '无'} | — |`,
    '',
    '## 2. 各 Unit 瘦身与 Lesson 分布',
    '',
    `> 均衡策略：默认保留原 Lesson 归属；仅当某 Unit 内 4 个 Lesson 极差 \`max - min > ${REBALANCE_SPREAD_THRESHOLD}\` 或存在某 Lesson \`< ${REBALANCE_MIN_LESSON_WORDS}\` 词时，在严格保持原词顺序的前提下均匀重排到该 Unit 的 4 课（前 rem 课多 1 词）。`,
    '',
    '| Unit | 原词数 | 删词数 | 保留词 | 瘦身率 | 原 4 课分布 | 瘦身后 4 课分布 | 极差(前→后) | 保序重排 |',
    '| --- | ---: | ---: | ---: | ---: | --- | --- | --- | --- |'
  ];

  for (const stat of unitStats) {
    const lessonInfo = stat.rebalanced
      ? `${formatLessons(stat.unit, stat.afterLessons)}（重排前：${formatLessons(stat.unit, stat.rawAfterLessons)}）`
      : formatLessons(stat.unit, stat.afterLessons);
    lines.push(
      `| Unit ${stat.unit} | ${stat.beforeCount} | ${stat.deletedCount} | ${stat.afterCount} | ${stat.ratio.toFixed(1)}% | ` +
        `${formatLessons(stat.unit, stat.beforeLessons)} | ${lessonInfo} | ${stat.rawSpread} → ${stat.afterSpread} | ${stat.rebalanced ? '是（保序均衡）' : '否'} |`
    );
  }

  lines.push('', '## 3. 释义微调列表（meaningTweaks）', '');
  if (tweakMap.size === 0) {
    lines.push('无释义微调。');
  } else {
    lines.push('| Unit | oldId → newId | 单词 | 原释义 | 新释义 | 字数 | 原因 |');
    lines.push('| --- | --- | --- | --- | --- | ---: | --- |');
    const sortedTweaks = [...tweakMap.values()].sort((a, b) => a.oldId - b.oldId);
    for (const t of sortedTweaks) {
      const newId = oldToNew.get(t.oldId);
      lines.push(
        `| Unit ${t.unit} | ${t.oldId} → ${newId} | \`${t.word}\` | ${t.oldMeaning} | ${t.meaning} | ${charLength(t.meaning)} | ${t.reason || '—'} |`
      );
    }
  }

  lines.push('', '## 4. 合并对照表（按 Unit 分组：保留词 ← 被删词）', '');
  for (let unit = 1; unit <= UNIT_COUNT; unit += 1) {
    const unitMerges = [...deletedMap.values()].filter((m) => m.unit === unit);
    lines.push(`### Unit ${unit}（合并删除 ${unitMerges.length} 词）`, '');
    if (unitMerges.length === 0) {
      lines.push('本 Unit 无合并删除词条。', '');
      continue;
    }

    const grouped = new Map();
    for (const m of unitMerges) {
      if (!grouped.has(m.targetOldId)) grouped.set(m.targetOldId, []);
      grouped.get(m.targetOldId).push(m);
    }
    const targetIds = [...grouped.keys()].sort((a, b) => a - b);
    lines.push('| 保留词（oldId → newId） | 被删词（oldId，原因） |');
    lines.push('| --- | --- |');
    for (const targetOldId of targetIds) {
      const target = keptByOldId.get(targetOldId);
      const mergedList = grouped
        .get(targetOldId)
        .sort((a, b) => a.oldId - b.oldId)
        .map((m) => `\`${m.word}\` (#${m.oldId}，${m.reason})`)
        .join('；');
      lines.push(`| **${target.word}** (#${targetOldId} → #${target.id}) | ${mergedList} |`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export async function main(argv = process.argv.slice(2)) {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(usage);
    return;
  }
  const unknown = argv.filter((arg) => !['--check', '--apply'].includes(arg));
  if (unknown.length > 0) {
    throw new Error(`未知参数：${unknown.join('、')}\n${usage}`);
  }
  const isCheck = argv.includes('--check');
  const isApply = argv.includes('--apply') || !isCheck;

  const { words: baseline, origin } = await loadBaselineWords();
  console.log(`已加载基线词库：${baseline.length} 词（来源：${origin}）。`);

  const { deletedMap, tweakMap } = await loadAndValidateRules(baseline);
  const { keptWithOldId, keptByOldId, oldToNew, idMap, unitStats } = buildSlimData(baseline, deletedMap, tweakMap);

  const deletedCount = baseline.length - keptWithOldId.length;
  const slimPct = ((deletedCount / baseline.length) * 100).toFixed(2);
  const oldChunks = Math.ceil(baseline.length / CHUNK_SIZE);
  const newChunks = Math.ceil(keptWithOldId.length / CHUNK_SIZE);
  const rebalanced = unitStats.filter((s) => s.rebalanced).map((s) => `U${s.unit}`);

  console.log(`校验通过：${baseline.length} -> ${keptWithOldId.length} 词（删除 ${deletedCount} 词，瘦身 ${slimPct}%）。`);
  console.log(`Chunk 数：${oldChunks} -> ${newChunks}；释义微调：${tweakMap.size} 条；保序均衡重排：${rebalanced.length ? rebalanced.join(', ') : '无'}。`);
  console.log(
    `各 Unit：${unitStats.map((s) => `U${s.unit}:${s.beforeCount}->${s.afterCount}(-${s.deletedCount}${s.rebalanced ? ',重排' : ''})`).join(' ')}`
  );

  if (isCheck && !argv.includes('--apply')) {
    console.log('仅校验模式：未写入任何文件。');
    return;
  }

  if (!isApply) return;

  await mkdir(fragmentsDir, { recursive: true });
  await mkdir(path.dirname(reportPath), { recursive: true });

  for (let unit = 1; unit <= UNIT_COUNT; unit += 1) {
    const entries = keptWithOldId.filter((entry) => entry.unit === unit);
    const outPath = path.join(fragmentsDir, unitFileName(unit, 'js'));
    await writeFile(outPath, serializeUnitFragment(unit, entries), 'utf8');
  }
  console.log(`已生成 10 个分片：src/data/words/unit01.js … unit10.js。`);

  await writeFile(idMapPath, serializeIdMap(idMap, keptWithOldId.length), 'utf8');
  console.log(`已生成 ID 映射表：src/data/wordIdMapV1ToV2.ts（长度 ${idMap.length}）。`);

  const report = buildReport({
    origin,
    baselineCount: baseline.length,
    keptCount: keptWithOldId.length,
    unitStats,
    deletedMap,
    tweakMap,
    keptByOldId,
    oldToNew
  });
  await writeFile(reportPath, report, 'utf8');
  console.log(`已生成瘦身报告：docs/word-slim-report.md。`);

  console.log('调用 scripts/expandWords.mjs --merge 生成 src/data/wordsData.js ...');
  await expandWordsMain(['--merge']);

  console.log('执行合并后词库校验 ...');
  await expandWordsMain(['--check']);
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
  main().catch((error) => {
    console.error(`错误：${error.message}`);
    process.exitCode = 1;
  });
}
