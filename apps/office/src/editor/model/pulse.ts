// Ritmo do desenho: percebe quando o aparelho não acompanha e pede um visual mais leve.

/** `full`: tudo. `light`: celular e tela pequena. `min`: aparelho que não acompanhou nem o leve. */
export type Quality = 'full' | 'light' | 'min';
export const lighter = (q: Quality): Quality | null => (q === 'full' ? 'light' : q === 'light' ? 'min' : null);

/** Segundos observados por vez, e o ritmo abaixo do qual a cena parece travar. */
const SPAN = 3, SLOW = 22;

export class Pulse {
  private time = 0;
  private count = 0;
  /** Medidas ruins seguidas: uma só pode ser um engasgo de abertura. */
  private bad = 0;
  /** Um quadro do monitor, `dt` segundos depois do anterior. `true`: duas medidas seguidas lentas. */
  beat(dt: number): boolean {
    // Aba escondida ou troca de andar: não diz nada sobre a força do aparelho.
    if (dt <= 0 || dt > 0.5) { this.time = this.count = 0; return false; }
    this.time += dt; this.count++;
    if (this.time < SPAN) return false;
    const slow = this.count / this.time < SLOW;
    this.time = this.count = 0; this.bad = slow ? this.bad + 1 : 0;
    if (this.bad < 2) return false;
    this.bad = 0;
    return true;
  }
  reset(): void { this.time = this.count = this.bad = 0; }
}
