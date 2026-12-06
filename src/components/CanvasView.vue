<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useEditorStore } from '@/stores/editor'
import { compositeImageData } from '@/core/document'
import { clamp } from '@/core/color'

const store = useEditorStore()
const canvasRef = ref<HTMLCanvasElement | null>(null)
const scrollRef = ref<HTMLDivElement | null>(null)
const drawing = ref(false)

const stageStyle = computed(() => {
  const doc = store.doc
  if (!doc) return {}
  return {
    width: `${doc.width * store.zoom}px`,
    height: `${doc.height * store.zoom}px`,
  }
})

const gridStyle = computed(() => ({
  backgroundSize: `${store.zoom}px ${store.zoom}px`,
  display: store.showGrid && store.zoom >= 4 ? 'block' : 'none',
}))

const cursor = computed(() => {
  if (store.tool === 'picker') return 'copy'
  return 'crosshair'
})

function draw(): void {
  const canvas = canvasRef.value
  const doc = store.doc
  if (!canvas) return
  if (!doc) {
    const ctx = canvas.getContext('2d')
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height)
    return
  }
  if (canvas.width !== doc.width) canvas.width = doc.width
  if (canvas.height !== doc.height) canvas.height = doc.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.putImageData(compositeImageData(doc), 0, 0)
}

function fitToWindow(): void {
  const el = scrollRef.value
  const doc = store.doc
  if (!el || !doc) return
  const availableWidth = el.clientWidth - 56
  const availableHeight = el.clientHeight - 56
  const zoom = Math.min(availableWidth / doc.width, availableHeight / doc.height)
  store.setZoom(clamp(zoom, 0.2, 40))
}

function cellFromEvent(event: PointerEvent): { x: number; y: number } | null {
  const doc = store.doc
  const canvas = canvasRef.value
  if (!doc || !canvas) return null
  const rect = canvas.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null
  const x = Math.floor(((event.clientX - rect.left) / rect.width) * doc.width)
  const y = Math.floor(((event.clientY - rect.top) / rect.height) * doc.height)
  if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return null
  return { x, y }
}

function onPointerDown(event: PointerEvent): void {
  if (event.button !== 0) return
  const cell = cellFromEvent(event)
  if (!cell) return
  event.preventDefault()

  if (store.tool === 'picker') {
    store.pickAt(cell.x, cell.y)
    return
  }
  if (store.tool === 'fill') {
    store.fillAt(cell.x, cell.y)
    return
  }

  drawing.value = true
  canvasRef.value?.setPointerCapture(event.pointerId)
  store.beginStroke()
  store.paintTo(cell.x, cell.y)
}

function onPointerMove(event: PointerEvent): void {
  if (!drawing.value) return
  const cell = cellFromEvent(event)
  if (!cell) return
  store.paintTo(cell.x, cell.y)
}

function onPointerUp(event: PointerEvent): void {
  if (!drawing.value) return
  drawing.value = false
  store.endStroke()
  if (canvasRef.value?.hasPointerCapture(event.pointerId)) {
    canvasRef.value.releasePointerCapture(event.pointerId)
  }
}

function onWheel(event: WheelEvent): void {
  if (!event.ctrlKey && !event.metaKey) return
  event.preventDefault()
  const doc = store.doc
  const canvas = canvasRef.value
  const el = scrollRef.value
  if (!doc || !canvas || !el) return

  const rect = canvas.getBoundingClientRect()
  const localX = event.clientX - rect.left
  const localY = event.clientY - rect.top
  const docX = localX / store.zoom
  const docY = localY / store.zoom

  const factor = event.deltaY < 0 ? 1.2 : 1 / 1.2
  const nextZoom = clamp(store.zoom * factor, 0.2, 64)
  store.setZoom(nextZoom)

  nextTick(() => {
    const elRect = el.getBoundingClientRect()
    el.scrollLeft = docX * nextZoom - (event.clientX - elRect.left)
    el.scrollTop = docY * nextZoom - (event.clientY - elRect.top)
  })
}

watch(
  () => store.revision,
  () => draw(),
)
watch(
  () => store.doc,
  () => nextTick(draw),
)
onMounted(() => draw())
onBeforeUnmount(() => {
  drawing.value = false
})
</script>

<template>
  <div class="canvas-area">
    <div ref="scrollRef" class="canvas-scroll">
      <div v-if="store.doc" class="canvas-stage" :style="stageStyle">
        <canvas
          ref="canvasRef"
          :style="{ width: stageStyle.width, height: stageStyle.height, cursor }"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
          @wheel="onWheel"
          @contextmenu.prevent
        />
        <div class="grid-overlay" :style="gridStyle" />
      </div>
    </div>

    <div v-if="!store.doc" class="canvas-empty">
      <strong>Холст пуст</strong>
      <span>Загрузите изображение или создайте новый холст, чтобы начать</span>
    </div>

    <div v-if="store.doc" class="zoom-controls">
      <button title="Уменьшить" @click="store.zoomOut()">−</button>
      <span class="zoom-value">{{ Math.round(store.zoom * 100) }}%</span>
      <button title="Увеличить" @click="store.zoomIn()">+</button>
      <button title="Вписать в окно" @click="fitToWindow">Вписать</button>
    </div>
  </div>
</template>
