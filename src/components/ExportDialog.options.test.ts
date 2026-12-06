import { describe, it, expect, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'
import ExportDialog from './ExportDialog.vue'
import { mountWithStore } from '@/test-utils'
import { useEditorStore } from '@/stores/editor'

// Мокаем модуль экспорта: проверяем, что диалог прокидывает новые опции
// (showNumbers, colorize) в стор.
vi.mock('@/core/export', () => ({
  renderScheme: vi.fn(() => ({
    canvas: document.createElement('canvas'),
    usedColors: [
      { color: { code: '310', name: 'Black', hex: '#000000', rgb: [0, 0, 0] }, count: 5, index: 1 },
      { color: { code: 'B5200', name: 'White', hex: '#ffffff', rgb: [255, 255, 255] }, count: 3, index: 2 },
    ],
    totalBeads: 8,
  })),
  downloadCanvas: vi.fn(async () => {}),
}))

function mountDialog() {
  let store!: ReturnType<typeof useEditorStore>
  const result = mountWithStore(ExportDialog, {
    setup: () => {
      store = useEditorStore()
      store.newDocument(8, 8)
    },
  })
  return { ...result, store }
}

describe('ExportDialog — новые опции экспорта', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('по умолчанию включены и номера, и раскраска', async () => {
    const { wrapper } = mountDialog()
    await nextTick()
    const checkboxes = wrapper.findAll('input[type="checkbox"]')
    // [сетка, номера, раскраска, легенда]
    expect((checkboxes[1].element as HTMLInputElement).checked).toBe(true)
    expect((checkboxes[2].element as HTMLInputElement).checked).toBe(true)
  })

  it('есть подписи про номера и раскраску', async () => {
    const { wrapper } = mountDialog()
    await nextTick()
    expect(wrapper.text()).toContain('номера цветов')
    expect(wrapper.text()).toContain('Раскрашивать клетки')
  })

  it('показывает номера цветов в превью легенды', async () => {
    const { wrapper } = mountDialog()
    await nextTick()
    const chips = wrapper.findAll('.legend-chip b')
    expect(chips.map((c) => c.text())).toEqual(['1', '2'])
  })

  it('прокидывает showNumbers и colorize в exportAndDownload', async () => {
    const { wrapper, store } = mountDialog()
    await nextTick()
    const spy = vi.spyOn(store, 'exportAndDownload').mockResolvedValue()

    // Выключаем номера и раскраску.
    const checkboxes = wrapper.findAll('input[type="checkbox"]')
    await checkboxes[1].setValue(false)
    await checkboxes[2].setValue(false)

    await wrapper.find('.modal-actions .primary').trigger('click')
    await nextTick()

    expect(spy).toHaveBeenCalledOnce()
    const options = spy.mock.calls[0][0]
    expect(options.showNumbers).toBe(false)
    expect(options.colorize).toBe(false)
  })

  it('по умолчанию прокидывает включённые номера и раскраску', async () => {
    const { wrapper, store } = mountDialog()
    await nextTick()
    const spy = vi.spyOn(store, 'exportAndDownload').mockResolvedValue()
    await wrapper.find('.modal-actions .primary').trigger('click')
    await nextTick()
    const options = spy.mock.calls[0][0]
    expect(options.showNumbers).toBe(true)
    expect(options.colorize).toBe(true)
  })
})
