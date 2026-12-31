<template>
  <button
    class="icon-button ui-back-btn"
    :class="[
      `is-${variant}`,
      extraClass
    ]"
    :aria-label="ariaLabel"
    :disabled="disabled"
    @click="onClick"
  >
    <AppIcon class="ui-back-btn-icon" name="back" :size="size" />
  </button>
</template>

<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue';

withDefaults(
  defineProps<{
    size?: number;
    variant?: 'default' | 'compact' | 'dark-glass';
    ariaLabel?: string;
    disabled?: boolean;
    extraClass?: string;
  }>(),
  {
    size: 22,
    variant: 'default',
    ariaLabel: '返回',
    disabled: false,
    extraClass: ''
  }
);

const emit = defineEmits<{
  click: [event: Event];
}>();

function onClick(event: Event) {
  emit('click', event);
}
</script>

<style scoped>
.ui-back-btn {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  line-height: 0;
  box-sizing: border-box;
  -webkit-tap-highlight-color: transparent;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.ui-back-btn::after {
  border: 0;
}
.ui-back-btn:active {
  transform: scale(0.94);
}
.ui-back-btn[disabled] {
  opacity: 0.45;
}
.ui-back-btn[disabled]:active {
  transform: none;
}
.ui-back-btn-icon {
  display: block;
  margin: 0;
  flex: 0 0 auto;
}
.ui-back-btn.is-compact {
  width: 66rpx;
  height: 66rpx;
  border-radius: 50%;
  border-color: transparent;
  background: var(--surface-soft);
  box-shadow: none;
  color: var(--text-secondary);
}
.ui-back-btn.is-compact::before {
  display: none;
}
.ui-back-btn.is-dark-glass {
  background: rgba(16, 28, 56, 0.72);
  border-color: rgba(176, 206, 255, 0.24);
  color: #f0f6ff;
  box-shadow: none;
}

@media (prefers-reduced-motion: reduce) {
  .ui-back-btn {
    transition: none;
  }
}
</style>

<style>
html.glass-off .ui-back-btn.is-compact {
  background: var(--surface-strong);
  border-color: var(--line);
}
html[data-theme="dark"] .ui-back-btn.is-compact,
html.has-photo.photo-dark .ui-back-btn.is-compact {
  color: var(--text);
}
</style>
