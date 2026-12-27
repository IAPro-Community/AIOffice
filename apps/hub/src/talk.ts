/**
 * Conversa com um agente real, um turno por vez. Hoje: Claude Code e Codex.
 *
 * A central chama o próprio programa do provedor em modo não interativo para continuar uma conversa
 * que já existe. Para sessões que ela não abriu, pede uma cópia (`--fork-session` no Claude Code,
 * `fork` no Codex): a sessão original não é tocada. A resposta é gravada pelo programa no arquivo
 * da conversa, e a central a lê pelo mesmo caminho de observação de sempre.
 *
 * Claude Code, fixo em todos os níveis de acesso:
 * - `--restricted`: as ferramentas de arquivo ficam presas à pasta do projeto e as configurações
 *   de usuário e de projeto são ignoradas. Sem terminal, a não ser no nível `run`.
 * - `--strict-mcp-config`: nenhum conector externo.
 * - Nada é aprovado sozinho. Em `talk` e `edit`, o que pediria aprovação é negado
 *   (`--permission-prompts none`). Em `run`, o pedido vem para a central pela entrada e saída do
 *   processo, e a resposta é a decisão do usuário na tela. Sem resposta, é negado.
 * `talk` só lê. `edit` também cria e edita arquivos dentro da pasta. `run` também usa o terminal:
 * comandos que só leem dentro da pasta passam direto, como a leitura de arquivos; todo o resto
 * (comando que altera, edição de arquivo) espera a aprovação. A central recusa pedidos
 * de arquivo fora do projeto. Um comando de terminal tem alcance próprio e precisa ser revisado.
 *
 * Codex: no beta só conversa, com comandos de leitura na área isolada, sem edição.
 * As configurações do usuário e os conectores que elas ligam são ignorados.
 *
 * O texto da instrução vai pela entrada padrão, nunca pela linha de comando. Junto dele vai um
 * lembrete do que este envio permite: a mesma conversa pode receber envios com níveis diferentes, e
 * sem o lembrete o agente se guia pelo que foi negado ou permitido antes. O lembrete vai num bloco
 * que a linha do tempo já oculta.
 */
import { StringDecoder } from 'node:string_decoder';
import type { Output } from './live.ts';
import { spawn as nodeSpawn } from 'node:child_process';
import { accessSync, constants, lstatSync, statSync } from 'node:fs';
import { delimiter, isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { InstructionAccess } from '@aioffice3/protocol';
import { shortPath } from './agents/project.ts';
import { clip, oneLine, redact } from './redact.ts';

export interface TalkRequest {
  /** Conversa a continuar. */
  sessionId: string;
  /** Pasta do projeto da conversa. */
  cwd: string;
  /** Abrir uma cópia em vez de continuar a própria conversa. */
  copy: boolean;
  access: InstructionAccess;
  text: string;
}

export interface TalkOutcome {
  ok: boolean;
  /** Ações que o agente tentou e não foram feitas (negadas pelo nível de acesso ou por você). */
  denied: number;
  /** Encerrado a pedido (interrupção ou tempo esgotado). */
  stopped?: boolean;
  /** A conversa pedida não existe mais no provedor. */
  missing?: boolean;
  /** Motivo em frase simples, já sem segredos. */
  reason?: string;
}

/** Uma ação que o agente quer fazer e que só acontece com a decisão do usuário. */
export interface TalkAsk {
  /** Identificador do pedido no provedor. */
  id: string;
  kind: 'command' | 'file' | 'other';
  /** O comando inteiro, o arquivo ou a ferramenta. */
  text: string;
  /** Para que serve, nas palavras do agente. */
  note?: string;
  /** Em edição de arquivo: o que entra e o que sai. */
  preview?: string;
  /** A ação exata, para prender a decisão a ela. Não vai para a tela. */
  raw: string;
  /** Refaz a conferência da pasta se a tela demorar para aprovar. */
  checkPath?(): boolean;
  /** Responde ao provedor. Só a primeira chamada vale. */
  answer(allow: boolean, why?: string): void;
}

export interface TalkEvents {
  output?: Output;
  /** O provedor abriu a conversa. `sessionId` é o da conversa que responde (o da cópia, quando há). */
  started(sessionId: string): void;
  /** Chamado uma única vez. */
  finished(outcome: TalkOutcome): void;
  /** O agente pede aprovação para uma ação. Ausente: toda ação que pediria aprovação é negada. */
  asked?(ask: TalkAsk): void;
  /** O provedor desistiu de um pedido que ainda esperava resposta. */
  withdrew?(id: string): void;
}

export interface TalkRun {
  stop(): void;
}

export interface Talker {
  readonly provider: string;
  /** Níveis de acesso que este provedor oferece. O primeiro é o padrão. */
  readonly access: InstructionAccess[];
  /** O programa do provedor existe nesta máquina. */
  available(): boolean;
  start(request: TalkRequest, events: TalkEvents): TalkRun;
}

/** O mínimo de um processo filho que a conversa usa. Os testes trocam por um de mentira. */
export interface TalkChild {
  stdin: { write(text: string): unknown; end(text?: string): void; on(event: 'error', listener: (err: Error) => void): unknown } | null;
  stdout: { on(event: 'data', listener: (chunk: Buffer | string) => void): unknown } | null;
  stderr: { on(event: 'data', listener: (chunk: Buffer | string) => void): unknown } | null;
  on(event: 'error', listener: (err: Error) => void): unknown;
  on(event: 'close', listener: (code: number | null) => void): unknown;
  kill(signal?: NodeJS.Signals): boolean;
}

export type TalkSpawn = (bin: string, args: string[], options: { cwd: string; env: NodeJS.ProcessEnv }) => TalkChild;

export interface TalkerOptions {
  /** Caminho do programa do provedor. Ausente: a conversa fica indisponível. */
  bin?: string;
  /** Modelo para os turnos abertos pela central (ex.: `sonnet`). Ausente: o padrão da conta. */
  model?: string;
  /** Tempo máximo de um turno. */
  timeoutMs?: number;
  spawn?: TalkSpawn;
  env?: NodeJS.ProcessEnv;
}
export type ClaudeTalkerOptions = TalkerOptions;

export const TALK_TIMEOUT_MS = 30 * 60_000;
const SESSION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]{7,63}$/;
const MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:\[\]-]{0,79}$/;
/** Variáveis que só fazem sentido dentro de outra sessão de agente e não devem vazar para a conversa nova. */
const INHERITED = /^(?:CLAUDECODE$|CLAUDE_CODE_|CLAUDE_AGENT_SDK_|CLAUDE_EFFORT$|CLAUDE_PID$|OPENBOT_)/;
/** Ferramentas do Claude Code no nível `run`: as de arquivo e o terminal. Nada de páginas da web. */
const RUN_TOOLS = 'Bash,Read,Edit,Write,Glob,Grep';
const REFUSED = 'O usuário recusou esta ação na tela do AiOffice. Não tente outro caminho para o mesmo efeito.';
const NOT_ASKABLE = 'Este envio não permite esta ação.';

const NOTES: Record<InstructionAccess, string> = {
  talk: 'Esta conversa foi aberta pelo AiOffice, o escritório virtual do usuário, a partir de uma cópia da sessão original. O usuário fala com você pela tela do escritório. Nesta conversa você só pode conversar e ler arquivos da pasta do projeto: não pode editar arquivos, rodar comandos nem usar conectores. Se o pedido exigir mais do que isso, explique o que faria e diga que o usuário pode reenviar com permissão de editar arquivos. Responda no idioma do usuário.',
  edit: 'Esta conversa foi aberta pelo AiOffice, o escritório virtual do usuário, a partir de uma cópia da sessão original. O usuário fala com você pela tela do escritório. Nesta conversa você pode ler, criar e editar arquivos dentro da pasta do projeto, mas não pode rodar comandos nem usar conectores. Se o pedido exigir rodar comandos, faça a parte dos arquivos e diga claramente o que ficou faltando. Responda no idioma do usuário.',
  run: 'Esta conversa foi aberta pelo AiOffice, o escritório virtual do usuário, a partir de uma cópia da sessão original. O usuário fala com você pela tela do escritório. O que cada envio permite vem dito junto do envio. Quando houver terminal, cada ação que muda algo aparece na tela do usuário e só acontece se ele aprovar. Responda no idioma do usuário.',
};

/** O que vale neste envio, dito junto da instrução. */
const TURN_NOTES: Record<InstructionAccess, string> = {
  talk: 'Nota do AiOffice para este envio: só conversa e leitura de arquivos da pasta do projeto. Não tente criar nem editar arquivos, mesmo que envios anteriores desta conversa tenham permitido. Se o pedido exigir isso, explique o que faria e diga que o usuário pode reenviar com permissão de editar arquivos.',
  edit: 'Nota do AiOffice para este envio: agora você pode criar e editar arquivos dentro da pasta do projeto. Negativas de permissão de envios anteriores desta conversa não valem para este. Se o pedido exigir criar ou editar arquivos na pasta do projeto, faça. Fora da pasta, terminal e conectores continuam indisponíveis.',
  run: 'Nota do AiOffice para este envio: agora você pode ler, criar e editar arquivos e rodar comandos no terminal. Negativas de permissão de envios anteriores desta conversa não valem para este. Não acesse arquivos fora do projeto. Toda ação que muda algo (comando que altera, cria ou apaga, edição de arquivo) aparece na tela do usuário e só acontece se ele aprovar. Peça uma ação por vez, com uma descrição curta e fiel do que ela faz. Se o usuário recusar, não insista nem tente outro caminho para o mesmo efeito: explique e pare. Não deixe processos rodando em segundo plano. Conectores e páginas da web continuam indisponíveis.',
};

/** O mesmo, para o Codex, que não recebe a nota de abertura. */
const CODEX_NOTE = 'Nota do AiOffice: você responde ao usuário numa cópia da conversa, em área isolada só de leitura. No beta, o Codex só aceita conversa. Não crie, edite nem apague arquivos, mesmo que envios anteriores tenham permitido. Se o pedido exigir isso, explique o que faria. Responda no idioma do usuário.';

/** O texto que o agente do Claude Code recebe: a instrução do usuário e o lembrete do nível de acesso deste envio. */
export const talkInput = (request: TalkRequest): string => `${request.text}\n\n<system-reminder>\n${TURN_NOTES[request.access]}\n</system-reminder>\n`;
/** O mesmo, para o Codex. */
export const codexInput = (request: TalkRequest): string => `${request.text}\n\n<system-reminder>\n${CODEX_NOTE}\n</system-reminder>\n`;

/** Procura um programa no PATH e nos lugares em que ele costuma ser instalado. */
export function findProgram(name: string, env: NodeJS.ProcessEnv, extra: string[]): string | undefined {
  // O desktop valida o manifesto da 2.x e passa a pasta de cada binário nativo.
  // Nunca acrescentar as pastas ao PATH dos processos filhos.
  const migrated = (env.AIOFFICE_V3_TOOL_DIRS ?? '').split(delimiter).filter(isAbsolute);
  const names = process.platform === 'win32' ? [name + '.exe', name] : [name];
  for (const dir of [...(env.PATH ?? '').split(delimiter).filter(Boolean), ...extra, ...migrated]) {
    for (const binary of names) {
      const file = join(dir, binary);
      try {
        if (statSync(file).isFile()) {
          accessSync(file, constants.X_OK);
          return file;
        }
      } catch {
        // Ausente ou sem permissão. Tentar o próximo candidato.
      }
    }
  }
  return undefined;
}

export const findClaude = (env: NodeJS.ProcessEnv, home: string): string | undefined => findProgram('claude', env, [join(home, '.local', 'bin'), join(home, '.claude', 'local')]);
export const findCodex = (env: NodeJS.ProcessEnv, home: string): string | undefined => findProgram('codex', env, [join(home, '.npm-global', 'bin'), join(home, '.local', 'bin')]);

export function talkArgs(request: TalkRequest, model?: string): string[] {
  const run = request.access === 'run';
  return [
    '-p', '--resume', request.sessionId, ...(request.copy ? ['--fork-session'] : []),
    '--restricted', ...(run ? ['--tools', RUN_TOOLS] : []), '--strict-mcp-config',
    '--permission-mode', request.access === 'edit' ? 'acceptEdits' : 'manual',
    // Em `run`, quem responde aos pedidos de aprovação é a central (com a decisão do usuário), por esta mesma ligação.
    ...(run ? ['--permission-prompts', 'host', '--permission-prompt-tool', 'stdio', '--input-format', 'stream-json'] : ['--permission-prompts', 'none']),
    '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
    '--append-system-prompt', NOTES[request.access],
    ...(model ? ['--model', model] : []),
  ];
}

export function codexArgs(request: TalkRequest, model?: string): string[] {
  return [
    'exec', '-s', 'read-only',
    '--skip-git-repo-check', '--json', '--ignore-user-config',
    ...(model ? ['--model', model] : []),
    request.copy ? 'fork' : 'resume', request.sessionId, '-',
  ];
}

export function talkEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(env)) if (!INHERITED.test(key)) out[key] = value;
  return out;
}

const isDir = (path: string): boolean => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const obj = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);

/** Só os campos de arquivo entregues à central. O terminal continua sob a política do provedor. */
function inProject(cwd: string, path: string): boolean {
  if (!isAbsolute(cwd) || !path || path.includes('\0') || path.startsWith('~') || path.split(/[\\/]/).includes('..')) return false;
  const local = relative(cwd, resolve(cwd, path));
  if (isAbsolute(local) || local === '..' || local.startsWith('..' + sep)) return false;
  // Não seguir links, nem mesmo um link quebrado para um arquivo ainda inexistente.
  let dir = cwd;
  try {
    if (!lstatSync(cwd).isDirectory()) return false;
    for (const part of local.split(sep)) {
      dir = join(dir, part);
      const stat = lstatSync(dir, { throwIfNoEntry: false });
      if (!stat) break;
      if (stat.isSymbolicLink()) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** Como um pedido de aprovação do Claude Code aparece para o usuário. */
export function askView(tool: string, input: Record<string, unknown>, cwd: string): Pick<TalkAsk, 'kind' | 'text' | 'note' | 'preview' | 'raw'> {
  const raw = JSON.stringify([tool, input]);
  const path = str(input.file_path) || str(input.notebook_path) || str(input.path);
  if (tool === 'Bash') {
    const about = oneLine(str(input.description));
    const note = [about, input.run_in_background === true ? 'Pede para deixar rodando em segundo plano.' : ''].filter(Boolean).join(' ');
    return { kind: 'command', text: str(input.command), raw, ...(note ? { note } : {}) };
  }
  if (tool === 'Write') {
    const content = str(input.content);
    return { kind: 'file', text: shortPath(path, cwd) || 'arquivo', note: 'Criar o arquivo ou trocar todo o conteúdo dele.', raw, ...(content ? { preview: content } : {}) };
  }
  if (tool === 'Edit' || tool === 'MultiEdit' || tool === 'NotebookEdit') {
    const gone = str(input.old_string);
    const come = str(input.new_string) || str(input.new_source);
    const preview = [gone ? `Sai:\n${gone}` : '', come ? `Entra:\n${come}` : ''].filter(Boolean).join('\n\n');
    const note = input.replace_all === true ? 'Alterar este trecho em todos os lugares do arquivo.' : 'Alterar um trecho deste arquivo.';
    return { kind: 'file', text: shortPath(path, cwd) || 'arquivo', note, raw, ...(preview ? { preview } : {}) };
  }
  const target = path ? shortPath(path, cwd) : str(input.pattern) || str(input.url);
  return { kind: 'other', text: target ? `${tool}: ${target}` : tool, raw };
}

interface Io {
  write(text: string): void;
  end(text?: string): void;
  started(sessionId: string): void;
  /** O turno já terminou (ou foi encerrado). */
  over(): boolean;
}

interface Program {
  /** Nome do provedor, para as frases de erro. */
  label: string;
  args: string[];
  /** O que escrever assim que o programa abre. */
  open(io: Io): void;
  /** Uma linha de saída, já interpretada. */
  line(rec: Record<string, unknown>, io: Io): void;
  /** O resultado do turno, quando o programa fechou por conta própria. */
  closed(code: number | null, errors: string): TalkOutcome;
  /** Ações negadas até aqui, para o caso de interrupção. */
  denied(): number;
}

/** Abre o programa do provedor, lê a saída linha a linha e cuida de interrupção e tempo esgotado. */
function launch(options: TalkerOptions, env: NodeJS.ProcessEnv, request: TalkRequest, events: TalkEvents, program: (io: Io) => Program, label: string): TalkRun {
  const spawn: TalkSpawn = options.spawn ?? ((bin, args, o) => nodeSpawn(bin, args, { cwd: o.cwd, env: o.env, stdio: ['pipe', 'pipe', 'pipe'] }));
  const timeoutMs = options.timeoutMs ?? TALK_TIMEOUT_MS;
  let over = false;
  let stopped: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let hard: ReturnType<typeof setTimeout> | undefined;
  const finish = (outcome: TalkOutcome): void => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    clearTimeout(hard);
    events.finished(outcome);
  };
  if (!options.bin || !SESSION_PATTERN.test(request.sessionId) || !isAbsolute(request.cwd) || !isDir(request.cwd)) {
    // Fora da pilha de quem chamou, para o recibo "aceito" sair antes do "falhou".
    queueMicrotask(() => finish({ ok: false, denied: 0, reason: !options.bin ? `O ${label} não foi encontrado neste computador.` : 'A pasta do projeto desta conversa não existe mais.' }));
    return { stop() {} };
  }

  let child: TalkChild | undefined;
  const io: Io = {
    write: (text) => { if (!over) child?.stdin?.write(text); },
    end: (text) => { if (text === undefined) child?.stdin?.end(); else child?.stdin?.end(text); },
    started: (sessionId) => { if (SESSION_PATTERN.test(sessionId)) events.started(sessionId); },
    over: () => over || !!stopped,
  };
  const run = program(io);
  try {
    child = spawn(options.bin, run.args, { cwd: request.cwd, env });
  } catch {
    queueMicrotask(() => finish({ ok: false, denied: 0, reason: `Não consegui abrir o ${label}.` }));
    return { stop() {} };
  }
  const proc = child;

  const decoder = new StringDecoder('utf8');
  let buffer = '';
  let errors = '';
  const line = (raw: string): void => {
    if (!raw.trim()) return;
    let rec: Record<string, unknown> | undefined;
    try {
      rec = obj(JSON.parse(raw));
    } catch {
      return;
    }
    if (rec) run.line(rec, io);
  };
  proc.stdout?.on('data', (chunk) => {
    buffer += typeof chunk === 'string' ? chunk : decoder.write(chunk);
    let cut: number;
    while ((cut = buffer.indexOf('\n')) >= 0) {
      line(buffer.slice(0, cut));
      buffer = buffer.slice(cut + 1);
    }
    // Linha sem fim: não deixa crescer sem limite.
    if (buffer.length > 8 * 1024 * 1024) buffer = '';
  });
  proc.stderr?.on('data', (chunk) => {
    errors = (errors + (typeof chunk === 'string' ? chunk : chunk.toString('utf8'))).slice(-2000);
  });
  proc.stdin?.on('error', () => {
    // O programa fechou antes de ler: o encerramento conta o resto.
  });
  proc.on('error', () => finish({ ok: false, denied: 0, reason: `Não consegui abrir o ${label}.` }));
  proc.on('close', (code) => {
    buffer += decoder.end();
    if (buffer) line(buffer);
    if (stopped) return finish({ ok: false, denied: run.denied(), stopped: true, reason: stopped });
    finish(run.closed(code, errors));
  });

  const stop = (reason: string): void => {
    if (over || stopped) return;
    stopped = reason;
    proc.kill('SIGTERM');
    hard = setTimeout(() => {
      proc.kill('SIGKILL');
      finish({ ok: false, denied: 0, stopped: true, reason });
    }, 5000);
    hard.unref?.();
  };
  timer = setTimeout(() => stop(`O turno passou de ${Math.round(timeoutMs / 60_000)} minutos e a central encerrou.`), timeoutMs);
  timer.unref?.();

  run.open(io);
  return { stop: () => stop('Você interrompeu.') };
}

/** Nunca exibe JSON bruto, pensamento, entrada parcial de ferramenta ou stderr.
 * A prévia refaz a filtragem desde o começo do bloco e segura a palavra incompleta. */
function claudeOutput(output: Output) {
  let draft = '';
  let shown = 0;
  return (rec: Record<string, unknown>) => {
    if (rec.type === 'stream_event') {
      const event = obj(rec.event);
      if (event?.type === 'content_block_start' || event?.type === 'content_block_stop') {
        draft = '';
        shown = 0;
      }
      const delta = obj(event?.delta);
      if (event?.type !== 'content_block_delta' || delta?.type !== 'text_delta' || draft.length >= 8192) return;
      draft += str(delta.text).slice(0, 8192 - draft.length);
      if (shown && draft.length - shown < 32) return;
      const complete = draft.replace(/\S+$/, '');
      if (complete.length > shown) {
        shown = complete.length;
        output('draft', redact(complete).text);
      }
      return;
    }
    if (rec.type !== 'assistant' && rec.type !== 'user') return;
    const blocks = obj(rec.message)?.content;
    if (!Array.isArray(blocks)) return;
    for (const item of blocks) {
      const block = obj(item);
      if (rec.type === 'assistant' && block?.type === 'text') output('message.agent', str(block.text));
      if (rec.type === 'assistant' && block?.type === 'tool_use') {
        const name = str(block.name);
        if (name === 'Bash') output('terminal', '$ ' + str(obj(block.input)?.command));
        else output('tool.call', name);
      }
      if (rec.type === 'user' && block?.type === 'tool_result') {
        const content = block.content;
        const text = Array.isArray(content) ? content.map(c => str(obj(c)?.text)).join('\n') : str(content);
        output('tool.result', text || (block.is_error ? 'Falhou' : 'Concluído'));
      }
    }
  };
}

export function claudeTalker(options: TalkerOptions): Talker {
  const model = options.model && MODEL_PATTERN.test(options.model) ? options.model : undefined;
  const env = talkEnv(options.env ?? process.env);

  return {
    provider: 'claude-code',
    access: ['talk', 'edit', 'run'],
    available: () => !!options.bin,

    start(request, events) {
      const run = request.access === 'run';
      return launch(options, env, request, events, (io) => {
        let result: TalkOutcome | undefined;
        const emit = events.output;
        const stream = emit && claudeOutput((kind, text) => emit(kind, clip(redact(text).text, 8000)));

        /** Pedido do programa à central. Só a aprovação de uma ação é atendida. */
        const control = (rec: Record<string, unknown>): void => {
          const id = str(rec.request_id);
          const ask = obj(rec.request);
          if (!id || !ask) return;
          let answered = false;
          const reply = (response: Record<string, unknown>): void => {
            if (answered || io.over()) return;
            answered = true;
            io.write(`${JSON.stringify({ type: 'control_response', response })}\n`);
          };
          if (ask.subtype !== 'can_use_tool') return reply({ subtype: 'error', request_id: id, error: 'O AiOffice não atende este tipo de pedido.' });
          const input = obj(ask.input) ?? {};
          const answer = (allow: boolean, why?: string): void =>
            reply({ subtype: 'success', request_id: id, response: allow ? { behavior: 'allow', updatedInput: input } : { behavior: 'deny', message: why ?? REFUSED } });
          if (!events.asked) return answer(false, NOT_ASKABLE);
          const tool = str(ask.tool_name);
          if (!RUN_TOOLS.split(',').includes(tool)) return answer(false, NOT_ASKABLE);
          if (tool === 'Bash' && !str(input.command).trim()) return answer(false, NOT_ASKABLE);
          if (tool === 'Write' && typeof input.content !== 'string') return answer(false, NOT_ASKABLE);
          if (tool === 'Edit' && (typeof input.old_string !== 'string' || typeof input.new_string !== 'string')) return answer(false, NOT_ASKABLE);
          const search = tool === 'Glob' || tool === 'Grep';
          const path = search ? str(input.path ?? '.') : str(input.file_path);
          const checkPath = () => inProject(request.cwd, path) &&
            (tool !== 'Glob' || inProject(request.cwd, str(input.pattern))) &&
            (tool !== 'Grep' || input.glob === undefined || inProject(request.cwd, str(input.glob)));
          if (tool !== 'Bash' && !checkPath()) return answer(false, 'Use um caminho dentro da pasta do projeto, sem links.');
          events.asked({ id, ...askView(tool, input, request.cwd), ...(tool !== 'Bash' ? { checkPath } : {}), answer });
        };

        return {
          label: 'Claude Code',
          args: talkArgs(request, model),
          open() {
            // Em `run` a entrada fica aberta: é por ela que voltam as decisões do usuário.
            if (run) io.write(`${JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: talkInput(request) }] } })}\n`);
            else io.end(talkInput(request));
          },
          line(rec) {
            if (!io.over()) stream?.(rec);
            if (rec.type === 'system' && rec.subtype === 'init' && typeof rec.session_id === 'string') io.started(rec.session_id);
            // Fora de `run` a entrada já foi fechada, e o programa nega sozinho o que pediria aprovação.
            else if (rec.type === 'control_request' && run) control(rec);
            else if (rec.type === 'control_cancel_request' && typeof rec.request_id === 'string') events.withdrew?.(rec.request_id);
            else if (rec.type === 'result') {
              const denied = Array.isArray(rec.permission_denials) ? rec.permission_denials.length : 0;
              const ok = rec.is_error !== true && rec.subtype === 'success';
              const said = typeof rec.result === 'string' ? clip(oneLine(redact(rec.result).text), 240) : '';
              result = ok ? { ok, denied } : { ok, denied, reason: said ? `O Claude Code respondeu com erro: ${said}` : 'O Claude Code encerrou o turno com erro.' };
              // Com a entrada aberta, o programa esperaria outra mensagem: o turno acabou.
              if (run) io.end();
            }
          },
          closed(code, errors) {
            if (result) return result;
            const missing = /no conversation found|session .*not found/i.test(errors);
            return {
              ok: false, denied: 0, ...(missing ? { missing: true } : {}),
              reason: missing ? 'O Claude Code não achou mais esta conversa.' : `O Claude Code encerrou sem responder${typeof code === 'number' ? ` (código ${code})` : ''}.`,
            };
          },
          denied: () => result?.denied ?? 0,
        };
      }, 'Claude Code');
    },
  };
}

export function codexTalker(options: TalkerOptions): Talker {
  const model = options.model && MODEL_PATTERN.test(options.model) ? options.model : undefined;
  const env = talkEnv(options.env ?? process.env);

  return {
    provider: 'codex',
    access: ['talk'],
    available: () => !!options.bin,

    start(request, events) {
      if (request.access !== 'talk') {
        queueMicrotask(() => events.finished({ ok: false, denied: 0, reason: 'No beta, o Codex só aceita conversa.' }));
        return { stop() {} };
      }
      return launch(options, env, request, events, (io) => {
        let done = false;
        let failure = '';
        let denied = 0;
        const fail = (text: string): void => {
          failure ||= clip(oneLine(redact(text).text), 240) || 'sem detalhe';
        };
        return {
          label: 'Codex',
          args: codexArgs(request, model),
          open: () => io.end(codexInput(request)),
          line(rec) {
            if (!io.over() && events.output && (rec.type === 'item.started' || rec.type === 'item.completed')) {
              const item = obj(rec.item);
              const completed = rec.type === 'item.completed';
              if (item?.type === 'agent_message' && completed) events.output('message.agent', clip(redact(str(item.text)).text, 8000));
              if (item?.type === 'command_execution') {
                const text = completed ? str(item.aggregated_output) || str(item.status) : '$ ' + str(item.command);
                events.output(completed ? 'tool.result' : 'terminal', clip(redact(text).text, 8000));
              }
            }
            if (rec.type === 'thread.started' && typeof rec.thread_id === 'string') io.started(rec.thread_id);
            else if (rec.type === 'turn.completed') done = true;
            else if (rec.type === 'turn.failed') fail(str(obj(rec.error)?.message));
            else if (rec.type === 'error') fail(str(rec.message));
            else if (rec.type === 'item.completed') {
              const item = obj(rec.item);
              if (item?.type === 'command_execution' && item.status === 'failed' && /denied by sandbox|rejected/i.test(str(item.aggregated_output))) denied += 1;
            }
          },
          closed(code, errors) {
            if (done && !failure) return { ok: true, denied };
            const missing = /no rollout found|thread .*not found|session .*not found/i.test(errors);
            if (missing) return { ok: false, denied, missing: true, reason: 'O Codex não achou mais esta conversa.' };
            return { ok: false, denied, reason: failure ? `O Codex respondeu com erro: ${failure}` : `O Codex encerrou sem responder${typeof code === 'number' ? ` (código ${code})` : ''}.` };
          },
          denied: () => denied,
        };
      }, 'Codex');
    },
  };
}
