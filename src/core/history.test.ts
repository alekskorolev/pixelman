import { describe, it, expect } from 'vitest'
import { SnapshotHistory } from './history'

describe('SnapshotHistory', () => {
  it('после reset хранит один шаг и не может откатиться', () => {
    const h = new SnapshotHistory<string>()
    h.reset('init', 'a')
    expect(h.size).toBe(1)
    expect(h.currentIndex).toBe(0)
    expect(h.current).toBe('a')
    expect(h.canUndo()).toBe(false)
    expect(h.canRedo()).toBe(false)
  })

  it('commit добавляет состояние и делает его текущим', () => {
    const h = new SnapshotHistory<string>()
    h.reset('init', 'a')
    h.commit('second', 'b')
    expect(h.size).toBe(2)
    expect(h.currentIndex).toBe(1)
    expect(h.current).toBe('b')
    expect(h.canUndo()).toBe(true)
    expect(h.canRedo()).toBe(false)
  })

  it('undo/redo ходят по истории', () => {
    const h = new SnapshotHistory<string>()
    h.reset('init', 'a')
    h.commit('b', 'b')
    h.commit('c', 'c')

    expect(h.undo()).toBe('b')
    expect(h.current).toBe('b')
    expect(h.undo()).toBe('a')
    expect(h.canUndo()).toBe(false)
    expect(h.undo()).toBeNull()
    expect(h.redo()).toBe('b')
    expect(h.redo()).toBe('c')
    expect(h.redo()).toBeNull()
  })

  it('новый commit после undo обрезает будущее', () => {
    const h = new SnapshotHistory<string>()
    h.reset('a', 'a')
    h.commit('b', 'b')
    h.commit('c', 'c')
    h.undo()
    h.commit('d', 'd')
    expect(h.labels).toEqual(['a', 'b', 'd'])
    expect(h.current).toBe('d')
    expect(h.canRedo()).toBe(false)
  })

  it('jumpTo перемещает к любому шагу', () => {
    const h = new SnapshotHistory<string>()
    h.reset('a', 'a')
    h.commit('b', 'b')
    h.commit('c', 'c')
    expect(h.jumpTo(0)).toBe('a')
    expect(h.currentIndex).toBe(0)
    expect(h.jumpTo(2)).toBe('c')
    expect(h.jumpTo(5)).toBeNull()
    expect(h.jumpTo(2)).toBeNull()
  })

  it('states и labels соответствуют шагам', () => {
    const h = new SnapshotHistory<number>()
    h.reset('a', 1)
    h.commit('b', 2)
    expect(h.labels).toEqual(['a', 'b'])
    expect(h.states).toEqual([1, 2])
  })

  it('обрезает историю при превышении лимита', () => {
    const h = new SnapshotHistory<number>(3)
    h.reset('0', 0)
    h.commit('1', 1)
    h.commit('2', 2)
    h.commit('3', 3)
    expect(h.size).toBe(3)
    expect(h.states).toEqual([1, 2, 3])
    expect(h.currentIndex).toBe(2)
  })
})
