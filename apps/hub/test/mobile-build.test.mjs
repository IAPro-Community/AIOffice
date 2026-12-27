// Após npm run build, na raiz: npm run test:built (entra sozinho em npm run verify e na verificação automática).
// Integra a preferência do desktop, a central compilada e os arquivos da tela do celular.
// O programa que recebe --url só anota a porta de teste. Nenhuma conexão sai da máquina.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { hubEnvironment } from '../../desktop/paths.mjs';
import { featureEnvironment, readFeatures, settingsFile, writeFeatures } from '../../desktop/settings.mjs';

const host = '127.0.0.1';
const publicHost = 'ensaio-local.trycloudflare.com';
const entry = fileURLToPath(new URL('../dist/server.mjs', import.meta.url));

function call(port, path, { mobile = false, site = publicHost, token, body, expected = 200 } = {}) {
  const headers = mobile ? { Host: site, Origin: 'https://' + site } : { Origin: 'http://' + host + ':' + port };
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  return new Promise((resolve, reject) => {
    const req = request({ host, port, path, method: body ? 'POST' : 'GET', headers, signal: AbortSignal.timeout(2500) }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { text += chunk; });
      res.on('error', reject);
      res.on('end', () => {
        if (res.statusCode !== expected) return reject(new Error(path + ' recebeu ' + res.statusCode + ', esperado ' + expected));
        resolve(text);
      });
    });
    req.on('error', reject);
    req.end(body && JSON.stringify(body));
  });
}

test('desktop → central compilada → celular: página, pareamento, bloqueio do terminal, revogação e reabertura',
  { skip: process.platform === 'win32' && 'O processo simulado usa um executável com shebang.', timeout: 15000 }, async t => {
    const dir = mkdtempSync(join(tmpdir(), 'aioffice-mobile-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = settingsFile(dir);
    const fake = join(dir, 'tunel');
    writeFileSync(fake, '#!' + process.execPath + '\n' + `
      const target = process.argv[process.argv.indexOf('--url') + 1];
      const fs = require('node:fs');
      const prefix = fs.existsSync(__filename + '.target') ? 'novo-' : '';
      fs.writeFileSync(__filename + '.target', target);
      console.error('https://' + prefix + '${publicHost}');
      setInterval(() => {}, 500);
    `, { mode: 0o700 });
    const probe = createServer().listen(0, host);
    await once(probe, 'listening');
    const { port } = probe.address();
    await new Promise(resolve => probe.close(resolve));
    assert.equal(readFeatures(file).phone, false);
    writeFeatures(file, { phone: true, terminal: true });
    const npm = join(dir, 'npm-cli.js');
    writeFileSync(npm, "console.log(process.argv[2] === 'root' ? process.env.NPM_CONFIG_PREFIX : JSON.stringify('1.2.3'))");
    const env = hubEnvironment({ userDataDir: dir, port, env: {
      ...featureEnvironment(readFeatures(file)), HOME: dir, PATH: dir, AIOFFICE_V3_DEMO: '1',
      AIOFFICE_NPM_CLI: npm, AIOFFICE_MAESTRO_HOME: dir, NPM_CONFIG_PREFIX: join(dir, 'prefix'),
      AIOFFICE_V3_TALK: 'off', AIOFFICE_V3_CLAUDE_BIN: process.execPath, AIOFFICE_V3_CLOUDFLARED_BIN: fake,
      AIOFFICE_V3_AGY: 'off', AIOFFICE_V3_CLAUDE_DIR: 'off', AIOFFICE_V3_CODEX_DIR: 'off',
    } });
    const hub = spawn(process.execPath, [entry], { cwd: dir, env, stdio: ['ignore', 'pipe', 'inherit'] });
    const closed = once(hub, 'close');
    try {
      const ready = await Promise.race([once(hub.stdout, 'data', { signal: AbortSignal.timeout(5000) }), closed]);
      assert.match(String(ready[0]), /central ligada/);
      const local = async (name, body) => JSON.parse(await call(port, '/api/remote/' + name, { body }));
      const health = JSON.parse(await call(port, '/api/health'));
      assert.ok(health.features.includes('pty'), 'Terminal local indisponível na central compilada');
      const initial = await local('status');
      assert.ok(initial.available, initial.reason);
      assert.equal(initial.state, 'off');
      const open = async site => {
        await local('start', {});
        let status = await local('status');
        for (let i = 0; i < 100 && status.state === 'starting'; i++) {
          await wait(30);
          status = await local('status');
        }
        assert.equal(status.url, 'https://' + site);
      };
      await open(publicHost);
      const target = new URL(readFileSync(fake + '.target', 'utf8'));
      assert.equal(target.hostname, host);
      assert.notEqual(Number(target.port), port);
      const mobile = (path, options) => call(Number(target.port), path, { mobile: true, ...options });
      const html = await mobile('/');
      const page = new URL('../../office/dist/mobile/', import.meta.url);
      assert.ok(html === readFileSync(new URL('index.html', page), 'utf8'), 'Página diferente da versão móvel compilada');
      const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(m => new URL(m[1], target).pathname);
      for (const ext of ['.js', '.css']) assert.ok(assets.some(path => path.endsWith(ext)), 'Falta ' + ext);
      for (const path of assets) {
        const contents = await mobile(path);
        assert.ok(contents && contents === readFileSync(new URL(path.slice(1), page), 'utf8'), 'Arquivo móvel incorreto: ' + path);
      }
      await mobile('/api/agents', { expected: 403 });
      const { code } = await local('invite', { level: 'view' });
      const { id, token } = JSON.parse(await mobile('/api/pair', { body: { code }, expected: 201 }));
      assert.ok(JSON.parse(await mobile('/api/agents', { token })).agents.length);
      await mobile('/api/pty', { token, expected: 403 });
      await mobile('/api/maestro', { token, expected: 403 });
      await mobile('/api/maestro/install', { token, body: {}, expected: 403 });
      await local('revoke', { id });
      await mobile('/api/agents', { token, expected: 403 });
      const second = await local('invite', { level: 'chat' });
      const active = JSON.parse(await mobile('/api/pair', { body: second, expected: 201 }));
      await mobile('/api/agents', { token: active.token });
      await local('stop', {});
      await mobile('/', { expected: 403 });
      const site = 'novo-' + publicHost;
      await open(site);
      await mobile('/', { expected: 403 });
      await mobile('/api/agents', { site, token: active.token, expected: 403 });
      await mobile('/api/agents', { site, token, expected: 403 });
      const fresh = await local('invite', { level: 'view' });
      const current = JSON.parse(await mobile('/api/pair', { site, body: fresh, expected: 201 }));
      await mobile('/api/agents', { site, token: current.token });
      await local('stop', {});
    } finally {
      hub.kill();
      await closed;
    }
  });
