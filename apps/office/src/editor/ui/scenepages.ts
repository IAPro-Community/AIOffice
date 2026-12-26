// Páginas "Cenário" e "Sons" do menu Mais opções. Abrem no lugar das linhas e têm volta.
import { goodSlots, readSlots, SEASON_NAMES, SEASONS, SLOT_NAMES, type Season, type SeasonChoice, type Slot } from '../model/season.ts';
import { SOUND_GROUPS, type SoundGroup, type SoundKind, type SoundPrefs } from '../model/sound.ts';
import { TINTS } from '../view/season.ts';
import type { App } from './app.ts';
import { h, icon } from './dom.ts';

/** Redesenha a página e devolve o foco ao controle `k`. */
type Redraw = (k: string) => void;

const GROUPS: Record<SoundGroup, { name: string; ico: string; sample: SoundKind }> = {
  alerts: { name: 'Avisos', ico: 'bell', sample: 'chime' }, keys: { name: 'Teclado', ico: 'keyboard', sample: 'keys' },
  elevator: { name: 'Elevador', ico: 'arrow-up-down', sample: 'elevator' }, social: { name: 'Rodas', ico: 'gamepad-2', sample: 'pingpong' },
};
const head = (title: string, back: () => void): HTMLElement => h('div', { class: 'phead' }, h('button', { type: 'button', class: 'icon', 'data-turn': 'back', 'aria-label': 'Voltar', title: 'Voltar', onclick: back }, icon('arrow-left')), h('strong', {}, title));
const flip = (k: string, label: string, on: boolean, f: () => void): HTMLElement => h('button', { type: 'button', role: 'switch', class: 'flip', 'data-turn': k, 'aria-checked': String(on), onclick: f }, h('span', {}, label), h('i', { 'aria-hidden': 'true' }));

/** O nome que aparece na linha do menu. */
export const seasonWord = (app: App): string => (app.habits.season === 'auto' ? `automático (${SEASON_NAMES[app.due]})` : SEASON_NAMES[app.habits.season]);

export function seasonPage(app: App, back: () => void, redraw: Redraw): HTMLElement[] {
  const { season, holidays, slots } = app.habits, auto = season === 'auto';
  const pick = (c: SeasonChoice): void => { app.setHabits({ season: c }); redraw(`s-${c}`); };
  const option = (c: SeasonChoice, name: string): HTMLElement => h('button', { type: 'button', role: 'radio', 'data-turn': `s-${c}`, 'aria-checked': String(season === c), onclick: () => pick(c) }, c === 'auto' ? icon('calendar') : h('i', { class: 'dot', 'aria-hidden': 'true', style: { background: c === 'none' ? '#8b94a7' : `linear-gradient(135deg, ${TINTS[c].rug} 50%, ${TINTS[c].light} 50%)` } }), h('span', {}, name));
  // Avisos moram aqui dentro: em tela estreita o menu cobre o aviso comum.
  const bad = h('p', { class: 'warn', role: 'alert', hidden: true }, icon('triangle-alert'), 'Os horários precisam ficar em ordem, do amanhecer até a noite.');
  const change = (i: number, p: Partial<Slot>, el: HTMLInputElement | HTMLSelectElement): void => {
    const next = slots.map((s, j) => (j === i ? { ...s, ...p } : s));
    if (goodSlots(next)) { app.setHabits({ slots: readSlots(next) }); redraw(el.dataset.turn!); return; }
    if (p.start !== undefined) el.value = slots[i].start;
    bad.hidden = false;
  };
  return [
    head('Cenário', back),
    h('div', { class: 'opts', role: 'radiogroup', 'aria-label': 'Cenário' }, option('auto', 'Automático'), ...SEASONS.map((s) => option(s, SEASON_NAMES[s]))),
    ...(app.mode === 'edit' ? [h('p', { class: 'warn' }, icon('eye'), 'O cenário aparece no modo Ver.')] : []),
    h('p', { class: 'hint' }, 'Automático alterna por datas e horários. Selecione outro cenário para mantê-lo fixo.'),
    ...(auto ? [
      flip('holidays', 'Datas comemorativas', holidays, () => { app.setHabits({ holidays: !holidays }); redraw('holidays'); }),
      h('div', { class: 'slots' }, ...slots.map((s, i) => h('div', {},
        h('span', {}, SLOT_NAMES[i]),
        h('input', { type: 'time', required: true, value: s.start, 'data-turn': `t${i}`, 'aria-label': `${SLOT_NAMES[i]}: começa às`, onchange: (e: Event) => { const el = e.target as HTMLInputElement; change(i, { start: el.value }, el); } }),
        h('select', { 'data-turn': `c${i}`, 'aria-label': `${SLOT_NAMES[i]}: cenário`, onchange: (e: Event) => { const el = e.target as HTMLSelectElement; change(i, { season: el.value as Season }, el); } }, ...SEASONS.map((v) => h('option', { value: v, selected: v === s.season }, SEASON_NAMES[v])))))),
      bad,
      h('p', { class: 'hint' }, 'Usa o relógio e o fuso horário do dispositivo. Cada cenário vale até o próximo horário.'),
    ] : []),
  ];
}

export function soundPage(app: App, back: () => void, redraw: Redraw): HTMLElement[] {
  const { sound: on, sounds } = app.habits, set = (p: Partial<SoundPrefs>): void => app.setHabits({ sounds: { ...app.habits.sounds, ...p } });
  // O som de amostra sai do próprio clique: é ele que libera o áudio no navegador.
  const taste = (k: SoundKind): void => { void app.board.unlock().then(() => app.board.play(k)); };
  const share = h('output', {}, `${Math.round(sounds.volume * 100)}%`);
  return [
    head('Sons', back),
    flip('sound', 'Sons do escritório', on, () => { app.setHabits({ sound: !on }); if (!on) taste('pop'); redraw('sound'); }),
    h('p', { class: 'hint' }, 'Sintetizados no navegador e baixinhos. Com a aba oculta, só o sino de "precisa de você".'),
    h('label', { class: 'vol' }, h('span', {}, 'Volume'), share, h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(sounds.volume * 100), disabled: !on, 'data-turn': 'vol', 'aria-label': 'Volume',
      oninput: (e: Event) => { share.textContent = `${(e.target as HTMLInputElement).value}%`; }, onchange: (e: Event) => { set({ volume: Number((e.target as HTMLInputElement).value) / 100 }); taste('pop'); } })),
    h('div', { class: 'opts', role: 'group', 'aria-label': 'O que toca' }, ...SOUND_GROUPS.map((g) => h('button', { type: 'button', 'data-turn': `g-${g}`, disabled: !on, 'aria-pressed': String(sounds[g]), onclick: () => { const now = !sounds[g]; set({ [g]: now }); if (now) taste(GROUPS[g].sample); redraw(`g-${g}`); } }, icon(GROUPS[g].ico), h('span', {}, GROUPS[g].name)))),
    h('p', { class: 'hint' }, 'Avisos: sino e estalo · Teclado: quem digita nas salas à vista · Elevador: chegadas e saídas · Rodas: pingue-pongue e fliperama.'),
  ];
}
