/** Registro local de comandos. Só uma central pode consumir a fila de uma pasta de dados. */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { Command, Receipt, ReceiptState } from '@aioffice3/protocol';
import type { Registry } from './registry.ts';
import { clip, oneLine, redact } from './redact.ts';

const key = (id: string): string => createHash('sha256').update(id).digest('hex');
const notice = 'A central reiniciou. Nada foi reenviado. Confira o histórico antes de repetir.';
const held = 'A central reiniciou. Nada foi reenviado. A instrução aguarda sua confirmação na fila.';
const expired = 'Pedido vencido após reinício da central. Peça de novo ao agente.';

export interface Pending {
  redacted?: boolean;
  command: Command;
  destination: string;
  at: number;
  expiresAt: number;
}

// A chave fica com o usuário do aplicativo. Protege a cópia isolada do banco, não a conta local.
function localCodec(file: string, db: DatabaseSync) {
  // Não substituir uma chave que se perdeu durante uma atualização.
  const forWrite = () => {
    const used = db.prepare('SELECT digest FROM queue_key').get();
    if (!used && !existsSync(file)) writeFileSync(file, randomBytes(32), { flag: 'wx', mode: 0o600, flush: true });
    const secret = readFileSync(file);
    const digest = createHash('sha256').update(secret).digest('hex');
    if (secret.length !== 32 || (used && used.digest !== digest)) throw new Error('Chave da fila inválida.');
    if (!used) db.prepare('INSERT INTO queue_key VALUES (?)').run(digest);
    return secret;
  };
  return {
    seal(id: string, item: unknown) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', forWrite(), iv);
      cipher.setAAD(Buffer.from(id));
      const body = Buffer.concat([cipher.update(JSON.stringify(item)), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), body]);
    },
    open<T>(id: string, data: Uint8Array): T {
      const cipher = createDecipheriv('aes-256-gcm', readFileSync(file), data.subarray(0, 12));
      cipher.setAAD(Buffer.from(id));
      cipher.setAuthTag(data.subarray(12, 28));
      return JSON.parse(Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString());
    },
  };
}

export function openReceipts(file: string, registry: Registry, now: number) {
  const db = new DatabaseSync(file, { allowExtension: false });
  const codec = localCodec(file + '.key', db);
  try {
    db.exec(`PRAGMA trusted_schema=OFF;
      PRAGMA locking_mode=EXCLUSIVE;
      PRAGMA synchronous=FULL;
      PRAGMA secure_delete=ON;
      BEGIN EXCLUSIVE;
      CREATE TABLE IF NOT EXISTS instructions (
        key TEXT PRIMARY KEY, agent TEXT NOT NULL, target TEXT,
        state TEXT NOT NULL, at INTEGER NOT NULL, interrupted INTEGER NOT NULL DEFAULT 0
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS queue_key (digest TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS pending (key TEXT UNIQUE NOT NULL, payload BLOB NOT NULL, deadline INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS approvals (hash TEXT PRIMARY KEY, agent TEXT NOT NULL, kind TEXT NOT NULL,
        at INTEGER NOT NULL, deadline INTEGER NOT NULL, state TEXT NOT NULL);
    `);
    const columns = db.prepare('PRAGMA table_info(instructions)').all();
    for (const name of ['history', 'reason']) {
      if (!columns.some(c => c.name === name)) db.exec('ALTER TABLE instructions ADD COLUMN ' + name + ' TEXT');
    }

    if (!db.prepare('PRAGMA table_info(approvals)').all().some(c => c.name === 'summary')) {
      db.exec('ALTER TABLE approvals ADD COLUMN summary BLOB');
    }

    const interrupted = db.prepare(`UPDATE instructions SET
      history=json_insert(coalesce(history,json_array(json_object('state',state,'at',at))), '$[#]', json_object('state','unconfirmed','at',?)),
      state='unconfirmed', at=?, interrupted=1, reason=CASE WHEN key IN (SELECT key FROM pending) THEN ? ELSE ? END
      WHERE state IN ('accepted','queued','delivered') RETURNING agent,target,reason`).all(now, now, held, notice);
    const lapsed = db.prepare("UPDATE approvals SET state='expired' WHERE state='pending' RETURNING agent,hash,summary").all();
    db.exec('COMMIT');
    for (const row of interrupted) {
      for (const id of new Set([row.agent, row.target])) {
        if (typeof id === 'string') registry.append(id, { kind: 'command.receipt', at: now, text: String(row.reason) });
      }
    }
    for (const row of lapsed) {
      let summary = '';
      try {
        if (row.summary instanceof Uint8Array) summary = codec.open<string>(String(row.hash), row.summary);
      } catch { /* Mesmo sem a chave, o aviso de vencimento é obrigatório. */ }
      registry.append(String(row.agent), { kind: 'approval.resolved', at: now, text: [expired, summary].filter(Boolean).join(' ') });
    }

    const find = db.prepare('SELECT * FROM instructions WHERE key=?');
    const add = db.prepare("INSERT INTO instructions(key,agent,state,at) VALUES (?,?,'accepted',?)");
    const save = db.prepare('UPDATE instructions SET state=?,at=?,target=?,history=?,reason=?,interrupted=0 WHERE key=?');
    const remove = db.prepare('DELETE FROM pending WHERE key=?');
    const expire = db.prepare(`UPDATE instructions SET state='expired',at=?,reason='A instrução venceu na fila.',
      history=json_insert(history, '$[#]', json_object('state','expired','at',?))
      WHERE interrupted=1 AND key IN (SELECT key FROM pending WHERE deadline<=?)`);
    const list = db.prepare('SELECT p.key,p.payload FROM pending p JOIN instructions i ON i.key=p.key WHERE i.interrupted=1 ORDER BY p.rowid');
    const purge = db.prepare("DELETE FROM pending WHERE key IN (SELECT key FROM instructions WHERE state='expired')");
    const expireHeld = (at: number) => {
      if (expire.run(at, at, at).changes) purge.run();
    };
    expireHeld(now);
    return {
      expireHeld,
      get(commandId: string): Receipt | undefined {
        const row = find.get(key(commandId));
        if (!row) return;
        const state = row.state as ReceiptState;
        const at = Number(row.at);
        const reason = row.reason ?? (row.interrupted ? notice : undefined);
        return { commandId, state, at, history: typeof row.history === 'string' ? JSON.parse(row.history) : [{ state, at }],
          ...(typeof row.target === 'string' ? { continuedAs: row.target } : {}),
          ...(reason ? { reason: String(reason) } : {}) };
      },
      reserve(id: string, agent: string, at: number) {
        add.run(key(id), agent, at);
      },
      update(receipt: Receipt) {
        try {
          const id = key(receipt.commandId);
          if (receipt.state !== 'queued') remove.run(id);
          save.run(receipt.state, receipt.at, receipt.continuedAs ?? null, JSON.stringify(receipt.history),
            receipt.reason ? redact(receipt.reason).text : null, id);
        } catch {
          console.error('[hub] Não consegui atualizar o recibo no disco. Confira o histórico do agente.');
        }
      },
      enqueue(item: Pending) {
        const id = key(item.command.id);
        const view = redact(item.command.text ?? '');
        const payload = { ...item, command: { ...item.command, text: view.text }, redacted: view.redacted };
        db.prepare('INSERT INTO pending VALUES (?,?,?)').run(id, codec.seal(id, payload), item.expiresAt);
      },
      // Antes de abrir o programa: mesmo uma queda entre spawn e "started" não autoriza nova entrega.
      claim(id: string) {
        return remove.run(key(id)).changes === 1;
      },
      recovery(at: number) {
        expireHeld(at);
        return list.all().map(row => codec.open<Pending>(String(row.key), row.payload as Uint8Array));
      },
      approval(hash: string, agent: string, kind: string, at: number, deadline: number, text: string) {
        const summary = codec.seal(hash, clip(oneLine(redact(text).text), 300));
        db.prepare("INSERT INTO approvals VALUES (?,?,?,?,?,'pending',?)").run(hash, agent, kind, at, deadline, summary);
      },
      resolve(hash: string, state: string) {
        return db.prepare("UPDATE approvals SET state=?,summary=NULL WHERE hash=? AND state='pending'").run(state, hash).changes === 1;
      },
      expired(hash: string) {
        return !!db.prepare("SELECT 1 FROM approvals WHERE hash=? AND state='expired'").get(hash);
      },
      close: () => db.close(),
    };
  } catch (error) {
    db.close();
    throw error;
  }
}

export type Journal = ReturnType<typeof openReceipts>;
