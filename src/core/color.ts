import type { PaletteColor, RGB, RGBA } from './types'

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value
}

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '').trim()
  // B9: валидация — если мусорный ввод, возвращаем чёрный с warn в dev
  if (!/^[0-9a-fA-F]+$/.test(clean) || clean.length < 3 || clean.length > 6) {
    if (import.meta.env.DEV) {
      console.warn(`[hexToRgb] невалидный hex "${hex}", возвращаем чёрный`)
    }
    return { r: 0, g: 0, b: 0 }
  }
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6)
  const value = Number.parseInt(full, 16)
  return {
    r: (value >> 16) & 0xff,
    g: (value >> 8) & 0xff,
    b: value & 0xff,
  }
}

export function rgbToHex({ r, g, b }: RGB): string {
  const toHex = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

export function rgbaToHex({ r, g, b }: RGB): string {
  return rgbToHex({ r, g, b })
}

function srgbToLinear(channel: number): number {
  const c = channel / 255
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

/** Перевод sRGB → CIELAB (D65). Нужен для человеко-воспринимаемого сравнения цветов. */
export function rgbToLab({ r, g, b }: RGB): [number, number, number] {
  const rl = srgbToLinear(r)
  const gl = srgbToLinear(g)
  const bl = srgbToLinear(b)

  const x = (rl * 0.4124 + gl * 0.3576 + bl * 0.1805) / 0.95047
  const y = rl * 0.2126 + gl * 0.7152 + bl * 0.0722
  const z = (rl * 0.0193 + gl * 0.1192 + bl * 0.9505) / 1.08883

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const fx = f(x)
  const fy = f(y)
  const fz = f(z)

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

/** CIE76 — простое расстояние в Lab. Для подбора страз этого достаточно. */
export function deltaE76(a: [number, number, number], b: [number, number, number]): number {
  const dl = a[0] - b[0]
  const da = a[1] - b[1]
  const db = a[2] - b[2]
  return Math.sqrt(dl * dl + da * da + db * db)
}

const labCache = new Map<number, [number, number, number]>()

function rgbKey(r: number, g: number, b: number): number {
  return (r << 16) | (g << 8) | b
}

function labFor(rgb: RGB): [number, number, number] {
  const key = rgbKey(rgb.r, rgb.g, rgb.b)
  const cached = labCache.get(key)
  if (cached) return cached
  const lab = rgbToLab(rgb)
  labCache.set(key, lab)
  return lab
}

export interface NearestColor {
  color: PaletteColor
  index: number
  distance: number
}

/** Находит ближайший цвет палитры. */
export function nearestPaletteColor(rgb: RGB, palette: PaletteColor[]): NearestColor {
  const lab = labFor(rgb)
  let bestIndex = 0
  let bestDistance = Number.POSITIVE_INFINITY
  for (let i = 0; i < palette.length; i++) {
    const candidate = palette[i]
    const distance = deltaE76(lab, labFor({ r: candidate.rgb[0], g: candidate.rgb[1], b: candidate.rgb[2] }))
    if (distance < bestDistance) {
      bestDistance = distance
      bestIndex = i
    }
  }
  return { color: palette[bestIndex], index: bestIndex, distance: bestDistance }
}

/** Контрастный цвет текста поверх указанного фона. */
export function textColorFor(rgb: RGB): string {
  // Взвешенная яркость по sRGB.
  const luminance = 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b
  return luminance > 150 ? '#111111' : '#ffffff'
}

export function colorDistance(a: RGB, b: RGB): number {
  return deltaE76(labFor(a), labFor(b))
}

export function isSameRgba(a: RGBA, b: RGBA): boolean {
  return a.r === b.r && a.g === b.g && a.b === b.b && a.a === b.a
}
