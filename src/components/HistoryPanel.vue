<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useEditorStore } from '@/stores/editor'

const store = useEditorStore()

// Превью шага истории: маленькие канвасы, отрисованные из снапшота.
const thumbs = ref<Record<number, string>>({})

function renderThumbs(): void {
  const previews = store.historyPreviews
  if (previews.length === 0) {
    thumbs.value = {}
    return
  }
  const next: Record<number, string> = {}
  for (const { index, canvas } of previews) {
    next[index] = canvas.toDataURL()
  }
  thumbs.value = next
}

watch(
  () => store.historyRevision,
  () => renderThumbs(),
  { immediate: true },
)
onBeforeUnmount(() => {
  thumbs.value = {}
})

const activeIndex = computed(() => store.historyMeta.index)
</script>

<template>
  <div class="panel">
    <div class="history-actions">
      <button :disabled="!store.canUndo" title="Ctrl+Z" @click="store.undo()">← Отменить</button>
      <button :disabled="!store.canRedo" title="Ctrl+Shift+Z" @click="store.redo()">
        Повторить →
      </button>
    </div>

    <div class="panel-title">Шаги · {{ store.historyMeta.labels.length }}</div>
    <div class="history-list">
      <button
        v-for="(label, index) in store.historyMeta.labels"
        :key="index"
        class="history-row"
        :class="{ active: activeIndex === index }"
        @click="store.jumpTo(index)"
      >
        <img v-if="thumbs[index]" class="history-thumb" :src="thumbs[index]" alt="" draggable="false" />
        <span class="history-label">{{ label }}</span>
      </button>
    </div>

    <p class="hint" style="margin-top: 12px">
      Клик по шагу перемещает документ в это состояние. Новое действие после перемещения обрежет
      «будущие» шаги. Хранится до 80 снапшотов.
    </p>
  </div>
</template>
