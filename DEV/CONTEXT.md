# CONTEXTO — AIOffice 3.x

O contexto da linha 2.x (Habblaud, OpenOrq, cinco pilares) está em `DEV/CONTEXT.md` da branch `v2`.

## 1. O que é
Escritório 3D que a pessoa monta e mobília, com os agentes de IA dela trabalhando dentro, e uma sala de controle
para acompanhar e falar com eles. Roda no computador da pessoa. Ideia herdada da 2.x; código novo.

## 2. Partes e donos
| Pasta | O que é | Dono |
|---|---|---|
| `packages/protocol` | Formatos combinados: agentes, linha do tempo, comandos, API da central | Arquiteto |
| `apps/hub` | Central local (só 127.0.0.1): escritórios, prédio, agentes, instruções, cotas | Agentes |
| `apps/office/src/editor` | Editor e cena 3D (Three.js) | 3D |
| `apps/office/src/app`, `src/agents`, resto de `apps/office` | Casca, prédio, painel de agentes | Arquiteto |
| `apps/desktop` | Aplicativo de computador e atualização | Arquiteto |
| `packages/pixel-art` | Gerador de bonecos, marca e quadros herdados da 2.x (MIT) | Arquiteto |

Design entrega especificação, catálogo e direção de arte. Arte nova é gerada sem custo, pelo Codex, com o agente Arthur.

## 3. Decisões que valem
- 3.x na `main`, 2.x na `v2`, mesmo canal de atualização: `DEV/ADR/ADR-0004-linha-3-na-main.md`.
- A central escuta só em 127.0.0.1. Acesso remoto, quando vier, é uma camada à parte com pareamento, permissões por
  aparelho e registro de quem fez o quê; a central nunca é aberta direto para a rede.
- A central só escreve em conversas que ela mesma abriu (cópia da conversa do agente). Nada aprovado sozinho.
- A tela só oferece o que o adaptador do agente declara que sabe fazer. Texto de agente é dado, nunca ordem nem HTML.
- TypeScript rodado direto pelo Node (sem `enum`, imports com `.ts`). O aplicativo instalado usa a central montada num
  arquivo só (`apps/hub/dist/server.mjs`).
- Dados: `.data` na raiz ao rodar do código; subpasta `office3` da pasta de dados do AIOffice no aplicativo instalado.
- Arquitetura completa e roteiro: documento do Arquiteto de 25/12/2026 (fora do repositório, na pasta compartilhada do OpenBot).

## 4. Limites fixos
- Sem commit, push, tag, release ou deploy sem autorização do Fernando.
- Sem arte paga.
- A build 2.4.7 instalada na máquina do Fernando e os dados dela não são tocados sem autorização dele. Teste do aplicativo
  3.x sempre com pasta temporária (`scripts/desktop-smoke.mjs`).
