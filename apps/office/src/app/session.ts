/**
 * Gravação do escritório. O editor avisa a cada mudança; aqui a gravação é agrupada,
 * repetida se falhar e protegida contra duas janelas editando ao mesmo tempo.
 *
 * Enquanto a mudança não chega à central, uma cópia fica no navegador. Se a aba
 * fechar antes da hora, essa cópia é retomada na próxima abertura.
 */
import { OFFICE_ID_PATTERN } from '@aioffice3/protocol';
import { ApiFailure, type OfficeApi } from './api.ts';
import type { EditorHandle, OfficeDoc, SaveState } from './contracts.ts';

const BACKUP_KEY = 'aioffice3.unsaved.v1';
const SAVE_DELAY_MS = 800;
const RETRY_MS = 5000;

interface Backup {
  id: string;
  baseRevision: number;
  doc: Record<string, unknown>;
}

export interface OfficeSession {
  /** Documento para abrir o editor; `undefined` = escritório novo. */
  readonly initialDoc: Record<string, unknown> | undefined;
  attach(editor: EditorHandle): void;
  onDocChange(doc: OfficeDoc): void;
  state(): SaveState;
  detail(): string | undefined;
  subscribe(listener: () => void): () => void;
  resolveConflict(choice: 'reload' | 'overwrite'): Promise<void>;
  flush(): void;
  /** Id do escritório (andar) aberto agora. */
  id(): string;
  /** Grava o que falta e espera terminar. `false` se não deu (erro ou conflito): não troque de andar. */
  settle(): Promise<boolean>;
  /** Abre outro escritório gravado no editor. Chame só depois de `settle()` dar `true`. */
  open(officeId: string, how?: { travel?: 'up' | 'down' }): Promise<boolean>;
  /** Abre no editor um escritório novo, ainda não gravado, e grava. Chame só depois de `settle()` dar `true`. */
  adopt(doc: OfficeDoc): Promise<boolean>;
}

function readBackup(): Backup | null {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(BACKUP_KEY) ?? 'null');
    if (raw && typeof raw === 'object') {
      const b = raw as Partial<Backup>;
      if (typeof b.id === 'string' && typeof b.baseRevision === 'number' && b.doc && typeof b.doc === 'object') return b as Backup;
    }
  } catch {
    // Cópia ilegível: ignora.
  }
  return null;
}

export async function openOfficeSession(api: OfficeApi): Promise<OfficeSession> {
  const loaded = await api.loadActive();
  const backup = api.link === 'hub' ? readBackup() : null;
  const loadedId = loaded && typeof loaded.doc.id === 'string' ? loaded.doc.id : '';
  // A cópia só vale se foi feita em cima da versão que a central ainda tem.
  const resume = backup && (loaded ? backup.id === loadedId && backup.baseRevision === loaded.revision : backup.baseRevision === 0) ? backup : null;

  let id = resume?.id ?? loadedId;
  let revision = resume ? resume.baseRevision : loaded?.revision ?? 0;
  let pending: OfficeDoc | null = null;
  let last: OfficeDoc | null = null;
  let saving = false;
  let muted = false;
  let timer = 0;
  let state: SaveState = 'saved';
  let detail: string | undefined = api.link === 'local' ? 'Gravado só neste navegador (central desligada).' : undefined;
  let conflict: { doc: OfficeDoc; revision: number } | null = null;
  let editor: EditorHandle | null = null;
  const listeners = new Set<() => void>();

  const setState = (next: SaveState, text?: string): void => {
    state = next;
    detail = text ?? (next === 'saved' && api.link === 'local' ? 'Gravado só neste navegador (central desligada).' : undefined);
    editor?.setSaveState(next, detail);
    listeners.forEach((fn) => fn());
  };
  const keepBackup = (doc: OfficeDoc | null): void => {
    if (api.link !== 'hub') return;
    try {
      if (doc) localStorage.setItem(BACKUP_KEY, JSON.stringify({ id: doc.id, baseRevision: doc.id === id ? revision : 0, doc } satisfies Backup));
      else localStorage.removeItem(BACKUP_KEY);
    } catch {
      // Sem espaço para a cópia: a gravação na central segue normalmente.
    }
  };
  let active: Promise<void> | null = null;
  const run = (): Promise<void> => (active ??= save().finally(() => { active = null; }));
  const schedule = (ms: number): void => {
    clearTimeout(timer);
    timer = window.setTimeout(() => void run(), ms);
  };

  async function save(): Promise<void> {
    if (saving || !pending || conflict) return;
    const doc = pending;
    pending = null;
    if (!OFFICE_ID_PATTERN.test(doc.id)) {
      setState('error', 'O escritório está com um identificador inválido. Exporte o arquivo e avise o suporte.');
      return;
    }
    if (doc.id !== id) {
      id = doc.id;
      revision = 0;
    }
    const creating = revision === 0;
    saving = true;
    setState('saving');
    try {
      const result = await api.save(doc, revision);
      if (result.ok) {
        revision = result.revision;
        if (creating) await api.setActive(id).catch(() => undefined);
        if (pending) {
          keepBackup(pending);
          setState('dirty');
          schedule(SAVE_DELAY_MS);
        } else {
          keepBackup(null);
          setState('saved');
        }
      } else {
        conflict = { doc: pending ?? doc, revision: result.revision };
        pending = null;
        setState('conflict', 'Este escritório foi alterado em outra janela.');
      }
    } catch (err) {
      pending = pending ?? doc;
      const text = err instanceof ApiFailure ? err.message : 'Não consegui gravar. Tentando de novo…';
      setState('error', text);
      schedule(RETRY_MS);
    } finally {
      saving = false;
    }
  }

  const session: OfficeSession = {
    initialDoc: resume?.doc ?? loaded?.doc,
    attach(handle) {
      editor = handle;
      handle.setSaveState(state, detail);
      // Retomando uma cópia não gravada: manda para a central agora.
      if (resume && !pending) session.onDocChange(handle.getDoc());
    },
    onDocChange(doc) {
      if (muted || doc === last) return;
      last = doc;
      if (conflict) {
        conflict = { ...conflict, doc };
        keepBackup(doc);
        return;
      }
      pending = doc;
      keepBackup(doc);
      if (state !== 'saving') setState('dirty');
      schedule(api.link === 'local' ? 0 : SAVE_DELAY_MS);
    },
    state: () => state,
    detail: () => detail,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async resolveConflict(choice) {
      if (!conflict) return;
      const held = conflict;
      if (choice === 'overwrite') {
        conflict = null;
        revision = held.revision;
        pending = held.doc;
        await run();
        return;
      }
      try {
        const fresh = await api.load(id);
        if (!fresh) throw new Error('missing');
        muted = true;
        const ok = editor?.replaceDoc(fresh.doc) ?? false;
        muted = false;
        if (!ok) throw new Error('invalid');
        conflict = null;
        revision = fresh.revision;
        last = editor?.getDoc() ?? null;
        keepBackup(null);
        setState('saved');
      } catch {
        muted = false;
        setState('conflict', 'Não consegui carregar a versão gravada. Tente de novo ou mantenha a sua.');
      }
    },
    flush() {
      if (pending && !saving) {
        clearTimeout(timer);
        void run();
      }
    },
    id: () => editor?.getDoc().id || id,
    async settle() {
      for (let round = 0; round < 4; round++) {
        if (conflict) return false;
        if (active) {
          await active;
          continue;
        }
        if (!pending) return state === 'saved';
        clearTimeout(timer);
        await run();
        if (state === 'error') return false;
      }
      return false;
    },
    async open(officeId, how) {
      if (!editor || pending || active || conflict) return false;
      const fresh = await api.load(officeId);
      if (!fresh) return false;
      muted = true;
      let ok = false;
      try {
        ok = editor.replaceDoc(fresh.doc, how);
      } finally {
        muted = false;
      }
      if (!ok) return false;
      id = officeId;
      revision = fresh.revision;
      last = editor.getDoc();
      keepBackup(null);
      setState('saved');
      await api.setActive(officeId).catch(() => undefined);
      return true;
    },
    async adopt(doc) {
      if (!editor || pending || active || conflict || !OFFICE_ID_PATTERN.test(doc.id)) return false;
      muted = true;
      let ok = false;
      try {
        ok = editor.replaceDoc(doc);
      } finally {
        muted = false;
      }
      if (!ok) return false;
      const opened = editor.getDoc();
      id = opened.id;
      revision = 0;
      last = opened;
      pending = opened;
      keepBackup(opened);
      await run();
      return true;
    },
  };

  addEventListener('pagehide', () => session.flush());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) session.flush();
  });
  return session;
}
