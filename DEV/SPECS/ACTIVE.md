# ESPECIFICAÇÃO ATIVA — AIOffice 3.x

A especificação da linha 2.x está em `DEV/SPECS/ACTIVE.md` da branch `v2`.

## Fase ativa: 3.0 — o programa novo substitui a 2.x
- **Pedido do Fernando (26/12/2026)**: o novo fica na branch principal, a atual vai para `v2`, e a atualização tem de levar
  o programa inteiro para quem já instalou. Sem arte paga: arte gerada com o Codex pelo agente Arthur.
- **Pronto na `main`**: escritório 3D editável, prédio com andares, agentes do Claude Code e do Codex, falar com os agentes
  com recibo e aprovação, cotas, central local, aplicativo de computador com atualização (Linux conferido aqui).
- **Aceite da 3.0.0 antes da tag**:
  1. `npm run desktop:verify` verde e teste do aplicativo montado verde no Windows e no Linux (automação do GitHub).
  2. O Fernando aceita o que a 3.0 ainda não tem (lista abaixo) ou espera as entregas.
  3. O Fernando autoriza a tag `v3.0.0`.

## O que a 2.x tinha e a 3.0 ainda não tem
Lista completa, função por função e com dono: `DEV/SPECS/PARIDADE.md`. A tabela abaixo é parcial.

A `v3.0.0` foi etiquetada em 26/12/2026 e **retirada do ar no mesmo dia por ordem do Fernando**: faltavam funções da 2.4.7.
Nenhuma versão 3 sai de novo antes de a lista de paridade fechar, a atualização funcionar e o Fernando dar novo OK.

| Item | Dono | Situação |
|---|---|---|
| Ordem direta ao agente vivo do OpenBot (e Hermes, Muse e outros) | Agentes | a fazer; hoje só observar |
| Acesso remoto seguro e controle pelo celular | Agentes (central), Arquiteto (tela), Design | pronto, desligado por padrão (Quick Tunnel sob demanda, pareamento, três níveis, confirmação no computador). Conferido só com túnel de mentira; falta celular e túnel de verdade, com OK do Fernando |
| Terminal ao vivo / sessão bonita dentro do escritório | Agentes (central), Arquiteto (tela) | pronto, desligado por padrão, só Claude Code. Conferido no Linux, inclusive no aplicativo montado; falta Windows e macOS |
| Recibos, fila e pedidos de aprovação que sobrevivem a reinício | Agentes | a fazer |
| Bonecos novos HD-2D no lugar do gerador herdado | Arthur (arte), Design (direção), 3D (cena) | piloto encomendado |
| Painel de atualização dentro da tela (hoje são janelas do sistema) | Design, Arquiteto | a fazer |
| Extensão do Chrome | Arquiteto | pronta em `apps/chrome-extension` (conferida em Chromium real; falta painel lateral de verdade, Windows e macOS) |
| Ferramentas que a 2.x instalou (Claude Code, Codex) | Arquiteto, Agentes | a 3.0 usa as que já existem na pasta de dados; não instala novas |
| Linha de comando | Arquiteto | pronta, menor que a da 2.x: `aioffice status`, `agents`, `quotas`, `send` (`apps/desktop/cli.mjs`). A do Maestro não volta |
| Instalação das ferramentas dos provedores | — | fora da 3.0, sem plano |
| Escritórios 2D da 2.x | — | não são convertidos; fora da 3.0 |

## Roteiro depois da 3.0
1. Remoto e celular: teste com celular e túnel de verdade; endereço fixo (túnel nomeado com Access) no lugar do temporário.
2. Adaptadores: OpenBot primeiro, depois Hermes e Muse.
3. Arte: lote completo depois do piloto aprovado (personagens, texturas, quadros).
4. Editor: perfil leve para celular, perda de contexto 3D, andar cheio.

## Decisões em aberto (valem as recomendações até o Fernando dizer outra coisa)
- Caminho do acesso remoto: túnel nomeado da Cloudflare com Access (recomendado) ou Tailscale.
- Qual Hermes e onde ele roda; papel do Muse.
- Modo 2D: trocar por um modo lista (recomendado).
- Nível "editar" do Codex disponível ou não (ele roda comandos na pasta sem perguntar).
- Modelo padrão dos turnos abertos pela central, por causa da cota.
