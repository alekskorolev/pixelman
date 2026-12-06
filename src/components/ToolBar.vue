<script setup lang="ts">
import { useEditorStore } from '@/stores/editor'
import type { ToolId } from '@/core/types'

const store = useEditorStore()

const tools: Array<{ id: ToolId; label: string; glyph: string; hint: string }> = [
  { id: 'brush', label: 'Кисть', glyph: '✎', hint: 'Кисть (B)' },
  { id: 'eraser', label: 'Ластик', glyph: '⌫', hint: 'Ластик (E)' },
  { id: 'picker', label: 'Пипетка', glyph: '◉', hint: 'Пипетка (I)' },
  { id: 'fill', label: 'Заливка', glyph: '▨', hint: 'Заливка (G)' },
]

function setTool(id: ToolId): void {
  store.tool = id
}
</script>

<template>
  <div class="toolbar">
    <button
      v-for="tool in tools"
      :key="tool.id"
      class="tool-button"
      :class="{ active: store.tool === tool.id }"
      :title="tool.hint"
      @click="setTool(tool.id)"
    >
      <span class="glyph">{{ tool.glyph }}</span>
      <span>{{ tool.label }}</span>
    </button>

    <div class="toolbar-sep" />
    <div class="toolbar-label">Кисть</div>
    <input
      v-model.number="store.brushSize"
      type="range"
      min="1"
      max="8"
      step="1"
      :title="`Размер кисти: ${store.brushSize}`"
    />
    <div class="brush-size">{{ store.brushSize }} кл.</div>

    <div class="toolbar-sep" />
    <button
      class="tool-button"
      :class="{ active: store.showGrid }"
      title="Показать/скрыть сетку"
      @click="store.showGrid = !store.showGrid"
    >
      <span class="glyph">▦</span>
      <span>Сетка</span>
    </button>
  </div>
</template>
