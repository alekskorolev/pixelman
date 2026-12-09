import { describe, it, expect } from 'vitest'
import { clamp, hexToRgb, rgbToHex, rgbToLab, deltaE76, nearestPaletteColor, textColorFor, colorDistance, isSameRgba } from './color'
import type { PaletteColor } from './types'

const palette: PaletteColor[] = [
  { code: 'BLACK', name: 'Black', hex: '#000000', rgb: [0, 0, 0] },
  { code: 'WHITE', name: 'White', hex: '#ffffff', rgb: [255, 255, 255] },
  { code: 'RED', name: 'Red', hex: '#ff0000', rgb: [255, 0, 0] },
]

describe('clamp', () => {
  it('ограничивает значение диапазоном', () => {
    expect(clamp(5, 0, 10)).toBe(5)
    expect(clamp(-1, 0, 10)).toBe(0)
    expect(clamp(42, 0, 10)).toBe(10)
  })
})

describe('hexToRgb', () => {
  it('разбирает #rrggbb', () => {
    expect(hexToRgb('#ff8800')).toEqual({ r: 255, g: 136, b: 0 })
  })

  it('разбирает короткую запись #rgb', () => {
    expect(hexToRgb('#f80')).toEqual({ r: 255, g: 136, b: 0 })
  })

  it('работает без решётки', () => {
    expect(hexToRgb('0000ff')).toEqual({ r: 0, g: 0, b: 255 })
  })

  it('B9: мусорный ввод возвращает чёрный', () => {
    expect(hexToRgb('zzzzzz')).toEqual({ r: 0, g: 0, b: 0 })
    expect(hexToRgb('')).toEqual({ r: 0, g: 0, b: 0 })
  })

  it('B9: 3 символа — валидно (расширяется в 6)', () => {
    expect(hexToRgb('abc')).toEqual({ r: 170, g: 187, b: 204 })
  })

  it('B9: пустая строка → чёрный', () => {
    expect(hexToRgb('')).toEqual({ r: 0, g: 0, b: 0 })
  })

  it('B9: верхний регистр работает', () => {
    expect(hexToRgb('#ABC')).toEqual({ r: 170, g: 187, b: 204 })
    expect(hexToRgb('#FF0000')).toEqual({ r: 255, g: 0, b: 0 })
  })
})

describe('rgbToHex', () => {
  it('собирает #rrggbb и округляет', () => {
    expect(rgbToHex({ r: 255, g: 136, b: 0 })).toBe('#ff8800')
    expect(rgbToHex({ r: 255.6, g: -3, b: 300 })).toBe('#ff00ff')
  })

  it('обратен hexToRgb', () => {
    for (const hex of ['#123456', '#abcdef', '#000000', '#ffffff']) {
      expect(rgbToHex(hexToRgb(hex))).toBe(hex)
    }
  })
})

describe('rgbToLab', () => {
  it('белый ≈ L=100', () => {
    const [l] = rgbToLab({ r: 255, g: 255, b: 255 })
    expect(l).toBeCloseTo(100, 1)
  })

  it('чёрный ≈ L=0', () => {
    const [l] = rgbToLab({ r: 0, g: 0, b: 0 })
    expect(l).toBeCloseTo(0, 1)
  })
})

describe('deltaE76', () => {
  it('ноль для одинаковых цветов', () => {
    expect(deltaE76([50, 10, 10], [50, 10, 10])).toBe(0)
  })

  it('положительно для разных цветов', () => {
    expect(deltaE76([0, 0, 0], [100, 0, 0])).toBeGreaterThan(0)
  })
})

describe('nearestPaletteColor', () => {
  it('находит точное совпадение', () => {
    const result = nearestPaletteColor({ r: 255, g: 0, b: 0 }, palette)
    expect(result.color.code).toBe('RED')
    expect(result.distance).toBeCloseTo(0, 5)
  })

  it('для почти-чёрного возвращает чёрный', () => {
    expect(nearestPaletteColor({ r: 10, g: 10, b: 10 }, palette).color.code).toBe('BLACK')
  })

  it('для светло-серого возвращает белый', () => {
    expect(nearestPaletteColor({ r: 240, g: 240, b: 240 }, palette).color.code).toBe('WHITE')
  })
})

describe('textColorFor', () => {
  it('тёмный текст на светлом фоне', () => {
    expect(textColorFor({ r: 255, g: 255, b: 255 })).toBe('#111111')
  })

  it('светлый текст на тёмном фоне', () => {
    expect(textColorFor({ r: 0, g: 0, b: 0 })).toBe('#ffffff')
  })
})

describe('colorDistance', () => {
  it('ноль для одинаковых цветов', () => {
    expect(colorDistance({ r: 12, g: 34, b: 56 }, { r: 12, g: 34, b: 56 })).toBe(0)
  })
})

describe('isSameRgba', () => {
  it('сравнивает все каналы', () => {
    expect(isSameRgba({ r: 1, g: 2, b: 3, a: 4 }, { r: 1, g: 2, b: 3, a: 4 })).toBe(true)
    expect(isSameRgba({ r: 1, g: 2, b: 3, a: 4 }, { r: 1, g: 2, b: 3, a: 5 })).toBe(false)
  })
})
