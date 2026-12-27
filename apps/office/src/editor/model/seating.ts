// Onde o corpo fica em cada móvel de sentar: altura do assento, lugar do quadril e do joelho. Puro.
// Sem isto o boneco afunda na almofada. Medidas em metros, tiradas dos modelos de view/furniture.ts.

/** `hip` e `knee`: distância do centro do assento, para o lado que a pessoa olha. */
export interface Perch { h: number; hip: number; knee: number }
export const PERCH: Readonly<Record<string, Perch>> = {
  chair_ergonomic: { h: 0.51, hip: 0.02, knee: 0.33 },
  chair_gamer: { h: 0.51, hip: 0.02, knee: 0.33 },
  chair_meeting: { h: 0.49, hip: 0.02, knee: 0.32 },
  sofa_2: { h: 0.47, hip: 0.12, knee: 0.45 },
  sofa_3: { h: 0.47, hip: 0.12, knee: 0.45 },
  armchair: { h: 0.49, hip: 0.1, knee: 0.42 },
  waiting_bench: { h: 0.48, hip: -0.02, knee: 0.28 },
  beanbag: { h: 0.52, hip: 0.18, knee: 0.52 },
  garden_bench: { h: 0.45, hip: 0, knee: 0.3 },
  stool: { h: 0.52, hip: 0, knee: 0.28 },
};
export const perchOf = (catalogId: string): Perch => PERCH[catalogId] ?? PERCH.stool;

/** Segundos para sentar ou levantar. */
export const SETTLE = 0.42;
/** Um instante de quem senta (`into`) ou levanta: quanto do caminho já fez, se já está sentado, e a altura do pulinho. */
export function settleAt(t: number, into: boolean): { k: number; seated: boolean; rise: number } {
  const k = Math.min(1, Math.max(0, t / SETTLE)), near = into ? k : 1 - k, ease = k * k * (3 - 2 * k);
  return { k: ease, seated: near > 0.5, rise: near > 0.5 ? (1 - near) * 0.24 : near * 0.24 };
}
