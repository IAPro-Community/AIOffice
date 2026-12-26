import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATES, loadTemplates, removeTemplate, resetTemplates, saveTemplates, upsertTemplate } from './templates.ts';

function memStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
  };
}

describe('workflow templates', () => {
  it('carrega os 6 modelos padrão quando não há nada salvo', () => {
    const list = loadTemplates(memStorage());
    expect(list).toHaveLength(DEFAULT_TEMPLATES.length);
    expect(list.map((t) => t.id)).toEqual(['investigate', 'feature', 'review', 'test-fix', 'release', 'research']);
  });

  it('edita, cria, remove, persiste e restaura padrões sem enviar nada', () => {
    const store = memStorage();
    let list = loadTemplates(store);
    list = upsertTemplate(list, { id: 'review', title: 'Revisão rápida', summary: 'Foco em UX', prompt: 'Confira UX e contraste.' });
    list = upsertTemplate(list, { title: 'Checklist QA', prompt: 'Teste fluxo principal no desktop e celular.' });
    saveTemplates(store, list);

    const reloaded = loadTemplates(store);
    expect(reloaded.find((t) => t.id === 'review')?.title).toBe('Revisão rápida');
    expect(reloaded.some((t) => t.title === 'Checklist QA')).toBe(true);

    const trimmed = removeTemplate(reloaded, 'research');
    expect(trimmed.some((t) => t.id === 'research')).toBe(false);
    expect(resetTemplates()).toHaveLength(6);
  });
});
