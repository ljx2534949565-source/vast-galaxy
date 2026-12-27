<template>
  <view class="safe-md">
    <template v-for="(block, bIdx) in blocks" :key="bIdx">
      <!-- 标题 -->
      <view
        v-if="block.kind === 'heading'"
        class="safe-md-h"
        :class="`is-h${block.level}`"
      >
        <template v-for="(seg, sIdx) in block.inlines" :key="sIdx">
          <br v-if="seg.kind === 'br'" />
          <text v-else-if="seg.kind === 'bold'" class="safe-md-bold">{{ seg.text }}</text>
          <text v-else-if="seg.kind === 'italic'" class="safe-md-italic">{{ seg.text }}</text>
          <text v-else-if="seg.kind === 'strike'" class="safe-md-strike">{{ seg.text }}</text>
          <text v-else-if="seg.kind === 'code'" class="safe-md-code">{{ seg.text }}</text>
          <span v-else-if="seg.kind === 'math'" class="safe-md-math-inline">
            <SafeMathInline :nodes="seg.nodes" />
          </span>
          <text v-else>{{ seg.text }}</text>
        </template>
      </view>

      <!-- 块级数学公式 -->
      <view v-else-if="block.kind === 'math_block'" class="safe-md-math-block" data-horizontal-scroll>
        <span class="safe-md-math-inner">
          <SafeMathInline :nodes="block.nodes" />
        </span>
      </view>

      <!-- 围栏代码块 -->
      <view v-else-if="block.kind === 'code'" class="safe-md-pre" data-horizontal-scroll>
        <text v-if="block.lang" class="safe-md-pre-lang">{{ block.lang }}</text>
        <text class="safe-md-pre-text">{{ block.text }}</text>
      </view>

      <!-- Markdown 表格（支持单元格 <br> 换行、加粗、行内公式） -->
      <view v-else-if="block.kind === 'table'" class="safe-md-table-wrap" data-horizontal-scroll>
        <view class="safe-md-table">
          <view class="safe-md-tr is-head">
            <view
              v-for="(cell, cIdx) in block.headers"
              :key="cIdx"
              class="safe-md-th"
              :class="`align-${cell.align}`"
            >
              <template v-for="(seg, sIdx) in cell.inlines" :key="sIdx">
                <br v-if="seg.kind === 'br'" />
                <text v-else-if="seg.kind === 'bold'" class="safe-md-bold">{{ seg.text }}</text>
                <text v-else-if="seg.kind === 'italic'" class="safe-md-italic">{{ seg.text }}</text>
                <text v-else-if="seg.kind === 'strike'" class="safe-md-strike">{{ seg.text }}</text>
                <text v-else-if="seg.kind === 'code'" class="safe-md-code">{{ seg.text }}</text>
                <span v-else-if="seg.kind === 'math'" class="safe-md-math-inline">
                  <SafeMathInline :nodes="seg.nodes" />
                </span>
                <text v-else>{{ seg.text }}</text>
              </template>
            </view>
          </view>
          <view
            v-for="(row, rIdx) in block.rows"
            :key="rIdx"
            class="safe-md-tr"
            :class="{ 'is-zebra': rIdx % 2 === 1 }"
          >
            <view
              v-for="(cell, cIdx) in row"
              :key="cIdx"
              class="safe-md-td"
              :class="`align-${cell.align}`"
            >
              <template v-for="(seg, sIdx) in cell.inlines" :key="sIdx">
                <br v-if="seg.kind === 'br'" />
                <text v-else-if="seg.kind === 'bold'" class="safe-md-bold">{{ seg.text }}</text>
                <text v-else-if="seg.kind === 'italic'" class="safe-md-italic">{{ seg.text }}</text>
                <text v-else-if="seg.kind === 'strike'" class="safe-md-strike">{{ seg.text }}</text>
                <text v-else-if="seg.kind === 'code'" class="safe-md-code">{{ seg.text }}</text>
                <span v-else-if="seg.kind === 'math'" class="safe-md-math-inline">
                  <SafeMathInline :nodes="seg.nodes" />
                </span>
                <text v-else>{{ seg.text }}</text>
              </template>
            </view>
          </view>
        </view>
      </view>

      <!-- 引用块 -->
      <view v-else-if="block.kind === 'blockquote'" class="safe-md-quote">
        <view v-for="(qLine, qIdx) in block.lines" :key="qIdx" class="safe-md-quote-line">
          <template v-for="(seg, sIdx) in qLine" :key="sIdx">
            <br v-if="seg.kind === 'br'" />
            <text v-else-if="seg.kind === 'bold'" class="safe-md-bold">{{ seg.text }}</text>
            <text v-else-if="seg.kind === 'italic'" class="safe-md-italic">{{ seg.text }}</text>
            <text v-else-if="seg.kind === 'strike'" class="safe-md-strike">{{ seg.text }}</text>
            <text v-else-if="seg.kind === 'code'" class="safe-md-code">{{ seg.text }}</text>
            <span v-else-if="seg.kind === 'math'" class="safe-md-math-inline">
              <SafeMathInline :nodes="seg.nodes" />
            </span>
            <text v-else>{{ seg.text }}</text>
          </template>
        </view>
      </view>

      <!-- 无序 / 有序列表 -->
      <view v-else-if="block.kind === 'ul' || block.kind === 'ol'" class="safe-md-list">
        <view
          v-for="(item, lIdx) in block.items"
          :key="lIdx"
          class="safe-md-li"
          :style="item.indent > 0 ? { paddingLeft: `${item.indent * 24}rpx` } : undefined"
        >
          <text class="safe-md-marker" :class="{ 'is-num': block.kind === 'ol' }">{{ item.marker }}</text>
          <view class="safe-md-li-body">
            <template v-for="(seg, sIdx) in item.inlines" :key="sIdx">
              <br v-if="seg.kind === 'br'" />
              <text v-else-if="seg.kind === 'bold'" class="safe-md-bold">{{ seg.text }}</text>
              <text v-else-if="seg.kind === 'italic'" class="safe-md-italic">{{ seg.text }}</text>
              <text v-else-if="seg.kind === 'strike'" class="safe-md-strike">{{ seg.text }}</text>
              <text v-else-if="seg.kind === 'code'" class="safe-md-code">{{ seg.text }}</text>
              <span v-else-if="seg.kind === 'math'" class="safe-md-math-inline">
                <SafeMathInline :nodes="seg.nodes" />
              </span>
              <text v-else>{{ seg.text }}</text>
            </template>
          </view>
        </view>
      </view>

      <!-- 分隔线 -->
      <view v-else-if="block.kind === 'hr'" class="safe-md-hr" />

      <!-- 段落 -->
      <view v-else class="safe-md-p">
        <template v-for="(seg, sIdx) in block.inlines" :key="sIdx">
          <br v-if="seg.kind === 'br'" />
          <text v-else-if="seg.kind === 'bold'" class="safe-md-bold">{{ seg.text }}</text>
          <text v-else-if="seg.kind === 'italic'" class="safe-md-italic">{{ seg.text }}</text>
          <text v-else-if="seg.kind === 'strike'" class="safe-md-strike">{{ seg.text }}</text>
          <text v-else-if="seg.kind === 'code'" class="safe-md-code">{{ seg.text }}</text>
          <span v-else-if="seg.kind === 'math'" class="safe-md-math-inline">
            <SafeMathInline :nodes="seg.nodes" />
          </span>
          <text v-else>{{ seg.text }}</text>
        </template>
      </view>
    </template>
  </view>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, type PropType, type VNode } from 'vue';
import { parseSafeMarkdown, type MathNode } from '@/utils/safeMarkdown';

const props = defineProps<{
  content: string;
}>();

const blocks = computed(() => parseSafeMarkdown(props.content));

function renderMathNode(node: MathNode, key: number): VNode {
  if (node.kind === 'text') {
    return h('span', { key, class: 'safe-md-m-txt' }, node.text);
  }
  if (node.kind === 'frac') {
    return h('span', { key, class: 'safe-md-m-frac' }, [
      h('span', { class: 'safe-md-m-num' }, node.num.map((n, i) => renderMathNode(n, i))),
      h('span', { class: 'safe-md-m-den' }, node.den.map((n, i) => renderMathNode(n, i)))
    ]);
  }
  if (node.kind === 'sqrt') {
    return h('span', { key, class: 'safe-md-m-sqrt' }, [
      node.index ? h('span', { class: 'safe-md-m-root-idx' }, node.index.map((n, i) => renderMathNode(n, i))) : null,
      h('span', { class: 'safe-md-m-rad' }, '√'),
      h('span', { class: 'safe-md-m-radicand' }, node.inner.map((n, i) => renderMathNode(n, i)))
    ]);
  }
  if (node.kind === 'sup') {
    return h('span', { key, class: 'safe-md-m-script' }, [
      ...node.base.map((n, i) => renderMathNode(n, i)),
      h('sup', { class: 'safe-md-m-sup' }, node.exp.map((n, i) => renderMathNode(n, i)))
    ]);
  }
  if (node.kind === 'sub') {
    return h('span', { key, class: 'safe-md-m-script' }, [
      ...node.base.map((n, i) => renderMathNode(n, i)),
      h('sub', { class: 'safe-md-m-sub' }, node.sub.map((n, i) => renderMathNode(n, i)))
    ]);
  }
  if (node.kind === 'subsup') {
    return h('span', { key, class: 'safe-md-m-script' }, [
      ...node.base.map((n, i) => renderMathNode(n, i)),
      h('span', { class: 'safe-md-m-subsup' }, [
        h('sup', { class: 'safe-md-m-sup-sm' }, node.exp.map((n, i) => renderMathNode(n, i))),
        h('sub', { class: 'safe-md-m-sub-sm' }, node.sub.map((n, i) => renderMathNode(n, i)))
      ])
    ]);
  }
  if (node.kind === 'overline') {
    return h('span', { key, class: 'safe-md-m-over' }, node.inner.map((n, i) => renderMathNode(n, i)));
  }
  if (node.kind === 'hat') {
    return h('span', { key, class: 'safe-md-m-accent' }, [
      h('span', { class: 'safe-md-m-accent-mark' }, 'ˆ'),
      h('span', null, node.inner.map((n, i) => renderMathNode(n, i)))
    ]);
  }
  if (node.kind === 'vec') {
    return h('span', { key, class: 'safe-md-m-accent' }, [
      h('span', { class: 'safe-md-m-accent-mark' }, '→'),
      h('span', null, node.inner.map((n, i) => renderMathNode(n, i)))
    ]);
  }
  return h('span', { key, class: 'safe-md-m-bold' }, node.inner.map((n, i) => renderMathNode(n, i)));
}

const SafeMathInline = defineComponent({
  name: 'SafeMathInline',
  props: {
    nodes: {
      type: Array as PropType<MathNode[]>,
      required: true
    }
  },
  setup(mathProps) {
    return () => h('span', { class: 'safe-md-m-seq' }, mathProps.nodes.map((n, i) => renderMathNode(n, i)));
  }
});
</script>

<style>
.safe-md {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  font-size: 25rpx;
  line-height: 1.62;
  color: inherit;
  word-break: break-word;
}
.safe-md-p {
  line-height: 1.62;
}
.safe-md-h {
  margin-top: 8rpx;
  font-weight: 800;
  line-height: 1.4;
}
.safe-md-h.is-h1 { font-size: 31rpx; }
.safe-md-h.is-h2 { font-size: 28rpx; }
.safe-md-h.is-h3 { font-size: 26rpx; }
.safe-md-h.is-h4 { font-size: 25rpx; opacity: 0.92; }
.safe-md-bold { font-weight: 780; }
.safe-md-italic { font-style: italic; }
.safe-md-strike { text-decoration: line-through; opacity: 0.72; }
.safe-md-code {
  padding: 1rpx 8rpx;
  margin: 0 2rpx;
  border-radius: 6rpx;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 22rpx;
}
.safe-md-pre {
  margin: 6rpx 0;
  padding: 14rpx 16rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: rgba(15, 23, 42, 0.06);
  overflow-x: auto;
  overscroll-behavior-x: contain;
  -webkit-overflow-scrolling: touch;
}
.safe-md-pre-lang {
  display: block;
  margin-bottom: 6rpx;
  font-size: 18rpx;
  font-weight: 700;
  opacity: 0.65;
  text-transform: uppercase;
}
.safe-md-pre-text {
  display: block;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 21rpx;
  line-height: 1.5;
  white-space: pre;
}
.safe-md-quote {
  margin: 4rpx 0;
  padding: 8rpx 16rpx;
  border-left: 5rpx solid rgba(var(--accent-rgb), 0.72);
  border-radius: 0 12rpx 12rpx 0;
  background: rgba(var(--accent-rgb), 0.07);
  color: var(--text-secondary);
}
.safe-md-quote-line {
  line-height: 1.58;
}
.safe-md-list {
  display: flex;
  flex-direction: column;
  gap: 5rpx;
  margin: 2rpx 0;
}
.safe-md-li {
  display: flex;
  align-items: flex-start;
  gap: 10rpx;
}
.safe-md-marker {
  flex: 0 0 auto;
  min-width: 22rpx;
  font-weight: 800;
  color: var(--accent-ink);
  text-align: center;
}
.safe-md-marker.is-num {
  min-width: 30rpx;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.safe-md-li-body {
  flex: 1;
  min-width: 0;
  line-height: 1.58;
}
.safe-md-hr {
  height: 1rpx;
  margin: 8rpx 0;
  background: var(--line);
}
/* 表格：独立横向滚动，防带偏整页横滑 */
.safe-md-table-wrap {
  width: 100%;
  max-width: 100%;
  margin: 6rpx 0;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  -webkit-overflow-scrolling: touch;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: rgba(255, 255, 255, 0.38);
}
.safe-md-table {
  display: table;
  width: 100%;
  min-width: max-content;
  border-collapse: collapse;
}
.safe-md-tr {
  display: table-row;
}
.safe-md-tr.is-head {
  background: rgba(var(--accent-rgb), 0.14);
}
.safe-md-tr.is-zebra {
  background: rgba(var(--accent-rgb), 0.04);
}
.safe-md-th,
.safe-md-td {
  display: table-cell;
  padding: 10rpx 14rpx;
  border-right: 1rpx solid var(--line);
  border-bottom: 1rpx solid var(--line);
  font-size: 22rpx;
  line-height: 1.5;
  vertical-align: top;
  max-width: 420rpx;
  word-break: break-word;
}
.safe-md-th:last-child,
.safe-md-td:last-child {
  border-right: 0;
}
.safe-md-tr:last-child .safe-md-td {
  border-bottom: 0;
}
.safe-md-th {
  font-weight: 780;
  color: var(--accent-ink);
  white-space: nowrap;
}
.safe-md-th.align-center, .safe-md-td.align-center { text-align: center; }
.safe-md-th.align-right, .safe-md-td.align-right { text-align: right; }

/* 数学公式 */
.safe-md-math-block {
  margin: 6rpx 0;
  padding: 14rpx 18rpx;
  border-radius: 14rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.18);
  background: rgba(var(--accent-rgb), 0.06);
  overflow-x: auto;
  overscroll-behavior-x: contain;
  text-align: center;
}
.safe-md-math-inline,
.safe-md-math-inner {
  font-family: Georgia, "Times New Roman", "Cambria Math", serif;
  color: var(--text);
}
.safe-md-math-inline {
  padding: 0 3rpx;
}
.safe-md-m-seq {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 1px;
  vertical-align: middle;
}
.safe-md-m-frac {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  vertical-align: middle;
  margin: 0 3px;
  line-height: 1.1;
  font-size: 0.88em;
}
.safe-md-m-num {
  padding: 0 3px 1px;
  border-bottom: 1px solid currentColor;
}
.safe-md-m-den {
  padding: 1px 3px 0;
}
.safe-md-m-sqrt {
  display: inline-flex;
  align-items: stretch;
  vertical-align: middle;
  margin: 0 1px;
}
.safe-md-m-root-idx {
  font-size: 0.65em;
  line-height: 1;
  align-self: flex-start;
  margin-right: -1px;
}
.safe-md-m-rad {
  font-size: 1.08em;
  line-height: 1;
}
.safe-md-m-radicand {
  border-top: 1px solid currentColor;
  padding: 0 2px;
  line-height: 1.18;
}
.safe-md-m-script {
  display: inline-flex;
  align-items: baseline;
}
.safe-md-m-sup {
  font-size: 0.72em;
  vertical-align: super;
  line-height: 0;
  margin-left: 1px;
}
.safe-md-m-sub {
  font-size: 0.72em;
  vertical-align: sub;
  line-height: 0;
  margin-left: 1px;
}
.safe-md-m-subsup {
  display: inline-flex;
  flex-direction: column;
  line-height: 0.95;
  margin-left: 1px;
  vertical-align: middle;
}
.safe-md-m-sup-sm,
.safe-md-m-sub-sm {
  font-size: 0.64em;
  vertical-align: baseline;
}
.safe-md-m-over {
  border-top: 1px solid currentColor;
  padding-top: 1px;
}
.safe-md-m-accent {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  line-height: 1;
  vertical-align: middle;
}
.safe-md-m-accent-mark {
  font-size: 0.68em;
  line-height: 0.7;
}
.safe-md-m-bold {
  font-weight: 800;
}

html[data-theme="dark"] .safe-md-pre,
html.has-photo.photo-dark .safe-md-pre {
  background: rgba(15, 23, 42, 0.56);
}
html[data-theme="dark"] .safe-md-table-wrap,
html.has-photo.photo-dark .safe-md-table-wrap {
  background: rgba(15, 23, 42, 0.42);
}
html[data-theme="dark"] .safe-md-tr.is-head,
html.has-photo.photo-dark .safe-md-tr.is-head {
  background: rgba(var(--accent-rgb), 0.24);
}
html[data-theme="dark"] .safe-md-math-block,
html.has-photo.photo-dark .safe-md-math-block {
  background: rgba(var(--accent-rgb), 0.14);
}
</style>
