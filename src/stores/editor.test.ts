import { beforeEach, describe, it, expect } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEditorStore } from './editor'
import { getActiveLayer, getPixel } from '@/core/document'

function store() {
  return useEditorStore()
}

beforeEach(() => {
  setActivePinia(createPinia())
})

describe('newDocument', () => {
  it('создаёт документ заданного размера и активный слой', () => {
    const s = store()
    s.newDocument(32, 16)
    expect(s.doc?.width).toBe(32)
    expect(s.doc?.height).toBe(16)
    expect(s.doc?.layers).toHaveLength(1)
    expect(s.docSize).toBe('32 × 16')
  })

  it('округляет и ограничивает минимальный размер', () => {
    const s = store()
    s.newDocument(0.4, -5)
    expect(s.doc?.width).toBe(1)
    expect(s.doc?.height).toBe(1)
  })

  it('сбрасывает историю к одному шагу', () => {
    const s = store()
    s.newDocument(10, 10)
    expect(s.historyMeta.labels).toHaveLength(1)
    expect(s.canUndo).toBe(false)
    expect(s.canRedo).toBe(false)
  })
})

describe('слои', () => {
  it('addLayer добавляет слой выше активного и делает его активным', () => {
    const s = store()
    s.newDocument(8, 8)
    const firstId = s.doc!.layers[0].id
    s.addLayer()
    expect(s.doc?.layers).toHaveLength(2)
    expect(s.doc?.layers[1].id).toBe(s.doc?.activeLayerId)
    expect(s.doc?.layers[0].id).toBe(firstId)
  })

  it('removeLayer удаляет слой и переводит активность', () => {
    const s = store()
    s.newDocument(8, 8)
    s.addLayer()
    const topId = s.doc!.activeLayerId
    s.removeLayer(topId)
    expect(s.doc?.layers).toHaveLength(1)
    expect(s.doc?.activeLayerId).toBe(s.doc?.layers[0].id)
  })

  it('нельзя удалить последний слой', () => {
    const s = store()
    s.newDocument(8, 8)
    s.removeLayer(s.doc!.activeLayerId)
    expect(s.doc?.layers).toHaveLength(1)
  })

  it('setActiveLayer меняет активный слой', () => {
    const s = store()
    s.newDocument(8, 8)
    const firstId = s.doc!.layers[0].id
    s.addLayer()
    s.setActiveLayer(firstId)
    expect(s.doc?.activeLayerId).toBe(firstId)
  })

  it('toggleLayerVisibility переключает видимость', () => {
    const s = store()
    s.newDocument(8, 8)
    const id = s.doc!.layers[0].id
    s.toggleLayerVisibility(id)
    expect(s.doc?.layers[0].visible).toBe(false)
    s.toggleLayerVisibility(id)
    expect(s.doc?.layers[0].visible).toBe(true)
  })

  it('setLayerOpacity ограничивает 0..1', () => {
    const s = store()
    s.newDocument(8, 8)
    const id = s.doc!.layers[0].id
    s.setLayerOpacity(id, 0.5)
    expect(s.doc?.layers[0].opacity).toBe(0.5)
    s.setLayerOpacity(id, 5)
    expect(s.doc?.layers[0].opacity).toBe(1)
    s.setLayerOpacity(id, -3)
    expect(s.doc?.layers[0].opacity).toBe(0)
  })

  it('renameLayer переименовывает и игнорирует пустое имя', () => {
    const s = store()
    s.newDocument(8, 8)
    const id = s.doc!.layers[0].id
    s.renameLayer(id, 'Фон')
    expect(s.doc?.layers[0].name).toBe('Фон')
    s.renameLayer(id, '   ')
    expect(s.doc?.layers[0].name).toBe('Фон')
  })

  it('moveLayer меняет порядок в пределах документа', () => {
    const s = store()
    s.newDocument(8, 8)
    s.addLayer()
    const bottomId = s.doc!.layers[0].id
    s.moveLayer(bottomId, 1)
    expect(s.doc?.layers[1].id).toBe(bottomId)
    // За пределами — без изменений.
    s.moveLayer(bottomId, 1)
    expect(s.doc?.layers[1].id).toBe(bottomId)
  })

  it('reorderLayer переставляет слой на позицию цели', () => {
    const s = store()
    s.newDocument(8, 8)
    s.addLayer()
    s.addLayer()
    const ids = s.doc!.layers.map((l) => l.id)
    // Нижний слой на место верхнего.
    s.reorderLayer(ids[0], ids[2])
    expect(s.doc?.layers.map((l) => l.id)).toEqual([ids[1], ids[2], ids[0]])
  })
})

describe('рисование', () => {
  it('paintTo/endStroke красят активный слой и коммитят историю', () => {
    const s = store()
    s.newDocument(8, 8)
    s.selectedColor = s.palette.find((c) => c.code === '310')!
    s.beginStroke()
    s.paintTo(2, 3)
    s.endStroke()

    const layer = getActiveLayer(s.doc!)!
    const pixel = getPixel(layer, 8, 2, 3)
    expect(pixel.a).toBe(255)
    expect(s.canUndo).toBe(true)
  })

  it('ластик стирает пиксель', () => {
    const s = store()
    s.newDocument(8, 8)
    s.tool = 'brush'
    s.beginStroke()
    s.paintTo(1, 1)
    s.endStroke()

    s.tool = 'eraser'
    s.beginStroke()
    s.paintTo(1, 1)
    s.endStroke()

    expect(getPixel(getActiveLayer(s.doc!)!, 8, 1, 1).a).toBe(0)
  })

  it('не рисует на скрытом слое', () => {
    const s = store()
    s.newDocument(8, 8)
    s.toggleLayerVisibility(s.doc!.activeLayerId)
    s.beginStroke()
    s.paintTo(2, 2)
    s.endStroke()
    expect(getPixel(getActiveLayer(s.doc!)!, 8, 2, 2).a).toBe(0)
  })

  it('fillAt заливает область', () => {
    const s = store()
    s.newDocument(4, 4)
    s.fillAt(0, 0)
    const layer = getActiveLayer(s.doc!)!
    expect(getPixel(layer, 4, 0, 0).a).toBe(255)
    expect(getPixel(layer, 4, 3, 3).a).toBe(255)
    expect(s.canUndo).toBe(true)
  })

  it('pickAt выбирает ближайший цвет палитры', () => {
    const s = store()
    s.newDocument(4, 4)
    s.selectedColor = s.palette.find((c) => c.code === '310')!
    s.fillAt(0, 0)
    const picked = s.pickAt(0, 0)
    expect(picked).not.toBeNull()
    expect(s.selectedColor.code).toBe(picked!.code)
  })

  it('pickAt возвращает null на пустой клетке', () => {
    const s = store()
    s.newDocument(4, 4)
    expect(s.pickAt(0, 0)).toBeNull()
  })
})

describe('история', () => {
  it('undo/redo восстанавливают состояние', () => {
    const s = store()
    s.newDocument(8, 8)
    s.selectedColor = s.palette.find((c) => c.code === '310')!
    s.beginStroke()
    s.paintTo(3, 3)
    s.endStroke()

    const paintedA = getPixel(getActiveLayer(s.doc!)!, 8, 3, 3).a
    expect(paintedA).toBe(255)

    s.undo()
    expect(getPixel(getActiveLayer(s.doc!)!, 8, 3, 3).a).toBe(0)

    s.redo()
    expect(getPixel(getActiveLayer(s.doc!)!, 8, 3, 3).a).toBe(255)
  })

  it('jumpTo перемещает к шагу истории', () => {
    const s = store()
    s.newDocument(8, 8)
    s.addLayer()
    expect(s.historyMeta.labels).toHaveLength(2)
    s.jumpTo(0)
    expect(s.doc?.layers).toHaveLength(1)
  })

  it('история даёт превью для каждого шага', () => {
    const s = store()
    s.newDocument(8, 8)
    s.addLayer()
    expect(s.historyPreviews).toHaveLength(2)
    expect(s.historyPreviews.map((p) => p.index)).toEqual([0, 1])
  })
})

describe('зум', () => {
  it('setZoom ограничивает диапазон', () => {
    const s = store()
    s.setZoom(1000)
    expect(s.zoom).toBe(64)
    s.setZoom(0)
    expect(s.zoom).toBe(0.2)
  })

  it('zoomIn/zoomOut меняют масштаб', () => {
    const s = store()
    s.setZoom(2)
    s.zoomIn()
    expect(s.zoom).toBeGreaterThan(2)
    s.zoomOut()
    expect(s.zoom).toBeCloseTo(2, 5)
  })
})
