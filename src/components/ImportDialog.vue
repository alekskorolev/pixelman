<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useEditorStore } from '@/stores/editor'

const props = defineProps<{ file: File }>()
const emit = defineEmits<{ close: [] }>()

const store = useEditorStore()

const sourceWidth = ref(0)
const sourceHeight = ref(0)
const targetWidth = ref(100)
const quantize = ref(true)
const alphaThreshold = ref(128)
const previewUrl = ref('')
const loading = ref(false)
const error = ref('')

const resultHeight = computed(() => {
  if (!sourceWidth.value || !sourceHeight.value) return 0
  return Math.max(1, Math.round(targetWidth.value * (sourceHeight.value / sourceWidth.value)))
})

onMounted(async () => {
  previewUrl.value = URL.createObjectURL(props.file)
  try {
    const bitmap = await createImageBitmap(props.file)
    sourceWidth.value = bitmap.width
    sourceHeight.value = bitmap.height
    targetWidth.value = Math.min(120, Math.max(8, bitmap.width))
    bitmap.close()
  } catch {
    error.value = 'Не удалось прочитать изображение'
  }
})

onBeforeUnmount(() => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
})

async function confirm(): Promise<void> {
  if (targetWidth.value < 2) {
    error.value = 'Ширина схемы должна быть не меньше 2 бусин'
    return
  }
  loading.value = true
  error.value = ''
  try {
    await store.importFile(props.file, {
      targetWidth: targetWidth.value,
      quantize: quantize.value,
      alphaThreshold: alphaThreshold.value,
    })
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
    <div class="modal">
      <h2>Импорт изображения</h2>
      <p class="subtitle">
        Картинка уменьшится до сетки бусин. Выберите ширину схемы — высота подстроится по пропорциям.
      </p>

      <img v-if="previewUrl" class="preview-image" :src="previewUrl" alt="Предпросмотр" />

      <div class="field-row">
        <div class="field">
          <label>Исходник</label>
          <input :value="sourceWidth ? `${sourceWidth} × ${sourceHeight} px` : '…'" readonly />
        </div>
        <div class="field">
          <label>Схема</label>
          <input
            :value="sourceWidth ? `${targetWidth} × ${resultHeight} бусин` : '…'"
            readonly
          />
        </div>
      </div>

      <div class="field">
        <label>Ширина схемы (бусин): {{ targetWidth }}</label>
        <input v-model.number="targetWidth" type="range" min="8" max="400" step="1" />
      </div>

      <div class="field">
        <label class="checkbox">
          <input v-model="quantize" type="checkbox" />
          Подобрать ближайшие цвета палитры DMC
        </label>
      </div>

      <div class="field">
        <label>Порог прозрачности: {{ alphaThreshold }} (пиксели прозрачнее станут пустыми)</label>
        <input v-model.number="alphaThreshold" type="range" min="0" max="255" step="1" />
      </div>

      <div v-if="error" class="error">{{ error }}</div>

      <div class="modal-actions">
        <button :disabled="loading" @click="emit('close')">Отмена</button>
        <button class="primary" :disabled="loading || !sourceWidth" @click="confirm">
          {{ loading ? 'Обработка…' : 'Импортировать' }}
        </button>
      </div>
    </div>
  </div>
</template>
