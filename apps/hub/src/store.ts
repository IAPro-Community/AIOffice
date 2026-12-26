/**
 * Escritórios e prédio em arquivos JSON, com revisão.
 * A central confere só o envelope (id, nome, tamanho); o conteúdo do documento é do editor.
 *
 *   <dados>/index.json            lista dos escritórios (nome, revisão, tamanho) e qual é o ativo
 *   <dados>/offices/<id>.json     documento de um escritório, como foi gravado
 *   <dados>/building.json         documento do prédio, com revisão
 *
 * Toda gravação vai para um arquivo temporário e é trocada de uma vez (rename).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BUILDING_MAX_BYTES, OFFICE_ID_PATTERN, OFFICE_MAX_BYTES, OFFICE_NAME_MAX,
  type BuildingMeta, type BuildingRecord, type OfficeMeta, type OfficeRecord, type OfficesResponse,
} from '@aioffice3/protocol';
import { HttpError, isObject } from './http.ts';

/** Teto de escritórios gravados, para a pasta de dados não crescer sem controle. */
export const OFFICE_MAX_COUNT = 100;

export interface Store {
  list(): OfficesResponse;
  get(id: string): OfficeRecord | null;
  save(id: string, body: unknown, now: number): OfficeMeta;
  remove(id: string): void;
  setActive(id: string): boolean;
  building(): BuildingRecord | null;
  saveBuilding(body: unknown, now: number): BuildingMeta;
}

function writeAtomic(file: string, data: string): void {
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, data, { mode: 0o600 });
  renameSync(tmp, file);
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

const isRevision = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

export function openStore(dir: string): Store {
  const officesDir = join(dir, 'offices');
  mkdirSync(officesDir, { recursive: true, mode: 0o700 });
  const indexFile = join(dir, 'index.json');
  const buildingFile = join(dir, 'building.json');
  const officeFile = (id: string): string => join(officesDir, `${id}.json`);

  const offices = new Map<string, OfficeMeta>();
  let activeId: string | null = null;

  // Abre o índice e confere com os arquivos que existem de fato.
  const saved = readJson(indexFile);
  if (isObject(saved) && Array.isArray(saved.offices)) {
    for (const raw of saved.offices) {
      if (!isObject(raw)) continue;
      const { id, name, revision, updatedAt, bytes } = raw;
      if (typeof id !== 'string' || !OFFICE_ID_PATTERN.test(id) || typeof name !== 'string' || !isRevision(revision) || revision < 1) continue;
      if (!existsSync(officeFile(id))) continue;
      offices.set(id, { id, name, revision, updatedAt: typeof updatedAt === 'number' ? updatedAt : 0, bytes: typeof bytes === 'number' ? bytes : 0 });
    }
    if (typeof saved.activeId === 'string' && offices.has(saved.activeId)) activeId = saved.activeId;
  }
  // Documento sem linha no índice (índice perdido): volta para a lista em vez de sumir.
  for (const entry of readdirSync(officesDir)) {
    if (!entry.endsWith('.json')) continue;
    const id = entry.slice(0, -5);
    if (!OFFICE_ID_PATTERN.test(id) || offices.has(id)) continue;
    const doc = readJson(officeFile(id));
    if (!isObject(doc)) continue;
    const stat = statSync(officeFile(id));
    offices.set(id, { id, name: typeof doc.name === 'string' && doc.name.trim() ? doc.name.trim().slice(0, OFFICE_NAME_MAX) : id, revision: 1, updatedAt: Math.round(stat.mtimeMs), bytes: stat.size });
  }
  if (!activeId) activeId = offices.keys().next().value ?? null;

  const writeIndex = (): void => writeAtomic(indexFile, JSON.stringify({ activeId, offices: [...offices.values()] }));

  const readBuilding = (): BuildingRecord | null => {
    // Só a ausência do arquivo autoriza criar com baseRevision 0.
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(buildingFile, 'utf8'));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw new HttpError(500, 'Não foi possível ler o prédio gravado. O arquivo foi preservado.');
    }
    if (!isObject(raw) || !isRevision(raw.revision) || raw.revision < 1 || typeof raw.updatedAt !== 'number' || !isObject(raw.doc)) {
      throw new HttpError(500, 'O registro do prédio está incompleto. O arquivo foi preservado.');
    }
    return { revision: raw.revision, updatedAt: raw.updatedAt, doc: raw.doc };
  };

  return {
    list: () => ({ offices: [...offices.values()], activeId }),

    get(id) {
      const meta = offices.get(id);
      if (!meta) return null;
      const doc = readJson(officeFile(id));
      return isObject(doc) ? { ...meta, doc } : null;
    },

    save(id, body, now) {
      if (!OFFICE_ID_PATTERN.test(id)) throw new HttpError(400, 'O identificador do escritório só pode ter letras minúsculas, números, _ e -.');
      if (!isObject(body)) throw new HttpError(400, 'O pedido de gravação veio em formato inesperado.');
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name || name.length > OFFICE_NAME_MAX) throw new HttpError(400, `O nome do escritório precisa ter de 1 a ${OFFICE_NAME_MAX} letras.`);
      if (!isRevision(body.baseRevision)) throw new HttpError(400, 'A revisão enviada não é um número válido.');
      if (!isObject(body.doc)) throw new HttpError(400, 'O documento do escritório precisa ser um objeto JSON.');
      const current = offices.get(id);
      const revision = current?.revision ?? 0;
      if (body.baseRevision !== revision) {
        throw new HttpError(409, current ? 'Este escritório foi gravado em outra janela depois que você abriu.' : 'Este escritório não existe mais na central.', { revision });
      }
      if (!current && offices.size >= OFFICE_MAX_COUNT) throw new HttpError(400, `A central guarda até ${OFFICE_MAX_COUNT} escritórios. Apague algum antes de criar outro.`);
      const data = JSON.stringify(body.doc);
      const bytes = Buffer.byteLength(data);
      if (bytes > OFFICE_MAX_BYTES) throw new HttpError(413, 'O escritório ficou grande demais para gravar. Imagens menores resolvem.');
      writeAtomic(officeFile(id), data);
      const meta: OfficeMeta = { id, name, revision: revision + 1, updatedAt: now, bytes };
      offices.set(id, meta);
      if (!activeId) activeId = id;
      writeIndex();
      return meta;
    },

    remove(id) {
      if (!offices.delete(id)) return;
      if (activeId === id) activeId = offices.keys().next().value ?? null;
      writeIndex();
      rmSync(officeFile(id), { force: true });
    },

    setActive(id) {
      if (!offices.has(id)) return false;
      if (activeId !== id) {
        activeId = id;
        writeIndex();
      }
      return true;
    },

    building: readBuilding,

    saveBuilding(body, now) {
      if (!isObject(body)) throw new HttpError(400, 'O pedido de gravação veio em formato inesperado.');
      if (!isRevision(body.baseRevision)) throw new HttpError(400, 'A revisão enviada não é um número válido.');
      if (!isObject(body.doc)) throw new HttpError(400, 'O documento do prédio precisa ser um objeto JSON.');
      const revision = readBuilding()?.revision ?? 0;
      if (body.baseRevision !== revision) {
        throw new HttpError(409, revision ? 'O prédio foi gravado em outra janela depois que você abriu.' : 'O prédio ainda não foi gravado na central.', { revision });
      }
      const doc = JSON.stringify(body.doc);
      if (Buffer.byteLength(doc) > BUILDING_MAX_BYTES) throw new HttpError(413, 'O documento do prédio ficou grande demais para gravar.');
      const meta: BuildingMeta = { revision: revision + 1, updatedAt: now };
      writeAtomic(buildingFile, `{"revision":${meta.revision},"updatedAt":${meta.updatedAt},"doc":${doc}}`);
      return meta;
    },
  };
}
