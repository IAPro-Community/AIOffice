/**
 * O prédio na tela: botão na barra de cima, mapa dos andares e das salas, e os botões
 * das salas do andar aberto. Só mostra e encaminha cliques; as regras ficam em building.ts.
 */
import './building.css';
import type { Building } from './building-controller.ts';
import { FLOOR_MAX, MODEL_BUILDING, ROLE_WORDS, floorCount, floorLabel, spotKey, type FloorRef, type SpotStat } from './building.ts';
import { roomTitle, type RoomRole } from './contracts.ts';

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

/** Usos que fazem sentido para um andar inteiro (enquanto ele não tem salas). */
const FLOOR_USES: RoomRole[] = ['general', 'reception', 'project', 'cafe', 'lounge', 'meeting'];
const ARM_MS = 4000;
const people = (n: number): string => `${n} ${n === 1 ? 'agente' : 'agentes'}`;

export interface BuildingUi {
  open(): void;
  /** `refocus: false` não devolve o foco ao botão (ex.: clique fora). */
  close(refocus?: boolean): void;
}

export function mountBuildingUi(building: Building, slot: HTMLElement, navSlot?: HTMLElement): BuildingUi {
  let isOpen = false;
  let armed = '';
  let armTimer = 0;
  let drawn = '';
  let navDrawn = '';
  /** A escolha de modelo do andar novo está aberta. */
  let choosing = false;

  const dot = el('span', { class: 'bd-dot', hidden: true });
  const where = el('span', { class: 'bd-where' });
  const launcher = el('button', { type: 'button', class: 'bd-launch', 'aria-haspopup': 'dialog', onclick: () => (isOpen ? ui.close() : ui.open()) }, el('span', { class: 'bd-ico', 'aria-hidden': 'true' }, '▦'), where, dot);
  slot.prepend(launcher);

  const body = el('div', { class: 'bd-body' });
  const card = el('aside', { class: 'bd-card', role: 'dialog', 'aria-label': 'Prédio', hidden: true },
    el('header', { class: 'bd-head' }, el('h2', {}, 'Prédio'), el('button', { type: 'button', class: 'bd-x', 'aria-label': 'Fechar o mapa do prédio', onclick: () => ui.close() }, '×')),
    body);
  document.body.append(card);
  card.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    ui.close();
  });
  document.addEventListener('pointerdown', (event) => {
    const target = event.target as Node | null;
    if (isOpen && target && !card.contains(target) && !launcher.contains(target)) ui.close(false);
  });

  const IMPORT_MAX_BYTES = 64 * 1024 * 1024;
  const picker = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-hidden': 'true', tabindex: -1 });
  card.append(picker);
  picker.addEventListener('change', () => {
    const file = picker.files?.[0];
    picker.value = '';
    if (!file) return;
    if (file.size > IMPORT_MAX_BYTES) {
      void building.importFile('');
      return;
    }
    void file.text().then((text) => building.importFile(text), () => building.importFile(''));
  });

  function exportAll(): void {
    void building.exportFile().then((text) => {
      if (!text) return;
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const link = el('a', { href: url, download: `predio-aioffice-${new Date().toISOString().slice(0, 10)}.json` });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    });
  }

  const stat = (floorId: string, roomId?: string): SpotStat => building.stats().get(spotKey(roomId ? { floorId, roomId } : { floorId })) ?? { count: 0, waiting: 0 };
  const floorStat = (floor: FloorRef): SpotStat => floorCount(floor, building.stats());

  function go(floorId: string, roomId?: string): void {
    void building.goTo(roomId ? { floorId, roomId } : { floorId }).then((ok) => {
      if (ok) ui.close();
    });
  }

  function arm(floorId: string): void {
    if (armed !== floorId) {
      armed = floorId;
      clearTimeout(armTimer);
      armTimer = window.setTimeout(() => {
        armed = '';
        render();
      }, ARM_MS);
      render();
      return;
    }
    armed = '';
    clearTimeout(armTimer);
    void building.removeFloor(floorId);
  }

  function badge(s: SpotStat): HTMLElement | null {
    if (!s.count) return null;
    return el('span', { class: `bd-n${s.waiting ? ' bd-attn' : ''}`, title: s.waiting ? `${people(s.count)}, ${s.waiting} esperando você` : people(s.count) }, String(s.count));
  }

  function useRow(floor: FloorRef, label: string): HTMLElement {
    const projects = building.projects();
    const owner = floor.projectId ?? '';
    const names = owner && !projects.some((p) => p.id === owner) ? [...projects, { id: owner, name: owner }] : projects;
    const use = el('select', { class: 'bd-select', 'data-k': `use:${floor.officeId}`, 'aria-label': `Uso do ${label}`, onchange: () => building.setFloorUse(floor.officeId, use.value as RoomRole, floor.projectId) },
      ...FLOOR_USES.map((role) => el('option', { value: role, selected: role === floor.role }, ROLE_WORDS[role])));
    const who = floor.role === 'project'
      ? el('select', { class: 'bd-select', 'data-k': `own:${floor.officeId}`, 'aria-label': `Projeto dono do ${label}`, onchange: () => building.setFloorUse(floor.officeId, 'project', who?.value || undefined) },
        el('option', { value: '', selected: !owner }, 'Livre: o primeiro projeto que chegar'),
        ...names.map((p) => el('option', { value: p.id, selected: p.id === owner }, p.name)))
      : null;
    return el('div', { class: 'bd-use' }, el('span', {}, 'Este andar inteiro é'), use, who);
  }

  function floorNode(floor: FloorRef, index: number, total: number): HTMLElement {
    const here = floor.officeId === building.floorId();
    const label = floorLabel(index);
    const sum = floorStat(floor);
    const busy = building.busy();
    const rooms = floor.rooms.map((room) => {
      const s = stat(floor.officeId, room.id);
      return el('button', { type: 'button', class: `bd-room bd-r-${room.role}`, 'data-k': `room:${floor.officeId}/${room.id}`, disabled: busy, title: ROLE_WORDS[room.role], onclick: () => go(floor.officeId, room.id) },
        el('span', { class: 'bd-room-name' }, room.name), s.project && s.project !== room.name ? el('small', {}, s.project) : null, badge(s));
    });
    const plan = building.picture(floor.officeId);
    if (plan) {
      plan.classList.add('bd-plan');
      plan.setAttribute('aria-hidden', 'true');
    }
    return el('section', { class: `bd-floor${here ? ' bd-here' : ''}` },
      el('div', { class: 'bd-floor-row' },
        el('button', { type: 'button', class: 'bd-floor-go', 'data-k': `floor:${floor.officeId}`, disabled: busy, 'aria-current': here ? 'true' : undefined, onclick: () => go(floor.officeId) },
          plan, el('strong', {}, label), el('span', { class: 'bd-floor-name' }, floor.name), here ? el('small', {}, 'você está aqui') : null, badge(sum)),
        el('button', { type: 'button', class: 'bd-mini', 'data-k': `up:${floor.officeId}`, disabled: busy || index === total - 1, 'aria-label': `Mover o ${label} para cima`, title: 'Mover para cima', onclick: () => building.moveFloor(floor.officeId, 1) }, '↑'),
        el('button', { type: 'button', class: 'bd-mini', 'data-k': `down:${floor.officeId}`, disabled: busy || index === 0, 'aria-label': `Mover o ${label} para baixo`, title: 'Mover para baixo', onclick: () => building.moveFloor(floor.officeId, -1) }, '↓'),
        el('button', { type: 'button', class: `bd-mini bd-del${armed === floor.officeId ? ' bd-armed' : ''}`, 'data-k': `del:${floor.officeId}`, disabled: busy || total < 2, 'aria-label': armed === floor.officeId ? `Confirmar: apagar o ${label} (${floor.name}) para sempre` : `Apagar o ${label} (${floor.name})`, title: total < 2 ? 'O prédio precisa de pelo menos um andar' : 'Apagar este andar', onclick: () => arm(floor.officeId) },
          armed === floor.officeId ? 'Apagar para sempre?' : '🗑')),
      rooms.length ? el('div', { class: 'bd-rooms' }, ...rooms) : useRow(floor, label));
  }

  function render(): void {
    const doc = building.doc();
    const hereIndex = doc.floors.findIndex((f) => f.officeId === building.floorId());
    const elsewhere = doc.floors.some((f, i) => i !== hereIndex && floorStat(f).waiting > 0);
    where.textContent = hereIndex >= 0 ? floorLabel(hereIndex) : 'Prédio';
    dot.hidden = !elsewhere;
    launcher.setAttribute('aria-expanded', String(isOpen));
    launcher.setAttribute('aria-label', `Prédio: você está no ${hereIndex >= 0 ? floorLabel(hereIndex) : 'andar novo'}${elsewhere ? '. Em outro andar há agente esperando você' : ''}`);
    renderNav();
    if (!isOpen) return;
    const templates = building.templates();
    const key = JSON.stringify([doc, building.floorId(), [...building.stats()], building.projects(), building.notice(), building.busy(), armed, choosing, templates, building.canAddModel(), doc.floors.map((f) => !!building.picture(f.officeId))]);
    if (key === drawn) return;
    drawn = key;
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.k;
    const y = body.scrollTop;
    const total = doc.floors.length;
    const notice = building.notice();
    body.replaceChildren(
      el('p', { class: 'bd-notice', role: 'status', hidden: !notice }, notice),
      el('div', { class: 'bd-floors' }, ...doc.floors.map((floor, index) => floorNode(floor, index, total)).reverse()),
      el('button', { type: 'button', class: 'bd-add', 'data-k': 'add', disabled: building.busy() || total >= FLOOR_MAX, 'aria-expanded': templates.length ? String(choosing) : undefined, onclick: () => {
        if (!templates.length) {
          void building.addFloor();
          return;
        }
        choosing = !choosing;
        render();
      } }, '+ Novo andar'),
      ...(choosing && templates.length ? [el('div', { class: 'bd-pick', role: 'group', 'aria-label': 'Modelo do andar novo' },
        el('p', { class: 'bd-hint' }, 'Escolha a planta do andar novo. Dá para mudar tudo depois.'),
        ...templates.map((t) => el('button', { type: 'button', class: 'bd-tpl', 'data-k': `tpl:${t.id}`, disabled: building.busy(), onclick: () => {
          choosing = false;
          void building.addFloor(t.id);
        } }, el('strong', {}, t.name), t.hint ? el('small', {}, t.hint) : null)),
        building.canAddModel() ? el('button', { type: 'button', class: 'bd-tpl bd-tpl-all', 'data-k': 'model', disabled: building.busy(), title: 'Cria um térreo com recepção, copa e lounge e dois andares de salas de projeto, embaixo dos andares que já existem. Não apaga nada.', onclick: () => {
          choosing = false;
          void building.addModel();
        } }, el('strong', {}, 'Prédio modelo'), el('small', {}, `${MODEL_BUILDING.length} andares: recepção e dois de projetos`)) : null)] : []),
      el('label', { class: 'bd-rule' },
        el('input', { type: 'checkbox', 'data-k': 'wait', checked: doc.waitInReception, onchange: (event) => building.setWaitInReception((event.target as HTMLInputElement).checked) }),
        el('span', {}, 'Quem espera uma resposta sua vai para a recepção')),
      el('div', { class: 'bd-file' },
        el('button', { type: 'button', class: 'bd-ghost', 'data-k': 'export', disabled: building.busy(), title: 'Baixa um arquivo com todos os andares', onclick: exportAll }, 'Exportar prédio'),
        el('button', { type: 'button', class: 'bd-ghost', 'data-k': 'import', disabled: building.busy() || total >= FLOOR_MAX, title: 'Acrescenta os andares de um arquivo acima dos que já existem. Não apaga nada.', onclick: () => picker.click() }, 'Importar prédio')),
      el('p', { class: 'bd-hint' }, 'Toque num andar ou numa sala para ir até lá. No teclado, Page Up sobe e Page Down desce um andar.'));
    body.scrollTop = y;
    if (focused) body.querySelector<HTMLElement>(`[data-k="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  /** Botões das salas do andar aberto, na faixa que o editor reserva. */
  function renderNav(): void {
    if (!navSlot) return;
    const doc = building.doc();
    const floor = doc.floors.find((f) => f.officeId === building.floorId());
    const rooms = floor?.rooms ?? [];
    const key = JSON.stringify([floor?.officeId, rooms, rooms.map((r) => stat(floor?.officeId ?? '', r.id))]);
    if (key === navDrawn) return;
    navDrawn = key;
    if (!floor || !rooms.length) {
      navSlot.replaceChildren();
      return;
    }
    navSlot.replaceChildren(el('nav', { class: 'bd-nav', 'aria-label': 'Salas deste andar' },
      el('button', { type: 'button', class: 'bd-pill', onclick: () => void building.goTo({ floorId: floor.officeId }) }, 'Andar inteiro'),
      ...rooms.map((room) => {
        const s = stat(floor.officeId, room.id);
        // Igual à placa na cena: nome escolhido pela pessoa, ou o projeto quando o nome é automático.
        const shown = roomTitle(room, s.project);
        return el('button', { type: 'button', class: 'bd-pill', title: shown === room.name ? ROLE_WORDS[room.role] : `${room.name}: ${ROLE_WORDS[room.role]}`, onclick: () => void building.goTo({ floorId: floor.officeId, roomId: room.id }) }, shown, badge(s));
      })));
  }

  function position(): void {
    const box = launcher.getBoundingClientRect();
    const width = Math.min(400, innerWidth - 16);
    card.style.width = `${width}px`;
    card.style.left = `${Math.max(8, Math.min(innerWidth - width - 8, box.left + box.width / 2 - width / 2))}px`;
    card.style.top = `${Math.round(box.bottom + 8)}px`;
  }

  const ui: BuildingUi = {
    open() {
      isOpen = true;
      drawn = '';
      card.hidden = false;
      position();
      render();
      (card.querySelector<HTMLElement>('.bd-here .bd-floor-go') ?? card.querySelector<HTMLElement>('.bd-x'))?.focus();
    },
    close(refocus = true) {
      if (!isOpen) return;
      isOpen = false;
      armed = '';
      choosing = false;
      card.hidden = true;
      launcher.setAttribute('aria-expanded', 'false');
      if (refocus) launcher.focus();
    },
  };

  addEventListener('resize', () => {
    if (isOpen) position();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'PageUp' && event.key !== 'PageDown') return;
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || document.querySelector('dialog[open]')) return;
    const target = event.target as HTMLElement | null;
    if (target?.matches?.('input, textarea, select, [contenteditable]') || target?.closest?.('.ag-drawer')) return;
    if (building.doc().floors.length < 2) return;
    event.preventDefault();
    void building.step(event.key === 'PageUp' ? 1 : -1);
  });
  building.subscribe(render);
  render();
  return ui;
}
