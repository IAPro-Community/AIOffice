import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { configuredPort, DATA_FOLDER, HUB_PORT_DEFAULT, hubDataDir, hubEnvironment, isHubHealth, pickHubPort } from '../paths.mjs';

test('the hub data lives in its own folder inside the application data, next to the 2.x files', () => {
  const userData = resolve('/tmp/aioffice-user-data');
  assert.equal(DATA_FOLDER, 'office3');
  assert.equal(hubDataDir(userData), join(userData, 'office3'));
  assert.equal(hubDataDir(userData, { AIOFFICE_V3_DATA: '  ' }), join(userData, 'office3'));
  assert.equal(hubDataDir(userData, { AIOFFICE_V3_DATA: '/srv/offices' }), resolve('/srv/offices'));
});

test('the hub receives its port and data folder and keeps the rest of the environment', () => {
  const env = hubEnvironment({ userDataDir: '/tmp/aioffice-user-data', port: 4901, env: { PATH: '/usr/bin', AIOFFICE_V3_DEMO: '0' } });
  assert.equal(env.AIOFFICE_V3_PORT, '4901');
  assert.equal(env.AIOFFICE_V3_DATA, join(resolve('/tmp/aioffice-user-data'), 'office3'));
  assert.equal(env.AIOFFICE_DESKTOP, '1');
  assert.equal(env.PATH, '/usr/bin');
  assert.equal(env.AIOFFICE_V3_DEMO, '0');
});

test('only a valid port number is accepted from the configuration', () => {
  assert.equal(configuredPort('4900'), 4900);
  assert.equal(configuredPort(undefined), HUB_PORT_DEFAULT);
  assert.equal(configuredPort('0'), HUB_PORT_DEFAULT);
  assert.equal(configuredPort('70000'), HUB_PORT_DEFAULT);
  assert.equal(configuredPort('4850; rm -rf /'), HUB_PORT_DEFAULT);
});

test('an explicit port wins; otherwise a busy default port gives way to a free one', async () => {
  assert.equal(await pickHubPort({ AIOFFICE_V3_PORT: '4999' }), 4999);
  const busy = createServer();
  const busyDefault = await new Promise((done) => {
    busy.once('error', () => done(false));
    busy.listen(HUB_PORT_DEFAULT, '127.0.0.1', () => done(true));
  });
  try {
    const port = await pickHubPort({});
    assert.notEqual(port, HUB_PORT_DEFAULT);
    assert.ok(port > 0 && port <= 65535);
  } finally {
    if (busyDefault) await new Promise((done) => busy.close(done));
  }
});

test('only the AIOffice hub counts as a healthy answer', () => {
  assert.equal(isHubHealth({ ok: true, name: 'aioffice-hub', version: '3.0.0' }), true);
  assert.equal(isHubHealth({ ok: true, name: 'other-service' }), false);
  assert.equal(isHubHealth({ ok: false, name: 'aioffice-hub' }), false);
  assert.equal(isHubHealth(undefined), false);
  assert.equal(isHubHealth('ok'), false);
});
