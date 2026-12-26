/**
 * Tela reserva: usada quando o editor 3D não abre (ex.: aparelho sem aceleração de vídeo).
 * Não edita nem grava nada; só mantém a lista de agentes e o painel funcionando.
 */
import type { EditorAgent, EditorHandle, EditorOptions, OfficeDoc, SaveState } from './contracts.ts';

const isDoc = (v: unknown): v is OfficeDoc => !!v && typeof v === 'object' && typeof (v as OfficeDoc).id === 'string' && typeof (v as OfficeDoc).name === 'string';

export function mountFallbackEditor(root: HTMLElement, options: EditorOptions, reason: string): EditorHandle {
  let doc: OfficeDoc = isDoc(options.initialDoc) ? options.initialDoc : { id: '', name: 'Escritório' };
  let focused: string | null = null;
  let agents: EditorAgent[] = [];
  const title = document.createElement('strong');
  const save = document.createElement('span');
  save.className = 'fb-save';
  const topSlot = document.createElement('div');
  const top = document.createElement('header');
  top.className = 'fb-top';
  top.append(title, save, topSlot);
  const list = document.createElement('div');
  list.className = 'fb-agents';
  const heading = document.createElement('h1');
  heading.textContent = 'O escritório 3D não abriu';
  const why = document.createElement('p');
  why.textContent = reason;
  const body = document.createElement('main');
  body.className = 'fb-body';
  body.append(heading, why, list);
  const wrap = document.createElement('div');
  wrap.className = 'fb';
  wrap.append(top, body);
  root.replaceChildren(wrap);

  const draw = (): void => {
    title.textContent = doc.name;
    list.replaceChildren(...agents.map((agent) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = agent.name;
      b.classList.toggle('fb-on', agent.id === focused);
      b.addEventListener('click', () => options.onAgentPick(agent.id));
      return b;
    }));
  };
  draw();

  return {
    getDoc: () => doc,
    replaceDoc(raw) {
      if (!isDoc(raw)) return false;
      doc = raw;
      draw();
      return true;
    },
    setAgents(next) {
      agents = next;
      draw();
    },
    focusAgent(id) {
      focused = id;
      draw();
    },
    setSaveState(_state: SaveState, detail?: string) {
      save.textContent = detail ?? '';
    },
    topSlot,
    dispose: () => root.replaceChildren(),
  };
}
