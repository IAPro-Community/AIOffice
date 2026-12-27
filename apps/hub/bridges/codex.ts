/** Processo opcional do computador que tem o Codex. Só roda queue, sem abrir um turno em cópia. */
import { execFile } from 'node:child_process';
import { statSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { discoverProfiles } from '../src/profiles.ts';
import { isObject } from '../src/http.ts';

export async function deliverBatch(port: number, binary: string, roots: Set<string>) {
  if (!Number.isInteger(port) || port <= 0 || port > 65535 || !isAbsolute(binary) || !statSync(binary).isFile()) {
    throw new Error('Indique a porta local e o executável do Codex.');
  }
  const post = async (path: string, body: object) => {
    const result = await fetch('http://127.0.0.1:' + port + '/api/codex/bridge/' + path, {
      method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(5000), body: JSON.stringify(body),
    });
    if (!result.ok) throw new Error('Ponte indisponível.');
    return await result.json() as unknown;
  };
  const batch = await post('poll', {});
  if (!isObject(batch) || !Array.isArray(batch.messages)) return;
  for (const message of batch.messages.slice(0, 8)) {
    if (!isObject(message) || typeof message.id !== 'string') continue;
    const { id, thread, text, codexHome } = message;
    let ok = false;
    if (typeof thread === 'string' && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(thread) &&
        typeof text === 'string' && text.trim() && text.length <= 6000 && !text.includes('\0') &&
        typeof codexHome === 'string' && roots.has(codexHome)) {
      const result = await new Promise<boolean | undefined>(resolve => {
        execFile(binary, ['queue', '--thread=' + thread, '--message=' + text], {
          env: { ...process.env, CODEX_HOME: codexHome }, timeout: 10000, maxBuffer: 256 * 1024, windowsHide: true,
        }, err => resolve(err?.killed ? undefined : !err));
      });
      if (result === undefined) continue; // prazo esgotado: a entrega é incerta
      ok = result;
    }
    await post('ack', { results: [{ id, ok }] });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.AIOFFICE_V3_PORT);
  const bin = process.env.AIOFFICE_V3_CODEX_BIN;
  if (!bin || !isAbsolute(bin) || !statSync(bin).isFile() || !Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error('Configure AIOFFICE_V3_PORT e AIOFFICE_V3_CODEX_BIN.');
  }
  const profiles = discoverProfiles(process.env, homedir(), process.env.AIOFFICE_V3_OPENBOT || join(homedir(), '.config', 'OpenBot'));
  const roots = new Set(profiles.filter(p => p.provider === 'codex').map(p => p.root));
  for (;;) {
    try { await deliverBatch(port, bin, roots); }
    catch { /* Se falhar, nunca repetir uma mensagem já retirada. */ }
    await wait(1500);
  }
}
