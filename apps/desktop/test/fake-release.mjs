// Apoio dos testes de atualização: uma release de mentira e a rede que a entrega.
import { createHash } from 'node:crypto';
import { LINUX_DEB, WINDOWS_INSTALLER } from '../github-release-updater.mjs';

const API = 'https://api.github.com/repos/IAPro-Community/AIOffice/releases/latest';
export const ROOT = 'https://github.com/IAPro-Community/AIOffice/releases/download';
export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** Uma release de mentira com os dois pacotes e uma rede que só entrega o que a release anuncia. */
export function fakeRelease({ tag = 'v3.1.0', exe = Buffer.from('instalador do windows'), deb = Buffer.from('pacote do linux'), served = {} } = {}) {
  const files = { [WINDOWS_INSTALLER]: exe, [LINUX_DEB]: deb };
  const payload = {
    tag_name: tag,
    draft: false,
    prerelease: false,
    assets: Object.entries(files).map(([name, data]) => ({ name, size: data.length, digest: `sha256:${sha256(data)}`, browser_download_url: `${ROOT}/${tag}/${name}` })),
  };
  const requests = [];
  const fetchImpl = async (url) => {
    requests.push(url);
    if (url === API) return { ok: true, status: 200, url: API, json: async () => payload };
    for (const [name, data] of Object.entries(files)) {
      if (url === `${ROOT}/${tag}/${name}`) {
        const body = served[name] ?? data;
        return new Response(body, { status: 200, headers: { 'content-length': String(body.length) } });
      }
    }
    return new Response('', { status: 404 });
  };
  return { payload, fetchImpl, requests, files };
}
