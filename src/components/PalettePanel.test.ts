import { describe, it, expect } from 'vitest'
import PalettePanel from './PalettePanel.vue'
import { mountWithStore } from '@/test-utils'
import { useEditorStore } from '@/stores/editor'

describe('PalettePanel', () => {
  it('показывает текущий выбранный цвет', () => {
    const { wrapper } = mountWithStore(PalettePanel)
    const store = useEditorStore()
    expect(wrapper.text()).toContain(store.selectedColor.code)
    expect(wrapper.text()).toContain(store.selectedColor.name)
  })

  it('рендерит квадратики палитры', () => {
    const { wrapper } = mountWithStore(PalettePanel)
    const store = useEditorStore()
    expect(wrapper.findAll('.palette-swatch').length).toBe(store.palette.length)
  })

  it('выбор цвета мышью меняет selectedColor', async () => {
    const { wrapper } = mountWithStore(PalettePanel)
    const store = useEditorStore()
    const target = store.palette.find((c) => c.code !== store.selectedColor.code)!
    // Находим кнопку по title.
    const button = wrapper
      .findAll('.palette-swatch')
      .find((b) => (b.attributes('title') ?? '').startsWith(target.code))!
    await button.trigger('click')
    expect(store.selectedColor.code).toBe(target.code)
  })

  it('поиск фильтрует палитру', async () => {
    const { wrapper } = mountWithStore(PalettePanel)
    const store = useEditorStore()
    await wrapper.find('input[type="search"]').setValue('310')
    const shown = wrapper.findAll('.palette-swatch').length
    expect(shown).toBeLessThan(store.palette.length)
    expect(wrapper.text()).toContain('310')
  })

  it('показывает сообщение, если ничего не найдено', async () => {
    const { wrapper } = mountWithStore(PalettePanel)
    await wrapper.find('input[type="search"]').setValue('нет-такого-цвета-xyz')
    expect(wrapper.findAll('.palette-swatch').length).toBe(0)
    expect(wrapper.text()).toContain('Ничего не найдено')
  })

  it('кнопка пипетки переключает инструмент', async () => {
    const { wrapper } = mountWithStore(PalettePanel)
    const store = useEditorStore()
    expect(store.tool).toBe('brush')

    await wrapper.find('.picker-button').trigger('click')
    expect(store.tool).toBe('picker')
    expect(wrapper.find('.picker-hint').exists()).toBe(true)

    await wrapper.find('.picker-button').trigger('click')
    expect(store.tool).toBe('brush')
    expect(wrapper.find('.picker-hint').exists()).toBe(false)
  })

  it('выбор цвета сбрасывает инструмент пипетки на кисть', async () => {
    const { wrapper } = mountWithStore(PalettePanel)
    const store = useEditorStore()
    store.tool = 'picker'
    const target = store.palette.find((c) => c.code !== store.selectedColor.code)!
    const button = wrapper
      .findAll('.palette-swatch')
      .find((b) => (b.attributes('title') ?? '').startsWith(target.code))!
    await button.trigger('click')
    expect(store.tool).toBe('brush')
  })
})
