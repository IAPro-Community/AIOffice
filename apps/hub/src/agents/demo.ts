/**
 * Agentes de demonstração. Sempre marcados com `demo: true` e "(demo)" no nome.
 * Aceitam instrução só para a tela exercitar o fluxo de recibos: nada é executado de verdade.
 */
import type { AgentStatus, TimelineEvent } from '@aioffice3/protocol';
import type { Adapter, SourceAgent } from './types.ts';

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

export function demoAdapter(): Adapter {
  let startedAt: number | undefined;
  /** Quantas falas do roteiro de cada agente já foram para a linha do tempo. */
  const told = new Map<string, number>();
  return {
    name: 'demo',
    available: () => true,
    poll(now, emit) {
      startedAt ??= now;
      const begin = startedAt;
      const tick = Math.max(0, Math.floor((now - begin) / STEP_MS));
      return DEMO.map((agent, i): SourceAgent => {
        const upTo = Math.min(agent.script.length, 1 + tick);
        for (let n = told.get(agent.id) ?? 0; n < upTo; n++) {
          const entry = agent.script[n];
          if (entry) emit(agent.id, { ...entry, at: begin + n * STEP_MS });
        }
        told.set(agent.id, upTo);
        const step = agent.cycle[(tick + i) % agent.cycle.length] ?? { status: 'idle' as const };
        return {
          id: agent.id,
          key: { provider: agent.provider, account: 'demo', agent: agent.id, session: 'demo' },
          name: agent.name,
          provider: agent.provider,
          ...(agent.projectId ? { projectId: agent.projectId } : {}),
          ...(agent.projectName ? { projectName: agent.projectName } : {}),
          status: step.status,
          ...(step.activity ? { activity: step.activity } : {}),
          ...(step.waitingFor ? { waitingFor: step.waitingFor } : {}),
          capabilities: ['observe', 'send_when_idle', 'queue_next_turn'],
          demo: true,
          activeAt: now,
        };
      });
    },
  };
}
