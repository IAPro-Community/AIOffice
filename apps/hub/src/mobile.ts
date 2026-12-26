/** Somente a pasta do cliente móvel, nunca o aplicativo local ou seus mapas de código. */
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { extname, join, sep } from 'node:path';
import { BASE_HEADERS, HttpError } from './http.ts';

const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};

export function mobileRoot(path?: string) {
  try {
    if (path && lstatSync(path).isDirectory() && lstatSync(join(path, 'index.html')).isFile()) return realpathSync(path);
  } catch { /* A página ainda não está instalada. */ }
}

export function mobilePage(root: string, pathname: string, res: ServerResponse) {
  const name = pathname === '/' ? 'index.html' : pathname.slice(1);
  const type = mime[extname(name)];
  const missing = new HttpError(404, 'Página não encontrada.');
  if (!type || !name.split('/').every(segment => /^[a-zA-Z0-9_-][\w.-]*$/.test(segment))) throw missing;
  let data: Buffer;
  try {
    const file = realpathSync(join(root, name));
    if (!file.startsWith(root + sep) || !lstatSync(file).isFile()) throw missing;
    data = readFileSync(file);
  } catch { throw missing; }
  res.writeHead(200, { ...BASE_HEADERS, 'Content-Type': type, 'Content-Length': data.length,
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  });
  res.end(data);
}
