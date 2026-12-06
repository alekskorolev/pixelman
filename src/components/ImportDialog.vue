<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useEditorStore } from '@/stores/editor'
import type { Placement } from '@/core/image'

const props = withDefaults(defineProps<{ file: File; mode?: 'new' | 'layer' }>(), {
  mode: 'new',
})
const emit = defineEmits<{ close: [] }>()

const store = useEditorStore()

const sourceWidth = ref(0)
const sourceHeight = ref(0)
const sourceRatio = ref(1)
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
const previewScale = 2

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
  const scale = previewScale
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

watch([placement, canvasWidth, canvasHeight], () => drawPreview())

onMounted(async () => {
  previewUrl.value = URL.createObjectURL(props.file)
  try {
    const bitmap = await createImageBitmap(props.file)
    sourceWidth.value = bitmap.width
    sourceHeight.value = bitmap.height
    sourceRatio.value = bitmap.height / bitmap.width
    bitmap.close()

    if (isLayer.value && doc.value) {
      canvasWidth.value = doc.value.width
      canvasHeight.value = doc.value.height
    } else {
      canvasWidth.value = Math.min(120, Math.max(8, sourceWidth.value))
      canvasHeight.value = Math.max(1, Math.round(canvasWidth.value * sourceRatio.value))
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
      canvasWidth: canvasWidth.value,
      canvasHeight: canvasHeight.value,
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
          <canvas ref="previewRef" class="import-canvas" />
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
            <button @click="resetPlacement">1:1</button>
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
