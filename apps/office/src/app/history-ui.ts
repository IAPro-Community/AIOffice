/**
 * Telas de Histórico de 7 dias (D09), Meu dia (D10) e Replay do escritório (D11).
 * Reutiliza o padrão visual ws- (dialog + barra flutuante de replay) sem misturar replay com agentes ao vivo.
 */
import type { TimelineEvent } from '@aioffice3/protocol';
import { STATUS_WORDS, providerName } from '../agents/words.ts';
import type { EditorAgent, ReplayInfo, RoomInfo } from './contracts.ts';
import { createHistoryClient, HistoryApiError, loadReplayDay, type HistoryClient } from './history-client.ts';
import {
  buildHourBars,
  computeReplayStepDelay,
  daySourceMode,
  formatClockFull,
  formatClockShort,
  formatCostUsd,
  formatDayLabel,
  formatDuration,
  formatTokens,
  groupHistoryByDay,
  hasDayData,
  REPLAY_SPEEDS,
  replayFrameToEditorAgents,
  STATUS_LABELS,
  sumVisibleMs,
  TIMED_STATUSES,
  type DayStatsResponse,
  type HistoryDaysInfo,
  type HistorySessionCard,
  type ReplayFrame,
  type ReplaySpeed,
  type TimedStatus,
  todayKey,
} from './history-model.ts';

export type HistoryTab = 'sessions' | 'day' | 'replay';

export interface HistoryUiOptions {
  link: 'hub' | 'local';
  client?: HistoryClient;
  floorRooms?: () => readonly RoomInfo[];
  onOpenAgent(agentId: string): void;
  /** `how`: hora do quadro, velocidade e pausa, para a cena acompanhar a barra. */
  onReplayAgents?: (agents: EditorAgent[] | null, how?: ReplayInfo) => void;
  /** Quadro bruto do replay (ou `null` ao voltar ao vivo), para as listas do topo acompanharem o instante reproduzido. */
  onReplayFrame?: (frame: ReplayFrame | null, how?: ReplayInfo) => void;
  onReplayStateChange?: (active: boolean, label?: string) => void;
  onClose?: () => void;
}

export interface HistoryUi {
  open(tab?: HistoryTab): void;
  close(refocus?: boolean): void;
  isOpen(): boolean;
  isReplaying(): boolean;
  stopReplay(): void;
  readonly el: HTMLElement;
}

type Attr = string | number | boolean | undefined | ((event: Event) => void);
type Child = Node | string | null | undefined | false;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, Attr> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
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

const HISTORY_TABS: { key: HistoryTab; label: string }[] = [
  { key: 'sessions', label: 'Histórico (7 dias)' },
  { key: 'day', label: 'Meu dia' },
  { key: 'replay', label: 'Replay' },
];

const PROVIDER_OPTIONS = [
  { value: '', label: 'Todas as ferramentas' },
  { value: 'claude-code', label: 'Claude Code' },
  { value: 'codex', label: 'Codex' },
  { value: 'omp', label: 'OMP' },
  { value: 'antigravity', label: 'Antigravity' },
];

function eventBadge(ev: TimelineEvent): string {
  switch (ev.kind) {
    case 'message.user':
      return 'Você';
    case 'message.agent':
      return 'Agente';
    case 'tool.call':
      return 'Ferramenta';
    case 'file.change':
      return 'Arquivo';
    case 'terminal':
      return 'Comando';
    case 'status':
      return ev.status ? STATUS_WORDS[ev.status] : 'Estado';
    case 'error':
      return 'Erro';
    default:
      return 'Evento';
  }
}

export function createHistoryUi(options: HistoryUiOptions): HistoryUi {
  const client = options.client ?? createHistoryClient();

  let openState = false;
  let activeTab: HistoryTab = 'sessions';
  let opener: HTMLElement | null = null;

  // ---------- Estado D09 (Histórico) ----------
  let query = '';
  let providerFilter = '';
  let sessions: HistorySessionCard[] = [];
  let sessionsTotal = 0;
  let sessionsNext = 0;
  let sessionsMore = false;
  let sessionsToday = todayKey();
  let sessionsLoading = false;
  let sessionsError = '';
  let searchTimer = 0;

  let activeCard: HistorySessionCard | null = null;
  let transcriptEvents: TimelineEvent[] = [];
  let transcriptRevision = '';
  let transcriptNext = 0;
  let transcriptMore = false;
  let transcriptLoading = false;
  let transcriptError = '';
  let transcriptNotice = '';

  // ---------- Estado D10 (Meu dia) ----------
  let statsDaysInfo: HistoryDaysInfo | null = null;
  let selectedStatsDay = '';
  let selectedStatsSource: 'real' | 'legacy' | undefined = undefined;
  let statsData: DayStatsResponse | null = null;
  let statsLoading = false;
  let statsError = '';
  let statsRefreshTimer = 0;
  const visibleStatuses = new Set<TimedStatus>(TIMED_STATUSES);

  // ---------- Estado D11 (Replay) ----------
  let timelineDaysInfo: HistoryDaysInfo | null = null;
  let selectedReplayDay = '';
  let selectedReplaySource: 'real' | 'legacy' | undefined = undefined;
  let replaySpeed: ReplaySpeed = 180;
  let replayLoading = false;
  let replayLoadCount = 0;
  let replayError = '';
  let replayAbort: AbortController | null = null;

  let replayActive = false;
  let replayPlaying = false;
  let replayFrames: ReplayFrame[] = [];
  let replayIndex = 0;
  let replayResolvedSource: 'real' | 'legacy' = 'real';
  let replaySkipped = 0;
  let replayWarnings: string[] = [];
  let replayTimer = 0;

  // ---------- DOM do diálogo ----------
  const tabsRow = el('div', { class: 'ws-tabs', role: 'tablist', 'aria-label': 'Histórico, Meu dia e Replay' });
  const body = el('div', { class: 'ws-hist-body' });
  const card = el(
    'aside',
    { class: 'ws-card ws-hist-card', role: 'dialog', 'aria-label': 'Histórico, Meu dia e Replay', hidden: true },
    el(
      'header',
      { class: 'ws-head' },
      el('h2', {}, 'Histórico e Meu dia'),
      el('button', { type: 'button', class: 'ws-x', 'aria-label': 'Fechar histórico e Meu dia', onclick: () => api.close() }, '×'),
    ),
    tabsRow,
    body,
  );
  document.body.append(card);

  // ---------- DOM da barra flutuante de Replay (D11) ----------
  const replayBar = el('section', {
    class: 'ws-replay-bar',
    role: 'region',
    'aria-label': 'Controles do Replay do escritório',
    hidden: true,
  });
  document.body.append(replayBar);

  // ---------- Ações D09 ----------
  async function loadSessions(reset = true): Promise<void> {
    if (options.link !== 'hub') return;
    sessionsLoading = true;
    sessionsError = '';
    if (reset) {
      sessions = [];
      sessionsNext = 0;
      sessionsMore = false;
    }
    render();
    try {
      const res = await client.listSessions({
        q: query.trim() || undefined,
        provider: providerFilter || undefined,
        offset: reset ? 0 : sessionsNext,
        limit: 30,
      });
      sessions = reset ? res.sessions : [...sessions, ...res.sessions];
      sessionsTotal = res.total;
      sessionsNext = res.next;
      sessionsMore = res.more;
      sessionsToday = todayKey(Date.now(), res.tz);
      if (res.sessions[0]?.day && res.sessions[0].day > sessionsToday) sessionsToday = res.sessions[0].day;
    } catch (err) {
      sessionsError = err instanceof HistoryApiError && err.status === 404
        ? 'A central conectada ainda não expõe a consulta de histórico (/api/history).'
        : err instanceof Error ? err.message : 'Não consegui carregar o histórico.';
    } finally {
      sessionsLoading = false;
      render();
    }
  }

  async function openTranscript(sessionCard: HistorySessionCard, reset = true): Promise<void> {
    activeCard = sessionCard;
    transcriptLoading = true;
    transcriptError = '';
    if (reset) {
      transcriptEvents = [];
      transcriptRevision = '';
      transcriptNext = 0;
      transcriptMore = false;
      transcriptNotice = '';
    }
    render();
    try {
      const res = await client.readSession(sessionCard.id, {
        after: reset ? 0 : transcriptNext,
        limit: 100,
        revision: reset ? undefined : transcriptRevision || undefined,
      });
      transcriptRevision = res.revision;
      transcriptEvents = reset ? res.events : [...transcriptEvents, ...res.events];
      transcriptNext = res.next;
      transcriptMore = res.more;
    } catch (err) {
      if (err instanceof HistoryApiError && err.status === 409 && !reset) {
        transcriptNotice = 'A conversa mudou no disco. Recarregando do início…';
        transcriptLoading = false;
        void openTranscript(sessionCard, true);
        return;
      }
      transcriptError = err instanceof Error ? err.message : 'Não consegui abrir esta conversa.';
    } finally {
      transcriptLoading = false;
      render();
    }
  }

  // ---------- Ações D10 ----------
  function clearStatsRefresh(): void {
    clearInterval(statsRefreshTimer);
    statsRefreshTimer = 0;
  }

  function scheduleStatsRefresh(): void {
    clearStatsRefresh();
    if (!openState || activeTab !== 'day' || options.link !== 'hub') return;
    if (statsDaysInfo && selectedStatsDay === statsDaysInfo.today) {
      statsRefreshTimer = window.setInterval(() => {
        if (openState && activeTab === 'day' && !statsLoading) void loadStatsDay();
      }, 30_000);
    }
  }

  async function loadStatsDaysAndCurrent(): Promise<void> {
    if (options.link !== 'hub') return;
    statsLoading = true;
    statsError = '';
    render();
    try {
      const info = await client.statsDays();
      statsDaysInfo = info;
      sessionsToday = info.today;
      if (!selectedStatsDay || !info.days.includes(selectedStatsDay)) {
        selectedStatsDay = info.today;
        selectedStatsSource = undefined;
      }
      await loadStatsDay(false);
    } catch (err) {
      statsLoading = false;
      statsError = err instanceof HistoryApiError && err.status === 404
        ? 'A central conectada ainda não expõe o resumo Meu dia (/api/stats).'
        : err instanceof Error ? err.message : 'Não consegui carregar os dias disponíveis.';
      render();
    }
  }

  async function loadStatsDay(showLoader = true): Promise<void> {
    if (options.link !== 'hub' || !selectedStatsDay) return;
    if (showLoader) {
      statsLoading = true;
      statsError = '';
      render();
    }
    try {
      statsData = await client.stats(selectedStatsDay, selectedStatsSource);
      statsError = '';
    } catch (err) {
      statsError = err instanceof Error ? err.message : 'Não consegui carregar os dados deste dia.';
    } finally {
      statsLoading = false;
      scheduleStatsRefresh();
      render();
    }
  }

  // ---------- Ações D11 ----------
  async function loadTimelineDays(): Promise<void> {
    if (options.link !== 'hub') return;
    replayLoading = true;
    replayError = '';
    render();
    try {
      const info = await client.timelineDays();
      timelineDaysInfo = info;
      if (!selectedReplayDay || !info.days.includes(selectedReplayDay)) {
        selectedReplayDay = info.today;
        selectedReplaySource = undefined;
      }
    } catch (err) {
      replayError = err instanceof HistoryApiError && err.status === 404
        ? 'A central conectada ainda não expõe o Replay (/api/timeline).'
        : err instanceof Error ? err.message : 'Não consegui consultar os dias gravados para replay.';
    } finally {
      replayLoading = false;
      render();
    }
  }

  function clearReplayTimer(): void {
    clearTimeout(replayTimer);
    replayTimer = 0;
  }

  function applyReplayFrame(index: number): void {
    if (!replayActive || !replayFrames.length) return;
    replayIndex = Math.max(0, Math.min(replayFrames.length - 1, index));
    sendReplayFrame();
    renderReplayBar();
  }

  /** Manda o quadro de agora para a cena, com a hora, a velocidade e a pausa da barra. Repetir o mesmo quadro só atualiza o ritmo. */
  function sendReplayFrame(): void {
    if (!replayActive || !replayFrames.length) return;
    const frame = replayFrames[replayIndex];
    const how: ReplayInfo = { replay: true, at: frame.at, speed: replaySpeed, playing: replayPlaying };
    const rooms = options.floorRooms?.() ?? [];
    options.onReplayFrame?.(frame, how);
    options.onReplayAgents?.(replayFrameToEditorAgents(frame, rooms), how);
  }

  function tickReplay(): void {
    clearReplayTimer();
    if (!replayActive || !replayPlaying) return;
    if (replayIndex >= replayFrames.length - 1) {
      replayPlaying = false;
      sendReplayFrame();
      renderReplayBar();
      return;
    }
    const delay = computeReplayStepDelay(replayFrames[replayIndex], replayFrames[replayIndex + 1], replaySpeed);
    replayTimer = window.setTimeout(() => {
      if (!replayActive || !replayPlaying) return;
      applyReplayFrame(replayIndex + 1);
      if (replayIndex < replayFrames.length - 1) tickReplay();
      else {
        replayPlaying = false;
        sendReplayFrame();
        renderReplayBar();
      }
    }, delay);
  }

  async function startReplay(day: string, source?: 'real' | 'legacy'): Promise<void> {
    if (options.link !== 'hub') return;
    replayAbort?.abort();
    const ac = new AbortController();
    replayAbort = ac;
    replayLoading = true;
    replayLoadCount = 0;
    replayError = '';
    render();
    try {
      const loaded = await loadReplayDay(
        client,
        day,
        source,
        (count) => {
          replayLoadCount = count;
          if (openState && activeTab === 'replay') render();
        },
        ac.signal,
      );
      if (ac.signal.aborted) return;
      if (!loaded.frames.length) {
        replayError = 'Este dia ainda não tem quadros gravados para reproduzir.';
        replayLoading = false;
        render();
        return;
      }
      selectedReplayDay = day;
      selectedReplaySource = source;
      replayFrames = loaded.frames;
      replayResolvedSource = loaded.source;
      replaySkipped = loaded.skipped;
      replayWarnings = loaded.warnings;
      replayActive = true;
      replayPlaying = true;
      replayIndex = 0;
      replayLoading = false;
      document.body.classList.add('ws-replay-active');
      replayBar.hidden = false;
      const dayText = timelineDaysInfo ? formatDayLabel(day, timelineDaysInfo.today) : day;
      options.onReplayStateChange?.(true, `${dayText} (${loaded.source === 'legacy' ? '2.x' : '3.x'})`);
      api.close(false);
      applyReplayFrame(0);
      tickReplay();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      replayError = err instanceof Error ? err.message : 'Não consegui carregar o replay deste dia.';
      replayLoading = false;
      render();
    }
  }

  function stopReplay(): void {
    replayAbort?.abort();
    replayAbort = null;
    clearReplayTimer();
    if (!replayActive) return;
    replayActive = false;
    replayPlaying = false;
    replayFrames = [];
    replayIndex = 0;
    replayBar.hidden = true;
    document.body.classList.remove('ws-replay-active');
    options.onReplayFrame?.(null);
    options.onReplayAgents?.(null);
    options.onReplayStateChange?.(false);
  }

  function renderReplayBar(): void {
    if (!replayActive || !replayFrames.length) {
      replayBar.hidden = true;
      return;
    }
    const frame = replayFrames[replayIndex];
    const dayLabel = timelineDaysInfo ? formatDayLabel(selectedReplayDay, timelineDaysInfo.today) : selectedReplayDay;
    const sourceBadge = replayResolvedSource === 'legacy' ? '2.x' : '3.x';
    const stateNote = frame.end
      ? 'Pausa · central encerrada'
      : frame.boot
        ? 'Central iniciada'
        : `${frame.agents.length} ${frame.agents.length === 1 ? 'agente' : 'agentes'}`;

    const slider = el('input', {
      type: 'range',
      class: 'ws-replay-range',
      min: 0,
      max: Math.max(0, replayFrames.length - 1),
      value: replayIndex,
      'aria-label': 'Posição no tempo do replay',
      oninput: (e: Event) => {
        const idx = Number((e.target as HTMLInputElement).value);
        clearReplayTimer();
        applyReplayFrame(idx);
        if (replayPlaying) tickReplay();
      },
    });

    replayBar.replaceChildren(
      el(
        'div',
        { class: 'ws-replay-top' },
        el('span', { class: 'ws-replay-pill' }, 'REPLAY'),
        el('strong', { class: 'ws-replay-day' }, `${dayLabel} · ${sourceBadge}`),
        el('time', { class: 'ws-replay-clock' }, formatClockFull(frame.at)),
        el('span', { class: `ws-replay-note${frame.end ? ' ws-replay-end' : frame.boot ? ' ws-replay-boot' : ''}` }, stateNote),
        el(
          'button',
          {
            type: 'button',
            class: 'ws-action ws-primary ws-replay-exit',
            onclick: () => stopReplay(),
          },
          'Voltar ao vivo',
        ),
      ),
      el(
        'div',
        { class: 'ws-replay-ctrl' },
        el(
          'button',
          {
            type: 'button',
            class: 'ws-action ws-replay-play',
            'aria-label': replayPlaying ? 'Pausar replay' : 'Continuar replay',
            onclick: () => {
              if (replayPlaying) {
                replayPlaying = false;
                clearReplayTimer();
              } else {
                if (replayIndex >= replayFrames.length - 1) applyReplayFrame(0);
                replayPlaying = true;
                tickReplay();
              }
              sendReplayFrame();
              renderReplayBar();
            },
          },
          replayPlaying ? '⏸ Pausar' : '▶ Reproduzir',
        ),
        el(
          'div',
          { class: 'ws-replay-speeds', role: 'group', 'aria-label': 'Velocidade do replay' },
          ...REPLAY_SPEEDS.map((sp) =>
            el(
              'button',
              {
                type: 'button',
                class: 'ws-pill',
                'aria-pressed': String(replaySpeed === sp),
                onclick: () => {
                  replaySpeed = sp;
                  sendReplayFrame();
                  renderReplayBar();
                  if (replayPlaying) tickReplay();
                },
              },
              `${sp}×`,
            ),
          ),
        ),
        slider,
        el('span', { class: 'ws-replay-count' }, `${replayIndex + 1}/${replayFrames.length}`),
      ),
      ...(replaySkipped > 0 || replayWarnings.length > 0
        ? [el(
          'p',
          { class: 'ws-replay-warn' },
          [
            replaySkipped > 0 ? `${replaySkipped} linha(s) antiga(s) ignorada(s) na leitura.` : '',
            ...replayWarnings,
          ].filter(Boolean).join(' · '),
        )]
        : []),
    );
  }

  // ---------- Renderização das abas ----------
  function renderOfflineNote(): HTMLElement[] {
    return [
      el(
        'div',
        { class: 'ws-hist-empty-box' },
        el('h3', {}, 'Central local desligada'),
        el(
          'p',
          { class: 'ws-set-hint' },
          'Histórico de 7 dias, Meu dia e Replay leem os arquivos gravados pela central neste computador (127.0.0.1). Abra o AiOffice com a central ligada para consultar estes dados.',
        ),
      ),
    ];
  }

  function renderSessionsTab(): HTMLElement[] {
    if (options.link !== 'hub') return renderOfflineNote();

    // Leitor de conversa encerrada (somente leitura)
    if (activeCard) {
      const cardRef = activeCard;
      return ([
        el(
          'div',
          { class: 'ws-hist-subhead' },
          el(
            'button',
            {
              type: 'button',
              class: 'ws-action',
              onclick: () => {
                activeCard = null;
                render();
              },
            },
            '← Voltar à lista',
          ),
          el('span', { class: 'ws-tag ws-tag-long_shell' }, 'Somente leitura'),
          cardRef.liveId
            ? el(
              'button',
              {
                type: 'button',
                class: 'ws-action ws-primary',
                onclick: () => {
                  api.close(false);
                  options.onOpenAgent(cardRef.liveId!);
                },
              },
              'Abrir conversa ativa',
            )
            : null,
        ),
        el(
          'div',
          { class: 'ws-hist-detail-meta' },
          el('strong', {}, cardRef.title || cardRef.name),
          el(
            'span',
            { class: 'ws-set-hint' },
            `${providerName(cardRef.provider)}${cardRef.projectName ? ` · ${cardRef.projectName}` : ''} · conta ${cardRef.account} · ${formatClockShort(cardRef.updatedAt)}`,
          ),
          el(
            'p',
            { class: 'ws-hist-note' },
            cardRef.liveId
              ? 'Esta conversa ainda está aberta na central. Aqui você vê o recorte em leitura; para enviar mensagem, use "Abrir conversa ativa".'
              : 'Conversa encerrada (recorte recente, até 1.500 eventos finais). Somente leitura — envio desativado.',
          ),
        ),
        transcriptNotice ? el('p', { class: 'ws-set-badge' }, transcriptNotice) : null,
        transcriptError ? el('p', { class: 'ws-set-badge ws-tone-warn', role: 'alert' }, transcriptError) : null,
        transcriptLoading && !transcriptEvents.length
          ? el('p', { class: 'ws-empty' }, 'Lendo trecho recente da conversa…')
          : transcriptEvents.length
            ? el(
              'ol',
              { class: 'ws-hist-events' },
              ...transcriptEvents.map((ev) =>
                el(
                  'li',
                  { class: `ws-hist-ev ws-ev-${ev.kind.replace('.', '-')}` },
                  el(
                    'div',
                    { class: 'ws-hist-ev-head' },
                    el('strong', {}, eventBadge(ev)),
                    el('time', {}, formatClockFull(ev.at)),
                  ),
                  ev.text ? el('p', { class: 'ws-hist-ev-text' }, ev.text) : null,
                ),
              ),
            )
            : el('p', { class: 'ws-empty' }, 'Nenhum evento recente encontrado neste arquivo.'),
        transcriptMore
          ? el(
            'div',
            { class: 'ws-set-row' },
            el(
              'button',
              {
                type: 'button',
                class: 'ws-action',
                disabled: transcriptLoading,
                onclick: () => void openTranscript(cardRef, false),
              },
              transcriptLoading ? 'Carregando…' : 'Carregar mais eventos',
            ),
          )
          : null,
      ] as (HTMLElement | null)[]).filter((n): n is HTMLElement => n !== null);
    }

    const searchInput = el('input', {
      type: 'search',
      class: 'ws-input',
      value: query,
      placeholder: 'Buscar por título, projeto, conta ou ferramenta…',
      'aria-label': 'Buscar no histórico de 7 dias',
      oninput: (e: Event) => {
        query = (e.target as HTMLInputElement).value;
        clearTimeout(searchTimer);
        searchTimer = window.setTimeout(() => void loadSessions(true), 240);
      },
      onkeydown: (e: Event) => {
        if ((e as KeyboardEvent).key === 'Enter') {
          clearTimeout(searchTimer);
          void loadSessions(true);
        }
      },
    });

    const providerSelect = el(
      'select',
      {
        class: 'ws-proj-select ws-hist-prov',
        'aria-label': 'Filtrar por ferramenta',
        onchange: (e: Event) => {
          providerFilter = (e.target as HTMLSelectElement).value;
          void loadSessions(true);
        },
      },
      ...PROVIDER_OPTIONS.map((opt) => el('option', { value: opt.value, selected: opt.value === providerFilter }, opt.label)),
    );

    const groups = groupHistoryByDay(sessions, sessionsToday);

    return ([
      el(
        'div',
        { class: 'ws-hist-controls' },
        searchInput,
        providerSelect,
        el(
          'button',
          {
            type: 'button',
            class: 'ws-action',
            disabled: sessionsLoading,
            onclick: () => void loadSessions(true),
          },
          'Atualizar',
        ),
      ),
      el(
        'p',
        { class: 'ws-hist-note' },
        `Recorte recente em leitura: últimos 7 dias (até 150 arquivos por origem em 168 h e até 1.500 eventos finais por conversa).${
          sessionsTotal > 0 ? ` ${sessionsTotal} encontrada(s).` : ''
        }`,
      ),
      sessionsError ? el('p', { class: 'ws-set-badge ws-tone-warn', role: 'alert' }, sessionsError) : null,
      sessionsLoading && !sessions.length
        ? el('p', { class: 'ws-empty' }, 'Consultando sessões recentes…')
        : groups.length
          ? el(
            'div',
            { class: 'ws-hist-groups' },
            ...groups.map((g) =>
              el(
                'section',
                { class: 'ws-hist-day' },
                el('h3', { class: 'ws-hist-day-title' }, `${g.label} (${g.sessions.length})`),
                ...g.sessions.map((s) =>
                  el(
                    'div',
                    { class: `ws-hist-card-row${s.liveId ? ' ws-hist-live' : ''}` },
                    el(
                      'button',
                      {
                        type: 'button',
                        class: 'ws-hist-row-main',
                        onclick: () => void openTranscript(s, true),
                      },
                      el(
                        'div',
                        { class: 'ws-item-top' },
                        el('strong', {}, s.title || s.name),
                        el('span', { class: 'ws-time' }, formatClockShort(s.updatedAt)),
                      ),
                      el(
                        'div',
                        { class: 'ws-item-meta' },
                        `${providerName(s.provider)}${s.projectName ? ` · ${s.projectName}` : ''} · ${s.account}`,
                      ),
                    ),
                    el(
                      'div',
                      { class: 'ws-hist-row-foot' },
                      s.liveId
                        ? el('span', { class: 'ws-proj-ok' }, 'Ativa agora')
                        : el('span', { class: 'ws-hist-ro-tag' }, 'Encerrada · só leitura'),
                      s.liveId
                        ? el(
                          'button',
                          {
                            type: 'button',
                            class: 'ws-action',
                            onclick: () => {
                              api.close(false);
                              options.onOpenAgent(s.liveId!);
                            },
                          },
                          'Abrir conversa',
                        )
                        : null,
                    ),
                  ),
                ),
              ),
            ),
          )
          : el('p', { class: 'ws-empty' }, 'Nenhuma sessão encontrada nos últimos 7 dias para este filtro.'),
      sessionsMore
        ? el(
          'div',
          { class: 'ws-set-row' },
          el(
            'button',
            {
              type: 'button',
              class: 'ws-action',
              disabled: sessionsLoading,
              onclick: () => void loadSessions(false),
            },
            sessionsLoading ? 'Carregando…' : 'Carregar mais sessões',
          ),
        )
        : null,
    ] as (HTMLElement | null)[]).filter((n): n is HTMLElement => n !== null);
  }

  function renderStackedBar(ms: Record<TimedStatus, number>, maxMs: number): HTMLElement {
    const scale = maxMs > 0 ? maxMs : 1;
    return el(
      'div',
      { class: 'ws-hbar', 'aria-hidden': 'true' },
      ...TIMED_STATUSES.filter((st) => visibleStatuses.has(st) && (ms[st] || 0) > 0).map((st) => {
        const seg = el('span', { class: `ws-seg ws-seg-${st}` });
        seg.style.width = `${Math.max(1.5, (ms[st] / scale) * 100)}%`;
        return seg;
      }),
    );
  }

  function renderDayTab(): HTMLElement[] {
    if (options.link !== 'hub') return renderOfflineNote();

    const info = statsDaysInfo;
    const mode = info && selectedStatsDay ? daySourceMode(selectedStatsDay, info) : 'current-only';
    const currentSource = statsData?.source ?? (mode === 'legacy-only' ? 'legacy' : 'real');

    const daySelect = info
      ? el(
        'select',
        {
          class: 'ws-proj-select',
          'aria-label': 'Escolher dia para o resumo Meu dia',
          onchange: (e: Event) => {
            selectedStatsDay = (e.target as HTMLSelectElement).value;
            selectedStatsSource = undefined;
            void loadStatsDay();
          },
        },
        ...info.days.map((d) => {
          const m = daySourceMode(d, info);
          const suffix = m === 'legacy-only' ? ' (2.x)' : m === 'both' ? ' (3.x + 2.x)' : '';
          return el('option', { value: d, selected: d === selectedStatsDay }, `${formatDayLabel(d, info.today)}${suffix}`);
        }),
      )
      : null;

    const sourceSwitch = mode === 'both'
      ? el(
        'div',
        { class: 'ws-filters', role: 'group', 'aria-label': 'Escolher perfil do dia (sem somar)' },
        el(
          'button',
          {
            type: 'button',
            class: 'ws-pill',
            'aria-pressed': String(currentSource === 'real'),
            onclick: () => {
              selectedStatsSource = 'real';
              void loadStatsDay();
            },
          },
          '3.x (atual)',
        ),
        el(
          'button',
          {
            type: 'button',
            class: 'ws-pill',
            'aria-pressed': String(currentSource === 'legacy'),
            onclick: () => {
              selectedStatsSource = 'legacy';
              void loadStatsDay();
            },
          },
          '2.x (anterior)',
        ),
      )
      : mode === 'legacy-only'
        ? el('span', { class: 'ws-tag ws-tag-long_shell' }, 'Dados da 2.x')
        : null;

    const headerRow = el(
      'div',
      { class: 'ws-hist-controls' },
      daySelect,
      sourceSwitch,
      el(
        'button',
        {
          type: 'button',
          class: 'ws-action',
          disabled: statsLoading,
          onclick: () => void loadStatsDay(),
        },
        'Atualizar',
      ),
      selectedStatsDay
        ? el(
          'button',
          {
            type: 'button',
            class: 'ws-action ws-primary',
            onclick: () => {
              selectedReplayDay = selectedStatsDay;
              selectedReplaySource = selectedStatsSource;
              activeTab = 'replay';
              render();
              if (!timelineDaysInfo) void loadTimelineDays();
            },
          },
          'Ver Replay',
        )
        : null,
    );

    const nodes: HTMLElement[] = [headerRow];

    if (statsError) {
      nodes.push(el('p', { class: 'ws-set-badge ws-tone-warn', role: 'alert' }, statsError));
      return nodes;
    }
    if (statsLoading && !statsData) {
      nodes.push(el('p', { class: 'ws-empty' }, 'Carregando resumo do dia…'));
      return nodes;
    }
    if (!statsData) {
      nodes.push(el('p', { class: 'ws-empty' }, 'Nenhum dado carregado ainda.'));
      return nodes;
    }

    const { stats, warnings } = statsData;
    if (warnings?.length) {
      nodes.push(el('p', { class: 'ws-set-badge ws-tone-warn' }, `Avisos: ${warnings.join(' · ')}`));
    }

    if (!hasDayData(stats)) {
      nodes.push(
        el(
          'p',
          { class: 'ws-empty' },
          'Ainda não há tempo ou atividade registrada para este dia enquanto a central esteve ligada.',
        ),
      );
      return nodes;
    }

    const t = stats.totals;
    const costLabel = formatCostUsd(t.counts.costUSD);
    const hasTokens = t.counts.tokensIn > 0 || t.counts.tokensOut > 0;

    // 4 cartões de destaque (gargalo humano primeiro)
    nodes.push(
      el(
        'div',
        { class: 'ws-kpi-grid' },
        el(
          'article',
          { class: 'ws-kpi ws-kpi-warn' },
          el('span', { class: 'ws-kpi-label' }, 'Esperando você (gargalo)'),
          el('strong', { class: 'ws-kpi-val' }, formatDuration(t.waitWallMs)),
          el('span', { class: 'ws-kpi-sub' }, `${t.waits} espera(s) · maior ${formatDuration(t.longestWaitMs)}`),
        ),
        el(
          'article',
          { class: 'ws-kpi ws-kpi-work' },
          el('span', { class: 'ws-kpi-label' }, 'Tempo trabalhando'),
          el('strong', { class: 'ws-kpi-val' }, formatDuration(t.ms.working)),
          el('span', { class: 'ws-kpi-sub' }, `${t.counts.tasksDone} concluída(s) · cmd ${formatDuration(t.ms.shell)}`),
        ),
        el(
          'article',
          { class: 'ws-kpi' },
          el('span', { class: 'ws-kpi-label' }, 'Atividade observada'),
          el('strong', { class: 'ws-kpi-val' }, `${t.counts.prompts} pedidos`),
          el(
            'span',
            { class: 'ws-kpi-sub' },
            `${t.counts.toolCalls} ferramentas · ${t.sessions} sessões${t.subagents ? ` · ${t.subagents} sub` : ''}`,
          ),
        ),
        el(
          'article',
          { class: 'ws-kpi' },
          el('span', { class: 'ws-kpi-label' }, 'Consumo parcial'),
          el('strong', { class: 'ws-kpi-val' }, costLabel ?? (hasTokens ? `${formatTokens(t.counts.tokensIn + t.counts.tokensOut)} tok` : 'Sem leitura')),
          el(
            'span',
            { class: 'ws-kpi-sub' },
            hasTokens
              ? `Entr. ${formatTokens(t.counts.tokensIn)} · Saída ${formatTokens(t.counts.tokensOut)}${costLabel ? '' : ' · custo não informado'}`
              : 'Custo e tokens apenas quando informados',
          ),
        ),
      ),
    );

    // Legenda interativa de status
    nodes.push(
      el(
        'div',
        { class: 'ws-legend', role: 'group', 'aria-label': 'Filtrar status nos gráficos' },
        ...TIMED_STATUSES.map((st) =>
          el(
            'button',
            {
              type: 'button',
              class: `ws-pill ws-leg-${st}`,
              'aria-pressed': String(visibleStatuses.has(st)),
              onclick: () => {
                if (visibleStatuses.has(st) && visibleStatuses.size > 1) visibleStatuses.delete(st);
                else visibleStatuses.add(st);
                render();
              },
            },
            el('i', { class: `ws-leg-dot ws-seg-${st}`, 'aria-hidden': 'true' }),
            `${STATUS_LABELS[st]} (${formatDuration(t.ms[st])})`,
          ),
        ),
      ),
    );

    // Gráfico por hora (00h–23h)
    const { bars } = buildHourBars(stats.hours, visibleStatuses);
    nodes.push(
      el(
        'section',
        { class: 'ws-set-sec' },
        el('h3', {}, 'Por hora do dia'),
        el(
          'div',
          { class: 'ws-hour-chart', role: 'img', 'aria-label': 'Distribuição de tempo dos agentes por hora do dia' },
          ...bars.map((b) =>
            el(
              'div',
              {
                class: 'ws-hour-col',
                title: `${b.label}: ${formatDuration(b.totalMs)}`,
              },
              el(
                'div',
                { class: 'ws-hour-stack' },
                ...b.segments.map((seg) => {
                  const s = el('span', { class: `ws-seg ws-seg-${seg.status}` });
                  s.style.height = `${Math.max(2, seg.pct)}%`;
                  return s;
                }),
              ),
              el('span', { class: 'ws-hour-lbl' }, b.hour % 3 === 0 ? b.label : ''),
            ),
          ),
        ),
        el(
          'details',
          { class: 'ws-details' },
          el('summary', {}, 'Ver tabela por hora'),
          el(
            'table',
            { class: 'ws-table' },
            el(
              'thead',
              {},
              el('tr', {}, el('th', {}, 'Hora'), el('th', {}, 'Esperando'), el('th', {}, 'Trabalhando'), el('th', {}, 'Comando'), el('th', {}, 'Livre')),
            ),
            el(
              'tbody',
              {},
              ...stats.hours.map((h) =>
                el(
                  'tr',
                  {},
                  el('td', {}, `${String(h.hour).padStart(2, '0')}h`),
                  el('td', {}, formatDuration(h.ms.waiting)),
                  el('td', {}, formatDuration(h.ms.working)),
                  el('td', {}, formatDuration(h.ms.shell)),
                  el('td', {}, formatDuration(h.ms.idle)),
                ),
              ),
            ),
          ),
        ),
      ),
    );

    // Por projeto
    if (stats.rooms.length) {
      const maxRoomMs = Math.max(1, ...stats.rooms.map((r) => sumVisibleMs(r.ms, visibleStatuses)));
      nodes.push(
        el(
          'section',
          { class: 'ws-set-sec' },
          el('h3', {}, 'Por projeto'),
          el(
            'ul',
            { class: 'ws-stat-list' },
            ...stats.rooms.map((r) =>
              el(
                'li',
                { class: 'ws-stat-row' },
                el(
                  'div',
                  { class: 'ws-stat-head' },
                  el('strong', {}, r.name),
                  el('span', { class: 'ws-time' }, `Esp. ${formatDuration(r.ms.waiting)} · Trab. ${formatDuration(r.ms.working)}`),
                ),
                renderStackedBar(r.ms, maxRoomMs),
                el(
                  'div',
                  { class: 'ws-item-meta' },
                  `${r.sessions} sessões · ${r.counts.prompts} pedidos · ${r.counts.tasksDone} concluídas`,
                ),
              ),
            ),
          ),
        ),
      );
    }

    // Por conta
    if (stats.accounts.length) {
      const maxAccMs = Math.max(1, ...stats.accounts.map((a) => sumVisibleMs(a.ms, visibleStatuses)));
      nodes.push(
        el(
          'section',
          { class: 'ws-set-sec' },
          el('h3', {}, 'Por conta'),
          el(
            'ul',
            { class: 'ws-stat-list' },
            ...stats.accounts.map((a) => {
              const accCost = formatCostUsd(a.counts.costUSD);
              const tok = a.counts.tokensIn + a.counts.tokensOut;
              return el(
                'li',
                { class: 'ws-stat-row' },
                el(
                  'div',
                  { class: 'ws-stat-head' },
                  el('strong', {}, a.name),
                  el('span', { class: 'ws-time' }, `Trab. ${formatDuration(a.ms.working)} · Esp. ${formatDuration(a.ms.waiting)}`),
                ),
                renderStackedBar(a.ms, maxAccMs),
                el(
                  'div',
                  { class: 'ws-item-meta' },
                  `${a.sessions} sessões · ${a.counts.prompts} pedidos${tok > 0 ? ` · ${formatTokens(tok)} tok` : ''}${accCost ? ` · ${accCost}` : ''}`,
                ),
              );
            }),
          ),
        ),
      );
    }

    // Maiores esperas
    if (stats.waits.length) {
      nodes.push(
        el(
          'section',
          { class: 'ws-set-sec' },
          el('h3', {}, 'Maiores esperas por você'),
          el(
            'ul',
            { class: 'ws-tool-list' },
            ...stats.waits.map((w) =>
              el(
                'li',
                { class: 'ws-tool-row' },
                el('strong', {}, `${w.roomName} · ${formatDuration(w.ms)}`),
                el(
                  'span',
                  { class: 'ws-tool-meta' },
                  `${formatClockShort(w.start)}–${w.ongoing ? 'agora' : formatClockShort(w.end)}${w.reason ? ` · ${w.reason}` : ''}`,
                ),
              ),
            ),
          ),
        ),
      );
    }

    nodes.push(
      el(
        'p',
        { class: 'ws-hist-note' },
        'Consumo parcial: soma apenas variações observadas enquanto a central estava ligada (tempo de agentes soma todos em paralelo). Custo só aparece quando o provedor informa (ex.: OMP); ausência de valor não significa gratuidade. Perfis 3.x e 2.x nunca são somados.',
      ),
    );
    return nodes;
  }

  function renderReplayTab(): HTMLElement[] {
    if (options.link !== 'hub') return renderOfflineNote();
    const info = timelineDaysInfo;
    const mode = info && selectedReplayDay ? daySourceMode(selectedReplayDay, info) : 'current-only';
    const chosenSource = selectedReplaySource ?? (mode === 'legacy-only' ? 'legacy' : 'real');

    return [
      el(
        'section',
        { class: 'ws-set-sec' },
        el('h3', {}, 'Replay do escritório (últimos 7 dias)'),
        el(
          'p',
          { class: 'ws-set-hint' },
          'Reproduz na cena 3D os movimentos gravados do dia em 60×, 180× ou 600×, pausando os agentes ao vivo enquanto o replay estiver aberto. Você volta ao vivo em um clique ou com Esc.',
        ),
        info
          ? el(
            'div',
            { class: 'ws-hist-controls' },
            el(
              'select',
              {
                class: 'ws-proj-select',
                'aria-label': 'Escolher dia para o replay',
                onchange: (e: Event) => {
                  selectedReplayDay = (e.target as HTMLSelectElement).value;
                  selectedReplaySource = undefined;
                  render();
                },
              },
              ...info.days.map((d) => {
                const m = daySourceMode(d, info);
                const suffix = m === 'legacy-only' ? ' (2.x)' : m === 'both' ? ' (3.x + 2.x)' : '';
                return el('option', { value: d, selected: d === selectedReplayDay }, `${formatDayLabel(d, info.today)}${suffix}`);
              }),
            ),
            mode === 'both'
              ? el(
                'div',
                { class: 'ws-filters', role: 'group', 'aria-label': 'Origem do replay' },
                el(
                  'button',
                  {
                    type: 'button',
                    class: 'ws-pill',
                    'aria-pressed': String(chosenSource === 'real'),
                    onclick: () => {
                      selectedReplaySource = 'real';
                      render();
                    },
                  },
                  '3.x (atual)',
                ),
                el(
                  'button',
                  {
                    type: 'button',
                    class: 'ws-pill',
                    'aria-pressed': String(chosenSource === 'legacy'),
                    onclick: () => {
                      selectedReplaySource = 'legacy';
                      render();
                    },
                  },
                  '2.x (anterior)',
                ),
              )
              : mode === 'legacy-only'
                ? el('span', { class: 'ws-tag ws-tag-long_shell' }, 'Gravação da 2.x')
                : null,
          )
          : el('p', { class: 'ws-set-hint' }, replayLoading ? 'Consultando dias gravados…' : 'Carregando dias gravados…'),
        el(
          'div',
          { class: 'ws-set-row' },
          el('span', { class: 'ws-set-hint' }, 'Velocidade inicial:'),
          ...REPLAY_SPEEDS.map((sp) =>
            el(
              'button',
              {
                type: 'button',
                class: 'ws-pill',
                'aria-pressed': String(replaySpeed === sp),
                onclick: () => {
                  replaySpeed = sp;
                  render();
                },
              },
              `${sp}×`,
            ),
          ),
        ),
        replayError ? el('p', { class: 'ws-set-badge ws-tone-warn', role: 'alert' }, replayError) : null,
        el(
          'div',
          { class: 'ws-set-row' },
          el(
            'button',
            {
              type: 'button',
              class: 'ws-action ws-primary',
              disabled: replayLoading || !selectedReplayDay,
              onclick: () => void startReplay(selectedReplayDay, selectedReplaySource),
            },
            replayLoading
              ? replayLoadCount > 0
                ? `Carregando quadros (${replayLoadCount})…`
                : 'Carregando replay…'
              : 'Iniciar replay na cena 3D',
          ),
          replayActive
            ? el(
              'button',
              {
                type: 'button',
                class: 'ws-action',
                onclick: () => {
                  stopReplay();
                  render();
                },
              },
              'Encerrar replay ativo',
            )
            : null,
        ),
      ),
    ];
  }

  function renderTabs(): void {
    tabsRow.replaceChildren(
      ...HISTORY_TABS.map((t) =>
        el(
          'button',
          {
            type: 'button',
            role: 'tab',
            class: 'ws-tab',
            'aria-selected': String(activeTab === t.key),
            onclick: () => {
              activeTab = t.key;
              if (t.key === 'sessions' && !sessions.length && !sessionsLoading) void loadSessions(true);
              if (t.key === 'day') {
                if (!statsDaysInfo && !statsLoading) void loadStatsDaysAndCurrent();
                else scheduleStatsRefresh();
              } else {
                clearStatsRefresh();
              }
              if (t.key === 'replay' && !timelineDaysInfo && !replayLoading) void loadTimelineDays();
              render();
            },
          },
          t.label,
        ),
      ),
    );
  }

  function render(): void {
    if (!openState) return;
    renderTabs();
    const nodes =
      activeTab === 'sessions'
        ? renderSessionsTab()
        : activeTab === 'day'
          ? renderDayTab()
          : renderReplayTab();
    body.replaceChildren(...nodes);
  }

  const api: HistoryUi = {
    el: card,
    isOpen: () => openState,
    isReplaying: () => replayActive,
    stopReplay,
    open(tab) {
      if (!openState) opener = document.activeElement as HTMLElement | null;
      if (tab) activeTab = tab;
      openState = true;
      card.hidden = false;
      render();
      if (activeTab === 'sessions' && !sessions.length && !sessionsLoading) void loadSessions(true);
      if (activeTab === 'day') {
        if (!statsDaysInfo && !statsLoading) void loadStatsDaysAndCurrent();
        else scheduleStatsRefresh();
      }
      if (activeTab === 'replay' && !timelineDaysInfo && !replayLoading) void loadTimelineDays();
      card.querySelector<HTMLElement>('.ws-x')?.focus();
    },
    close(refocus = true) {
      if (!openState) return;
      openState = false;
      card.hidden = true;
      clearStatsRefresh();
      options.onClose?.();
      if (refocus && opener?.isConnected) opener.focus();
    },
  };

  return api;
}
