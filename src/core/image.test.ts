import { describe, it, expect } from 'vitest'
import { processPixels } from './image'
import type { PaletteColor } from './types'

const palette: PaletteColor[] = [
  { code: 'BLACK', name: 'Black', hex: '#000000', rgb: [0, 0, 0] },
  { code: 'WHITE', name: 'White', hex: '#ffffff', rgb: [255, 255, 255] },
]

function px(data: Uint8ClampedArray, index: number): number[] {
  const o = index * 4
  return [data[o], data[o + 1], data[o + 2], data[o + 3]]
}

describe('processPixels', () => {
  it('обнуляет пиксели ниже порога прозрачности', () => {
    const data = new Uint8ClampedArray([10, 20, 30, 100, 40, 50, 60, 200])
    const out = processPixels(data, palette, { quantize: false, alphaThreshold: 128 })
    expect(px(out, 0)).toEqual([0, 0, 0, 0])
    expect(px(out, 1)).toEqual([40, 50, 60, 255])
  })

  it('делает непрозрачные пиксели полностью непрозрачными', () => {
    const data = new Uint8ClampedArray([1, 2, 3, 200])
    const out = processPixels(data, palette, { quantize: false, alphaThreshold: 10 })
    expect(px(out, 0)).toEqual([1, 2, 3, 255])
  })

  it('без квантования сохраняет исходные цвета', () => {
    const data = new Uint8ClampedArray([123, 45, 67, 255])
    const out = processPixels(data, palette, { quantize: false, alphaThreshold: 0 })
    expect(px(out, 0)).toEqual([123, 45, 67, 255])
  })

  it('с квантованием заменяет на ближайший цвет палитры', () => {
    const data = new Uint8ClampedArray([250, 250, 250, 255, 5, 5, 5, 255])
    const out = processPixels(data, palette, { quantize: true, alphaThreshold: 0 })
    expect(px(out, 0)).toEqual([255, 255, 255, 255])
    expect(px(out, 1)).toEqual([0, 0, 0, 255])
  })

  it('не мутирует исходный массив', () => {
    const data = new Uint8ClampedArray([250, 250, 250, 255])
    const copy = new Uint8ClampedArray(data)
    processPixels(data, palette, { quantize: true, alphaThreshold: 0 })
    expect(data).toEqual(copy)
  })

  it('порог 0 оставляет всё непрозрачным', () => {
    const data = new Uint8ClampedArray([9, 9, 9, 0])
    const out = processPixels(data, palette, { quantize: false, alphaThreshold: 0 })
    expect(out[3]).toBe(255)
  })
})
