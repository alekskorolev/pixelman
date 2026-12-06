import { describe, it, expect, beforeEach } from 'vitest'
import ToolBar from './ToolBar.vue'
import { mountWithStore } from '@/test-utils'
import { useEditorStore } from '@/stores/editor'

describe('ToolBar', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('показывает все четыре инструмента', () => {
    const { wrapper } = mountWithStore(ToolBar)
    const labels = wrapper.findAll('.tool-button').map((b) => b.text())
    expect(labels.some((t) => t.includes('Кисть'))).toBe(true)
    expect(labels.some((t) => t.includes('Ластик'))).toBe(true)
    expect(labels.some((t) => t.includes('Пипетка'))).toBe(true)
    expect(labels.some((t) => t.includes('Заливка'))).toBe(true)
  })

  it('подсвечивает активный инструмент', async () => {
    const { wrapper } = mountWithStore(ToolBar)
    const store = useEditorStore()
    store.tool = 'eraser'
    await wrapper.vm.$nextTick()
    const active = wrapper.findAll('.tool-button').find((b) => b.classes().includes('active'))
    expect(active?.text()).toContain('Ластик')
  })

  it('переключает инструмент по клику', async () => {
    const { wrapper } = mountWithStore(ToolBar)
    const store = useEditorStore()
    const fill = wrapper.findAll('.tool-button').find((b) => b.text().includes('Заливка'))!
    await fill.trigger('click')
    expect(store.tool).toBe('fill')
  })

  it('переключает сетку по кнопке', async () => {
    const { wrapper } = mountWithStore(ToolBar)
    const store = useEditorStore()
    const before = store.showGrid
    const gridBtn = wrapper.findAll('.tool-button').find((b) => b.text().includes('Сетка'))!
    await gridBtn.trigger('click')
    expect(store.showGrid).toBe(!before)
  })

  it('меняет размер кисти через слайдер', async () => {
    const { wrapper } = mountWithStore(ToolBar)
    const store = useEditorStore()
    const range = wrapper.find('input[type="range"]')
    await range.setValue('5')
    expect(store.brushSize).toBe(5)
    expect(wrapper.text()).toContain('5 кл.')
  })
})
