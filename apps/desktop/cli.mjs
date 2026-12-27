// Linha de comando do AiOffice 3.x: conversa com a central local (127.0.0.1) e mais nada.
// Roda de duas formas: `aioffice <comando>` no aplicativo instalado, ou `npm run cli -- <comando>` no repositório.
// Sem dependência do Electron aqui: as funções recebem o que precisam, para o teste rodar em Node puro.
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const CLI_COMMANDS = ['status', 'agents', 'quotas', 'send', 'maestro', 'integrations', 'help'];

const HOST = '127.0.0.1';
const PORT_FIRST = 4850;
const PORT_COUNT = 10;
const FINAL = ['applied', 'unconfirmed', 'failed', 'expired', 'cancelled', 'rejected'];
const WAIT_MS = 120_000;
const CHANGE_WAIT_MS = 300_000;

const STATUS_WORDS = { working: 'Trabalhando', waiting_user: 'Precisa de você', idle: 'Parado', shell: 'No terminal', done: 'Terminou', offline: 'Desligado' };
const RECEIPT_WORDS = {
  accepted: 'Recebida pela central.',
  queued: 'Na fila: entra quando o agente ficar livre.',
  delivered: 'Entregue ao agente.',
  applied: 'Concluída.',
  unconfirmed: 'Entregue, mas o agente não confirmou. Nada é reenviado sozinho.',
  failed: 'Falhou.',
  expired: 'Venceu antes de ser entregue.',
  cancelled: 'Cancelada.',
  rejected: 'Recusada pela central.',
};
const WINDOW_WORDS = { session: 'sessão de 5 h', week: 'semana', month: '30 dias', billing: 'ciclo do mês', week_opus: 'semana (Opus)', week_sonnet: 'semana (Sonnet)', week_fable: 'semana (Fable)' };

const HELP = `AiOffice: linha de comando

  aioffice                      abre o aplicativo
  aioffice status               a central está ligada? quantos agentes, o que está ligado
  aioffice agents               lista os agentes e o que cada um faz agora
  aioffice quotas               quanto resta das cotas das IAs
  aioffice send <agente> <texto>
                                manda uma instrução de conversa para um agente
  aioffice maestro              o Orquestrador-Maestro está instalado? qual versão
  aioffice maestro check        confere a versão mais nova no NPM, sem instalar nada
  aioffice maestro install      instala o Orquestrador-Maestro (pede --yes)
  aioffice maestro update       atualiza para a versão conferida no NPM (pede --yes)
  aioffice integrations         plugins e pontes das IAs: o que está ligado
  aioffice integrations install <nome>
                                liga um plugin ou ponte (pede --yes)
  aioffice integrations remove <nome>
                                desliga, desfazendo só o que o AiOffice pôs (pede --yes)
  aioffice help                 esta ajuda

Opções:
  --json      resposta em JSON, para scripts
  --no-wait   em send: não espera o agente terminar
  --yes       confirma instalar, atualizar ou remover; sem ela nada é alterado

O agente pode ser o nome (ou o começo dele) ou o código que aparece em "aioffice agents".
A instrução vai para uma cópia da conversa: o agente lê os arquivos do projeto e não altera nada.
Tudo acontece neste computador. Nada sai para a rede.
`;

/**
 * O que foi pedido na linha de comando. Devolve undefined quando não há comando: aí o aplicativo abre normalmente.
 * Opções que não são nossas (as do Chromium, por exemplo) ficam de fora.
 */
export function parseCli(argv) {
  const words = [];
  const flags = new Set();
  let literal = false;
  for (const arg of argv) {
    if (literal) words.push(arg);
    else if (arg === '--') literal = true;
    else if (arg === '--help' || arg === '-h') flags.add('help');
    else if (arg === '--json' || arg === '--no-wait' || arg === '--yes') flags.add(arg.slice(2));
    else if (arg.startsWith('-')) continue;
    else words.push(arg);
  }
  const command = flags.has('help') && !CLI_COMMANDS.includes(words[0] ?? '') ? 'help' : words[0];
  if (!command || !CLI_COMMANDS.includes(command)) return undefined;
  return { command: flags.has('help') ? 'help' : command, args: command === words[0] ? words.slice(1) : words, json: flags.has('json'), wait: !flags.has('no-wait'), yes: flags.has('yes') };
}

const isHub = (payload) => !!payload && typeof payload === 'object' && payload.ok === true && payload.name === 'aioffice-hub';

async function getJson(fetchFn, url, init) {
  const res = await fetchFn(url, { ...init, signal: AbortSignal.timeout(init?.timeout ?? 4000) });
  let body;
  try { body = await res.json(); } catch { body = undefined; }
  return { status: res.status, body };
}

/** Procura a central deste computador: a porta pedida em AIOFFICE_V3_PORT, ou 4850 a 4859. */
export async function findHub({ env = {}, fetch: fetchFn = fetch } = {}) {
  const asked = Number.parseInt(env.AIOFFICE_V3_PORT ?? '', 10);
  const ports = Number.isInteger(asked) && asked > 0 && asked < 65536 ? [asked] : Array.from({ length: PORT_COUNT }, (_, i) => PORT_FIRST + i);
  const tries = await Promise.all(ports.map(async (port) => {
    const url = `http://${HOST}:${port}`;
    try {
      const { status, body } = await getJson(fetchFn, `${url}/api/health`, { timeout: 1500 });
      return status === 200 && isHub(body) ? { url, health: body } : undefined;
    } catch { return undefined; }
  }));
  return tries.find(Boolean);
}

function ago(at, now) {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return 'agora há pouco';
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86_400) return `há ${Math.round(s / 3600)} h`;
  return `há ${Math.round(s / 86_400)} d`;
}

function until(at, now) {
  const s = Math.max(0, Math.round((at - now) / 1000));
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min`;
  if (s < 86_400) return `${Math.round(s / 3600)} h`;
  return `${Math.round(s / 86_400)} d`;
}

function table(rows) {
  const widths = [];
  for (const row of rows) row.forEach((cell, i) => { widths[i] = Math.max(widths[i] ?? 0, [...cell].length); });
  return rows.map((row) => row.map((cell, i) => (i === row.length - 1 ? cell : cell + ' '.repeat(widths[i] - [...cell].length))).join('  ').trimEnd()).join('\n');
}

/** Acha o agente pelo código, pelo nome inteiro ou pelo começo do nome. */
export function pickAgent(agents, wanted) {
  const key = wanted.trim().toLowerCase();
  if (!key) return { matches: [] };
  const exact = agents.filter((a) => a.id.toLowerCase() === key || a.name.toLowerCase() === key);
  if (exact.length === 1) return { agent: exact[0], matches: exact };
  const matches = exact.length ? exact : agents.filter((a) => a.name.toLowerCase().startsWith(key));
  const loose = matches.length ? matches : agents.filter((a) => a.name.toLowerCase().includes(key));
  return loose.length === 1 ? { agent: loose[0], matches: loose } : { matches: loose };
}

const errorText = (body, fallback) => (body && typeof body === 'object' && typeof body.error === 'string' ? body.error : fallback);

/** Roda um comando e devolve o código de saída: 0 deu certo, 1 não deu, 2 pedido mal escrito, 3 central desligada. */
export async function runCli(request, { env = process.env, fetch: fetchFn = fetch, out = (line) => console.log(line), err = (line) => console.error(line), now = () => Date.now(), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)), newId = () => `cli-${randomUUID()}` } = {}) {
  const { command, args, json, wait, yes = false } = request;
  if (command === 'help') { out(HELP.trimEnd()); return 0; }

  const hub = await findHub({ env, fetch: fetchFn });
  if (!hub) {
    if (json) out(JSON.stringify({ ok: false, error: 'Central desligada.' }));
    else err('A central do AiOffice não está ligada neste computador. Abra o aplicativo (aioffice) e tente de novo.');
    return 3;
  }
  const api = (path, init) => getJson(fetchFn, `${hub.url}${path}`, init);

  if (command === 'status') {
    const features = Array.isArray(hub.health.features) ? hub.health.features : [];
    const list = await api('/api/agents');
    const agents = Array.isArray(list.body?.agents) ? list.body.agents : [];
    let phone;
    try { phone = (await api('/api/remote/status', { headers: { Origin: hub.url } })).body; } catch { phone = undefined; }
    const waiting = agents.filter((a) => a.status === 'waiting_user').length;
    if (json) {
      out(JSON.stringify({ ok: true, url: hub.url, version: hub.health.version, features, agents: agents.length, waiting, phone: phone?.state ?? 'off' }));
      return 0;
    }
    out(table([
      ['Central', `ligada em ${hub.url} (só neste computador)`],
      ['Versão', String(hub.health.version ?? '?')],
      ['Agentes', `${agents.length}${waiting ? `, ${waiting} ${waiting === 1 ? 'precisa' : 'precisam'} de você` : ''}`],
      ['Conversa', features.includes('talk') ? 'ligada' : 'desligada'],
      ['Cotas', features.includes('quotas') ? 'ligadas' : 'desligadas'],
      ['Terminal', features.includes('pty') ? 'ligado' : 'desligado'],
      ['Celular', phone?.state === 'on' ? 'endereço aberto na internet' : phone?.available ? 'ligado, endereço fechado' : 'desligado'],
    ]));
    return 0;
  }

  if (command === 'agents') {
    const { status, body } = await api('/api/agents');
    if (status !== 200 || !Array.isArray(body?.agents)) { err(errorText(body, 'A central não respondeu a lista de agentes.')); return 1; }
    if (json) { out(JSON.stringify({ ok: true, agents: body.agents.map(({ id, name, provider, status: s, statusSince, activity, waitingFor, projectName }) => ({ id, name, provider, status: s, statusSince, activity, waitingFor, projectName })) })); return 0; }
    if (!body.agents.length) { out('Nenhum agente por aqui agora.'); return 0; }
    out(table([
      ['AGENTE', 'ESTADO', 'IA', 'AGORA', 'CÓDIGO'],
      ...body.agents.map((a) => [String(a.name), STATUS_WORDS[a.status] ?? String(a.status), String(a.provider), String(a.waitingFor ?? a.activity ?? (typeof a.statusSince === 'number' ? ago(a.statusSince, now()) : '')), String(a.id)]),
    ]));
    return 0;
  }

  if (command === 'quotas') {
    const { status, body } = await api('/api/quotas');
    if (status === 404) { err('Esta central não lê cotas.'); return 1; }
    if (status !== 200 || !Array.isArray(body?.accounts)) { err(errorText(body, 'A central não respondeu as cotas.')); return 1; }
    if (json) { out(JSON.stringify({ ok: true, ...body })); return 0; }
    if (!body.accounts.length) { out('Nenhuma conta com leitura de cota.'); return 0; }
    const clock = typeof body.now === 'number' ? body.now : now();
    const rows = [['CONTA', 'JANELA', 'RESTA', 'RENOVA']];
    for (const account of body.accounts) {
      const label = `${account.label}${account.plan ? ` (${account.plan})` : ''}${account.state === 'stale' ? ' · leitura antiga' : ''}`;
      const windows = Array.isArray(account.windows) ? account.windows : [];
      if (!windows.length) rows.push([label, 'sem número válido', '', '']);
      windows.forEach((w, i) => rows.push([
        i === 0 ? label : '',
        WINDOW_WORDS[w.kind] ?? String(w.kind),
        `${Math.max(0, Math.round(100 - w.usedPercent))}%`,
        typeof w.resetsAt === 'number' ? `em ${until(w.resetsAt, clock)}` : '',
      ]));
    }
    out(table(rows));
    return 0;
  }

  if (command === 'maestro' || command === 'integrations') {
    // A central só aceita estes pedidos da tela deste computador; a linha de comando roda no mesmo computador e se apresenta com o endereço dela.
    const local = (path, init) => api(path, { ...init, headers: { Origin: hub.url, ...(init?.headers ?? {}) } });
    const post = (path, body) => local(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}), timeout: 15_000 });
    const fail = (text, code = 1) => { if (json) out(JSON.stringify({ ok: false, error: text })); else err(text); return code; };
    const settle = async (read, busy) => {
      const limit = now() + CHANGE_WAIT_MS;
      let last = await read();
      while (last && busy(last) && now() < limit) { await sleep(1500); try { last = (await read()) ?? last; } catch { /* A próxima volta tenta de novo. */ } }
      return last;
    };

    if (command === 'maestro') {
      const action = args[0] ?? 'status';
      if (!['status', 'check', 'install', 'update'].includes(action)) return fail('Uso: aioffice maestro [check | install | update]', 2);
      const read = async () => { const { status, body } = await local('/api/maestro'); return status === 200 && body && typeof body.state === 'string' ? body : undefined; };
      const busy = (st) => st.state === 'checking' || st.state === 'updating';
      const show = (st) => {
        if (json) { out(JSON.stringify({ ok: st.state === 'ok' || st.state === 'missing', ...st })); return; }
        out(table([
          ['Orquestrador-Maestro', st.installed ? `instalado${st.installedVersion ? `, versão ${st.installedVersion}` : ''}` : 'não instalado'],
          ['No NPM', st.latestVersion ? `versão ${st.latestVersion}${st.available ? ' (mais nova que a sua)' : ''}` : 'ainda não conferido'],
          ...(st.message || st.error ? [['Aviso', String(st.error ?? st.message)]] : []),
        ]));
      };
      let st = await settle(read, busy);
      if (!st) return fail('Esta central não tem o controle do Orquestrador-Maestro.');
      if (action === 'status') { show(st); return st.state === 'error' ? 1 : 0; }
      if ((action === 'install' || action === 'update') && !yes) {
        return fail(`Nada foi alterado. ${action === 'install' ? 'Instalar' : 'Atualizar'} o Orquestrador-Maestro escreve na pasta de regras dele neste computador. Para confirmar: aioffice maestro ${action} --yes`, 2);
      }
      // Instalar e atualizar só valem depois de conferir a versão publicada, como na tela.
      const checked = await post('/api/maestro/check');
      if (checked.status !== 202) return fail(errorText(checked.body, String(checked.body?.message ?? 'A central não aceitou a conferência do Maestro.')));
      st = (await settle(read, busy)) ?? st;
      if (action === 'check' || st.state === 'error' || st.state === 'blocked') { show(st); return st.state === 'ok' || st.state === 'missing' ? 0 : 1; }
      if (action === 'install' && st.installed) { if (!json) out('O Orquestrador-Maestro já está instalado.'); show(st); return 0; }
      if (action === 'update' && (!st.installed || !st.available)) { if (!json) out(st.installed ? 'O Orquestrador-Maestro já está na versão mais nova.' : 'O Orquestrador-Maestro não está instalado. Use: aioffice maestro install --yes'); show(st); return st.installed ? 0 : 1; }
      const changed = await post(`/api/maestro/${action}`, action === 'update' ? { target: st.latestVersion } : {});
      if (changed.status !== 202) return fail(String(changed.body?.message ?? errorText(changed.body, 'A central não aceitou o pedido.')));
      if (!json) out(action === 'install' ? 'Instalando o Orquestrador-Maestro…' : 'Atualizando o Orquestrador-Maestro…');
      st = (await settle(read, busy)) ?? changed.body;
      show(st);
      return st.state === 'ok' ? 0 : 1;
    }

    const STATE_WORDS = { missing: 'desligada', installed: 'ligada', outdated: 'ligada, com versão nova', working: 'em andamento', unavailable: 'a ferramenta não está instalada', error: 'com erro' };
    const action = args[0] ?? 'list';
    if (!['list', 'install', 'remove'].includes(action)) return fail('Uso: aioffice integrations [install <nome> | remove <nome>]', 2);
    const readAll = async () => { const { status, body } = await local('/api/integrations'); return status === 200 && Array.isArray(body?.items) ? body.items : undefined; };
    const items = await readAll();
    if (!items) return fail('Esta central não tem o controle das integrações.');
    if (action === 'list') {
      if (json) { out(JSON.stringify({ ok: true, items })); return 0; }
      if (!items.length) { out('Nenhuma integração nesta central.'); return 0; }
      out(table([['INTEGRAÇÃO', 'ESTADO', 'VERSÃO', 'NOME'], ...items.map((it) => [String(it.name), `${STATE_WORDS[it.state] ?? String(it.state)}${it.message ? ` · ${it.message}` : ''}`, String(it.installedVersion ?? it.version ?? ''), String(it.id)])]));
      out('\nO aplicativo liga sozinho, ao abrir, a integração de cada ferramenta presente. O que você remover fica desligado.\nPara ligar: aioffice integrations install <nome> --yes');
      return 0;
    }
    const wanted = (args[1] ?? '').trim().toLowerCase();
    const item = items.find((it) => String(it.id).toLowerCase() === wanted) ?? (wanted ? items.filter((it) => String(it.id).toLowerCase().startsWith(wanted) || String(it.name).toLowerCase().startsWith(wanted)) : []).find((_, i, all) => all.length === 1);
    if (!item) return fail(`Não achei a integração "${args[1] ?? ''}". Veja os nomes com: aioffice integrations`, 2);
    if (action === 'install' ? !item.canInstall : !item.canRemove) return fail(`${item.name}: ${item.message ?? (action === 'install' ? 'não dá para ligar agora' : 'não há o que desligar')} (${STATE_WORDS[item.state] ?? item.state}).`);
    if (!yes) return fail(`Nada foi alterado. ${action === 'install' ? 'Ligar' : 'Desligar'} "${item.name}" muda a configuração dessa ferramenta neste computador. Para confirmar: aioffice integrations ${action} ${item.id} --yes`, 2);
    const asked = await post(`/api/integrations/${encodeURIComponent(item.id)}/${action}`);
    if (asked.status !== 202) return fail(String(asked.body?.message ?? errorText(asked.body, 'A central não aceitou o pedido.')));
    const one = async () => (await readAll())?.find((it) => it.id === item.id);
    const after = (await settle(one, (it) => it.state === 'working')) ?? asked.body;
    const good = action === 'install' ? after.state === 'installed' || after.state === 'outdated' : after.state === 'missing';
    if (json) out(JSON.stringify({ ok: good, item: after }));
    else out(`${after.name ?? item.name}: ${STATE_WORDS[after.state] ?? after.state}${after.message ? ` · ${after.message}` : ''}`);
    return good ? 0 : 1;
  }

  // send
  const [wanted, ...rest] = args;
  const text = rest.join(' ').trim();
  if (!wanted || !text) { err('Uso: aioffice send <agente> <texto>'); return 2; }
  if (!Array.isArray(hub.health.features) || !hub.health.features.includes('talk')) { err('Esta central está com a conversa com agentes desligada.'); return 1; }
  const list = await api('/api/agents');
  const agents = Array.isArray(list.body?.agents) ? list.body.agents.filter((a) => a.status !== 'offline') : [];
  const { agent, matches } = pickAgent(agents, wanted);
  if (!agent) {
    err(matches.length ? `Mais de um agente combina com "${wanted}": ${matches.map((a) => `${a.name} (${a.id})`).join(', ')}. Use o código.` : `Nenhum agente combina com "${wanted}". Veja a lista com: aioffice agents`);
    return 2;
  }
  const id = newId();
  const sentAt = now() - 2000;
  const sent = await api('/api/commands', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, type: 'instruction.send', agentId: agent.id, text, access: 'talk' }), timeout: 10_000 });
  if (sent.status !== 200 || typeof sent.body?.state !== 'string') {
    const reason = errorText(sent.body, 'A central não aceitou a instrução.');
    if (json) out(JSON.stringify({ ok: false, error: reason }));
    else err(reason);
    return 1;
  }
  let receipt = sent.body;
  if (!json) out(`Para ${agent.name}: ${RECEIPT_WORDS[receipt.state] ?? receipt.state}`);
  const limit = now() + WAIT_MS;
  while (wait && !FINAL.includes(receipt.state) && now() < limit) {
    await sleep(1500);
    let next;
    try { next = await api(`/api/commands/${encodeURIComponent(id)}`); } catch { continue; }
    if (next.status !== 200 || typeof next.body?.state !== 'string') continue;
    if (!json && next.body.state !== receipt.state) out(RECEIPT_WORDS[next.body.state] ?? next.body.state);
    receipt = next.body;
  }
  const done = FINAL.includes(receipt.state);
  const good = receipt.state === 'applied' || !done;
  // A resposta do agente: a última fala dele depois do envio, na conversa que recebeu de fato a instrução.
  let answer;
  if (wait && receipt.state === 'applied') {
    const where = receipt.continuedAs ?? agent.id;
    for (let i = 0; i < 4 && answer === undefined; i++) {
      if (i) await sleep(1000);
      try {
        const current = (await api('/api/agents')).body?.agents?.find((a) => a.id === where);
        const after = Math.max(0, (typeof current?.lastSeq === 'number' ? current.lastSeq : 0) - 60);
        const page = await api(`/api/agents/${encodeURIComponent(where)}/timeline?after=${after}`);
        const said = Array.isArray(page.body?.events) ? page.body.events.filter((ev) => ev.kind === 'message.agent' && typeof ev.text === 'string' && ev.at >= sentAt).at(-1) : undefined;
        if (said) answer = said.text;
      } catch { /* A próxima volta tenta de novo. */ }
    }
  }
  if (json) out(JSON.stringify({ ok: good, agent: { id: agent.id, name: agent.name }, receipt, ...(answer !== undefined ? { answer } : {}) }));
  else {
    if (receipt.reason) out(String(receipt.reason));
    if (answer !== undefined) out(`\n${agent.name} respondeu:\n${answer}`);
    else if (receipt.state === 'applied') out('A resposta está no aplicativo, no painel do agente.');
    if (wait && !done) out('Ainda em andamento. Acompanhe no aplicativo.');
  }
  return good ? 0 : 1;
}

// `node apps/desktop/cli.mjs <comando>`: o mesmo comando sem o aplicativo, para quem roda pelo repositório.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const request = parseCli(process.argv.slice(2)) ?? { command: 'help', args: [], json: false, wait: true };
  runCli(request).then((code) => { process.exitCode = code; }, (error) => {
    console.error(`O comando falhou: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
