/** Saída efêmera separada da transcrição do provedor, que chega depois pelo adaptador. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { BASE_HEADERS, HttpError, sendJson } from './http.ts';
import { clip, redact } from './redact.ts';

export type OutputKind = 'draft' | 'message.agent' | 'tool.call' | 'tool.result' | 'terminal' | 'status';
export type Output = (kind: OutputKind, text: string) => void;
interface Frame {
  seq: number;
  commandId: string;
  kind: OutputKind;
  text: string;
  at: number;
}
interface Feed {
  seq: number;
  frames: Frame[];
  clients: Set<ServerResponse>;
}
const send = (res: ServerResponse, frame: Frame) => {
  if (res.writableLength > 2 * 1024 * 1024) return res.destroy();
  res.write('id: ' + frame.seq + '\ndata: ' + JSON.stringify(frame) + '\n\n');
};

export function createLive() {
  const feeds = new Map<string, Feed>();
  const feedOf = (agent: string) => {
    let feed = feeds.get(agent);
    if (!feed) {
      if (feeds.size >= 80) {
        const inactive = [...feeds].find(([, f]) => !f.clients.size);
        if (inactive) feeds.delete(inactive[0]);
        else return;
      }
      feed = { seq: 0, frames: [], clients: new Set() };
      feeds.set(agent, feed);
    }
    return feed;
  };
  return {
    publish(agent: string, commandId: string, at: number, kind: OutputKind, text: string) {
      const feed = feedOf(agent);
      if (!feed || !text) return;
      const frame = { seq: ++feed.seq, commandId, at, kind, text: clip(redact(text).text, 8000) };
      // A prévia substitui a anterior. O histórico final é a linha do tempo.
      if (feed.frames.at(-1)?.kind === 'draft') feed.frames.pop();
      feed.frames.push(frame);
      if (feed.frames.length > 64) feed.frames.shift();
      for (const res of feed.clients) send(res, frame);
    },
    read(agent: string, after: number, req: IncomingMessage, res: ServerResponse) {
      const feed = feedOf(agent);
      if (!feed || feed.clients.size >= 8) throw new HttpError(429, 'Há muitas telas conectadas.');
      const reset = after > feed.seq || (after > 0 && after < (feed.frames[0]?.seq ?? 1) - 1);
      const events = feed.frames.filter(f => reset || f.seq > after);
      if (!req.headers.accept?.includes('text/event-stream')) return sendJson(res, 200, { events, next: feed.seq, reset });
      res.writeHead(200, { ...BASE_HEADERS, 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' });
      res.write(reset ? 'event: reset\ndata: {}\n\n' : ': conectado\n\n');
      const timer = setInterval(() => { if (!res.write(': vivo\n\n')) res.destroy(); }, 15_000);
      timer.unref();
      res.on('close', () => { clearInterval(timer); feed.clients.delete(res); });
      feed.clients.add(res);
      for (const frame of events) {
        if (res.destroyed) break;
        send(res, frame);
      }
    },
  };
}

export type Live = ReturnType<typeof createLive>;
