/**
 * История операций на снапшотах документа.
 * Простая и надёжная схема: каждый шаг хранит полную копию документа.
 * Позже можно заменить на патчи/дельта-хранение без изменения интерфейса.
 *
 * Базовый снапшот (первое состояние) никогда не вытесняется — undo всегда
 * может откатить к нему, даже после переполнения лимита.
 *
 * Каждая запись хранит revision — номер ревизии документа. Это позволяет
 * вычислять hasUnsavedChanges как `currentRevision !== savedRevision` (B3).
 */
export interface HistoryEntry<T> {
  label: string
  state: T
  revision: number
}

export class SnapshotHistory<T> {
  private entries: HistoryEntry<T>[] = []
  private index = -1

  constructor(private readonly limit = 60) {}

  reset(label: string, state: T, revision: number): void {
    // Сохраняем базовый снапшот — первое состояние после создания/открытия
    this.entries = [{ label, state, revision }]
    this.index = 0
  }

  get size(): number {
    return this.entries.length
  }

  get currentIndex(): number {
    return this.index
  }

  get current(): T | null {
    return this.index >= 0 ? this.entries[this.index].state : null
  }

  /** Текущая revision — для вычисления hasUnsavedChanges (B3). */
  get currentRevision(): number {
    return this.index >= 0 ? this.entries[this.index].revision : -1
  }

  get labels(): string[] {
    return this.entries.map((entry) => entry.label)
  }

  get states(): T[] {
    return this.entries.map((entry) => entry.state)
  }

  canUndo(): boolean {
    return this.index > 0
  }

  canRedo(): boolean {
    return this.index >= 0 && this.index < this.entries.length - 1
  }

  /** Добавляет новое состояние. Если мы были в середине истории — будущее обрезается. */
  commit(label: string, state: T, revision: number): void {
    if (this.index < this.entries.length - 1) {
      this.entries = this.entries.slice(0, this.index + 1)
    }
    this.entries.push({ label, state, revision })
    if (this.entries.length > this.limit + 1) {
      // Удаляем второй элемент (не base), чтобы base всегда был доступен
      this.entries.splice(1, 1)
      this.index -= 1
    }
    this.index = this.entries.length - 1
  }

  undo(): T | null {
    if (!this.canUndo()) return null
    this.index -= 1
    return this.entries[this.index].state
  }

  redo(): T | null {
    if (!this.canRedo()) return null
    this.index += 1
    return this.entries[this.index].state
  }

  jumpTo(index: number): T | null {
    if (index < 0 || index >= this.entries.length || index === this.index) return null
    this.index = index
    return this.entries[index].state
  }
}
