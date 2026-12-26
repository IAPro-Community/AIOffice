/** Integração local e opcional. Só usa os comandos públicos list, run e status.
 * O agente vivo tem as próprias permissões. Nunca oferecer como conversa de leitura. */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { isAbsolute } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { HttpError, isObject } from '../http.ts';
import { clip, oneLine, redact } from '../redact.ts';

type Cli = (args: string[], input?: string) => Promise<unknown>;
const agentId = /^agent-[a-zA-Z0-9_-]{1,96}$/;
const validId = /^[a-zA-Z0-9_-]{6,100}$/;
const digest = (text: string) => createHash('sha256').update(text).digest('hex');
const unavailable = () => new HttpError(503, 'Confira o OpenBot e a permissão Local scripts do agente.');

export function openBotCli(path: string): Cli {
  if (!isAbsolute(path)) throw new Error('Informe o caminho completo da CLI do OpenBot.');
  const script = path.endsWith('.mjs');
  return (args, input) => new Promise((resolve, reject) => {
    const proc = execFile(script ? process.execPath : path, [...(script ? [path] : []), ...args, '--json'], {
      windowsHide: true, timeout: 15_000, maxBuffer: 1024 * 1024,
      env: script ? { ...process.env, ELECTRON_RUN_AS_NODE: '1' } : process.env,
    }, (_err, stdout) => {
      try { resolve(JSON.parse(stdout)); } catch { reject(unavailable()); }
    });
    proc.stdin?.on('error', () => { /* A confirmação só vale pela resposta da CLI. */ });
    proc.stdin?.end(input);
  });
}

export function openBotAdapter(cli: Cli, file: string) {
  let db: DatabaseSync | undefined;
  const store = () => {
    if (!db) {
      const connection = new DatabaseSync(file, { allowExtension: false });
      try {
        connection.exec(`PRAGMA trusted_schema=OFF;
          CREATE TABLE IF NOT EXISTS deliveries (key TEXT PRIMARY KEY, agent TEXT NOT NULL,
          fingerprint TEXT NOT NULL, delivery TEXT, status TEXT NOT NULL) WITHOUT ROWID`);
        db = connection;
      } catch { connection.close(); throw unavailable(); }
    }
    return db;
  };
  const list = async () => {
    const result = await cli(['list']);
    if (!isObject(result) || result.ok !== true || !Array.isArray(result.agents)) throw unavailable();
    return result.agents.flatMap((a: unknown) => {
      if (!isObject(a) || typeof a.id !== 'string' || !agentId.test(a.id) || typeof a.name !== 'string') return [];
      return [{ id: a.id, name: clip(oneLine(redact(a.name).text), 100), capabilities: ['queue_next_turn'] }];
    });
  };
  const requireAgent = async (id: string) => {
    if (!agentId.test(id) || !(await list()).some(a => a.id === id)) throw unavailable();
  };
  const verify = (data: unknown, agent: string, delivery?: string) => {
    if (!isObject(data) || !isObject(data.agent) || data.agent.id !== agent ||
        typeof data.status !== 'string' || !['queued', 'running', 'completed', 'cancelled', 'failed', 'interrupted'].includes(data.status)) throw unavailable();
    const id = delivery ? data.id : data.deliveryId;
    if (typeof id !== 'string' || !validId.test(id) || (delivery && delivery !== id)) throw unavailable();
    return { deliveryId: id, status: data.status,
      ...(typeof data.answer === 'string' ? { answer: clip(redact(data.answer).text, 8000) } : {}) };
  };
  return {
    list,
    async send(body: unknown) {
      if (!isObject(body) || body.access !== 'native' || typeof body.agentId !== 'string' ||
          typeof body.id !== 'string' || !validId.test(body.id) || typeof body.text !== 'string' ||
          !body.text.trim() || body.text.length > 20_000) throw new HttpError(400, 'Confirme o envio ao agente com as permissões do OpenBot.');
      const { id, agentId: agent, text } = body;
      await requireAgent(agent);
      const key = digest(id);
      const fingerprint = digest(text);
      const ledger = store();
      const row = ledger.prepare('SELECT * FROM deliveries WHERE key=?').get(key);
      if (row) {
        if (row.agent !== agent || row.fingerprint !== fingerprint) throw new HttpError(409, 'Identificador já usado para outra ordem.');
        return { deliveryId: row.delivery, status: row.status };
      }
      ledger.prepare("INSERT INTO deliveries VALUES (?,?,?,NULL,'unconfirmed')").run(key, agent, fingerprint);
      try {
        const result = verify(await cli(['run', agent, '-', '--id', 'aioffice-' + key], text), agent);
        ledger.prepare('UPDATE deliveries SET delivery=?,status=? WHERE key=?').run(result.deliveryId, result.status, key);
        return result;
      } catch {
        // O provedor pode já ter recebido. Nunca tentar de novo às cegas.
        return { status: 'unconfirmed' };
      }
    },
    async status(id: string) {
      const row = store().prepare('SELECT * FROM deliveries WHERE key=?').get(digest(id));
      if (!row) throw new HttpError(404, 'Ordem desconhecida.');
      if (!row.delivery) return { status: 'unconfirmed' };
      const agent = String(row.agent);
      await requireAgent(agent);
      const delivery = String(row.delivery);
      const result = verify(await cli(['status', agent, delivery]), agent, delivery);
      store().prepare('UPDATE deliveries SET status=? WHERE key=?').run(result.status, digest(id));
      return result;
    },
    close() { db?.close(); db = undefined; },
  };
}
