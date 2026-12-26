/**
 * A conversa com um agente também aparece em cima do boneco: o que você pediu, em que pé está
 * o pedido e a resposta. Embrulha a fonte do painel: quem envia continua sendo o painel, aqui só
 * se acompanha cada ordem enviada, mesmo com o painel fechado. Nada é reenviado.
 *
 * Quando quem responde é a cópia da conversa (`continuedAs`), o balão vai para o boneco dela.
 */
import { FINAL_RECEIPT_STATES, type Command, type Receipt } from '@aioffice3/protocol';
import { RECEIPT_WORDS } from '../agents/words.ts';
import type { AgentTalk, AgentsSource } from './contracts.ts';

export type ShowTalk = (agentId: string, talk: AgentTalk | null) => void;

const FAST_MS = 1000, SLOW_MS = 3000, FAST_TRIES = 40, GIVE_UP_MS = 35 * 60_000, MAX_FAILS = 20;
/** Depois do fim: espera pela resposta que ainda não foi escrita, ou por mais um pedaço dela. */
const LATE_MS = 20_000, SETTLE_MS = 4000;
const SAID_MAX = 90, REPLY_MAX = 220, WHY_MAX = 140, PAGE = 500;

const cut = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** Uma ou duas frases, sem as marcas de formatação que os agentes usam. Continua sendo texto puro. */
export function balloonText(text: string, max: number): string {
  return cut(text.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/\[([^\]]+)\]\([^)\s]*\)/g, '$1').replace(/^\s*(#{1,6}|>|[-*+])\s+/gm, '').replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim(), max);
}

/** O balão de um recibo. */
export function talkOf(said: string, receipt: Receipt, reply: string): AgentTalk {
  const { state, reason } = receipt, word = RECEIPT_WORDS[state] ?? state, final = FINAL_RECEIPT_STATES.includes(state);
  return {
    said: balloonText(said, SAID_MAX),
    state: reason && final && state !== 'applied' ? `${word}: ${balloonText(reason, WHY_MAX)}` : word,
    tone: !final ? 'open' : state === 'applied' ? 'done' : 'bad',
    ...(reply ? { reply: balloonText(reply, REPLY_MAX) } : {}),
  };
}

/** Tempo para ler o balão antes de ele sumir. */
export const lingerMs = (talk: AgentTalk): number => Math.min(40_000, 12_000 + 90 * ((talk.reply ?? '').length + talk.state.length));

interface Order { command: Command; at: string; drawn: string }

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const hidden = (): boolean => typeof document !== 'undefined' && document.hidden;

export function withSceneTalk(source: AgentsSource, show: ShowTalk): AgentsSource {
  /** Um balão por boneco: a ordem mais nova fica com ele. */
  const owner = new Map<string, Order>();
  const mine = (o: Order): boolean => owner.get(o.at) === o;
  const drop = (o: Order): void => { if (mine(o)) { owner.delete(o.at); show(o.at, null); } };
  const draw = (o: Order, talk: AgentTalk): void => {
    const key = `${o.at}|${JSON.stringify(talk)}`;
    if (!mine(o) || key === o.drawn) return;
    o.drawn = key; show(o.at, talk);
  };

  async function follow(o: Order, first: Receipt, seen: number): Promise<void> {
    const said = o.command.text ?? '', since = first.history[0]?.at ?? first.at, begun = Date.now();
    let receipt = first, reply = '', cursor = seen, reading = o.at, fails = 0, ended = 0;
    let talk = talkOf(said, receipt, reply);
    draw(o, talk);
    for (let n = 0; ; n++) {
      await sleep(n < FAST_TRIES ? FAST_MS : SLOW_MS);
      if (!mine(o)) return;
      const open = !FINAL_RECEIPT_STATES.includes(receipt.state);
      if (open) {
        try { receipt = await source.receipt(o.command.id); fails = 0; } catch { fails += 1; }
        if (fails >= MAX_FAILS || Date.now() - begun > GIVE_UP_MS) { draw(o, talk = { ...talk, state: 'Sem notícia da central sobre este pedido', tone: 'bad' }); break; }
      }
      const target = receipt.continuedAs ?? o.command.agentId;
      if (target !== reading) { reading = target; cursor = 0; }
      if (!mine(o)) return;
      if (target !== o.at && source.list().some((a) => a.id === target)) { drop(o); o.at = target; owner.set(target, o); }
      if (receipt.state !== 'accepted' && receipt.state !== 'queued') {
        try {
          for (let page = 0; page < 4; page++) {
            const res = await source.timeline(reading, cursor, PAGE);
            cursor = res.next;
            for (const ev of res.events) if (ev.kind === 'message.agent' && ev.text?.trim() && ev.at >= since) reply = ev.text;
            if (!res.more) break;
          }
        } catch { /* a conversa ainda não está na lista: tenta no próximo passo */ }
      }
      draw(o, talk = talkOf(said, receipt, reply));
      if (!FINAL_RECEIPT_STATES.includes(receipt.state)) continue;
      ended ||= Date.now();
      if (talk.tone === 'bad' || Date.now() - ended >= (reply ? SETTLE_MS : LATE_MS)) break;
    }
    // Aba escondida não conta: o balão espera você voltar para ler.
    for (let left = lingerMs(talk); left > 0 && mine(o); left -= hidden() ? 0 : FAST_MS) await sleep(FAST_MS);
    drop(o);
  }

  return {
    get link() { return source.link; },
    list: () => source.list(),
    stale: () => source.stale(),
    subscribe: (listener) => source.subscribe(listener),
    timeline: (agentId, after, limit) => source.timeline(agentId, after, limit),
    receipt: (id) => source.receipt(id),
    async send(command) {
      if (command.type !== 'instruction.send' || !command.text) return source.send(command);
      const o: Order = { command, at: command.agentId, drawn: '' }, seen = source.list().find((a) => a.id === command.agentId)?.lastSeq ?? 0;
      owner.set(o.at, o);
      draw(o, { said: balloonText(command.text, SAID_MAX), state: 'Enviando…', tone: 'open' });
      try {
        const receipt = await source.send(command);
        void follow(o, receipt, seen);
        return receipt;
      } catch (err) {
        // O painel explica a falha e guarda o texto para tentar de novo.
        drop(o);
        throw err;
      }
    },
  };
}
