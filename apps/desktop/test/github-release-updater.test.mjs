import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fakeRelease, ROOT, sha256 } from './fake-release.mjs';
import { compareStableVersions, downloadVerifiedInstaller, fetchLatestAIOfficeRelease, LINUX_DEB, verifyDownloadedInstaller, WINDOWS_INSTALLER } from '../github-release-updater.mjs';

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aioffice-release-updater-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('the latest release is read for the Windows installer by default and for the Linux package on request', async () => {
  const { fetchImpl, files } = fakeRelease();
  const windows = await fetchLatestAIOfficeRelease(fetchImpl);
  assert.equal(windows.asset, WINDOWS_INSTALLER);
  assert.equal(windows.version, '3.1.0');
  assert.equal(windows.url, `${ROOT}/v3.1.0/${WINDOWS_INSTALLER}`);
  const linux = await fetchLatestAIOfficeRelease(fetchImpl, LINUX_DEB);
  assert.equal(linux.asset, LINUX_DEB);
  assert.equal(linux.url, `${ROOT}/v3.1.0/${LINUX_DEB}`);
  assert.equal(linux.digest, sha256(files[LINUX_DEB]));
  assert.equal(linux.size, files[LINUX_DEB].length);
  await assert.rejects(fetchLatestAIOfficeRelease(fetchImpl, 'outro.deb'), /Unknown AIOffice release asset/);
});

test('drafts, prereleases and releases without the package or its digest are refused', async () => {
  for (const change of [
    (p) => { p.draft = true; },
    (p) => { p.prerelease = true; },
    (p) => { p.tag_name = 'v3.1.0-beta.1'; },
    (p) => { p.assets = p.assets.filter((asset) => asset.name !== LINUX_DEB); },
    (p) => { delete p.assets.find((asset) => asset.name === LINUX_DEB).digest; },
    (p) => { p.assets.find((asset) => asset.name === LINUX_DEB).browser_download_url = 'https://example.com/AIOffice-Setup-Linux-x64.deb'; },
  ]) {
    const release = fakeRelease();
    change(release.payload);
    await assert.rejects(fetchLatestAIOfficeRelease(release.fetchImpl, LINUX_DEB));
  }
});

test('the Linux package is downloaded, checked against the release digest and kept under its own name', async (t) => {
  const dir = folder(t);
  const { fetchImpl, files, requests } = fakeRelease();
  const latest = await fetchLatestAIOfficeRelease(fetchImpl, LINUX_DEB);
  writeFileSync(join(dir, 'AIOffice-Setup-Linux-x64-3.0.0.deb'), 'pacote velho');
  writeFileSync(join(dir, 'AIOffice-Setup-2.4.7.exe'), 'instalador velho');
  const progress = [];
  const downloaded = await downloadVerifiedInstaller(latest, dir, fetchImpl, (value) => progress.push(value));
  assert.equal(downloaded.path, join(dir, 'AIOffice-Setup-Linux-x64-3.1.0.deb'));
  assert.deepEqual(readFileSync(downloaded.path), files[LINUX_DEB]);
  assert.equal(progress.at(-1), 100);
  // Pacotes de versões anteriores saem; sobra só o desta versão.
  assert.deepEqual(readdirSync(dir), ['AIOffice-Setup-Linux-x64-3.1.0.deb']);
  assert.equal(await verifyDownloadedInstaller(downloaded), true);

  // Segunda vez: o arquivo conferido é reaproveitado, sem baixar de novo.
  const before = requests.length;
  await downloadVerifiedInstaller(latest, dir, fetchImpl);
  assert.equal(requests.length, before);

  // Se o arquivo mudar depois da conferência, ele deixa de valer.
  writeFileSync(downloaded.path, 'pacote trocado!!');
  assert.equal(await verifyDownloadedInstaller(downloaded), false);
});

test('the Windows installer keeps its name and a package that does not match the digest is thrown away', async (t) => {
  const dir = folder(t);
  const good = fakeRelease();
  const windows = await downloadVerifiedInstaller(await fetchLatestAIOfficeRelease(good.fetchImpl), dir, good.fetchImpl);
  assert.equal(windows.path, join(dir, 'AIOffice-Setup-3.1.0.exe'));

  const other = folder(t);
  const tampered = fakeRelease({ served: { [LINUX_DEB]: Buffer.from('pacote do linuX') } });
  await assert.rejects(downloadVerifiedInstaller(await fetchLatestAIOfficeRelease(tampered.fetchImpl, LINUX_DEB), other, tampered.fetchImpl), /SHA-256/);
  assert.deepEqual(readdirSync(other), []);
});

test('versions compare as stable semantic versions', () => {
  assert.equal(compareStableVersions('3.0.0', '2.4.7'), 1);
  assert.equal(compareStableVersions('v3.0.0', '3.0.0'), 0);
  assert.equal(compareStableVersions('2.4.7', '3.0.0'), -1);
  assert.throws(() => compareStableVersions('3.0.0-beta', '3.0.0'));
});
