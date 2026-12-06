import { nearestPaletteColor } from './color'
import { createDocument, getActiveLayer } from './document'
import type { PaletteColor, PixelDocument } from './types'

/**
 * Размещение изображения на холсте.
 *
 * `drawWidth`/`drawHeight` — размер картинки в клетках холста (одна клетка =
 * одна бусина). `offsetX`/`offsetY` — смещение её левого верхнего угла в
 * клетках; может быть отрицательным, чтобы сдвинуть картинку влево/вверх.
 * Всё, что выходит за пределы холста, обрезается.
 */
export interface Placement {
  drawWidth: number
  drawHeight: number
  offsetX: number
  offsetY: number
}

export interface RenderOptions {
  canvasWidth: number
  canvasHeight: number
  placement: Placement
  /** Приводить ли цвета к палитре страз. */
  quantize: boolean
  /** Пиксели с прозрачностью ниже порога считаются пустыми клетками. */
  alphaThreshold: number
}

export interface ImportOptions extends RenderOptions {
  /** Имя создаваемого слоя. */
  layerName?: string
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
 * Постобработка пикселей отрисованного холста: порог прозрачности и
 * (опционально) квантование под палитру. Чистая функция — удобна для тестов.
 */
export function processPixels(
  data: Uint8ClampedArray,
  palette: PaletteColor[],
  options: { quantize: boolean; alphaThreshold: number },
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data)
  const threshold = options.alphaThreshold
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] < threshold) {
      out[i] = 0
      out[i + 1] = 0
      out[i + 2] = 0
      out[i + 3] = 0
      continue
    }
    out[i + 3] = 255
    if (options.quantize) {
      const nearest = nearestPaletteColor({ r: out[i], g: out[i + 1], b: out[i + 2] }, palette)
      const [r, g, b] = nearest.color.rgb
      out[i] = r
      out[i + 1] = g
      out[i + 2] = b
    }
  }
  return out
}

/**
 * Отрисовывает изображение на холсте заданного размера с учётом масштаба и
 * смещения и возвращает RGBA-данные слоя (width*height*4). Браузерный
 * downscale усредняет цвета, поэтому получается предсказуемая мозаика.
 * Участки за пределами холста отбрасываются.
 */
export function renderBitmap(
  bitmap: ImageBitmap,
  palette: PaletteColor[],
  options: RenderOptions,
): Uint8ClampedArray {
  const canvasWidth = Math.max(1, Math.round(options.canvasWidth))
  const canvasHeight = Math.max(1, Math.round(options.canvasHeight))

  const canvas = document.createElement('canvas')
  canvas.width = canvasWidth
  canvas.height = canvasHeight
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Не удалось создать 2D-контекст')

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.clearRect(0, 0, canvasWidth, canvasHeight)

  const { drawWidth, drawHeight, offsetX, offsetY } = options.placement
  if (drawWidth > 0 && drawHeight > 0) {
    ctx.drawImage(bitmap, offsetX, offsetY, drawWidth, drawHeight)
  }

  const imageData = ctx.getImageData(0, 0, canvasWidth, canvasHeight)
  return processPixels(imageData.data, palette, options)
}

/**
 * Создаёт новый документ, размещая на нём изображение по заданному масштабу и
 * смещению. Размер холста не обязан совпадать с пропорциями картинки.
 */
export function importAsDocument(
  bitmap: ImageBitmap,
  palette: PaletteColor[],
  options: ImportOptions,
): ImportResult {
  const width = Math.max(1, Math.round(options.canvasWidth))
  const height = Math.max(1, Math.round(options.canvasHeight))
  const data = renderBitmap(bitmap, palette, { ...options, canvasWidth: width, canvasHeight: height })

  const doc = createDocument(width, height)
  const layer = getActiveLayer(doc)
  if (layer) {
    layer.data = data
    layer.name = options.layerName ?? 'Импорт'
  }

  return {
    doc,
    width,
    height,
    sourceWidth: bitmap.width,
    sourceHeight: bitmap.height,
  }
}
