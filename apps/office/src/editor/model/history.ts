// Desfazer/refazer por fotos do documento. A cena é imutável, então cada foto guarda só referências.
export class History<T> {
  private past: T[] = [];
  private future: T[] = [];
  private lastKey = '';
  private lastAt = 0;
  constructor(public present: T, private readonly limit = 120) {}

  /** `key` junta mudanças seguidas do mesmo controle (arrastar um seletor de cor vira um passo só). */
  commit(next: T, key = '', now = Date.now()): void {
    if (next === this.present) return;
    const merge = key !== '' && key === this.lastKey && now - this.lastAt < 900;
    if (!merge) {
      this.past.push(this.present);
      if (this.past.length > this.limit) this.past.shift();
    }
    this.future = [];
    this.present = next;
    this.lastKey = key;
    this.lastAt = now;
  }
  undo(): boolean {
    const prev = this.past.pop();
    if (prev === undefined) return false;
    this.future.push(this.present);
    this.present = prev;
    this.lastKey = '';
    return true;
  }
  redo(): boolean {
    const next = this.future.pop();
    if (next === undefined) return false;
    this.past.push(this.present);
    this.present = next;
    this.lastKey = '';
    return true;
  }
  get canUndo(): boolean { return this.past.length > 0; }
  get canRedo(): boolean { return this.future.length > 0; }
}
