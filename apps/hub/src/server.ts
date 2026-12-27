/**
 * Liga a central neste computador. Ela só escuta em 127.0.0.1: nada de fora da máquina chega nela.
 *
 * Ajustes (todos opcionais):
 *   AIOFFICE_NPM_CLI          caminho absoluto do npm-cli.js para o Maestro
 *   AIOFFICE_MAESTRO_HOME     pasta de ensaio isolada (use também NPM_CONFIG_PREFIX temporário)
 *   AIOFFICE_V3_EXTENSION_ORIGINS  origens de extensões separadas por vírgula (padrão: oficial, off desliga)
 *   AIOFFICE_V3_PTY          1 habilita o terminal local do Claude Code (padrão: desligado)
 *   AIOFFICE_V3_REMOTE_PORT  porta de aparelhos em 127.0.0.1, auto para porta livre (padrão: desligada)
 *   AIOFFICE_V3_CLOUDFLARED_BIN  caminho absoluto para cloudflared (padrão: procurar no PATH)
 *   AIOFFICE_V3_OPENBOT_CLI  caminho absoluto da CLI do OpenBot (desligada por padrão)
 *   AIOFFICE_V3_PORT          porta (padrão 4850)
 *   AIOFFICE_V3_DATA          pasta dos escritórios e do prédio (padrão .data na raiz do projeto)
 *   AIOFFICE_V3_DEMO          auto (padrão: elenco de demonstração só quando não há agente real), 1 (sempre), 0 (nunca)
 *   AIOFFICE_V3_MAX_AGENTS    quantos agentes reais aparecem (padrão 12)
 *   AIOFFICE_V3_RECENT_HOURS  só entram sessões mexidas nas últimas tantas horas (padrão 6)
 *   AIOFFICE_V3_CLAUDE_DIR    pasta de sessões do Claude Code (padrão ~/.claude/projects; "off" desliga)
 *   AIOFFICE_V3_CODEX_DIR     pasta de sessões do Codex (padrão ~/.codex/sessions; "off" desliga)
 *   AIOFFICE_V3_OMP_DIR      sessões locais de OMP (padrão ~/.omp/agent/sessions; "off" desliga)
 *   AIOFFICE_V3_ANTIGRAVITY_DIR  raiz dos perfis App, IDE e CLI (padrão ~/.gemini; "off" desliga)
 *   AIOFFICE_V3_CLAUDE_JSON   arquivo do Claude Code com o uso do plano (padrão ~/.claude.json; "off" desliga)
 *   AIOFFICE_V3_QUOTA_LIVE    pasta de coleta do plugin ou statusline do Claude Code (padrão ~/.habblaud/usage; "off" desliga)
 *   AIOFFICE_V3_STATIC        0 para não servir a tela montada (apps/office/dist) na mesma porta
 *   AIOFFICE_V3_TALK          "off" desliga a fila de cópias e as pontes das sessões originais
 *   AIOFFICE_V3_TOOL_DIRS   pastas absolutas de binários da 2.x separadas como PATH, após as opções de costume
 *   AIOFFICE_V3_CLAUDE_BIN    caminho do programa claude (padrão: procura no PATH; "off" desliga só o Claude Code)
 *   AIOFFICE_V3_TALK_MODEL    modelo dos turnos do Claude Code abertos pela central, ex.: sonnet (padrão: o da conta)
 *   AIOFFICE_V3_CODEX_BIN     caminho do programa codex (padrão: procura no PATH; "off" desliga só o Codex)
 *   AIOFFICE_V3_CODEX_MODEL   modelo dos turnos do Codex abertos pela central (padrão: o da conta)
 */
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HUB_DEFAULT_PORT, OFFICE_DEV_PORT } from '@aioffice3/protocol';
import { claudeAgentId, claudeCodeAdapter } from './agents/claude-code.ts';
import { codexAdapter, codexAgentId } from './agents/codex.ts';
import { openBotAdapter, openBotCli } from './agents/openbot.ts';
import { antigravityAdapter, ompAdapter } from './agents/observed.ts';
import { demoAdapter } from './agents/demo.ts';
import type { Adapter } from './agents/types.ts';
import { createTerminals } from './pty/manager.ts';
import { createMaestro } from './maestro.ts';
import { createLive } from './live.ts';
import { createHub, extensionOrigins } from './app.ts';
import { createCommands } from './commands.ts';
import { createDelivery } from './deliver.ts';
import { goSource } from './quota-go.ts';
import { antigravitySource, usageCommand } from './quota-antigravity.ts';
import { createOriginal } from './original.ts';
import { discoverProfiles, scoped } from './profiles.ts';
import { createQuotas } from './quotas.ts';
import { previousProfile } from './previous-profile.ts';
import { createHistory } from './history/index.ts';
import { createIntegrations } from './integrations.ts';
import { createRegistry, type DemoMode } from './registry.ts';
import { findCloudflared } from './tunnel.ts';
import { createRemote, remotePort } from './remote.ts';
import { openStore } from './store.ts';
import { claudeTalker, codexTalker, findClaude, findCodex } from './talk.ts';

const HOST = '127.0.0.1';
const here = fileURLToPath(new URL('.', import.meta.url));
const v3Root = resolve(here, '../../..');
const env = process.env;

function numberFrom(raw: string | undefined, fallback: number, min: number, max: number): number {
  const n = Number(raw);
  return raw && Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}

const port = Math.trunc(numberFrom(env.AIOFFICE_V3_PORT, HUB_DEFAULT_PORT, 1, 65535));
const dataDir = resolve(env.AIOFFICE_V3_DATA || join(v3Root, '.data'));
const demoMode: DemoMode = env.AIOFFICE_V3_DEMO === '1' ? 'always' : env.AIOFFICE_V3_DEMO === '0' ? 'never' : 'auto';
const maxAgents = Math.trunc(numberFrom(env.AIOFFICE_V3_MAX_AGENTS, 12, 1, 60));
const recentMs = numberFrom(env.AIOFFICE_V3_RECENT_HOURS, 6, 0.1, 24 * 30) * 3_600_000;

// Entrega de instruções a agentes reais: a central chama o próprio programa do provedor, um turno
// por vez, preso à pasta do projeto (ver talk.ts). Ela só escreve em conversas que abriu.
const talkOn = env.AIOFFICE_V3_TALK !== 'off';
const binOf = (set: string | undefined, find: () => string | undefined): string | undefined => (!talkOn || set === 'off' ? undefined : set || find());
const claudeBin = binOf(env.AIOFFICE_V3_CLAUDE_BIN, () => findClaude(env, homedir()));
const codexBin = binOf(env.AIOFFICE_V3_CODEX_BIN, () => findCodex(env, homedir()));
const live = createLive();
const delivery = createDelivery({
  live,
  talkers: [
    claudeTalker({ ...(claudeBin ? { bin: claudeBin } : {}), ...(env.AIOFFICE_V3_TALK_MODEL ? { model: env.AIOFFICE_V3_TALK_MODEL } : {}) }),
    codexTalker({ ...(codexBin ? { bin: codexBin } : {}), ...(env.AIOFFICE_V3_CODEX_MODEL ? { model: env.AIOFFICE_V3_CODEX_MODEL } : {}) }),
  ],
  file: join(dataDir, 'talks.json'),
  locate: (agentId) => {
    for (const adapter of adapters) {
      const at = adapter.locate?.(agentId);
      if (at) return { provider: adapter.name, ...at };
    }
    return undefined;
  },
  agent: (agentId) => registry.get(agentId),
  agentId: (provider, sessionId) => (provider === 'codex' ? codexAgentId(sessionId) : claudeAgentId(sessionId)),
  note: (agentId, event) => registry.append(agentId, event),
});

const adapters: Adapter[] = [];
const openbot = env.AIOFFICE_V3_OPENBOT || join(homedir(), '.config', 'OpenBot');
const profiles = discoverProfiles(env, homedir(), openbot);
const mainClaude = profiles.find(p => p.provider === 'claude-code' && p.primary);
const mainCodex = profiles.find(p => p.provider === 'codex' && p.primary);
for (const p of profiles) {
  const make = p.provider === 'claude-code' ? claudeCodeAdapter : codexAdapter;
  adapters.push(scoped(make({ dir: p.dir, recentMs, max: maxAgents, ...(p.primary ? { talk: delivery } : {}) }), p));
}

const ompDir = env.AIOFFICE_V3_OMP_DIR || join(homedir(), '.omp', 'agent', 'sessions');
const geminiDir = env.AIOFFICE_V3_ANTIGRAVITY_DIR || join(homedir(), '.gemini');
if (ompDir !== 'off') adapters.push(ompAdapter({ dir: resolve(ompDir), recentMs, max: maxAgents }));
if (geminiDir !== 'off') adapters.push(antigravityAdapter({ dir: resolve(geminiDir), recentMs, max: maxAgents }));

// A CLI do Antigravity consulta o próprio serviço. OpenCode Go é opcional e requer o caminho de uma chave.
const claudeJson = env.AIOFFICE_V3_CLAUDE_JSON || (mainClaude && mainClaude.root !== join(homedir(), '.claude') ? join(mainClaude.root, '.claude.json') : join(homedir(), '.claude.json'));
const quotaLive = env.AIOFFICE_V3_QUOTA_LIVE || join(homedir(), '.habblaud', 'usage');
const agy = env.AIOFFICE_V3_AGY || join(homedir(), '.local', 'bin', 'agy');
const omp = env.AIOFFICE_V3_OMP_DB || join(homedir(), '.omp', 'agent', 'agent.db');
const opencode = env.AIOFFICE_V3_OPENCODE_DB || join(homedir(), '.local', 'share', 'opencode', 'opencode.db');
const reports = env.AIOFFICE_V3_QUOTA_DIR || join(dataDir, 'quotas');
const goFile = env.AIOFFICE_V3_GO_KEY_FILE;
const original = talkOn ? createOriginal(profiles, join(dataDir, 'original.sqlite')) : undefined;
const integrations = createIntegrations({
  env, home: homedir(), dataDir, profiles, claudeBin, codexBin, original,
  assets: env.AIOFFICE_INTEGRATIONS_DIR ?? join(v3Root, 'apps', 'hub', 'integrations'),
  // Só o aplicativo instalado pede a ligação automática; a central avulsa segue só a pedido.
  auto: env.AIOFFICE_INTEGRATIONS_AUTO === '1',
});
const quotas = createQuotas({
  liveUsage: integrations.usage,
  ...(goFile && goFile !== 'off' ? { go: goSource(resolve(goFile)) } : {}),
  ...(agy !== 'off' && existsSync(agy) ? { antigravity: antigravitySource(() => usageCommand(resolve(agy))) } : {}),
  profiles,
  ...(omp !== 'off' ? { ompDb: resolve(omp) } : {}),
  ...(opencode !== 'off' ? { opencodeDb: resolve(opencode) } : {}),
  ...(reports !== 'off' ? { reportsDir: resolve(reports) } : {}),
  ...(mainClaude ? { claudeConfigDir: mainClaude.root, ...(claudeJson !== 'off' ? { claudeJson: resolve(claudeJson) } : {}) } : {}),
  ...(quotaLive !== 'off' ? { liveDir: resolve(quotaLive) } : {}),
  ...(mainCodex ? { codexDir: mainCodex.dir } : {}),
  demo: demoMode,
});

let version = '0.0.0';
try {
  const pkg = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8')) as { version?: unknown };
  if (typeof pkg.version === 'string') version = pkg.version;
} catch {
  // Sem package.json legível: a versão fica como desconhecida.
}

const profile = previousProfile(dataDir);
const store = openStore(dataDir);
const registry = createRegistry({ original, profile, adapters, demo: demoAdapter(), demoMode, maxAgents });
const commands = createCommands(registry, delivery, join(dataDir, 'receipts.sqlite'));
const cli = env.AIOFFICE_V3_OPENBOT_CLI;
let native: ReturnType<typeof openBotAdapter> | undefined;
if (talkOn && cli && cli !== 'off') {
  try { native = openBotAdapter(openBotCli(cli), join(dataDir, 'openbot.sqlite')); }
  catch { console.error('[hub] Caminho da CLI do OpenBot inválido. Entrega direta desligada.'); }
}
const history = createHistory({ dir: dataDir, registry, sources: { profiles, ompDir, geminiDir } });
const devicePort = remotePort(env.AIOFFICE_V3_REMOTE_PORT);
let remote: ReturnType<typeof createRemote> | undefined;
if (devicePort !== undefined && devicePort !== port) {
  try {
    remote = createRemote(dataDir, registry, commands, Date.now, {
      bin: findCloudflared(env),
      mobileDir: join(v3Root, 'apps', 'office', 'dist', 'mobile'),
    }, history);
  }
  catch { console.error('[hub] Não consegui abrir o cadastro de aparelhos. Acesso remoto desligado.'); }
}
const terminals = await createTerminals({
  enabled: env.AIOFFICE_V3_PTY === '1',
  bin: env.AIOFFICE_V3_PTY !== '1' || env.AIOFFICE_V3_CLAUDE_BIN === 'off' ? undefined :
    claudeBin || env.AIOFFICE_V3_CLAUDE_BIN || findClaude(env, homedir()),
  account: mainClaude?.root ?? join(homedir(), '.claude'),
  locate: id => {
    if (registry.get(id)?.provider !== 'claude-code') return;
    const at = adapters.find(a => a.name === 'claude-code' && a.locate)?.locate?.(id);
    if (at && !delivery.running('claude-code', at.sessionId)) return at;
  },
});
const maestro = createMaestro(env);
const hub = createHub({
  original,
  integrations,
  maestro,
  profile,
  history,
  terminals,
  live,
  remote,
  openbot: native,
  store,
  registry,
  commands,
  quotas,
  talk: () => delivery.ready('claude-code') || delivery.ready('codex'),
  version,
  trustedPorts: [OFFICE_DEV_PORT],
  trustedOrigins: extensionOrigins(env.AIOFFICE_V3_EXTENSION_ORIGINS),
  ...(env.AIOFFICE_V3_STATIC === '0' ? {} : { staticDir: join(v3Root, 'apps', 'office', 'dist') }),
});

hub.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') console.error(`[hub] a porta ${port} já está em uso. Feche a outra central ou escolha outra porta em AIOFFICE_V3_PORT.`);
  else console.error('[hub] não consegui ligar a central:', err.message);
  process.exit(1);
});

hub.listen(port, HOST, () => {
  void integrations.start(port);
  maestro.start('check');
  const checks = setInterval(() => maestro.start('check'), 6 * 60 * 60_000);
  checks.unref();
  hub.once('close', () => clearInterval(checks));
  const now = Date.now();
  registry.refresh(now);
  commands.advance(now);
  history.sample(now);
  const sampling = setInterval(() => {
    const at = Date.now();
    registry.refresh(at);
    history.sample(at);
  }, 2000);
  sampling.unref();
  hub.once('close', () => clearInterval(sampling));
  if (remote && devicePort !== undefined) {
    remote.server.on('error', () => console.error('[hub] Entrada de aparelhos indisponível.'));
    remote.server.listen(devicePort, HOST);
  }
  const found = Object.entries(registry.counts()).map(([name, n]) => `${name}: ${n}`).join(', ') || 'nenhum';
  console.log(`[hub] central ligada em http://${HOST}:${port} (só neste computador)`);
  console.log(`[hub] dados em ${dataDir}`);
  console.log(`[hub] agentes encontrados -> ${found}`);
  const reach = [delivery.ready('claude-code') ? 'Claude Code (conversa, arquivos e comandos com a sua aprovação)' : '', delivery.ready('codex') ? 'Codex (só conversa, em área isolada de leitura)' : ''].filter(Boolean);
  console.log(`[hub] fila de cópias -> ${reach.length ? `ligadas, sempre numa cópia da conversa: ${reach.join('; ')}` : talkOn ? 'desligadas: não achei o programa claude nem o codex' : 'desligadas por AIOFFICE_V3_TALK=off'}`);
  const accounts = quotas.read(Date.now()).accounts.filter((a) => !a.demo);
  console.log(`[hub] cotas -> ${accounts.map((a) => `${a.label}: ${a.state === 'ok' ? 'leitura recente' : a.state === 'stale' ? 'leitura antiga' : 'sem número'}`).join(', ') || 'nenhuma conta com leitura'}`);
});

// Uma ordem aceita para o próximo turno continua aguardando mesmo com a aba fechada.
const queueTimer = setInterval(() => {
  if (!delivery.hasQueue()) return;
  const now = Date.now();
  registry.refresh(now);
  delivery.advance(now);
}, 2000);
queueTimer.unref();

// O auxiliar do desktop também pode encerrar por process.exit, sem receber SIGTERM.
process.once('exit', () => {
  integrations.close();
  original?.close();
  history.close();
  remote?.shutdown();
  terminals.close();
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    integrations.close();
    clearInterval(queueTimer);
    terminals.close();
    commands.close();
    native?.close();
    remote?.shutdown();
    remote?.server.close();
    remote?.server.closeAllConnections();
    hub.close(() => process.exit(0));
    hub.closeAllConnections();
  });
}
