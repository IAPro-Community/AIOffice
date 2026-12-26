import './app/shell.css';
import { mountAbout } from './app/about.ts';
import { mountAgentPanel, type AgentPanel } from './agents/panel.ts';
import { openBuilding, spotLabel, type Building } from './app/building-controller.ts';
import { mountBuildingUi, type BuildingUi } from './app/building-ui.ts';
import { REASON_WORDS, directoryLines, placeLabel, projectOf, roomTags, spotKey, spots } from './app/building.ts';
import { createAgentsSource } from './app/agents-source.ts';
import { connectApi } from './app/api.ts';
import type { EditorAgent, EditorHandle, EditorOptions, MountEditor } from './app/contracts.ts';
import { mountFallbackEditor } from './app/fallback-editor.ts';
import { mountQuotasUi, type QuotasUi } from './app/quotas-ui.ts';
import { createQuotasSource } from './app/quotas.ts';
import { withSceneTalk } from './app/scene-talk.ts';
import { desktopBridge } from './app/desktop.ts';
import { openOfficeSession, type OfficeSession } from './app/session.ts';
import { mountWorkspaceUi } from './app/workspace-ui.ts';
import { createRemoteClient } from './remote/client.ts';
import { mountRemoteUi } from './remote/ui.ts';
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

async function boot(): Promise<void> {
  const root = document.getElementById('app') as HTMLElement;
  const bootEl = document.getElementById('boot') as HTMLElement;

  const api = await connectApi();
  const session = await openOfficeSession(api);
  const source = createAgentsSource(api);

  let panel: AgentPanel | null = null;
  let building: Building | null = null;
  let map: BuildingUi | null = null;
  let quotasUi: QuotasUi | null = null;
  const options: EditorOptions = {
    initialDoc: session.initialDoc,
    onDocChange: (doc) => {
      session.onDocChange(doc);
      building?.onFloorDoc(doc);
    },
    onAgentPick: (id) => panel?.open(id),
    onLiftPick: () => map?.open(),
    onQuotaPick: () => quotasUi?.open(),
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

  // Terminal interativo: só existe com a central ligada. Desligado, o botão explica como ligar.
  const terminal: TerminalDock | null = api.link === 'hub'
    ? mountTerminalDock({ client: createTerminalClient(), slot: editor.topSlot, desktop: desktopBridge(), agentName: (id) => source.list().find((a) => a.id === id)?.name })
    : null;

  panel = mountAgentPanel({
    // Cada ordem enviada pelo painel também vira balão sobre o boneco.
    source: withSceneTalk(source, (id, talk) => here.setTalk?.(id, talk)),
    slot: editor.topSlot,
    onFocus: (id) => here.focusAgent(id),
    portrait: editor.portrait ? (seed: number, character?: string) => here.portrait?.(seed, character) ?? null : undefined,
    terminal: terminal ?? undefined,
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
      choices: () => spots(tower.doc()).map((s) => ({ key: spotKey(s), label: spotLabel(s) })),
      pin(agentId, key) {
        const spot = key === null ? null : spots(tower.doc()).find((s) => spotKey(s) === key);
        if (spot !== undefined) tower.pin(agentId, spot && (spot.roomId ? { floorId: spot.floorId, roomId: spot.roomId } : { floorId: spot.floorId }));
      },
      subscribe: (listener) => tower.subscribe(listener),
    },
  });
  map = mountBuildingUi(tower, editor.topSlot, editor.navSlot);

  // Cotas das IAs: botão na barra de cima, painel com os detalhes e as peças de parede do editor.
  const quotas = createQuotasSource(api);
  quotasUi = mountQuotasUi({ source: quotas, slot: editor.topSlot, link: api.link, agents: () => source.list(),
    onWall: (accounts, now) => here.setQuotas?.(accounts, now) });

  // Acesso pelo celular: só existe com a central ligada. Vem desligado e nada abre sem pedido de quem está aqui.
  if (api.link === 'hub') {
    mountRemoteUi({ client: createRemoteClient(), slot: editor.topSlot, desktop: desktopBridge(), agentName: (id) => source.list().find((a) => a.id === id)?.name });
  }

  // Bloco "Sobre": versão em uso e, no aplicativo, a situação da atualização com o botão de verificar.
  // O botão da barra também avisa quando há versão nova. No navegador ele mostra só a versão.
  mountAbout({ slot: editor.topSlot, link: api.link, hubVersion: api.hubVersion });

  // Operação diária da tela: fila de atenção, contadores no topo, Atividade ao vivo, avisos e Ajuda (?).
  mountWorkspaceUi({
    source,
    slot: editor.topSlot,
    link: api.link,
    onOpenAgent: (id) => panel?.open(id),
    onFocusAgent: (id) => here.focusAgent(id),
    onOpenSearch: () => panel?.openSearch(),
  });

  // Cada andar só recebe os agentes que estão nele, já com a sala de cada um.
  let tagsKey = '';
  let projectsKey = '';
  let directoryKey = '';
  const pushAgents = (): void => {
    const floorId = tower.floorId(), at = tower.placements();
    here.setAgents(source.list().filter((a) => a.status !== 'offline' && (at.get(a.id)?.floorId ?? floorId) === floorId).map((a): EditorAgent => ({
      id: a.id, name: a.name, seed: a.appearanceSeed, status: a.status, activity: a.activity, since: a.statusSince, projectId: projectOf(a) || undefined, projectName: a.projectName, demo: a.demo,
      roomId: at.get(a.id)?.roomId,
    })));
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
  source.subscribe(() => tower.setAgents(source.list()));
  tower.setAgents(source.list());
  bootEl.hidden = true;
}

boot().catch((err: unknown) => {
  console.error('[office] falha ao abrir', err);
  const bootEl = document.getElementById('boot');
  if (bootEl) bootEl.textContent = 'Não consegui abrir o escritório. Recarregue a página; se continuar, veja o console.';
});
