/**
 * Memória mínima para não repetir instruções reais depois de reiniciar. Nunca guarda
 * texto da ordem, pasta, conteúdo da aprovação, resposta ou saída do processo.
 */
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { Receipt, ReceiptState } from '@aioffice3/protocol';
import type { Registry } from './registry.ts';

const key = (id: string): string => createHash('sha256').update(id).digest('hex');
const notice = 'A central reiniciou. A fila e os pedidos de aprovação anteriores perderam a validade. Nada foi reenviado. Confira o histórico antes de repetir.';

export function openReceipts(file: string, registry: Registry, now: number) {
  const db = new DatabaseSync(file, { allowExtension: false });
  try {
    db.exec(`PRAGMA trusted_schema=OFF;
      CREATE TABLE IF NOT EXISTS instructions (
        key TEXT PRIMARY KEY, agent TEXT NOT NULL, target TEXT,
        state TEXT NOT NULL, at INTEGER NOT NULL, interrupted INTEGER NOT NULL DEFAULT 0
      ) WITHOUT ROWID;`);
    // Um programa pode ter começado antes de confirmar a entrega. Nunca prometer que não rodou.
    const interrupted = db.prepare(`UPDATE instructions SET state='unconfirmed', at=?, interrupted=1
      WHERE state IN ('accepted','queued','delivered') RETURNING agent,target`).all(now);
    const affected = new Set<string>();
    for (const row of interrupted) {
      if (typeof row.agent === 'string') affected.add(row.agent);
      if (typeof row.target === 'string') affected.add(row.target);
    }
    for (const id of affected) registry.append(id, { kind: 'command.receipt', at: now, text: notice });

    const find = db.prepare('SELECT state,at,target,interrupted FROM instructions WHERE key=?');
    const add = db.prepare("INSERT INTO instructions(key,agent,state,at) VALUES (?,?,'accepted',?)");
    const save = db.prepare('UPDATE instructions SET state=?,at=?,target=? WHERE key=?');
    return {
      get(commandId: string): Receipt | undefined {
        const row = find.get(key(commandId));
        if (!row) return;
        const state = row.state as ReceiptState;
        const at = Number(row.at);
        return { commandId, state, at, history: [{ state, at }],
          ...(typeof row.target === 'string' ? { continuedAs: row.target } : {}),
          ...(row.interrupted ? { reason: notice } : {}) };
      },
      reserve(id: string, agent: string, at: number) {
        // Antes de chamar o programa, inclusive para uma ordem que vai aguardar na fila.
        add.run(key(id), agent, at);
      },
      update(receipt: Receipt) {
        try {
          save.run(receipt.state, receipt.at, receipt.continuedAs ?? null, key(receipt.commandId));
        } catch {
          // A reserva inicial continua no disco. Uma falha de atualização não pode repetir a entrega.
          console.error('[hub] Não consegui atualizar o recibo no disco. Confira o histórico do agente.');
        }
      },
      close: () => db.close(),
    };
  } catch (error) {
    db.close();
    throw error;
  }
}
