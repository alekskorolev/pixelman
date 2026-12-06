import { nearestPaletteColor, textColorFor } from './color'
import { compositeImageData } from './document'
import type { PaletteColor, PixelDocument } from './types'

export interface ExportOptions {
  cellSize: number
  showGrid: boolean
  showCodes: boolean
  includeLegend: boolean
  title: string
}

export interface UsedColor {
  color: PaletteColor
  count: number
}

export interface ExportResult {
  canvas: HTMLCanvasElement
  usedColors: UsedColor[]
  totalBeads: number
}

interface ColorCacheEntry {
  color: PaletteColor | null
}

/**
 * Рисует схему для сборки: клетки с цветом стразы, сетку, артикулы и легенду
 * с количеством бусин каждого цвета.
 */
export function renderScheme(
  doc: PixelDocument,
  palette: PaletteColor[],
  options: ExportOptions,
): ExportResult {
  const cell = Math.max(4, Math.round(options.cellSize))
  const gridWidth = doc.width * cell
  const gridHeight = doc.height * cell
  const composite = compositeImageData(doc)
  const source = composite.data

  const colorCache = new Map<number, ColorCacheEntry>()
  const counts = new Map<string, UsedColor>()

  const cells: Array<PaletteColor | null> = new Array(doc.width * doc.height)

  for (let i = 0; i < doc.width * doc.height; i++) {
    const offset = i * 4
    if (source[offset + 3] < 128) {
      cells[i] = null
      continue
    }
    const key = (source[offset] << 16) | (source[offset + 1] << 8) | source[offset + 2]
    let cached = colorCache.get(key)
    if (!cached) {
      const nearest = nearestPaletteColor(
        { r: source[offset], g: source[offset + 1], b: source[offset + 2] },
        palette,
      )
      cached = { color: nearest.color }
      colorCache.set(key, cached)
    }
    const color = cached.color
    cells[i] = color
    if (color) {
      const entry = counts.get(color.code) ?? { color, count: 0 }
      entry.count += 1
      counts.set(color.code, entry)
    }
  }

  const usedColors = [...counts.values()].sort((a, b) => b.count - a.count)
  const totalBeads = usedColors.reduce((sum, entry) => sum + entry.count, 0)

  const legendPadding = 16
  const legendItemWidth = 200
  const legendRowHeight = 26
  const legendTitleHeight = 30
  const legendColumns = options.includeLegend
    ? Math.max(1, Math.floor((gridWidth - legendPadding * 2) / legendItemWidth))
    : 0
  const legendRows = options.includeLegend
    ? Math.ceil(Math.max(1, usedColors.length) / legendColumns)
    : 0
  const legendHeight = options.includeLegend
    ? legendPadding * 2 + legendTitleHeight + legendRows * legendRowHeight
    : 0

  const canvas = document.createElement('canvas')
  canvas.width = gridWidth
  canvas.height = gridHeight + legendHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Не удалось создать 2D-контекст для экспорта')

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  // Клетки.
  for (let y = 0; y < doc.height; y++) {
    for (let x = 0; x < doc.width; x++) {
      const color = cells[y * doc.width + x]
      if (!color) continue
      ctx.fillStyle = color.hex
      ctx.fillRect(x * cell, y * cell, cell, cell)
    }
  }

  // Артикулы внутри клеток.
  if (options.showCodes && cell >= 18) {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `${Math.max(7, Math.min(14, Math.round(cell * 0.3)))}px ui-monospace, monospace`
    for (let y = 0; y < doc.height; y++) {
      for (let x = 0; x < doc.width; x++) {
        const color = cells[y * doc.width + x]
        if (!color) continue
        ctx.fillStyle = textColorFor({ r: color.rgb[0], g: color.rgb[1], b: color.rgb[2] })
        ctx.fillText(color.code, x * cell + cell / 2, y * cell + cell / 2)
      }
    }
  }

  // Сетка.
  if (options.showGrid && cell >= 3) {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let x = 0; x <= doc.width; x++) {
      const px = Math.round(x * cell) + 0.5
      ctx.moveTo(px, 0)
      ctx.lineTo(px, gridHeight)
    }
    for (let y = 0; y <= doc.height; y++) {
      const py = Math.round(y * cell) + 0.5
      ctx.moveTo(0, py)
      ctx.lineTo(gridWidth, py)
    }
    ctx.stroke()
  }

  // Легенда.
  if (options.includeLegend) {
    const top = gridHeight
    ctx.strokeStyle = '#d0d0d0'
    ctx.beginPath()
    ctx.moveTo(0, top + 0.5)
    ctx.lineTo(canvas.width, top + 0.5)
    ctx.stroke()

    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#111111'
    ctx.font = 'bold 16px ui-sans-serif, system-ui, sans-serif'
    ctx.fillText(options.title || 'Схема', legendPadding, top + legendPadding + 8)

    ctx.font = '12px ui-sans-serif, system-ui, sans-serif'
    ctx.fillStyle = '#555555'
    ctx.fillText(
      `Цветов: ${usedColors.length} · Бусин: ${totalBeads}`,
      canvas.width - legendPadding,
      top + legendPadding + 8,
    )

    const startY = top + legendPadding + legendTitleHeight
    usedColors.forEach((entry, index) => {
      const col = index % legendColumns
      const row = Math.floor(index / legendColumns)
      const itemX = legendPadding + col * legendItemWidth
      const itemY = startY + row * legendRowHeight
      const swatch = 16

      ctx.fillStyle = entry.color.hex
      ctx.fillRect(itemX, itemY, swatch, swatch)
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)'
      ctx.strokeRect(itemX + 0.5, itemY + 0.5, swatch - 1, swatch - 1)

      ctx.fillStyle = '#111111'
      ctx.font = 'bold 12px ui-monospace, monospace'
      ctx.fillText(entry.color.code, itemX + swatch + 6, itemY + swatch / 2)

      ctx.fillStyle = '#555555'
      ctx.font = '12px ui-sans-serif, system-ui, sans-serif'
      ctx.fillText(`× ${entry.count}`, itemX + swatch + 6 + 46, itemY + swatch / 2)
    })
  }

  return { canvas, usedColors, totalBeads }
}

export function downloadCanvas(canvas: HTMLCanvasElement, filename: string): Promise<void> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Не удалось получить PNG'))
        return
      }
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      resolve()
    }, 'image/png')
  })
}

