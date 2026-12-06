import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { mount, type VueWrapper } from '@vue/test-utils'
import type { Component, Plugin } from 'vue'

export interface MountWithStoreOptions {
  /** Опции монтирования @vue/test-utils. */
  mount?: Record<string, unknown>
  /** Подготовка стора до монтирования (например, newDocument). */
  setup?: () => void
}

/**
 * Хелпер для компонентных тестов: создаёт свежий Pinia, при необходимости
 * готовит стор (`setup`), монтирует компонент с этим стора-плагином и
 * возвращает обёртку. Убирает дублирование `createPinia`/`setActivePinia`.
 */
export function mountWithStore(
  component: Component,
  options: MountWithStoreOptions = {},
): { wrapper: VueWrapper; pinia: Pinia } {
  const pinia = createPinia()
  setActivePinia(pinia)
  options.setup?.()
  const mountOptions = options.mount ?? {}
  const global = (mountOptions.global as Record<string, unknown> | undefined) ?? {}
  const plugins = [pinia, ...((global.plugins as Plugin[]) ?? [])]
  const wrapper = mount(component, {
    ...mountOptions,
    global: {
      ...global,
      plugins,
    },
  })
  return { wrapper, pinia }
}
