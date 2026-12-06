import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import CollapsibleSection from './CollapsibleSection.vue'

describe('CollapsibleSection', () => {
  it('показывает заголовок и содержимое, если открыт', () => {
    const wrapper = mount(CollapsibleSection, {
      props: { title: 'Слои' },
      slots: { default: '<p class="body">тело</p>' },
    })
    expect(wrapper.text()).toContain('Слои')
    expect(wrapper.find('.body').exists()).toBe(true)
  })

  it('сворачивается и разворачивается по клику на заголовок', async () => {
    const wrapper = mount(CollapsibleSection, {
      props: { title: 'Слои' },
      slots: { default: '<p class="body">тело</p>' },
    })
    const body = wrapper.find('.section-body')
    expect(body.isVisible()).toBe(true)

    await wrapper.find('.section-toggle').trigger('click')
    expect(wrapper.find('.section').classes()).toContain('collapsed')
    // v-show скрывает через inline-стиль.
    expect((body.element as HTMLElement).style.display).toBe('none')

    await wrapper.find('.section-toggle').trigger('click')
    expect(wrapper.find('.section').classes()).not.toContain('collapsed')
  })

  it('рендерит слот действий в шапке', () => {
    const wrapper = mount(CollapsibleSection, {
      props: { title: 'Слои' },
      slots: { actions: '<button class="act">＋</button>' },
    })
    expect(wrapper.find('.section-actions .act').exists()).toBe(true)
  })

  it('уважает начальное состояние open=false', () => {
    const wrapper = mount(CollapsibleSection, {
      props: { title: 'История', open: false },
      slots: { default: '<p class="body">тело</p>' },
    })
    expect(wrapper.find('.section').classes()).toContain('collapsed')
    expect((wrapper.find('.section-body').element as HTMLElement).style.display).toBe('none')
  })
})
