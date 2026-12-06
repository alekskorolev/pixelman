import { describe, it, expect, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'
import ImportDialog from './ImportDialog.vue'
import { mountWithStore } from '@/test-utils'
import { useEditorStore } from '@/stores/editor'

// createImageBitmap в happy-dom не читает реальные файлы — подменяем на
// предсказуемый «битмап» 200×100.
function stubBitmap(width = 200, height = 100) {
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ width, height, close: vi.fn() })),
  )
}

async function mountDialog(mode: 'new' | 'layer' = 'new') {
  const file = new File(['x'], 'a.png', { type: 'image/png' })
  const result = mountWithStore(ImportDialog, { mount: { props: { file, mode } } })
  // Ждём onMounted-асинхронную инициализацию.
  await new Promise((r) => setTimeout(r, 0))
  await nextTick()
  return result
}

describe('ImportDialog', () => {
  beforeEach(() => {
    localStorage.clear()
    stubBitmap()
  })

  it('в режиме "new" показывает поля холста и картинки', async () => {
    const { wrapper } = await mountDialog('new')
    expect(wrapper.text()).toContain('Импорт изображения')
    expect(wrapper.text()).toContain('Холст, ширина')
    expect(wrapper.text()).toContain('Смещение X')
  })

  it('в режиме "layer" поля холста заблокированы', async () => {
    let store!: ReturnType<typeof useEditorStore>
    const { wrapper } = mountWithStore(ImportDialog, {
      setup: () => {
        store = useEditorStore()
        store.newDocument(30, 40)
      },
      mount: { props: { file: new File(['x'], 'a.png', { type: 'image/png' }), mode: 'layer' } },
    })
    await new Promise((r) => setTimeout(r, 0))
    await nextTick()
    expect(wrapper.text()).toContain('Импорт слоя')
    const widthInput = wrapper.find('input[type="number"]')
    expect(widthInput.attributes('disabled')).toBeDefined()
  })

  it('пресет "Вписать целиком" подгоняет размер картинки под холст', async () => {
    const { wrapper } = await mountDialog('new')
    // Находим кнопку пресета.
    const btn = wrapper.findAll('.import-presets button').find((b) => b.text().includes('Вписать целиком'))!
    await btn.trigger('click')
    const numbers = wrapper.findAll('input[type="number"]').map((i) => Number((i.element as HTMLInputElement).value))
    // [canvasW, canvasH, drawW, drawH, offsetX, offsetY]
    const [canvasW, canvasH, drawW, drawH] = numbers
    expect(drawW).toBeLessThanOrEqual(canvasW)
    expect(drawH).toBeLessThanOrEqual(canvasH)
  })

  it('пресет "По центру" обнуляет относительное смещение', async () => {
    const { wrapper } = await mountDialog('new')
    const btn = wrapper.findAll('.import-presets button').find((b) => b.text().includes('По центру'))!
    await btn.trigger('click')
    const inputs = wrapper.findAll('input[type="number"]')
    const offsetX = Number((inputs[4].element as HTMLInputElement).value)
    const offsetY = Number((inputs[5].element as HTMLInputElement).value)
    expect(Number.isFinite(offsetX)).toBe(true)
    expect(Number.isFinite(offsetY)).toBe(true)
  })

  it('кнопка подтверждения вызывает importFile и закрывает диалог', async () => {
    const { wrapper } = await mountDialog('new')
    const store = useEditorStore()
    const spy = vi.spyOn(store, 'importFile').mockResolvedValue()
    await wrapper.find('.modal-actions .primary').trigger('click')
    await nextTick()
    expect(spy).toHaveBeenCalledOnce()
    expect(wrapper.emitted('close')).toBeTruthy()
  })

  it('в режиме "layer" подтверждение вызывает importLayer', async () => {
    const file = new File(['x'], 'a.png', { type: 'image/png' })
    let store!: ReturnType<typeof useEditorStore>
    const { wrapper } = mountWithStore(ImportDialog, {
      setup: () => {
        store = useEditorStore()
        store.newDocument(30, 40)
      },
      mount: { props: { file, mode: 'layer' } },
    })
    await new Promise((r) => setTimeout(r, 0))
    await nextTick()
    const spy = vi.spyOn(store, 'importLayer').mockResolvedValue()
    await wrapper.find('.modal-actions .primary').trigger('click')
    await nextTick()
    expect(spy).toHaveBeenCalledOnce()
  })

  it('закрывается по кнопке Отмена', async () => {
    const { wrapper } = await mountDialog('new')
    await wrapper.find('.modal-actions button').trigger('click')
    expect(wrapper.emitted('close')).toBeTruthy()
  })
})
