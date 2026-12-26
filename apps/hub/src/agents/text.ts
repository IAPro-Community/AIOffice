/** Limpeza do texto que chega das sessões, antes de virar fala na linha do tempo. */

/**
 * Blocos que o programa do agente cola dentro da mensagem do usuário (memórias, contexto do
 * ambiente, lembretes do sistema). Não foram escritos por você, então não entram em "Você pediu".
 */
const INJECTED = /<(openbot_[a-z0-9_]+|system-reminder|environment_context|user_instructions)>[\s\S]*?<\/\1>/g;

/** O que o usuário escreveu de fato, sem os blocos colados pelo programa. */
export function userText(raw: string): string {
  return raw.replace(INJECTED, '').trim();
}
