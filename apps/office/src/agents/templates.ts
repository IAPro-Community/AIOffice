export interface WorkflowTemplate {
  id: string;
  title: string;
  summary: string;
  prompt: string;
}

export const TEMPLATES_STORAGE_KEY = 'aioffice.workflow.templates.v1';
const MAX_TEMPLATES = 24;
const MAX_TITLE = 60;
const MAX_SUMMARY = 120;
const MAX_PROMPT = 3000;

export const DEFAULT_TEMPLATES: readonly WorkflowTemplate[] = [
  {
    id: 'investigate',
    title: 'Investigar bug',
    summary: 'Reproduzir, achar a causa raiz e propor correção antes de editar.',
    prompt: 'Investigue este problema sem alterar código ainda: reproduza o erro, aponte a causa raiz com arquivo e linha, e me diga o menor plano seguro de correção.',
  },
  {
    id: 'feature',
    title: 'Nova função',
    summary: 'Alinhar escopo, arquivos afetados e testes antes de implementar.',
    prompt: 'Antes de implementar, liste os arquivos que precisam mudar, o comportamento esperado e como vamos testar na prática. Só siga depois do meu OK.',
  },
  {
    id: 'review',
    title: 'Revisão de código',
    summary: 'Checar bugs, regressões, segurança e testes faltando.',
    prompt: 'Faça uma revisão crítica das últimas alterações: destaque bugs reais, regressões, casos de borda sem teste e pontos de risco, em ordem de prioridade.',
  },
  {
    id: 'test-fix',
    title: 'Corrigir teste',
    summary: 'Descobrir se falhou o teste ou o código real e consertar direito.',
    prompt: 'Analise a falha de teste, explique se o erro está no código ou no teste, corrija a causa raiz sem mascarar o sintoma e rode a suíte de novo.',
  },
  {
    id: 'release',
    title: 'Preparar release',
    summary: 'Checar paridade, build, testes e notas de versão sem publicar.',
    prompt: 'Verifique se build, tipos, testes e changelog estão prontos para release. Liste tudo o que falta conferir na tela e não crie tag nem publique nada.',
  },
  {
    id: 'research',
    title: 'Pesquisa técnica',
    summary: 'Comparar opções com prós, contras e recomendação objetiva.',
    prompt: 'Pesquise as opções disponíveis para este ponto, compare em uma tabela simples (prós, contras e esforço) e feche com uma recomendação direta.',
  },
];

function cleanTemplate(raw: unknown): WorkflowTemplate | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 48) : '';
  const title = typeof item.title === 'string' ? item.title.trim().slice(0, MAX_TITLE) : '';
  const summary = typeof item.summary === 'string' ? item.summary.trim().slice(0, MAX_SUMMARY) : '';
  const prompt = typeof item.prompt === 'string' ? item.prompt.trim().slice(0, MAX_PROMPT) : '';
  if (!id || !title || !prompt) return null;
  return { id, title, summary, prompt };
}

export function loadTemplates(storage: Pick<Storage, 'getItem'> | null): WorkflowTemplate[] {
  if (!storage) return DEFAULT_TEMPLATES.map((t) => ({ ...t }));
  try {
    const raw = JSON.parse(storage.getItem(TEMPLATES_STORAGE_KEY) ?? 'null');
    if (!Array.isArray(raw)) return DEFAULT_TEMPLATES.map((t) => ({ ...t }));
    const valid = raw.map(cleanTemplate).filter((t): t is WorkflowTemplate => !!t).slice(0, MAX_TEMPLATES);
    return valid.length ? valid : DEFAULT_TEMPLATES.map((t) => ({ ...t }));
  } catch {
    return DEFAULT_TEMPLATES.map((t) => ({ ...t }));
  }
}

export function saveTemplates(storage: Pick<Storage, 'setItem'> | null, templates: readonly WorkflowTemplate[]): void {
  if (!storage) return;
  try {
    storage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(templates.slice(0, MAX_TEMPLATES)));
  } catch {
    // Sem espaço ou modo privado.
  }
}

export function upsertTemplate(
  templates: readonly WorkflowTemplate[],
  draft: { id?: string; title: string; summary?: string; prompt: string },
): WorkflowTemplate[] {
  const title = draft.title.trim().slice(0, MAX_TITLE);
  const prompt = draft.prompt.trim().slice(0, MAX_PROMPT);
  const summary = (draft.summary ?? '').trim().slice(0, MAX_SUMMARY);
  if (!title || !prompt) return templates.slice();
  const id = draft.id?.trim() || `tpl-${Date.now().toString(36)}`;
  const next: WorkflowTemplate = { id, title, summary, prompt };
  const idx = templates.findIndex((t) => t.id === id);
  if (idx >= 0) {
    const copy = templates.slice();
    copy[idx] = next;
    return copy;
  }
  return [...templates, next].slice(0, MAX_TEMPLATES);
}

export function removeTemplate(templates: readonly WorkflowTemplate[], id: string): WorkflowTemplate[] {
  return templates.filter((t) => t.id !== id);
}

export function resetTemplates(): WorkflowTemplate[] {
  return DEFAULT_TEMPLATES.map((t) => ({ ...t }));
}
