/**
 * Oculta segredos e corta textos longos. Tudo que vem de uma sessão de agente passa por aqui
 * antes de ser guardado na memória da central e, portanto, antes de ser enviado à tela.
 */
export const HIDDEN = '[oculto]';

/** Segredos reconhecidos pelo formato, onde quer que apareçam. */
const TOKENS: RegExp[] = [
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/g,
  /\bsk-ant-[A-Za-z0-9_-]{8,}/g,
  /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{20,}/g,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bglpat-[A-Za-z0-9_-]{16,}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z_-]{30,}/g,
  /\bnpm_[A-Za-z0-9]{30,}/g,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/g,
];

/** Segredos reconhecidos pelo nome do campo: o nome fica, o valor some. */
const KEYED: [RegExp, string][] = [
  [/\b((?:proxy-)?authorization|set-cookie|cookie|x-api-key|api-key)(["']?\s*[:=]\s*)[^\r\n]+/gi, `$1$2${HIDDEN}`],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/g, `$1 ${HIDDEN}`],
  [
    /(--(?:api[_-]?key|password|passwd|senha|secret|(?:(?:access|auth)[_-]?)?token|client[_-]?secret)[ \t]+)(?!=)(?:"(?:\\[\s\S]|[^"\\])*"?|'[^']*'?|[^\s]+)/gi,
    `$1${HIDDEN}`,
  ],
  [/\b([a-z][a-z0-9+.-]*:\/\/[^\s/:@]+):[^\s/@]+@/gi, `$1:${HIDDEN}@`],
];

/** Em texto que fala de um arquivo .env, todo valor de `NOME=valor` é ocultado. */
const ENV_FILE = /\.env\b/;
const ENV_LINE = /\b([A-Za-z_][A-Za-z0-9_]*[ \t]*=[ \t]*)(?:"(?:\\[\s\S]|[^"\\])*"?|'[^']*'?|[^\r\n]+)/g;

// A leitura pode terminar no meio das aspas. Não exija a aspa de fechamento para ocultar.
const FIELD = /(?<![\w.-])([\w.-]*(?:passw(?:or)?d|senha|secret|token(?!s|_count|ize)|api[_-]?key|access[_-]?key|private[_-]?key|credential)[\w.-]*)(["']?\s*[:=]\s*)("(?:\\[\s\S]|[^"\\])*"?|'[^']*'?|[^\s"',;&)]+)/gi;

export interface Redacted {
  text: string;
  redacted: boolean;
}

export function redact(input: string): Redacted {
  let text = ENV_FILE.test(input) ? input.replace(ENV_LINE, `$1${HIDDEN}`) : input;
  for (const pattern of TOKENS) text = text.replace(pattern, HIDDEN);
  for (const [pattern, to] of KEYED) text = text.replace(pattern, to);
  text = text.replace(FIELD, `$1$2${HIDDEN}`);
  return { text, redacted: text !== input };
}

/** Corta sem partir um par de caracteres, e avisa com reticências. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  return `${last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut}…`;
}

/** Uma linha só, sem espaços repetidos. Para resumos e nomes. */
export const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** Tamanho máximo do comando e do trecho de arquivo mostrados num pedido de aprovação. */
export const APPROVAL_TEXT_KEEP = 6000;
export const APPROVAL_PREVIEW_KEEP = 3000;

/** O pedido cabe inteiro na tela, sem corte e sem trecho ocultado? Só assim dá para aprovar sabendo o que é. */
export function showsWhole(text: string, preview?: string): boolean {
  const main = redact(text);
  if (main.redacted || main.text.length > APPROVAL_TEXT_KEEP) return false;
  if (!preview) return true;
  const rest = redact(preview);
  return !rest.redacted && rest.text.length <= APPROVAL_PREVIEW_KEEP;
}
