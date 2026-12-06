<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useEditorStore } from '@/stores/editor'
import type { UsedColor } from '@/core/export'

const emit = defineEmits<{ close: [] }>()
const store = useEditorStore()

const cellSize = ref(24)
const showGrid = ref(true)
const showNumbers = ref(true)
const colorize = ref(true)
const includeLegend = ref(true)
const title = ref('Схема алмазной мозаики')

const usedColors = ref<UsedColor[]>([])
const totalBeads = ref(0)
const exporting = ref(false)
const error = ref('')
const done = ref(false)

onMounted(() => {
  const result = store.exportScheme({
    cellSize: 1,
    showGrid: false,
    showNumbers: false,
    colorize: true,
    includeLegend: false,
    title: '',
  })
  if (result) {
    usedColors.value = result.usedColors
    totalBeads.value = result.totalBeads
  }
})

async function download(): Promise<void> {
  exporting.value = true
  error.value = ''
  done.value = false
  try {
    await store.exportAndDownload({
      cellSize: cellSize.value,
      showGrid: showGrid.value,
      showNumbers: showNumbers.value,
      colorize: colorize.value,
      includeLegend: includeLegend.value,
      title: title.value,
    })
    done.value = true
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Ошибка экспорта'
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal">
      <h2>Экспорт схемы</h2>
      <p class="subtitle">
        PNG с сеткой, номерами цветов и легендой. Клетка = одна бусина. Цветам
        присваиваются короткие номера (1, 2, 3…) по использованным в схеме цветам.
      </p>

      <div class="field">
        <label>Название схемы</label>
        <input v-model="title" type="text" maxlength="80" />
      </div>

      <div class="field">
        <label>Размер клетки: {{ cellSize }} px</label>
        <input v-model.number="cellSize" type="range" min="8" max="64" step="1" />
      </div>

      <div class="field">
        <label class="checkbox">
          <input v-model="showGrid" type="checkbox" />
          Рисовать сетку
        </label>
      </div>
      <div class="field">
        <label class="checkbox">
          <input v-model="showNumbers" type="checkbox" />
          Подписывать номера цветов в клетках
        </label>
      </div>
      <div class="field">
        <label class="checkbox">
          <input v-model="colorize" type="checkbox" />
          Раскрашивать клетки цветом (иначе только номера на белом фоне)
        </label>
      </div>
      <div class="field">
        <label class="checkbox">
          <input v-model="includeLegend" type="checkbox" />
          Добавить легенду с артикулами и количеством бусин
        </label>
      </div>

      <p class="hint">
        Цветов в схеме: <strong>{{ usedColors.length }}</strong
        >, всего бусин: <strong>{{ totalBeads }}</strong
        >.
      </p>

      <div class="legend-preview">
        <span v-for="entry in usedColors.slice(0, 24)" :key="entry.color.code" class="legend-chip">
          <b>{{ entry.index }}</b>
          <i :style="{ backgroundColor: entry.color.hex }" />
          {{ entry.color.code }} × {{ entry.count }}
        </span>
        <span v-if="usedColors.length > 24" class="legend-chip">
          +{{ usedColors.length - 24 }} цветов
        </span>
      </div>

      <div v-if="error" class="error">{{ error }}</div>
      <p v-if="done" class="hint" style="color: var(--ok)">PNG скачан.</p>

      <div class="modal-actions">
        <button :disabled="exporting" @click="emit('close')">Закрыть</button>
        <button class="primary" :disabled="exporting || !store.doc" @click="download">
          {{ exporting ? 'Сохранение…' : 'Скачать PNG' }}
        </button>
      </div>
    </div>
  </div>
</template>
