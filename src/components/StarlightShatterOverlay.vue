<template>
  <view ref="hostRef" class="sl-shatter-overlay-host" aria-hidden="true" />
</template>

<script setup lang="ts">
/**
 * 单实例复用全视口瞬态 <canvas> 粒子承载层：
 * - 绕开 uni-app H5 将模板 <canvas> 编译成 <uni-canvas> 外壳的限制，挂载单一原生 HTMLCanvasElement；
 * - pointer-events: none 全程不阻挡任何点击与滑动；
 * - 卸载时自动移除原生节点并释放引用，杜绝内存泄露。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue';

const emit = defineEmits<{
  ready: [canvas: HTMLCanvasElement | null];
}>();

const hostRef = ref<unknown>(null);
let nativeCanvas: HTMLCanvasElement | null = null;

function resolveHostEl(): HTMLElement | null {
  const raw = hostRef.value as { $el?: unknown } | HTMLElement | null;
  if (typeof HTMLElement !== 'undefined') {
    if (raw instanceof HTMLElement) return raw;
    if (raw && typeof raw === 'object' && '$el' in raw && raw.$el instanceof HTMLElement) {
      return raw.$el;
    }
  }
  return null;
}

function mountCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const host = resolveHostEl();
  if (!host) return nativeCanvas;

  if (!nativeCanvas) {
    const canvas = document.createElement('canvas');
    canvas.className = 'sl-shatter-native-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none';
    nativeCanvas = canvas;
  }
  if (nativeCanvas.parentElement !== host) {
    host.appendChild(nativeCanvas);
  }
  return nativeCanvas;
}

function destroyCanvas() {
  if (nativeCanvas && nativeCanvas.parentElement) {
    nativeCanvas.parentElement.removeChild(nativeCanvas);
  }
  nativeCanvas = null;
}

onMounted(() => {
  const canvas = mountCanvas();
  emit('ready', canvas);
});

onBeforeUnmount(() => {
  emit('ready', null);
  destroyCanvas();
});

defineExpose({
  getCanvas: () => nativeCanvas ?? mountCanvas()
});
</script>

<style scoped>
.sl-shatter-overlay-host {
  position: fixed;
  inset: 0;
  z-index: 65;
  pointer-events: none;
  overflow: hidden;
  contain: strict;
}
</style>
