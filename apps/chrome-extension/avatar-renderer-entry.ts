// Desenha o boneco de um agente no painel, com o mesmo gerador de pixel art que a tela do AIOffice usa.
// Vira `avatar-renderer.js` (arquivo gerado, fora do repositório) com `npm run build` nesta pasta.
import { avatarCanvas } from '../../packages/pixel-art/client/src/art/index.ts';

interface AgentAppearance {
  seed?: number;
  kind?: 'main' | 'sub';
}

declare global {
  var AIOfficeAvatar: { render(agent: AgentAppearance): string } | undefined;
}

const cache = new Map<string, string>();

function render(agent: AgentAppearance): string {
  const seed = Number(agent?.seed);
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return '';
  const sub = agent.kind === 'sub';
  const key = `${seed}:${sub ? 's' : 'm'}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const url = avatarCanvas(seed, { sub, scale: 4 }).toDataURL('image/png');
  if (cache.size >= 300) cache.clear();
  cache.set(key, url);
  return url;
}

globalThis.AIOfficeAvatar = { render };
