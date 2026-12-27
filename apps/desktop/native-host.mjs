// Ajudante que o Chrome chama quando o painel da extensão pede para ligar, abrir ou parar o AIOffice.
// Roda com o próprio executável do aplicativo em modo Node (sem janela), conversa pela entrada e saída
// padrão no formato do Chrome e termina quando o painel desliga. Só aceita a extensão oficial e só fala
// com 127.0.0.1. Não lê nem grava dados do AiOffice.
import { spawn } from 'node:child_process';
import { callerAllowed, createNativeFrameDecoder, createNativeHost, encodeNativeFrame, findRunningHub } from './native-messaging.mjs';

let pendingWrites = 0;
let leaving = false;

/** Sai só depois que a última resposta foi entregue ao Chrome. */
function leaveWhenWritten() {
  if (leaving && pendingWrites === 0) process.exit(0);
}

function write(message) {
  try {
    pendingWrites += 1;
    process.stdout.write(encodeNativeFrame(message), () => {
      pendingWrites -= 1;
      leaveWhenWritten();
    });
  } catch {
    // O painel já desligou: não há para quem responder.
    pendingWrites -= 1;
    leaveWhenWritten();
  }
}

/** Abre o aplicativo com o mesmo executável que roda este ajudante, solto dele, e não espera terminar. */
function launchApp(args) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env };
    // Este ajudante roda em modo Node; o aplicativo precisa abrir do jeito normal.
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(process.execPath, args, { detached: true, stdio: 'ignore', env, windowsHide: false });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}

if (!callerAllowed(process.argv.slice(2))) {
  process.stderr.write('AIOffice: este ajudante só atende a extensão oficial do AIOffice no Chrome.\n');
  process.exitCode = 2;
} else {
  const host = createNativeHost({
    send: write,
    launch: launchApp,
    findHub: () => findRunningHub({ env: process.env }),
  });
  let work = Promise.resolve();
  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    // Termina o que já foi pedido e sai; nada fica rodando depois que o painel desliga.
    void work.finally(() => {
      leaving = true;
      leaveWhenWritten();
    });
  };
  const decoder = createNativeFrameDecoder((message) => {
    work = work.then(() => host.handle(message)).catch((error) => {
      write({ v: 1, id: typeof message?.id === 'string' ? message.id.slice(0, 80) : '', type: 'status', state: 'error', final: true, message: `Falha no ajudante do AIOffice: ${error instanceof Error ? error.message : String(error)}`.slice(0, 300) });
    });
  }, {
    onError: (error) => {
      write({ v: 1, id: '', type: 'status', state: 'error', final: true, message: `Mensagem recusada: ${error instanceof Error ? error.message : String(error)}`.slice(0, 300) });
      process.stdin.destroy();
      finish();
    },
  });
  process.stdin.on('data', (chunk) => decoder.push(chunk));
  process.stdin.on('end', () => { decoder.end(); finish(); });
  process.stdin.on('error', finish);
  process.stdout.on('error', () => { process.stdin.destroy(); finish(); });
}
