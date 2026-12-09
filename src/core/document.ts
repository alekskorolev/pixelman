import type { DocumentSnapshot, Layer, PixelDocument, RGBA } from './types'

let idCounter = 0

/**
 * Генератор уникальных ID.
 * Использует crypto.randomUUID если доступен, иначе fallback на timestamp + counter.
 */
function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  idCounter += 1
  return `${Date.now().toString(36)}_${idCounter.toString(36)}`
}

export function newId(prefix = 'id'): string {
  return `${prefix}_${generateId()}`
}

export function createLayer(
  width: number,
  height: number,
  name: string,
  data?: Uint8ClampedArray,
): Layer {
  return {
    id: newId('layer'),
    name,
    visible: true,
    opacity: 1,
    data: data ?? new Uint8ClampedArray(width * height * 4),
  }
}

export function createDocument(width: number, height: number): PixelDocument {
  const layer = createLayer(width, height, 'Слой 1')
  return {
    width,
    height,
    layers: [layer],
    activeLayerId: layer.id,
  }
}

export function getActiveLayer(doc: PixelDocument): Layer | undefined {
  return doc.layers.find((layer) => layer.id === doc.activeLayerId)
}

export function getLayer(doc: PixelDocument, id: string): Layer | undefined {
  return doc.layers.find((layer) => layer.id === id)
}

export function cloneLayer(layer: Layer): Layer {
  return { ...layer, data: new Uint8ClampedArray(layer.data) }
}

export function snapshotDocument(doc: PixelDocument): DocumentSnapshot {
  return {
    width: doc.width,
    height: doc.height,
    layers: doc.layers.map(cloneLayer),
    activeLayerId: doc.activeLayerId,
  }
}

export function restoreDocument(snapshot: DocumentSnapshot): PixelDocument {
  return {
    width: snapshot.width,
    height: snapshot.height,
    layers: snapshot.layers.map(cloneLayer),
    activeLayerId: snapshot.activeLayerId,
  }
}

export function getPixel(layer: Layer, width: number, x: number, y: number): RGBA {
  const offset = (y * width + x) * 4
  return {
    r: layer.data[offset],
    g: layer.data[offset + 1],
    b: layer.data[offset + 2],
    a: layer.data[offset + 3],
  }
}

export function setPixel(
  layer: Layer,
  width: number,
  height: number,
  x: number,
  y: number,
  color: RGBA,
): boolean {
  if (x < 0 || y < 0 || x >= width || y >= height) return false
  const offset = (y * width + x) * 4
  const data = layer.data
  if (
    data[offset] === color.r &&
    data[offset + 1] === color.g &&
    data[offset + 2] === color.b &&
    data[offset + 3] === color.a
  ) {
    return false
  }
  data[offset] = color.r
  data[offset + 1] = color.g
  data[offset + 2] = color.b
  data[offset + 3] = color.a
  return true
}

/** Рисует квадратную кисть size×size с центром в (cx, cy). */
export function paintBrush(
  layer: Layer,
  width: number,
  height: number,
  cx: number,
  cy: number,
  color: RGBA,
  size: number,
): boolean {
  const radius = Math.floor((Math.max(1, size) - 1) / 2)
  const start = -radius
  const end = size - 1 - radius
  let changed = false
  for (let dy = start; dy <= end; dy++) {
    for (let dx = start; dx <= end; dx++) {
      if (setPixel(layer, width, height, cx + dx, cy + dy, color)) changed = true
    }
  }
  return changed
}

/** Все клетки на отрезке (алгоритм Брезенхэма) — чтобы кисть не оставляла разрывов.
 * Концы отрезка clamp'ятся к размерам холста, чтобы кисть всегда дотягивала до курсора. */
export function linePoints(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width?: number,
  height?: number,
): Array<[number, number]> {
  // B10: clamp концов к размерам холста (если заданы)
  const cx0 = width !== undefined ? Math.max(0, Math.min(width - 1, Math.round(x0))) : x0
  const cy0 = height !== undefined ? Math.max(0, Math.min(height - 1, Math.round(y0))) : y0
  const cx1 = width !== undefined ? Math.max(0, Math.min(width - 1, Math.round(x1))) : x1
  const cy1 = height !== undefined ? Math.max(0, Math.min(height - 1, Math.round(y1))) : y1
  const points: Array<[number, number]> = []
  let x = cx0
  let y = cy0
  const dx = Math.abs(cx1 - cx0)
  const dy = Math.abs(cy1 - cy0)
  const sx = cx0 < cx1 ? 1 : -1
  const sy = cy0 < cy1 ? 1 : -1
  let err = dx - dy

  // Ограничитель на случай экстремальных координат.
  for (let guard = 0; guard < 100000; guard++) {
    points.push([x, y])
    if (x === cx1 && y === cy1) break
    const e2 = 2 * err
    if (e2 > -dy) {
      err -= dy
      x += sx
    }
    if (e2 < dx) {
      err += dx
      y += sy
    }
  }
  return points
}

/** Заливка области одинакового цвета. Возвращает true, если что-то изменилось. */
export function floodFill(
  layer: Layer,
  width: number,
  height: number,
  x: number,
  y: number,
  color: RGBA,
): boolean {
  if (x < 0 || y < 0 || x >= width || y >= height) return false
  const target = getPixel(layer, width, x, y)
  if (
    target.r === color.r &&
    target.g === color.g &&
    target.b === color.b &&
    target.a === color.a
  ) {
    return false
  }

  const stack: number[] = [y * width + x]
  const data = layer.data
  let changed = false

  while (stack.length > 0) {
    const index = stack.pop() as number
    const px = index % width
    const py = (index - px) / width
    const offset = index * 4
    if (
      data[offset] !== target.r ||
      data[offset + 1] !== target.g ||
      data[offset + 2] !== target.b ||
      data[offset + 3] !== target.a
    ) {
      continue
    }
    data[offset] = color.r
    data[offset + 1] = color.g
    data[offset + 2] = color.b
    data[offset + 3] = color.a
    changed = true

    if (px > 0) stack.push(index - 1)
    if (px < width - 1) stack.push(index + 1)
    if (py > 0) stack.push(index - width)
    if (py < height - 1) stack.push(index + width)
  }
  return changed
}

/** Цвет верхнего видимого непрозрачного слоя в клетке — для пипетки. */
export function pickTopColor(doc: PixelDocument, x: number, y: number): RGBA | null {
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const layer = doc.layers[i]
    if (!layer.visible || layer.opacity <= 0) continue
    const pixel = getPixel(layer, doc.width, x, y)
    if (pixel.a > 0) return pixel
  }
  return null
}

/** Собирает все видимые слои в одно изображение с учётом прозрачности слоёв. */
export function compositeImageData(doc: PixelDocument): ImageData {
  const { width, height } = doc
  const out = new Uint8ClampedArray(width * height * 4)
  const pixels = width * height

  for (const layer of doc.layers) {
    if (!layer.visible || layer.opacity <= 0) continue
    const data = layer.data
    const opacity = layer.opacity
    for (let i = 0; i < pixels; i++) {
      const offset = i * 4
      const srcAlpha = (data[offset + 3] / 255) * opacity
      if (srcAlpha <= 0) continue
      const dstAlpha = out[offset + 3] / 255
      const outAlpha = srcAlpha + dstAlpha * (1 - srcAlpha)
      if (outAlpha <= 0) continue
      out[offset] = (data[offset] * srcAlpha + out[offset] * dstAlpha * (1 - srcAlpha)) / outAlpha
      out[offset + 1] =
        (data[offset + 1] * srcAlpha + out[offset + 1] * dstAlpha * (1 - srcAlpha)) / outAlpha
      out[offset + 2] =
        (data[offset + 2] * srcAlpha + out[offset + 2] * dstAlpha * (1 - srcAlpha)) / outAlpha
      out[offset + 3] = outAlpha * 255
    }
  }

  return new ImageData(out, width, height)
}
