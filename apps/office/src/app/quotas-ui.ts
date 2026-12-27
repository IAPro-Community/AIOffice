/**
 * Cotas das IAs na tela: botão na barra de cima com o aperto maior, painel com os detalhes
 * de cada conta e um aviso curto quando alguma cota piora. Só mostra; as contas ficam em quotas.ts.
 */
import './quotas.css';
import type { AgentSnapshot, QuotaAccount } from '@aioffice3/protocol';
import { STATUS_WORDS, providerName } from '../agents/words.ts';
import { LEVEL_WORDS, ageWords, leftWords, matchAgentsToQuotas, quotaAlerts, quotaCards, quotaSummary, quotaTopChips, resetWords, wallPages, type AgentQuotaLink, type QuotaBar, type QuotaCard, type QuotaLevel, type QuotasSource } from './quotas.ts';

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

export interface QuotasUi {
  open(): void;
  /** `refocus: false` não devolve o foco ao botão (ex.: clique fora). */
  close(refocus?: boolean): void;
}

export interface QuotasUiOptions {
  source: QuotasSource;
  /** Barra de cima, onde entra o botão. */
  slot: HTMLElement;
  /** `local`: central desligada, só números de exemplo. */
  link: 'hub' | 'local';
  /** Agentes do prédio, para dizer quantos gastam cada cota. */
  agents(): readonly AgentSnapshot[];
  /** Opcional: atualiza a lista de agentes por conta enquanto o painel estiver aberto. */
  subscribeAgents?(listener: () => void): () => void;
  /** Abre a gaveta do agente ao clicar nele no painel de cotas. */
  onOpenAgent?(agentId: string): void;
  onWall?: (accounts: readonly QuotaAccount[], now: number) => void;
}

const TOAST_MS = 12_000;
const people = (n: number): string => `${n} ${n === 1 ? 'agente' : 'agentes'}`;

export function mountQuotasUi(options: QuotasUiOptions): QuotasUi {
  const { source } = options;
  let isOpen = false;
  let seen: Map<string, QuotaLevel> | null = null;
  let toastTimer = 0;

  const value = el('span', { class: 'qt-val' });
  const strip = el('span', { class: 'qt-strip', hidden: true });
  const launcher = el('button', { type: 'button', class: 'qt-launch', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', onclick: () => (isOpen ? ui.close() : ui.open()) },
    el('span', { class: 'qt-gauge', 'aria-hidden': 'true' }), el('span', { class: 'qt-word' }, 'Cotas'), value, strip);
  options.slot.append(launcher);

  /** Quantas contas cabem ao lado do medidor sem empurrar os outros botões para fora da barra (medido com nomes e números no tamanho máximo). */
  const roomForChips = (): number => (innerWidth >= 1880 ? 3 : innerWidth >= 1740 ? 2 : 1);
  let chipRoom = roomForChips();
  let page = 0;
  const counter = el('strong', { 'aria-live': 'polite' });
  const move = (step: number) => {
    const count = wallPages(source.accounts()).length;
    page = count ? (page + step + count) % count : 0;
    body.scrollTop = 0;
    render();
  };
  const controls = el('div', { class: 'qt-pages', hidden: true },
    el('button', { type: 'button', 'aria-label': 'Página anterior na parede', onclick: () => move(-1) }, '‹'),
    counter,
    el('button', { type: 'button', 'aria-label': 'Próxima página na parede', onclick: () => move(1) }, '›'));
  const body = el('div', { class: 'qt-body' });
  const card = el('aside', { class: 'qt-card', role: 'dialog', 'aria-label': 'Cotas das IAs', hidden: true },
    el('header', { class: 'qt-head' }, el('h2', {}, 'Cotas das IAs'), el('button', { type: 'button', class: 'qt-x', 'aria-label': 'Fechar as cotas', onclick: () => ui.close() }, '×')),
    controls, body);
  const toast = el('button', { type: 'button', class: 'qt-toast', hidden: true, onclick: () => { hideToast(); ui.open(); } });
  toast.setAttribute('aria-live', 'polite');
  document.body.append(card, toast);

  card.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    ui.close();
  });
  document.addEventListener('pointerdown', (event) => {
    const target = event.target as Node | null;
    if (isOpen && target && !card.contains(target) && !launcher.contains(target)) ui.close(false);
  });

  function hideToast(): void {
    clearTimeout(toastTimer);
    toast.hidden = true;
  }

  function showToast(level: QuotaLevel, lines: string[]): void {
    toast.className = `qt-toast qt-${level}`;
    toast.replaceChildren(el('strong', {}, level === 'out' ? 'Cota esgotada' : level === 'critical' ? 'Cota quase no fim' : 'Cota pedindo atenção'), ...lines.map((line) => el('span', {}, line)));
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(hideToast, TOAST_MS);
  }

  function barRow(b: QuotaBar, now: number, old: boolean): HTMLElement {
    const back = resetWords(b, now);
    return el('div', { class: `qt-row qt-${b.level}${b.perModel ? ' qt-model' : ''}` },
      el('span', { class: 'qt-name' }, b.label),
      el('span', { class: 'qt-left' }, leftWords(b, old)),
      el('span', { class: 'qt-track', 'aria-hidden': 'true' }, el('span', { class: 'qt-fill', style: `width:${b.left}%` })),
      el('span', { class: 'qt-back' }, back || 'hora de renovar não informada'));
  }

  /** Agentes vinculados unicamente a esta cota por `provider` e `profiles.includes(key.account)` (D17 / C15). */
  function crewSection(c: QuotaCard, linked: readonly AgentSnapshot[]): HTMLElement | null {
    if (!linked.length) {
      if (c.profiles?.length) {
        return el('p', { class: 'qt-crew-empty' }, 'Nenhum agente ativo vinculado a esta conta agora.');
      }
      return null;
    }
    const busy = linked.filter((a) => a.status === 'working' || a.status === 'shell').length;
    const summary = `${people(linked.length)} nesta conta${busy ? ` · ${busy} em atividade` : ''}`;
    return el('div', { class: 'qt-crew', 'data-quota-agents': c.id },
      el('p', { class: 'qt-crew-head' }, summary),
      el('ul', { class: 'qt-crew-list' }, ...linked.map((agent) => {
        const label = `${agent.name} · ${STATUS_WORDS[agent.status]}`;
        return el('li', {},
          options.onOpenAgent
            ? el('button', {
              type: 'button',
              class: `qt-agent-pill qt-st-${agent.status}`,
              onclick: () => { ui.close(false); options.onOpenAgent?.(agent.id); },
            }, el('strong', {}, agent.name), el('span', {}, STATUS_WORDS[agent.status]))
            : el('span', { class: `qt-agent-pill qt-st-${agent.status}`, title: label }, el('strong', {}, agent.name), el('span', {}, STATUS_WORDS[agent.status])),
        );
      })),
    );
  }

  function cardNode(c: QuotaCard, linked: readonly AgentSnapshot[], now: number): HTMLElement {
    const empty = c.level === 'none'
      ? (c.bars.length ? 'Só há leituras por modelo. A cota geral ainda é desconhecida.' : 'Aguardando uma nova leitura da cota geral.')
      : c.level === 'out' && !c.bars.length ? 'A ferramenta avisou que esta conta está sem cota para usar agora.' : '';
    const usage = c.activity;
    const amount = (n: number) => n.toLocaleString('pt-BR');
    const activity = usage ? `Histórico local de todos os provedores do OpenCode. Total de ${amount(usage.sessions)} sessões até ${new Date(usage.lastAt).toLocaleDateString('pt-BR')}. Tokens de entrada ${amount(usage.input)} · saída ${amount(usage.output)}.` : '';
    return el('section', { class: `qt-acc qt-${c.level}`, 'data-provider': c.provider, 'data-quota-id': c.id },
      el('header', { class: 'qt-acc-head' },
        el('span', { class: 'qt-chip', 'aria-hidden': 'true' }),
        el('strong', {}, c.label),
        c.plan ? el('span', { class: 'qt-plan' }, c.plan) : null,
        el('span', { class: `qt-state qt-${c.level}` }, usage && !c.bars.length ? 'Só consumo' : LEVEL_WORDS[c.level])),
      ...c.bars.map((b) => barRow(b, now, c.old)),
      activity ? el('p', { class: 'qt-note' }, activity) : null,
      empty ? el('p', { class: 'qt-note' }, usage ? 'O OpenCode não informou o limite do plano. Saldo indisponível.' : empty) : null,
      c.old ? el('p', { class: 'qt-note qt-warn' }, `Leitura antiga (${ageWords(c.age)}): o uso pode ter subido desde a última consulta.`) : null,
      crewSection(c, linked),
      el('p', { class: 'qt-foot' }, c.old || !c.hasReading ? '' : ageWords(c.age)));
  }

  function agentsByAccountSection(links: readonly AgentQuotaLink[]): HTMLElement | null {
    if (!links.length) return null;
    return el('section', { class: 'qt-links', 'aria-label': 'Agentes e suas contas de cota' },
      el('h3', { class: 'qt-links-title' }, 'Agentes por conta'),
      el('ul', { class: 'qt-links-list' }, ...links.map(({ agent, account }) =>
        el('li', { class: 'qt-link-row', 'data-agent-id': agent.id, ...(account ? { 'data-account-id': account.id } : {}) },
          el('div', { class: 'qt-link-who' },
            options.onOpenAgent
              ? el('button', {
                type: 'button',
                class: 'qt-link-btn',
                onclick: () => { ui.close(false); options.onOpenAgent?.(agent.id); },
              }, agent.name)
              : el('strong', {}, agent.name),
            el('span', { class: 'qt-link-prov' }, providerName(agent.provider)),
          ),
          el('span', { class: `qt-link-acc${account ? '' : ' qt-link-none'}` }, account ? account.label : 'Sem vínculo de cota'),
        ),
      )),
    );
  }

  function render(): void {
    const now = source.now();
    const pages = wallPages(source.accounts());
    if (!pages[page]) page = 0;
    const visible = pages[page] ?? [];
    controls.hidden = pages.length < 2;
    counter.textContent = `Na parede · ${page + 1} de ${pages.length}`;
    options.onWall?.(visible, now);
    const cards = quotaCards(source.accounts(), now);
    const sum = quotaSummary(cards, now);
    chipRoom = roomForChips();
    const top = quotaTopChips(cards, chipRoom);
    launcher.className = `qt-launch qt-${sum.level}${top.chips.length ? ' qt-has-strip' : ''}`;
    launcher.title = sum.title;
    launcher.setAttribute('aria-label', sum.title);
    // "resta 22%": a palavra some em janela estreita e fica o número.
    const words = source.loading() ? '…' : sum.text, rest = /^resta (.+)$/.exec(words);
    value.replaceChildren(...(rest ? [el('span', { class: 'qt-rest' }, 'resta '), rest[1]!] : [words]));
    strip.hidden = source.loading() || top.chips.length === 0;
    if (!strip.hidden) {
      strip.replaceChildren(
        ...top.chips.map((ch) =>
          el('span', { class: `qt-mini qt-${ch.level}`, 'data-provider': ch.provider },
            el('span', { class: 'qt-mini-dot', 'aria-hidden': 'true' }),
            el('span', { class: 'qt-mini-name' }, ch.shortLabel),
            el('span', { class: 'qt-mini-pct' }, ch.text),
          ),
        ),
        ...(top.overflow > 0 ? [el('span', { class: 'qt-mini-more' }, `+${top.overflow}`)] : []),
      );
    }

    const next = quotaAlerts(seen, cards, now);
    // Enquanto a central não responde, não há retrato novo para comparar.
    if (!source.loading() && !source.stale()) {
      seen = next.seen;
      const worst = next.alerts.find((a) => a.level === 'out') ?? next.alerts.find((a) => a.level === 'critical') ?? next.alerts[0];
      if (worst && !isOpen) showToast(worst.level, next.alerts.slice(0, 3).map((a) => a.text));
    }
    if (!isOpen) return;

    const matched = matchAgentsToQuotas(source.accounts(), options.agents());
    const demoOnly = cards.length > 0 && cards.every((c) => c.demo);
    const parts: (HTMLElement | null)[] = [
      source.stale() ? el('p', { class: 'qt-notice' }, 'A central parou de responder. Estes números podem estar velhos.') : null,
      demoOnly ? el('p', { class: 'qt-notice' }, options.link === 'local'
        ? 'A central está desligada: estes são números de exemplo, não as suas cotas.'
        : 'Ainda não achei nenhuma leitura de cota neste computador: estes são números de exemplo.') : null,
      ...visible.map(a => cardNode(cards.find(c => c.id === a.id)!, matched.byAccountId.get(a.id) ?? [], now)),
      pages.length > 1 ? el('strong', { class: 'qt-more' }, 'Outras cotas') : null,
      ...cards.filter(c => !visible.some(a => a.id === c.id)).map(c => cardNode(c, matched.byAccountId.get(c.id) ?? [], now)),
      !cards.length ? el('p', { class: 'qt-note' }, source.loading()
        ? 'Lendo as cotas…'
        : 'Nenhuma leitura de cota neste computador ainda.') : null,
      agentsByAccountSection(matched.links),
      el('p', { class: 'qt-source' }, 'Cada origem aparece separada. OpenBot e OMP podem usar a mesma assinatura de outra ferramenta. Antigravity e OpenCode Go consultam os respectivos serviços quando configurados. As demais leituras são locais.'),
    ];
    body.replaceChildren(...parts.filter((p): p is HTMLElement => !!p));
  }

  function position(): void {
    const box = launcher.getBoundingClientRect();
    const width = Math.min(400, innerWidth - 16);
    card.style.width = `${width}px`;
    card.style.left = `${Math.max(8, Math.min(innerWidth - width - 8, box.right - width))}px`;
    card.style.top = `${Math.round(box.bottom + 8)}px`;
  }

  const ui: QuotasUi = {
    open() {
      isOpen = true;
      hideToast();
      card.hidden = false;
      launcher.setAttribute('aria-expanded', 'true');
      position();
      render();
      card.querySelector<HTMLElement>('.qt-x')?.focus();
      void source.refresh();
    },
    close(refocus = true) {
      if (!isOpen) return;
      isOpen = false;
      card.hidden = true;
      launcher.setAttribute('aria-expanded', 'false');
      if (refocus) launcher.focus();
    },
  };

  addEventListener('resize', () => {
    if (isOpen) position();
    if (roomForChips() !== chipRoom) render();
  });
  source.subscribe(render);
  options.subscribeAgents?.(() => { if (isOpen) render(); });
  render();
  return ui;
}
