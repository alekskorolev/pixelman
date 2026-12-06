import { describe, it, expect, beforeEach } from 'vitest'
import HistoryPanel from './HistoryPanel.vue'
import { mountWithStore } from '@/test-utils'
import { useEditorStore } from '@/stores/editor'

describe('HistoryPanel', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('кнопки отмены/повтора заблокированы на чистой истории', () => {
    const { wrapper } = mountWithStore(HistoryPanel)
    const store = useEditorStore()
    store.newDocument(8, 8)
    const buttons = wrapper.findAll('.history-actions button')
    expect(buttons[0].attributes('disabled')).toBeDefined()
    expect(buttons[1].attributes('disabled')).toBeDefined()
  })

  it('показывает шаги истории без нумерации', async () => {
    const { wrapper } = mountWithStore(HistoryPanel)
    const store = useEditorStore()
    store.newDocument(8, 8)
    store.addLayer()
    await wrapper.vm.$nextTick()
    const rows = wrapper.findAll('.history-row')
    expect(rows.length).toBe(2)
    // Номера шагов больше не выводятся.
    expect(wrapper.find('.index').exists()).toBe(false)
    expect(rows[1].text()).toContain('Новый слой')
  })

  it('показывает превью каждого шага', async () => {
    const { wrapper } = mountWithStore(HistoryPanel)
    const store = useEditorStore()
    store.newDocument(8, 8)
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.history-thumb').length).toBe(store.historyPreviews.length)
  })

  it('отмена становится доступной после действия', async () => {
    const { wrapper } = mountWithStore(HistoryPanel)
    const store = useEditorStore()
    store.newDocument(8, 8)
    store.addLayer()
    await wrapper.vm.$nextTick()
    expect(store.canUndo).toBe(true)
    const undoBtn = wrapper.findAll('.history-actions button')[0]
    expect(undoBtn.attributes('disabled')).toBeUndefined()
  })

  it('клик по шагу перемещает документ в это состояние', async () => {
    const { wrapper } = mountWithStore(HistoryPanel)
    const store = useEditorStore()
    store.newDocument(8, 8)
    store.addLayer()
    await wrapper.vm.$nextTick()
    expect(store.doc!.layers.length).toBe(2)
    const rows = wrapper.findAll('.history-row')
    await rows[0].trigger('click')
    expect(store.doc!.layers.length).toBe(1)
  })

  it('кнопка отмены вызывает undo', async () => {
    const { wrapper } = mountWithStore(HistoryPanel)
    const store = useEditorStore()
    store.newDocument(8, 8)
    store.addLayer()
    await wrapper.vm.$nextTick()
    await wrapper.findAll('.history-actions button')[0].trigger('click')
    expect(store.doc!.layers.length).toBe(1)
  })
})
