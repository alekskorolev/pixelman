<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useEditorStore } from '@/stores/editor'
import type { Layer } from '@/core/types'

const store = useEditorStore()
const editingId = ref<string | null>(null)
const editingName = ref('')
const inputRef = ref<HTMLInputElement | null>(null)

const dragId = ref<string | null>(null)
const dragOverId = ref<string | null>(null)
const thumbs = ref<Record<string, string>>({})
let thumbTimer: ReturnType<typeof setTimeout> | null = null

const layersTopFirst = computed(() => {
  // revision — ручной триггер: документ хранится в shallowRef, мутации слоёв его не будят.
  void store.revision
  return store.doc ? [...store.doc.layers].reverse() : []
})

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
})

function onDragStart(layer: Layer, event: DragEvent): void {
  dragId.value = layer.id
  event.dataTransfer?.setData('text/plain', layer.id)
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

function onDragOver(layer: Layer, event: DragEvent): void {
  if (!dragId.value || dragId.value === layer.id) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  dragOverId.value = layer.id
}

function onDrop(target: Layer, event: DragEvent): void {
  event.preventDefault()
  const sourceId = dragId.value
  dragId.value = null
  dragOverId.value = null
  if (!sourceId || sourceId === target.id) return
  // В списке верхний слой идёт первым, поэтому «ниже по списку» = ниже в стопке.
  store.reorderLayer(sourceId, target.id)
}

function onDragEnd(): void {
  dragId.value = null
  dragOverId.value = null
}

</script>

<template>
  <div class="panel">
    <div class="history-actions">
      <button @click="store.addLayer()">+ Слой</button>
      <button
        :disabled="!store.doc || store.doc.layers.length <= 1"
        @click="store.doc && store.removeLayer(store.doc.activeLayerId)"
      >
        Удалить
      </button>
    </div>

    <div class="layer-list">
      <div
        v-for="layer in layersTopFirst"
        :key="layer.id"
        class="layer-row"
        :class="{
          active: store.doc?.activeLayerId === layer.id,
          dragging: dragId === layer.id,
          'drag-over': dragOverId === layer.id,
        }"
        draggable="true"
        @click="store.setActiveLayer(layer.id)"
        @dragstart="onDragStart(layer, $event)"
        @dragover="onDragOver(layer, $event)"
        @drop="onDrop(layer, $event)"
        @dragend="onDragEnd"
      >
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
