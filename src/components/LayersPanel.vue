<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useEditorStore } from '@/stores/editor'

const store = useEditorStore()
const editingId = ref<string | null>(null)
const editingName = ref('')
const inputRef = ref<HTMLInputElement | null>(null)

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
        :class="{ active: store.doc?.activeLayerId === layer.id }"
        @click="store.setActiveLayer(layer.id)"
      >
        <div class="layer-top">
          <button
            class="icon-button"
            :title="layer.visible ? 'Скрыть слой' : 'Показать слой'"
            @click.stop="store.toggleLayerVisibility(layer.id)"
          >
            {{ layer.visible ? '👁' : '🚫' }}
          </button>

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

          <button
            class="icon-button"
            title="Выше"
            @click.stop="store.moveLayer(layer.id, 1)"
          >
            ↑
          </button>
          <button
            class="icon-button"
            title="Ниже"
            @click.stop="store.moveLayer(layer.id, -1)"
          >
            ↓
          </button>
        </div>

        <div class="opacity-row">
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
      Слои рисуются снизу вверх. Прозрачность влияет на итоговое изображение и экспорт.
    </p>
  </div>
</template>
