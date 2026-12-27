/**
 * Acesso pelo celular, lado do computador: botão na barra de cima e um quadro com tudo o que só
 * quem está sentado aqui pode fazer. Abrir o endereço, gerar o código, ver e remover aparelhos e
 * confirmar cada decisão que um aparelho pediu. Vem desligado.
 */
import './ui.css';
import type { DesktopBridge } from '../app/desktop.ts';
import { approvalTitle } from '../agents/words.ts';
import { RemoteFailure, type RemoteClient } from './client.ts';
import { LEVEL_WORDS, REMOTE_LEVELS, countdown, deviceNames, pendingValid, reasonWords, secondsLeft, spacedCode, type RemoteDevice, type RemoteInvite, type RemoteLevel, type RemotePending, type RemoteStatus } from './model.ts';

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

export interface RemoteUiOptions {
  client: RemoteClient;
  /** Barra de cima, onde entra o botão. */
  slot: HTMLElement;
  agentName(agentId: string): string | undefined;
  /** Aplicativo de computador, quando a tela roda dentro dele. */
  desktop: DesktopBridge | null;
}

export interface RemoteUi {
  open(): void;
  close(refocus?: boolean): void;
}

const FAST_MS = 3000;
const SLOW_MS = 20_000;
const ARM_MS = 4000;
const SVG = 'http://www.w3.org/2000/svg';

/** Desenha o QR como um SVG só, com a margem branca que os leitores pedem. */
async function qrNode(text: string): Promise<SVGSVGElement> {
  const { default: qrcode } = await import('qrcode-generator');
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount(), quiet = 4, size = count + quiet * 2;
  let path = '';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) if (qr.isDark(row, col)) path += `M${col + quiet} ${row + quiet}h1v1h-1z`;
  }
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Código QR com o endereço para o celular');
  svg.setAttribute('shape-rendering', 'crispEdges');
  const back = document.createElementNS(SVG, 'rect');
  back.setAttribute('width', String(size));
  back.setAttribute('height', String(size));
  back.setAttribute('fill', '#fff');
  const dots = document.createElementNS(SVG, 'path');
  dots.setAttribute('d', path);
  dots.setAttribute('fill', '#000');
  svg.append(back, dots);
  return svg;
}

export function mountRemoteUi(options: RemoteUiOptions): RemoteUi {
  const { client, desktop } = options;
  let isOpen = false;
  let status: RemoteStatus | null = null;
  let devices: RemoteDevice[] = [];
  let pending: RemotePending[] = [];
  let invite: RemoteInvite | null = null;
  let inviteHistory = false;
  let devicesKnown = false;
  let askStart = false;
  let busy = false;
  let note = '';
  let armed: string | null = null;
  let armTimer = 0;
  let pollTimer = 0;
  let tickTimer = 0;
  let copied = false;
  const ignored = new Set<string>();
  let toastKey = '';
  let qrFor = '';
  let qrBox: HTMLElement | null = null;
  let bodyKey = '';

  const count = el('span', { class: 'rm-count', hidden: true });
  const launcher = el('button', { type: 'button', class: 'rm-launch', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', title: 'Acompanhar e comandar os agentes pelo celular', onclick: () => (isOpen ? ui.close() : ui.open()) },
    el('span', { class: 'rm-glyph', 'aria-hidden': 'true' }), el('span', { class: 'rm-word' }, 'Celular'), count);
  options.slot.append(launcher);

  const body = el('div', { class: 'rm-body' });
  const card = el('aside', { class: 'rm-card', role: 'dialog', 'aria-label': 'Acesso pelo celular', hidden: true },
    el('header', { class: 'rm-head' }, el('h2', {}, 'Acesso pelo celular'), el('button', { type: 'button', class: 'rm-x', 'aria-label': 'Fechar', onclick: () => ui.close() }, '×')),
    body);
  const toast = el('button', { type: 'button', class: 'rm-toast', hidden: true, onclick: () => { toast.hidden = true; ui.open(); } });
  toast.setAttribute('aria-live', 'assertive');
  document.body.append(card, toast);

  card.addEventListener('keydown', (event) => {
    // As teclas digitadas aqui não podem virar atalho do editor.
    event.stopPropagation();
    if (event.key === 'Escape') ui.close();
  });
  document.addEventListener('pointerdown', (event) => {
    const target = event.target as Node | null;
    if (isOpen && target && !card.contains(target) && !launcher.contains(target)) ui.close(false);
  });
  addEventListener('resize', () => isOpen && place());

  const said = (error: unknown): string => (error instanceof RemoteFailure ? error.message : 'Não deu certo. Tente de novo.');
  const live = (): RemotePending[] => pending.filter((item) => !ignored.has(item.id) && secondsLeft(item.expiresAt, Date.now()) > 0);
  const listening = (): boolean => !!status && status.reason !== 'Entrada de aparelhos desligada.' && status.reason !== 'Esta central ainda não tem acesso pelo celular.' && status.reason !== 'Use a tela local da central.';

  function place(): void {
    const box = launcher.getBoundingClientRect();
    const width = Math.min(460, innerWidth - 16);
    card.style.width = `${width}px`;
    card.style.left = `${Math.max(8, Math.min(innerWidth - width - 8, box.right - width))}px`;
    card.style.top = `${Math.round(box.bottom + 8)}px`;
  }

  async function act(run: () => Promise<void>): Promise<void> {
    if (busy) return;
    busy = true;
    note = '';
    render(true);
    try {
      await run();
    } catch (error) {
      note = said(error);
    }
    busy = false;
    render(true);
  }

  async function refresh(): Promise<void> {
    try {
      status = await client.status();
      if (listening()) {
        const list = await client.devices();
        // Código usado: um aparelho novo entrou, então ele sai da tela.
        if (invite && devicesKnown && list.devices.some((device) => !devices.some((old) => old.id === device.id))) invite = null;
        devices = list.devices;
        devicesKnown = true;
        pending = list.pending;
        for (const id of ignored) if (!pending.some((item) => item.id === id)) ignored.delete(id);
      } else {
        devices = [];
        devicesKnown = false;
        pending = [];
      }
      if (status.state !== 'on') invite = null;
    } catch {
      // Queda passageira: fica o último estado conhecido e a próxima leitura corrige.
    }
    if (invite && secondsLeft(invite.expiresAt, Date.now()) === 0) invite = null;
    render();
  }

  function schedule(): void {
    clearTimeout(pollTimer);
    // Rápido com o quadro aberto, com o endereço abrindo ou com algum aparelho que pode pedir aprovação.
    const fast = isOpen || status?.state === 'starting' || (status?.state === 'on' && devices.some((device) => device.level === 'command'));
    pollTimer = window.setTimeout(() => void refresh().finally(schedule), fast ? FAST_MS : SLOW_MS);
  }

  function arm(key: string): void {
    armed = key;
    clearTimeout(armTimer);
    armTimer = window.setTimeout(() => { armed = null; render(true); }, ARM_MS);
    render(true);
  }

  // ---- pedaços do quadro ----

  function offBlock(current: RemoteStatus): HTMLElement {
    const words = reasonWords(current.reason, !!desktop?.setFeature);
    const canTurnOn = current.reason === 'Entrada de aparelhos desligada.' && !!desktop?.setFeature;
    return el('section', { class: 'rm-sec' },
      el('h3', {}, words.title),
      el('p', { class: 'rm-hint' }, words.detail),
      canTurnOn ? el('div', { class: 'rm-actions' }, el('button', { type: 'button', class: 'rm-main', disabled: busy,
        onclick: () => void act(async () => {
          // O aplicativo pergunta de novo numa janela dele e reinicia a central: a tela recarrega sozinha.
          const result = await desktop!.setFeature!('phone', true);
          if (!result?.ok) note = 'Não liguei: a pergunta do aplicativo foi cancelada.';
        }) }, 'Ligar a entrada de aparelhos')) : null);
  }

  function closedBlock(current: RemoteStatus): HTMLElement {
    if (askStart) {
      return el('section', { class: 'rm-sec rm-ask' },
        el('h3', {}, 'Abrir um endereço na internet?'),
        el('p', {}, 'O AiOffice vai criar um endereço temporário (Cloudflare Quick Tunnel) que leva só à página do celular deste computador.'),
        el('ul', { class: 'rm-list' },
          el('li', {}, 'Quem tiver o endereço ainda precisa de um código de 8 dígitos gerado aqui.'),
          el('li', {}, 'A tela do escritório, o terminal e os arquivos não passam por esse endereço.'),
          el('li', {}, 'O tráfego passa pelos servidores da Cloudflare. Fechou aqui, o endereço deixa de existir.')),
        el('div', { class: 'rm-actions' },
          el('button', { type: 'button', class: 'rm-main', disabled: busy, onclick: () => void act(async () => { status = await client.start(); askStart = false; }) }, 'Abrir o endereço'),
          el('button', { type: 'button', class: 'rm-ghost', disabled: busy, onclick: () => { askStart = false; render(true); } }, 'Cancelar')));
    }
    return el('section', { class: 'rm-sec' },
      el('h3', {}, current.state === 'error' ? 'O endereço não abriu' : 'Endereço fechado'),
      el('p', { class: current.state === 'error' ? 'rm-error' : 'rm-hint' }, current.state === 'error'
        ? (current.reason ?? 'O cloudflared parou.')
        : 'Nada deste computador está na internet agora. Abra o endereço quando quiser usar o celular.'),
      el('div', { class: 'rm-actions' }, el('button', { type: 'button', class: 'rm-main', disabled: busy, onclick: () => { askStart = true; note = ''; render(true); } },
        current.state === 'error' ? 'Tentar de novo' : 'Abrir o endereço para o celular')));
  }

  function startingBlock(): HTMLElement {
    return el('section', { class: 'rm-sec' },
      el('h3', {}, 'Abrindo o endereço…'),
      el('p', { class: 'rm-hint' }, 'Costuma levar alguns segundos. Se não abrir em 2 minutos, a central desiste sozinha.'),
      el('div', { class: 'rm-actions' }, el('button', { type: 'button', class: 'rm-ghost', disabled: busy, onclick: () => void act(async () => { status = await client.stop(); }) }, 'Cancelar')));
  }

  function openBlock(url: string): HTMLElement {
    qrBox = el('div', { class: 'rm-qr' });
    qrFor = '';
    const input = el('input', { class: 'rm-url', type: 'text', readonly: true, value: url, 'aria-label': 'Endereço para o celular', onfocus: () => input.select() });
    return el('section', { class: 'rm-sec' },
      el('h3', {}, el('span', { class: 'rm-dot', 'aria-hidden': 'true' }), 'Endereço aberto'),
      el('div', { class: 'rm-open' },
        qrBox,
        el('div', { class: 'rm-open-text' },
          el('p', {}, 'Aponte a câmera do celular para o quadrado, ou digite o endereço no navegador dele.'),
          el('div', { class: 'rm-line' }, input,
            el('button', { type: 'button', class: 'rm-ghost', onclick: () => {
              void navigator.clipboard?.writeText(url).then(() => { copied = true; render(true); window.setTimeout(() => { copied = false; render(true); }, 2500); }, () => input.select());
            } }, copied ? 'Copiado' : 'Copiar')),
          el('p', { class: 'rm-hint' }, 'O endereço sozinho não dá acesso: o celular ainda pede o código abaixo. Ele muda toda vez que você abre de novo.'),
          el('div', { class: 'rm-actions' }, el('button', { type: 'button', class: 'rm-danger', disabled: busy,
            onclick: () => void act(async () => { status = await client.stop(); invite = null; }) }, 'Fechar o endereço')))));
  }

  function inviteBlock(): HTMLElement {
    if (invite) {
      const current = invite;
      return el('section', { class: 'rm-sec' },
        el('h3', {}, 'Código para o celular'),
        el('p', { class: 'rm-code', 'aria-label': `Código ${current.code.split('').join(' ')}` }, spacedCode(current.code)),
        el('p', {}, `${LEVEL_WORDS[current.level].title}${current.history ? ' · com leitura do histórico (só leitura)' : ''}. Vale por `, el('strong', { class: 'rm-tick', 'data-until': current.expiresAt }, countdown(current.expiresAt, Date.now())), ', para um aparelho só.'),
        el('p', { class: 'rm-hint' }, 'Digite no celular. Não mande o código junto com o endereço na mesma mensagem.'),
        el('div', { class: 'rm-actions' }, el('button', { type: 'button', class: 'rm-ghost', onclick: () => { invite = null; render(true); } }, 'Esconder o código')));
    }
    const historyCheck = el('input', {
      type: 'checkbox',
      checked: inviteHistory,
      disabled: busy,
      onchange: () => {
        inviteHistory = (historyCheck as HTMLInputElement).checked;
        render(true);
      },
    }) as HTMLInputElement;
    return el('section', { class: 'rm-sec' },
      el('h3', {}, 'Parear um aparelho'),
      el('p', { class: 'rm-hint' }, 'Escolha o que esse aparelho vai poder fazer. Sai um código de 8 dígitos, que vale 2 minutos.'),
      el('label', { class: 'rm-check' },
        historyCheck,
        el('span', {},
          el('strong', {}, 'Incluir leitura do histórico (sessões encerradas)'),
          el('span', { class: 'rm-hint' }, 'Somente leitura dos últimos 7 dias, sem envio. Desligado por padrão; expira ao revogar, fechar o endereço ou reiniciar a central.'),
        ),
      ),
      el('div', { class: 'rm-levels' }, ...REMOTE_LEVELS.map((level: RemoteLevel) => el('button', { type: 'button', class: 'rm-level', disabled: busy,
        onclick: () => void act(async () => { invite = await client.invite(level, inviteHistory); }) },
        el('strong', {}, LEVEL_WORDS[level].title), el('span', {}, LEVEL_WORDS[level].detail)))));
  }

  function devicesBlock(names: Map<string, string>): HTMLElement | null {
    if (!devices.length) return null;
    return el('section', { class: 'rm-sec' },
      el('h3', {}, 'Aparelhos pareados'),
      el('ul', { class: 'rm-devices' }, ...devices.map((device) => {
        const key = `revoke:${device.id}`;
        const histNote = device.history ? ' · com histórico' : '';
        return el('li', {},
          el('div', {}, el('strong', {}, names.get(device.id) ?? 'Aparelho'), el('span', { class: 'rm-hint' }, `${LEVEL_WORDS[device.level].title}${histNote} · desde ${new Date(device.created).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`)),
          el('button', { type: 'button', class: armed === key ? 'rm-danger' : 'rm-ghost', disabled: busy,
            onclick: () => (armed === key ? void act(async () => { armed = null; await client.revoke(device.id); await refresh(); }) : arm(key)) }, armed === key ? 'Remover mesmo?' : 'Remover'));
      })),
      el('p', { class: 'rm-hint' }, 'Remover corta o acesso na hora. O endereço muda cada vez que é aberto, e aí o celular precisa de um código novo. Remova os aparelhos que não usa mais.'));
  }

  function pendingBlock(names: Map<string, string>): HTMLElement | null {
    const items = live();
    if (!items.length) return null;
    const now = Date.now();
    return el('section', { class: 'rm-sec rm-pending' },
      el('h3', {}, items.length === 1 ? 'Um aparelho pediu uma decisão' : `${items.length} decisões pedidas por aparelhos`),
      ...items.map((item) => {
        const who = names.get(item.device) ?? 'Um aparelho', agent = options.agentName(item.agentId) ?? 'um agente';
        const verb = item.decision === 'approve' ? 'aprovar' : 'negar';
        const valid = pendingValid(item, now);
        return el('article', { class: 'rm-ask-card' },
          el('p', {}, el('strong', {}, `${who} quer ${verb}`), ` uma ação de ${agent}.`),
          item.approval ? el('p', { class: 'rm-hint' }, `${approvalTitle(item.approval)}:`) : null,
          item.approval ? el('pre', { class: 'rm-pre' }, item.approval.text) : null,
          item.approval?.note ? el('p', { class: 'rm-hint' }, `Para quê, nas palavras do agente: ${item.approval.note}`) : null,
          item.approval?.preview ? el('pre', { class: 'rm-pre' }, item.approval.preview) : null,
          valid ? null : el('p', { class: 'rm-error' }, 'Este pedido não vale mais: a ação do agente mudou ou já foi resolvida.'),
          el('div', { class: 'rm-actions' },
            valid ? el('button', { type: 'button', class: item.decision === 'approve' ? 'rm-main' : 'rm-danger', disabled: busy,
              onclick: () => void act(async () => { await client.confirm(item); ignored.add(item.id); await refresh(); }) }, `Confirmar: ${verb}`) : null,
            el('button', { type: 'button', class: 'rm-ghost', disabled: busy, onclick: () => { ignored.add(item.id); render(true); } }, 'Ignorar'),
            el('span', { class: 'rm-hint' }, 'Vence em ', el('span', { class: 'rm-tick', 'data-until': item.expiresAt }, countdown(item.expiresAt, now)), '. Ignorado, não acontece nada.')));
      }));
  }

  function render(force = false): void {
    const items = live();
    count.hidden = !items.length;
    count.textContent = String(items.length);
    launcher.classList.toggle('rm-on', status?.state === 'on');
    launcher.classList.toggle('rm-alert', items.length > 0);
    launcher.setAttribute('aria-label', items.length ? `Celular: ${items.length} ${items.length === 1 ? 'decisão espera' : 'decisões esperam'} confirmação` : status?.state === 'on' ? 'Celular: endereço aberto' : 'Celular');

    // Aviso fora do quadro: alguém no celular está esperando a confirmação daqui.
    const key = items.map((item) => item.id).join(',');
    if (!isOpen && key && key !== toastKey) {
      toast.replaceChildren(el('strong', {}, 'Um aparelho pediu uma decisão'), el('span', {}, 'Ela só vale depois de confirmada aqui. Clique para ver.'));
      toast.hidden = false;
    } else if (!key || isOpen) toast.hidden = true;
    toastKey = key;

    if (!isOpen) return;
    const names = deviceNames(devices);
    // Só refaz o quadro quando algo muda: refazer a cada leitura roubaria o foco e a seleção do endereço.
    const next = JSON.stringify([status, devices, items.map((item) => [item.id, pendingValid(item, Date.now()), options.agentName(item.agentId)]), invite?.code, invite?.history, inviteHistory, askStart, busy, note, armed, copied]);
    if (!force && next === bodyKey) return;
    bodyKey = next;
    const parts: (HTMLElement | null)[] = [];
    if (!status) parts.push(el('p', { class: 'rm-hint' }, 'Consultando a central…'));
    else {
      parts.push(pendingBlock(names));
      if (!status.available && status.state !== 'on') parts.push(offBlock(status));
      else if (status.state === 'on' && status.url) parts.push(openBlock(status.url), inviteBlock());
      else if (status.state === 'starting') parts.push(startingBlock());
      else parts.push(closedBlock(status));
      parts.push(devicesBlock(names));
    }
    if (note) parts.push(el('p', { class: 'rm-error', role: 'alert' }, note));
    body.replaceChildren(...parts.filter((part): part is HTMLElement => !!part));
    if (status?.state === 'on' && status.url && qrBox) {
      const url = status.url, box = qrBox;
      if (qrFor !== url) {
        qrFor = url;
        void qrNode(url).then((svg) => { if (qrBox === box) box.replaceChildren(svg); }, () => { box.textContent = 'Não consegui desenhar o QR. Use o endereço ao lado.'; });
      }
    }
  }

  function tick(): void {
    const now = Date.now();
    for (const node of card.querySelectorAll<HTMLElement>('.rm-tick')) node.textContent = countdown(Number(node.dataset.until), now);
    if ((invite && secondsLeft(invite.expiresAt, now) === 0) || pending.some((item) => !ignored.has(item.id) && secondsLeft(item.expiresAt, now) === 0)) {
      if (invite && secondsLeft(invite.expiresAt, now) === 0) invite = null;
      pending = pending.filter((item) => secondsLeft(item.expiresAt, now) > 0);
      render(true);
    }
  }

  const ui: RemoteUi = {
    open() {
      if (isOpen) return;
      isOpen = true;
      card.hidden = false;
      launcher.setAttribute('aria-expanded', 'true');
      place();
      bodyKey = '';
      render(true);
      clearInterval(tickTimer);
      tickTimer = window.setInterval(tick, 1000);
      void refresh().finally(schedule);
      (card.querySelector<HTMLElement>('.rm-x'))?.focus();
    },
    close(refocus = true) {
      if (!isOpen) return;
      isOpen = false;
      card.hidden = true;
      askStart = false;
      note = '';
      launcher.setAttribute('aria-expanded', 'false');
      clearInterval(tickTimer);
      schedule();
      if (refocus) launcher.focus();
    },
  };

  void refresh().finally(schedule);
  return ui;
}
