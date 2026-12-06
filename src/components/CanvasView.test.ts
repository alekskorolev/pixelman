import { describe, it, expect, beforeEach } from 'vitest'
import CanvasView from './CanvasView.vue'
import { mountWithStore } from '@/test-utils'
import { useEditorStore } from '@/stores/editor'

describe('CanvasView', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('показывает пустое состояние без документа', () => {
    const { wrapper } = mountWithStore(CanvasView)
    expect(wrapper.find('.canvas-empty').exists()).toBe(true)
    expect(wrapper.text()).toContain('Холст пуст')
    expect(wrapper.find('canvas').exists()).toBe(false)
  })

  it('рисует канвас и панель зума при наличии документа', () => {
    const { wrapper } = mountWithStore(CanvasView)
    const store = useEditorStore()
    store.newDocument(8, 8)
    return wrapper.vm.$nextTick().then(() => {
      expect(wrapper.find('.canvas-empty').exists()).toBe(false)
      expect(wrapper.find('canvas').exists()).toBe(true)
      expect(wrapper.find('.zoom-controls').exists()).toBe(true)
    })
  })

  it('кнопки зума вызывают изменение масштаба', async () => {
    const { wrapper } = mountWithStore(CanvasView)
    const store = useEditorStore()
    store.newDocument(8, 8)
    await wrapper.vm.$nextTick()
    const buttons = wrapper.findAll('.zoom-controls button')
    const before = store.zoom
    await buttons[0].trigger('click') // уменьшить
    expect(store.zoom).toBeLessThan(before)
    await buttons[1].trigger('click') // увеличить
    expect(store.zoom).toBeGreaterThanOrEqual(before)
  })

  it('показывает процент масштаба', async () => {
    const { wrapper } = mountWithStore(CanvasView)
    const store = useEditorStore()
    store.newDocument(8, 8)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.zoom-value').text()).toContain('%')
  })

  it('устанавливает курсор-пипетку для инструмента выбора цвета', async () => {
    const { wrapper } = mountWithStore(CanvasView)
    const store = useEditorStore()
    store.newDocument(8, 8)
    store.tool = 'picker'
    await wrapper.vm.$nextTick()
    expect(wrapper.find('canvas').attributes('style')).toContain('copy')
  })
})
