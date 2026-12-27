// Porta de entrada do editor 3D. A casca (src/main.ts) só conhece `mountEditor`.
import '@fontsource/archivo-black/latin-400.css';
import '@fontsource/pacifico/latin-400.css';
import '@fontsource/pixelify-sans/latin-600.css';
import '@fontsource/press-start-2p/latin-400.css';
import './ui/style.css';
import brandMark from '@aioffice/client/public/assets/brand/logo-mark@4x.png?inline';
import brandBig from '@aioffice/client/public/assets/brand/logo-detailed.png?inline';
import rio from '@aioffice/client/public/assets/art/painting-rio.png?inline';
import wave from '@aioffice/client/public/assets/art/painting-wave.png?inline';
import city from '@aioffice/client/public/assets/art/painting-city-night.png?inline';
import mountains from '@aioffice/client/public/assets/art/painting-mountains.png?inline';
import sunflowers from '@aioffice/client/public/assets/art/painting-sunflowers.png?inline';
import cat from '@aioffice/client/public/assets/art/painting-cat.png?inline';
import type { EditorAgent, EditorHandle, EditorOptions, MountEditor, OfficeDoc, SaveState } from '../app/contracts.ts';
import { FLOOR_TEMPLATES, floorFrom, STARTERS, STYLES } from './model/presets.ts';
import { WINGS, type WingMode } from './model/annex.ts';
import { BUBBLES, LIVELINESS, type Bubbles, type Liveliness } from './model/habits.ts';
import { NAME_MAX, readOffice, uid, type OfficeScene, type TimeOfDay } from './model/scene.ts';
import { isPast, type ReplayHow } from './model/replay.ts';
import { App } from './ui/app.ts';
import { h, icon } from './ui/dom.ts';
import { seasonPage, seasonWord, soundPage } from './ui/scenepages.ts';
import { Panels, TABS, TIME_NAMES } from './ui/panels.ts';
import { portrait } from './view/figure.ts';
import { passFloor } from './view/passage.ts';
import { loadTiles } from './view/tiles.ts';
import { drawPlan } from './view/plan2d.ts';
import type { CutMode } from './view/stage.ts';

const ART: Record<string, string> = { rio, wave, 'city-night': city, mountains, sunflowers, cat };
const FONTS = ['400 20px "Archivo Black"', '400 20px "Press Start 2P"', '400 20px Pacifico', '600 20px "Pixelify Sans"'];
const SAVE_WORDS: Record<SaveState, string> = { saved: 'Gravado', dirty: 'Falta gravar', saving: 'Gravando', error: 'Não gravou', conflict: 'Mudou em outra janela' };
const TIMES: [TimeOfDay, string][] = [['day', 'sun'], ['dusk', 'sunset'], ['night', 'moon']];
const CUTS: { id: CutMode; name: string }[] = [{ id: 'auto', name: 'Vista das paredes: automático' }, { id: 'full', name: 'Vista das paredes: inteiras' }, { id: 'low', name: 'Vista das paredes: baixas' }];
const BUBBLE_WORDS: Record<Bubbles, string> = { important: 'Balões: só importantes', all: 'Balões: todos', none: 'Balões: nenhum' };
const WING_WORDS: Record<WingMode, string> = { new: 'Salas automáticas: em andar sem mudança', all: 'Salas automáticas: em todo andar', off: 'Salas automáticas: desligadas' };
const LIVELY_WORDS: Record<Liveliness, string> = { normal: 'Agitação da cena: normal', lively: 'Agitação da cena: animada', calm: 'Agitação da cena: calma' };
const after = <T>(list: readonly T[], now: T): T => list[(list.indexOf(now) + 1) % list.length];
const asDoc = (s: OfficeScene): OfficeDoc => s as unknown as OfficeDoc;

export const mountEditor: MountEditor = async (root: HTMLElement, options: EditorOptions): Promise<EditorHandle> => {
  // A placa do logo é desenhada com estas letras: espera carregar antes do primeiro quadro.
  await Promise.all([loadTiles(), ...FONTS.map((f) => document.fonts.load(f).catch(() => null))]);

  const saved = readOffice(options.initialDoc, uid('escritorio'));
  const first: OfficeScene = saved ?? { ...(STARTERS.find((s) => s.id === 'salas') ?? STARTERS[0]).build(STYLES[0]), id: uid('escritorio') };
  const ended = new AbortController(), { signal } = ended;

  const host = h('div', { class: 'stage', tabindex: 0, role: 'application', 'aria-label': 'Escritório em 3D. No modo Montar, setas movem o item selecionado, R gira, Delete apaga.' });
  const brand = h('div', { class: 'brand' }), steps = h('div', { class: 'grp' }), times = h('div', { class: 'grp time', role: 'group', 'aria-label': 'Horário' });
  const saveEl = h('div', { class: 'save', hidden: true }), modes = h('div', { class: 'modes', role: 'group', 'aria-label': 'Modo' }), topSlot = h('div', { class: 'slot' }), navSlot = h('div', { class: 'nav' });
  const menu = h('div', { class: 'menu', popover: 'auto' });
  const rail = h('nav', { class: 'rail', 'aria-label': 'Ferramentas do editor' }), panel = h('aside', { class: 'panel', 'aria-label': 'Painel' });
  const note = h('p', { class: 'note', role: 'status', hidden: true }, 'Nenhum agente ativo agora.'), dock = h('div', { class: 'dock' }), toastBox = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
  const btn = (k: string, ico: string, label: string, onclick: () => void, extra: Record<string, unknown> = {}): HTMLElement => h('button', { type: 'button', class: 'icon', 'data-k': k, 'aria-label': label, title: label, onclick, ...extra }, icon(ico));
  // A barra de cima é fixa: só o miolo de cada caixa é refeito. O que a casca põe em `topSlot` nunca é tocado.
  const top = h('header', { class: 'top' }, brand, steps, times, saveEl, modes, topSlot, btn('menu', 'menu', 'Mais opções', () => { page = ''; fillMenu(); menu.togglePopover(); }));
  const pause = h('div', { class: 'pause', role: 'status' });
  const center = h('main', { class: 'center' }, host, pause, dock);
  const ed = h('div', { class: 'ed3' }, top, navSlot, rail, panel, center, toastBox, menu);
  root.replaceChildren(ed);

  let app: App;
  try {
    app = new App(ed, host, { scene: first, mode: saved ? 'live' : 'edit', signal, onDoc: (d) => options.onDocChange(asDoc(d)) });
  } catch (err) {
    ended.abort(); ed.remove();
    throw new Error('O 3D não abriu: este navegador está sem aceleração de vídeo (WebGL).', { cause: err });
  }
  const panels = new Panels(app);
  app.stage.mats.setArt((n) => ART[n] ?? '');
  app.stage.setDefaultBrand({ name: 'AIOffice', dataUrl: brandBig, w: 256, h: 256 });
  const small = matchMedia('(max-width: 760px)');
  let sheet = !small.matches, cut: CutMode = 'auto';
  const weak = matchMedia('(pointer: coarse)').matches || small.matches;
  if (weak) app.stage.setQuality('light');
  app.stage.onSlow = (q) => { if (q === 'light') app.toast('Visual leve ligado para o escritório não travar. Dá para voltar em Mais opções.'); };

  let toastTimer = 0;
  app.toast = (msg, kind = 'ok') => {
    clearTimeout(toastTimer);
    toastBox.replaceChildren(h('div', { class: `toast ${kind}` }, msg));
    toastTimer = window.setTimeout(() => toastBox.replaceChildren(), 4200);
  };

  // ------------------------------------------------------------ placa de vídeo caiu e voltou

  let pauseTimer = 0;
  const pauseSay = (title: string, text: string, ...more: Node[]): void => pause.replaceChildren(h('div', {}, h('strong', {}, title), h('p', {}, text), ...more));
  app.stage.onLost = (lost) => {
    clearTimeout(pauseTimer);
    host.inert = lost;
    if (!lost) { pause.replaceChildren(); draw(); return; }
    // Quem arrastava algo solta: a peça volta para o lugar.
    host.dispatchEvent(new PointerEvent('pointercancel'));
    app.flush();
    pauseSay('O desenho parou por um instante', 'A placa de vídeo reiniciou. Já estou trazendo o escritório de volta, e nada do que você montou se perde.');
    pauseTimer = window.setTimeout(() => pauseSay('O desenho ainda não voltou', 'O que você montou continua aqui. Se demorar mais, recarregue a tela.',
      h('button', { type: 'button', class: 'btn', onclick: () => { app.flush(); location.reload(); } }, 'Recarregar a tela')), 10_000);
  };

  // ------------------------------------------------------------ menu

  const download = (blob: Blob, name: string): void => { const a = h('a', { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const slug = (): string => app.doc.name.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'escritorio';
  const importer = h('input', { type: 'file', accept: 'application/json,.json', class: 'sr', tabindex: -1, 'aria-hidden': 'true', onchange: async () => {
    const f = importer.files?.[0]; importer.value = '';
    if (!f) return;
    let s: OfficeScene | null = null;
    try { s = readOffice(JSON.parse(await f.text()), app.doc.id); } catch { /* arquivo inválido cai no aviso abaixo */ }
    // Continua sendo o mesmo escritório para a central: assim Desfazer traz o anterior de volta.
    if (s) app.replaceScene({ ...s, id: app.doc.id }, 'Escritório importado.'); else app.toast('Esse arquivo não é um escritório exportado daqui.', 'erro');
  } });
  ed.append(importer);
  let page: '' | 'season' | 'sound' = '';
  const fillMenu = (): void => {
    const again = (k: string): void => { fillMenu(); menu.querySelector<HTMLElement>(`[data-turn="${k}"]`)?.focus(); };
    const open = (p: typeof page): void => { const from = page; page = p; again(p ? 'back' : `open-${from}`); menu.scrollTop = 0; };
    menu.classList.toggle('page', !!page);
    if (page) { menu.replaceChildren(...(page === 'season' ? seasonPage : soundPage)(app, () => open(''), again)); return; }
    const row = (ico: string, label: string, f: () => void, extra: Record<string, unknown> = {}): HTMLElement => h('button', { type: 'button', onclick: () => { menu.hidePopover(); f(); }, ...extra }, icon(ico), label);
    const turn = (ico: string, label: string, k: string, f: () => void): HTMLElement => h('button', { type: 'button', 'data-turn': k, onclick: () => { f(); again(k); } }, icon(ico), label);
    const enter = (ico: string, label: string, p: 'season' | 'sound'): HTMLElement => h('button', { type: 'button', 'data-turn': `open-${p}`, onclick: () => open(p) }, icon(ico), h('span', { class: 'grow' }, label), icon('chevron-right'));
    menu.replaceChildren(
      // Em tela estreita o horário sai da barra e mora aqui.
      row('clock', 'Luz pelo relógio', () => app.setHabits({ clock: !app.habits.clock }), { class: 'narrow', 'aria-pressed': String(app.habits.clock) }),
      ...TIMES.map(([t, i]) => row(i, TIME_NAMES[t], () => app.pickTime(t), { class: 'narrow', 'aria-pressed': String(!app.habits.clock && app.doc.time === t) })),
      ...(options.onCharacters ? [row('user-round-pen', 'Personagens', () => options.onCharacters?.())] : []),
      enter('party-popper', `Cenário: ${seasonWord(app)}`, 'season'),
      enter(app.habits.sound ? 'volume-2' : 'volume-x', `Sons: ${app.habits.sound ? 'ligados' : 'desligados'}`, 'sound'),
      row('tag', app.habits.names ? 'Esconder nomes' : 'Mostrar nomes', () => app.setHabits({ names: !app.habits.names })),
      // As de escolha rodam no lugar, sem fechar o menu.
      turn('message-circle', BUBBLE_WORDS[app.habits.bubbles], 'balloons', () => app.setHabits({ bubbles: after(BUBBLES, app.habits.bubbles) })),
      turn('users', LIVELY_WORDS[app.habits.liveliness], 'lively', () => app.setHabits({ liveliness: after(LIVELINESS, app.habits.liveliness) })),
      turn('sprout', WING_WORDS[app.habits.wing], 'wing', () => app.setHabits({ wing: after(WINGS, app.habits.wing) })),
      row('lightbulb', app.habits.dim ? 'Deixar sala vazia acesa' : 'Apagar luz de sala vazia', () => app.setHabits({ dim: !app.habits.dim })),
      row('download', 'Exportar escritório', () => download(new Blob([JSON.stringify(app.doc)], { type: 'application/json' }), `${slug()}.json`)),
      row('upload', 'Importar escritório', () => importer.click()),
      row('camera', 'Baixar foto', () => { void app.stage.photo().then((b) => { if (b) download(b, `${slug()}.png`); else app.toast('Não consegui tirar a foto agora. Tente de novo.', 'erro'); }); }),
      row('gauge', app.stage.quality === 'full' ? 'Usar visual leve' : 'Usar visual completo', () => { const up = app.stage.quality !== 'full'; app.stage.adapt = !up; app.stage.setQuality(up ? 'full' : 'light'); app.toast(up ? 'Visual completo ligado.' : 'Visual leve ligado.'); }),
    );
  };

  // ------------------------------------------------------------ desenho da tela

  const drawTop = (): void => {
    const edit = app.mode === 'edit', d = app.doc;
    const name = h('input', { type: 'text', class: 'name', maxlength: NAME_MAX, value: d.name, 'aria-label': 'Nome do escritório', 'data-k': 'name', onchange: () => app.commit({ ...app.doc, name: name.value.trim() || 'Meu escritório' }) });
    brand.replaceChildren(h('img', { src: brandMark, alt: 'AIOffice', width: 34, height: 34 }), name);
    steps.hidden = !edit;
    steps.replaceChildren(btn('undo', 'undo-2', 'Desfazer (Ctrl+Z)', () => app.undo(), { disabled: !app.canUndo }), btn('redo', 'redo-2', 'Refazer (Ctrl+Y)', () => app.redo(), { disabled: !app.canRedo }));
    const auto = app.habits.clock;
    times.replaceChildren(btn('tauto', 'clock', auto ? `Luz pelo relógio, agora: ${TIME_NAMES[app.time].toLowerCase()}` : 'Luz pelo relógio', () => app.setHabits({ clock: !auto }), { 'aria-pressed': String(auto) }), ...TIMES.map(([t, i]) => btn(`t${t}`, i, TIME_NAMES[t], () => app.pickTime(t), { 'aria-pressed': String(!auto && d.time === t) })));
    const mode = (m: 'edit' | 'live', ico: string, label: string): HTMLElement => h('button', { type: 'button', 'data-k': `m${m}`, 'aria-label': label, 'aria-pressed': String(app.mode === m), onclick: () => app.setMode(m) }, icon(ico), h('span', {}, label));
    modes.replaceChildren(mode('edit', 'pencil-ruler', 'Montar'), mode('live', 'eye', 'Ver'));
  };
  const drawRail = (): void => { rail.replaceChildren(...TABS.map((t) => { const on = app.tab === t.id && (sheet || !small.matches); return h('button', { type: 'button', 'data-k': `tab${t.id}`, 'aria-pressed': String(on), onclick: () => { if (small.matches && app.tab === t.id) sheet = !sheet; else sheet = true; app.setTab(t.id); } }, icon(t.icon), h('span', {}, t.name)); })); };
  const drawNote = (): void => { note.hidden = app.mode !== 'live' || !app.agents.known || app.agents.count > 0; note.textContent = app.agents.replayAt === null ? 'Nenhum agente ativo agora.' : 'Ninguém no escritório nesta hora.'; };
  const drawDock = (): void => {
    const c = CUTS.find((x) => x.id === cut)!, bar = app.mode === 'edit' ? panels.bar() : null;
    drawNote();
    dock.replaceChildren(
      note, ...(bar ? [bar] : []),
      h('div', { class: 'view', role: 'group', 'aria-label': 'Câmera' }, btn('vl', 'rotate-ccw', 'Girar a vista para a esquerda', () => app.stage.turn(-1)), btn('vr', 'rotate-cw', 'Girar a vista para a direita', () => app.stage.turn(1)), btn('zi', 'plus', 'Aproximar', () => app.stage.zoom(0.8)), btn('zo', 'minus', 'Afastar', () => app.stage.zoom(1.25)), btn('fit', 'maximize', 'Enquadrar tudo', () => app.stage.frame()), btn('cut', 'blinds', c.name, () => { cut = CUTS[(CUTS.indexOf(c) + 1) % 3].id; app.stage.setCut(cut); app.toast(CUTS.find((x) => x.id === cut)!.name); draw(); }, { 'aria-pressed': String(cut !== 'auto') })),
    );
  };
  let lastTab = '';
  const draw = (): void => {
    const live = app.mode === 'live', el = document.activeElement as HTMLElement | null, key = el && ed.contains(el) ? el.dataset.k : undefined, y = panel.scrollTop;
    ed.classList.toggle('live', live); ed.classList.toggle('sheet', sheet && !live); host.classList.toggle('tool', !!app.tool);
    drawTop(); drawRail(); drawDock();
    if (!live) { panel.replaceChildren(...panels.render()); panel.scrollTop = lastTab === app.tab ? y : 0; lastTab = app.tab; }
    if (key) ed.querySelector<HTMLElement>(`[data-k="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  };
  app.onChange = (what) => {
    if (what === 'all') { draw(); return; }
    // Digitando ou arrastando um controle: só o que não tira o foco de ninguém.
    const [undo, redo] = steps.children, name = brand.querySelector('input');
    (undo as HTMLButtonElement).disabled = !app.canUndo; (redo as HTMLButtonElement).disabled = !app.canRedo;
    if (name && name !== document.activeElement) name.value = app.doc.name;
  };
  app.agents.onPick = (id) => { if (isPast(id)) app.toast('Isto é o replay. Saia dele para falar com os agentes de agora.'); else options.onAgentPick(id); };
  app.onLift = () => options.onLiftPick?.();
  app.onQuota = () => options.onQuotaPick?.();
  app.agents.coinsOf = (id) => options.coins?.(id) ?? 0;
  app.agents.onMatch = (winner, loser, bet, what) => options.onMatch?.(winner, loser, bet, what) ?? 0;
  app.agents.onCount = drawNote;
  small.addEventListener('change', () => { sheet = !small.matches; draw(); }, { signal });
  ed.addEventListener('dragover', (e) => e.preventDefault());
  ed.addEventListener('drop', (e) => {
    e.preventDefault();
    const f = e.dataTransfer?.files[0];
    if (!f || (e.target as HTMLElement).closest('.drop')) return;
    if (app.mode === 'live') app.setMode('edit');
    app.setTab('logo'); void panels.upload(f);
  });
  draw();
  app.stage.frame(true);

  // ------------------------------------------------------------ costura com a casca

  let focused: string | null = null, warned = false, board = '';
  const handle: EditorHandle = {
    getDoc: () => asDoc(app.doc),
    replaceDoc(raw, how) {
      const s = readOffice(raw, app.doc.id);
      if (!s) return false;
      passFloor(app.stage, how?.travel, () => app.load(s));
      return true;
    },
    setAgents: (list: readonly EditorAgent[], how?: ReplayHow) => {
      // Lista vazia não diz se é o passado: a tela do Histórico marca a página enquanto o replay está aberto.
      const was = app.agents.replayAt;
      app.showAgents(list, list.length ? how : { replay: document.body.classList.contains('ws-replay-active'), ...how });
      // Montando, os bonecos ficam escondidos: o replay que começa passa a cena para Ver, senão a pessoa olha um escritório vazio.
      if (was === null && app.agents.replayAt !== null && app.mode !== 'live') app.setMode('live');
      ed.classList.toggle('past', app.agents.replayAt !== null);
    },
    setEveryone: (list) => app.hear(list),
    focusAgent(id) {
      if (id !== null && id !== focused && app.mode !== 'live') app.setMode('live');
      focused = id;
      app.agents.focus(id);
    },
    setTalk: (id, talk) => app.agents.setTalk(id, talk),
    showCoins: (id, delta) => app.agents.showCoins(id, delta),
    focusRoom: (id) => app.focusRoom(id),
    blankDoc: (name, templateId) => asDoc(floorFrom(app.doc, name, templateId)),
    floorTemplates: () => FLOOR_TEMPLATES.map((t) => ({ ...t })),
    floorPicture(raw, width, height) {
      const s = readOffice(raw, 'andar');
      return s && drawPlan(s, width, height);
    },
    setDirectory(lines) {
      const next = lines.map(({ label, name, here, count }) => ({ label: String(label), name: String(name), here: !!here, count: Number(count) || 0 })), key = JSON.stringify(next);
      if (key !== board) { board = key; app.stage.setDirectory(next); }
    },
    // A lista inteira a cada leitura; `now` é o relógio da central, para a contagem até renovar.
    setQuotas: (accounts, now) => app.stage.setQuotas(accounts, now),
    setRoomTags: (tags) => app.setTags(tags),
    setProjects(list) {
      if (JSON.stringify(list) === JSON.stringify(app.projects)) return;
      app.projects = list.map(({ id, name }) => ({ id, name }));
      // Quem está digitando o nome da sala não perde o campo.
      if (app.mode === 'edit' && app.tab === 'salas' && !panel.contains(document.activeElement)) draw();
    },
    setSaveState(state, detail) {
      const word = SAVE_WORDS[state];
      saveEl.hidden = false; saveEl.dataset.state = state; saveEl.textContent = word; saveEl.title = detail ?? word;
      // A casca tenta de novo sozinha; um aviso por falha basta.
      if (state === 'error' && !warned) { warned = true; app.toast(detail ?? 'Não consegui gravar. Tentando de novo.', 'erro'); }
      if (state === 'saved') warned = false;
    },
    topSlot,
    navSlot,
    portrait,
    renderSettings(box, section) {
      const redraw = (focusKey = ''): void => {
        if (section === 'season') {
          box.replaceChildren(...seasonPage(app, () => {}, redraw).slice(1));
        } else if (section === 'sound') {
          box.replaceChildren(...soundPage(app, () => {}, redraw).slice(1));
        } else {
          const auto = app.habits.clock;
          const radio = (k: string, label: string, on: boolean, onclick: () => void): HTMLElement =>
            h('button', { type: 'button', role: 'radio', 'data-turn': k, 'aria-checked': String(on), onclick }, h('span', {}, label));
          const flip = (k: string, label: string, on: boolean, onclick: () => void): HTMLElement =>
            h('button', { type: 'button', role: 'switch', class: 'flip', 'data-turn': k, 'aria-checked': String(on), onclick }, h('span', {}, label), h('i', { 'aria-hidden': 'true' }));
          const bubbleLabels: Record<Bubbles, string> = { important: 'Só importantes', all: 'Todos', none: 'Nenhum' };
          const livelyLabels: Record<Liveliness, string> = { calm: 'Calma', normal: 'Normal', lively: 'Animada' };
          const wingLabels: Record<WingMode, string> = { new: 'Andar sem mudança', all: 'Todo andar', off: 'Desligadas' };
          box.replaceChildren(
            h('div', { class: 'ws-scene-block' },
              h('span', { class: 'ws-scene-lbl' }, 'Iluminação'),
              h('div', { class: 'opts opts-4', role: 'radiogroup', 'aria-label': 'Iluminação da cena' },
                radio('light-auto', 'Relógio', auto, () => { app.setHabits({ clock: true }); redraw('light-auto'); }),
                ...TIMES.map(([t]) => radio(`light-${t}`, TIME_NAMES[t], !auto && app.doc.time === t, () => { app.pickTime(t); redraw(`light-${t}`); })),
              ),
            ),
            h('div', { class: 'ws-scene-block' },
              h('span', { class: 'ws-scene-lbl' }, 'Balões de atividade'),
              h('div', { class: 'opts opts-3', role: 'radiogroup', 'aria-label': 'Balões de atividade' },
                ...BUBBLES.map((b) => radio(`bub-${b}`, bubbleLabels[b], app.habits.bubbles === b, () => { app.setHabits({ bubbles: b }); redraw(`bub-${b}`); })),
              ),
            ),
            h('div', { class: 'ws-scene-block' },
              h('span', { class: 'ws-scene-lbl' }, 'Agitação da cena'),
              h('div', { class: 'opts opts-3', role: 'radiogroup', 'aria-label': 'Agitação da cena' },
                ...LIVELINESS.map((lv) => radio(`liv-${lv}`, livelyLabels[lv], app.habits.liveliness === lv, () => { app.setHabits({ liveliness: lv }); redraw(`liv-${lv}`); })),
              ),
            ),
            h('div', { class: 'ws-scene-block' },
              h('span', { class: 'ws-scene-lbl' }, 'Salas automáticas para projeto novo'),
              h('div', { class: 'opts opts-3', role: 'radiogroup', 'aria-label': 'Salas automáticas para projeto novo' },
                ...WINGS.map((v) => radio(`wing-${v}`, wingLabels[v], app.habits.wing === v, () => { app.setHabits({ wing: v }); redraw(`wing-${v}`); })),
              ),
            ),
            flip('names', 'Mostrar nomes dos agentes', app.habits.names, () => { app.setHabits({ names: !app.habits.names }); redraw('names'); }),
            flip('dim', 'Apagar luz de sala vazia', app.habits.dim, () => { app.setHabits({ dim: !app.habits.dim }); redraw('dim'); }),
            flip('light-gfx', 'Visual leve (menos efeitos 3D)', app.stage.quality !== 'full', () => {
              const nextLight = app.stage.quality === 'full';
              app.stage.adapt = nextLight;
              app.stage.setQuality(nextLight ? 'light' : 'full');
              redraw('light-gfx');
            }),
          );
        }
        if (focusKey) box.querySelector<HTMLElement>(`[data-turn="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
      };
      redraw();
    },
    dispose() {
      app.flush(); ended.abort(); clearTimeout(toastTimer); clearTimeout(pauseTimer);
      app.plates.dispose(); app.agents.dispose(); app.stage.dispose(); ed.remove();
    },
  };
  if (import.meta.env.DEV) Object.assign(window, { __ed3: app, __ed3handle: handle });
  // Escritório novo, ou gravado com nome ou identificador que precisou de ajuste: manda gravar já.
  if (!saved && options.initialDoc) app.toast('Não consegui ler o escritório gravado, então abri um modelo novo.', 'erro');
  if (!saved || saved !== options.initialDoc) options.onDocChange(asDoc(app.doc));
  return handle;
};
