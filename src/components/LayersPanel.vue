<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useEditorStore } from '@/stores/editor'
import type { Layer } from '@/core/types'

const store = useEditorStore()
const editingId = ref<string | null>(null)
const editingName = ref('')
const inputRef = ref<HTMLInputElement | null>(null)

const thumbs = ref<Record<string, string>>({})
let thumbTimer: ReturnType<typeof setTimeout> | null = null

const layersTopFirst = computed(() => {
  // revision — ручной триггер: документ хранится в shallowRef, мутации слоёв его не будят.
  void store.revision
  return store.doc ? [...store.doc.layers].reverse() : []
})

// Состояние drag-and-drop перетаскивания слоёв
const isDragging = ref(false)
const dragSourceId = ref<string | null>(null)
// targetId — слой, над которым сейчас курсор (для вычисления позиции)
const dragTargetId = ref<string | null>(null)
// 'before' или 'after' — куда вставлять относительно dragTargetId
const dragInsertBefore = ref(true)
// Список слоёв для вычислений
const layerListRef = ref<HTMLElement | null>(null)

function startRename(id: string, name: string): void {
  editingId.value = id
  editingName.value = name
  nextTick(() => inputRef.value?.select())
}

function setInputRef(el: unknown): void {
  if (el instanceof HTMLInputElement) inputRef.value = el
}

function finishRename(): void {
  if (!editingId.value) return
  store.renameLayer(editingId.value, editingName.value)
  editingId.value = null
}

function opacityOf(opacity: number): number {
  return Math.round(opacity * 100)
}

/** Небольшое превью слоя: рисуем его собственные пиксели в маленький canvas. */
function renderThumbs(): void {
  const doc = store.doc
  if (!doc) {
    thumbs.value = {}
    return
  }
  const max = 36
  const scale = Math.min(max / doc.width, max / doc.height)
  const w = Math.max(1, Math.round(doc.width * scale))
  const h = Math.max(1, Math.round(doc.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const next: Record<string, string> = {}
  for (const layer of doc.layers) {
    const image = new ImageData(new Uint8ClampedArray(layer.data), doc.width, doc.height)
    const tmp = document.createElement('canvas')
    tmp.width = doc.width
    tmp.height = doc.height
    tmp.getContext('2d')?.putImageData(image, 0, 0)
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(tmp, 0, 0, w, h)
    next[layer.id] = canvas.toDataURL()
  }
  thumbs.value = next
}

watch(
  () => store.revision,
  () => {
    // Превью пересобираем с небольшой задержкой: во время рисования revision
    // меняется на каждый пиксель, и перерисовка миниатюр каждый раз дорога.
    if (thumbTimer) clearTimeout(thumbTimer)
    thumbTimer = setTimeout(renderThumbs, 120)
  },
  { immediate: true },
)
onMounted(() => renderThumbs())
onBeforeUnmount(() => {
  if (thumbTimer) clearTimeout(thumbTimer)
  thumbs.value = {}
  // Очистка drag-состояния при размонтировании
  isDragging.value = false
  dragSourceId.value = null
  dragTargetId.value = null
})

/** Начать перетаскивание: mousedown на элементе списка. */
function onLayerMouseDown(layerId: string, event: MouseEvent): void {
  if (event.button !== 0) return // только левая кнопка
  // Игнорируем если кликнули на кнопку, инпут или thumb
  const target = event.target as HTMLElement
  if (target.closest('button, input, .layer-thumb')) return

  isDragging.value = true
  dragSourceId.value = layerId
  dragTargetId.value = layerId
  dragInsertBefore.value = true

  // Блокируем выделение текста при перетаскивании
  event.preventDefault()
}

/** Вычислить target и позицию на основе координат курсора. */
function onLayerMouseMove(event: MouseEvent): void {
  if (!isDragging.value || !dragSourceId.value) return

  // Ищем ближайший слой под курсором
  const elements = layerListRef.value?.querySelectorAll('.layer-row')
  if (!elements || elements.length === 0) return

  let closestId: string | null = null
  let insertBefore = true

  for (const el of elements) {
    const rect = el.getBoundingClientRect()
    const midY = rect.top + rect.height / 2
    const inside =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom

    if (inside) {
      closestId = (el as HTMLElement).dataset.layerId ?? null
      insertBefore = event.clientY < midY
      break
    }
  }

  // Если курсор за пределами списка — сбрасываем target
  if (!closestId) {
    dragTargetId.value = null
    return
  }

  // Если target совпадает с source — скрываем индикатор
  if (closestId === dragSourceId.value) {
    dragTargetId.value = null
    return
  }

  dragTargetId.value = closestId
  dragInsertBefore.value = insertBefore
}

/** Завершить перетаскивание. */
function onLayerMouseUp(): void {
  if (!isDragging.value) return

  const sourceId = dragSourceId.value
  const targetId = dragTargetId.value
  const insertBefore = dragInsertBefore.value

  if (sourceId && targetId && sourceId !== targetId && store.doc) {
    const layers = store.doc.layers
    const sourceIdx = layers.findIndex((l) => l.id === sourceId)
    const targetIdx = layers.findIndex((l) => l.id === targetId)
    if (sourceIdx < 0 || targetIdx < 0) return

    // layersTopFirst — это reverse(layers), так что:
    // «before» в списке = «после» в стопке = больший индекс
    // «after» в списке = «перед» в стопке = меньший индекс
    const [sourceLayer] = layers.splice(sourceIdx, 1)

    // Вычисляем целевой индекс в стопке:
    // - insertBefore=true: вставляем ПОСЛЕ target в стопке → targetIdx + 1
    // - insertBefore=false: вставляем ПЕРЕД target в стопке → targetIdx
    const targetInsertIdx = insertBefore ? targetIdx + 1 : targetIdx

    layers.splice(targetInsertIdx, 0, sourceLayer)
    store.hasUnsavedChanges = true
    store.commit('Порядок слоёв')
  }

  // Сброс
  isDragging.value = false
  dragSourceId.value = null
  dragTargetId.value = null
}

</script>

<template>
  <div class="panel">
    <div ref="layerListRef" class="layer-list">
      <div
        v-for="layer in layersTopFirst"
        :key="layer.id"
        :data-layer-id="layer.id"
        class="layer-row"
        :class="{
          active: store.doc?.activeLayerId === layer.id,
          dragging: isDragging && dragSourceId === layer.id,
          'drag-target': isDragging && dragTargetId === layer.id,
        }"
        @mousedown.self="onLayerMouseDown(layer.id, $event)"
        @mousemove="onLayerMouseMove($event)"
        @mouseup="onLayerMouseUp"
        @click="store.setActiveLayer(layer.id)"
      >
        <!-- Индикатор места вставки — только в строке target -->
        <div
          v-if="isDragging && dragTargetId === layer.id && dragTargetId !== dragSourceId"
          class="drop-indicator"
          :class="{ 'drop-before': dragInsertBefore }"
        />

        <div class="layer-top">
          <span class="drag-handle" title="Перетащите, чтобы изменить порядок">⠿</span>

          <button
            class="icon-button"
            :title="layer.visible ? 'Скрыть слой' : 'Показать слой'"
            @click.stop="store.toggleLayerVisibility(layer.id)"
          >
            {{ layer.visible ? '👁' : '🚫' }}
          </button>

          <img
            v-if="thumbs[layer.id]"
            class="layer-thumb"
            :src="thumbs[layer.id]"
            alt=""
            draggable="false"
          />

          <input
            v-if="editingId === layer.id"
            :ref="setInputRef"
            v-model="editingName"
            class="layer-name-input"
            @click.stop
            @keydown.enter="finishRename"
            @keydown.esc="editingId = null"
            @blur="finishRename"
          />
          <button
            v-else
            class="layer-name"
            title="Двойной клик — переименовать"
            @dblclick.stop="startRename(layer.id, layer.name)"
          >
            {{ layer.name }}
          </button>
        </div>

        <div v-if="store.doc?.activeLayerId === layer.id" class="opacity-row">
          <input
            type="range"
            min="0"
            max="100"
            :value="opacityOf(layer.opacity)"
            @click.stop
            @input="store.setLayerOpacity(layer.id, Number(($event.target as HTMLInputElement).value) / 100)"
            @change="store.commit('Прозрачность слоя')"
          />
          <span>{{ opacityOf(layer.opacity) }}%</span>
        </div>
      </div>
    </div>

    <p class="hint" style="margin-top: 12px">
      Слои рисуются снизу вверх. Порядок меняется перетаскиванием за ⠿. Прозрачность доступна у
      активного слоя.
    </p>
  </div>
</template>
