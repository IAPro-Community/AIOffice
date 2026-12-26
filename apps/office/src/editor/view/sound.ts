// Faz os sons do escritório na hora, sem arquivo de áudio: curtos, baixos e macios. O que pode tocar quem decide é model/sound.ts.
import { SoundGate, type SoundKind, type SoundPrefs } from '../model/sound.ts';

/** Uma nota: sobe rápido e some devagar. `to`: a altura escorrega até lá no começo. */
function tone(ac: AudioContext, out: AudioNode, type: OscillatorType, freq: number, t: number, peak: number, rise: number, fall: number, to?: number): void {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + Math.min(fall, 0.08));
  swell(g, t, peak, rise, fall);
  o.connect(g).connect(out); o.start(t); o.stop(t + rise + fall + 0.05);
}
function swell(g: GainNode, t: number, peak: number, rise: number, fall: number): void {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + rise);
  g.gain.exponentialRampToValueAtTime(0.0001, t + rise + fall);
}
function hiss(ac: AudioContext): AudioBuffer {
  const b = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.06), ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
/** Rajada de teclas: estalos de chiado com intervalo irregular, como digitação de verdade. */
function keys(ac: AudioContext, out: AudioNode, t: number, gain: number, count: number, noise: AudioBuffer): void {
  let at = t;
  for (let i = 0; i < Math.max(1, Math.min(8, count)); i++) {
    const src = ac.createBufferSource(), band = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noise; band.type = 'bandpass'; band.frequency.value = 1900 + Math.random() * 1500; band.Q.value = 1.4;
    swell(g, at, 0.08 * gain * (0.6 + Math.random() * 0.4), 0.0015, 0.022 + Math.random() * 0.012);
    src.connect(band).connect(g).connect(out); src.start(at, Math.random() * 0.02, 0.04);
    at += 0.06 + Math.random() * 0.08 + (Math.random() < 0.15 ? 0.12 : 0);
  }
}
function voice(ac: AudioContext, dest: AudioNode, kind: SoundKind, t: number, g: number, pan: number, count: number, noise: AudioBuffer): void {
  let out = dest;
  if (pan && typeof ac.createStereoPanner === 'function') { const p = ac.createStereoPanner(); p.pan.value = pan; p.connect(dest); out = p; }
  switch (kind) {
    // Sino: duas notas juntas e outra logo depois, que demoram a sumir.
    case 'chime': tone(ac, out, 'sine', 880, t, 0.16 * g, 0.012, 1.1); tone(ac, out, 'sine', 1318.5, t, 0.08 * g, 0.012, 1.1); tone(ac, out, 'sine', 1174.7, t + 0.14, 0.1 * g, 0.012, 1.1); return;
    case 'pop': tone(ac, out, 'triangle', 740, t, 0.14 * g, 0.008, 0.15, 330); return;
    case 'elevator': tone(ac, out, 'sine', 784, t, 0.11 * g, 0.004, 1.5); tone(ac, out, 'sine', 1568, t, 0.025 * g, 0.004, 0.7); tone(ac, out, 'sine', 2164, t, 0.012 * g, 0.004, 0.25); return;
    case 'keys': keys(ac, out, t, g, count, noise); return;
    case 'pingpong': tone(ac, out, 'sine', 1250, t, 0.09 * g, 0.002, 0.06, 880); return;
    case 'table': tone(ac, out, 'sine', 760, t, 0.06 * g, 0.002, 0.045, 520); return;
    case 'arcade': {
      const soft = ac.createBiquadFilter(), notes = [1046.5, 1318.5, 1568, 1760, 2093];
      soft.type = 'lowpass'; soft.frequency.value = 2600; soft.connect(out);
      for (let i = 0; i < 3; i++) tone(ac, soft, 'square', notes[Math.floor(Math.random() * notes.length)], t + i * 0.055, 0.03 * g, 0.003, 0.05);
    }
  }
}

export class SoundBoard {
  private readonly gate = new SoundGate();
  private ac: AudioContext | null = null;
  private out: AudioNode | null = null;
  private noise: AudioBuffer | null = null;
  private on = false;

  configure(on: boolean, prefs: SoundPrefs): void {
    this.on = on; this.gate.configure(on, prefs);
    // Desligado não gasta nada do aparelho.
    if (!on) void this.ac?.suspend().catch(() => undefined);
  }
  /** O navegador só libera som depois de um clique ou tecla: chame de dentro de um. */
  async unlock(): Promise<void> {
    if (!this.on) return;
    try {
      if (!this.ac) {
        const ac = new AudioContext(), soft = ac.createDynamicsCompressor();
        // Vários juntos nunca estouram.
        soft.threshold.value = -18; soft.knee.value = 12; soft.ratio.value = 6; soft.connect(ac.destination);
        this.ac = ac; this.out = soft; this.noise = hiss(ac);
      }
      if (this.ac.state !== 'running') await this.ac.resume();
    } catch { /* Aparelho sem saída de som: o escritório segue mudo. */ }
  }
  /** Toca se a escolha da pessoa e os limites deixarem. Diz se tocou. */
  play(kind: SoundKind, { gain = 1, pan = 0, count = 4 }: { gain?: number; pan?: number; count?: number } = {}): boolean {
    const { ac, out, noise } = this;
    if (!ac || !out || !noise || ac.state !== 'running') return false;
    const g = this.gate.decide(kind, performance.now(), { hidden: document.hidden, gain });
    if (g === null) return false;
    try { voice(ac, out, kind, ac.currentTime + 0.01, g, pan, count, noise); return true; } catch { return false; }
  }
  dispose(): void { this.on = false; void this.ac?.close().catch(() => undefined); this.ac = this.out = this.noise = null; }
}
