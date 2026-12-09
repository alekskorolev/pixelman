<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useEditorStore } from '@/stores/editor'
import CanvasView from '@/components/CanvasView.vue'
import ToolBar from '@/components/ToolBar.vue'
import PalettePanel from '@/components/PalettePanel.vue'
import LayersPanel from '@/components/LayersPanel.vue'
import HistoryPanel from '@/components/HistoryPanel.vue'
import CollapsibleSection from '@/components/CollapsibleSection.vue'
import ImportDialog from '@/components/ImportDialog.vue'
import ExportDialog from '@/components/ExportDialog.vue'

const store = useEditorStore()

const fileInput = ref<HTMLInputElement | null>(null)
const pendingFile = ref<File | null>(null)
const pendingMode = ref<'new' | 'layer'>('new')
const showExport = ref(false)
const showNew = ref(false)
const newWidth = ref(64)
const newHeight = ref(64)
const pxmInput = ref<HTMLInputElement | null>(null)

function onPxmChange(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) store.confirmWithUnsavedChanges(() => store.openProject(file!))
}

function onFileChange(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  pendingFile.value = file
}

function openFilePicker(mode: 'new' | 'layer' = 'new'): void {
  if (mode === 'new') {
    store.confirmWithUnsavedChanges(() => { showNew.value = true })
  } else {
    store.confirmWithUnsavedChanges(() => {
      pendingMode.value = 'layer'
      fileInput.value?.click()
    })
  }
}

function openPxmPicker(): void {
  pxmInput.value?.click()
}

function showNewCanvas(): void {
  showNew.value = true
}

function closeImport(): void {
  pendingFile.value = null
}

function onKeydown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null
  if (
    target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable)
  ) {
    return
  }

  // event.code описывает физическую клавишу и не зависит от раскладки:
  // сочетания работают одинаково в русской и английской раскладке.
  const mod = event.ctrlKey || event.metaKey
  if (mod && event.code === 'KeyZ') {
    event.preventDefault()
    if (event.shiftKey) store.redo()
    else store.undo()
    return
  }
  if (mod && event.code === 'KeyY') {
    event.preventDefault()
    store.redo()
    return
  }
  if (mod) return

  switch (event.code) {
    case 'KeyB':
      store.tool = 'brush'
      break
    case 'KeyE':
      store.tool = 'eraser'
      break
    case 'KeyI':
      store.tool = 'picker'
      break
    case 'KeyG':
      store.tool = 'fill'
      break
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('beforeunload', onBeforeUnload)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('beforeunload', onBeforeUnload)
})

/** B7: предупреждение при закрытии страницы с несохранёнными изменениями */
function onBeforeUnload(event: BeforeUnloadEvent): void {
  if (store.hasUnsavedChanges) {
    event.preventDefault()
    event.returnValue = true
  }
}
</script>

<template>
  <div class="app">
    <header class="app-header">
      <div class="brand">
        Pixelman <small>схемы для алмазной мозаики</small>
      </div>

      <span class="doc-size">{{ store.docSize }}</span>

      <div class="header-spacer" />

      <button title="Отменить (Ctrl+Z)" :disabled="!store.canUndo" @click="store.undo()">↶</button>
      <button title="Повторить (Ctrl+Shift+Z)" :disabled="!store.canRedo" @click="store.redo()">
        ↷
      </button>

      <button @click="store.confirmWithUnsavedChanges(showNewCanvas)">Новый</button>
      <button :disabled="!store.doc" @click="store.saveProject()">Сохранить</button>
      <button @click="store.confirmWithUnsavedChanges(openPxmPicker)">Открыть</button>
      <button :disabled="!store.doc" @click="store.confirmWithUnsavedChanges(() => openFilePicker('new'))">Импорт…</button>
      <button :disabled="!store.doc" @click="store.confirmWithUnsavedChanges(() => openFilePicker('layer'))">Импорт слоя…</button>
      <button class="primary" :disabled="!store.doc" @click="showExport = true">Экспорт…</button>

      <input
        ref="fileInput"
        type="file"
        accept="image/*"
        style="display: none"
        @change="onFileChange"
      />

      <input
        ref="pxmInput"
        type="file"
        accept=".pxm,application/json"
        style="display: none"
        @change="onPxmChange"
      />
    </header>

    <main class="app-main">
      <ToolBar />
      <CanvasView />

      <aside class="sidebar">
        <CollapsibleSection title="Палитра">
          <PalettePanel />
        </CollapsibleSection>
        <CollapsibleSection title="Слои">
          <template #actions>
            <button
              class="icon-button"
              title="Добавить слой"
              aria-label="Добавить слой"
              @click="store.addLayer()"
            >
              ＋
            </button>
            <button
              class="icon-button"
              title="Импортировать изображение слоем"
              aria-label="Импортировать изображение слоем"
              :disabled="!store.doc"
              @click="openFilePicker('layer')"
            >
              🖼
            </button>
            <button
              class="icon-button"
              title="Удалить активный слой"
              aria-label="Удалить активный слой"
              :disabled="!store.doc || store.doc.layers.length <= 1"
              @click="store.doc && store.removeLayer(store.doc.activeLayerId)"
            >
              🗑
            </button>
          </template>
          <LayersPanel />
        </CollapsibleSection>
        <CollapsibleSection title="История" :open="false">
          <HistoryPanel />
        </CollapsibleSection>
      </aside>
    </main>

    <footer class="statusbar">
      <span class="status-text">{{ store.status }}</span>
      <span class="spacer" />
      <span>Кисть <span class="kbd">B</span></span>
      <span>Ластик <span class="kbd">E</span></span>
      <span>Пипетка <span class="kbd">I</span></span>
      <span>Заливка <span class="kbd">G</span></span>
      <span>Масштаб <span class="kbd">Ctrl</span> + колесо</span>
    </footer>

    <ImportDialog
      v-if="pendingFile"
      :file="pendingFile"
      :mode="pendingMode"
      @close="closeImport"
    />

    <ExportDialog v-if="showExport" @close="showExport = false" />

    <div v-if="store.hasPendingAction" class="modal-backdrop" @click.self="store.cancelPendingAction()">
      <div class="modal">
        <h2>Несохранённые изменения</h2>
        <p class="subtitle">В документе есть несохранённые изменения. Что сделать?</p>
        <div class="modal-actions">
          <button class="primary" @click="store.saveAndProceed()">Сохранить</button>
          <button @click="store.executePendingAction()">Не сохранять</button>
          <button @click="store.cancelPendingAction()">Отмена</button>
        </div>
      </div>
    </div>

    <div v-if="showNew" class="modal-backdrop" @click.self="showNew = false">
      <div class="modal">
        <h2>Новый холст</h2>
        <p class="subtitle">
          Размер задаётся в бусинах. Например, 64 × 64 — компактная схема, 120 × 160 — крупная.
        </p>
        <div class="field-row">
          <div class="field">
            <label>Ширина (бусин)</label>
            <input v-model.number="newWidth" type="number" min="1" max="1000" />
          </div>
          <div class="field">
            <label>Высота (бусин)</label>
            <input v-model.number="newHeight" type="number" min="1" max="1000" />
          </div>
        </div>
        <div class="modal-actions">
          <button @click="showNew = false">Отмена</button>
          <button class="primary" @click="store.newDocument(newWidth, newHeight); showNew = false">Создать</button>
        </div>
      </div>
    </div>
  </div>
</template>
