/** Projeto de um agente, tirado da pasta de trabalho da sessão. */
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { posix, sep, win32 } from 'node:path';

const idOf = (path: string) => 'p_' + createHash('sha256').update(path).digest('hex').slice(0, 12);

export interface Project {
  /** Chaves internas da 2.x. Apelidos ignoravam a caixa em todo sistema, personagens só no Windows. */
  aliasId: string;
  roomId: string;
  projectId: string;
  projectName: string;
}

/**
 * `projectId` é um resumo curto da pasta: igual para a mesma pasta, seguro para URL,
 * e não revela o caminho. `projectName` é só o nome da última pasta.
 */
export function projectOf(cwd: string | undefined): Project | undefined {
  if (!cwd) return undefined;
  // Normalização lexical, sem consultar o disco nem depender da pasta da central.
  const path = /^(?:[a-z]:[\\/]|\\\\)/i.test(cwd) ? win32 : posix;
  const normalized = path.normalize(cwd);
  const root = path.parse(normalized).root;
  const clean = normalized === root ? root : normalized.replace(/[\\/]+$/, '');
  const name = normalized === root ? 'Raiz' : posix.basename(clean.replaceAll('\\', '/'));
  if (!name) return undefined;
  // Pasta de trabalho de um agente do OpenBot: o nome é um código comprido. Fica só o começo dele.
  const openbot = /^agent-([0-9a-f]{4})[0-9a-f]{4}-[0-9a-f]{4}-/.exec(name);
  const projectId = idOf(clean), aliasId = idOf(clean.toLowerCase());
  return { projectId, aliasId, roomId: path === win32 ? aliasId : projectId, projectName: openbot ? `agente ${openbot[1]}` : name.slice(0, 60) };
}

/** O caminho está dentro da pasta? A barra `/` vale sempre; a `\` só no Windows, porque no Linux ela pode fazer parte de um nome. */
const inside = (path: string, dir: string): boolean => {
  const next = path[dir.length];
  return path.startsWith(dir) && (next === '/' || (sep === '\\' && next === '\\'));
};

/** Caminho curto para mostrar: relativo à pasta do projeto, ou com `~` no lugar da pasta do usuário. */
export function shortPath(path: string, cwd?: string): string {
  if (cwd && inside(path, cwd)) return path.slice(cwd.length + 1);
  const home = homedir();
  if (home && inside(path, home)) return `~${path.slice(home.length)}`;
  return path;
}
