import { describe, it, expect, beforeEach } from 'vitest'
import LayersPanel from './LayersPanel.vue'
import { mountWithStore } from '@/test-utils'
import { useEditorStore } from '@/stores/editor'

function mountWithDoc(width = 8, height = 8) {
  let store!: ReturnType<typeof useEditorStore>
  const result = mountWithStore(LayersPanel, {
    setup: () => {
      store = useEditorStore()
      store.newDocument(width, height)
    },
  })
  return { ...result, store }
}

describe('LayersPanel', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('показывает слои сверху вниз (верхний первым)', async () => {
    const { wrapper, store } = mountWithDoc()
    store.addLayer()
    await wrapper.vm.$nextTick()
    const rows = wrapper.findAll('.layer-row')
    expect(rows.length).toBe(2)
    const topName = store.doc!.layers[store.doc!.layers.length - 1].name
    expect(rows[0].text()).toContain(topName)
  })

  it('клик по слою делает его активным', async () => {
    const { wrapper, store } = mountWithDoc()
    store.addLayer()
    await wrapper.vm.$nextTick()
    const bottomId = store.doc!.layers[0].id
    const rows = wrapper.findAll('.layer-row')
    await rows[rows.length - 1].trigger('click')
    expect(store.doc!.activeLayerId).toBe(bottomId)
  })

  it('кнопка видимости переключает видимость слоя', async () => {
    const { wrapper, store } = mountWithDoc()
    const row = wrapper.find('.layer-row')
    const before = store.doc!.layers[0].visible
    await row.find('.icon-button').trigger('click')
    expect(store.doc!.layers[0].visible).toBe(!before)
  })

  it('прозрачность показывается только у активного слоя', async () => {
    const { wrapper, store } = mountWithDoc()
    store.addLayer()
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.opacity-row').length).toBe(1)
  })

  it('изменение прозрачности применяется к слою', async () => {
    const { wrapper, store } = mountWithDoc()
    const range = wrapper.find('.opacity-row input[type="range"]')
    await range.setValue('50')
    expect(store.doc!.layers[0].opacity).toBeCloseTo(0.5, 5)
  })

  it('переименование слоя по двойному клику', async () => {
    const { wrapper, store } = mountWithDoc()
    await wrapper.find('.layer-name').trigger('dblclick')
    const input = wrapper.find('.layer-name-input')
    expect(input.exists()).toBe(true)
    await input.setValue('Фон')
    await input.trigger('keydown', { key: 'Enter' })
    expect(store.doc!.layers[0].name).toBe('Фон')
  })

  it('перетаскивание меняет порядок слоёв', async () => {
    const { wrapper, store } = mountWithDoc()
    store.addLayer()
    store.addLayer()
    await wrapper.vm.$nextTick()
    const ids = store.doc!.layers.map((l) => l.id)

    const rows = wrapper.findAll('.layer-row')
    await rows[rows.length - 1].trigger('dragstart')
    await rows[0].trigger('dragover')
    await rows[0].trigger('drop')

    expect(store.doc!.layers.map((l) => l.id)).toEqual([ids[1], ids[2], ids[0]])
  })

  it('показывает подсказку о порядке и прозрачности', () => {
    const { wrapper } = mountWithDoc()
    expect(wrapper.text()).toContain('перетаскиванием')
  })
})
