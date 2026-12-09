<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useEditorStore } from '@/stores/editor'
import type { Placement } from '@/core/image'

const props = withDefaults(defineProps<{ file: File; mode?: 'new' | 'layer' }>(), {
  mode: 'new',
})
const emit = defineEmits<{ close: [] }>()

const store = useEditorStore()

/** Санитайзер: числовое поле → Math.max(1, Math.round(v)) если валидно, иначе fallback. */
function safeInt(v: unknown, fallback: number): number {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.max(1, Math.round(n)) : fallback
}

const sourceWidth = ref(0)
const sourceHeight = ref(0)
const canvasWidth = ref(100)
const canvasHeight = ref(100)
const drawWidth = ref(100)
const drawHeight = ref(100)
const offsetX = ref(0)
const offsetY = ref(0)
const keepRatio = ref(true)
const quantize = ref(true)
const alphaThreshold = ref(128)
const previewUrl = ref('')
const loading = ref(false)
const error = ref('')

const previewRef = ref<HTMLCanvasElement | null>(null)
// Масштаб превью подбираем так, чтобы канвас не разрастался на больших картинках.
const previewScale = computed(() => {
  const maxSide = Math.max(canvasWidth.value, canvasHeight.value, 1)
  return Math.max(1, Math.min(3, Math.floor(700 / maxSide)))
})

const isLayer = computed(() => props.mode === 'layer')
const doc = computed(() => store.doc)

const placement = computed<Placement>(() => ({
  drawWidth: Math.max(1, Math.round(drawWidth.value)),
  drawHeight: Math.max(1, Math.round(drawHeight.value)),
  offsetX: Math.round(offsetX.value),
  offsetY: Math.round(offsetY.value),
}))

const resultSummary = computed(
  () => `Холст ${canvasWidth.value} × ${canvasHeight.value}, картинка ${placement.value.drawWidth} × ${placement.value.drawHeight} @ (${placement.value.offsetX}, ${placement.value.offsetY})`,
)

function applyRatioFromWidth(): void {
  if (!keepRatio.value || !sourceWidth.value) return
  drawHeight.value = Math.max(1, Math.round(drawWidth.value * (sourceHeight.value / sourceWidth.value)))
}

function applyRatioFromHeight(): void {
  if (!keepRatio.value || !sourceHeight.value) return
  drawWidth.value = Math.max(1, Math.round(drawHeight.value * (sourceWidth.value / sourceHeight.value)))
}

function center(): void {
  offsetX.value = Math.round((canvasWidth.value - placement.value.drawWidth) / 2)
  offsetY.value = Math.round((canvasHeight.value - placement.value.drawHeight) / 2)
}

/** Подгоняет размер картинки под ширину холста и центрирует по вертикали. */
function fitWidth(): void {
  drawWidth.value = canvasWidth.value
  applyRatioFromWidth()
  offsetX.value = 0
  offsetY.value = Math.round((canvasHeight.value - drawHeight.value) / 2)
}

function fitHeight(): void {
  drawHeight.value = canvasHeight.value
  applyRatioFromHeight()
  offsetY.value = 0
  offsetX.value = Math.round((canvasWidth.value - drawWidth.value) / 2)
}

/** Вписать целиком так, чтобы картинка полностью поместилась в холст. */
function fitContain(): void {
  if (!sourceWidth.value || !sourceHeight.value) return
  const scale = Math.min(canvasWidth.value / sourceWidth.value, canvasHeight.value / sourceHeight.value)
  drawWidth.value = Math.max(1, Math.round(sourceWidth.value * scale))
  drawHeight.value = Math.max(1, Math.round(sourceHeight.value * scale))
  center()
}

function resetPlacement(): void {
  drawWidth.value = Math.max(1, Math.round(sourceWidth.value))
  drawHeight.value = Math.max(1, Math.round(sourceHeight.value))
  center()
}

function onCanvasSizeChange(): void {
  if (isLayer.value || !sourceWidth.value) return
  canvasWidth.value = Math.max(1, Math.round(canvasWidth.value))
  canvasHeight.value = Math.max(1, Math.round(canvasHeight.value))
  fitContain()
}

let previewImage: HTMLImageElement | null = null

function drawPreview(): void {
  const canvas = previewRef.value
  const img = previewImage
  if (!canvas || !img || !sourceWidth.value) return
  const scale = previewScale.value
  canvas.width = canvasWidth.value * scale
  canvas.height = canvasHeight.value * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  const p = placement.value
  ctx.drawImage(img, p.offsetX * scale, p.offsetY * scale, p.drawWidth * scale, p.drawHeight * scale)

  // Сетка бусин.
  if (scale >= 2) {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let x = 0; x <= canvasWidth.value; x++) {
      const px = Math.round(x * scale) + 0.5
      ctx.moveTo(px, 0)
      ctx.lineTo(px, canvas.height)
    }
    for (let y = 0; y <= canvasHeight.value; y++) {
      const py = Math.round(y * scale) + 0.5
      ctx.moveTo(0, py)
      ctx.lineTo(canvas.width, py)
    }
    ctx.stroke()
  }
}

watch([placement, canvasWidth, canvasHeight, previewScale], () => drawPreview())

// ── Перетаскивание картинки мышью ─────────────────────────────────────────
const dragging = ref(false)
let dragStartCellX = 0
let dragStartCellY = 0
let dragStartOffsetX = 0
let dragStartOffsetY = 0

/** Координаты клетки под указателем с учётом object-fit: contain у канваса. */
function cellFromPreview(event: PointerEvent): { x: number; y: number } | null {
  const canvas = previewRef.value
  if (!canvas) return null
  const rect = canvas.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null
  const contentScale = Math.min(rect.width / canvas.width, rect.height / canvas.height)
  const contentW = canvas.width * contentScale
  const contentH = canvas.height * contentScale
  const left = rect.left + (rect.width - contentW) / 2
  const top = rect.top + (rect.height - contentH) / 2
  const px = (event.clientX - left) / contentScale
  const py = (event.clientY - top) / contentScale
  return { x: px / previewScale.value, y: py / previewScale.value }
}

function onPreviewPointerDown(event: PointerEvent): void {
  if (event.button !== 0) return
  const cell = cellFromPreview(event)
  if (!cell) return
  event.preventDefault()
  dragging.value = true
  dragStartCellX = cell.x
  dragStartCellY = cell.y
  dragStartOffsetX = offsetX.value
  dragStartOffsetY = offsetY.value
  previewRef.value?.setPointerCapture(event.pointerId)
}

function onPreviewPointerMove(event: PointerEvent): void {
  if (!dragging.value) return
  const cell = cellFromPreview(event)
  if (!cell) return
  offsetX.value = Math.round(dragStartOffsetX + (cell.x - dragStartCellX))
  offsetY.value = Math.round(dragStartOffsetY + (cell.y - dragStartCellY))
}

function onPreviewPointerUp(event: PointerEvent): void {
  if (!dragging.value) return
  dragging.value = false
  if (previewRef.value?.hasPointerCapture(event.pointerId)) {
    previewRef.value.releasePointerCapture(event.pointerId)
  }
}

/** Колесо над превью меняет размер картинки (масштаб). */
function onPreviewWheel(event: WheelEvent): void {
  event.preventDefault()
  const factor = event.deltaY < 0 ? 1.1 : 1 / 1.1
  const nextW = Math.max(1, Math.round(drawWidth.value * factor))
  const nextH = Math.max(1, Math.round(drawHeight.value * factor))
  if (keepRatio.value && sourceWidth.value) {
    drawWidth.value = nextW
    applyRatioFromWidth()
  } else {
    drawWidth.value = nextW
    drawHeight.value = nextH
  }
}

onMounted(async () => {
  previewUrl.value = URL.createObjectURL(props.file)
  try {
    const bitmap = await createImageBitmap(props.file)
    sourceWidth.value = bitmap.width
    sourceHeight.value = bitmap.height
    bitmap.close()

    if (isLayer.value && doc.value) {
      canvasWidth.value = doc.value.width
      canvasHeight.value = doc.value.height
    } else {
      canvasWidth.value = Math.min(120, Math.max(8, sourceWidth.value))
      canvasHeight.value = Math.max(
        1,
        Math.round(canvasWidth.value * (sourceHeight.value / sourceWidth.value)),
      )
    }
    resetPlacement()

    previewImage = new Image()
    previewImage.onload = () => drawPreview()
    previewImage.src = previewUrl.value
  } catch {
    error.value = 'Не удалось прочитать изображение'
  }
})

onBeforeUnmount(() => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
})

async function confirm(): Promise<void> {
  if (placement.value.drawWidth < 1 || placement.value.drawHeight < 1) {
    error.value = 'Размер картинки должен быть не меньше 1 клетки'
    return
  }
  loading.value = true
  error.value = ''
  try {
    const request = {
      canvasWidth: safeInt(canvasWidth.value, 100),
      canvasHeight: safeInt(canvasHeight.value, 100),
      placement: placement.value,
      quantize: quantize.value,
      alphaThreshold: alphaThreshold.value,
    }
    if (isLayer.value) await store.importLayer(props.file, request)
    else await store.importFile(props.file, request)
    emit('close')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Ошибка импорта'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal modal-wide">
      <h2>{{ isLayer ? 'Импорт слоя' : 'Импорт изображения' }}</h2>
      <p class="subtitle">
        Размер холста задаётся в бусинах и не обязан совпадать с пропорциями картинки. Масштаб и
        смещение задаются в клетках; всё, что выходит за холст, отбрасывается.
      </p>

      <div class="import-layout">
        <div class="import-preview">
          <canvas
            ref="previewRef"
            class="import-canvas"
            :class="{ dragging }"
            @pointerdown="onPreviewPointerDown"
            @pointermove="onPreviewPointerMove"
            @pointerup="onPreviewPointerUp"
            @pointercancel="onPreviewPointerUp"
            @wheel="onPreviewWheel"
          />
          <div class="hint">Перетащите картинку мышью, чтобы задать положение. Колесо — масштаб.</div>
          <div class="hint">{{ resultSummary }}</div>
        </div>

        <div class="import-controls">
          <div class="field-row">
            <div class="field">
              <label>Холст, ширина (бусин)</label>
              <input
                v-model.number="canvasWidth"
                type="number"
                min="1"
                max="1000"
                :disabled="isLayer"
                @change="onCanvasSizeChange"
              />
            </div>
            <div class="field">
              <label>Холст, высота (бусин)</label>
              <input
                v-model.number="canvasHeight"
                type="number"
                min="1"
                max="1000"
                :disabled="isLayer"
                @change="onCanvasSizeChange"
              />
            </div>
          </div>

          <div class="field">
            <label class="checkbox">
              <input v-model="keepRatio" type="checkbox" />
              Сохранять пропорции картинки
            </label>
          </div>

          <div class="field-row">
            <div class="field">
              <label>Картинка, ширина (кл.)</label>
              <input v-model.number="drawWidth" type="number" min="1" max="4000" @change="applyRatioFromWidth" />
            </div>
            <div class="field">
              <label>Картинка, высота (кл.)</label>
              <input v-model.number="drawHeight" type="number" min="1" max="4000" @change="applyRatioFromHeight" />
            </div>
          </div>

          <div class="field-row">
            <div class="field">
              <label>Смещение X (кл.)</label>
              <input v-model.number="offsetX" type="number" step="1" />
            </div>
            <div class="field">
              <label>Смещение Y (кл.)</label>
              <input v-model.number="offsetY" type="number" step="1" />
            </div>
          </div>

          <div class="import-presets">
            <button @click="fitWidth">Вписать по ширине</button>
            <button @click="fitHeight">По высоте</button>
            <button @click="fitContain">Вписать целиком</button>
            <button @click="resetPlacement">Как есть (1:1)</button>
            <button @click="center">По центру</button>
          </div>

          <div class="field">
            <label class="checkbox">
              <input v-model="quantize" type="checkbox" />
              Подобрать ближайшие цвета палитры DMC
            </label>
          </div>

          <div class="field">
            <label>Порог прозрачности: {{ alphaThreshold }}</label>
            <input v-model.number="alphaThreshold" type="range" min="0" max="255" step="1" />
          </div>
        </div>
      </div>

      <div v-if="error" class="error">{{ error }}</div>

      <div class="modal-actions">
        <button :disabled="loading" @click="emit('close')">Отмена</button>
        <button class="primary" :disabled="loading || !sourceWidth" @click="confirm">
          {{ loading ? 'Обработка…' : isLayer ? 'Добавить слой' : 'Импортировать' }}
        </button>
      </div>
    </div>
  </div>
</template>
