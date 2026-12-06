<script setup lang="ts">
import { computed, ref } from 'vue'
import { useEditorStore } from '@/stores/editor'
import type { PaletteColor } from '@/core/types'

const store = useEditorStore()
const search = ref('')

const filtered = computed(() => {
  const query = search.value.trim().toLowerCase()
  if (!query) return store.palette
  return store.palette.filter(
    (color) => color.code.toLowerCase().includes(query) || color.name.toLowerCase().includes(query),
  )
})

function select(color: PaletteColor): void {
  store.selectedColor = color
  if (store.tool === 'eraser' || store.tool === 'picker') {
    store.tool = 'brush'
  }
}

function togglePicker(): void {
  store.tool = store.tool === 'picker' ? 'brush' : 'picker'
}
</script>

<template>
  <div class="panel">
    <div class="selected-color">
      <span class="swatch" :style="{ backgroundColor: store.selectedColor.hex }" />
      <div class="meta">
        <div class="code">{{ store.selectedColor.code }}</div>
        <div class="name">{{ store.selectedColor.name }}</div>
      </div>
      <button
        class="icon-button picker-button"
        :class="{ active: store.tool === 'picker' }"
        :title="'Пипетка: взять цвет с холста (по верхнему видимому слою)'"
        aria-label="Пипетка"
        @click="togglePicker"
      >
        <span class="glyph">◉</span>
      </button>
    </div>
    <div v-if="store.tool === 'picker'" class="hint picker-hint">
      Пипетка активна — кликните по холсту, цвет возьмётся из верхнего видимого слоя.
    </div>

    <div class="panel-section">
      <input v-model="search" type="search" placeholder="Поиск по артикулу или названию" />
    </div>

    <div class="panel-title">DMC · {{ filtered.length }} цветов</div>
    <div class="palette-grid">
      <button
        v-for="color in filtered"
        :key="color.code"
        class="palette-swatch"
        :class="{ active: store.selectedColor.code === color.code }"
        :style="{ backgroundColor: color.hex }"
        :title="`${color.code} — ${color.name}`"
        @click="select(color)"
      />
    </div>
    <div v-if="filtered.length === 0" class="palette-empty">Ничего не найдено</div>

    <p class="hint" style="margin-top: 14px">
      Значения DMC приближённые и нужны для подбора ближайшего цвета. Палитру легко заменить в
      <code>src/core/palette.ts</code>.
    </p>
  </div>
</template>
