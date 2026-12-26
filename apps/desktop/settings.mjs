// Partes opcionais do aplicativo: terminal interativo e entrada de aparelhos (celular).
// As duas vêm desligadas. A escolha fica num arquivo próprio da linha 3.x; nada da 2.x é lido nem escrito aqui.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DATA_FOLDER } from './paths.mjs';

export const FEATURE_NAMES = Object.freeze(['terminal', 'phone']);
const SETTINGS_FILE = 'desktop.json';
const SETTINGS_MAX_BYTES = 16 * 1024;

/** Onde a escolha fica guardada: dentro da pasta da 3.x, ao lado dos escritórios. */
export function settingsFile(userDataDir) {
  return join(resolve(userDataDir), DATA_FOLDER, SETTINGS_FILE);
}

const off = () => ({ terminal: false, phone: false });

/** Lê a escolha. Arquivo ausente, grande demais ou torto: tudo desligado. */
export function readFeatures(file) {
  const features = off();
  try {
    const text = readFileSync(file, 'utf8');
    if (text.length > SETTINGS_MAX_BYTES) return features;
    const saved = JSON.parse(text)?.features;
    if (saved && typeof saved === 'object') for (const name of FEATURE_NAMES) features[name] = saved[name] === true;
  } catch {
    // Primeira vez ou arquivo ilegível: segue com tudo desligado.
  }
  return features;
}

/** Grava a escolha de uma vez só (arquivo temporário e troca), para nunca deixar meio arquivo. */
export function writeFeatures(file, features) {
  const clean = off();
  for (const name of FEATURE_NAMES) clean[name] = features?.[name] === true;
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync(temp, `${JSON.stringify({ features: clean }, null, 2)}\n`, { mode: 0o600 });
  renameSync(temp, file);
  return clean;
}

const asked = (value) => typeof value === 'string' && value.trim() !== '';

/**
 * O que a escolha acrescenta ao ambiente da central. Quem já configurou a variável à mão vence:
 * o aplicativo não mexe nela, nem para ligar nem para desligar.
 */
export function featureEnvironment(features, env = {}) {
  return {
    ...(features?.terminal === true && !asked(env.AIOFFICE_V3_PTY) ? { AIOFFICE_V3_PTY: '1' } : {}),
    ...(features?.phone === true && !asked(env.AIOFFICE_V3_REMOTE_PORT) ? { AIOFFICE_V3_REMOTE_PORT: 'auto' } : {}),
  };
}

/** O que está valendo de fato, e se foi fixado por variável de ambiente (aí o menu não muda). */
export function effectiveFeatures(features, env = {}) {
  const terminalFixed = asked(env.AIOFFICE_V3_PTY);
  const phoneFixed = asked(env.AIOFFICE_V3_REMOTE_PORT);
  return {
    terminal: terminalFixed ? env.AIOFFICE_V3_PTY.trim() === '1' : features?.terminal === true,
    // Como a central lê: `auto` ou um número de porta; qualquer outra coisa é desligado.
    phone: phoneFixed ? /^(?:auto|[1-9]\d{0,4})$/.test(env.AIOFFICE_V3_REMOTE_PORT.trim()) : features?.phone === true,
    fixed: { terminal: terminalFixed, phone: phoneFixed },
  };
}

/** Texto da pergunta antes de ligar ou desligar. Ligar sempre diz o que a parte passa a poder fazer. */
export function featureQuestion(name, on) {
  if (name === 'terminal') {
    return on
      ? {
          message: 'Ligar o terminal interativo?',
          detail: 'A tela do AIOffice passa a poder abrir o Claude Code nas pastas deste computador e digitar nele, com a sua conta.\n\nSó a janela do AIOffice neste computador alcança o terminal. Nada dele vai para a rede.\n\nA central reinicia agora. Instruções em andamento são interrompidas.',
          confirm: 'Ligar e reiniciar a central',
        }
      : {
          message: 'Desligar o terminal interativo?',
          detail: 'Os terminais abertos pelo AIOffice são encerrados.\n\nA central reinicia agora. Instruções em andamento são interrompidas.',
          confirm: 'Desligar e reiniciar a central',
        };
  }
  if (name === 'phone') {
    return on
      ? {
          message: 'Ligar a entrada de aparelhos (celular)?',
          detail: 'Isto só prepara a entrada: nenhum endereço é aberto agora. O endereço público só existe depois que você clicar em "Abrir o endereço" na tela, e cada aparelho precisa de um código de 8 dígitos que vale 2 minutos.\n\nO endereço público passa pelo serviço Cloudflare Quick Tunnel e precisa do programa cloudflared instalado.\n\nA central reinicia agora. Instruções em andamento são interrompidas.',
          confirm: 'Ligar e reiniciar a central',
        }
      : {
          message: 'Desligar a entrada de aparelhos (celular)?',
          detail: 'O endereço público é fechado e os aparelhos param de alcançar este computador. Os aparelhos já autorizados continuam na lista para quando você ligar de novo.\n\nA central reinicia agora. Instruções em andamento são interrompidas.',
          confirm: 'Desligar e reiniciar a central',
        };
  }
  return undefined;
}
