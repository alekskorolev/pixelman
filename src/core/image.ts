import { nearestPaletteColor } from './color'
import { createDocument, getActiveLayer } from './document'
import type { PaletteColor, PixelDocument } from './types'

export interface ImportOptions {
  /** Ширина будущей схемы в бусинах. */
  targetWidth: number
  /** Приводить ли цвета к палитре страз. */
  quantize: boolean
  /** Пиксели с прозрачностью ниже порога считаются пустыми клетками. */
  alphaThreshold: number
}

export interface ImportResult {
  doc: PixelDocument
  width: number
  height: number
  sourceWidth: number
  sourceHeight: number
}

export async function loadImageFile(file: File): Promise<ImageBitmap> {
  return createImageBitmap(file)
}

/**
 * Уменьшает изображение до сетки бусин. Браузерный downscale сам усредняет
 * цвета, что даёт мягкий и предсказуемый результат. Затем (опционально)
 * каждый пиксель заменяется на ближайший цвет палитры.
 */
export function pixelateBitmap(
  bitmap: ImageBitmap,
  palette: PaletteColor[],
  options: ImportOptions,
): ImportResult {
  const targetWidth = Math.max(1, Math.round(options.targetWidth))
  const ratio = bitmap.height / bitmap.width
  const targetHeight = Math.max(1, Math.round(targetWidth * ratio))

  const canvas = document.createElement('canvas')
  canvas.width = targetWidth
  canvas.height = targetHeight
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Не удалось создать 2D-контекст')

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight)

  const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight)
  const data = imageData.data
  const threshold = options.alphaThreshold

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < threshold) {
      data[i] = 0
      data[i + 1] = 0
      data[i + 2] = 0
      data[i + 3] = 0
      continue
    }
    data[i + 3] = 255
    if (options.quantize) {
      const nearest = nearestPaletteColor(
        { r: data[i], g: data[i + 1], b: data[i + 2] },
        palette,
      )
      const [r, g, b] = nearest.color.rgb
      data[i] = r
      data[i + 1] = g
      data[i + 2] = b
    }
  }

  const doc = createDocument(targetWidth, targetHeight)
  const layer = getActiveLayer(doc)
  if (layer) {
    layer.data = new Uint8ClampedArray(data)
    layer.name = 'Импорт'
  }

  return {
    doc,
    width: targetWidth,
    height: targetHeight,
    sourceWidth: bitmap.width,
    sourceHeight: bitmap.height,
  }
}
