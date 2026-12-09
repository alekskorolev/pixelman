import { describe, it, expect } from 'vitest'
import {
  compositeImageData,
  createDocument,
  createLayer,
  floodFill,
  getActiveLayer,
  getLayer,
  getPixel,
  linePoints,
  paintBrush,
  pickTopColor,
  restoreDocument,
  setPixel,
  snapshotDocument,
} from './document'
import type { Layer, PixelDocument, RGBA } from './types'

const RED: RGBA = { r: 255, g: 0, b: 0, a: 255 }
const BLUE: RGBA = { r: 0, g: 0, b: 255, a: 255 }
const CLEAR: RGBA = { r: 0, g: 0, b: 0, a: 0 }

function pixelAt(layer: Layer, width: number, x: number, y: number): number[] {
  const offset = (y * width + x) * 4
  return [layer.data[offset], layer.data[offset + 1], layer.data[offset + 2], layer.data[offset + 3]]
}

describe('createLayer / createDocument', () => {
  it('слой прозрачный и видимый по умолчанию', () => {
    const layer = createLayer(4, 3, 'Слой')
    expect(layer.data.length).toBe(4 * 3 * 4)
    expect(layer.visible).toBe(true)
    expect(layer.opacity).toBe(1)
    expect(layer.data.every((v) => v === 0)).toBe(true)
  })

  it('документ содержит один активный слой', () => {
    const doc = createDocument(5, 5)
    expect(doc.width).toBe(5)
    expect(doc.height).toBe(5)
    expect(doc.layers).toHaveLength(1)
    expect(doc.activeLayerId).toBe(doc.layers[0].id)
  })

  it('id слоёв уникальны', () => {
    const a = createLayer(1, 1, 'a')
    const b = createLayer(1, 1, 'b')
    expect(a.id).not.toBe(b.id)
  })
})

describe('getLayer / getActiveLayer', () => {
  it('находит слой по id и активный слой', () => {
    const doc = createDocument(2, 2)
    expect(getActiveLayer(doc)?.id).toBe(doc.activeLayerId)
    expect(getLayer(doc, doc.layers[0].id)?.id).toBe(doc.layers[0].id)
    expect(getLayer(doc, 'нет-такого')).toBeUndefined()
  })
})

describe('setPixel', () => {
  it('пишет пиксель и возвращает true при изменении', () => {
    const layer = createLayer(2, 2, 'l')
    expect(setPixel(layer, 2, 2, 1, 1, RED)).toBe(true)
    expect(pixelAt(layer, 2, 1, 1)).toEqual([255, 0, 0, 255])
  })

  it('возвращает false, если цвет не изменился', () => {
    const layer = createLayer(2, 2, 'l')
    setPixel(layer, 2, 2, 0, 0, RED)
    expect(setPixel(layer, 2, 2, 0, 0, RED)).toBe(false)
  })

  it('игнорирует координаты вне холста', () => {
    const layer = createLayer(2, 2, 'l')
    expect(setPixel(layer, 2, 2, -1, 0, RED)).toBe(false)
    expect(setPixel(layer, 2, 2, 2, 0, RED)).toBe(false)
    expect(setPixel(layer, 2, 2, 0, 5, RED)).toBe(false)
  })

  it('getPixel читает записанный цвет', () => {
    const layer = createLayer(2, 2, 'l')
    setPixel(layer, 2, 2, 0, 1, BLUE)
    expect(getPixel(layer, 2, 0, 1)).toEqual(BLUE)
  })
})

describe('paintBrush', () => {
  it('кисть 1×1 красит одну клетку', () => {
    const layer = createLayer(5, 5, 'l')
    paintBrush(layer, 5, 5, 2, 2, RED, 1)
    expect(pixelAt(layer, 5, 2, 2)).toEqual([255, 0, 0, 255])
    expect(pixelAt(layer, 5, 1, 2)).toEqual([0, 0, 0, 0])
  })

  it('кисть 3×3 красит 9 клеток', () => {
    const layer = createLayer(5, 5, 'l')
    paintBrush(layer, 5, 5, 2, 2, RED, 3)
    let painted = 0
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 5; x++) {
        if (pixelAt(layer, 5, x, y)[3] === 255) painted++
      }
    }
    expect(painted).toBe(9)
  })

  it('обрезает кисть на границе холста', () => {
    const layer = createLayer(3, 3, 'l')
    expect(() => paintBrush(layer, 3, 3, 0, 0, RED, 3)).not.toThrow()
    expect(pixelAt(layer, 3, 0, 0)).toEqual([255, 0, 0, 255])
  })

  it('возвращает true, если что-то изменилось', () => {
    const layer = createLayer(3, 3, 'l')
    expect(paintBrush(layer, 3, 3, 1, 1, RED, 1)).toBe(true)
    expect(paintBrush(layer, 3, 3, 1, 1, RED, 1)).toBe(false)
  })
})

describe('linePoints', () => {
  it('горизонтальная линия содержит все клетки', () => {
    expect(linePoints(0, 0, 3, 0)).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
    ])
  })

  it('диагональ без разрывов', () => {
    const points = linePoints(0, 0, 2, 2)
    expect(points[0]).toEqual([0, 0])
    expect(points.at(-1)).toEqual([2, 2])
    expect(points).toHaveLength(3)
  })

  it('линия из одной точки', () => {
    expect(linePoints(5, 5, 5, 5)).toEqual([[5, 5]])
  })

  it('B10: clamp концов к размерам холста', () => {
    // x1=10 выходит за width=5 → clamp до 4, линия доходит до (4,0)
    const points = linePoints(0, 0, 10, 0, 5, 5)
    expect(points[0]).toEqual([0, 0])
    expect(points.at(-1)).toEqual([4, 0])
    // Должна содержать все точки от 0 до 4 по X
    expect(points).toHaveLength(5)
  })

  it('B10: отрицательные координаты clamp до 0', () => {
    expect(linePoints(-5, -3, 3, 3, 10, 10)).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ])
  })

  it('B10: без width/height — без clamp (старое поведение)', () => {
    expect(linePoints(0, 0, 3, 0)).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
    ])
  })
})

describe('floodFill', () => {
  it('заливает связную область', () => {
    const layer = createLayer(3, 3, 'l')
    // Граница из синего по периметру.
    for (let x = 0; x < 3; x++) {
      setPixel(layer, 3, 3, x, 0, BLUE)
      setPixel(layer, 3, 3, x, 2, BLUE)
    }
    setPixel(layer, 3, 3, 0, 1, BLUE)
    setPixel(layer, 3, 3, 2, 1, BLUE)
    // Центр прозрачный.
    expect(floodFill(layer, 3, 3, 1, 1, RED)).toBe(true)
    expect(pixelAt(layer, 3, 1, 1)).toEqual([255, 0, 0, 255])
    // Граница не тронута.
    expect(pixelAt(layer, 3, 0, 0)).toEqual([0, 0, 255, 255])
  })

  it('возвращает false, если цвет совпадает', () => {
    const layer = createLayer(2, 2, 'l')
    expect(floodFill(layer, 2, 2, 0, 0, CLEAR)).toBe(false)
  })

  it('игнорирует координаты вне холста', () => {
    const layer = createLayer(2, 2, 'l')
    expect(floodFill(layer, 2, 2, -1, 0, RED)).toBe(false)
  })
})

describe('pickTopColor', () => {
  it('берёт цвет верхнего непрозрачного слоя', () => {
    const doc = createDocument(2, 2)
    const bottom = doc.layers[0]
    const top = createLayer(2, 2, 'top')
    doc.layers.push(top)
    setPixel(bottom, 2, 2, 0, 0, RED)
    setPixel(top, 2, 2, 0, 0, BLUE)
    expect(pickTopColor(doc, 0, 0)).toEqual(BLUE)
  })

  it('пропускает прозрачный верхний слой', () => {
    const doc = createDocument(2, 2)
    const bottom = doc.layers[0]
    const top = createLayer(2, 2, 'top')
    doc.layers.push(top)
    setPixel(bottom, 2, 2, 0, 0, RED)
    expect(pickTopColor(doc, 0, 0)).toEqual(RED)
  })

  it('пропускает скрытые и нулевой прозрачности слои', () => {
    const doc = createDocument(2, 2)
    setPixel(doc.layers[0], 2, 2, 0, 0, RED)
    const hidden = createLayer(2, 2, 'hidden')
    hidden.visible = false
    setPixel(hidden, 2, 2, 0, 0, BLUE)
    doc.layers.push(hidden)
    const transparent = createLayer(2, 2, 'transparent')
    transparent.opacity = 0
    setPixel(transparent, 2, 2, 0, 0, BLUE)
    doc.layers.push(transparent)
    expect(pickTopColor(doc, 0, 0)).toEqual(RED)
  })

  it('возвращает null, если цвета нет', () => {
    const doc = createDocument(2, 2)
    expect(pickTopColor(doc, 0, 0)).toBeNull()
  })
})

describe('compositeImageData', () => {
  it('собирает видимые слои снизу вверх', () => {
    const doc: PixelDocument = createDocument(1, 1)
    const bottom = doc.layers[0]
    setPixel(bottom, 1, 1, 0, 0, RED)
    const top = createLayer(1, 1, 'top')
    setPixel(top, 1, 1, 0, 0, BLUE)
    doc.layers.push(top)

    const image = compositeImageData(doc)
    expect(image.width).toBe(1)
    expect(image.height).toBe(1)
    expect([image.data[0], image.data[1], image.data[2], image.data[3]]).toEqual([0, 0, 255, 255])
  })

  it('игнорирует скрытые слои', () => {
    const doc: PixelDocument = createDocument(1, 1)
    setPixel(doc.layers[0], 1, 1, 0, 0, RED)
    const hidden = createLayer(1, 1, 'hidden')
    hidden.visible = false
    setPixel(hidden, 1, 1, 0, 0, BLUE)
    doc.layers.push(hidden)

    const image = compositeImageData(doc)
    expect([image.data[0], image.data[1], image.data[2], image.data[3]]).toEqual([255, 0, 0, 255])
  })

  it('учитывает прозрачность слоя', () => {
    const doc: PixelDocument = createDocument(1, 1)
    const layer = doc.layers[0]
    setPixel(layer, 1, 1, 0, 0, { r: 255, g: 255, b: 255, a: 255 })
    layer.opacity = 0.5
    const image = compositeImageData(doc)
    expect(image.data[3]).toBeGreaterThan(0)
    expect(image.data[3]).toBeLessThan(255)
  })

  it('полностью прозрачный документ даёт прозрачный результат', () => {
    const doc = createDocument(2, 2)
    const image = compositeImageData(doc)
    expect([...image.data].every((v) => v === 0)).toBe(true)
  })
})

describe('snapshot / restore', () => {
  it('снимок независим от оригинала', () => {
    const doc = createDocument(2, 2)
    setPixel(doc.layers[0], 2, 2, 0, 0, RED)
    const snapshot = snapshotDocument(doc)
    // Меняем оригинал после снимка.
    setPixel(doc.layers[0], 2, 2, 0, 0, BLUE)
    const restored = restoreDocument(snapshot)
    expect(pixelAt(restored.layers[0], 2, 0, 0)).toEqual([255, 0, 0, 255])
  })

  it('сохраняет размеры и активный слой', () => {
    const doc = createDocument(3, 4)
    const snapshot = snapshotDocument(doc)
    const restored = restoreDocument(snapshot)
    expect(restored.width).toBe(3)
    expect(restored.height).toBe(4)
    expect(restored.activeLayerId).toBe(doc.activeLayerId)
  })

  it('restore создаёт новые копии данных', () => {
    const doc = createDocument(2, 2)
    const snapshot = snapshotDocument(doc)
    const restored = restoreDocument(snapshot)
    expect(restored.layers[0].data).not.toBe(snapshot.layers[0].data)
  })
})
