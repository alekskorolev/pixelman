/**
 * Базовые типы ядра редактора.
 *
 * Документ — это сетка бусин. Одна клетка = одна бусина (страз).
 * Каждый слой хранит RGBA-пиксели в плоском Uint8ClampedArray длиной width*height*4.
 */

export interface RGB {
  r: number
  g: number
  b: number
}

export interface RGBA extends RGB {
  a: number
}

export interface PaletteColor {
  /** Артикул цвета, например DMC 310 */
  code: string
  /** Человекочитаемое название */
  name: string
  /** Цвет в формате #rrggbb */
  hex: string
  /** Разложенный цвет */
  rgb: [number, number, number]
}

export interface Layer {
  id: string
  name: string
  visible: boolean
  /** 0..1 */
  opacity: number
  /** width*height*4 */
  data: Uint8ClampedArray
}

export interface PixelDocument {
  width: number
  height: number
  layers: Layer[]
  activeLayerId: string
}

export interface DocumentSnapshot {
  width: number
  height: number
  layers: Layer[]
  activeLayerId: string
}

export type ToolId = 'brush' | 'eraser' | 'picker' | 'fill'
