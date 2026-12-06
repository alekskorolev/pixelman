import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { mount, type VueWrapper } from '@vue/test-utils'
import type { Component, Plugin } from 'vue'

/**
 * Хелпер для компонентных тестов: создаёт свежий Pinia, монтирует компонент
 * с этим стора-плагином и возвращает обёртку. Убирает дублирование
 * `createPinia`/`setActivePinia` в каждом тесте.
 */
export function mountWithStore(
  component: Component,
  options: Record<string, unknown> = {},
): { wrapper: VueWrapper; pinia: Pinia } {
  const pinia = createPinia()
  setActivePinia(pinia)
  const global = (options.global as Record<string, unknown> | undefined) ?? {}
  const plugins = [pinia, ...((global.plugins as Plugin[]) ?? [])]
  const wrapper = mount(component, {
    ...options,
    global: {
      ...global,
      plugins,
    },
  })
  return { wrapper, pinia }
}
