// Compartilhado pelos hooks de permissão. Na dúvida, sair sem decidir.
import { basename, resolve } from 'node:path';
import { homedir } from 'node:os';

async function main() {
  let raw = '';
  process.stdin.setEncoding('utf8');
  for await (const part of process.stdin) {
    raw += part;
    if (raw.length > 256 * 1024) return;
  }
  const data = JSON.parse(raw);
  const { session_id, tool_name, tool_input, hook_event_name = codex ? undefined : "PermissionRequest", agent_id } = data;
  if (!session_id || agent_id || !['PermissionRequest','SessionEnd'].includes(hook_event_name)) return;
  const base = await endpoint();
  if (!base) return;
  const post = (path, body) => fetch(base + path, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(2000),
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const home = resolve((codex ? process.env.CODEX_HOME : process.env.CLAUDE_CONFIG_DIR) || resolve(homedir(), codex ? '.codex' : '.claude'));
  const target = { account: basename(home), ...(codex ? { provider: 'codex', codexHome: home } : {}) };
  if (hook_event_name === 'SessionEnd') {
    if (codex) await post('/api/codex/events', { ...target, event: { session_id, hook_event_name } });
    return;
  }
  if (!tool_name || !tool_input) return;
  const timeout_ms = codex ? 25000 : 300000;
  const until = Date.now() + timeout_ms;
  const reg = await post('/api/permissions', { ...target, session_id, tool_name, tool_input, timeout_ms });
  if (reg.status !== 201) return;
  const { id } = await reg.json();
  if (typeof id !== 'string') return;
  while (Date.now() < until) {
    const wait = Math.min(until - Date.now(), 25000);
    const response = await fetch(base + '/api/permissions/' + encodeURIComponent(id) + '/wait?timeout=' + (wait / 1000), {
      redirect: 'error', signal: AbortSignal.timeout(wait + 1500),
    });
    if (!response.ok || Date.now() >= until) return;
    const result = await response.json();
    if (result.status === 'pending') continue;
    if (result.status !== 'decided') return;
    let decision;
    if (result.behavior === 'deny') decision = { behavior: 'deny', message: result.message || 'Recusado no AiOffice.' };
    else if (tool_name === 'AskUserQuestion') {
      if (codex || result.behavior !== 'answer') return;
      const answers = answersFor(result.answers, tool_input);
      if (!answers) return;
      decision = { behavior: 'allow', updatedInput: { ...tool_input, answers } };
    } else if (result.behavior === 'allow') decision = { behavior: 'allow' };
    if (decision) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision } }) + '\n');
    return;
  }
}

main().catch(() => { /* o terminal mantém a decisão */ });
