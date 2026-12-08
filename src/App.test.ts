import { describe, it, expect, beforeEach } from 'vitest'
import App from './App.vue'
import { mountWithStore } from '@/test-utils'
import { useEditorStore } from '@/stores/editor'

function mountApp() {
  return mountWithStore(App, { mount: { attachTo: document.body } })
}

describe('App', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('рендерит шапку, тулбар и боковую панель', () => {
    const { wrapper } = mountApp()
    expect(wrapper.text()).toContain('Pixelman')
    expect(wrapper.find('.toolbar').exists()).toBe(true)
    expect(wrapper.find('.sidebar').exists()).toBe(true)
  })

  it('секции идут в порядке: палитра, слои, история', () => {
    const { wrapper } = mountApp()
    const titles = wrapper.findAll('.section-title').map((t) => t.text())
    expect(titles).toEqual(['Палитра', 'Слои', 'История'])
  })

  it('кнопка "Новый" открывает модалку и создаёт холст', async () => {
    const { wrapper } = mountApp()
    const store = useEditorStore()
    const newBtn = wrapper.findAll('.app-header button').find((b) => b.text() === 'Новый')!
    await newBtn.trigger('click')
    expect(wrapper.find('.modal').exists()).toBe(true)

    const widthInput = wrapper.find('.modal input[type="number"]')
    await widthInput.setValue('20')
    const createBtn = wrapper.findAll('.modal-actions button').find((b) => b.text() === 'Создать')!
    await createBtn.trigger('click')
    expect(store.doc?.width).toBe(20)
    expect(wrapper.find('.modal').exists()).toBe(false)
  })

  it('кнопки импорта слоя и экспорта доступны только при документе', async () => {
    const { wrapper } = mountApp()
    const store = useEditorStore()
    const importLayer = wrapper.findAll('.app-header button').find((b) => b.text().includes('Импорт слоя'))!
    expect(importLayer.attributes('disabled')).toBeDefined()
    store.newDocument(8, 8)
    await wrapper.vm.$nextTick()
    expect(importLayer.attributes('disabled')).toBeUndefined()
  })

  it('«Сохранить» недоступна без документа, «Открыть» — всегда', async () => {
    const { wrapper } = mountApp()
    const saveBtn = wrapper.findAll('.app-header button').find((b) => b.text() === 'Сохранить')!
    const openBtn = wrapper.findAll('.app-header button').find((b) => b.text() === 'Открыть')!
    expect(saveBtn.attributes('disabled')).toBeDefined()
    expect(openBtn.attributes('disabled')).toBeUndefined()

    const store = useEditorStore()
    store.newDocument(8, 8)
    await wrapper.vm.$nextTick()
    expect(saveBtn.attributes('disabled')).toBeUndefined()
    expect(openBtn.attributes('disabled')).toBeUndefined()
  })

  it('показывает модалку при попытке заменить документ с несохранёнными изменениями', async () => {
    const { wrapper } = mountApp()
    const store = useEditorStore()
    store.newDocument(8, 8)
    // Нарисуем что-нибудь, чтобы появились несохранённые изменения
    store.selectedColor = store.palette.find((c) => c.code === '310')!
    store.beginStroke()
    store.paintTo(0, 0)
    store.endStroke()
    expect(store.hasUnsavedChanges).toBe(true)

    // Нажмём «Открыть» — должна появиться модалка
    const openBtn = wrapper.findAll('.app-header button').find((b) => b.text() === 'Открыть')!
    await openBtn.trigger('click')
    expect(wrapper.find('.modal-backdrop').exists()).toBe(true)
    expect(wrapper.text()).toContain('Несохранённые изменения')
  })

  it('горячая клавиша B (event.code) переключает на кисть независимо от раскладки', async () => {
    const { wrapper } = mountApp()
    const store = useEditorStore()
    store.tool = 'eraser'
    // Русская раскладка: event.key = 'и', но code = 'KeyB'.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB', key: 'и' }))
    await wrapper.vm.$nextTick()
    expect(store.tool).toBe('brush')
  })

  it('Ctrl+Z отменяет действие', async () => {
    const { wrapper } = mountApp()
    const store = useEditorStore()
    store.newDocument(8, 8)
    store.addLayer()
    expect(store.doc!.layers.length).toBe(2)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', key: 'я', ctrlKey: true }))
    await wrapper.vm.$nextTick()
    expect(store.doc!.layers.length).toBe(1)
  })

  it('игнорирует горячие клавиши при фокусе в поле ввода', async () => {
    const { wrapper } = mountApp()
    const store = useEditorStore()
    store.tool = 'eraser'
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()
    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB', key: 'b', bubbles: true }))
    await wrapper.vm.$nextTick()
    expect(store.tool).toBe('eraser')
    input.remove()
  })
})
