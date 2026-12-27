// Empacotamento do aplicativo de computador.
// appId, nome do produto, canal e nomes dos arquivos são os mesmos da linha 2.x de propósito:
// é isso que faz o atualizador de quem tem a 2.4.x instalada reconhecer e instalar a 3.x.
const requireSigning = process.env.AIOFFICE_REQUIRE_SIGNING === '1';
const windowsPublisher = process.env.AIOFFICE_WINDOWS_PUBLISHER_NAME?.trim();
const brand = 'packages/pixel-art/client/public/assets/brand';
const windowsIcon = `${brand}/icon.ico`;
const pngIcon = `${brand}/icon-512.png`;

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
    'apps/desktop/previous-browser.mjs',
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
