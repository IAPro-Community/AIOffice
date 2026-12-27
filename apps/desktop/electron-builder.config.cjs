// Empacotamento do aplicativo de computador.
// appId, nome do produto, canal e nomes dos arquivos são os mesmos da linha 2.x de propósito:
// é isso que faz o atualizador de quem tem a 2.4.x instalada reconhecer e instalar a 3.x.
const path = require('node:path');
const { existsSync, realpathSync } = require('node:fs');
const requireSigning = process.env.AIOFFICE_REQUIRE_SIGNING === '1';
const windowsPublisher = process.env.AIOFFICE_WINDOWS_PUBLISHER_NAME?.trim();
const brand = 'packages/pixel-art/client/public/assets/brand';
const windowsIcon = `${brand}/icon.ico`;
const pngIcon = `${brand}/icon-512.png`;

// O npm vai junto do aplicativo (como na 2.x): é com ele que o AIOffice instala e atualiza o Codex CLI e o
// Claude Code na pasta privada, e que a central confere o Orquestrador-Maestro, sem depender de Node instalado.
function findNpm() {
  const fromCaller = process.env.npm_execpath;
  const candidates = [
    // `npm run ...` e `npx ...` deixam aqui o caminho de quem chamou, dentro da pasta `bin` do npm.
    fromCaller && /(?:^|[\\/])np[mx]-cli\.js$/i.test(fromCaller) ? path.resolve(path.dirname(fromCaller), '..') : undefined,
    // Sem isso, o npm que acompanha o Node em uso.
    path.resolve(path.dirname(process.execPath), '..', 'lib', 'node_modules', 'npm'),
    path.resolve(path.dirname(process.execPath), 'node_modules', 'npm'),
  ];
  // Por último, o `npm` que o terminal acharia (no Linux e no macOS ele é um atalho para `bin/npm-cli.js`).
  const pathKey = Object.keys(process.env).find((key) => key.toLowerCase() === 'path');
  for (const dir of (pathKey ? process.env[pathKey] : '').split(path.delimiter).filter(Boolean)) {
    try {
      const real = realpathSync(path.join(dir, 'npm'));
      if (/(?:^|[\\/])npm-cli\.js$/i.test(real)) candidates.push(path.resolve(path.dirname(real), '..'));
    } catch { /* esta pasta não tem npm */ }
    candidates.push(path.join(dir, 'node_modules', 'npm'));
  }
  return candidates.find((dir) => dir && existsSync(path.join(dir, 'bin', 'npm-cli.js')) && existsSync(path.join(dir, 'node_modules')));
}
const bundledNpm = findNpm();
if (!bundledNpm) {
  throw new Error('Não achei um npm completo para acompanhar o aplicativo. Monte o instalador com `npm run desktop:package` (ou outro script npm).');
}

if (requireSigning && !process.env.CSC_LINK) {
  throw new Error('AIOFFICE_REQUIRE_SIGNING=1 but CSC_LINK is missing; refusing to produce an unsigned release.');
}
if (requireSigning && process.platform === 'win32' && !windowsPublisher) {
  throw new Error('Set AIOFFICE_WINDOWS_PUBLISHER_NAME to the verified Authenticode certificate publisher before building a Windows release.');
}
if (requireSigning && process.platform === 'darwin' && !(process.env.APPLE_API_KEY && process.env.APPLE_API_KEY_ID && process.env.APPLE_API_ISSUER)) {
  throw new Error('Signed macOS releases require APPLE_API_KEY, APPLE_API_KEY_ID, and APPLE_API_ISSUER for notarization.');
}

module.exports = {
  appId: 'community.iapro.aioffice',
  productName: 'AIOffice',
  extraMetadata: {
    aiofficeRelease: {
      signed: requireSigning,
      ...(windowsPublisher ? { windowsPublisherName: windowsPublisher } : {}),
    },
  },
  artifactName: '${productName}-${version}-${os}-${arch}.${ext}',
  asar: true,
  // A central roda num processo auxiliar e acha a tela e a própria versão por caminhos relativos,
  // então esses arquivos ficam fora do pacote compactado.
  asarUnpack: [
    'apps/hub/dist/**/*',
    'apps/hub/package.json',
    'apps/office/dist/**/*',
    'apps/desktop/hub-service.mjs',
    // O que o processo auxiliar importa precisa estar no disco ao lado dele.
    'apps/desktop/port-memory.mjs',
    'apps/desktop/paths.mjs',
    // Ajudante da extensão do Chrome: roda fora do aplicativo, com o executável em modo Node.
    'apps/desktop/native-host.mjs',
    'apps/desktop/native-messaging.mjs',
    // Terminal interativo: a central carrega estas três peças do disco, e a node-pty traz um binário.
    'node_modules/node-pty/**/*',
    'node_modules/@xterm/headless/**/*',
    'node_modules/@xterm/addon-serialize/**/*',
    pngIcon,
  ],
  files: [
    'package.json',
    'LICENSE',
    'apps/desktop/bootstrap.cjs',
    'apps/desktop/main.mjs',
    'apps/desktop/preload.cjs',
    'apps/desktop/hub-service.mjs',
    'apps/desktop/paths.mjs',
    'apps/desktop/port-memory.mjs',
    'apps/desktop/native-host.mjs',
    'apps/desktop/native-messaging.mjs',
    'apps/desktop/previous-browser.mjs',
    'apps/desktop/provider-tools.mjs',
    'apps/desktop/provider-login.mjs',
    'apps/desktop/security.mjs',
    'apps/desktop/settings.mjs',
    'apps/desktop/cli.mjs',
    'apps/desktop/updater.mjs',
    'apps/desktop/update-policy.mjs',
    'apps/desktop/linux-install.mjs',
    'apps/desktop/github-release-updater.mjs',
    'apps/hub/package.json',
    'apps/hub/dist/**/*',
    'apps/office/dist/**/*',
    pngIcon,
    '!**/*.map',
    // Da node-pty só vai o que roda: o código, o binário desta plataforma e os auxiliares dele.
    '!node_modules/node-pty/{src,deps,scripts,typings,third_party,node-addon-api}/**/*',
    '!node_modules/node-pty/{binding.gyp,README.md}',
    '!node_modules/node-pty/build/{Makefile,binding.Makefile,config.gypi,*.mk}',
    '!node_modules/node-pty/build/{Release,Debug}/{obj,obj.target,.deps}/**/*',
    '!node_modules/node-pty/prebuilds/**/*.pdb',
    '!node_modules/node-pty/lib/**/*.test.js',
    '!node_modules/node-addon-api/**/*',
    '!node_modules/@xterm/*/{src,typings}/**/*',
  ],
  extraResources: [{
    from: 'apps/desktop/THIRD-PARTY-NOTICES.md',
    to: 'THIRD-PARTY-NOTICES.md',
  }, {
    from: bundledNpm,
    to: 'npm',
    filter: ['bin/npm-cli.js', 'lib/**/*', 'package.json', 'LICENSE'],
  }, {
    // Árvore separada e sem filtro: com filtro, as dependências do próprio npm ficavam de fora e ele não abria.
    from: path.join(bundledNpm, 'node_modules'),
    to: 'npm/node_modules',
  }, {
    // Modelos das integrações (plugins do Claude, ganchos do Codex e do Antigravity, extensão do OMP):
    // a central copia daqui para o perfil só quando a pessoa pede. As pastas ocultas `.claude-plugin` vão junto.
    from: 'apps/hub/integrations',
    to: 'integrations',
    filter: ['**/*', '**/.claude-plugin/**/*'],
  }],
  directories: {
    buildResources: 'apps/desktop/build',
    output: process.env.AIOFFICE_BUILD_OUTPUT || 'dist/installers',
  },
  // O único módulo nativo é a node-pty (terminal interativo). Ela usa a interface estável do Node (N-API),
  // então o binário montado no `npm ci` serve dentro do aplicativo sem remontar para o Electron.
  npmRebuild: false,
  nodeGypRebuild: false,
  forceCodeSigning: requireSigning,
  publish: [{
    provider: 'github',
    owner: 'IAPro-Community',
    repo: 'AIOffice',
    releaseType: 'release',
    channel: 'latest',
  }],
  win: {
    target: [{ target: 'nsis', arch: ['x64'] }],
    artifactName: 'AIOffice-Setup.exe',
    icon: windowsIcon,
    // O Chrome chama este arquivo quando o painel da extensão pede para ligar, abrir ou parar o AIOffice.
    extraResources: [{ from: 'apps/desktop/aioffice-native-host.bat', to: 'aioffice-native-host.bat' }],
    ...(windowsPublisher ? { publisherName: [windowsPublisher] } : {}),
  },
  nsis: {
    installerIcon: windowsIcon,
    uninstallerIcon: windowsIcon,
    installerHeaderIcon: windowsIcon,
    oneClick: false,
    include: 'apps/desktop/installer.nsh',
    perMachine: false,
    allowElevation: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: 'always',
    createStartMenuShortcut: true,
    runAfterFinish: true,
    deleteAppDataOnUninstall: false,
  },
  mac: {
    target: ['dmg', 'zip'],
    artifactName: 'AIOffice-Setup-macOS-${arch}.${ext}',
    category: 'public.app-category.productivity',
    icon: pngIcon,
    ...(requireSigning ? { hardenedRuntime: true, notarize: true } : {}),
  },
  linux: {
    target: ['AppImage', 'deb'],
    artifactName: 'AIOffice-Setup-Linux-x64.${ext}',
    category: 'Office',
    executableName: 'aioffice',
    icon: pngIcon,
    maintainer: 'IAPro-Community',
    syncDesktopName: true,
    desktop: { entry: { StartupWMClass: 'aioffice' } },
  },
};
