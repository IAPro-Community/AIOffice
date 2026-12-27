// Confere a extensão antes de testar ou empacotar: manifesto, identidade, arquivos e sintonia com a central.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ACTIVITY_KINDS, ACTIVITY_LABELS, normalizePreferences } from './activity-kinds.js';
import { MIN_MAJOR } from './hub-client.js';
import { QUOTA_WINDOW_KINDS, mapStatus } from './hub-map.js';

const extensionDir = path.dirname(fileURLToPath(import.meta.url));
const repoDir = path.resolve(extensionDir, '..', '..');
const read = (file) => readFile(path.join(extensionDir, file));
const fail = (message) => { throw new Error(message); };

/** Arquivos que vão para dentro do pacote, sem os de desenvolvimento. */
export const SHIPPED_FILES = Object.freeze([
  'manifest.json',
  'service-worker.js',
  'sidepanel.html',
  'sidepanel.css',
  'sidepanel.js',
  'activity-kinds.js',
  'agent-identity.js',
  'avatar-fallback.js',
  'avatar-renderer.js',
  'feed-view.js',
  'hub-client.js',
  'hub-map.js',
  'hub-sync.js',
  'office-state.js',
  'icon-16.png',
  'icon-32.png',
  'icon-48.png',
  'icon-128.png',
]);
export const OFFICIAL_EXTENSION_ID = 'kcapmchomgbpjgdfdijhlnnjehmhdfdc';

function listFromSource(source, name) {
  const block = source.match(new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\] as const`));
  if (!block) fail(`${name} não encontrado no protocolo.`);
  return [...block[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
}

export function extensionIdFromKey(key) {
  const hash = createHash('sha256').update(Buffer.from(key || '', 'base64')).digest('hex').slice(0, 32);
  return hash.replace(/[0-9a-f]/g, (digit) => String.fromCharCode('a'.charCodeAt(0) + Number.parseInt(digit, 16)));
}

export async function validateExtension() {
  const manifest = JSON.parse(await read('manifest.json'));
  const rootPackage = JSON.parse(await readFile(path.join(repoDir, 'package.json'), 'utf8'));
  const ownPackage = JSON.parse(await read('package.json'));

  if (manifest.manifest_version !== 3) fail('O manifesto precisa ser da versão 3.');
  if (manifest.version !== rootPackage.version || ownPackage.version !== rootPackage.version) {
    fail(`A versão da extensão (${manifest.version}) precisa ser a do AIOffice (${rootPackage.version}).`);
  }
  // nativeMessaging: só para o ajudante do próprio aplicativo ligar, abrir e parar o AIOffice (como na 2.x).
  const permissions = ['sidePanel', 'notifications', 'alarms', 'storage', 'nativeMessaging'];
  if (JSON.stringify([...manifest.permissions].sort()) !== JSON.stringify([...permissions].sort())) {
    fail(`Permissões inesperadas no manifesto: ${manifest.permissions.join(', ')}.`);
  }
  if (JSON.stringify(manifest.host_permissions) !== JSON.stringify(['http://127.0.0.1/*'])) {
    fail('A extensão só pode falar com este computador (http://127.0.0.1/*).');
  }
  for (const forbidden of ['optional_permissions', 'optional_host_permissions', 'content_scripts', 'externally_connectable', 'web_accessible_resources']) {
    if (manifest[forbidden]) fail(`O manifesto não deve declarar ${forbidden}.`);
  }
  if (manifest.background?.service_worker !== 'service-worker.js' || manifest.background?.type !== 'module') fail('Fundo da extensão divergente no manifesto.');
  if (manifest.side_panel?.default_path !== 'sidepanel.html') fail('Painel lateral divergente no manifesto.');

  const sources = new Map();
  for (const file of SHIPPED_FILES) sources.set(file, await read(file).catch(() => fail(`Arquivo da extensão ausente: ${file}. Rode npm run build nesta pasta.`)));
  for (const [file, content] of sources) {
    if (!/\.(js|html)$/.test(file) || file === 'avatar-renderer.js') continue;
    const text = content.toString('utf8');
    for (const match of text.matchAll(/(?:from\s+|import\s+|src=|href=)['"](\.\/)?([\w./-]+\.(?:js|css|svg|png))['"]/g)) {
      if (!SHIPPED_FILES.includes(match[2])) fail(`${file} usa ${match[2]}, que não vai no pacote.`);
    }
    if (/\beval\(|new Function\(/.test(text)) fail(`${file} usa um recurso que a extensão 3 não tem.`);
    // O ajudante do aplicativo só é chamado pelo fundo da extensão, e só pelo nome oficial.
    if (file !== 'service-worker.js' && /connectNative|sendNativeMessage/.test(text)) fail(`${file} não pode chamar o ajudante do aplicativo.`);
  }

  // O painel compara esta marca com o manifesto para saber se o Chrome ainda está rodando um fundo antigo.
  const build = sources.get('service-worker.js').toString('utf8').match(/^const BUILD = '([^']+)';$/m)?.[1];
  if (build !== manifest.version) fail(`A marca de versão do fundo (${build}) não bate com o manifesto (${manifest.version}).`);

  // Visto no Chrome de verdade: com ícone SVG a notificação criada pelo fundo é recusada inteira.
  if (/\.svg['"`]/.test(sources.get('service-worker.js').toString('utf8'))) fail('O fundo da extensão não pode usar imagem SVG (as notificações deixam de aparecer).');

  for (const size of ['16', '32', '48', '128']) {
    const iconPath = manifest.icons?.[size];
    if (!iconPath || manifest.action?.default_icon?.[size] !== iconPath) fail(`Ícone ausente ou divergente no manifesto (${size}px).`);
    const icon = sources.get(iconPath);
    if (!icon?.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) fail(`O ícone de ${size}px não é um PNG válido.`);
    if (icon.readUInt32BE(16) !== Number(size) || icon.readUInt32BE(20) !== Number(size)) fail(`Tamanho errado no ícone de ${size}px.`);
  }

  // A identidade não muda da 2.x para a 3.x: é ela que mantém as preferências do usuário e que a central reconhece.
  const extensionId = extensionIdFromKey(manifest.key);
  if (extensionId !== OFFICIAL_EXTENSION_ID) fail(`A chave do manifesto gera outra identidade (${extensionId}).`);
  const hubSource = await readFile(path.join(repoDir, 'apps', 'hub', 'src', 'app.ts'), 'utf8');
  if (!hubSource.includes(`'chrome-extension://${extensionId}'`)) fail('A central não reconhece a identidade desta extensão.');

  const hubPackage = JSON.parse(await readFile(path.join(repoDir, 'apps', 'hub', 'package.json'), 'utf8'));
  if (!(Number.parseInt(hubPackage.version, 10) >= MIN_MAJOR)) fail(`A extensão pede o AIOffice ${MIN_MAJOR} ou mais novo, e a central se diz ${hubPackage.version}.`);

  const protocolApi = await readFile(path.join(repoDir, 'packages', 'protocol', 'src', 'api.ts'), 'utf8');
  const protocolAgents = await readFile(path.join(repoDir, 'packages', 'protocol', 'src', 'agents.ts'), 'utf8');
  const windowKinds = listFromSource(protocolApi, 'QUOTA_WINDOW_KINDS');
  if (JSON.stringify([...windowKinds].sort()) !== JSON.stringify([...QUOTA_WINDOW_KINDS].sort())) fail('As janelas de cota da extensão divergem do protocolo.');
  const panelSource = sources.get('sidepanel.js').toString('utf8');
  for (const kind of windowKinds) if (!panelSource.includes(`key: '${kind}'`)) fail(`O painel não tem rótulo para a janela de cota ${kind}.`);
  const mapSource = sources.get('hub-map.js').toString('utf8');
  for (const kind of listFromSource(protocolAgents, 'TIMELINE_KINDS')) {
    if (mapSource.split(`case '${kind}':`).length < 3) fail(`A extensão não trata o evento ${kind} no feed e na conversa.`);
  }
  for (const status of listFromSource(protocolAgents, 'AGENT_STATUSES')) {
    if (status !== 'offline' && mapStatus(status) === 'offline') fail(`A extensão não conhece o estado ${status}.`);
  }

  if (ACTIVITY_KINDS.some((kind) => !ACTIVITY_LABELS[kind])) fail('Há tipo de atividade sem rótulo.');
  const defaults = normalizePreferences();
  if (ACTIVITY_KINDS.some((kind) => defaults.activityKinds[kind] !== true)) fail('Todos os tipos de atividade devem vir ativos por padrão.');
  if (defaults.includeDetails !== false) fail('Os detalhes nas notificações devem vir desligados por padrão.');

  return { extensionId, version: manifest.version, files: SHIPPED_FILES.length, permissions: manifest.permissions.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await validateExtension();
  console.log(`Extensão ${result.version} validada: ${result.files} arquivos, ${result.permissions} permissões, identidade ${result.extensionId}.`);
}
