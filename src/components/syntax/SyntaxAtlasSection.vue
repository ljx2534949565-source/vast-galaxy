<template>
  <view class="atlas-section">
    <view class="atlas-intro glass-card">
      <view class="atlas-intro-title">考研英语二 · 4 大高频句法骨架</view>
      <view class="atlas-intro-sub">不啃厚教材，先背口诀认结构，点开任意骨架看高亮例句与顺译套路。</view>
    </view>

    <view class="atlas-list">
      <view
        v-for="card in SYNTAX_BLUEPRINTS"
        :key="card.id"
        class="atlas-card glass-card"
        :class="{ 'is-open': expandedId === card.id }"
      >
        <view
          class="atlas-head"
          role="button"
          :aria-expanded="expandedId === card.id"
          @click="toggleCard(card.id)"
        >
          <view class="atlas-order serif" :style="{ color: card.accentColor, background: card.accentSoft }">
            {{ card.order }}
          </view>
          <view class="atlas-head-copy">
            <view class="atlas-title">{{ card.title }}</view>
            <view class="atlas-subtitle">{{ card.subtitle }}</view>
          </view>
          <view class="atlas-chevron" :class="{ 'is-open': expandedId === card.id }" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </view>
        </view>

        <view v-if="expandedId === card.id" class="atlas-body">
          <!-- 极简识别口诀 -->
          <view class="atlas-mnemonic" :style="{ borderColor: card.accentColor, background: card.accentSoft }">
            <text class="atlas-mnemonic-badge" :style="{ background: card.accentColor }">速记口诀</text>
            <text class="atlas-mnemonic-text">{{ card.mnemonic }}</text>
          </view>

          <!-- 考场识别清单 -->
          <view class="atlas-sub-block">
            <view class="atlas-sub-label">考场一眼识别</view>
            <view v-for="(tip, idx) in card.checklist" :key="idx" class="atlas-bullet">
              <text class="atlas-bullet-dot" :style="{ background: card.accentColor }" />
              <text class="atlas-bullet-text">{{ tip }}</text>
            </view>
          </view>

          <!-- 英语二风格高亮标注例句 -->
          <view class="atlas-sub-block">
            <view class="atlas-sub-label">英语二真考风格例句</view>
            <view v-for="(ex, eIdx) in card.examples" :key="eIdx" class="atlas-example">
              <view class="atlas-example-en serif">
                <template v-for="(span, sIdx) in ex.spans" :key="sIdx">
                  <text
                    class="atlas-span"
                    :class="span.role ? `is-role-${span.role}` : ''"
                  >{{ span.text }}</text>
                  <text
                    v-if="span.tag"
                    class="atlas-span-tag"
                    :class="span.role ? `is-role-${span.role}` : ''"
                  >{{ span.tag }}</text>
                </template>
              </view>
              <view class="atlas-example-trunk">
                <text class="atlas-mini-tag">主干</text>
                <text class="atlas-example-trunk-text serif">{{ ex.trunk }}</text>
              </view>
              <view class="atlas-example-zh">{{ ex.translation }}</view>
            </view>
          </view>

          <!-- 顺译技巧 -->
          <view class="atlas-sub-block">
            <view class="atlas-sub-label">翻译顺译要点</view>
            <view v-for="(tip, tIdx) in card.translationTips" :key="tIdx" class="atlas-bullet">
              <text class="atlas-bullet-dot is-tip" />
              <text class="atlas-bullet-text">{{ tip }}</text>
            </view>
          </view>

          <button class="atlas-practice-btn" @click.stop="emit('practice-tag', card.id)">
            <text>去专题库实操「{{ card.title }}」真题句</text>
            <text class="atlas-practice-arrow">›</text>
          </button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { SYNTAX_BLUEPRINTS } from '@/data/syntaxBlueprints';
import { useSettingsStore } from '@/stores/settings';
import { playTapFeedback } from '@/utils/feedback';
import type { SyntaxGrammarTag } from '@/utils/syntaxLab';

const emit = defineEmits<{
  'practice-tag': [tag: SyntaxGrammarTag];
}>();

const settings = useSettingsStore();
const expandedId = ref<SyntaxGrammarTag | null>('core_trunk');

function toggleCard(id: SyntaxGrammarTag) {
  expandedId.value = expandedId.value === id ? null : id;
  if (settings.haptic) void playTapFeedback();
}
</script>

<style scoped>
.atlas-section { display: flex; flex-direction: column; gap: 18rpx; }
.atlas-intro { padding: 24rpx 26rpx; }
.atlas-intro-title { font-size: 30rpx; font-weight: 760; color: var(--text); }
.atlas-intro-sub { margin-top: 8rpx; font-size: 22rpx; line-height: 1.5; color: var(--text-secondary); }

.atlas-list { display: flex; flex-direction: column; gap: 16rpx; }
.atlas-card { padding: 22rpx 24rpx; }
.atlas-head {
  display: flex;
  align-items: center;
  gap: 16rpx;
  cursor: pointer;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
  -webkit-tap-highlight-color: transparent;
}
.atlas-head:active { transform: scale(.985); opacity: .88; }
.atlas-order {
  flex: 0 0 auto;
  width: 66rpx;
  height: 66rpx;
  border-radius: 18rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28rpx;
  font-weight: 800;
}
.atlas-head-copy { flex: 1; min-width: 0; }
.atlas-title { font-size: 29rpx; font-weight: 760; color: var(--text); }
.atlas-subtitle { margin-top: 5rpx; font-size: 21rpx; color: var(--text-secondary); line-height: 1.35; }
.atlas-chevron {
  flex: 0 0 auto;
  width: 44rpx;
  height: 44rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
}
.atlas-chevron.is-open { transform: rotate(180deg); }

.atlas-body {
  margin-top: 20rpx;
  padding-top: 18rpx;
  border-top: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 18rpx;
}
.atlas-mnemonic {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  padding: 16rpx 18rpx;
  border-radius: 18rpx;
  border: 1rpx solid transparent;
}
.atlas-mnemonic-badge {
  align-self: flex-start;
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  color: #ffffff;
  font-size: 18rpx;
  font-weight: 760;
}
.atlas-mnemonic-text {
  font-size: 24rpx;
  font-weight: 700;
  color: var(--text);
  line-height: 1.5;
}

.atlas-sub-block { display: flex; flex-direction: column; gap: 10rpx; }
.atlas-sub-label {
  font-size: 21rpx;
  font-weight: 750;
  letter-spacing: 1rpx;
  color: var(--text-secondary);
}
.atlas-bullet { display: flex; align-items: flex-start; gap: 12rpx; }
.atlas-bullet-dot {
  flex: 0 0 auto;
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  margin-top: 12rpx;
}
.atlas-bullet-dot.is-tip { background: var(--accent); }
.atlas-bullet-text { flex: 1; font-size: 23rpx; line-height: 1.55; color: var(--text); }

.atlas-example {
  padding: 16rpx 18rpx;
  border-radius: 18rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.atlas-example-en { font-size: 25rpx; line-height: 1.75; color: var(--text); }
.atlas-span { border-radius: 8rpx; padding: 1rpx 4rpx; }
.atlas-span.is-role-subject { background: rgba(37, 99, 235, 0.14); color: #1d4ed8; }
.atlas-span.is-role-predicate { background: rgba(5, 150, 105, 0.16); color: #047857; font-weight: 700; }
.atlas-span.is-role-object { background: rgba(124, 58, 237, 0.13); color: #6d28d9; }
.atlas-span.is-role-attributive { background: rgba(217, 119, 6, 0.14); color: #b45309; }
.atlas-span.is-role-adverbial { background: rgba(8, 145, 178, 0.14); color: #0e7490; }
.atlas-span.is-role-appositive { background: rgba(219, 39, 119, 0.14); color: #be185d; }
.atlas-span.is-role-non_finite { background: rgba(234, 88, 12, 0.14); color: #c2410c; }

.atlas-span-tag {
  display: inline-block;
  margin: 0 6rpx 0 2rpx;
  padding: 1rpx 8rpx;
  border-radius: 999rpx;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
  font-size: 17rpx;
  font-weight: 720;
  vertical-align: middle;
  background: rgba(100, 116, 139, 0.14);
  color: var(--text-secondary);
}
.atlas-span-tag.is-role-subject { background: rgba(37, 99, 235, 0.16); color: #1d4ed8; }
.atlas-span-tag.is-role-predicate { background: rgba(5, 150, 105, 0.18); color: #047857; }
.atlas-span-tag.is-role-object { background: rgba(124, 58, 237, 0.15); color: #6d28d9; }
.atlas-span-tag.is-role-attributive { background: rgba(217, 119, 6, 0.16); color: #b45309; }
.atlas-span-tag.is-role-adverbial { background: rgba(8, 145, 178, 0.16); color: #0e7490; }
.atlas-span-tag.is-role-appositive { background: rgba(219, 39, 119, 0.16); color: #be185d; }
.atlas-span-tag.is-role-non_finite { background: rgba(234, 88, 12, 0.16); color: #c2410c; }

.atlas-example-trunk { display: flex; align-items: baseline; gap: 10rpx; flex-wrap: wrap; }
.atlas-mini-tag {
  flex: 0 0 auto;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.15);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 740;
}
.atlas-example-trunk-text { font-size: 22rpx; font-weight: 650; color: var(--text); line-height: 1.45; }
.atlas-example-zh { font-size: 22rpx; line-height: 1.55; color: var(--text-secondary); }

.atlas-practice-btn {
  width: 100%;
  margin: 4rpx 0 0;
  padding: 18rpx 22rpx;
  border-radius: 18rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.34);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.16), rgba(var(--accent-2-rgb), 0.10));
  color: var(--accent-ink);
  font-size: 23rpx;
  font-weight: 730;
  display: flex;
  align-items: center;
  justify-content: space-between;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.atlas-practice-btn::after { border: 0; }
.atlas-practice-btn:active { transform: scale(.97); opacity: .88; }
.atlas-practice-arrow { font-size: 32rpx; line-height: 1; }
</style>

<style>
html[data-theme="dark"] .syntax-panel .atlas-span.is-role-subject,
html.has-photo.photo-dark .syntax-panel .atlas-span.is-role-subject,
html[data-theme="dark"] .syntax-panel .atlas-span-tag.is-role-subject,
html.has-photo.photo-dark .syntax-panel .atlas-span-tag.is-role-subject { color: #93c5fd; background: rgba(59, 130, 246, 0.24); }

html[data-theme="dark"] .syntax-panel .atlas-span.is-role-predicate,
html.has-photo.photo-dark .syntax-panel .atlas-span.is-role-predicate,
html[data-theme="dark"] .syntax-panel .atlas-span-tag.is-role-predicate,
html.has-photo.photo-dark .syntax-panel .atlas-span-tag.is-role-predicate { color: #6ee7b7; background: rgba(16, 185, 129, 0.26); }

html[data-theme="dark"] .syntax-panel .atlas-span.is-role-object,
html.has-photo.photo-dark .syntax-panel .atlas-span.is-role-object,
html[data-theme="dark"] .syntax-panel .atlas-span-tag.is-role-object,
html.has-photo.photo-dark .syntax-panel .atlas-span-tag.is-role-object { color: #d8b4fe; background: rgba(168, 85, 247, 0.24); }

html[data-theme="dark"] .syntax-panel .atlas-span.is-role-attributive,
html.has-photo.photo-dark .syntax-panel .atlas-span.is-role-attributive,
html[data-theme="dark"] .syntax-panel .atlas-span-tag.is-role-attributive,
html.has-photo.photo-dark .syntax-panel .atlas-span-tag.is-role-attributive { color: #fcd34d; background: rgba(245, 158, 11, 0.24); }

html[data-theme="dark"] .syntax-panel .atlas-span.is-role-adverbial,
html.has-photo.photo-dark .syntax-panel .atlas-span.is-role-adverbial,
html[data-theme="dark"] .syntax-panel .atlas-span-tag.is-role-adverbial,
html.has-photo.photo-dark .syntax-panel .atlas-span-tag.is-role-adverbial { color: #67e8f9; background: rgba(6, 182, 212, 0.24); }

html[data-theme="dark"] .syntax-panel .atlas-span.is-role-appositive,
html.has-photo.photo-dark .syntax-panel .atlas-span.is-role-appositive,
html[data-theme="dark"] .syntax-panel .atlas-span-tag.is-role-appositive,
html.has-photo.photo-dark .syntax-panel .atlas-span-tag.is-role-appositive { color: #f9a8d4; background: rgba(236, 72, 153, 0.24); }

html[data-theme="dark"] .syntax-panel .atlas-span.is-role-non_finite,
html.has-photo.photo-dark .syntax-panel .atlas-span.is-role-non_finite,
html[data-theme="dark"] .syntax-panel .atlas-span-tag.is-role-non_finite,
html.has-photo.photo-dark .syntax-panel .atlas-span-tag.is-role-non_finite { color: #fdba74; background: rgba(249, 115, 22, 0.24); }

html.glass-off .syntax-panel .atlas-card,
html.glass-off .syntax-panel .atlas-intro { background: var(--surface-strong); }
</style>
