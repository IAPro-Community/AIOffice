import { ICONS } from './icons.ts';

type Child = Node | string | number | false | null | undefined | Child[];
type Props = Record<string, unknown>;
/** Cria elementos sem innerHTML: nome de arquivo e texto do usuário nunca viram HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v as object)) el.style.setProperty(a, String(b));
    else if (k === 'value') (el as HTMLInputElement).value = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  const put = (c: Child): void => { if (Array.isArray(c)) c.forEach(put); else if (c !== false && c !== null && c !== undefined) el.append(c instanceof Node ? c : String(c)); };
  put(kids);
  return el;
}
export function icon(name: string): HTMLElement {
  const s = h('span', { class: 'ico', 'aria-hidden': 'true' });
  s.innerHTML = ICONS[name] ?? '';
  return s;
}
