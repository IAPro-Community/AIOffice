/**
 * Como este aplicativo se atualiza. `linux` vem de `detectLinuxInstall` e só importa fora do AppImage:
 * pacote DEB instalado pelo sistema, cópia em pasta do próprio usuário, ou outro caso sem caminho seguro.
 */
export function updateStrategy({ packaged, platform, env = {}, release = {}, linux = {} }) {
  if (!packaged) return { mode: 'disabled', channel: 'latest', reason: 'updates-disabled-in-development' };
  if (env.AIOFFICE_DISABLE_UPDATES === '1') return { mode: 'disabled', channel: 'latest', reason: 'updates-disabled-by-configuration' };
  // The Windows installer is verified against GitHub's SHA-256 release digest before execution.
  // Native electron-updater remains available on platforms with signed update packages.
  if (platform === 'win32') return { mode: 'github-installer', channel: 'latest' };
  if (platform === 'darwin' && release.signed !== true) {
    return { mode: 'disabled', channel: 'latest', reason: 'unsigned-build' };
  }
  if (platform === 'linux' && !env.APPIMAGE) {
    // Os dois caminhos baixam o DEB da release oficial e conferem o SHA-256 antes de mexer em qualquer coisa.
    if (linux.kind === 'portable') return { mode: 'linux-portable', channel: 'latest' };
    if (linux.kind === 'deb') return { mode: 'linux-deb', channel: 'latest' };
    return { mode: 'manual', channel: 'latest', reason: 'use-system-package-manager' };
  }
  return { mode: 'automatic', channel: 'latest' };
}
