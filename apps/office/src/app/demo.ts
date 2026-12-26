/**
 * Agentes de demonstração, usados só quando a central está desligada.
 * Todos saem marcados com `demo: true` e sem nenhuma capacidade além de observar:
 * a tela nunca finge que mandou uma ordem de verdade.
 */
import type { AgentSnapshot, AgentStatus, Command, QuotasResponse, Receipt, TimelineEvent, TimelineResponse } from '@aioffice3/protocol';

interface DemoAgent {
  id: string;
  name: string;
  provider: string;
  projectId?: string;
  projectName?: string;
  cycle: { status: AgentStatus; activity?: string; waitingFor?: string }[];
  script: Pick<TimelineEvent, 'kind' | 'text' | 'tool' | 'file'>[];
}

const STEP_MS = 9000;

const DEMO: DemoAgent[] = [
  {
    id: 'demo_ana', name: 'Ana (demo)', provider: 'claude-code', projectId: 'demo_loja', projectName: 'Loja online',
    cycle: [
      { status: 'working', activity: 'Ajustando a página de pagamento' },
      { status: 'working', activity: 'Rodando os testes' },
      { status: 'waiting_user', waitingFor: 'Posso aplicar a mudança no banco de dados?' },
      { status: 'working', activity: 'Aplicando a mudança aprovada' },
    ],
    script: [
      { kind: 'message.user', text: 'Corrija o erro no pagamento com cartão.' },
      { kind: 'message.agent', text: 'Vou reproduzir o erro e olhar o formulário de pagamento.' },
      { kind: 'tool.call', tool: { name: 'Ler arquivo', summary: 'checkout/form.ts' } },
      { kind: 'file.change', file: { path: 'checkout/form.ts', added: 12, removed: 4 } },
      { kind: 'tool.call', tool: { name: 'Testes', summary: '18 passaram', ok: true, durationMs: 4200 } },
      { kind: 'approval.requested', text: 'Posso aplicar a mudança no banco de dados?' },
    ],
  },
  {
    id: 'demo_bruno', name: 'Bruno (demo)', provider: 'codex', projectId: 'demo_loja', projectName: 'Loja online',
    cycle: [{ status: 'working', activity: 'Revisando o carrinho de compras' }, { status: 'idle' }],
    script: [
      { kind: 'message.user', text: 'Revise o carrinho antes da entrega.' },
      { kind: 'message.agent', text: 'Encontrei dois pontos para melhorar. Começo pelo cálculo do frete.' },
      { kind: 'file.change', file: { path: 'cart/shipping.ts', added: 5, removed: 9 } },
    ],
  },
  {
    id: 'demo_clara', name: 'Clara (demo)', provider: 'claude-code', projectId: 'demo_site', projectName: 'Site institucional',
    cycle: [{ status: 'working', activity: 'Escrevendo a página Sobre' }, { status: 'working', activity: 'Ajustando imagens' }, { status: 'done' }],
    script: [
      { kind: 'message.user', text: 'Monte a página Sobre com o texto novo.' },
      { kind: 'tool.call', tool: { name: 'Editar', summary: 'pages/sobre.html' } },
      { kind: 'message.agent', text: 'Página pronta. Falta só você conferir as fotos.' },
    ],
  },
  {
    id: 'demo_davi', name: 'Davi (demo)', provider: 'openbot',
    cycle: [{ status: 'idle' }, { status: 'working', activity: 'Organizando a lista de tarefas' }],
    script: [{ kind: 'message.agent', text: 'Sem pedidos no momento.' }],
  },
  {
    id: 'demo_eva', name: 'Eva (demo)', provider: 'codex', projectId: 'demo_site', projectName: 'Site institucional',
    cycle: [{ status: 'shell', activity: 'Instalando dependências' }, { status: 'working', activity: 'Publicando a prévia' }],
    script: [
      { kind: 'terminal', text: '$ npm install\nadicionados 212 pacotes em 8s' },
      { kind: 'message.agent', text: 'Dependências instaladas. Vou gerar a prévia.' },
    ],
  },
];

const startedAt = Date.now();
const tick = (): number => Math.floor((Date.now() - startedAt) / STEP_MS);

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Quantos eventos do roteiro já "aconteceram" para este agente. */
function seqNow(agent: DemoAgent): number {
  return Math.min(agent.script.length, 1 + tick());
}

export function demoAgents(): { agents: AgentSnapshot[]; version: number } {
  const t = tick();
  const agents = DEMO.map((agent, i): AgentSnapshot => {
    const step = agent.cycle[(t + i) % agent.cycle.length] ?? { status: 'idle' as const };
    return {
      id: agent.id,
      key: { provider: agent.provider, account: 'demo', agent: agent.id, session: 'demo' },
      name: agent.name,
      provider: agent.provider,
      projectId: agent.projectId,
      projectName: agent.projectName,
      status: step.status,
      statusSince: startedAt + t * STEP_MS,
      activity: step.activity,
      waitingFor: step.waitingFor,
      capabilities: ['observe'],
      appearanceSeed: hash(agent.id),
      demo: true,
      lastSeq: seqNow(agent),
    };
  });
  return { agents, version: t };
}

export function demoTimeline(agentId: string, after: number, limit: number): TimelineResponse {
  const agent = DEMO.find((a) => a.id === agentId);
  if (!agent) return { events: [], next: after, more: false };
  const upTo = seqNow(agent);
  const events: TimelineEvent[] = [];
  for (let seq = Math.max(1, after + 1); seq <= upTo && events.length < limit; seq++) {
    const entry = agent.script[seq - 1];
    if (entry) events.push({ ...entry, seq, at: startedAt + (seq - 1) * STEP_MS, agentId });
  }
  const next = events.length ? (events[events.length - 1] as TimelineEvent).seq : Math.min(after, upTo);
  return { events, next, more: next < upTo };
}

/** Sem central não há para quem entregar: o recibo sai recusado, com o motivo. */
export function demoReceipt(command: Command): Receipt {
  const at = Date.now();
  return {
    commandId: command.id,
    state: 'rejected',
    at,
    reason: 'Agente de demonstração: não há sessão real para receber a instrução. Ligue a central para falar com agentes de verdade.',
    history: [{ state: 'rejected', at }],
  };
}

/** Cotas de demonstração para o modo local: números que andam devagar, sempre marcados. */
export function demoQuotas(now: number): QuotasResponse {
  const hour = 3_600_000;
  const wave = (low: number, high: number): number => Math.round(low + ((now % (5 * hour)) / (5 * hour)) * (high - low));
  const nextHour = (Math.floor(now / hour) + 1) * hour;
  return {
    now,
    accounts: [
      {
        id: 'q_demo_claude', provider: 'claude-code', label: 'Claude (demo)', plan: 'Plano de exemplo', state: 'ok', readAt: now - 60_000, demo: true,
        windows: [{ kind: 'session', usedPercent: wave(8, 74), resetsAt: nextHour + 2 * hour }, { kind: 'week', usedPercent: 41, resetsAt: nextHour + 70 * hour }],
      },
      {
        id: 'q_demo_codex', provider: 'codex', label: 'Codex (demo)', plan: 'Plano de exemplo', state: 'ok', readAt: now - 4 * 60_000, demo: true,
        windows: [{ kind: 'session', usedPercent: wave(55, 96), resetsAt: nextHour }, { kind: 'week', usedPercent: 78, resetsAt: nextHour + 30 * hour }],
      },
    ],
  };
}
