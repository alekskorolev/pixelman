import { describe, it, expect } from 'vitest'
import { buildSchemePalette } from './export'
import { createDocument, createLayer, setPixel } from './document'
import type { PaletteColor, PixelDocument } from './types'

const palette: PaletteColor[] = [
  { code: '310', name: 'Black', hex: '#000000', rgb: [0, 0, 0] },
  { code: 'B5200', name: 'White', hex: '#ffffff', rgb: [255, 255, 255] },
  { code: '666', name: 'Red', hex: '#ff0000', rgb: [255, 0, 0] },
]

function docWithPixels(
  width: number,
  height: number,
  pixels: Array<{ x: number; y: number; rgb: [number, number, number] }>,
): PixelDocument {
  const doc = createDocument(width, height)
  const layer = doc.layers[0]
  for (const p of pixels) {
    setPixel(layer, width, height, p.x, p.y, { r: p.rgb[0], g: p.rgb[1], b: p.rgb[2], a: 255 })
  }
  return doc
}

describe('buildSchemePalette', () => {
  it('оставляет только использованные цвета', () => {
    const doc = docWithPixels(2, 2, [
      { x: 0, y: 0, rgb: [0, 0, 0] },
      { x: 1, y: 0, rgb: [255, 255, 255] },
    ])
    const result = buildSchemePalette(doc, palette)
    expect(result.usedColors).toHaveLength(2)
    expect(result.usedColors.map((c) => c.color.code).sort()).toEqual(['310', 'B5200'])
    // Цвет 666 не использован — его нет в палитре схемы.
    expect(result.usedColors.some((c) => c.color.code === '666')).toBe(false)
  })

  it('нумерует цвета по порядку, начиная с 1', () => {
    const doc = docWithPixels(2, 2, [
      { x: 0, y: 0, rgb: [0, 0, 0] },
      { x: 1, y: 0, rgb: [255, 255, 255] },
    ])
    const result = buildSchemePalette(doc, palette)
    const indices = result.usedColors.map((c) => c.index).sort((a, b) => a - b)
    expect(indices).toEqual([1, 2])
  })

  it('сортирует по частоте: самый частый получает номер 1', () => {
    // Три чёрных, один белый.
    const doc = docWithPixels(2, 2, [
      { x: 0, y: 0, rgb: [0, 0, 0] },
      { x: 1, y: 0, rgb: [0, 0, 0] },
      { x: 0, y: 1, rgb: [0, 0, 0] },
      { x: 1, y: 1, rgb: [255, 255, 255] },
    ])
    const result = buildSchemePalette(doc, palette)
    expect(result.usedColors[0].color.code).toBe('310')
    expect(result.usedColors[0].index).toBe(1)
    expect(result.usedColors[0].count).toBe(3)
    expect(result.usedColors[1].index).toBe(2)
    expect(result.usedColors[1].count).toBe(1)
  })

  it('считает общее количество бусин', () => {
    const doc = docWithPixels(2, 2, [
      { x: 0, y: 0, rgb: [0, 0, 0] },
      { x: 1, y: 0, rgb: [0, 0, 0] },
      { x: 0, y: 1, rgb: [255, 255, 255] },
    ])
    const result = buildSchemePalette(doc, palette)
    expect(result.totalBeads).toBe(3)
  })

  it('пустые клетки не попадают в палитру', () => {
    const doc = docWithPixels(2, 2, [{ x: 0, y: 0, rgb: [0, 0, 0] }])
    const result = buildSchemePalette(doc, palette)
    expect(result.totalBeads).toBe(1)
    expect(result.cells.filter((c) => c === null)).toHaveLength(3)
  })

  it('строит карту артикул → номер', () => {
    const doc = docWithPixels(2, 1, [
      { x: 0, y: 0, rgb: [0, 0, 0] },
      { x: 1, y: 0, rgb: [255, 255, 255] },
    ])
    const result = buildSchemePalette(doc, palette)
    expect(result.indexByCode.get('310')).toBe(1)
    expect(result.indexByCode.get('B5200')).toBe(2)
  })

  it('квантует близкие цвета к палитре', () => {
    // Почти чёрный → 310.
    const doc = docWithPixels(1, 1, [{ x: 0, y: 0, rgb: [12, 12, 12] }])
    const result = buildSchemePalette(doc, palette)
    expect(result.usedColors).toHaveLength(1)
    expect(result.usedColors[0].color.code).toBe('310')
  })

  it('учитывает только видимые слои (через композицию)', () => {
    const doc = createDocument(1, 1)
    setPixel(doc.layers[0], 1, 1, 0, 0, { r: 255, g: 255, b: 255, a: 255 })
    const hidden = createLayer(1, 1, 'hidden')
    hidden.visible = false
    setPixel(hidden, 1, 1, 0, 0, { r: 0, g: 0, b: 0, a: 255 })
    doc.layers.push(hidden)
    const result = buildSchemePalette(doc, palette)
    expect(result.usedColors).toHaveLength(1)
    expect(result.usedColors[0].color.code).toBe('B5200')
  })

  it('для пустого документа даёт пустую палитру', () => {
    const doc = createDocument(4, 4)
    const result = buildSchemePalette(doc, palette)
    expect(result.usedColors).toHaveLength(0)
    expect(result.totalBeads).toBe(0)
    expect(result.cells.every((c) => c === null)).toBe(true)
  })
})
