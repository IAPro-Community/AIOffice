// Ponte com a extensão do Chrome (mensagens nativas do navegador), como na 2.x: é por ela que o painel
// liga o AIOffice em segundo plano quando ele está fechado, abre a janela e para o aplicativo.
// Aqui ficam o formato das mensagens e o que o ajudante faz com cada pedido, sem depender do Electron.
// Conversa com agente e terminal não passam por aqui: na 3.x vão direto para a central, por HTTP.
import { HUB_HOST, HUB_PORT_DEFAULT, HUB_PORT_RANGE, configuredPort, isHubHealth } from './paths.mjs';

export const NATIVE_HOST_NAME = 'com.iapro.aioffice';
/** Só a extensão oficial (mesma identidade da 2.x) pode usar o ajudante. */
export const NATIVE_EXTENSION_ORIGIN = 'chrome-extension://kcapmchomgbpjgdfdijhlnnjehmhdfdc/';
export const NATIVE_MESSAGE_LIMIT = 1024 * 1024;
export const NATIVE_ACTIONS = Object.freeze(['connect', 'open', 'stop']);
export const NATIVE_CAPABILITIES = Object.freeze(['background', 'open', 'stop']);
/** Liga a central e o ícone ao lado do relógio, sem abrir a janela. */
export const BACKGROUND_FLAG = '--aioffice-background';
/** Pede ao AIOffice que já está aberto para encerrar. */
export const STOP_FLAG = '--aioffice-stop';

const START_TIMEOUT_MS = 75_000;
const STOP_TIMEOUT_MS = 15_000;
const PROGRESS_EVERY_MS = 10_000;
const RELAUNCH_AFTER_MS = 8_000;
const POLL_EVERY_MS = 500;
const HEALTH_TIMEOUT_MS = 1_500;

/** Uma mensagem no formato do Chrome: quatro bytes com o tamanho e depois o texto em JSON. */
export function encodeNativeFrame(value) {
  const payload = Buffer.from(JSON.stringify(value), 'utf8');
  if (payload.length > NATIVE_MESSAGE_LIMIT) throw new RangeError('A resposta passa de 1 MiB.');
  const frame = Buffer.allocUnsafe(payload.length + 4);
  frame.writeUInt32LE(payload.length, 0);
  payload.copy(frame, 4);
  return frame;
}

/** Junta os pedaços que chegam e entrega cada mensagem inteira; aceita mensagens partidas ou várias de uma vez. */
export function createNativeFrameDecoder(onMessage, { maxBytes = NATIVE_MESSAGE_LIMIT, onError = () => {} } = {}) {
  let buffered = Buffer.alloc(0);
  let closed = false;
  return {
    push(chunk) {
      if (closed) return;
      buffered = buffered.length ? Buffer.concat([buffered, chunk]) : Buffer.from(chunk);
      try {
        while (buffered.length >= 4) {
          const size = buffered.readUInt32LE(0);
          if (size > maxBytes) throw new RangeError(`O pedido passa de ${maxBytes} bytes.`);
          if (buffered.length < size + 4) return;
          const raw = buffered.subarray(4, size + 4).toString('utf8');
          buffered = buffered.subarray(size + 4);
          onMessage(JSON.parse(raw));
        }
      } catch (error) {
        closed = true;
        buffered = Buffer.alloc(0);
        onError(error);
      }
    },
    end() {
      if (closed) return;
      closed = true;
      if (buffered.length) onError(new Error('A conversa terminou no meio de uma mensagem.'));
      buffered = Buffer.alloc(0);
    },
  };
}

/** Devolve o motivo da recusa, ou nada quando o pedido é válido. */
export function validateNativeRequest(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'A mensagem precisa ser um objeto.';
  if (value.v !== 1) return 'Versão da conversa incompatível.';
  if (typeof value.id !== 'string' || value.id.length < 1 || value.id.length > 80) return 'Identificador de mensagem inválido.';
  if (!NATIVE_ACTIONS.includes(value.action)) return 'Ação não permitida.';
  if (value.startIfStopped !== undefined && typeof value.startIfStopped !== 'boolean') return 'Pedido de ligar inválido.';
  return undefined;
}

/** O Chrome passa a origem de quem chamou; precisa haver exatamente uma, e ser a da extensão oficial. */
export function callerAllowed(args) {
  const origins = (Array.isArray(args) ? args : []).filter((arg) => typeof arg === 'string' && arg.startsWith('chrome-extension://'));
  return origins.length === 1 && origins[0] === NATIVE_EXTENSION_ORIGIN;
}

/** Portas onde a central do AIOffice pode estar: a pedida em AIOFFICE_V3_PORT, ou a faixa do aplicativo. */
export function hubPorts(env = {}) {
  const asked = configuredPort(env.AIOFFICE_V3_PORT, 0);
  return asked ? [asked] : Array.from({ length: HUB_PORT_RANGE }, (_, index) => HUB_PORT_DEFAULT + index);
}

/** Procura a central ligada neste computador; devolve a porta e a versão, ou nada. */
export async function findRunningHub({ fetch: fetchFn = fetch, env = {}, timeoutMs = HEALTH_TIMEOUT_MS } = {}) {
  const tries = await Promise.all(hubPorts(env).map(async (port) => {
    try {
      const response = await fetchFn(`http://${HUB_HOST}:${port}/api/health`, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'application/json' } });
      if (response.status !== 200) return undefined;
      const payload = await response.json();
      return isHubHealth(payload) ? { port, version: typeof payload.version === 'string' ? payload.version.slice(0, 40) : undefined } : undefined;
    } catch {
      return undefined;
    }
  }));
  return tries.find(Boolean);
}

/**
 * O que o ajudante faz com cada pedido da extensão. Recebe de fora como mandar a resposta, como abrir o
 * aplicativo e como achar a central, para poder ser conferido sem Chrome e sem o aplicativo de verdade.
 * Cada pedido termina com uma resposta marcada `final`; enquanto o aplicativo liga, vão respostas `starting`.
 */
export function createNativeHost({
  send,
  launch,
  findHub = () => findRunningHub(),
  sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); }),
  now = () => Date.now(),
  startTimeoutMs = START_TIMEOUT_MS,
  stopTimeoutMs = STOP_TIMEOUT_MS,
  progressEveryMs = PROGRESS_EVERY_MS,
  relaunchAfterMs = RELAUNCH_AFTER_MS,
  pollEveryMs = POLL_EVERY_MS,
}) {
  const reply = (id, state, fields = {}) => send({ v: 1, id, type: 'status', state, capabilities: NATIVE_CAPABILITIES, ...fields });
  const ready = (id, hub, fields = {}) => reply(id, 'ready', { final: true, port: hub.port, ...(hub.version ? { version: hub.version } : {}), ...fields });

  async function waitForHub(id, message, relaunch) {
    const startedAt = now();
    let lastProgress = startedAt;
    let relaunched = false;
    reply(id, 'starting', { message });
    for (;;) {
      const hub = await findHub();
      if (hub) return hub;
      if (now() - startedAt >= startTimeoutMs) return undefined;
      // Se o AIOffice anterior ainda estava terminando, a primeira chamada sai sem ligar nada. Uma segunda
      // chamada, uma vez só, resolve; com o aplicativo já ligando ela não muda nada.
      if (!relaunched && now() - startedAt >= relaunchAfterMs) {
        relaunched = true;
        try { await relaunch(); } catch { /* a primeira chamada já foi; segue esperando */ }
      }
      if (now() - lastProgress >= progressEveryMs) {
        lastProgress = now();
        reply(id, 'starting', { message });
      }
      await sleep(pollEveryMs);
    }
  }

  async function start(id, args, message) {
    try {
      await launch(args);
    } catch (error) {
      reply(id, 'error', { final: true, message: `Não foi possível abrir o AIOffice: ${error instanceof Error ? error.message : String(error)}`.slice(0, 300) });
      return;
    }
    const hub = await waitForHub(id, message, () => launch(args));
    if (hub) ready(id, hub, { started: true });
    else reply(id, 'error', { final: true, message: 'O AIOffice foi chamado, mas não respondeu a tempo. Abra o aplicativo pelo atalho e veja o aviso que ele mostra.' });
  }

  return {
    async handle(request) {
      const problem = validateNativeRequest(request);
      const id = typeof request?.id === 'string' ? request.id.slice(0, 80) : '';
      if (problem) {
        reply(id, 'error', { final: true, message: problem });
        return;
      }
      const hub = await findHub();
      if (request.action === 'connect') {
        if (hub) ready(id, hub);
        else if (request.startIfStopped === true) await start(id, [BACKGROUND_FLAG], 'Ligando o AIOffice em segundo plano…');
        else reply(id, 'stopped', { final: true, message: 'O AIOffice está fechado neste computador.' });
        return;
      }
      if (request.action === 'open') {
        if (!hub) {
          await start(id, [], 'Abrindo o AIOffice…');
          return;
        }
        // O aplicativo já está aberto: chamar de novo só traz a janela dele para a frente.
        try {
          await launch([]);
          ready(id, hub, { opened: true });
        } catch (error) {
          reply(id, 'error', { final: true, message: `Não foi possível abrir a janela do AIOffice: ${error instanceof Error ? error.message : String(error)}`.slice(0, 300) });
        }
        return;
      }
      // stop
      if (!hub) {
        reply(id, 'stopped', { final: true, message: 'O AIOffice já estava fechado.' });
        return;
      }
      try {
        await launch([STOP_FLAG]);
      } catch (error) {
        reply(id, 'error', { final: true, message: `Não foi possível parar o AIOffice: ${error instanceof Error ? error.message : String(error)}`.slice(0, 300) });
        return;
      }
      const askedAt = now();
      for (;;) {
        if (!(await findHub())) {
          reply(id, 'stopped', { final: true, message: 'O AIOffice foi parado.' });
          return;
        }
        if (now() - askedAt >= stopTimeoutMs) {
          reply(id, 'error', { final: true, message: 'O AIOffice não parou. Feche pelo próprio aplicativo ou pelo ícone ao lado do relógio.' });
          return;
        }
        await sleep(pollEveryMs);
      }
    },
  };
}

/** Onde o Chrome do Windows procura o ajudante deste usuário. */
export const NATIVE_REGISTRY_KEY = `HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\${NATIVE_HOST_NAME}`;

/** O caminho gravado na chave, tirado da saída do `reg query` (o nome do valor muda com o idioma do Windows). */
export function registryDefaultValue(output) {
  const match = /REG_SZ[ \t]+([^\r\n]+)/.exec(String(output ?? ''));
  return match ? match[1].trim() : undefined;
}

/**
 * O que a tela mostra sobre a ponte com a extensão, na aba Extensão das Configurações. Só lê: o registro é
 * feito pelo instalador do Windows. Nos outros sistemas a ponte não existe, como na 2.x.
 */
export async function chromeHelperState({ platform = process.platform, resourcesPath, readRegistry, fileExists, now = () => Date.now() }) {
  const base = { connected: false, canRepair: false, checkedAt: now() };
  if (platform !== 'win32') {
    return {
      ...base,
      state: 'unsupported',
      supported: false,
      hostInstalled: false,
      message: 'Neste sistema a extensão acompanha os agentes enquanto o AIOffice estiver aberto, mas não liga o aplicativo fechado. Essa parte só existe no Windows, como na 2.x.',
    };
  }
  const separator = String(resourcesPath ?? '').endsWith('\\') ? '' : '\\';
  const manifest = `${resourcesPath}${separator}aioffice-native-host.json`;
  const launcher = `${resourcesPath}${separator}aioffice-native-host.bat`;
  let registered;
  try {
    registered = await readRegistry();
  } catch {
    registered = undefined;
  }
  const same = typeof registered === 'string' && registered.toLowerCase() === manifest.toLowerCase();
  if (same && fileExists(manifest) && fileExists(launcher)) {
    return {
      ...base,
      state: 'ready',
      supported: true,
      hostInstalled: true,
      message: 'Abrir o painel do AIOffice no Chrome liga o aplicativo em segundo plano, com um ícone ao lado do relógio. O painel também abre a janela e para o AIOffice.',
    };
  }
  return {
    ...base,
    state: 'missing',
    supported: true,
    hostInstalled: false,
    message: 'O ajudante da extensão não está registrado para esta cópia do AIOffice. Quem registra é o instalador do Windows: instale de novo por cima para refazer. Enquanto isso, a extensão acompanha os agentes com o AIOffice aberto.',
  };
}
