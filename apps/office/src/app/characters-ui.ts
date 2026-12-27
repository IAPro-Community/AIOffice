/**
 * Personagens na tela: a lista de quem está no prédio, a ficha de cada um (personalidade, bordão,
 * amizades, rivalidades, carteira e extrato) e o editor de nome e aparência.
 * Só mostra e pergunta; quem grava é o prédio, e quem paga é a carteira.
 */
import './characters.css';
import { appearanceFromSeed, characterSprite, type Appearance } from '@aioffice/client/src/art/index.ts';
import { editorConflict, editorOptions, fitToOptions } from '@aioffice/client/src/art/character/appearance.ts';
import { bondBetween, personaFor, TRAITS, type Bond } from '../social/persona.ts';
import { TURN_REWARD, type Wallet } from '../social/wallet.ts';
import { changedParts, EDITOR_GROUPS, NAME_MAX, rowVisible, styleLabel, type DressedAgent, type Draft, type EditorRow } from './characters.ts';

type Attr = string | number | boolean | undefined | ((event: Event) => void);
type Child = Node | string | null | undefined | false;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, Attr> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    if (typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (key === 'class') node.className = String(value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children) if (child) node.append(child);
  return node;
}

export interface CharactersUi {
  /** Sem agente: a lista. Com agente: a ficha dele. */
  open(agentId?: string): void;
  close(): void;
  /** Quem está escolhido na cena: aparece o atalho "Personagem". */
  focus(agentId: string | null): void;
  /** As carteiras mudaram. */
  refresh(): void;
}
export interface CharactersUiOptions {
  agents(): readonly DressedAgent[];
  subscribe(listener: () => void): () => void;
  portrait(agent: DressedAgent): HTMLCanvasElement | null;
  wallet(agentId: string): Wallet | undefined;
  /** O usuário já mexeu neste agente. */
  custom(agentId: string): boolean;
  /** `null` volta ao sorteio. Devolve o que impediu, ou `null`. */
  save(agentId: string, draft: Draft | null): string | null;
  /** Leva a câmera até o agente, no andar em que ele estiver. */
  show(agentId: string): void;
  talk(agentId: string): void;
}

type Page = { at: 'list' } | { at: 'card'; id: string } | { at: 'edit'; id: string };
const ZOOM = 4, LEDGER_SHOWN = 6;
const many = (n: number, one: string, more: string): string => `${n} ${n === 1 ? one : more}`;
const coins = (n: number): string => many(n, 'moeda', 'moedas');
const when = (at: number): string => { const d = new Date(at); return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); };

export function mountCharactersUi(options: CharactersUiOptions): CharactersUi {
  let page: Page = { at: 'list' }, isOpen = false, focused: string | null = null, drawn = '', back: HTMLElement | null = null;
  // Rascunho do editor.
  let seed = 0, base: Appearance | null = null, draft: Appearance | null = null, sure = false;

  const title = el('h2', {});
  const backBtn = el('button', { type: 'button', class: 'ch-x', 'aria-label': 'Voltar', onclick: () => go(page.at === 'edit' ? { at: 'card', id: page.id } : { at: 'list' }) }, '‹');
  const status = el('p', { class: 'ch-status', role: 'status', hidden: true });
  const body = el('div', { class: 'ch-body' });
  const card = el('aside', { class: 'ch-card', role: 'dialog', 'aria-label': 'Personagens', hidden: true },
    el('header', { class: 'ch-head' }, backBtn, title, el('button', { type: 'button', class: 'ch-x', 'aria-label': 'Fechar personagens', onclick: () => ui.close() }, '×')), status, body);
  const chip = el('button', { type: 'button', class: 'ch-chip-open', hidden: true, onclick: () => focused && ui.open(focused) });
  document.body.append(card, chip);

  card.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    if (page.at === 'edit') go({ at: 'card', id: page.id }, 'edit'); else ui.close();
  });

  const here = (): DressedAgent[] => options.agents().filter((a) => a.status !== 'offline');
  const find = (id: string): DressedAgent | undefined => here().find((a) => a.id === id);
  const say = (text: string): void => { status.textContent = text; status.hidden = !text; };
  const face = (a: DressedAgent, cls = 'ch-face'): HTMLElement => { const c = options.portrait(a), box = el('span', { class: cls, 'aria-hidden': 'true' }); if (c) box.append(c); return box; };
  const place = (a: DressedAgent): string => a.projectName || 'Sem projeto';

  function go(next: Page, focusKey = ''): void {
    page = next; sure = false; say('');
    if (next.at === 'edit') {
      const a = find(next.id);
      if (!a) { page = { at: 'list' }; } else { seed = a.appearanceSeed; base = appearanceFromSeed(seed); draft = fitToOptions({ ...base, ...a.parts }); }
    }
    draw(true); body.scrollTop = 0;
    if (page.at === 'edit') { const i = body.querySelector<HTMLInputElement>('.ch-name'); i?.focus(); i?.select(); } else (card.querySelector<HTMLElement>(`[data-k="${focusKey}"]`) ?? (backBtn.hidden ? card.querySelector<HTMLElement>('.ch-body button') : backBtn))?.focus();
  }

  function draw(force = false): void {
    if (!isOpen) return;
    // Quem está editando não perde o que digitou; só fecha se o agente foi embora.
    if (page.at !== 'list' && !find(page.id)) { page = { at: 'list' }; say('O agente saiu do escritório.'); force = true; }
    if (page.at === 'edit' && !force) return;
    const list = here(), key = JSON.stringify([page, list.map((a) => [a.id, a.name, a.appearanceSeed, a.parts, a.projectName]), page.at === 'card' ? options.wallet(page.id) : list.map((a) => options.wallet(a.id)?.coins)]);
    if (!force && key === drawn) return;
    drawn = key;
    const kept = body.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : undefined;
    backBtn.hidden = page.at === 'list';
    title.textContent = page.at === 'list' ? 'Personagens' : page.at === 'edit' ? 'Editar personagem' : 'Ficha do personagem';
    body.replaceChildren(...(page.at === 'list' ? listPage(list) : page.at === 'edit' ? editPage(find(page.id)!) : cardPage(find(page.id)!, list)));
    if (kept) body.querySelector<HTMLElement>(`[data-k="${CSS.escape(kept)}"]`)?.focus({ preventScroll: true });
  }

  // ---- Lista ----

  function listPage(list: readonly DressedAgent[]): HTMLElement[] {
    if (!list.length) return [el('p', { class: 'ch-soft' }, 'Nenhum agente no prédio agora. Assim que uma sessão abrir, o personagem dela aparece aqui.')];
    const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    return [
      el('p', { class: 'ch-soft' }, 'Escolha um agente para dar nome e aparência, ver a personalidade e a carteira.'),
      el('ul', { class: 'ch-list' }, ...sorted.map((a) => el('li', {}, el('button', { type: 'button', class: 'ch-item', 'data-k': `a-${a.id}`, onclick: () => go({ at: 'card', id: a.id }) },
        face(a), el('span', { class: 'ch-who' }, el('strong', {}, a.name), el('span', { class: 'ch-soft' }, place(a))), el('span', { class: 'ch-coins' }, coins(options.wallet(a.id)?.coins ?? 0)))))),
    ];
  }

  // ---- Ficha ----

  function cardPage(a: DressedAgent, list: readonly DressedAgent[]): HTMLElement[] {
    const p = personaFor(a.appearanceSeed), w = options.wallet(a.id);
    const bond = (kind: Bond): HTMLElement => {
      const who = list.filter((o) => o.id !== a.id && bondBetween(a.appearanceSeed, o.appearanceSeed) === kind);
      return el('div', { class: 'ch-bond' }, el('h4', {}, kind === 'amizade' ? 'Amizades' : 'Rivalidades'),
        who.length ? el('div', { class: 'ch-names' }, ...who.map((o) => {
          const score = w?.vs[o.id];
          return el('button', { type: 'button', class: 'ch-name-btn', 'data-k': `b-${o.id}`, onclick: () => go({ at: 'card', id: o.id }) }, o.name, score && el('span', { class: 'ch-soft' }, ` ${score[0]} a ${score[1]}`));
        })) : el('p', { class: 'ch-soft' }, kind === 'amizade' ? 'Ninguém ainda.' : 'Ninguém. Paz total.'));
    };
    const games = w && w.wins + w.losses ? `${many(w.wins, 'vitória', 'vitórias')} · ${many(w.losses, 'derrota', 'derrotas')}` : 'Sem partidas ainda';
    return [
      el('div', { class: 'ch-top' }, face(a, 'ch-face big'), el('div', { class: 'ch-who' }, el('strong', {}, a.name), el('span', { class: 'ch-soft' }, place(a)), a.given && a.given !== a.name && el('span', { class: 'ch-soft' }, `Nome de sorteio: ${a.given}`))),
      el('div', { class: 'ch-acts' },
        el('button', { type: 'button', class: 'ch-btn main', 'data-k': 'edit', onclick: () => go({ at: 'edit', id: a.id }) }, 'Editar'),
        el('button', { type: 'button', class: 'ch-btn', 'data-k': 'show', onclick: () => options.show(a.id) }, 'Ver na cena'),
        el('button', { type: 'button', class: 'ch-btn', 'data-k': 'talk', onclick: () => { ui.close(); options.talk(a.id); } }, 'Conversar')),
      el('section', {}, el('h3', {}, 'Personalidade'),
        el('ul', { class: 'ch-traits' }, ...p.traits.map((t) => el('li', {}, el('span', { 'aria-hidden': 'true' }, TRAITS[t].emoji), el('div', {}, el('strong', {}, TRAITS[t].label), el('span', { class: 'ch-soft' }, TRAITS[t].desc))))),
        el('p', {}, 'Bordão: ', el('q', {}, p.catchphrase))),
      el('section', { class: 'ch-bonds' }, bond('amizade'), bond('rivalidade')),
      el('section', {}, el('h3', {}, 'Carteira'),
        el('p', { class: 'ch-money' }, el('strong', {}, coins(w?.coins ?? 0)), el('span', { class: 'ch-soft' }, games)),
        el('p', { class: 'ch-soft' }, `São moedas de brincadeira. Cada pedido terminado paga ${TURN_REWARD}, e os jogos entre quem está livre (jokenpô, pingue-pongue e videogame) fazem elas trocarem de mãos.`),
        !!w?.ledger.length && el('h4', {}, 'Extrato'),
        !!w?.ledger.length && el('ul', { class: 'ch-ledger' }, ...w.ledger.slice(0, LEDGER_SHOWN).map((e) => el('li', {}, el('span', { class: 'ch-soft' }, when(e.at)), el('span', {}, e.text), el('b', { class: e.delta < 0 ? 'less' : e.delta ? 'more' : '' }, e.delta ? `${e.delta > 0 ? '+' : '−'}${Math.abs(e.delta)}` : '0'))))),
    ];
  }

  // ---- Editor ----

  function editPage(a: DressedAgent): HTMLElement[] {
    const name = el('input', { class: 'ch-name', type: 'text', maxlength: NAME_MAX, value: a.name, autocomplete: 'off', spellcheck: 'false' });
    const view = el('canvas', { class: 'ch-view', role: 'img', 'aria-label': 'Prévia do personagem' }), groups = el('div', { class: 'ch-groups' });
    const error = el('p', { class: 'ch-error', role: 'alert', hidden: true });
    const fail = (text: string): void => { error.textContent = text; error.hidden = !text; if (text) name.focus(); };
    const paint = (key = ''): void => {
      if (!draft) return;
      const now = draft, all = editorOptions(now), s = characterSprite({ appearance: now, dir: 'down', pose: 'stand', frame: 0 }), g = view.getContext('2d');
      view.width = s.canvas.width * ZOOM; view.height = s.canvas.height * ZOOM;
      if (g) { g.imageSmoothingEnabled = false; g.drawImage(s.canvas, 0, 0, view.width, view.height); }
      const pick = (r: EditorRow, value: string): void => { draft = fitToOptions({ ...now, [r.key]: value }); paint(r.key); };
      groups.replaceChildren(...EDITOR_GROUPS.map((group) => el('fieldset', {}, el('legend', {}, group.title), ...group.rows.filter((r) => rowVisible(r, now)).map((r) => optionRow(group.title, r, now, all[r.key], (v) => pick(r, v))))));
      if (key) groups.querySelector<HTMLElement>(`[data-row="${key}"] [aria-checked="true"]`)?.focus({ preventScroll: true });
    };
    const save = (): void => {
      if (!base || !draft) return;
      const typed = name.value.trim(), why = options.save(a.id, { name: typed, seed, parts: changedParts(base, draft) });
      if (why) { fail(why); return; }
      go({ at: 'card', id: a.id }, 'edit'); say(`Personagem salvo: ${typed}.`);
    };
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
    name.addEventListener('input', () => fail(''));
    const reset = el('button', { type: 'button', class: 'ch-btn quiet', onclick: () => {
      if (!sure) { sure = true; reset.textContent = 'Confirmar: voltar ao sorteio'; return; }
      const why = options.save(a.id, null);
      if (why) { fail(why); return; }
      go({ at: 'card', id: a.id }, 'edit'); say('O personagem voltou ao sorteio.');
    } }, 'Voltar ao sorteio');
    paint();
    return [
      el('div', { class: 'ch-top' }, view, el('div', { class: 'ch-who' }, el('label', {}, el('span', { class: 'ch-soft' }, 'Nome'), name),
        el('button', { type: 'button', class: 'ch-btn', title: 'Sorteia outra aparência e desfaz as peças escolhidas', onclick: () => { seed = crypto.getRandomValues(new Uint32Array(1))[0]; base = appearanceFromSeed(seed); draft = { ...base }; paint(); } }, 'Sortear outro'))),
      el('p', { class: 'ch-soft' }, a.projectId || a.projectName ? 'Vale para o projeto: a próxima sessão deste projeto chega com este personagem. Sortear outro também muda a personalidade.' : 'Vale para este agente. Sortear outro também muda a personalidade.'),
      groups,
      el('div', { class: 'ch-foot' }, error, el('div', { class: 'ch-acts' }, el('button', { type: 'button', class: 'ch-btn main', onclick: save }, 'Salvar'), el('button', { type: 'button', class: 'ch-btn', onclick: () => go({ at: 'card', id: a.id }, 'edit') }, 'Cancelar'), options.custom(a.id) && reset)),
    ];
  }
  function optionRow(group: string, r: EditorRow, now: Appearance, values: readonly string[], pick: (value: string) => void): HTMLElement {
    const current = now[r.key] ?? '', color = r.kind === 'color';
    const buttons = values.map((v, i) => {
      const clash = editorConflict(now, r.key, v), on = v === current;
      const b = el('button', { type: 'button', role: 'radio', class: color ? 'ch-swatch' : 'ch-opt', tabindex: on ? 0 : -1, title: clash ?? (color ? undefined : styleLabel(r.key, v)), 'aria-checked': String(on), 'aria-disabled': clash ? 'true' : undefined, 'aria-label': color ? `Cor ${i + 1} de ${values.length}` : undefined, onclick: () => { if (!clash) pick(v); } }, color ? null : styleLabel(r.key, v));
      if (color) b.style.setProperty('--swatch', v);
      return b;
    });
    if (buttons.length && !buttons.some((b) => b.tabIndex === 0)) buttons[0].tabIndex = 0;
    const row = el('div', { class: 'ch-opts', role: 'radiogroup', 'aria-label': `${group}: ${r.label}`, 'data-row': r.key }, ...buttons);
    row.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0, n = buttons.length;
      if (!step) return;
      e.preventDefault();
      const from = Math.max(0, buttons.indexOf(document.activeElement as HTMLButtonElement));
      for (let i = 1; i < n; i++) { const j = (from + step * i + n * i) % n; if (buttons[j].getAttribute('aria-disabled') !== 'true') { pick(values[j]); return; } }
    });
    return el('div', { class: 'ch-row' }, el('span', { class: 'ch-soft' }, r.label), row);
  }

  function drawChip(): void {
    const a = focused ? find(focused) : undefined;
    chip.hidden = !a || isOpen;
    if (a) { chip.replaceChildren(face(a, 'ch-face small'), 'Personagem'); chip.setAttribute('aria-label', `Personagem de ${a.name}`); }
  }
  const ui: CharactersUi = {
    open(agentId) {
      if (!isOpen) back = document.activeElement as HTMLElement | null;
      isOpen = true; card.hidden = false; drawChip();
      go(agentId && find(agentId) ? { at: 'card', id: agentId } : { at: 'list' });
    },
    close() {
      if (!isOpen) return;
      isOpen = false; card.hidden = true; drawn = ''; drawChip();
      if (back?.isConnected) back.focus({ preventScroll: true });
    },
    focus(agentId) {
      focused = agentId; drawChip();
      // Com a ficha aberta, clicar noutro boneco troca de ficha; quem está editando continua.
      if (agentId && isOpen && page.at === 'card' && page.id !== agentId && find(agentId)) { page = { at: 'card', id: agentId }; say(''); draw(true); }
    },
    refresh: () => draw(),
  };
  options.subscribe(() => { draw(); drawChip(); });
  return ui;
}
