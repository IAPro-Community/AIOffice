import './app/shell.css';
import { mountAbout } from './app/about.ts';
import { mountAgentPanel, type AgentPanel } from './agents/panel.ts';
import { openBuilding, spotLabel, type Building } from './app/building-controller.ts';
import { mountBuildingUi, type BuildingUi } from './app/building-ui.ts';
import { REASON_WORDS, directoryLines, placeLabel, projectOf, roomTags, spotKey, spots } from './app/building.ts';
import { createAgentsSource } from './app/agents-source.ts';
import { connectApi } from './app/api.ts';
import { characterOf, dress, type DressedAgent } from './app/characters.ts';
import { mountCharactersUi, type CharactersUi } from './app/characters-ui.ts';
import type { AgentsSource, EditorAgent, EditorHandle, EditorOptions, MountEditor, ReplayInfo } from './app/contracts.ts';
import { mountFallbackEditor } from './app/fallback-editor.ts';
import { mountQuotasUi, type QuotasUi } from './app/quotas-ui.ts';
import { createQuotasSource } from './app/quotas.ts';
import { createOriginalChannel } from './app/original-channel.ts';
import { createReplayAgentsSource, isReplayAgentId } from './app/replay-source.ts';
import { withSceneTalk } from './app/scene-talk.ts';
import { desktopBridge } from './app/desktop.ts';
import { openOfficeSession, type OfficeSession } from './app/session.ts';
import { mountWorkspaceUi } from './app/workspace-ui.ts';
import { createRemoteClient } from './remote/client.ts';
import { mountRemoteUi } from './remote/ui.ts';
import { browserStore, Wallets } from './social/wallet.ts';
import { createTerminalClient } from './terminal/client.ts';
import { mountTerminalDock, type TerminalDock } from './terminal/dock.ts';

// O editor 3D mora em ./editor (dono: AiOffice 3D). Se o arquivo ainda não existe, a tela reserva entra no lugar.
const editors = import.meta.glob<{ mountEditor: MountEditor }>('./editor/index.ts');

function conflictBanner(session: OfficeSession): void {
  let banner: HTMLElement | null = null;
  const button = (label: string, choice: 'reload' | 'overwrite'): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', () => void session.resolveConflict(choice));
    return b;
  };
  session.subscribe(() => {
    if (session.state() !== 'conflict') {
      banner?.remove();
      banner = null;
      return;
    }
    if (!banner) {
      banner = document.createElement('div');
      banner.className = 'shell-banner';
      banner.setAttribute('role', 'alert');
      banner.append(document.createElement('p'), button('Carregar a versão gravada', 'reload'), button('Manter a minha', 'overwrite'));
      document.body.append(banner);
    }
    (banner.firstElementChild as HTMLElement).textContent = `${session.detail() ?? 'Este escritório foi alterado em outra janela.'} Qual versão fica?`;
  });
}

/** A mesma lista da central, com o nome e a aparência que o usuário deu a cada agente. */
function withCharacters(raw: AgentsSource, tower: Building): Omit<AgentsSource, 'list'> & { list(): DressedAgent[] } {
  let from: unknown, by: unknown, list: DressedAgent[] = [];
  const read = (): DressedAgent[] => {
    const agents = raw.list(), characters = tower.doc().characters;
    if (agents !== from || characters !== by) { from = agents; by = characters; list = dress(agents, characters); }
    return list;
  };
  const listeners = new Set<() => void>();
  let told = tower.doc().characters;
  const tell = (): void => { told = tower.doc().characters; for (const fn of listeners) fn(); };
  raw.subscribe(tell);
  tower.subscribe(() => { if (tower.doc().characters !== told) tell(); });
  return { ...raw, list: read, subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); } };
}

async function boot(): Promise<void> {
  const root = document.getElementById('app') as HTMLElement;
  const bootEl = document.getElementById('boot') as HTMLElement;

  const api = await connectApi();
  const session = await openOfficeSession(api);
  const raw = createAgentsSource(api);
  const replay = createReplayAgentsSource(raw);
  const wallets = new Wallets(browserStore());

  let panel: AgentPanel | null = null;
  let building: Building | null = null;
  let map: BuildingUi | null = null;
  let quotasUi: QuotasUi | null = null;
  let people: CharactersUi | null = null;
  const options: EditorOptions = {
    initialDoc: session.initialDoc,
    onDocChange: (doc) => {
      session.onDocChange(doc);
      building?.onFloorDoc(doc);
    },
    onAgentPick: (id) => panel?.open(id),
    onLiftPick: () => map?.open(),
    onQuotaPick: () => quotasUi?.open(),
    onCharacters: () => people?.open(),
    coins: (id) => wallets.coins(id),
    onMatch: (winner, loser, bet, what) => { const paid = wallets.match(winner, loser, bet, Date.now(), what); people?.refresh(); return paid; },
  };

  let editor: EditorHandle;
  const load = editors['./editor/index.ts'] as (() => Promise<{ mountEditor: MountEditor }>) | undefined;
  try {
    if (!load) throw new Error('editor ausente');
    editor = await (await load()).mountEditor(root, options);
  } catch (err) {
    console.error('[office] o editor 3D não abriu', err);
    editor = mountFallbackEditor(root, options, load
      ? 'Este navegador está sem aceleração de vídeo (WebGL), ou o editor encontrou um erro. A lista de agentes continua funcionando.'
      : 'O editor 3D ainda não foi instalado nesta versão. A lista de agentes já funciona.');
  }

  session.attach(editor);
  conflictBanner(session);
  const tower = building = await openBuilding(api, session, editor);
  const here = editor;
  // Em janela estreita os botões de fora rolam de lado, em vez de empurrar o menu para fora da tela.
  editor.topSlot.classList.add('shell-slot');
  const source = withCharacters(replay, tower);

  // Terminal interativo: só existe com a central ligada. Desligado, o botão explica como ligar.
  const terminal: TerminalDock | null = api.link === 'hub'
    ? mountTerminalDock({ client: createTerminalClient(), slot: editor.topSlot, desktop: desktopBridge(), agentName: (id) => replay.liveList().find((a) => a.id === id)?.name })
    : null;

  // Canal da sessão original (D16, C07, C08): só com central ligada e fora do replay.
  const original = api.link === 'hub'
    ? createOriginalChannel({ enabled: true, isReplaying: () => replay.isReplaying() })
    : undefined;

  panel = mountAgentPanel({
    // Cada ordem enviada pelo painel também vira balão sobre o boneco.
    source: withSceneTalk(source, (id, talk) => here.setTalk?.(id, talk)),
    slot: editor.topSlot,
    onFocus: (id) => { here.focusAgent(id); people?.focus(id); },
    // `custom:…` é um personagem montado aqui: o retrato sai das peças dele.
    portrait: editor.portrait ? (seed: number, character?: string) => {
      const mine = character?.startsWith('custom:') ? tower.doc().characters?.find((c) => `custom:${c.id}` === character) : undefined;
      return here.portrait?.(seed, mine ? undefined : character, mine?.parts) ?? null;
    } : undefined,
    terminal: terminal
      ? {
          enabled: () => !replay.isReplaying() && terminal.enabled(),
          takeover: (id, name) => { if (!replay.isReplaying() && !isReplayAgentId(id)) terminal.takeover(id, name); },
          subscribe: (fn) => terminal.subscribe(fn),
        }
      : undefined,
    original,
    social: {
      wallet: (id) => (isReplayAgentId(id) ? undefined : wallets.get(id)),
      openCharacter: (id) => { if (!replay.isReplaying() && !isReplayAgentId(id)) people?.open(id); },
    },
    place: {
      of(agentId) {
        const at = tower.placements().get(agentId);
        if (!at || spots(tower.doc()).length < 2) return null;
        return { label: placeLabel(tower.doc(), at), why: REASON_WORDS[at.why], pinned: at.why === 'pin', here: at.floorId === tower.floorId() };
      },
      goTo(agentId) {
        const at = tower.placements().get(agentId);
        if (at) void tower.goTo(at).then((ok) => ok && here.focusAgent(agentId));
      },
      choices: () => (replay.isReplaying() ? [] : spots(tower.doc()).map((s) => ({ key: spotKey(s), label: spotLabel(s) }))),
      pin(agentId, key) {
        if (replay.isReplaying() || isReplayAgentId(agentId)) return;
        const spot = key === null ? null : spots(tower.doc()).find((s) => spotKey(s) === key);
        if (spot !== undefined) tower.pin(agentId, spot && (spot.roomId ? { floorId: spot.floorId, roomId: spot.roomId } : { floorId: spot.floorId }));
      },
      subscribe: (listener) => tower.subscribe(listener),
    },
  });
  const showAgent = (id: string): void => {
    const at = tower.placements().get(id);
    if (at && at.floorId !== tower.floorId()) void tower.goTo(at).then((ok) => ok && here.focusAgent(id)); else here.focusAgent(id);
  };
  people = mountCharactersUi({
    agents: () => source.list(),
    subscribe: (listener) => source.subscribe(listener),
    portrait: (a) => here.portrait?.(a.appearanceSeed, undefined, a.parts) ?? null,
    wallet: (id) => wallets.get(id),
    custom: (id) => !!characterOf(tower.doc().characters, id),
    save: (id, draft) => tower.setCharacter(id, draft),
    show: showAgent,
    talk: (id) => panel?.open(id),
  });
  map = mountBuildingUi(tower, editor.topSlot, editor.navSlot);

  // Cotas das IAs: botão na barra de cima, painel com os detalhes e as peças de parede do editor.
  const quotas = createQuotasSource(api);
  quotasUi = mountQuotasUi({
    source: quotas,
    slot: editor.topSlot,
    link: api.link,
    agents: () => replay.liveList(),
    subscribeAgents: (fn) => raw.subscribe(fn),
    onOpenAgent: (id) => panel?.open(id),
    onWall: (accounts, now) => here.setQuotas?.(accounts, now),
  });

  // Acesso pelo celular: só existe com a central ligada. Vem desligado e nada abre sem pedido de quem está aqui.
  const phone = api.link === 'hub'
    ? mountRemoteUi({ client: createRemoteClient(), slot: editor.topSlot, desktop: desktopBridge(), agentName: (id) => replay.liveList().find((a) => a.id === id)?.name })
    : null;

  // Bloco "Sobre": versão em uso e, no aplicativo, a situação da atualização com o botão de verificar.
  // O botão da barra também avisa quando há versão nova. No navegador ele mostra só a versão.
  mountAbout({ slot: editor.topSlot, link: api.link, hubVersion: api.hubVersion });

  // Operação diária da tela: fila de atenção, central por projeto, Histórico/Meu dia/Replay, Configurações, Atividade ao vivo, avisos e Ajuda (?).
  let replayAgents: EditorAgent[] | null = null;
  let replayHow: ReplayInfo | undefined;
  mountWorkspaceUi({
    source,
    liveAgents: () => replay.liveList(),
    liveStale: () => replay.liveStale(),
    quotas: () => quotas.accounts(),
    quotasNow: () => quotas.now(),
    slot: editor.topSlot,
    link: api.link,
    hubVersion: api.hubVersion,
    desktop: desktopBridge(),
    floorRooms: () => tower.doc().floors.find((f) => f.officeId === tower.floorId())?.rooms ?? [],
    onOpenAgent: (id) => panel?.open(id),
    onFocusAgent: (id) => here.focusAgent(id),
    onOpenSearch: () => panel?.openSearch(),
    onOpenCharacters: () => people?.open(),
    onOpenPhone: phone ? () => phone.open() : undefined,
    renderSceneSettings: here.renderSettings,
    onReplayFrame: (frame) => {
      if (frame) {
        replay.pushReplay(frame);
        tower.setReplayAgents(replay.list());
      } else {
        replay.stopReplay();
        tower.setReplayAgents(null);
      }
    },
    onReplayAgents: (agents, how) => {
      replayAgents = agents;
      replayHow = agents !== null ? how : undefined;
      if (agents !== null) here.setAgents(agents, replayHow);
      else {
        everyone();
        pushAgents();
      }
    },
  });

  // Cada andar só recebe os agentes que estão nele, já com a sala de cada um.
  let tagsKey = '';
  let projectsKey = '';
  let directoryKey = '';
  const pushAgents = (): void => {
    const floorId = tower.floorId(), at = tower.placements();
    if (replayAgents !== null) {
      here.setAgents(replayAgents, replayHow);
    } else {
      here.setAgents(source.list().filter((a) => a.status !== 'offline' && (at.get(a.id)?.floorId ?? floorId) === floorId).map((a): EditorAgent => ({
        id: a.id, name: a.name, seed: a.appearanceSeed, parts: a.parts, status: a.status, activity: a.activity, since: a.statusSince, projectId: projectOf(a) || undefined, projectName: a.projectName, demo: a.demo,
        roomId: at.get(a.id)?.roomId, fixed: at.get(a.id)?.why === 'pin' && !!at.get(a.id)?.roomId, parentId: a.parentId, activityKind: a.activityKind, lastCommand: a.lastCommand, githubEvent: a.githubEvent,
      })));
    }
    const tags = roomTags(tower.doc(), floorId, tower.stats()), nextTags = JSON.stringify([floorId, tags]);
    if (nextTags !== tagsKey) {
      tagsKey = nextTags;
      here.setRoomTags?.(tags);
    }
    const lines = directoryLines(tower.doc(), floorId, tower.stats()), nextLines = JSON.stringify(lines);
    if (nextLines !== directoryKey) {
      directoryKey = nextLines;
      here.setDirectory?.(lines);
    }
    const projects = tower.projects(), nextProjects = JSON.stringify(projects);
    if (nextProjects !== projectsKey) {
      projectsKey = nextProjects;
      here.setProjects?.(projects);
    }
  };
  tower.subscribe(pushAgents);
  const everyone = (): void => {
    // Pedido terminado vira moeda; durante o replay não mistura moedas nem sons com o estado ao vivo.
    if (replay.isReplaying()) return;
    const paid = wallets.sync(source.list(), Date.now());
    tower.setAgents(raw.list()); here.setEveryone?.(source.list());
    for (const p of paid) here.showCoins?.(p.id, p.paid);
    if (paid.length) people?.refresh();
  };
  source.subscribe(everyone);
  everyone();
  bootEl.hidden = true;
}

boot().catch((err: unknown) => {
  console.error('[office] falha ao abrir', err);
  const bootEl = document.getElementById('boot');
  if (bootEl) bootEl.textContent = 'Não consegui abrir o escritório. Recarregue a página; se continuar, veja o console.';
});
