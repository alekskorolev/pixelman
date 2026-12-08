import { describe, expect, it } from 'vitest'
import { createDocument } from './document'
import { deserializeProject, serializeProject } from './serialize'

function makeDoc(width = 4, height = 4) {
  const doc = createDocument(width, height)
  // Заполним слой случайным цветом, чтобы данные не были нулевыми
  const layer = doc.layers[0]
  for (let i = 0; i < layer.data.length; i += 4) {
    layer.data[i] = 255
    layer.data[i + 1] = 128
    layer.data[i + 2] = 64
    layer.data[i + 3] = 255
  }
  return doc
}

describe('serializeProject', () => {
  it('сериализует документ в JSON-строку', () => {
    const doc = makeDoc(4, 4)
    const json = serializeProject(doc)
    const parsed = JSON.parse(json) as Record<string, unknown>

    expect(parsed.format).toBe('pxm')
    expect(parsed.version).toBe(1)
    expect(parsed.width).toBe(4)
    expect(parsed.height).toBe(4)
    expect(Array.isArray(parsed.layers)).toBe(true)
    expect((parsed.layers as Array<unknown>).length).toBe(1)
    expect(parsed.activeLayerId).toBe(doc.activeLayerId)
  })

  it('сохраняет имя и видимость слоя', () => {
    const doc = makeDoc()
    doc.layers[0].name = 'Мой слой'
    doc.layers[0].visible = false
    const json = serializeProject(doc)
    const parsed = JSON.parse(json) as Record<string, unknown>
    const layer = (parsed.layers as Array<Record<string, unknown>>)[0]
    expect(layer.name).toBe('Мой слой')
    expect(layer.visible).toBe(false)
  })

  it('сохраняет прозрачность слоя', () => {
    const doc = makeDoc()
    doc.layers[0].opacity = 0.5
    const json = serializeProject(doc)
    const parsed = JSON.parse(json) as Record<string, unknown>
    const layer = (parsed.layers as Array<Record<string, unknown>>)[0]
    expect(layer.opacity).toBe(0.5)
  })

  it('сохраняет пиксельные данные слоя', () => {
    const doc = makeDoc(2, 2)
    const json = serializeProject(doc)
    const parsed = JSON.parse(json) as Record<string, unknown>
    const layer = parsed.layers as Array<Record<string, unknown>>
    expect(typeof layer[0].data).toBe('string')
    expect((layer[0].data as string).length).toBeGreaterThan(0)
  })
})

describe('deserializeProject', () => {
  it('восстанавливает документ из JSON', () => {
    const doc = makeDoc(4, 4)
    const json = serializeProject(doc)
    const restored = deserializeProject(json)

    expect(restored.width).toBe(4)
    expect(restored.height).toBe(4)
    expect(restored.layers.length).toBe(1)
    expect(restored.activeLayerId).toBe(doc.activeLayerId)
  })

  it('восстанавливает имя слоя', () => {
    const doc = makeDoc()
    doc.layers[0].name = 'Тестовый'
    const json = serializeProject(doc)
    const restored = deserializeProject(json)
    expect(restored.layers[0].name).toBe('Тестовый')
  })

  it('восстанавливает видимость слоя', () => {
    const doc = makeDoc()
    doc.layers[0].visible = false
    const json = serializeProject(doc)
    const restored = deserializeProject(json)
    expect(restored.layers[0].visible).toBe(false)
  })

  it('восстанавливает прозрачность слоя', () => {
    const doc = makeDoc()
    doc.layers[0].opacity = 0.75
    const json = serializeProject(doc)
    const restored = deserializeProject(json)
    expect(restored.layers[0].opacity).toBe(0.75)
  })

  it('восстанавливает пиксельные данные', () => {
    const doc = makeDoc(2, 2)
    const original = doc.layers[0].data[0]
    const json = serializeProject(doc)
    const restored = deserializeProject(json)
    expect(restored.layers[0].data[0]).toBe(original)
    expect(restored.layers[0].data.length).toBe(2 * 2 * 4)
  })

  it('создаёт новые экземпляры Uint8ClampedArray', () => {
    const doc = makeDoc()
    const json = serializeProject(doc)
    const restored = deserializeProject(json)
    expect(restored.layers[0].data).not.toBe(doc.layers[0].data)
  })

  it('поддерживает несколько слоёв', () => {
    const doc = createDocument(3, 3)
    const layer2 = {
      id: 'layer_2',
      name: 'Второй',
      visible: true,
      opacity: 0.8,
      data: new Uint8ClampedArray(3 * 3 * 4),
    }
    doc.layers.push(layer2)
    doc.activeLayerId = layer2.id

    const json = serializeProject(doc)
    const restored = deserializeProject(json)

    expect(restored.layers.length).toBe(2)
    expect(restored.activeLayerId).toBe(layer2.id)
    expect(restored.layers[1].name).toBe('Второй')
    expect(restored.layers[1].opacity).toBe(0.8)
  })

  it('round-trip: сериализация → десериализация = исходный документ', () => {
    const doc = makeDoc(5, 5)
    doc.layers[0].name = 'Круг'
    doc.layers[0].visible = false
    doc.layers[0].opacity = 0.6

    const json = serializeProject(doc)
    const restored = deserializeProject(json)

    expect(restored.width).toBe(doc.width)
    expect(restored.height).toBe(doc.height)
    expect(restored.layers.length).toBe(doc.layers.length)
    expect(restored.activeLayerId).toBe(doc.activeLayerId)
    expect(restored.layers[0].name).toBe('Круг')
    expect(restored.layers[0].visible).toBe(false)
    expect(restored.layers[0].opacity).toBe(0.6)
    expect(restored.layers[0].data).toEqual(doc.layers[0].data)
  })
})

describe('deserializeProject — ошибки', () => {
  it('бросает на неверном JSON', () => {
    expect(() => deserializeProject('not json')).toThrow('неверный JSON')
  })

  it('бросает на неизвестном формате', () => {
    expect(() => deserializeProject(JSON.stringify({ format: 'mzp', version: 1, width: 1, height: 1, layers: [], activeLayerId: '' }))).toThrow('Неизвестный формат')
  })

  it('бросает на несовместимой версии', () => {
    const doc = makeDoc()
    const json = JSON.parse(serializeProject(doc)) as Record<string, unknown>
    json.version = 99
    expect(() => deserializeProject(JSON.stringify(json))).toThrow('Несовместимая версия')
  })

  it('бросает при недопустимых размерах', () => {
    expect(() => deserializeProject(JSON.stringify({ format: 'pxm', version: 1, width: 0, height: 5, layers: [], activeLayerId: '' }))).toThrow('размеры')
  })

  it('бросает без слоёв', () => {
    expect(() => deserializeProject(JSON.stringify({ format: 'pxm', version: 1, width: 5, height: 5, layers: [], activeLayerId: '' }))).toThrow('хотя бы один слой')
  })

  it('бросает при несовпадающем размере данных слоя', () => {
    const doc = makeDoc(4, 4)
    const json = JSON.parse(serializeProject(doc)) as Record<string, unknown>
    // Уменьшим данные слоя
    const layers = json.layers as Array<Record<string, unknown>>
    layers[0].data = btoa('too short')
    expect(() => deserializeProject(JSON.stringify(json))).toThrow('размер данных')
  })

  it('бросает если activeLayerId не найден', () => {
    const doc = makeDoc()
    const json = JSON.parse(serializeProject(doc)) as Record<string, unknown>
    json.activeLayerId = 'nonexistent'
    expect(() => deserializeProject(JSON.stringify(json))).toThrow('не найден')
  })
})
