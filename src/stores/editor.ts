import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { DEFAULT_PALETTE } from '@/core/palette'
import { HISTORY_LIMIT, ZOOM_MIN, ZOOM_MAX, ZOOM_INITIAL, INITIAL_COLOR_CODE } from '@/core/constants'
import type { DocumentSnapshot, PaletteColor, PixelDocument, RGBA, ToolId } from '@/core/types'
import { SnapshotHistory } from '@/core/history'
import { clamp, nearestPaletteColor } from '@/core/color'
import {
  compositeImageData,
  createDocument,
  createLayer,
  floodFill,
  getActiveLayer,
  linePoints,
  paintBrush,
  pickTopColor,
  restoreDocument,
  snapshotDocument,
} from '@/core/document'
import {
  importAsDocument,
  loadImageFile,
  renderBitmap,
  type Placement,
  type RenderResult,
} from '@/core/image'
import { downloadCanvas, renderScheme, type ExportOptions } from '@/core/export'
import { serializeProject, deserializeProject } from '@/core/serialize'

export interface ImportRequest {
  canvasWidth: number
  canvasHeight: number
  placement: Placement
  quantize: boolean
  alphaThreshold: number
}

interface HistoryMeta {
  labels: string[]
  index: number
}

const TRANSPARENT: RGBA = { r: 0, g: 0, b: 0, a: 0 }

export const useEditorStore = defineStore('editor', () => {
  const palette = ref<PaletteColor[]>(DEFAULT_PALETTE)
  const doc = shallowRef<PixelDocument | null>(null)
  /** Счётчик изменений: shallowRef не отслеживает мутации, поэтому бампаем вручную. */
  const revision = ref(0)

  const tool = ref<ToolId>('brush')
  const brushSize = ref(1)
  const selectedColor = ref<PaletteColor>(
    DEFAULT_PALETTE.find((color) => color.code === INITIAL_COLOR_CODE) ?? DEFAULT_PALETTE[0],
  )

  const zoom = ref(ZOOM_INITIAL)
  const showGrid = ref(true)
  const status = ref('Загрузите изображение или создайте пустую схему')
  /** Отложенное действие, которое выполнится после подтверждения в модалке. */
  const pendingAction = ref<(() => void) | null>(null)
  /** Revision на момент последнего сохранения — для вычисления hasUnsavedChanges (B3). */
  let savedRevision = 0

  const historyMeta = ref<HistoryMeta>({ labels: [], index: -1 })
  const historyRevision = ref(0)
  // shallowRef: канвасы не должны оборачиваться в реактивные прокси, иначе
  // нативные методы вроде toDataURL() падают с Illegal invocation.
  const historyPreviews = shallowRef<Array<{ index: number; canvas: HTMLCanvasElement }>>([])
  const history = new SnapshotHistory<DocumentSnapshot>(HISTORY_LIMIT)

  let strokeActive = false
  let strokeDirty = false
  let lastX = -1
  let lastY = -1

  const canUndo = computed(() => historyMeta.value.index > 0)
  const canRedo = computed(
    () => historyMeta.value.index >= 0 && historyMeta.value.index < historyMeta.value.labels.length - 1,
  )
  const activeLayer = computed(() => (doc.value ? getActiveLayer(doc.value) : undefined))
  const docSize = computed(() => (doc.value ? `${doc.value.width} × ${doc.value.height}` : '—'))
  const hasPendingAction = computed(() => pendingAction.value !== null)
  /** B3: unsaved changes если текущая revision отличается от savedRevision */
  const hasUnsavedChanges = computed(() => revision.value !== savedRevision)

  function bump(): void {
    revision.value += 1
  }

  function syncHistory(): void {
    historyMeta.value = { labels: history.labels, index: history.currentIndex }
    rebuildHistoryPreviews()
  }

  /**
   * Небольшие превью каждого шага истории. Считается один раз на снапшот и
   * кешируется в WeakMap, чтобы не перерисовывать одни и те же состояния.
   */
  const previewCache = new WeakMap<DocumentSnapshot, HTMLCanvasElement>()

  function previewFor(snapshot: DocumentSnapshot): HTMLCanvasElement {
    const cached = previewCache.get(snapshot)
    if (cached) return cached
    const max = 40
    const scale = Math.min(max / snapshot.width, max / snapshot.height)
    const w = Math.max(1, Math.round(snapshot.width * scale))
    const h = Math.max(1, Math.round(snapshot.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return canvas
    const full = compositeImageData(restoreDocument(snapshot))
    const tmp = document.createElement('canvas')
    tmp.width = snapshot.width
    tmp.height = snapshot.height
    tmp.getContext('2d')?.putImageData(full, 0, 0)
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(tmp, 0, 0, w, h)
    previewCache.set(snapshot, canvas)
    return canvas
  }

  function rebuildHistoryPreviews(): void {
    historyPreviews.value = history.states.map((state, index) => ({
      index,
      canvas: previewFor(state),
    }))
    historyRevision.value += 1
  }

  function commit(label: string): void {
    if (!doc.value) return
    history.commit(label, snapshotDocument(doc.value), revision.value)
    syncHistory()
  }

  function resetHistory(label: string): void {
    if (!doc.value) return
    savedRevision = revision.value
    history.reset(label, snapshotDocument(doc.value), revision.value)
    syncHistory()
  }

  function applySnapshot(snapshot: DocumentSnapshot): void {
    doc.value = restoreDocument(snapshot)
    bump()
    syncHistory()
  }

  function setZoom(value: number): void {
    zoom.value = clamp(value, ZOOM_MIN, ZOOM_MAX)
  }

  function zoomIn(): void {
    setZoom(zoom.value < 1 ? zoom.value + 0.2 : zoom.value * 1.25)
  }

  function zoomOut(): void {
    setZoom(zoom.value <= 1 ? zoom.value - 0.2 : zoom.value / 1.25)
  }

  function newDocument(width: number, height: number): void {
    const w = Math.max(1, Math.round(width))
    const h = Math.max(1, Math.round(height))
    doc.value = createDocument(w, h)
    setZoom(clamp(900 / w, 1, 24))
    resetHistory('Новый документ')
    bump()
    status.value = `Создан холст ${w} × ${h}`
  }

  async function importFile(file: File, request: ImportRequest): Promise<void> {
    const bitmap = await loadImageFile(file)
    status.value = 'Обработка изображения…'
    try {
      const result = importAsDocument(bitmap, palette.value, {
        canvasWidth: request.canvasWidth,
        canvasHeight: request.canvasHeight,
        placement: request.placement,
        quantize: request.quantize,
        alphaThreshold: request.alphaThreshold,
      })
      doc.value = result.doc
      setZoom(clamp(1200 / result.width, 1, 24))
      resetHistory('Импорт изображения')
      bump()
      status.value = `Импортировано: холст ${result.width} × ${result.height} бусин (исходник ${result.sourceWidth} × ${result.sourceHeight})`
    } finally {
      bitmap.close()
    }
  }

  /**
   * Импортирует изображение отдельным слоем в уже открытый документ. Пиксели
   * за пределами холста отбрасываются, участок на холсте — пикселизируется.
   */
  async function importLayer(file: File, request: ImportRequest): Promise<void> {
    if (!doc.value) return
    const bitmap = await loadImageFile(file)
    status.value = 'Обработка изображения…'
    try {
      const result: RenderResult = renderBitmap(bitmap, palette.value, {
        canvasWidth: doc.value.width,
        canvasHeight: doc.value.height,
        placement: request.placement,
        quantize: request.quantize,
        alphaThreshold: request.alphaThreshold,
      })
      const layer = createLayer(doc.value.width, doc.value.height, 'Импорт')
      layer.data = result.data
      const index = doc.value.layers.findIndex((item) => item.id === doc.value?.activeLayerId)
      doc.value.layers.splice(index + 1, 0, layer)
      doc.value.activeLayerId = layer.id
      bump()
      commit('Импорт слоя')
      status.value = `Добавлен слой «Импорт» (исходник ${bitmap.width} × ${bitmap.height})`
    } finally {
      bitmap.close()
    }
  }

  function beginStroke(): void {
    strokeActive = true
    strokeDirty = false
    lastX = -1
    lastY = -1
  }

  function paintTo(x: number, y: number): void {
    if (!doc.value) return
    const layer = getActiveLayer(doc.value)
    if (!layer) return
    if (!layer.visible) {
      status.value = 'Активный слой скрыт — включите его видимость'
      return
    }
    if (layer.opacity <= 0) return

    const color: RGBA =
      tool.value === 'eraser'
        ? TRANSPARENT
        : { r: selectedColor.value.rgb[0], g: selectedColor.value.rgb[1], b: selectedColor.value.rgb[2], a: 255 }

    let changed = false
    if (lastX < 0) {
      changed = paintBrush(layer, doc.value.width, doc.value.height, x, y, color, brushSize.value)
    } else {
      for (const [px, py] of linePoints(lastX, lastY, x, y, doc.value.width, doc.value.height)) {
        if (paintBrush(layer, doc.value.width, doc.value.height, px, py, color, brushSize.value)) {
          changed = true
        }
      }
    }
    lastX = x
    lastY = y
    if (changed) {
      strokeDirty = true
      bump()
    }
  }

  function endStroke(): void {
    if (!strokeActive) return
    strokeActive = false
    if (strokeDirty) {
      commit(tool.value === 'eraser' ? 'Ластик' : 'Кисть')
      strokeDirty = false
    }
  }

  function fillAt(x: number, y: number): void {
    if (!doc.value) return
    const layer = getActiveLayer(doc.value)
    if (!layer || !layer.visible) return
    const color: RGBA = {
      r: selectedColor.value.rgb[0],
      g: selectedColor.value.rgb[1],
      b: selectedColor.value.rgb[2],
      a: 255,
    }
    if (floodFill(layer, doc.value.width, doc.value.height, x, y, color)) {
      bump()
      commit('Заливка')
    }
  }

  function pickAt(x: number, y: number): PaletteColor | null {
    if (!doc.value) return null
    const picked = pickTopColor(doc.value, x, y)
    if (!picked || picked.a === 0) {
      status.value = 'В этой клетке нет цвета'
      return null
    }
    const nearest = nearestPaletteColor(picked, palette.value)
    selectedColor.value = nearest.color
    status.value = `Выбран ${nearest.color.code} — ${nearest.color.name}`
    return nearest.color
  }

  function addLayer(): void {
    if (!doc.value) return
    const layer = createLayer(doc.value.width, doc.value.height, `Слой ${doc.value.layers.length + 1}`)
    const index = doc.value.layers.findIndex((item) => item.id === doc.value?.activeLayerId)
    doc.value.layers.splice(index + 1, 0, layer)
    doc.value.activeLayerId = layer.id
    bump()
    commit('Новый слой')
    status.value = `Добавлен ${layer.name}`
  }

  function removeLayer(id: string): void {
    if (!doc.value || doc.value.layers.length <= 1) return
    const index = doc.value.layers.findIndex((layer) => layer.id === id)
    if (index < 0) return
    doc.value.layers.splice(index, 1)
    if (doc.value.activeLayerId === id) {
      const next = doc.value.layers[Math.min(index, doc.value.layers.length - 1)]
      doc.value.activeLayerId = next.id
    }
    bump()
    commit('Удаление слоя')
  }

  function setActiveLayer(id: string): void {
    if (!doc.value) return
    if (!doc.value.layers.some((layer) => layer.id === id)) return
    doc.value.activeLayerId = id
    bump()
  }

  function toggleLayerVisibility(id: string): void {
    if (!doc.value) return
    const layer = doc.value.layers.find((item) => item.id === id)
    if (!layer) return
    layer.visible = !layer.visible
    bump()
    commit(layer.visible ? 'Показать слой' : 'Скрыть слой')
  }

  function setLayerOpacity(id: string, opacity: number): void {
    if (!doc.value) return
    const layer = doc.value.layers.find((item) => item.id === id)
    if (!layer) return
    layer.opacity = clamp(opacity, 0, 1)
    bump()
  }

  function renameLayer(id: string, name: string): void {
    if (!doc.value) return
    const layer = doc.value.layers.find((item) => item.id === id)
    if (!layer) return
    const next = name.trim() || layer.name
    if (next === layer.name) return
    layer.name = next
    bump()
    commit('Переименование слоя')
  }

  function moveLayer(id: string, direction: -1 | 1): void {
    if (!doc.value) return
    const index = doc.value.layers.findIndex((layer) => layer.id === id)
    const next = index + direction
    if (index < 0 || next < 0 || next >= doc.value.layers.length) return
    const [layer] = doc.value.layers.splice(index, 1)
    doc.value.layers.splice(next, 0, layer)
    bump()
    commit('Порядок слоёв')
  }

  /**
   * Перетаскивание слоя на позицию targetId. sourceId перемещается так, чтобы
   * оказаться там, где сейчас находится targetId (как в списке, так и в стопке).
   */
  function reorderLayer(sourceId: string, targetId: string): void {
    if (!doc.value || sourceId === targetId) return
    const layers = doc.value.layers
    const from = layers.findIndex((layer) => layer.id === sourceId)
    const to = layers.findIndex((layer) => layer.id === targetId)
    if (from < 0 || to < 0) return
    const [layer] = layers.splice(from, 1)
    layers.splice(to, 0, layer)
    bump()
    commit('Порядок слоёв')
  }

  /**
   * Перетаскивание слоя на позицию targetId с direction ('before' или 'after').
   * layersTopFirst = reverse(layers), поэтому:
   * - 'before' в списке = 'после' в стопке = больший индекс
   * - 'after' в списке = 'перед' в стопке = меньший индекс
   */
  function dropLayer(sourceId: string, targetId: string, insertBefore: boolean): void {
    if (!doc.value || sourceId === targetId) return
    const layers = doc.value.layers
    const sourceIdx = layers.findIndex((l) => l.id === sourceId)
    const targetIdx = layers.findIndex((l) => l.id === targetId)
    if (sourceIdx < 0 || targetIdx < 0) return

    const [sourceLayer] = layers.splice(sourceIdx, 1)
    // 'before' в списке = 'после' в стопке → targetIdx + 1
    // 'after' в списке = 'перед' в стопке → targetIdx
    const targetInsertIdx = insertBefore ? targetIdx + 1 : targetIdx
    layers.splice(targetInsertIdx, 0, sourceLayer)
    bump()
    commit('Порядок слоёв')
  }

  function undo(): void {
    const state = history.undo()
    if (state) applySnapshot(state)
  }

  function redo(): void {
    const state = history.redo()
    if (state) applySnapshot(state)
  }

  function jumpTo(index: number): void {
    const state = history.jumpTo(index)
    if (state) {
      applySnapshot(state)
    }
  }

  function exportScheme(options: ExportOptions): ReturnType<typeof renderScheme> | null {
    if (!doc.value) return null
    return renderScheme(doc.value, palette.value, options)
  }

  async function exportAndDownload(options: ExportOptions): Promise<void> {
    const result = exportScheme(options)
    if (!result) return
    const stamp = new Date().toISOString().slice(0, 10)
    await downloadCanvas(result.canvas, `pixelman-${result.canvas.width}x${result.canvas.height}-${stamp}.png`)
    status.value = `Схема сохранена: ${result.usedColors.length} цветов, ${result.totalBeads} бусин`
  }

  function setStatus(message: string): void {
    status.value = message
  }

  /**
   * Запрашивает подтверждение перед заменой документа.
   * Если unsaved changes нет — выполняет action сразу.
   * Если есть — запоминает action в pendingAction (App.vue покажет модалку).
   */
  function confirmWithUnsavedChanges(action: () => void): void {
    if (hasUnsavedChanges.value) {
      pendingAction.value = action
    } else {
      action()
    }
  }

  /** Выполняет отложенное действие после подтверждения в модалке. */
  function executePendingAction(): void {
    const action = pendingAction.value
    pendingAction.value = null
    if (action) action()
  }

  /** Отменяет отложенное действие. */
  function cancelPendingAction(): void {
    pendingAction.value = null
  }

  /**
   * Атомарное сохранение + выполнение отложенного действия (B6).
   * Сохраняет → только при успехе выполняет pending action.
   */
  function saveAndProceed(): void {
    if (!doc.value) {
      // Нет документа — выполняем действие без сохранения
      executePendingAction()
      return
    }
    try {
      const json = serializeProject(doc.value)
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const stamp = new Date().toISOString().slice(0, 10)
      const link = document.createElement('a')
      link.href = url
      link.download = `project-${stamp}.pxm`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
      savedRevision = revision.value
      status.value = 'Проект сохранён'
      // Только при успехе выполняем отложенное действие
      executePendingAction()
    } catch {
      status.value = 'Ошибка сохранения'
    }
  }

  /**
   * Сохраняет текущий документ в файл `.pxm` через браузерный Download.
   */
  function saveProject(): void {
    if (!doc.value) return
    const json = serializeProject(doc.value)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const stamp = new Date().toISOString().slice(0, 10)
    const link = document.createElement('a')
    link.href = url
    link.download = `project-${stamp}.pxm`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    savedRevision = revision.value
    status.value = 'Проект сохранён'
  }

  /**
   * Открывает файл `.pxm` из диалога выбора файла и загружает документ.
   * Сбрасывает историю к одному шагу с новым документом.
   */
  function openProject(file: File): void {
    const reader = new FileReader()
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : reader.result?.toString()
      if (!text) return
      try {
        const restored = deserializeProject(text)
        doc.value = restored
        savedRevision = revision.value
        resetHistory('Открыт проект')
        bump()
        setZoom(clamp(1200 / restored.width, 1, 24))
        status.value = `Открыт проект: ${restored.width} × ${restored.height}, ${restored.layers.length} слоёв`
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        status.value = `Ошибка открытия: ${message}`
      }
    }
    reader.onerror = () => {
      status.value = 'Ошибка чтения файла'
    }
    reader.readAsText(file)
  }

  return {
    palette,
    doc,
    revision,
    tool,
    brushSize,
    selectedColor,
    zoom,
    showGrid,
    status,
    historyMeta,
    historyRevision,
    historyPreviews,
    canUndo,
    canRedo,
    activeLayer,
    docSize,
    newDocument,
    importFile,
    importLayer,
    beginStroke,
    paintTo,
    endStroke,
    fillAt,
    pickAt,
    addLayer,
    removeLayer,
    setActiveLayer,
    toggleLayerVisibility,
    setLayerOpacity,
    renameLayer,
    moveLayer,
    reorderLayer,
    dropLayer,
    undo,
    redo,
    jumpTo,
    setZoom,
    zoomIn,
    zoomOut,
    exportScheme,
    exportAndDownload,
    setStatus,
    commit,
    saveProject,
    openProject,
    hasUnsavedChanges,
    hasPendingAction,
    confirmWithUnsavedChanges,
    executePendingAction,
    cancelPendingAction,
    saveAndProceed,
  }
})
