/**
 * Quadro "O que cada fonte oferece" nas Configurações > Ferramentas (D07).
 * Inspirado na central de integrações da 2.4.7 (`integrations.ts`), sempre refletindo
 * exatamente as capacidades declaradas pelo protocolo da 3.x e pelas leituras reais.
 */
import type { AgentSnapshot, QuotaAccount } from '@aioffice3/protocol';
import { parentIdOf, providerName } from '../agents/words.ts';
import type { DesktopFeatures } from './desktop.ts';
import { quotaCards } from './quotas.ts';

export type IntegrationCapabilityKey = 'discovery' | 'messages' | 'terminal' | 'history' | 'approvals' | 'usage';

export const INTEGRATION_CAPABILITIES: readonly { key: IntegrationCapabilityKey; label: string }[] = [
  { key: 'discovery', label: 'Descoberta' },
  { key: 'messages', label: 'Mensagens' },
  { key: 'terminal', label: 'Terminal' },
  { key: 'history', label: 'Histórico' },
  { key: 'approvals', label: 'Aprovações' },
  { key: 'usage', label: 'Uso e cotas' },
];

export type ActiveIntegrationProvider = 'claude-code' | 'codex' | 'omp' | 'antigravity';

export const ACTIVE_INTEGRATION_PROVIDERS: readonly ActiveIntegrationProvider[] = [
  'claude-code',
  'codex',
  'omp',
  'antigravity',
];

export interface ProviderIntegrationView {
  provider: ActiveIntegrationProvider;
  name: string;
  statusLabel: string;
  statusTone: 'ok' | 'info' | 'warn';
  sessionsLabel: string;
  capabilities: Record<IntegrationCapabilityKey, string>;
  notes: string;
}

export interface InactiveIntegrationView {
  name: string;
  note: string;
}

export interface IntegrationsModel {
  connection: {
    tone: 'ok' | 'info' | 'warn';
    label: string;
    note: string;
  };
  providers: ProviderIntegrationView[];
  mcp: {
    summary: string;
    capabilities: Record<IntegrationCapabilityKey, string>;
    note: string;
  };
  inactive: InactiveIntegrationView[];
}

export interface IntegrationsInput {
  link: 'hub' | 'local';
  stale: boolean;
  replaying: boolean;
  agents: readonly AgentSnapshot[];
  quotas: readonly QuotaAccount[];
  quotasNow: number;
  features: DesktopFeatures | null;
}

function countLabel(n: number, singular: string, plural: string): string {
  return n === 1 ? singular.replace('{0}', String(n)) : plural.replace('{0}', String(n));
}

function canMessageAgent(agent: AgentSnapshot): boolean {
  if (!agent.delivery) return false;
  const caps = agent.capabilities;
  return caps.includes('send_when_idle') || caps.includes('queue_next_turn') || caps.includes('steer_mid_turn');
}

function providerNotes(provider: ActiveIntegrationProvider): string {
  switch (provider) {
    case 'claude-code':
      return 'Conversas pela tela abrem uma cópia da sessão mantendo o contexto; o terminal integrado permite assumir uma sessão local. Aprovações valem quando o nível "Rodar comandos" é escolhido.';
    case 'codex':
      return 'Conversas pela tela operam em modo só conversa (leitura sem alterar arquivos) via cópia da sessão. Uso e cotas vêm das leituras gravadas localmente.';
    case 'omp':
      return 'Descoberta de sessões e histórico em observação nesta versão. O consumo de tokens e custo aparece em Meu dia quando informado pelo OMP.';
    case 'antigravity':
      return 'Descoberta de sessões (App, IDE e CLI) e histórico em observação nesta versão. Cotas aparecem quando a conta está conectada.';
  }
}

function usageLabel(
  provider: ActiveIntegrationProvider,
  link: 'hub' | 'local',
  quotas: readonly QuotaAccount[],
  quotasNow: number,
): string {
  if (link === 'local') return 'Depende da central ligada';
  if (provider === 'omp') return 'Consumo e custo em Meu dia (sem limite de cota)';
  const cards = quotaCards(quotas, quotasNow).filter((c) => c.provider === provider && !c.demo);
  if (!cards.length) return 'Sem leitura de cota nesta máquina';
  const fresh = cards.filter((c) => c.hasReading && !c.old && c.level !== 'none').length;
  const old = cards.filter((c) => c.hasReading && c.old && c.level !== 'none').length;
  const parts: string[] = [];
  if (fresh) parts.push(countLabel(fresh, '{0} conta com leitura recente', '{0} contas com leitura recente'));
  if (old) parts.push(countLabel(old, '{0} conta com leitura antiga', '{0} contas com leitura antiga'));
  if (!parts.length) return countLabel(cards.length, '{0} conta detectada (aguardando leitura)', '{0} contas detectadas (aguardando leitura)');
  return parts.join(' · ');
}

function buildProviderView(provider: ActiveIntegrationProvider, input: IntegrationsInput): ProviderIntegrationView {
  const realOnline = input.agents.filter(
    (a) => a.provider === provider && !a.demo && a.status !== 'offline',
  );
  const subagents = realOnline.filter((a) => !!parentIdOf(a)).length;
  const messaging = realOnline.filter((a) => !parentIdOf(a) && canMessageAgent(a));
  const directCount = messaging.filter((a) => a.delivery?.via === 'direct').length;
  const copyCount = messaging.filter((a) => a.delivery?.via === 'copy').length;
  const decideAgents = realOnline.filter((a) => a.capabilities.includes('decide')).length;
  const pendingApprovals = realOnline.filter((a) => !!a.approval).length;

  const statusTone: 'ok' | 'info' | 'warn' =
    input.link === 'local' ? 'info' : input.stale ? 'warn' : realOnline.length > 0 ? 'ok' : 'info';
  const statusLabel =
    input.link === 'local'
      ? 'Modo demonstração'
      : input.stale
        ? 'Central sem resposta'
        : realOnline.length > 0
          ? 'Ativa agora'
          : 'Pronta (sem sessões)';

  const sessionsLabel =
    input.link === 'local'
      ? 'Sessões reais indisponíveis com a central desligada'
      : realOnline.length === 0
        ? 'Nenhuma sessão observada agora'
        : `${countLabel(realOnline.length, '{0} sessão ativa', '{0} sessões ativas')}${
            subagents ? ` (${countLabel(subagents, '{0} subagente', '{0} subagentes')})` : ''
          }`;

  let messagesText: string;
  if (input.link === 'local') {
    messagesText = 'Depende da central ligada';
  } else if (messaging.length > 0) {
    const modeNote =
      directCount > 0 && copyCount > 0
        ? 'direto e por cópia'
        : directCount > 0
          ? 'conversa direta'
          : 'conversa por cópia';
    messagesText = `${countLabel(messaging.length, '{0} agente apto', '{0} agentes aptos')} (${modeNote})`;
  } else if (provider === 'claude-code' || provider === 'codex') {
    messagesText = 'Disponível por cópia ao detectar sessão';
  } else {
    messagesText = 'Somente observação nesta versão';
  }

  let terminalText: string;
  if (provider !== 'claude-code') {
    terminalText = 'Não disponível nesta ferramenta';
  } else if (input.link === 'local') {
    terminalText = 'Requer central ligada';
  } else if (input.features && !input.features.terminal) {
    terminalText = 'Desligado nos recursos do aplicativo';
  } else {
    terminalText = 'Terminal local disponível';
  }

  let approvalsText: string;
  if (input.link === 'local') {
    approvalsText = 'Depende da central ligada';
  } else if (pendingApprovals > 0) {
    approvalsText = countLabel(pendingApprovals, 'Ativas · {0} pedido pendente', 'Ativas · {0} pedidos pendentes');
  } else if (decideAgents > 0) {
    approvalsText = 'Ativas ao rodar comandos';
  } else if (provider === 'claude-code') {
    approvalsText = 'Disponível no nível "Rodar comandos"';
  } else if (provider === 'codex') {
    approvalsText = 'Somente leitura (sem comandos)';
  } else {
    approvalsText = 'Não disponível';
  }

  const discoveryText =
    input.link === 'local'
      ? 'Aguardando central local'
      : realOnline.length > 0
        ? countLabel(realOnline.length, '{0} sessão detectada agora', '{0} sessões detectadas agora')
        : 'Pronta para detectar novas sessões';

  const historyText = input.link === 'hub' ? 'Sessões locais (últimos 7 dias)' : 'Requer central ligada';

  return {
    provider,
    name: providerName(provider),
    statusLabel,
    statusTone,
    sessionsLabel,
    capabilities: {
      discovery: discoveryText,
      messages: messagesText,
      terminal: terminalText,
      history: historyText,
      approvals: approvalsText,
      usage: usageLabel(provider, input.link, input.quotas, input.quotasNow),
    },
    notes: providerNotes(provider),
  };
}

export function buildIntegrationsModel(input: IntegrationsInput): IntegrationsModel {
  const connection =
    input.link === 'local'
      ? {
          tone: 'info' as const,
          label: 'Demonstração local',
          note: 'Dados simulados: este quadro não comprova o estado das fontes locais.',
        }
      : input.stale
        ? {
            tone: 'warn' as const,
            label: 'Sem resposta da central',
            note: 'Última leitura recebida: os estados abaixo podem estar desatualizados.',
          }
        : input.replaying
          ? {
              tone: 'ok' as const,
              label: 'Conectada (replay aberto)',
              note: 'Replay aberto: os estados abaixo usam a leitura ao vivo da central, separada da reprodução.',
            }
          : {
              tone: 'ok' as const,
              label: 'Conectada',
              note: 'Ligação com a central local (127.0.0.1). Cada ferramenta informa separadamente sua descoberta e capacidades.',
            };

  const openCodeCards = input.link === 'hub' ? quotaCards(input.quotas, input.quotasNow).filter((c) => c.provider === 'opencode' && !c.demo) : [];
  const openCodeNote = openCodeCards.length
    ? 'Leitura de uso/cotas ativa; adaptador de sessões no escritório ainda incompleto.'
    : 'Adaptador de sessões inativo · cobertura incompleta (só leitura de uso quando configurado).';

  return {
    connection,
    providers: ACTIVE_INTEGRATION_PROVIDERS.map((p) => buildProviderView(p, input)),
    mcp: {
      summary:
        'Na 2.x, clientes MCP (Cursor, Windsurf, Claude Desktop) relatavam presença e resumos por uma ponte instalada pelo código-fonte. Esta versão ainda não tem essa ponte.',
      capabilities: {
        discovery: 'Não disponível nesta versão',
        messages: 'Não disponível nesta versão',
        terminal: 'Não disponível nesta versão',
        history: 'Não disponível nesta versão',
        approvals: 'Não disponível nesta versão',
        usage: 'Não disponível nesta versão',
      },
      note: 'Nenhum cliente MCP aparece no escritório enquanto a ponte não existir.',
    },
    inactive: [
      { name: 'OpenCode', note: openCodeNote },
      { name: 'Devin', note: 'Adaptador inativo · cobertura incompleta.' },
    ],
  };
}
