/**
 * Константы конфигурации приложения.
 * Вынесены из компонентов и стора для удобства поддержки.
 */

/** Максимальное количество шагов истории. */
export const HISTORY_LIMIT = 80

/** Минимальный и максимальный зум. */
export const ZOOM_MIN = 0.2
export const ZOOM_MAX = 64

/** Начальный зум. */
export const ZOOM_INITIAL = 12

/** Начальный размер кисти. */
export const BRUSH_SIZE_INITIAL = 1

/** Максимальный размер кисти. */
export const BRUSH_SIZE_MAX = 8

/** Начальный цвет (код DMC). */
export const INITIAL_COLOR_CODE = '310'

/** Максимальный размер холста при импорте (в бусинах). */
export const CANVAS_MAX_SIZE = 1000

/** Максимальный размер картинки при импорте (в клетках). */
export const IMAGE_MAX_SIZE = 4000

/** Размер превью слоя в панели слоёв (px). */
export const LAYER_PREVIEW_MAX = 36

/** Размер превью в истории (px). */
export const HISTORY_PREVIEW_MAX = 40

/** Debounce для пересчёта превью (ms). */
export const THUMBNAIL_DEBOUNCE_MS = 120

/** Chunk size для base64-кодирования. */
export const BASE64_CHUNK_SIZE = 8192

/** Порог прозрачности по умолчанию. */
export const ALPHA_THRESHOLD_DEFAULT = 128

/** Максимальный размер превью канваса при импорте (px). */
export const IMPORT_PREVIEW_MAX_SCALE = 3
export const IMPORT_PREVIEW_MAX_SIZE = 700
