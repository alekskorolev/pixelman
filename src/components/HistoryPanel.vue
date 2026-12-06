<script setup lang="ts">
import { useEditorStore } from '@/stores/editor'

const store = useEditorStore()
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
        :class="{ active: store.historyMeta.index === index }"
        @click="store.jumpTo(index)"
      >
        <span class="index">{{ index + 1 }}</span>
        <span>{{ label }}</span>
      </button>
    </div>

    <p class="hint" style="margin-top: 12px">
      Клик по шагу перемещает документ в это состояние. Новое действие после перемещения обрежет
      «будущие» шаги. Хранится до 80 снапшотов.
    </p>
  </div>
</template>
