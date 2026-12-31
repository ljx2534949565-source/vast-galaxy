<template>
  <view
    :key="`sl-options-${questionKey}`"
    ref="listRef"
    class="sl-opt-list"
    :class="{ 'is-locked': locked, 'is-shattering': shattering }"
  >
    <view
      v-for="(item, position) in items"
      :key="item.id"
      class="sl-opt-slot"
      :class="slotClass(item, position)"
      :style="slotStyle(position)"
    >
      <!-- 未裁切的柔和星环脉冲（纯 GPU scale + opacity，置于卡片外围） -->
      <view v-if="isCorrectBurst(item)" class="sl-opt-halo" aria-hidden="true" />
      <button
        class="sl-opt-card"
        :class="cardClass(item, position)"
        :aria-disabled="locked"
        :aria-hidden="isDistractorShatter(item) ? 'true' : undefined"
        @click="onPick(item, position)"
      >
        <!-- 卡片内高速掠过的纯 GPU 星光扫光（仅 translate3d + opacity） -->
        <view v-if="isCorrectBurst(item)" class="sl-opt-sweep" aria-hidden="true" />
        <text class="sl-opt-index">{{ letters[position] ?? '' }}</text>
        <text class="sl-opt-text">{{ item.text }}</text>
        <AppIcon
          v-if="locked && item.id === correctId"
          class="sl-opt-mark is-ok"
          name="check"
          :size="20"
        />
        <AppIcon
          v-else-if="locked && item.id === pickedId"
          class="sl-opt-mark is-err"
          name="close"
          :size="20"
        />
      </button>
    </view>
  </view>
</template>

<script setup lang="ts">
/**
 * 统一选择题选项列表组件（承载「星璃爆散」Layer 1 纯 GPU 物理迸散与正确项星光反馈）：
 * - 所有选项动效严格限定纯 GPU 合成属性 transform（translate3d / scale / rotate）与 opacity；
 * - 干扰项炸开时绝不改变 .sl-opt-slot 占位高度与列表 gap，杜绝页面回流跳动；
 * - 自带浅色、暗色、深壁纸、液态玻璃、关闭玻璃与宽屏/矮屏完整样式，0 样式断联。
 */
import { ref } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import {
  buildOptionBurstCssVars,
  type OptionBurstVector
} from '@/utils/starlightShatter';

export interface StarlightOptionItem {
  id: number;
  text: string;
}

const props = withDefaults(
  defineProps<{
    questionKey: number;
    items: ReadonlyArray<StarlightOptionItem>;
    letters?: ReadonlyArray<string>;
    locked: boolean;
    correctId: number | null;
    pickedId: number | null;
    shattering: boolean;
    burstVectors: ReadonlyArray<OptionBurstVector>;
    reducedMotion?: boolean;
    isEn?: boolean;
  }>(),
  {
    letters: () => ['A', 'B', 'C', 'D', 'E'],
    reducedMotion: false,
    isEn: false
  }
);

const emit = defineEmits<{
  select: [id: number, position: number];
}>();

const listRef = ref<unknown>(null);

function resolveListEl(): HTMLElement | null {
  const raw = listRef.value as { $el?: unknown } | HTMLElement | null;
  if (typeof HTMLElement !== 'undefined') {
    if (raw instanceof HTMLElement) return raw;
    if (raw && typeof raw === 'object' && '$el' in raw && raw.$el instanceof HTMLElement) {
      return raw.$el;
    }
  }
  return null;
}

function getOptionElements(): HTMLElement[] {
  const listEl = resolveListEl();
  if (!listEl) return [];
  return Array.from(listEl.querySelectorAll<HTMLElement>('.sl-opt-card'));
}

function isCorrectBurst(item: StarlightOptionItem): boolean {
  return props.locked && props.shattering && item.id === props.correctId;
}

function isDistractorShatter(item: StarlightOptionItem): boolean {
  return props.locked && props.shattering && item.id !== props.correctId;
}

function slotClass(item: StarlightOptionItem, _position: number) {
  return {
    'is-correct-burst': isCorrectBurst(item),
    'is-shatter': isDistractorShatter(item)
  };
}

function cardClass(item: StarlightOptionItem, _position: number) {
  const classes: Record<string, boolean> = {
    'is-en': props.isEn
  };
  if (!props.locked) return classes;

  if (item.id === props.correctId) {
    classes['is-correct'] = true;
    if (props.shattering) {
      classes['is-correct-burst'] = true;
    }
    return classes;
  }

  if (props.shattering) {
    classes['is-shatter'] = true;
    if (props.reducedMotion) {
      classes['is-reduced-shatter'] = true;
    }
    return classes;
  }

  if (item.id === props.pickedId) {
    classes['is-wrong'] = true;
    return classes;
  }

  classes['is-dim'] = true;
  return classes;
}

function slotStyle(position: number): Record<string, string> {
  const vec = props.shattering ? props.burstVectors[position] : undefined;
  return {
    '--fly-delay': `${90 + position * 55}ms`,
    ...buildOptionBurstCssVars(vec)
  };
}

function onPick(item: StarlightOptionItem, position: number) {
  if (props.locked) return;
  emit('select', item.id, position);
}

defineExpose({
  getOptionElements
});
</script>

<style scoped>
.sl-opt-list {
  display: flex;
  flex-direction: column;
  gap: 22rpx;
}

.sl-opt-list.is-locked .sl-opt-card {
  pointer-events: none;
}

/* 槽位容器严格保持固定流式高度与外围可见，确保星环脉冲不被裁切且炸开零回流 */
.sl-opt-slot {
  position: relative;
  overflow: visible;
  width: 100%;
}

.sl-opt-slot.is-correct-burst {
  z-index: 3;
}

.sl-opt-slot.is-shatter {
  z-index: 1;
  pointer-events: none;
}

.sl-opt-card {
  position: relative;
  overflow: hidden;
  isolation: isolate;
  width: 100%;
  min-height: 134rpx;
  margin: 0;
  display: flex;
  align-items: center;
  padding: 22rpx 28rpx 22rpx 22rpx;
  border-radius: 24rpx;
  border: 1rpx solid transparent;
  background:
    linear-gradient(160deg, var(--glass-tint) 0%, var(--glass-tint-2) 58%, var(--glass-tint) 100%) padding-box,
    linear-gradient(135deg, var(--glass-sheen), rgba(255, 255, 255, 0.06) 42%, var(--glass-refract) 78%) border-box;
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  box-shadow: 0 16rpx 34rpx -22rpx var(--shadow-dark), inset 0 2rpx 0 var(--glass-sheen);
  color: var(--text);
  text-align: left;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  /* 仅允许纯 GPU 合成属性过渡 */
  transition: transform 120ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease;
  animation: sl-opt-fly-in 380ms cubic-bezier(0.2, 0.82, 0.26, 1) backwards;
  animation-delay: var(--fly-delay, 90ms);
}

.sl-opt-card::after {
  border: 0;
}

.sl-opt-card::before {
  content: '';
  position: absolute;
  inset: -55% -20% auto -20%;
  height: 140%;
  z-index: 0;
  pointer-events: none;
  background: radial-gradient(46% 42% at 20% 34%, var(--glass-sheen), transparent 70%);
  opacity: 0.55;
}

.sl-opt-card:active {
  transform: scale(0.975);
}

.sl-opt-index {
  position: relative;
  z-index: 2;
  flex: 0 0 auto;
  width: 50rpx;
  height: 50rpx;
  margin-right: 20rpx;
  border-radius: 16rpx;
  background: var(--surface-strong);
  box-shadow: 1rpx 2rpx 5rpx var(--shadow-dark);
  color: var(--text-secondary);
  text-align: center;
  line-height: 50rpx;
  font-size: 23rpx;
  font-weight: 800;
}

.sl-opt-text {
  position: relative;
  z-index: 2;
  flex: 1;
  min-width: 0;
  font-size: 28rpx;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.sl-opt-card.is-en .sl-opt-text {
  font-size: 32rpx;
  font-weight: 640;
  letter-spacing: 0.4rpx;
}

.sl-opt-mark {
  position: relative;
  z-index: 2;
  flex: 0 0 auto;
  margin-left: 14rpx;
  color: var(--text-secondary);
}

.sl-opt-mark.is-ok {
  color: var(--success);
}

.sl-opt-mark.is-err {
  color: var(--danger);
}

/* ── 正确项静态高亮（答错揭示态）与选对主角星光反馈态 ── */
.sl-opt-card.is-correct {
  color: var(--text);
  background: linear-gradient(135deg, rgba(22, 178, 126, 0.25), rgba(54, 212, 158, 0.12));
  border-color: rgba(22, 162, 114, 0.86);
  box-shadow: 0 0 0 1rpx rgba(22, 162, 114, 0.42), 0 14rpx 30rpx -10rpx rgba(22, 162, 114, 0.28);
  animation: none;
}

.sl-opt-card.is-correct .sl-opt-index {
  color: #117a54;
  background: rgba(255, 255, 255, 0.88);
  font-weight: 800;
}

.sl-opt-card.is-correct .sl-opt-text {
  font-weight: 660;
}

.sl-opt-card.is-correct-burst {
  will-change: transform;
  animation: sl-correct-spring 340ms cubic-bezier(0.22, 1.24, 0.36, 1) both;
  animation-delay: 0ms;
}

/* 高速从左向右掠过的纯 GPU 星光扫光 */
.sl-opt-sweep {
  position: absolute;
  top: -18%;
  bottom: -18%;
  left: 0;
  width: 56%;
  z-index: 3;
  pointer-events: none;
  background: linear-gradient(
    104deg,
    transparent 0%,
    rgba(255, 255, 255, 0.08) 24%,
    rgba(255, 252, 236, 0.78) 49%,
    rgba(92, 240, 188, 0.38) 66%,
    transparent 100%
  );
  will-change: transform, opacity;
  animation: sl-starlight-sweep 360ms cubic-bezier(0.18, 0.84, 0.32, 1) forwards;
}

/* 卡片外围柔和扩散消隐的纯 GPU 星环脉冲 */
.sl-opt-halo {
  position: absolute;
  inset: -4rpx;
  z-index: 1;
  border-radius: 28rpx;
  border: 3rpx solid rgba(28, 192, 136, 0.82);
  pointer-events: none;
  will-change: transform, opacity;
  animation: sl-starlight-halo 420ms cubic-bezier(0.16, 0.84, 0.28, 1) forwards;
}

/* ── 干扰项纯 GPU 物理迸散（严格只动 transform + opacity，绝不改占位高度） ── */
.sl-opt-card.is-shatter {
  pointer-events: none;
  /* 迸散态直接关闭实时毛玻璃，避免多层模糊合成掉帧（静态切换，非过渡） */
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  will-change: transform, opacity;
  animation: sl-opt-shatter var(--sl-dur, 320ms) cubic-bezier(0.16, 0.84, 0.24, 1) forwards;
  animation-delay: var(--sl-delay, 0ms);
}

.sl-opt-card.is-shatter.is-reduced-shatter {
  animation: sl-opt-shatter-reduced 160ms ease-out forwards;
  animation-delay: 0ms;
}

/* ── 答错反馈态 ── */
.sl-opt-card.is-wrong {
  background: linear-gradient(135deg, rgba(220, 113, 135, 0.22), rgba(220, 113, 135, 0.10));
  border-color: rgba(220, 113, 135, 0.78);
  box-shadow: 0 0 0 1rpx rgba(220, 113, 135, 0.40), 0 12rpx 30rpx rgba(220, 113, 135, 0.26);
  animation: sl-opt-shake 320ms ease;
  animation-delay: 0ms;
}

.sl-opt-card.is-dim {
  opacity: 0.48;
  animation: none;
}

@keyframes sl-opt-fly-in {
  0% {
    opacity: 0;
    transform: translate3d(34rpx, 22rpx, 0) scale(0.975);
  }
  70% {
    opacity: 1;
    transform: translate3d(-3rpx, 0, 0) scale(1.002);
  }
  100% {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

@keyframes sl-correct-spring {
  0% {
    transform: scale(1);
  }
  30% {
    transform: scale(1.028);
  }
  66% {
    transform: scale(0.996);
  }
  100% {
    transform: scale(1);
  }
}

@keyframes sl-starlight-sweep {
  0% {
    opacity: 0;
    transform: translate3d(-125%, 0, 0) skewX(-20deg);
  }
  18% {
    opacity: 0.96;
  }
  78% {
    opacity: 0.76;
  }
  100% {
    opacity: 0;
    transform: translate3d(235%, 0, 0) skewX(-20deg);
  }
}

@keyframes sl-starlight-halo {
  0% {
    opacity: 0;
    transform: scale(0.985, 0.92);
  }
  20% {
    opacity: 0.88;
    transform: scale(1.012, 1.03);
  }
  100% {
    opacity: 0;
    transform: scale(1.045, 1.24);
  }
}

@keyframes sl-opt-shatter {
  0% {
    opacity: 1;
    transform: translate3d(0, 0, 0) rotate(0deg) scale(1);
  }
  18% {
    opacity: 0.96;
    transform: translate3d(calc(var(--sl-tx, 64px) * 0.24), calc(var(--sl-ty, 36px) * 0.24), 0)
      rotate(calc(var(--sl-rot, 4deg) * 0.32))
      scale(1.015);
  }
  100% {
    opacity: 0;
    transform: translate3d(var(--sl-tx, 64px), var(--sl-ty, 36px), 0)
      rotate(var(--sl-rot, 4deg))
      scale(var(--sl-scale, 0.86));
  }
}

@keyframes sl-opt-shatter-reduced {
  0% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}

@keyframes sl-opt-shake {
  0%,
  100% {
    transform: translate3d(0, 0, 0);
  }
  25% {
    transform: translate3d(-9rpx, 0, 0);
  }
  60% {
    transform: translate3d(8rpx, 0, 0);
  }
  85% {
    transform: translate3d(-4rpx, 0, 0);
  }
}

@media (max-width: 719px) and (max-height: 760px) {
  .sl-opt-list {
    gap: 14rpx;
  }
  .sl-opt-card {
    min-height: 106rpx;
    padding: 16rpx 24rpx 16rpx 18rpx;
    border-radius: 20rpx;
  }
  .sl-opt-halo {
    border-radius: 24rpx;
  }
  .sl-opt-index {
    width: 44rpx;
    height: 44rpx;
    margin-right: 16rpx;
    line-height: 44rpx;
    font-size: 21rpx;
  }
  .sl-opt-text {
    font-size: 26rpx;
  }
  .sl-opt-card.is-en .sl-opt-text {
    font-size: 29rpx;
  }
}

@media (prefers-reduced-motion: reduce) {
  .sl-opt-card {
    animation: none;
    transition: opacity 160ms ease;
  }
  .sl-opt-card.is-correct-burst {
    animation: none;
  }
  .sl-opt-card.is-shatter {
    animation: sl-opt-shatter-reduced 160ms ease-out forwards;
    animation-delay: 0ms;
  }
  .sl-opt-sweep,
  .sl-opt-halo {
    display: none;
  }
}
</style>

<style>
/* ── 宽屏与横屏自适应 ── */
html.is-wide .sl-opt-list {
  gap: 24rpx;
}
html.is-wide .sl-opt-card {
  min-height: 138rpx;
  padding: 22rpx 30rpx 22rpx 24rpx;
}
html.is-wide .sl-opt-text {
  font-size: 32rpx;
}
html.is-wide .sl-opt-card.is-en .sl-opt-text {
  font-size: 36rpx;
}
@media (max-height: 820px) {
  html.is-wide .sl-opt-card {
    min-height: 100rpx;
  }
  html.is-wide .sl-opt-list {
    gap: 16rpx;
  }
}

/* ── 暗色主题与深色壁纸覆写（确保绿底通透锐利、绝不发灰脏乱） ── */
html[data-theme="dark"] .sl-opt-card.is-correct,
html.has-photo.photo-dark .sl-opt-card.is-correct {
  color: #f4fffb;
  background: linear-gradient(135deg, rgba(64, 214, 158, 0.30), rgba(30, 162, 118, 0.16));
  border-color: rgba(104, 240, 190, 0.88);
  box-shadow: 0 0 0 1rpx rgba(104, 240, 190, 0.44), 0 14rpx 32rpx -10rpx rgba(30, 186, 134, 0.34);
}
html[data-theme="dark"] .sl-opt-card.is-correct .sl-opt-index,
html.has-photo.photo-dark .sl-opt-card.is-correct .sl-opt-index {
  color: #84fad0;
  background: rgba(14, 46, 38, 0.72);
}
html[data-theme="dark"] .sl-opt-sweep,
html.has-photo.photo-dark .sl-opt-sweep {
  background: linear-gradient(
    104deg,
    transparent 0%,
    rgba(255, 255, 255, 0.10) 22%,
    rgba(255, 250, 232, 0.86) 49%,
    rgba(116, 248, 202, 0.46) 66%,
    transparent 100%
  );
}
html[data-theme="dark"] .sl-opt-halo,
html.has-photo.photo-dark .sl-opt-halo {
  border-color: rgba(112, 246, 198, 0.88);
}

/* ── 液态玻璃覆写（更晶透的边缘高光） ── */
html.glass-liquid .sl-opt-card.is-correct {
  border-color: rgba(255, 255, 255, 0.88);
  box-shadow: 0 0 0 1rpx rgba(34, 196, 140, 0.56), inset 0 2rpx 0 rgba(255, 255, 255, 0.78), 0 14rpx 32rpx -12rpx rgba(22, 168, 120, 0.32);
}
html.glass-liquid[data-theme="dark"] .sl-opt-card.is-correct,
html.glass-liquid.has-photo.photo-dark .sl-opt-card.is-correct {
  border-color: rgba(164, 255, 224, 0.82);
  box-shadow: 0 0 0 1rpx rgba(96, 240, 188, 0.46), inset 0 2rpx 0 rgba(212, 255, 240, 0.42), 0 14rpx 34rpx -12rpx rgba(34, 196, 144, 0.38);
}

/* ── 关闭玻璃态实底覆写（零发灰半透，文字清晰锐利） ── */
html.glass-off .sl-opt-card {
  background: var(--surface);
  border-color: var(--line);
  box-shadow: 0 8rpx 20rpx -14rpx var(--shadow-dark);
}
html.glass-off .sl-opt-card::before {
  opacity: 0;
}
html.glass-off .sl-opt-card.is-correct {
  background: #e5faf2;
  border-color: #19a070;
  color: #0d2b22;
  box-shadow: 0 0 0 1rpx rgba(25, 160, 112, 0.36);
}
html.glass-off .sl-opt-card.is-correct .sl-opt-index {
  background: #c8f2e1;
  color: #0c724d;
}
html.glass-off .sl-opt-card.is-wrong {
  background: #fdecef;
  border-color: #d74c64;
  box-shadow: none;
}
html.glass-off[data-theme="dark"] .sl-opt-card.is-correct,
html.glass-off.has-photo.photo-dark .sl-opt-card.is-correct {
  background: #12362b;
  border-color: #55dcaa;
  color: #f0fff9;
  box-shadow: 0 0 0 1rpx rgba(85, 220, 170, 0.38);
}
html.glass-off[data-theme="dark"] .sl-opt-card.is-correct .sl-opt-index,
html.glass-off.has-photo.photo-dark .sl-opt-card.is-correct .sl-opt-index {
  background: #1b4d3e;
  color: #82fbd0;
}
html.glass-off[data-theme="dark"] .sl-opt-card.is-wrong,
html.glass-off.has-photo.photo-dark .sl-opt-card.is-wrong {
  background: #3a1a23;
  border-color: #ff7e95;
  box-shadow: none;
}
</style>
