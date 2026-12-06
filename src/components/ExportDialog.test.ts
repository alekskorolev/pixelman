import { describe, it, expect, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'
import ExportDialog from './ExportDialog.vue'
import { mountWithStore } from '@/test-utils'
import { useEditorStore } from '@/stores/editor'

// renderScheme требует реальный 2D-контекст canvas, которого нет в happy-dom,
// поэтому мокаем модуль экспорта целиком.
vi.mock('@/core/export', () => ({
  renderScheme: vi.fn(() => ({
    canvas: document.createElement('canvas'),
    usedColors: [
      { color: { code: '310', name: 'Black', hex: '#000000', rgb: [0, 0, 0] }, count: 5 },
      { color: { code: 'B5200', name: 'White', hex: '#ffffff', rgb: [255, 255, 255] }, count: 3 },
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

describe('ExportDialog', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('на монтировании считает цвета и бусины', async () => {
    const { wrapper } = mountDialog()
    await nextTick()
    expect(wrapper.text()).toContain('310')
    expect(wrapper.text()).toContain('× 5')
    expect(wrapper.text()).toContain('B5200')
  })

  it('показывает количество цветов и бусин', async () => {
    const { wrapper } = mountDialog()
    await nextTick()
    expect(wrapper.text()).toContain('2')
    expect(wrapper.text()).toContain('8')
  })

  it('кнопка скачивания вызывает exportAndDownload', async () => {
    const { wrapper, store } = mountDialog()
    await nextTick()
    const spy = vi.spyOn(store, 'exportAndDownload').mockResolvedValue()
    await wrapper.find('.modal-actions .primary').trigger('click')
    await nextTick()
    expect(spy).toHaveBeenCalledOnce()
  })

  it('закрывается по кнопке Закрыть', async () => {
    const { wrapper } = mountDialog()
    await nextTick()
    await wrapper.find('.modal-actions button').trigger('click')
    expect(wrapper.emitted('close')).toBeTruthy()
  })
})
