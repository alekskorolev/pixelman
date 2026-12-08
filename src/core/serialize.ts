/**
 * Сериализация / десериализация проекта в формате `.pxm`.
 *
 * Формат — JSON:
 * {
 *   "version": 1,
 *   "format": "pxm",
 *   "width": number,
 *   "height": number,
 *   "layers": [{ id, name, visible, opacity, data: base64 }],
 *   "activeLayerId": string
 * }
 *
 * Пиксельные данные каждого слоя кодируются в base64 (Uint8ClampedArray →
 * Uint8Array → TextEncoder → base64). При десериализации создаются новые
 * экземпляры Uint8ClampedArray — исходные массивы не сохраняются.
 */

import type { PixelDocument } from './types'

const FORMAT_VERSION = 1

interface PxmLayer {
  id: string
  name: string
  visible: boolean
  opacity: number
  data: string
}

interface PxmProject {
  version: number
  format: string
  width: number
  height: number
  layers: PxmLayer[]
  activeLayerId: string
}

const MAGIC = 'pxm'

/**
 * Кодирует бинарный массив в base64 (без блокировки event loop).
 */
function encodeBase64(bytes: Uint8Array): string {
  // chunked encoding to avoid call stack limits on large arrays
  const chunkSize = 8192
  const parts: string[] = []
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize)
    // eslint-disable-next-line no-restricted-syntax
    parts.push(String.fromCharCode.apply(null, chunk as unknown as number[]))
  }
  return btoa(parts.join(''))
}

/**
 * Декодирует base64 в Uint8Array.
 */
function decodeBase64(b64: string): Uint8Array {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

/**
 * Сериализует документ в JSON-строку формата `.pxm`.
 */
export function serializeProject(doc: PixelDocument): string {
  const layers: PxmLayer[] = doc.layers.map((layer) => ({
    id: layer.id,
    name: layer.name,
    visible: layer.visible,
    opacity: layer.opacity,
    data: encodeBase64(new Uint8Array(layer.data)),
  }))

  const project: PxmProject = {
    version: FORMAT_VERSION,
    format: MAGIC,
    width: doc.width,
    height: doc.height,
    layers,
    activeLayerId: doc.activeLayerId,
  }

  return JSON.stringify(project, null, 2)
}

/**
 * Десериализует JSON-строку формата `.pxm` в PixelDocument.
 * Бросает ошибку, если формат не распознан или данные повреждены.
 */
export function deserializeProject(json: string): PixelDocument {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new Error('Не удалось разобрать файл проекта: неверный JSON')
  }

  const project = parsed as PxmProject

  if (project.format !== MAGIC) {
    throw new Error(`Неизвестный формат: ожидался "${MAGIC}", получено "${project.format}"`)
  }

  if (project.version !== FORMAT_VERSION) {
    throw new Error(
      `Несовместимая версия формата: поддерживается ${FORMAT_VERSION}, файл содержит ${project.version}`,
    )
  }

  const { width, height, layers, activeLayerId } = project

  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error('Некорректные размеры холста')
  }

  if (!Array.isArray(layers) || layers.length === 0) {
    throw new Error('Файл проекта должен содержать хотя бы один слой')
  }

  const decodedLayers = layers.map((l) => {
    if (!l.id || typeof l.id !== 'string') {
      throw new Error('Каждый слой должен иметь строковый id')
    }
    if (typeof l.name !== 'string') {
      throw new Error(`Слой "${l.id}": name должен быть строкой`)
    }
    if (typeof l.visible !== 'boolean') {
      throw new Error(`Слой "${l.id}": visible должен быть boolean`)
    }
    if (typeof l.opacity !== 'number' || l.opacity < 0 || l.opacity > 1) {
      throw new Error(`Слой "${l.id}": opacity должен быть числом от 0 до 1`)
    }

    const raw = decodeBase64(l.data)
    const expectedSize = width * height * 4
    if (raw.length !== expectedSize) {
      throw new Error(
        `Слой "${l.id}": размер данных ${raw.length} байт, ожидалось ${expectedSize}`,
      )
    }

    return {
      id: l.id,
      name: l.name,
      visible: l.visible,
      opacity: l.opacity,
      data: new Uint8ClampedArray(raw),
    }
  })

  if (!decodedLayers.some((l) => l.id === activeLayerId)) {
    throw new Error(`activeLayerId "${activeLayerId}" не найден среди слоёв`)
  }

  return {
    width,
    height,
    layers: decodedLayers,
    activeLayerId,
  }
}
