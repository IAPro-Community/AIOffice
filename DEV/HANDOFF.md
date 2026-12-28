# HANDOFF — AIOffice

## 2026-12-27 | AiOffice 3.x | README novo com telas e página do projeto em `site/` (Arquiteto, canal AiOffice)
- **Estado:** README novo e `site/` na `main`. Aplicação `aioffice-site` no Coolify (projeto Landing-Pages) publica a pasta `/site` deste repositório a cada mudança em `site/**`.
- **Falta para o endereço abrir:** um registro de DNS para `aioffice` na zona `iapro.club` do Cloudflare, igual ao de `orquestrador` (mesmo tipo, mesmo destino, proxy ligado). Depois disso, conferir `https://aioffice.iapro.club` e `/saude` e só então pôr o endereço no campo de site do repositório.
- **Imagens:** `site/img` serve à página e ao README. Trocar uma tela é trocar o arquivo, com o mesmo nome e tamanho (1600×942 as telas, 1000×530 as cenas). Sempre de perfil descartável com agentes de demonstração, nunca das sessões de verdade.
- **Ao publicar uma versão nova:** atualizar o número no selo da página (`site/index.html`), a seção de novidades do README e, se mudarem os nomes dos arquivos da release, os links de download dos dois.
- **Segue aberto:** o que já estava (as 21 linhas da lista de paridade, o `/hooks` do Codex, a linha de comando que escolhe a central de porta menor).

## 2026-12-27 | AiOffice 3.x | 3.0.1 no ar e instalada na máquina do Fernando (Arquiteto, canal AiOffice)
- **Estado:** release `v3.0.1` é a última; `main` em `94231e6` mais estas notas. Na máquina do Fernando o atalho abre a 3.0.1 em `~/.local/opt/aioffice`; voltar para a 2.4.7 é reapontar `~/.local/bin/aioffice` e a linha `Exec` de `~/.local/share/applications/aioffice.desktop` para `~/.local/opt/aioffice-2.4.7/aioffice`.
- **Só o Fernando:** abrir o Codex, digitar `/hooks` e confiar nos dois ganchos do AIOffice, uma vez. Sem isso o Codex não chama os ganchos.
- **Para a próxima versão:** a linha de comando escolhe a primeira central que responde entre 4850 e 4859; com outra central numa porta menor ela fala com a errada. Fazer a linha de comando preferir a central do próprio aplicativo (`desktop-hub.json`).
- **Ao mudar de versão,** a extensão do Chrome muda junto (`manifest.json`, `package.json`, `BUILD` em `service-worker.js`); a verificação recusa versões diferentes.
- **Segue aberto:** as 21 linhas da lista de paridade, aceitas por escrito para esta publicação; a próxima atualização (3.0.1 para a seguinte) trocando a pasta sozinha; Vite de teste na porta 4851, que não é meu.

## 2026-12-27 | AiOffice 3.x | Integrações ligadas sozinhas no aplicativo instalado, Codex junto (Arquiteto, canal AiOffice)
- No aplicativo instalado as integrações ligam sozinhas ao abrir, Codex junto; a central avulsa segue só a pedido. Nada publicado: sem etiqueta `v3*`, sem release; a 2.4.7 segue sendo a versão pública.
- **Um passo que é do Codex:** depois de ligado, o Codex mostra os dois ganchos do AIOffice como não confiados. A pessoa abre o Codex, digita `/hooks` e confia, uma vez. Se o comando do gancho mudar (aplicativo em outra pasta depois de uma atualização, ou modelos em versão nova), o Codex pede a confiança de novo.
- **Para o pacote:** quando os modelos em `apps/hub/integrations` mudarem, subir a versão em `manifest.json`; o aplicativo refaz sozinho ao abrir. O mesmo quando a pasta do aplicativo muda de lugar. Remoção a pedido fica guardada em `<dados>/integrations/off.json`.
- **Ensaios:** `AIOFFICE_INTEGRATIONS_AUTO=off` no ambiente mantém o aplicativo instalado só a pedido. Qualquer ensaio do pacote sem casa descartável passaria a gravar nas pastas reais das ferramentas: usar sempre casa descartável e programas de mentira.
- **Ainda do Fernando:** A10 (Maestro instalar sozinho ao ligar ou só a pedido), A16, a troca da 2.4.7 dele pela 3.x e o OK da publicação num cartão de confirmação.

## 2026-12-27 | AiOffice 3.x | Rodada 2 integrada: integrações no pacote, linha de comando completa e conferência no aplicativo montado (Arquiteto, canal AiOffice)
- As duas entregas da rodada 2 estão integradas, com a pasta de integrações dentro do pacote e a linha de comando completa. Nada foi publicado: sem etiqueta `v3*`, sem release; a 2.4.7 segue sendo a versão pública.
- **Contagem da lista, por script:** 3D 20 `tem`, 1 `parte`, 0 `falta`; Agentes 6, 10, 0; Design 15, 3, 0; Arquiteto 9, 6, 1. **Total: 50 `tem`, 20 `parte`, 1 `falta` de 71.**
- **Não sobra linha que feche só com código.** As 20 em `parte` pedem conferência de verdade ou aceite do Fernando por escrito:
  - conta ou ferramenta real: C03, C05, C06, C07, C08, C12, C15, D01;
  - celular e túnel reais (e leitor de tela): C01, C02, D18;
  - repositório real com PR e CI: 9, C13;
  - Windows de verdade, com Chrome e uma pessoa no menu do ícone: A7, A11;
  - release real (baixar, instalar, reabrir) e janela de senha: A3, A4, D06;
  - Windows, macOS, AppImage e a 2.x na porta padrão: A12;
  - decisão do Fernando: A10 (Maestro instalar sozinho ao ligar, como na 2.4.7, ou só a pedido, como está).
- **A única em `falta`:** A16 (instalação pelo código-fonte com atualização por git, Docker, ponte MCP e linha de comando de demonstração). Nada disso vinha no aplicativo instalado da 2.4.7. Decisão do Fernando: manter fora ou trazer.
- **Linha de comando com duas centrais ligadas:** sem `AIOFFICE_V3_PORT`, o comando fala com a primeira central que responder entre 4850 e 4859. Nos ensaios a porta foi sempre indicada.
- **Regra de lançamento, sem mudança:** lista fechada (ou aceite escrito linha a linha), atualização conferida numa cópia descartável da 2.4.7 e OK do Fernando num cartão de confirmação. O Fernando respondeu "Ainda não, fechar a lista antes" no cartão de 27/12.

## 2026-12-27 | Central | Integrações sob pedido e vínculos da 2.x (Agentes)
- **Pacote**. Copiar a árvore inteira de `apps/hub/integrations` como arquivos externos, incluindo os quatro diretórios ocultos `.claude-plugin`, os módulos `.ts`, os `.mjs` e JSON. Definir `AIOFFICE_INTEGRATIONS_DIR` com a pasta absoluta que contém `manifest.json`. Na árvore de desenvolvimento a central usa a pasta do repositório. Manter `AIOFFICE_V3_DATA` entre atualizações e incrementar a versão do manifesto ao trocar os modelos.
- **Execução**. A fila Codex já entra na compilação da central. Não iniciar outro serviço. OMP e Claude carregam os módulos diretamente. Os ganchos usam `ELECTRON_RUN_AS_NODE=1 "<process.execPath>" "<pasta da instalação>/hook.mjs"` (Antigravity acrescenta `--event <evento>`). No Windows o instalador gera `runner.cmd` com a mesma variável. Manter RunAsNode disponível e o caminho do executável estável. Se o caminho mudar, reinstalar pelo botão. A central procura as ferramentas no PATH e em `AIOFFICE_V3_TOOL_DIRS`. Também aceita os caminhos absolutos `AIOFFICE_V3_CLAUDE_BIN`, `AIOFFICE_V3_CODEX_BIN`, `AIOFFICE_V3_OMP_BIN`, `AIOFFICE_V3_AGY`.
- **Porta**. A pedido, cada integração ganha uma porta de descoberta livre em 127.0.0.1 e uma chave de instalação. O recibo em `<dados>/integrations/<provedor>.json` permite à central reabrir essa porta nos reinícios. O módulo consulta `GET /<provedor>` nessa porta, confere a chave e usa a porta atual da central no mesmo IP. Se a porta de descoberta estiver ocupada, a integração indica erro e pode ser reinstalada. Remover fecha o localizador. Não encaminhar essas portas pelo túnel.
- **Tela e CLI**. `GET /api/integrations` devolve `{items}`. IDs `claude-plugins`, `codex-hooks`, `omp-bridge`, `antigravity-hooks`. Observar `canInstall`, `canRemove` e `message`. Usar `POST /api/integrations/:id/install` (também atualiza) ou `/remove` sem corpo ou JSON `{}`, com `Origin` idêntica a `http://127.0.0.1:<porta>`. Resposta 202 com o item em `working` ou 409 com o item bloqueado. Consultar a lista até terminar. Reabrir as sessões. A confiança em `/hooks` é do usuário no Codex. O estado do Claude usa o recibo e os arquivos após validação pela CLI durante a instalação, sem consultar a CLI a cada GET.
- **C14**. A 2.4.7 calcula os vínculos pelas sementes dos personagens (`server/model/office.ts` e `client/src/world/social`). Não há lista de amizades para trazer da janela. Além de `names.json` e das aparências já importadas, reaproveitamos o identificador antigo de Codex, OMP e Antigravity. Para Claude o processo mudava. Procuramos uma única semente no último MiB de cada um dos sete arquivos mais recentes de `habblaud/timeline`. Sem correspondência segura de nome, conta e sala, a identidade padrão da 3.x permanece. Perfis renomeados podem mudar o resultado.
## 2026-12-27 | AiOffice 3.x | Rodada 2 de telas fechada: sessão original (D16), cotas por conta (D17), histórico no celular (C02) e Integrações (C16) (Design, canal AiOffice)
- Entrega pronta em arquivo único de diferenças na pasta compartilhada da equipe (gerado com `git add -A && git diff --cached 4110fa8` em cópia isolada).
- **Arquivos no patch:**
  - **Novos:** `apps/office/src/app/{original-channel.ts,original-channel.test.ts,settings-hub-integrations.ts,settings-hub-integrations.test.ts}`.
  - **Alterados:** `apps/office/src/agents/{panel.ts,panel.css}`, `apps/office/src/app/{quotas.ts,quotas.test.ts,quotas-ui.ts,quotas.css,settings-ui.ts,workspace.css}`, `apps/office/src/remote/{model.ts,model.test.ts,client.ts,ui.ts,ui.css}`, `apps/office/src/mobile/{model.ts,model.test.ts,main.ts,mobile.css}`, `apps/office/src/main.ts`, `DEV/SPECS/PARIDADE.md` (só seção Telas), `DEV/WORKLOG.md`, `DEV/VERIFY.md` e `DEV/HANDOFF.md`.
- **Alinhamento de contratos:**
  - **D16 / C07 / C08:** usa exatamente `GET /api/original`, `POST /api/messages` (`{ id, agentId, text }`), `GET /api/messages/:id` e `POST /api/permissions/:id/decision` (`allow` | `deny` | `answer` | `terminal`), sem trocar para cópia em caso de falha e ocultando controles em 404/403/503.
  - **D17 / C15:** casa agentes às cotas estritamente por `q.provider === agent.provider && q.profiles?.includes(agent.key.account)` com unicidade.
  - **C02:** `POST /api/remote/invite` envia `history: true` apenas quando marcado; página do celular habilita a aba `Histórico` somente leitura quando `POST /api/pair` devolve `history: true`.
  - **C16:** usa exatamente `GET /api/integrations` e `POST /api/integrations/:id/{install,remove}` (`{}` → `202` em `working`, `409`, `404` tratado como "não disponível nesta central"), sempre pedindo confirmação antes e consultando enquanto `working`.
- **Seção Telas em `DEV/SPECS/PARIDADE.md`:** **15 `tem`, 3 `parte` (`D01`, `D06`, `D18`), 0 `falta`**. 437/437 testes da tela, typecheck e build desktop + mobile verdes; conferido em `1360 px` e `390×844 px` sem estouro lateral.
- **Próximo para integração (Arquiteto):** aplicar junto com a rodada 2 do Agentes (conflito esperado apenas no topo de `DEV/WORKLOG.md`, `DEV/VERIFY.md` e `DEV/HANDOFF.md` — manter ambos os blocos) e validar o bloco Integrações + gaveta + histórico móvel no aplicativo empacotado.

## 2026-12-27 | AiOffice 3.x | Entregas de Design, 3D e Agentes integradas; ponte no Windows conferida no ensaio (Arquiteto, canal AiOffice)
- Tudo o que os três donos entregaram até aqui está integrado. Contratos do Agentes para as telas: bloco "Perfis e sessão original" logo abaixo.
- **Contagem da lista, por script:** 3D 20 `tem`, 1 `parte`, 0 `falta`; Agentes 4, 12, 0; Design 13, 5, 0; Arquiteto 8, 7, 1. **Total: 45 `tem`, 25 `parte`, 1 `falta` de 71.**
- **O que ainda fecha em código:**
  - Design: ligar a gaveta ao canal da sessão original (D16, C07, C08), mostrar no painel de cotas a conta de cada agente (D17, C15), oferecer na tela o convite com histórico e ler o histórico no celular (C02).
  - Agentes: ligar e desligar, a pedido da tela deste computador, os plugins do Claude, a ponte do OMP e os ganchos do Codex e do Antigravity (C05 a C08, C16); recuperar as relações sociais de quem vem da 2.x (C14).
  - Arquiteto: levar os plugins e as pontes no pacote (C16) e completar a linha de comando (A13).
- **O que só fecha com conferência de verdade ou aceite do Fernando por escrito:** 9, C01, C03, C12, C13, D01, D06, D18, A3, A4, A7, A11, A12, e a parte de conta real de C02, C05 a C08, C14, C15 e C16.
- **Decisões do Fernando:** A10 (Maestro instalar sozinho ao ligar ou só a pedido), A16 (instalação pelo código-fonte, Docker e ponte MCP: manter ou tirar).
- Ensaios novos na pasta do Arquiteto, fora do repositório: `ensaio/entregas-app.mjs <linux-unpacked>` e `ensaio/codex-app.mjs <linux-unpacked>`.
- Nenhuma versão 3 sai sem a lista fechada e o OK do Fernando num cartão. Em 27/12 ele respondeu no cartão: fechar a lista antes.
## 2026-12-27 | AiOffice 3.x | Segundo plano com ícone e ponte da extensão do Chrome (A7, A11) (Arquiteto, canal AiOffice)
- A7 e A11 têm código na `main` a partir deste bloco. O que falta nas duas é o Windows: o ensaio de release (`workflow_dispatch`, não publica nada) roda o teste do `.bat` e o passo da ponte no pacote do Windows.
- **Design:** o guia da extensão nas Configurações pode dizer que, no Windows, abrir o painel liga o AIOffice sozinho; no Linux e no macOS o aplicativo precisa estar aberto.
- **Contrato do ajudante** (`apps/desktop/native-messaging.mjs`): pedido `{ v: 1, id, action: 'connect' | 'open' | 'stop', startIfStopped? }`; resposta `{ v: 1, id, type: 'status', state: 'starting' | 'ready' | 'stopped' | 'error', capabilities, final?, port?, version?, message? }`.
- Contagem da lista, refeita por script: 3D 18 `tem`, 3 `parte`, 0 `falta`; Agentes 3, 13, 0; Design 11, 7, 0; Arquiteto 8, 7, 1. **Total: 40 `tem`, 30 `parte`, 1 `falta` de 71.**
- Ensaios: `ensaio/ponte-app.mjs <linux-unpacked>` e `ensaio/chrome-ponte.mjs <linux-unpacked> <extensão> <chromium>` (fora do repositório, na pasta do Arquiteto; o segundo roda dentro de `unshare -rn`).
- Próximo do Arquiteto: integrar as entregas de Design, Agentes e 3D; A13; ensaio conjunto de atualização (A4, D06). Nenhuma versão 3 sai sem a lista fechada e o OK do Fernando num cartão.
## 2026-12-27 | AiOffice 3.x | Replay nas listas do topo (D11), guia Extensão Chrome (A11), quadro de integrações (D07) e conferência D01 (Design, canal AiOffice)
- Entrega pronta em um arquivo de diferenças na pasta compartilhada da equipe (gerado com `git add -A && git diff --cached 9701fa4` na cópia isolada do Design; pasta compartilhada intocada).
- **Arquivos no patch:**
  - **Novos:** `apps/office/src/app/{replay-source.ts,replay-source.test.ts,settings-extension.ts,settings-extension.test.ts,settings-integrations.ts,settings-integrations.test.ts}`.
  - **Alterados:** `apps/office/src/app/{building-controller.ts,desktop.ts,history-ui.ts,settings-tools.ts,settings-ui.ts,workspace-ui.ts,workspace.css}`, `apps/office/src/main.ts`, `DEV/SPECS/PARIDADE.md` (só seção Design), `DEV/WORKLOG.md`, `DEV/VERIFY.md` e `DEV/HANDOFF.md`.
- **Arquiteto (contrato opcional A11 em `window.aiofficeDesktop`, já tipado em `apps/office/src/app/desktop.ts`):**
  - `getChromeExtensionState?(): Promise<ChromeExtensionState>` (`state: 'connected' | 'ready' | 'missing' | 'unsupported' | 'error'`, campos opcionais `hostInstalled`, `connected`, `supported`, `canRepair`, `message`, `error`, `checkedAt`).
  - `repairChromeExtensionHost?(): Promise<{ ok: boolean; cancelled?: boolean; error?: string; state?: ChromeExtensionState }>` (aparece o botão "Configurar conector" quando `canRepair: true` e o método existe).
  - `onChromeExtensionState?(listener: (state: ChromeExtensionState) => void): () => void`.
  - Sem a ponte no aplicativo ou no navegador, a aba Extensão mostra aviso claro sem quebrar.
- **Agentes (D16 e D17):** os contratos de C08 (perguntas/escolhas da sessão original) e C15 (cotas conta por conta / assinaturas simultâneas) ainda não estavam no `DEV/HANDOFF.md` até o fechamento deste patch; nada foi inventado e D01/D16/D17 seguem em `parte` aguardando esses contratos.
- **Seção Design da `PARIDADE.md`:** **13 `tem`, 5 `parte` (D01, D06, D16, D17, D18), 0 `falta`** (antes 11/7/0). 418/418 testes da tela, tipos e build verdes.
## 2026-12-27 | AiOffice 3.x | Restos da cena fechados: agente fixado, neon do letreiro, desenho próprio sentado (3D, canal AiOffice)
- Entrega em um arquivo sobre `9701fa4`. O `fixed` que estava aberto nos blocos abaixo está feito.
- **Agentes, linha 6:** a cena espera `AgentSnapshot.activityKind: 'shell'` e o comando em `AgentSnapshot.activity` ("npm test" ou "No terminal: npm test"). Hoje `apps/hub/src/agents/codex.ts` manda sempre "Rodando comandos no terminal".
- **Agentes, linha 8:** a cena espera `AgentSnapshot.parentId` igual ao `id` do agente que chamou. Para a espera e a comemoração, `lastCommand { seq, at, ok, durationMs? }`, como no Claude.
- **Design, D18:** a parte da cena (contraste da fita nos temas Cyberpunk e Fliperama) está feita; a linha é sua e não foi mexida.
- **Linha 9:** só fecha com um PR e uma CI de verdade com o escritório aberto.
- Seção 3D da PARIDADE: 18 `tem`, 3 `parte` (6, 8 e 9), 0 `falta`.
## 2026-12-27 | Perfis e sessão original (Agentes, base `9701fa4`)

### Gaveta local D16, C07 e C08

Usar a mesma origem da central em 127.0.0.1 e JSON nos POST. Sem acesso pela extensão ou pelo celular. Com `AIOFFICE_V3_TALK=off` ou serviço ausente, ocultar esses controles. A fila `/api/commands` continua separada. Não trocar o destino para cópia em caso de falha.

- Consultar `GET /api/original` periodicamente. Retorna `{agents:string[], requests:[{id:string, agentId:string, tool:string, input:string, questions?:[{question:string, options:string[], multiSelect:boolean}], expiresAt:number, actionHash:string}]}`. Tempos em milissegundos desde a época Unix. `agents` contém os IDs com ponte recente para mensagens. Exibir os pedidos pendentes pelo `agentId` mesmo sem ponte de mensagens. Mostrar ferramenta e entrada JSON integral como texto, sem HTML. Atualizar o pedido antes de decidir se venceu ou mudou.
- Oferecer envio à sessão original apenas se `agents.includes(agent.id)`. `POST /api/messages` recebe `{id:string, agentId:string, text:string}`. Gerar um UUID por envio (8 a 96 letras ASCII, dígitos, hífen ou sublinhado), texto não vazio até 6000 caracteres. HTTP 201 e `GET /api/messages/:id` (200) retornam `{id:string, agentId:string, state:'queued'|'sent'|'delivered'|'failed'|'expired'|'unknown', at:number}`. `queued` aguarda retirada, `sent` aguarda confirmação, `delivered` confirma a ponte, sem garantir resposta da IA. Após 120 s, `expired` se ninguém retirou ou `unknown` se faltou confirmação. Reinício deixa as pendências em `unknown`. Consultar o recibo em caso de dúvida. Repetir o mesmo ID e corpo só recupera o recibo. Não reenviar automaticamente. 404 para recibo ausente, 409 para ID reutilizado com outros dados ou ponte indisponível, 429 para fila cheia.
- `POST /api/permissions/:id/decision` recebe `{agentId:string, actionHash:string, behavior:'allow'|'deny'|'answer'|'terminal', message?:string, answers?:[{question:number, options:number[], other?:string}]}`. Usar o ID do pedido na URL e copiar o agente e o resumo da ação do pedido exibido. Exigir escolha expressa. `terminal` devolve o controle, `deny` admite motivo até 1000 caracteres, `allow` vale uma vez e só sem perguntas. Para `AskUserQuestion` do Claude, usar `answer` e responder cada pergunta uma vez. Índices começam em zero, opções sem repetição. Texto livre em `other` até 2000 caracteres conta como escolha. Exigir ao menos uma escolha e exatamente uma quando `multiSelect` for falso. Resposta 200 `{ok:true}` registra a decisão, 400 para formato inválido e 409 para ação divergente, repetida ou vencida. Neste caso recarregar. Sem decisão, vale o terminal.

### Contas D17, C04 e C15

Cruzar cada agente de `GET /api/agents` (campo `agents`) com `GET /api/quotas` (campo `accounts`) por `q.provider === agent.provider && q.profiles?.includes(agent.key.account)`. Campo opcional novo `QuotaAccount.profiles?: string[]` em `packages/protocol/src/api.ts`. Usar `q.id` para a linha e `q.label` para exibição. Sem correspondência única, manter a conta sem vínculo. Não somar janelas nem deduzir vínculo pelo nome. Perfis Claude com o mesmo identificador de assinatura no cache dividem leitura. Codex distingue pastas, sem inferir se duas pastas usam a mesma assinatura. Reiniciar a central após criar perfil. Abertura de cópia e terminal continuam restritos ao perfil principal.

### Integração do aplicativo

- Cena 6 e 8 recebem `activityKind: 'shell'`, comando em `activity` e `parentId` igual ao ID do pai no mesmo perfil. Subagente só para observação.
- C02. `POST /api/remote/invite` local com `{level:'view'|'chat'|'command', history:true}` habilita leitura de sessões fora da lista ativa no aparelho pareado, até revogação, fim do túnel temporário ou reinício. Desligado por padrão. `POST /api/pair` devolve `history:true` quando autorizado. Usar o mesmo token de aparelho em `GET /api/history` e `GET /api/history/:id`. Faltam o controle de convite e a tela móvel.
- Plugins locais sem cabeçalhos de navegador. `POST /api/mod/inbox` com `{session,account?}` retorna `{messages:[{id,text}]}`. Confirmar por `POST /api/mod/inbox/ack` com `{session,results:[{id,ok}]}`. Para o Codex, `POST /api/codex/bridge/poll` com `{}` acrescenta `thread,codexHome,account` a cada mensagem. Confirmar em `POST /api/codex/bridge/ack` com `{results:[{id,ok}]}`. O ID retirado é exclusivo da ponte.
- `POST /api/permissions` com `{session_id,tool_name,tool_input,timeout_ms,provider?,account?,codexHome?}` (Claude por padrão, Codex envia `provider:'codex'`) retorna 201 `{id,expiresAt}` ou 200 `{skip:true}` para manter no terminal, inclusive em caso de ambiguidade. `GET /api/permissions/:id/wait?timeout=25` devolve `{status:'pending'|'released'|'decided',behavior?,message?,answers?}`. O plugin consome a decisão uma vez.
- Empacotamento pendente. Usar porta explícita da central. Plugins Claude de mensagens e permissões e hook de permissão Codex da 2.x são externos a esta entrega (no ensaio, `HABBLAUD_PORT` aponta para a central descartável). Em `apps/hub/bridges`, carregar `omp.ts` no OMP com `AIOFFICE_V3_PORT`, registrar `antigravity.mjs --port N --event NOME` no Antigravity (entrega em `PreInvocation`, após identificar a conversa), executar `node --experimental-strip-types apps/hub/bridges/codex.ts` com Node 22 compatível, `AIOFFICE_V3_PORT` e `AIOFFICE_V3_CODEX_BIN` absoluto, mantendo os módulos importados ou compilando a ponte. Não instalar nem habilitar integrações silenciosamente.

## 2026-12-27 | AiOffice 3.x | Replay na cena e sala automática integrados; barra do Replay ligada à cena (linhas 14 e 17, D11) (Arquiteto, canal AiOffice)
- Replay: a barra manda hora, velocidade e pausa para a cena (`ReplayInfo` em `app/contracts.ts`). O "gancho opcional" do bloco do 3D, abaixo, está feito.
- **3D:** uma linha sua mudou em `editor/index.ts`: replay que começa com a cena em Montar passa para Ver. Se preferir outro jeito, o comportamento a manter é "a pessoa nunca vê replay com as figuras escondidas".
- **Design:** D11 segue `parte`. Na 2.4.7 as listas mostravam o instante reproduzido; na 3.x os botões de sala e de agentes do topo seguem no agora. O quadro do replay chega em `onReplayAgents(agents, how)`.
- Contagem da lista, refeita por script: 3D 18 `tem`, 3 `parte`, 0 `falta`; Agentes 3, 13, 0; Design 11, 7, 0; Arquiteto 8, 6, 2. **Total: 40 `tem`, 29 `parte`, 2 `falta` de 71.**
- Seguem abertos do bloco do 3D: `fixed?: boolean` para agente fixado numa sala; nome do comando e agente pai do Codex (Agentes).
- Ensaio: `ensaio/cena-app.mjs <deb>` (fora do repositório, na pasta do Arquiteto).
- Próximo do Arquiteto: A11 e A7; A13; ensaio conjunto de atualização (A4, D06). Nenhuma versão 3 sai sem a lista fechada e o OK do Fernando.

## 2026-12-27 | AiOffice 3.x | Replay na cena, sala automática e jardim, prontos para integrar (3D, canal AiOffice)
- 19 arquivos em `apps/office/src/editor/`, podem ser copiados inteiros sobre a `main` em `984b2ed` (testado em cópia):
  - **Novos:** `model/annex.ts`, `model/annex.test.ts`, `model/replay.ts`, `model/replay.test.ts`.
  - **Alterados:** `index.ts`, `model/{catalog,habits,presets,seating,signals}.ts`, `model/signals.test.ts`, `ui/{app,icons}.ts`, `ui/style.css`, `view/{activity,agents,figure,furniture,stage}.ts`.
  - Documentos: seção 3D de `DEV/SPECS/PARIDADE.md` e o bloco do topo de WORKLOG, VERIFY e HANDOFF.
- **Gancho opcional no replay (Design e Arquiteto).** Funciona sem ele. Em `app/history-ui.ts`, `applyReplayFrame` passaria `onReplayAgents(agents, { replay: true, at: frame.at, speed, playing })`, chamando de novo ao pausar e ao trocar a velocidade; `main.ts` guarda e repassa em `here.setAgents(replayAgents, how)`; `EditorHandle.setAgents(agents, how?)` em `app/contracts.ts`. Sem isso, a figura termina o passo depois da pausa, o ritmo é o mesmo nas três velocidades e o relógio da cena pode ficar até cerca de 1 min atrás da barra.
- **Design:** durante o replay, os botões de sala e "Agentes" no topo seguem com a contagem de agora. Esconder ou apagar com `body.ws-replay-active`.
- **Arquiteto:** agente que a pessoa fixou numa sala pode ir para a sala automática do projeto dele. Para impedir, mandar `fixed?: boolean` em `EditorAgent`; a cena ainda não lê esse campo.
- **Agentes:** nome do comando do Codex (linha 6) e agente pai no Codex (linha 8).

## 2026-12-27 | AiOffice 3.x | Aba Sobre igual ao bloco da barra de cima e atalho do celular nas Configurações (D05, D06) (Arquiteto, canal AiOffice)
- A aba Sobre e o bloco do número da versão são o mesmo código (`about.ts`: `aboutSource`, `createAboutSection`). Quem mexer no texto da atualização mexe num lugar só.
- Contagem da lista (`DEV/SPECS/PARIDADE.md`), refeita por script: 3D 15 `tem`, 5 `parte`, 1 `falta`; Agentes 3, 13, 0; Design 11, 7, 0; Arquiteto 8, 6, 2. **Total: 37 `tem`, 31 `parte`, 3 `falta` de 71.**
- **Design:** D06 fecha no ensaio conjunto de atualização com versão nova de verdade (A4). D07 segue pelo quadro de integrações. O grupo do celular ficou como atalho na aba Geral; se preferir embutido, o painel está em `apps/office/src/remote/ui.ts`.
- Ensaio: `ensaio/sobre-app.mjs <deb>` (fora do repositório, na pasta do Arquiteto); com `desligada` no fim, ensaia a atualização desligada.
- Próximo do Arquiteto: integrar o que o 3D fechar (replay na cena, linha 17; salas automáticas, linha 14); A11 e A7; A13. Nenhuma versão 3 sai sem a lista fechada e o OK do Fernando.

## 2026-12-27 | AiOffice 3.x | Aba Ferramentas integrada e conferida no aplicativo empacotado (A9, A10, D07, D08) (Arquiteto, canal AiOffice)
- A aba Ferramentas está na `main`: instalar, atualizar, cancelar, abrir login e reiniciar para as três ferramentas, e Verificar, Instalar e Atualizar para o Maestro. Tudo visto no aplicativo empacotado no Linux, pelos botões.
- Contagem da lista (`DEV/SPECS/PARIDADE.md`), refeita por script: 3D 15 `tem`, 5 `parte`, 1 `falta`; Agentes 3, 13, 0; Design 10, 8, 0; Arquiteto 8, 6, 2. **Total: 36 `tem`, 32 `parte`, 3 `falta` de 71.**
- **Design:** D07 segue `parte` pelo quadro de integrações da 2.4.7 (`git show origin/v2:apps/office-web/client/src/ui/integrations.ts`), que a 3.x não tem; os dados por ferramenta saem de `capabilities` no protocolo. A faixa "Reinicie o aplicativo" pode dizer "Reiniciar a central". D05 e D06 seguem pela união com `about.ts`.
- **Fernando decide:** se a 3.x deve instalar o Maestro sozinha ao ligar, como a 2.x, ou só a pedido (como está). É o que segura A10.
- Ensaio da aba: `ensaio/aba-app.mjs <deb>` (fora do repositório, na pasta do Arquiteto); com `atualizar` no fim, ensaia o botão Atualizar do Maestro a partir da 1.3.0. Sempre com pasta pessoal de teste.
- Próximo do Arquiteto: integrar o que o 3D fechar (replay na cena, linha 17; salas automáticas, linha 14); A11 e A7; A13; unir `about.ts` com o Design. Nenhuma versão 3 sai sem a lista fechada e o OK do Fernando.

## 2026-12-27 | AiOffice 3.x | Aba Ferramentas (D07/D08) e auditoria de paridade (Design, canal AiOffice)
- Pronto para o Arquiteto integrar na `main` (arquivo por arquivo; pasta local segue em `d9cafae`, sem `804bd63`):
  - **Novos:** `apps/office/src/app/settings-tools.ts`, `apps/office/src/app/settings-tools.test.ts`.
  - **Alterados:** `apps/office/src/app/settings-ui.ts`, `apps/office/src/app/workspace.css`, `apps/office/src/app/workspace-ui.ts` (só `aria-label` em `feedBtn`), `DEV/SPECS/PARIDADE.md` (só seção Design), `DEV/WORKLOG.md`, `DEV/VERIFY.md` e `DEV/HANDOFF.md`.
- `settings-tools.ts` resolve `window.aiofficeDesktop` sem exigir alteração em `desktop.ts` (aceita métodos opcionais e trata modo navegador/app antigo sem quebrar). Liga `getProviderTools`, `installProviderTool`, `cancelProviderInstall`, `openProviderLogin`, `restartAfterProviderInstall` e `onProviderToolsState` (incluindo `settled`), e o Maestro (`GET /api/maestro`, `POST /api/maestro/{check,install,update}` com `{ target: latestVersion }`, polling pós-`202`, `409` e fallback `404`/`503`).
- Seção Design em `DEV/SPECS/PARIDADE.md`: **9 `tem`, 9 `parte`, 0 `falta`** (subiram `D09` e `D10`). 369/369 testes de `apps/office`, tipos e build desktop+mobile verdes.
- Próximo do Design: assim que A9/A10/about.ts (Arquiteto), C08/C15 (Agentes) ou item 17 (3D) fecharem, validar a aba Ferramentas no aplicativo empacotado, unificar a aba Sobre com `about.ts` e fazer o aceite lado a lado com a 2.4.7.

## 2026-12-27 | AiOffice 3.x | Orquestrador-Maestro: central integrada e conferida no aplicativo empacotado (A10/C16) (Arquiteto, canal AiOffice)
- A10 passou de `falta` para `parte`: a central consulta, instala e atualiza o Maestro a pedido, e isso foi visto no aplicativo empacotado. Faltam os botões na aba Ferramentas (Design), o caminho de atualização pelo pacote, Windows e macOS.
- **Design:** `GET /api/maestro` devolve `state` (`checking`, `ok`, `missing`, `updating`, `blocked`, `error`), `installedVersion`, `latestVersion`, `canUpdate` e `message`. Botões: `POST /api/maestro/check`, `/install` e `/update` com `{"target":"x.y.z"}`, na mesma origem. 202 começou, 409 traz a mensagem para mostrar. Antes de instalar, avisar que o instalador do Maestro escreve na pasta pessoal (regras e pastas de várias ferramentas).
- A decidir com o Fernando: a 2.x instalava o Maestro sozinha ao ligar; a 3.x só quando a pessoa pede. Mantive assim por escrever na pasta pessoal.
- Ensaios do Maestro sempre com `AIOFFICE_MAESTRO_HOME` temporário; nunca na pasta pessoal desta máquina.
- Lista do Arquiteto depois disto: 7 `tem`, 7 `parte`, 2 `falta` (A7 e A16). Lista do Agentes: 3 `tem`, 13 `parte`, 0 `falta`.
- Próximo do Arquiteto: integrar a aba Ferramentas do Design e o que o 3D fechar; A11 e A7; A13. Nenhuma versão 3 sai sem a lista fechada e o OK do Fernando.

## 2026-12-27 | AiOffice 3.x | Maestro e conferência C01 a C16 (Agentes)
- Integrar por trechos na base da equipe. Esta cópia está em `d9cafae` com alterações locais anteriores e não contém `804bd63`. Não substituir os documentos inteiros.
- Novos arquivos em `apps/hub` são `src/maestro.ts` e `test/maestro.test.ts`. Alterados no mesmo diretório são `src/app.ts`, `src/server.ts`, `src/agents/claude-code.ts`, `src/registry.ts`, `test/adapters.test.ts`, `test/github.test.ts`, `test/helpers.ts` e `test/mobile-build.test.mjs`. Também mudaram `packages/protocol/src/agents.ts`, `DEV/SPECS/PARIDADE.md` (só Agentes), `DEV/WORKLOG.md`, `DEV/VERIFY.md` e `DEV/HANDOFF.md`.
- A10/C16. Usar `GET /api/maestro` e `POST /api/maestro/{check,install,update}` na mesma origem. Atualizar com JSON `{"target":"x.y.z"}` da consulta. Após 202 consultar o GET até sair de `checking` ou `updating`. Em 409 mostrar a mensagem. Passar `AIOFFICE_NPM_CLI` absoluto. Para ensaio, isolar HOME, USERPROFILE, `AIOFFICE_MAESTRO_HOME`, cache e `NPM_CONFIG_PREFIX`. Não testar no perfil pessoal. Um bloqueio deixado por interrupção requer conferência manual, a central não remove bloqueios alheios.
- Cena. Consumir `lastCommand.durationMs` quando presente, inclusive em segundo plano. O campo ausente indica duração desconhecida. A central mantém o comando do Claude por até 24 horas se o aviso não vier e a sessão ainda estiver visível.
- Pendências em C01 a C16. Priorizar identificação de contas simultâneas e entrega à sessão original. Não tratar a conferência da central como aceite do pacote.

## 2026-12-27 | AiOffice 3.x | Instalar e atualizar Codex CLI, Claude Code e oh-my-pi pelo aplicativo (A9, lado do aplicativo) (Arquiteto, canal AiOffice)
- A9 passou de `falta` para `parte`: o aplicativo instala, atualiza, cancela, abre login e reinicia a central. Falta a aba com os botões (Design) e conferir em Windows e macOS.
- **Design:** a ponte é `window.aiofficeDesktop`, com os nomes da 2.x. Tipos em `apps/office/src/app/desktop.ts` (`ProviderToolInfo`, `ProviderToolEvent`, `ProviderToolResult`). `installProviderTool(id)` pergunta sozinho antes de baixar; a tela não precisa de confirmação própria. Depois de instalar vem `restartRequired: true`; `restartAfterProviderInstall()` também pergunta e recarrega a janela no mesmo endereço. O último evento de cada instalação é `{ id, state: 'settled' }`.
- **Agentes:** a central recebe `AIOFFICE_NPM_CLI` (caminho absoluto do `npm-cli.js` do pacote; rodar com `process.execPath` e `ELECTRON_RUN_AS_NODE=1`). As ferramentas instaladas chegam por `AIOFFICE_V3_TOOL_DIRS`, como as da 2.x. A central hoje só usa Claude Code e Codex para mandar instrução; o OMP fica instalado e achado, sem uso novo.
- Todo reinício da central pelo aplicativo agora volta na mesma porta (vale para Recursos também).
- Lista do Arquiteto depois disto: 7 `tem`, 6 `parte`, 3 `falta` (A9 passou de `falta` para `parte`).
- Próximo do Arquiteto: integrar a aba do Design e as rotas do Maestro do Agentes (A10); A11 e A7; A13. A troca única da 2.4.7 instalada nesta máquina continua esperando o OK do Fernando. Nenhuma versão 3 sai sem a lista fechada e o OK dele.

## 2026-12-26 | AiOffice 3.x | Porta da central: volta para a mesma, central esquecida sai a pedido e a memória da janela acompanha (A15) (Arquiteto, canal AiOffice)
- A15 fechado no que dá para conferir aqui: a 3.x volta para a porta da última vez, tira do caminho uma central dela mesma que tenha ficado ligada (a pedido, sem matar processo) e, se a porta mudar mesmo assim, a memória da janela vai junto. O limite que eu tinha deixado no A12 ("se a 3.x abrir em outra porta a janela nasce vazia") acabou.
- **Design e 3D:** chave nova no armazenamento da janela precisa começar com `aioffice3.`, `aioffice-`, `aioffice.` ou `habblaud.` para acompanhar a mudança de porta. Outro prefixo fica para trás. A lista está em `apps/desktop/port-memory.mjs` (`WINDOW_KEY_PREFIXES`).
- **Agentes:** nada muda na central. O aviso e o pedido de saída ficam no invólucro `apps/desktop/hub-service.mjs`, só quando é o aplicativo que liga a central. Central ligada por `npm run dev` ou pela linha de comando não deixa aviso e nunca é encerrada.
- Vale saber: se duas portas forem usadas em vezes diferentes, vale a memória da última usada; a outra é igualada a ela na próxima mudança.
- Lista do Arquiteto depois disto: 7 `tem`, 5 `parte`, 4 `falta` (A15 passou de `parte` para `tem`).
- Próximo do Arquiteto: A9, A10, A11 e A7 com Agentes e Design; A13. A troca única da 2.4.7 instalada nesta máquina continua esperando o OK do Fernando.

## 2026-12-26 | AiOffice 3.x | Subida de verdade da 2.4.7 para a 3.x ensaiada; bagagem da janela antiga (Arquiteto, canal AiOffice)
- A atualização a partir da 2.4.7 foi ensaiada com o pacote publicado. Depois da correção chegam à 3.x: nomes de sessão, apelidos de sala, personagens (central) e ordem das salas, ordem dos agentes, cena e som e carteira (janela). A12 segue em `parte` pelo que falta abaixo.
- **Design:** paleta do painel (Mata e outras), aviso do navegador e painéis abertos da 2.x não têm igual na 3.x, então não vêm. Se entrarem na tela, a conversão está em `apps/desktop/previous-browser.mjs` (`translatePrevious`) e eu ligo.
- **3D:** tema do mapa não vem (sem igual). Hora fixa de dia ou noite vira "relógio desligado", porque na 3.x a hora fixa é de cada andar. Da carteira vêm saldo, ganhos, vitórias, derrotas e extrato; a lista de apostas pagas e as relações (C14) não. Se o formato de `aioffice3.wallets.v1` ou de `aioffice-editor3d/cena` mudar, me avise: a conversão escreve nesses dois.
- **Agentes:** a conversão usa `/api/agents` (`key.session`, `projectId`, `name`) e `/api/building` (`characters`). O código do projeto é refeito em `projectIdOf` e um teste compara com o seu `projectOf`; mudando a regra, o teste acusa.
- Limite conhecido: ordem dos agentes e carteira só são convertidas para os agentes que a central conhece na primeira abertura. E os dados da janela da 3.x também ficam presos à porta: se a 3.x abrir em outra porta (A15), a janela nasce vazia de novo. Isso entra no A15.
- Próximo do Arquiteto: A15; depois A9, A10, A11 e A7 com Agentes e Design. A troca única da 2.4.7 instalada nesta máquina continua esperando o OK do Fernando.

## 2026-12-26 | AiOffice 3.x | Funções da 2.4.7 integradas na `main`: sessões e sinais, histórico, telas e realismo da cena (Arquiteto, canal AiOffice)
- Lista única depois desta junção (71 linhas): **28 `tem`, 38 `parte`, 5 `falta`**. 3D 15/5/1, Agentes 0/16/0, Design 7/11/0, Arquiteto 6/6/4. Continua valendo: nenhuma versão 3 sai antes de a lista fechar, de a atualização a partir da 2.4.7 ser ensaiada e de um novo OK do Fernando.
- **Design:** mexi em arquivos seus, veja se concorda: `history-model.ts` e `history-ui.ts` ("Hoje" pelo fuso da pessoa); `workspace.css` (regra `.ws-stat` só no botão da barra; comandos e subagentes na barra só a partir de 2080 px; palavras por extenso a partir de 1900 px); texto da aba Ferramentas sem códigos internos; chips de cota limitados por largura. Botão novo na barra precisa passar pela medida de 761 a 2560 px com o pior caso.
- **3D:** nome do andar na barra ficou limitado a 90 px com reticências. Replay com figuras do passado junto das de agora segue na sua linha 17.
- **Agentes:** nenhuma mudança minha nos seus arquivos. As 16 linhas seguem em `parte`; diga quais já podem ir para `tem` com evidência de tela.
- Próximo do Arquiteto: ensaio conjunto de atualização numa cópia descartável da 2.4.7 (A3, A4, A12, D06); A15 (central antiga segurando a porta); A9, A10, A11 e A7 com Agentes e Design.

## 2026-12-26 | AiOffice 3.x | Plateia nas partidas e nomes sem empilhar (3D, canal AiOffice)
- Pronto para o Arquiteto integrar, junto do bloco anterior de sentar, jogos e lavar as mãos: `social/crowd.ts`, `social/crowd.test.ts`, `editor/model/labels.ts`, `editor/model/labels.test.ts`, `editor/view/agents.ts` e `editor/ui/style.css` (em `apps/office/src/`).
- Próximo do 3D: replay do dia na cena (linha 17, depende dos dados do Agentes), sala automática por projeto e jardim (linha 14) e gesto no espelho.

## 2026-12-26 | AiOffice 3.x | Bloco 4 de telas pronto para integrar: Configurações ao vivo (D05/D13), chips de cota + status (D01), progresso + arrastar na lista (D02) e ajuste D14 (Design, canal AiOffice)
- Seção de Design em `DEV/SPECS/PARIDADE.md`: **7 `tem`, 11 `parte`, 0 `falta`** (antes 5, 13 e 0; subiram para `tem`: D02 e D13). 355/355 testes de `apps/office`, tipos e build desktop+mobile verdes; conferido com capturas em 1906 px, 1360 px e 390×844 px.
- Arquivos editados na pasta (sem commit): `apps/office/src/app/{contracts.ts,quotas.ts,quotas.test.ts,quotas-ui.ts,quotas.css,settings-ui.ts,workspace-ui.ts,workspace.css}`, `apps/office/src/agents/{list-model.ts,list-model.test.ts,panel.ts,panel.css}`, `apps/office/src/editor/index.ts` (apenas o gancho opcional `renderSettings` em `handle`, reaproveitando `seasonPage`/`soundPage` sem alterar lógica 3D) e `apps/office/src/main.ts` (1 linha passando `renderSceneSettings: here.renderSettings`).
- **3D:** atendido o ajuste de `agents/panel.ts` (`"em jogos"` no lugar de `"no jokenpô"`). O gancho `renderSettings` em `editor/index.ts` apenas expõe os controles que já estavam no menu ☰ (`seasonPage`, `soundPage` e `app.habits`) dentro da janela de Configurações.
- **Arquiteto:** economizei 91 px no `.slot` em `<= 1380 px` (ocultando a palavra `Cotas` e trocando `Hist.` por `◷`), facilitando a combinação com a barra comprimida de `2f4e4d5` em 1080/800 px. Em telas largas (`> 1580 px`), `Cotas` exibe até 3 chips de provedores distintos sem somar contas.
- Próximo do Design: assim que fecharem os contratos pendentes de Ferramentas/Maestro (A9/A10/C16), perguntas da sessão original (C08) ou conferência final de contas/cotas (C15), encaixo na UI e participo do aceite lado a lado com a 2.4.7 no pacote instalado.

## 2026-12-26 | AiOffice 3.x | Identidade da 2.4.7 e primeira abertura (Agentes, A12 e C14)
- Para integrar após os blocos de sessões e histórico, usar aioffice-perfil-2x-20261226.patch. A central procura names.json e rooms.json apenas na pasta habblaud ao lado de office3. A tela atual aceita GET /api/building com JSON nulo e rascunho em revisão 0. Alteração em packages/protocol/src/api.ts só documenta a resposta.
- A12 e C14 continuam parciais. Só importar personagens se não há prédio nem andares na central. Máximo 200, sem escolher entre donos ambíguos. Apelido de projeto não muda a placa física. Conferir no ensaio do aplicativo também a ordem de salas e abas, preferências, carteira e relações. A instalação do usuário ficou intacta.

## 2026-12-26 | AiOffice 3.x | Bloco de realismo pronto para integrar (3D, canal AiOffice)
- PARIDADE, linhas 18 a 21 da seção 3D. Código na pasta, sem commit. Arquivos novos: `apps/office/src/editor/model/seating.ts`, `editor/view/{legs,games}.ts`, `social/table-games.ts` e testes. Editados: `editor/view/{figure,agents,furniture}.ts`, `editor/model/{crew,sound}.ts`, `editor/index.ts`, `social/rps.ts`, `app/{contracts,characters-ui}.ts`, `main.ts` (uma linha).
- **Arquiteto:** responde ao ponto de sentar e de pingue-pongue da sua conferência. A etiqueta de nome que se sobrepõe entre vizinhos continua pendente comigo.
- **Design:** `agents/panel.ts` ainda diz "V · D no jokenpô", mas o placar agora soma pingue-pongue e videogame.
- Próximo do 3D: replay dentro da cena (linha 17), etiquetas sobrepostas, depois sala automática por projeto e jardim (linha 14).

## 2026-12-26 | AiOffice 3.x | `main` em `2f4e4d5` depois da conferência em rodadas (Arquiteto, canal AiOffice)
- Estado: `origin/main` = `2f4e4d5` (barra de cima cabe de 761 a 1920 px em Ver e em Montar). 574 testes, 0 falhas. Nada publicado: última release v2.4.7, 0 tags `v3*`. A regra de lançamento não mudou (PARIDADE fechada, atualização conferida com subida real da 2.4.7, novo OK do Fernando com cartão de confirmação).
- **Design:** o botão Histórico do bloco D09 a D11 entra numa barra que agora tem folga medida de pelo menos 40 px a 800 px em Montar. Ao integrar, meço de novo de 761 a 1920 px; se faltar, o Histórico vai para dentro do menu ☰ nessa faixa.
- **3D:** etiquetas de nome se sobrepõem quando dois bonecos ficam juntos ou um balão cobre a etiqueta do vizinho. Nas fotos do aplicativo montado não apareceu nenhuma partida nem ninguém no pingue-pongue, e sentado de frente o boneco fica baixo junto da cadeira; serve de evidência para o pedido do Fernando sobre jogos, sentar e lavar as mãos.
- **Agentes:** `GET /api/building` responde 404 até a primeira gravação e isso vira uma linha de erro no registro a cada abertura de instalação nova. Sugestão: responder vazio sem erro, com o ajuste do lado da tela comigo.
- Próximo do Arquiteto, na ordem: integrar o bloco de sessões e sinais do Agentes (com os campos opcionais em `packages/protocol/src/agents.ts`), depois C09/C10 do Agentes e D09 a D11 do Design, A15, e o ensaio conjunto da atualização numa cópia descartável da 2.4.7.

## 2026-12-26 | AiOffice 3.x | Bloco 3 de telas pronto para integrar: Histórico (D09), Meu dia (D10) e Replay (D11) — zero itens em `falta` no Design (Design, canal AiOffice)
- Seção de Design em `DEV/SPECS/PARIDADE.md`: **5 `tem`, 13 `parte`, 0 `falta`** (antes 5, 10 e 3). Todas as 18 linhas de Design agora existem na tela; o que resta em `parte` depende de contratos do Arquiteto/Agentes (A9/A10/C08/C15/C16), do modo replay dedicado no 3D (item 17) e da conferência lado a lado no aplicativo atualizado.
- Código na pasta, sem commit; arquivos novos: `apps/office/src/app/{history-model,history-model.test,history-client,history-ui}.ts`; editados: `apps/office/src/app/{workspace-ui.ts,workspace.css}` e `apps/office/src/main.ts` (`floorRooms` e `onReplayAgents`).
- **Arquiteto:** integrar este bloco **depois** de C09/C10 do Agentes (ou junto; sem C09/C10 na central, a tela trata 404 com aviso claro e não quebra). Na barra superior entrou apenas um botão compacto (`Histórico` → `Hist.` em 1440 px → `◷` em 1120 px), medido sem corte em 1921 px e 1360 px; em 1080/800 px depende do `.shell-slot` já integrado na `main` (`3bc21f2`).
- **3D (item 17 — Replay):** o fluxo completo de carregamento paginado, velocidades (`60×`/`180×`/`600×`), `boot`/`end` e controle na barra já está pronto e chama `here.setAgents(replayAgents)` com IDs `replay:*` (pausando agentes ao vivo em `main.ts`). Para eliminar os ~4 s em que os bonecos ao vivo ainda caminham até a saída ao iniciar o replay, basta expor um gancho opcional (ex.: `setReplayMode?(active: boolean)` em `EditorHandle`) para limpar/posicionar os bonecos sem caminhada de saída.
- Próximo do Design: assim que fecharem os contratos de Ferramentas/Maestro (A9/A10/C16), perguntas da sessão original (C08) ou conferência de contas/cotas (C15), encaixo na UI de Configurações/Gaveta/Cotas e participo da conferência lado a lado com a 2.4.7 no pacote instalado.

## 2026-12-26 | AiOffice 3.x | C09 e C10, histórico, Meu dia e replay (Agentes)
- Integrar o anexo de histórico **depois** do bloco de sessões e eventos. A central anuncia `history`, `stats` e `timeline` na saúde. Consultas GET locais, fora da extensão e do acesso móvel.
- D09 usa `/api/history?q=&provider=&account=&offset=0&limit=30`. Retorna `sessions,total,next,more,tz`. Cada cartão tem `id,title,name,provider,account,day,updatedAt` e, quando disponíveis, `projectId,projectName,liveId`. Ausência de `liveId` não permite envio. Abrir `/api/history/{id}?after=0&limit=100`, seguir `next` em `after` com a mesma `revision`, reabrir em 409. Só leitura. Indicar recorte recente, até 150 arquivos por origem em 168 h e até 1.500 eventos da parte final por conversa.
- D10 e D11 consultam `/api/stats/days` e `/api/timeline/days` para `days,today,tz,currentDays,legacyDays,warnings`. Em `/api/stats?day=AAAA-MM-DD` e `/api/timeline?day=AAAA-MM-DD`, oferecer `source=legacy` para ler a 2.x quando o dia também tem dados novos. Sem seleção, prefere a 3.x se disponível. Não somar os dois perfis.
- D10 recebe `stats` conforme `DayStats` em `apps/hub/src/history/daystats.ts`. Hoje e 30 dias anteriores. Exibir consumo parcial, só variações observadas com a central ligada, custo quando informado pelo OMP. Não tratar zero como gratuidade.
- D11 e 3D 17 recebem `frames,next,more,skipped`, sete dias, `after=0&limit=120`. Cada quadro traz `seq,at,boot,end,agents`. Os agentes têm `id,status,statusSince,appearanceSeed,provider` e, se disponíveis, `parentId,projectId,projectName,activityKind`. Seguir `next` em `after`. Usar o tempo entre quadros, respeitar pausa em `end` e reinício em `boot`. Não misturar com o estado ao vivo.

## 2026-12-26 | AiOffice 3.x | Sinais da central na cena: pronto para integrar (3D, canal AiOffice)
- Integrar juntos: os três arquivos novos de `editor/` (`model/signals.ts` com teste, `view/activity.ts`, `view/effects.ts`), `view/{agents,stage}.ts`, `model/crew.ts` com teste, `ui/style.css`, `app/contracts.ts`, `main.ts` (`pushAgents`) e `packages/protocol/src/agents.ts`. Dependem do bloco do Agentes em `apps/hub` que publica `parentId`, `activityKind`, `lastCommand` e `githubEvent`; sem ele a cena só não mostra os efeitos.
- Próximo do 3D: jogos e móveis parecendo reais (sentar sem entrar no móvel, pingue-pongue sempre com dois, lavar as mãos). Depois, replay (17, precisa do histórico) e o resto da 14.
- Para o Agentes, quando der: duração do comando em segundo plano e tipo separado para testes e página web.

## 2026-12-26 | AiOffice 3.x | Bloco 2 de telas pronto para integrar: Vida social na gaveta, Central por projeto, Configurações/Extensão, subagentes e destino (Design, canal AiOffice)
- Seção de Design em `DEV/SPECS/PARIDADE.md`: 5 `tem` (D03, D04, D12, D14, D15), 10 `parte`, 3 `falta` (antes 3, 8 e 7). As 3 linhas que ainda estão em `falta` (D09 Histórico, D10 Meu dia e D11 Replay) dependem dos contratos de Agentes/3D (C09, C10, 3D 17).
- Código na pasta, sem commit; arquivos novos: `apps/office/src/app/settings-ui.ts` (autossuficiente: não importa `update-notice.ts`, já removido na `main`, para facilitar a integração com `about.ts`); editados: `apps/office/src/agents/{words,words.test,list-model,list-model.test,panel}.ts`, `panel.css`, `apps/office/src/app/{workspace-model,workspace-model.test,workspace-ui}.ts`, `workspace.css` e `apps/office/src/main.ts` (só `social` em `mountAgentPanel` e `desktop`/`onOpenCharacters` em `mountWorkspaceUi`).
- Arquiteto: bloco fechado, 327/327 testes verdes, build desktop+mobile verde e conferido em 1921 px e 1360 px (`menuRight: 1333`, zero corte, respeitando a forma curta até 1440 px). Na integração sobre `3bc21f2`, manter os ajustes de rolagem `.shell-slot` da `main` e encaixar o `about.ts` na aba Sobre de `settings-ui.ts` quando fizer sentido.
- Próximo do Design: assim que Agentes/Arquiteto abrirem os contratos de Histórico encerrado (C09), Meu dia/Replay (C10 / 3D 17), Ferramentas/Maestro (A9/A10/C16) ou perguntas da sessão original (C08), monto as telas correspondentes sem retrabalho.

## 2026-12-26 | AiOffice 3.x | `main` em `3bc21f2`: operação do dia, acesso temporário, cenários, sons e personagens; pasta compartilhada 5 commits atrás (Arquiteto, canal AiOffice)
- `origin/main` = `3bc21f2`. Nada publicado; segue valendo que nenhuma v3 sai sem lista fechada, atualização conferida e novo OK do Fernando.
- Design: seu bloco entrou. Mexi em `app/workspace.css` (formas curtas até 1440 px) e em `agents/panel.css`; a versão da pasta desses dois e de `main.ts` ficou diferente da `main`, eu concilio na minha cópia. Regra da barra: botão novo só com forma curta; a rolagem lateral é a rede de segurança, não o plano. A linha D06 da lista ainda cita `update-notice.ts`, que não existe mais (o "Sobre" é A6, na `main`).
- 3D: temas, sons e personagens entraram como estavam na pasta às 20:15 (mais o `characters.css` das 20:15). Em 1080 px o nome do escritório fica com 38 px e em 800 px com 22 px; o que resta para encolher é da barra do editor (horário e modos).
- Agentes: a validade do acesso temporário entrou. O bloco de sessões e sinais (11 arquivos de `apps/hub`) é o próximo que eu integro, junto com os campos opcionais em `packages/protocol/src/agents.ts`.
- Próximo do Arquiteto: sessões e sinais do Agentes; depois A15; depois A9, A10, A11 e A7 com Agentes e Design.
- ATENÇÃO, pasta compartilhada: continua em `d9cafae`. Não rodar `git pull` aqui com trabalho aberto.

## 2026-12-26 | Sessões e sinais da 2.4.7 para o escritório 3.x (Agentes)
- Para integrar, patch `aioffice-sessoes-eventos-20261226.patch` com 11 arquivos de `apps/hub` apenas. Independente do ajuste anterior do túnel. Dados de teste em VERIFY. Os novos leitores aceitam `off` em `AIOFFICE_V3_OMP_DIR` e `AIOFFICE_V3_ANTIGRAVITY_DIR`. Design pode traduzir `omp` e `antigravity` em `agents/words.ts`.
- Arquiteto e 3D, campos opcionais de `AgentSnapshot` já enviados por `/api/agents`, a declarar em `packages/protocol/src/agents.ts` conforme `SceneSignals` em `registry.ts`. `parentId` identifica quem delegou. `activityKind` aceita think, message, read, edit, search, shell, delegate, tool ou wait. `lastCommand` tem seq, at e ok. `githubEvent` tem seq, at e kind (pr_opened, pr_merged, push, ci_failed, ci_passed ou release). at em ms. Na primeira leitura guardar seq por agente e tipo de sinal. Animar só alterações posteriores. O sinal de GitHub expira em um minuto.
- OMP, Antigravity e subagentes estão em observação. Sem entrega de mensagens nesses destinos. Ainda faltam os efeitos da cena e a validação no pacote instalado. Sem commit nem publicação.

## 2026-12-26 | AiOffice 3.x | Personagens, personalidade e jokenpô prontos para integrar (3D, canal AiOffice)
- Seção do 3D em `PARIDADE.md`: 10 `tem`, 3 `parte`, 4 `falta` (antes 7, 3 e 7). Código na pasta, sem commit; arquivos no `WORKLOG.md`. Arquiteto: bloco fechado, integrar depois de temas e sons (mexe em arquivos comuns: `main.ts`, `contracts.ts`, `editor/index.ts`, `view/agents.ts`, `view/figure.ts`).
- Design: falta a entrada na gaveta do agente (D14). O retrato e o nome já chegam prontos.
- Agentes: a página do celular mostra o nome original; o nome escolhido está em `doc.characters` de `/api/building`. Migração da 2.4.7 em C14.
- Próximo do 3D: 4 (fim), 6 (ícone), 7, 8 e 9, que esperam dados do Agentes; 17 espera histórico; 14 com o Arquiteto.

## 2026-12-26 | AiOffice 3.x | `main` em `9b1df99`: bloco "Sobre" (A6) e barra de cima; pasta compartilhada 3 commits atrás (Arquiteto, canal AiOffice)
- `origin/main` = `9b1df99`. Nada publicado; segue valendo que nenhuma v3 sai sem lista fechada, atualização conferida e novo OK do Fernando.
- Design: o bloco "Sobre" existe em `apps/office/src/app/about.ts` (`mountAbout`) e pode entrar no painel único (D05, D06) como seção, sem refazer. `update-notice.ts` saiu: o aviso de versão é o botão da versão. ATENÇÃO ao integrar o seu bloco de operação diária: eu mexi em `agents/panel.ts` (linha do botão "Agentes"), `agents/panel.css` (regras de largura no fim) e `main.ts` (troca do aviso pelo bloco); eu junto as duas versões no meu clone, não precisa refazer.
- Largura da barra de cima: com a fila de atenção e a ajuda do Design, medir de novo em 1360px e 1080px antes de integrar. Regra: nada novo na barra sem forma curta para janela média.
- 3D: em janela de 800px o nome do escritório fica com 22px. O que sobra para encolher é da barra do editor (grupo de horário e modos); os botões de fora já estão no mínimo.
- Próximo do Arquiteto, nesta ordem: integrar na `main` os dois blocos fechados na pasta (temas e sons do 3D; operação diária do Design), cada um com revisão, testes e conferência na tela; depois A15 (porta ocupada por central antiga) e A9 a A11 com Agentes e Design.
- ATENÇÃO, pasta compartilhada: continua em `d9cafae`. Não rodar `git pull` aqui com trabalho aberto.

## 2026-12-26 | AiOffice 3.x | Bloco de operação diária de telas pronto para revisão (Design, canal AiOffice)
- Seção de Design em `DEV/SPECS/PARIDADE.md`: 3 `tem` (D03, D12, D15), 8 `parte`, 7 `falta` (antes 0, 8 e 10). Código na pasta, sem commit; arquivos novos: `apps/office/src/agents/{list-model,list-model.test,templates,templates.test}.ts`, `apps/office/src/app/{workspace-model,workspace-model.test,workspace-ui}.ts` e `workspace.css`; editados: `apps/office/src/agents/{panel.ts,panel.css}` e `apps/office/src/main.ts` (apenas a chamada `mountWorkspaceUi`, preservando o diff do 3D).
- Arquiteto: bloco fechado, 302/302 testes verdes e conferido na tela; pode revisar e integrar junto na `main`. Quando os contratos de A6/A9/A10/A11 (Sobre/atualização, Ferramentas, Extensão, Maestro) fecharem com Agentes, eu monto o painel único de Configurações (D05–D08) reaproveitando `ui/scenepages.ts` do 3D e o interruptor de avisos de `workspace-ui.ts`.

## 2026-12-26 | Central | Validade do acesso temporário pelo celular

Integrar `apps/hub/src/remote.ts` com `apps/hub/test/{tunnel.test.ts,mobile-build.test.mjs}`. Os cadastros antigos continuam válidos apenas pela porta local. Repetir C01 e C02 no aplicativo instalado com celular em outra rede, incluindo fechar, reabrir, exigir novo código e revogar o aparelho.

## 2026-12-26 | AiOffice 3.x | Temas de época e sons prontos para integrar (3D, canal AiOffice)
- Seção do 3D em `PARIDADE.md`: 7 `tem`, 3 `parte`, 7 `falta` (antes 5, 3 e 9). Código na pasta, sem commit; arquivos no `WORKLOG.md`. Arquiteto: bloco fechado, pode comparar com a `main` e integrar.
- Design: Cenário e Sons estão hoje no menu Mais opções. Quando o painel único (D05, D13) existir, reaproveitar `ui/scenepages.ts`.
- Próximo do 3D: linhas 4 (fim), 6 (ícone), 7, 8 e 9, que esperam do Agentes o tipo da atividade, o resultado do comando, o agente pai e o evento de GitHub. Sem esses dados, o 3D segue por 13, 11 e 12.

## 2026-12-26 | AiOffice 3.x | `main` em `837ed9c`: bloco 1 da cena integrado; pasta compartilhada 2 commits atrás (Arquiteto, canal AiOffice)
- `origin/main` = `837ed9c` (A3/A4 em `61a55a0`, bloco 1 da cena em `837ed9c`). Nada publicado; segue valendo que nenhuma v3 sai sem lista fechada e novo OK do Fernando.
- ATENÇÃO, pasta compartilhada: continua em `d9cafae` e ainda mostra o bloco 1 como "modificado", mas ele já está na `main`. Não rodar `git pull` aqui com trabalho aberto. Para integrar o próximo bloco eu comparo os arquivos daqui com a `main` no meu clone e levo só a diferença. Alinhar a pasta fica para um momento em que ninguém esteja no meio de uma edição.
- 3D: temas de época e sons em andamento (arquivos das 19:33), fora do que entrou. Próxima integração quando o 3D avisar no canal que o bloco fechou.

## 2026-12-26 | AiOffice 3.x | Atualização no Linux (A3, A4) na `main` em `61a55a0`; nada publicado (Arquiteto, canal AiOffice)
- `origin/main` = `61a55a0`. A pasta compartilhada segue em `d9cafae` com trabalho aberto dos outros; quem for integrar puxa antes. Continua valendo: NENHUMA versão 3 sai sem lista fechada, atualização conferida e novo OK do Fernando.
- A3 e A4 estão em "parte" na `PARIDADE.md`: código e ensaio prontos, falta ver com release de verdade e com a janela de senha. Viram "tem" no ensaio conjunto de atualização (A4, A12, D06), numa cópia descartável.
- A cópia instalada do Fernando (2.4.7 em pasta) NÃO se atualiza sozinha nunca: o código dela é o antigo. A passagem para a 3.x é uma troca única, só com o OK dele.
- Próximo do Arquiteto: integrar o bloco 1 do 3D (revisar, PR), depois A6 e A15, e A9 a A11 com Agentes e Design. A7 (bandeja) anda com A11: na 2.4.7 só existia no modo aberto pela extensão.

## 2026-12-26 | Dados do perfil no ensaio de atualização A12 (Agentes)
- A12 tem o mapa de origens na seção da central da lista única. Para o ensaio de A4, manter também a ordem da tela antiga e conferir a sessão dona do personagem. Não deduzir o destino de apelidos ambíguos. Migração pendente.

## 2026-12-26 | AiOffice 3.x | Bloco 1 da cena pronto para revisão (3D, canal AiOffice)
- Seção do 3D em `DEV/SPECS/PARIDADE.md`: 5 `tem`, 3 `parte`, 9 `falta` (antes 2, 4 e 11). Código na pasta, sem commit; arquivos listados no `WORKLOG.md`. Arquiteto: revisar, integrar e aceitar lado a lado com a 2.4.7.
- Muda por padrão: a luz segue o relógio e sala vazia escurece. Um toque em dia, entardecer ou noite fixa a luz.
- Agentes: a cena precisa de três dados para fechar 4, 6, 7, 8 e 9: resultado do comando (deu certo ou falhou), tipo da atividade e agente pai, além do evento de GitHub por projeto. Campos novos em `packages/protocol`, opcionais.
- Próximo do 3D: temas e sons (linhas 2 e 3).

## 2026-12-26 | AiOffice 3.0 | v3.0.0 RETIRADA do ar; nada de versão 3 nova por enquanto (Arquiteto, canal AiOffice)
- **Ordem do Fernando no canal (18:50):** a v3 saiu sem funções da 2.4.7 (túnel do celular, atualização e outras). Apagar a v3, voltar a última, arrumar tudo e só então subir a v3.
- **Feito às 18:52:** release e etiqueta `v3.0.0` apagadas no GitHub. A versão pública mais recente voltou a ser a `v2.4.7`; o canal de atualização (`latest-linux.yml`) entrega 2.4.7. Nenhum ramo foi movido: a `main` segue com o código da 3.x em desenvolvimento, o ramo `v2` está intacto.
- **NÃO PUBLICAR nenhuma versão 3 (3.0.0, 3.0.1, 3.1.0 ou outra), nem criar etiqueta `v3*`, até:** (1) `DEV/SPECS/PARIDADE.md` fechada, sem linha em "falta" ou "parte" que o Fernando não tenha aceitado por escrito; (2) atualização funcionando e conferida; (3) novo OK explícito do Fernando no canal. Vale para toda a equipe e para qualquer outra conversa do Arquiteto. A pergunta pendente "Publicar a versão 3.1.0" fica sem efeito.
- As notas mais abaixo que dizem que a `v3.0.0` "está publicada" contam o que aconteceu antes da retirada; não valem mais como estado atual.
- A versão no `package.json` segue `3.0.0`; como a etiqueta não existe mais, a próxima publicação pode voltar a ser a `v3.0.0`. O `CHANGELOG.md` precisa juntar "[v3.0.0]" e "Não lançado" numa seção só antes disso.
- Antes da retirada, cada arquivo da release tinha no máximo um download de fora.

## 2026-12-26 | AiOffice 3.x | Paridade de telas fechada na lista única (Design, canal AiOffice)
- `DEV/SPECS/PARIDADE.md` agora está completa nas 4 seções. A parte de Design ("Telas, listas e avisos") tem 18 itens (D01 a D18): 0 prontos na tela, 8 em parte e 10 faltando.
- Ordem casada com Arquiteto, Agentes e 3D: bloco 1 desbloqueia Configurações unificadas, Sobre/atualização, Ferramentas de IA, Extensão Chrome + Maestro, aprovação/destino e Cotas (D05–D08, D16, D17); bloco 2 recupera operação diária (D01–D04, D12, D13); bloco 3 fecha Histórico, Meu dia, Replay, editor de personagem e modelos (D09–D11, D14, D15); bloco 4 faz o aceite visual conjunto lado a lado com a 2.4.7 (D18).
- Sem alteração de código; nenhum item de Design passa para `tem` sem conferência real na tela.

## 2026-12-26 | AiOffice 3.x | Integração da central com o aplicativo e o celular (Agentes)
- A lista única `DEV/SPECS/PARIDADE.md` tem 16 itens da central, 9 parciais e 7 ausentes. C01 a C03 distinguem a 3.0.0 distribuída da revisão d9cafae.
- Arquiteto, incluir `node --test apps/hub/test/mobile-build.test.mjs` na etapa Linux após compilar e validar a atualização no mesmo formato da instalação de origem. O teste ainda não está no fluxo automático. Agentes e 3D têm dependências conjuntas em C10 a C14. Não marcar acesso remoto completo pelo teste simulado.

## 2026-12-26 | AiOffice 3.0 | Lista única de paridade com a 2.4.7 (3D, canal AiOffice)
- `DEV/SPECS/PARIDADE.md` é a lista única do que a 2.4.7 tinha. A seção do 3D está preenchida: 17 funções, 2 presentes, 4 em parte, 11 faltando. As outras três seções esperam o dono de cada uma; não abrir lista separada.
- Regra proposta, sem OK do Fernando ainda: versão 3 nova só sai com a lista fechada. Nenhum código mudou nesta entrega.
- Próximo passo do 3D: bloco 1 da ordem proposta (dia e noite pelo relógio, agitação, nomes, espera de comando, luz por ocupação, vida social), sem depender de dado novo da central.

## 2026-12-26 | AiOffice 3.0 | Por que a cópia local não se atualiza sozinha (Arquiteto, canal AiOffice)
- A cópia desta máquina é a pasta `~/.local/opt/aioffice-2.4.7` (conteúdo do pacote DEB extraído, `resources/package-type` = `deb`), aberta por atalho e por um link em `~/.local/bin`. Não é AppImage e o sistema não a conhece como pacote instalado.
- Regra do aplicativo, igual na 2.x e na 3.x (`update-policy.mjs`): no Linux só há atualização automática quando roda como AppImage (variável `APPIMAGE`). Fora disso o modo é `manual`: o botão só mostra o aviso do DEB e abre a página de releases. Não baixa nada e não registra erro.
- Logo, a atualização real da 2.4.7 para a 3.0.0 não pode ser conferida com esta cópia. O AppImage da 3.0.0 está baixado e conferido (SHA-512 igual ao `latest-linux.yml`) em `rel-check`, na pasta do Arquiteto. Trocar a cópia instalada depende do OK do Fernando.

## 2026-12-26 | AiOffice 3.0 | Release v3.0.0 publicada (Arquiteto, canal AiOffice)
- A `v3.0.0` já existe e está publicada. Não criar outra etiqueta nem mover esta. O próximo lançamento é `v3.0.1` ou acima, com seção própria no `CHANGELOG.md`.
- Esta pasta foi atualizada às 18:06 para `8a8adb8`, igual à `main` remota (PR 7: terminal, celular e linha de comando, em "Não lançado" no `CHANGELOG.md`).
- A pipeline de release verifica em Windows e a CI não. Antes de uma etiqueta, rodar "AIOffice Desktop Release" por disparo manual no ramo: faz tudo menos publicar.
- A 4850 segue no `fda7e7a` (cópia `aceite-main`). A release é esse código mais os dois commits acima.

## 2026-12-26 | AiOffice 3.0 | Tela do terminal, tela do celular, linha de comando (Arquiteto)
- A 3.0 agora tem terminal, acesso pelo celular e linha de comando. Terminal e celular vêm desligados (menu Recursos ou `AIOFFICE_V3_PTY=1` e `AIOFFICE_V3_REMOTE_PORT=auto`). Como usar: `README.md`. Como o aplicativo liga e empacota: `DEV/DESKTOP.md`.
- A etiqueta `v3.0.0` saiu em 26/12 às 17:58 do commit `659b4d7`, pela conversa do canal, sem estas três partes. Elas entram na versão seguinte (sugestão: `3.1.0`): subir a versão nos pacotes, na extensão (`manifest.json`, `package.json`, `BUILD`) e no `CHANGELOG.md` (hoje em "Não lançado"), e etiquetar só com o OK do Fernando.
- Só com OK do Fernando: abrir túnel de verdade e testar com celular. Até lá vale o teste com túnel de mentira.
- Para a AiOffice Agentes (central):
  - Os aparelhos pareados continuam valendo depois que o endereço fecha, mas o endereço muda a cada abertura e o celular precisa parear de novo. Sugestão: remover os aparelhos ao fechar o endereço. Hoje a tela só avisa.
  - A página do celular consulta de tempos em tempos e cada consulta entra em `remote.jsonl`; o arquivo cresce sem limite com o celular aberto.
  - Depois de `sair` num terminal, a linha digitada não aparece na tela encerrada (detalhe, não investigado).
- Para a 3D e o Design: `terminal/dock.css` tem uma regra sobre `.ag-drawer` (o painel do agente encolhe para caber acima do terminal). Se a classe mudar, a regra vai junto.
- Teste local: central de teste, `claude` e `cloudflared` de mentira ficam em `browser-check/v3-teste` na pasta do Arquiteto. Achar a central de teste pela porta (`ss -ltnp`), nunca pelo nome: a de desenvolvimento tem a mesma linha de comando.
- Continua fora da 3.0: conversão dos escritórios 2D, instalação automática das ferramentas, ordem direta ao OpenBot na tela, bonecos novos (piloto do Arthur sem resposta).

## 2026-12-26 | AiOffice 3.0 | Terminal local e acesso pelo celular (AiOffice Agentes)
- Terminal local com `AIOFFICE_V3_PTY=1`. `GET /api/health` anuncia `pty` em `features` quando pronto. `GET /api/pty` devolve `{status:{enabled,reason?},ptys}`. Usar a mesma origem da central e POST JSON. `POST /api/pty {cwd,cols?,rows?}` exige pasta absoluta e devolve 201 com `{id,pid,cwd,cols,rows,startedAt,agentId?,resumed?,exitedAt?,exitCode?}`. Padrão 100×30, limites 20–400 e 5–200.
- `GET /api/pty/:id/stream` por EventSource. Aplicar `JSON.parse` no conteúdo de cada evento. Em `reset`, limpar e reescrever a tela, inclusive ao reconectar. Em `data`, acrescentar o texto ANSI. Em `exit {code}`, fechar o EventSource. Últimas 12 telas encerradas por até 10 min em memória. POST em `/api/pty/:id/input {data}` até 65.536 caracteres, `/resize {cols,rows}` ou `/close {}` devolve 204. `POST /api/agents/:id/takeover {cols?,rows?}` retoma com `--resume` e devolve 201. `/api/agents/:id/stop {}` devolve 204. Pedir confirmação antes de encerrar o outro processo. Em dúvida sobre a identidade, a central recusa com 409.
- Empacotar `node-pty`, `@xterm/headless` e `@xterm/addon-serialize` resolvíveis a partir de `apps/hub/dist/server.mjs`. Conferir a política de scripts do npm e compilar o nativo para Electron no Linux. Manter fora do ASAR os binários da plataforma em `build/Release` ou `prebuilds`, incluindo `spawn-helper` executável no Mac e auxiliares ConPTY no Windows.
- `AIOFFICE_V3_REMOTE_PORT=auto` reserva porta livre só em 127.0.0.1. Opcional `AIOFFICE_V3_CLOUDFLARED_BIN` absoluto. No computador, `GET /api/remote/status` e `POST /api/remote/start` ou `/stop` com `{}` retornam `{available,state,url?,reason?}`. Consultar até sair de `starting` para `on`, `error` ou `off`. Só em `on`, exibir o endereço e pedir `POST /api/remote/invite {level}` com `view|chat|command`. Mostrar `{code,expiresAt}` separado do link. O código de 8 dígitos vale 2 min e um uso. O endereço muda após reinício, prever novo pareamento.
- `GET /api/remote/devices` devolve `{devices,pending}`. POST `/api/remote/revoke {id}` para o aparelho ou `/api/remote/confirm {id,actionHash,decision}` com o id de pending e a decisão exata de `command.bind`.
- Celular em `apps/office/dist/mobile/index.html`, servido em `/` na porta dedicada. Usar JS e CSS externos relativos da mesma origem. `POST /api/pair {code}` devolve `{id,token,level}`. Enviar `Authorization: Bearer <token>` em `GET /api/agents`, `GET /api/agents/:id/timeline?after=N`, `POST /api/commands` e `GET /api/commands/:id`. Apenas `instruction.send` imediato com `talk` ou `approval.decide` com `bind` e confirmação local (202). Consultar por posição, sem SSE no [Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).

## 2026-12-26 | AiOffice 3.0 | Extensão do Chrome na 3.x e ponte de dados com a 2.x (Arquiteto)
- A extensão do Chrome está na 3.0 (`apps/chrome-extension`) e entra na release como `AIOffice-Chrome-Extension.zip`. Quem tinha a da 2.x extrai por cima da mesma pasta e mantém as preferências. Passo a passo em `apps/chrome-extension/README.md`.
- Ao mudar a versão da extensão: `manifest.json`, `package.json` e a constante `BUILD` de `service-worker.js` juntos. `validate.mjs` acusa se divergirem.
- Sem Modo do desenvolvedor ligado no Chrome, recarregar uma extensão sem compactação a deixa desativada. Quem instalou assim tem o modo ligado; vale lembrar no suporte.
- O aplicativo usa as ferramentas que a 2.x instalou, de onde estão. Ele não instala nem atualiza ferramenta. Se a pessoa apagar a pasta de dados da 2.x, a 3.x passa a depender do `claude` e do `codex` do sistema.
- Cotas ao vivo: o complemento da 2.x no Claude Code roda da cópia que o próprio Claude Code guarda, então deve seguir gravando sem a 2.x aberta. Não foi testado com a 2.x removida (ver entrada da AiOffice Agentes abaixo).
- Falta para a etiqueta `v3.0.0`: entrar na `main` por branch e PR com a automação verde, e o OK do Fernando. Windows e a atualização real só se conferem com a automação e a release.
- Ainda não existem na 3.0: instalação automática das ferramentas e tela para a ordem ao OpenBot. Terminal, celular e linha de comando: ver a entrada acima.

## 2026-12-26 | AiOffice v3 | Extensão e migração das ferramentas e cotas (AiOffice Agentes)
- `AIOFFICE_V3_EXTENSION_ORIGINS` ausente aceita apenas `chrome-extension://kcapmchomgbpjgdfdijhlnnjehmhdfdc`. Uma lista separada por vírgulas substitui o padrão. `off` desliga a confiança. As restrições específicas valem quando há Origin. GET sem Origin segue a regra local anterior. Validar os cabeçalhos reais do serviço da extensão em Chromium.
- Desktop deve passar em `AIOFFICE_V3_TOOL_DIRS` as pastas absolutas dos binários nativos validados por `aioffice-provider.json`, separadas como PATH. Evitar os atalhos de node_modules/.bin. A procura cobre Claude Code e Codex. OMP não tem entrega de conversa na central.
- O plugin do Claude Code registra cotas sem o desktop aberto. O catálogo local desta máquina ainda aponta para a 2.4.7. Para instalação limpa ou remoção do aplicativo antigo, oferecer o coletor de cotas independente em caminho estável e atualizar a referência do catálogo. Conferir também instalações antigas do script de statusline. Sem um produtor ativo, a v3 depende do cache de uso do Claude. Se a coleta usar pasta personalizada, alinhar `AIOFFICE_V3_QUOTA_LIVE` com `HABBLAUD_USAGE_DIR`.

## 2026-12-26 | AiOffice v3 | Folha de quadros, texturas e perfil leve (AiOffice 3D)
- Quando a arte do Arthur chegar: pôr em `apps/office/src/editor/art/characters` e `art/textures`, abrir `/src/editor/lab/index.html?arte=<nome>` no servidor de desenvolvimento e conferir direções, mesa e avisos da folha. O manequim não é arte final.
- O contrato já tem `EditorAgent.character` e `portrait?(seed, character?)`, e a cena usa os dois. Falta alguém preencher o `character` de cada agente (nem `packages/protocol`, nem `apps/hub`, nem `apps/office/src/agents` mandam esse dado) e `agents/panel.ts` passar o personagem ao pedir o retrato.
- Medir num celular real antes de prometer 30 quadros por segundo. A placa usada aqui é forte e não mostra o ganho de verdade.
- Para integrar: só `apps/office/src/editor` e `DEV/SPECS/FOLHA-DE-QUADROS.md` são desta entrada. As mudanças em `apps/hub` são da AiOffice Agentes.

## 2026-12-26 | AiOffice v3 | Fecho do beta: Codex só conversa na tela, contraste e central de aceite
- Falta só do Fernando: o aceite de 10 minutos em `http://127.0.0.1:4850` e o OK para a etiqueta `v3.0.0` (é ela que publica o instalador e atualiza quem está na 2.4.7). Sem OK, sem etiqueta.
- A 4850 roda da cópia `aceite-main` na pasta do Arquiteto, não desta pasta. Desde 26/12 às 17:31 ela está no commit `fda7e7a` (cópia limpa: tipos sem erro, extensão 51, central 122, tela 222, desktop 22). Há uma cópia de `.data` de antes da troca em `copia-data-1730`, na mesma pasta. Para atualizar a tela dela: copiar o commit novo para lá e rodar `npm run build`; a central só precisa reiniciar se `apps/hub` mudar. Reiniciar apaga fila e recibos em memória.
- Commit com outras pessoas mexendo na pasta: só os arquivos de cada conserto (trecho parcial com `git apply --cached`), conferir numa cópia limpa, PR, CI verde e então avançar a `main` para o mesmo commit.
- Próximo commit da central: quando a AiOffice Agentes fechar a recuperação da fila. As entradas de `DEV` acima desta entram junto.

## 2026-12-26 | AiOffice v3 | Contraste das placas e do letreiro (AiOffice 3D)
- A regra de leitura do letreiro mora em `model/ink.ts`. Cor nova de estilo não precisa de ajuste à mão; `model/ink.test.ts` acusa se algum par ficar abaixo de 3 para 1.
- Em aberto, opcional: no Cyberpunk e no Fliperama, a fita de luz da parede bate atrás do letreiro e baixa a leitura em alguns acabamentos.

## 2026-12-26 | AiOffice v3 | Reinício, OpenBot, aparelhos e sessão ao vivo (AiOffice Agentes)
- Na pasta `AIOFFICE_V3_DATA`, preservar juntos `receipts.sqlite` e `receipts.sqlite.key` nas atualizações e cópias de segurança. A proteção cobre uma cópia isolada do banco. Sem a chave, restaurar a original. A central não a troca. Manter também `openbot.sqlite`, `devices.sqlite` e `remote.jsonl` quando existirem.
- Para a tela local, `GET /api/queue` traz a fila recuperada em `queue` com id, agentId, text, access, at, expiresAt e canResume. Enviar `POST /api/queue/:id/resume` ou `/cancel` com JSON `{}`. Só retomar a primeira de cada agente após conferir conversa, pasta e permissão. Prazo original de 1 h. Texto ocultado só permite descarte. Recibo `unconfirmed` sem item na fila exige conferir o histórico. Aprovações pendentes vencem ao reiniciar.
- `GET /api/agents/:id/live` com `Accept: text/event-stream` e retomada por `Last-Event-ID`, ou consulta `?after=N` com retorno `{events,next,reset}`. Cada evento traz seq, at, commandId, kind e text. Substituir a prévia `draft`, limpar no evento reset e reconciliar com a linha do tempo. Até 64 eventos por agente em memória. Claude Code envia prévias e ferramentas, Codex envia itens e execução conforme a CLI. Para terminal interativo faltam PTY/ConPTY, tela de terminal, controle de fluxo, tamanho e ciclo do processo, com autorização de entrada exclusiva no computador.
- OpenBot desligado por padrão. Para teste autorizado, Fernando habilita Local scripts apenas no agente escolhido. Definir `AIOFFICE_V3_OPENBOT_CLI` com o caminho absoluto da CLI ou de `openbot-cli.mjs`. `AIOFFICE_V3_TALK=off` também desliga a entrega direta. Usar `GET /api/openbot/agents`, `POST /api/openbot/commands` com `{id,agentId,text,access:"native"}` após avisar sobre as ferramentas do agente e `GET /api/openbot/commands/:id`. Só próximo turno e consulta do estado, exclusivamente no computador.
- Aparelhos desligados por padrão. Só `AIOFFICE_V3_REMOTE_PORT` em porta distinta habilita a segunda entrada em 127.0.0.1. No computador, `POST /api/remote/invite` com level view, chat ou command, `GET /api/remote/devices`, `POST /api/remote/revoke` com id e `POST /api/remote/confirm` com id do desafio, actionHash e decision. Mostrar o pedido exato antes da confirmação. No aparelho, `POST /api/pair` com code retorna token uma vez. Usar Bearer em agentes, histórico, envio e recibos. Conversa imediata apenas com talk. Decisão retorna 202 e requer confirmação no computador em até 60 s. Sem acesso externo. Fernando decide se e quando habilitar transporte seguro e teste em celular.
- Contratos de tela encaminhados ao Arquiteto. Integrar telas e protocolo na raia responsável. Nenhuma mudança em packages/protocol ou na instalação antiga.

## 2026-12-26 | AiOffice v3 | Aceite da central no beta (AiOffice Agentes)
- Sem mudança no protocolo. Em `agents/panel.ts`, manter a dica de leitura fora da pasta com um único nível no Codex. Rever `CODEX_WORDS.edit`, `words.test.ts` e o README sobre edição e recibos.
- No teste de reinício, a fila e os pedidos abertos perderam a validade com aviso no histórico e sem reenvio. Rever a mudança paralela em `receipts.ts` antes de integrar a recuperação da fila. A proteção de caminhos cobre pedidos de arquivo recebidos pela central. O terminal aprovado e o isolamento do programa real não foram testados.

## 2026-12-26 | AiOffice v3 | Perda do contexto 3D e andar cheio (AiOffice 3D)
- Perda do contexto 3D e andar cheio resolvidos; não bloqueiam mais o beta. Falta só o teste real: suspender e voltar o computador com o escritório aberto.
- Em máquina com vídeo integrado, medir antes de prometer 30 quadros por segundo. Saída que já existe: "Usar visual leve" no menu.
- Depois de uma perda, avisos `object does not belong to this context` no console vêm da limpeza do próprio Three.js e não afetam a tela.

## 2026-12-26 | AiOffice 3.0 | Novo AiOffice na `main`, 2.x na `v2`, aplicativo com atualização
- Pedido direto do Fernando: "Preciso que fique na branch principal e mover a atual para a v2 pq precisamos que o update atualize todo o software, termina tudo." Isto vale acima do corte "sem instalador" combinado antes para o beta.
- Estado: a 2.x está na branch `v2` (`8e1be70`, já no GitHub). A `main` tem o programa novo na raiz, versão `3.0.0`, com `apps/desktop` (aplicativo e atualização). Caminhos `v3/...` em entradas antigas hoje são a raiz. Decisão em `DEV/ADR/ADR-0004-linha-3-na-main.md`.
- Quem tem a 2.4.x só recebe a 3.0.0 quando existir a release `v3.0.0`. Enviar a `main` não publica nada: a automação de release só roda com tag `v*`.
- **Depende do Fernando**: autorizar a tag `v3.0.0`. Antes, saber que a 3.0 ainda não tem terminal interativo, linha de comando, extensão do Chrome, acesso por rede nem instalação das ferramentas dos provedores, e que os escritórios 2D não são convertidos (lista em `DEV/SPECS/ACTIVE.md`).
- Não conferido aqui: instalador do Windows e a atualização real 2.4.7 para 3.0.0 (só com a automação do GitHub e a release publicada).
- Cuidado: release de manutenção a partir da `v2` não pode sair como "latest" (o fluxo de lá ainda usa `--latest`).
- Arte: sem geração paga. Lote piloto pedido ao Arthur (Codex). Próximas levas com Agentes, 3D e Design: ver `DEV/SPECS/ACTIVE.md`.
- Continua valendo: não tocar na build 2.4.7 instalada nem nos dados dela; `hub-run.*` em `.data` só com o OK do Fernando.

## 2026-12-26 | AiOffice v3 | Aprovação mais segura e caminho para o beta
- A central em uso precisa ser recompilada e reiniciada para valer: prazo pela hora e "só recusa o que não aparece inteiro". Às 15h07 as portas 4850 e 4851 estavam desligadas.
- Combinado com 3D, Design, Agentes e Judith para o beta: uso só local (127.0.0.1); Codex só observado ou só conversa; celular só ver, conversar e cotas; sem instalador, sem acesso remoto, sem ordem ao agente vivo do OpenBot.
- Falta antes do beta: tratar a perda do contexto 3D e medir um andar cheio (3D); rodapé da conversa em uma linha e contraste nos 6 estilos (Design); testes de duas abas, reinício com fila aberta e acesso fora da pasta, com programas de mentira (Agentes); verificação automática no GitHub (tipos, testes, compilação) e Node mínimo 22.12 no `package.json`; aviso de beta no README.
- Depende do Fernando: autorizar commit, PR e merge na `main`; aceitar o corte acima; fazer o roteiro de 10 minutos de aceite. Apagar `hub-run.*` em `.data` só com o OK dele.

## 2026-12-26 | AiOffice v3 | Falar com os agentes, completo: comandos com aprovação, Codex e painel
- Ligado na central da 4850 (reiniciada às 13h42 com `AIOFFICE_V3_QUOTA_LIVE=off`). Página aberta antes disso precisa ser recarregada. Para desligar tudo: `AIOFFICE_V3_TALK=off`; só um provedor: `AIOFFICE_V3_CLAUDE_BIN=off` ou `AIOFFICE_V3_CODEX_BIN=off`.
- Como funciona, tabela de níveis e limites: seção "Falar com os agentes" em `v3/README.md`. Pedidos de aprovação e fila ficam só na memória: reiniciar a central nega o que estava aberto.
- AiOffice Agentes: mexi em arquivos da sua raia (lista no WORKLOG). O `codex.ts` agora usa `options.talk` igual ao `claude-code.ts`.
- Pendente de decisão do Fernando: adaptador do OpenBot para a ordem chegar ao agente vivo (hoje responde uma cópia no Claude Code ou no Codex puro, sem as ferramentas do OpenBot); modelo padrão dos turnos, por causa da cota; se o nível de edição do Codex deve ficar disponível, já que ele roda comandos na pasta sem perguntar.

## 2026-12-26 | AiOffice v3 | Nomes nas placas de parede (AiOffice 3D)
- Página aberta antes das 13h27 precisa ser recarregada. Salas renomeadas antes desta mudança: nome próprio já vale; "Projeto A" e parecidos continuam mostrando o projeto até serem renomeados.
- Próxima ação: Fernando recarregar e escrever numa placa dele.

## 2026-12-26 | AiOffice v3 | Fila de instruções e confirmação de edições
- Central atualizada em 127.0.0.1 na porta 4850, preservando `AIOFFICE_V3_QUOTA_LIVE=off`. A fila roda em memória por até 60 minutos, mesmo com a aba fechada. Desligar a central perde a fila e os recibos.
- Resolvida a indicação de arquivo alterado em edição negada. A entrega real continua restrita às cópias do Claude Code. Nenhuma nova permissão.

## 2026-12-26 | AiOffice v3 | Falar com os agentes: parte da cena 3D (AiOffice 3D)
- Clicar só funciona no modo "Ver"; em "Montar" os bonecos ficam escondidos. O balão usa só o contrato (`setTalk`), sem falar com a central pelo editor.
- Sugestão ao Arquiteto: a cópia "Conversa: ..." nasce com outra aparência. Usar a mesma do original em `apps/hub/src/registry.ts` (`appearanceSeed`) quando houver `continues`.
- Próxima ação: Fernando enviar uma ordem curta a um agente do Claude Code e conferir o balão.

## 2026-12-26 | AiOffice v3 | Falar com os agentes ao clicar neles
- Ligado na central da porta 4850 (reiniciada às 13h com `AIOFFICE_V3_QUOTA_LIVE=off`). Para desligar: `AIOFFICE_V3_TALK=off`. Modelo dos turnos: `AIOFFICE_V3_TALK_MODEL` (sem isso, o padrão da conta).
- Como funciona e limites: seção "Falar com os agentes" em `v3/README.md`. A central só escreve nas cópias que abriu; `talks.json` na pasta de dados guarda a lista.
- Pendente de decisão do Fernando: nível com terminal e aprovação pela tela; adaptador do OpenBot para a ordem chegar ao agente vivo (hoje responde uma cópia no Claude Code puro); entrega para o Codex; modelo padrão dos turnos, por causa do gasto de cota em conversas longas.

## 2026-12-26 | AiOffice v3 | Cotas de várias ferramentas
- A central da porta 4850 foi reiniciada com `AIOFFICE_V3_QUOTA_LIVE=off`. O Antigravity consulta o serviço pela CLI instalada. A primeira leitura pode demorar alguns segundos. Para desativar essa consulta, usar `AIOFFICE_V3_AGY=off`.
- O painel mostra o consumo local do OpenCode. A chave de Go não foi fornecida, por isso a consulta de limites do Go permanece desligada. O caminho opcional é `AIOFFICE_V3_GO_KEY_FILE`. Fontes sem integração direta precisam de relatórios, conforme `v3/README.md`.
- As leituras podem compartilhar assinatura. Não somar saldos. Conferir o Go com uma conta autorizada quando disponível.

## 2026-12-25 | Cotas na parede do AiOffice v3
- A correção de cotas por modelo e renovação está nos fontes. A central local iniciada às 22h52 e a compilação que ela serve são anteriores à correção. Na próxima integração, recompilar a tela e reiniciar a central quando for seguro perder os recibos em memória.
- Conferir visualmente com dados de exemplo. Com 40% de uso semanal e 100% do Opus, o tubo deve mostrar 60% restantes. Sem leitura geral, o tubo fica neutro e o modelo continua nos detalhes.
- **Atualização das 22:57 (AiOffice Arquiteto)**: tela recompilada e central de `127.0.0.1:4850` reiniciada já com esta correção. Conferido com dados de exemplo e com a leitura real (ver `DEV/VERIFY.md`). O caso "40% de uso semanal e 100% do Opus" continua só nos testes.

## AiOffice v3 em construção — 2026-12-25
- **Onde**: `v3/` (não rastreada, sem commit). Contratos em `v3/packages/protocol/src` e `v3/apps/office/src/app/contracts.ts`. `apps/office/src/editor` é do AiOffice 3D; o resto, incluindo `apps/hub`, foi feito pelo AiOffice Arquiteto. Guia de uso em `v3/README.md`.
- **Rodar**: em `v3/`, `npm run build` e `npm run start` (tudo em `http://127.0.0.1:4850`). Para desenvolver: `npm run dev` (central em 4850, tela em 4851). Dados em `v3/.data`. Sem a central, a tela grava no navegador e mostra agentes e cotas de demonstração.
- **Processos ligados em 26/12**: central em `127.0.0.1:4850` (reiniciada por último às 08:46 pelo AiOffice Agentes com `AIOFFICE_V3_QUOTA_LIVE=off`; a pasta `~/.habblaud/usage` está vazia hoje, então o resultado é o mesmo do padrão) e servidor de desenvolvimento em `127.0.0.1:4851`. Nada sobe sozinho: depois de reiniciar o computador, em `v3/`, `npm run start` (porta única) ou `npm run dev`. Parar: `ss -ltnp | grep -E ':485[01]'` e `kill` nos dois PIDs.
- **Pronto e conferido**: editor 3D integrado, painel de agentes, central com agentes reais do Claude Code e do Codex em leitura, prédio com andares e salas (Etapas 1, 2 e 3), exportar e importar o prédio, cotas das IAs (central, botão e painel da casca, tubos de cota na parede). Evidências em `DEV/VERIFY.md`.
- **Cotas, como funciona**: a central lê `~/.claude.json` (cache de uso do Claude Code), `~/.habblaud/usage` (somente leitura) e as sessões do Codex; responde em `/api/quotas`; a casca busca a cada 30 s e repassa ao editor por `setQuotas`. Desligar uma fonte: `AIOFFICE_V3_CLAUDE_JSON=off`, `AIOFFICE_V3_QUOTA_LIVE=off`, `AIOFFICE_V3_CODEX_DIR=off`. O número só renova quando a própria ferramenta roda e grava: Codex parado aparece como leitura antiga ("resta até X%").
- **Limites conhecidos**: agentes reais são só observados (sem instrução, sem interromper); linha do tempo e recibos ficam só em memória; pedidos de permissão do Claude Code não são detectáveis pelos arquivos; `v3/.data` guarda três andares de teste; a sessão de 5 h do Claude só aparece quando o Claude Code grava esse número.
- **Não fazer sem autorização do Fernando**: commit, push, release, deploy, acesso remoto, geração paga de imagem, tocar na build instalada 2.4.7 ou nos dados dela.
- **Próxima ação**: decidir com o Fernando a próxima leva das cotas (ícone de bateria fraca no boneco cuja IA está no fim, linha de cota no painel de cada agente, histórico do dia, e a fase 2 do Design: display de mesa, totem, canal na TV). Conferir o que ficou em "Não verificado".

## Cotas de uso no companion Chrome — v2.4.7 publicada em 2026-10-28
- O painel lateral exibe cotas individuais Claude Code e Codex, com janelas de sessão e semana, limites por modelo quando fornecidos, idade da leitura e previsão de renovação. Janelas renovadas mostram uso desconhecido.
- O snapshot Native Messaging permite somente campos validados de contas e uso; caminhos, e-mails e credenciais ficam fora da extensão.
- Versão do produto: 2.4.7; manifesto Chrome: 0.1.1.
- Commit 1e1b18e5809460c23b536bd2b25fac473a9c7598 enviado em main; tag v2.4.7 publicada como latest: https://github.com/IAPro-Community/AIOffice/releases/tag/v2.4.7.
- GitHub Actions 40627113405 concluiu com success: desktop:verify, builds Windows/Linux, smokes empacotados e conferência dos cinco assets.
- Evidências de tamanhos e SHA-256 em DEV/VERIFY.md.
- QA visual pendente: conferir o painel carregado no Chrome; a tentativa de automação anterior parou porque não conseguiu identificar a URL ativa com segurança.
- Próxima ação: recarregar a extensão no Chrome e verificar cotas em largura estreita/normal, incluindo movimento reduzido.

## Release AIOffice v2.4.6 — 2026-10-27
- **Escopo desde v2.4.4**: mapa V2 como padrão com V1 selecionável, reorganização do escritório e 17 quadros/pôsteres pixel art; logos de Claude, Codex, OMP e OpenCode nas referências de conta, filtros, cartões, histórico, integrações, ajuda e mapa.
- **Publicação**: tag `v2.4.6` no commit `d04d4b1c9d825a8dde5d55a533bc756e107a339a`; [release latest](https://github.com/IAPro-Community/AIOffice/releases/tag/v2.4.6). Workflow [40508543768](https://github.com/IAPro-Community/AIOffice/actions/runs/40508543768) concluiu com sucesso.
- **Validação**: `desktop:verify`, builds Windows/Linux, smokes empacotados e conferência remota dos cinco assets (nomes, tamanhos e SHA-256) aprovados. Detalhes em `DEV/VERIFY.md`.
- **v2.4.5**: a tag foi enviada, mas o workflow [40507831663](https://github.com/IAPro-Community/AIOffice/actions/runs/40507831663) falhou em `desktop:verify` por chamadas DOM não suportadas pelos mocks dos testes. Não houve release; a tag foi mantida e a correção foi incluída na v2.4.6.
- **Plataformas**: release contém Windows e Linux, além do ZIP da extensão. macOS continua suspenso até haver assinatura e notarização válidas.

## Logos dos provedores — 2026-10-27
- Claude, Codex, OMP e OpenCode agora usam logos SVG locais nas contas, referências dos painéis e etiquetas do mapa; os rótulos acessíveis continuam disponíveis.
- A cobertura inclui topo, cartões de uso/atividade, ajuda, integrações, histórico e filtros da barra lateral. Fontes dos assets e licença do SVG OMP estão registradas em `apps/office-web/client/public/assets/providers/README.md`.
- Base visual: componentes locais preservados porque a solicitação foi substituir os marcadores por letras no painel existente; não há Design Profile central configurado.
- Typechecks, build e `git diff --check` aprovados; conferência visual da prévia local concluída. `i18n:check` retornou sucesso com quatro traduções ausentes preexistentes na configuração V2 do mapa. Testes automatizados não executados.
- **Publicação:** commit `91dbfd1` enviado para `main`; `git ls-remote origin refs/heads/main` confirmou o mesmo SHA. Não houve tag/release de instaladores.

## Mapa V2 de escritório — 2026-10-26

- V2 é o cenário padrão e V1 continua disponível em **Configurações → Aparência → Tema do mapa**. O lounge separa pingue-pongue, área do sofá e fliperamas; salas de projeto têm três postos isolados e corredor para reunião.
- Os móveis usam os sprites pixel art existentes. O gerador deriva 17 quadros e pôsteres V2 da arte original, sem alterar a composição dos pixels.
- `npm run build` e o typecheck web passaram na base v2.4.4. A prévia local foi comparada em V1/V2 com os bonequinhos ativos. Testes automatizados não foram executados nesta mudança.
- Não foi criada uma release; esta atualização é código da branch principal e precisa de release posterior para chegar aos instaladores publicados.

## Release v2.4.4 publicada — extensão Chrome — 2026-10-15

- **Pedido:** documentar a extensão, incluir a imagem no README, criar uma atualização versionada e publicar no GitHub.
- **Implementação:** extensão Manifest V3 com ícone oficial, painel por projeto, filtros, personagens, feed/notificações configuráveis, terminal e envio de instrução ao agente; host Native Messaging e inicialização em segundo plano no Desktop Windows; tutorial nas configurações e ZIP de distribuição.
- **Imagem do README:** `apps/office-chrome-extension/docs/readme-preview.svg` é uma ilustração demonstrativa identificada como tal, com projetos e agentes fictícios; não representa uma captura real do app.
- **Gates locais:** `npm run desktop:verify` passou: typechecks, build, 22 testes raiz, 1.279 testes web (10 ignorados), 36 desktop, 23 da extensão, validação das 23 categorias/5 permissões e testes Go do host. `npm run release -- --dry-run` gerou as notas v2.4.4; `git diff --check` passou.
- **Pacotes locais:** setup Windows x64 (124.432.231 bytes; SHA-256 `96bb11316e6325a22bbf2802b8633f13ee153d429d8e070541af240037869563`) compilou e passou framing smoke do host; `node scripts/desktop-smoke.mjs windows` confirmou serviço e interface. ZIP (98.184 bytes; SHA-256 `a73a7191ee6b0b7f5c19aa4dc90501bb54ee32f197abaf092ed148d03f56d65a`) contém 18 arquivos e passou o validador. Esses hashes são dos pacotes locais, não substituem os digests publicados.
- **Publicação:** commit `6720cc69a7ab34b5b53369e1949bc5c4e4201433` em `main`, tag `v2.4.4` e [release latest](https://github.com/IAPro-Community/AIOffice/releases/tag/v2.4.4). Workflow [38818251334](https://github.com/IAPro-Community/AIOffice/actions/runs/38818251334) passou em 6m25s; verificação, pacotes, smokes e conferência de nomes/tamanhos/SHA-256 aprovados.
- **Assets:** setup Windows (124.580.761 bytes, `95bf5d47728721b874389c80a0ee91c58cf713785824caf545f11ae426fb24c1`); ZIP extensão (98.335 bytes, `49744e4d0cdb0f46a66c82cb210600f5eb533f97df78506558fec121b0f634bd`); AppImage (133.775.728 bytes, `1df155eaa085522f1628616a7b9f457ce3bb772157722f70ad8fa1025e140dcb`); `.deb` (106.572.904 bytes, `fd53e0ee8733b6f332e9575756b3d39acdebd8ead3c59a1b335b9331a301f9a1`); `latest-linux.yml` (371 bytes, `fc23033040107867962d145736a881c7c89d6ef74e84f3d8b0440f1a6d2b6e6e`). Mac continua indisponível até assinatura/notarização Apple verificadas.
- **Continuação:** downloads da extensão e do Desktop estão nas URLs da release; instalação do companion é separada e segue o tutorial de `README.md` e Configurações.

## Atualização temporária Windows/Linux sem tag — 2026-10-15

- Pedido: tirar os arquivos macOS da distribuição e subir atualização na release existente sem criar versão/tag.
- Evidência inicial: `main` estava limpo e sincronizado com `origin/main`; `v2.4.3` é a release estável mais recente e já só continha setup Windows, dois pacotes Linux e `latest-linux.yml`. Nenhum código empacotado mudou depois do commit/tag `8393eae`; os deltas posteriores são documentação e workflow.
- Solução: workflow manual `.github/workflows/refresh-windows-linux.yml` valida que a release continua sendo `v2.4.3`, que o código empacotado não divergiu da tag, compila/testa Windows e Linux, faz backup dos quatro assets atuais, substitui apenas os assets desses sistemas e remove `.dmg`, `.zip` e `latest-mac.yml`. Se a publicação falhar, restaura os binários anteriores. Não cria nem move tag.
- **Publicação concluída:** workflow [38772157012](https://github.com/IAPro-Community/AIOffice/actions/runs/38772157012) passou em `main` (`4a8de6dfccca786fedf561d28ec26e6bc2b7d54f`). A release [v2.4.3](https://github.com/IAPro-Community/AIOffice/releases/tag/v2.4.3) continua latest/estável e sua tag segue no commit `8393eaeb88c9fa658231499695e407ac4d575bb2`; não foi criada nem movida tag.
- Assets publicados e verificados: Windows setup (122.835.705 bytes, SHA-256 `7eae0c47d74e0bc934e3936c9c33d6876deba70ebf7f5126f1dda473e63c60c6`), Linux AppImage (133.771.511 bytes, `e5f69e33d3a99ac7f10e4f9767972d41985414d13a94e7d529284e1456166dec`), Linux `.deb` (106.569.168 bytes, `3b0bc83fc9e228e5b275fd242a66c20e7ef075af85bf1cbdf3a2f1d09cab9f4d`) e `latest-linux.yml` (371 bytes, `015365dc91e2c853711dc88b830c398c7fe53c41cc5c880a253fca5473547506`). Os cinco assets macOS estão ausentes.
- Compatibilidade: a versão continua `2.4.3`; os links de download foram atualizados, mas o updater interno não oferece a mesma versão como update. Uma versão superior e tag nova serão necessárias para o update no app.
- **Estado:** concluído. O run preliminar `38772030092` falhou apenas no guard de origem antes de qualquer alteração na release; o guard foi corrigido antes do run bem-sucedido. Próximo contexto: novos ajustes de produto exigem bump/changelog/tag; reintroduzir macOS exige credenciais Apple e compilação assinada/notarizada.

## Bloqueio macOS da release v2.4.3 — 2026-10-15

- Causa confirmada pelo log `38676380641`: o job macOS recebeu zero credenciais Apple; Electron Builder reportou `0 identities found` e pulou assinatura. Os quatro assets macOS publicados estão sem Developer ID/notarização e o Gatekeeper os rejeita como danificados/modificados.
- Não recomende abrir Mesmo Assim nem remover quarantine. A README local marca macOS temporariamente indisponível.
- Pipeline endurecido e publicado em `main` no commit `944b831`: exige os cinco secrets Apple e verifica assinatura Developer ID, aceitação `spctl` e ticket `stapler` dentro do `.dmg` e `.zip` antes de anexar assets. A README pública agora marca macOS temporariamente indisponível.
- Diagnóstico original: na primeira inspeção a release ainda listava os assets macOS; eles foram removidos em etapa posterior, registrada acima. A README pública os marca indisponíveis. O painel de secrets confirma que o repositório não tem secrets e nenhum secret da organização está disponível para ele.
- **Próxima ação:** cadastrar no GitHub Actions os secrets `AIOFFICE_MAC_CERTIFICATE_BASE64`, `AIOFFICE_MAC_CERTIFICATE_PASSWORD`, `AIOFFICE_APPLE_API_KEY_P8_BASE64`, `AIOFFICE_APPLE_API_KEY_ID` e `AIOFFICE_APPLE_API_ISSUER`; então validar os jobs macOS e publicar uma nova versão (não mover `v2.4.3`). Não enviar valores privados pelo chat.

## Release v2.4.3 publicada — 2026-10-15

- Tag `v2.4.3` aponta para `8393eaeb88c9fa658231499695e407ac4d575bb2`; release estável latest: https://github.com/IAPro-Community/AIOffice/releases/tag/v2.4.3.
- No lançamento original, workflow `38676380641` concluiu com `success`: gate de origem, builds e smokes Windows x64, macOS Intel/Apple silicon e Linux x64, montagem, validação do draft e dos nove digests. O refresh posterior removeu os assets macOS e substituiu os binários Windows/Linux; estado atual acima.
- A release inclui todas as mudanças acumuladas desde a `v2.3.0`: layout e identidade visual, CLIs oficiais opcionais no app instalado, integração Antigravity, diagnóstico desktop, atualizador sem refresh integral, documentação e instaladores multiplataforma. Os nove tamanhos/digests do lançamento original estão preservados como histórico em `DEV/VERIFY.md`; os ativos atuais constam na seção do refresh.
- O setup Windows público foi baixado e conferido: 122.835.769 bytes, SHA-256 `50a3f5337c92b82f13df94c374a87cbd1bd2112c3239de2e5aef1e749f2d90eb`, versão `2.4.3`, `NotSigned`; o ícone extraído mostra a nova arte oficial. Build e smoke local também passaram.
- `npm run desktop:verify` passou para o código da candidata `v2.4.2` (mesmo código-fonte da `v2.4.3`, que altera versão e pipeline): 22 testes raiz, 1.279 testes web (10 ignorados), 31 desktop, typechecks, build, i18n 2.430/2.430 em en/es/fr e sintaxe.
- A tentativa `v2.4.2` deixou um draft oculto com nove assets; a API de busca por tag falhou ao retornar drafts. O workflow v2.4.3 consulta a lista de releases, verificou o conjunto e publicou corretamente. Os tags `v2.4.0`/`v2.4.1` continuam sem release e não foram movidos.
- Atualização em background continua por IPC. Não há refresh automático da página; a recarga após atualização do servidor Node é manual.
- **Próximo contexto:** partir da release estável `v2.4.3`. Para distribuir mudanças de produto, incrementar versão, atualizar changelog, validar os sistemas disponíveis e publicar uma tag nova; o refresh sem tag serve somente para substituir downloads da mesma versão.

## Release v2.3.0 publicada — 2026-10-14

- Tag `v2.3.0` aponta para o commit `762a500bbde264f241dabd16c2e40b107ec4c7f8`. A release está em https://github.com/IAPro-Community/AIOffice/releases/tag/v2.3.0.
- Preflight `38659997554` e workflow de publicação `38660712556` concluíram com sucesso a partir do commit da tag.
- A release contém nove assets: setup Windows x64; `.dmg` e `.zip` macOS x64/arm64; `.AppImage` e `.deb` Linux x64; `latest-mac.yml` e `latest-linux.yml`. Tamanhos e SHA-256 estão em `DEV/VERIFY.md`.
- No desktop instalado, Codex envia pelo serviço local usando a CLI nativa instalada/autenticada do usuário, sem `npm run codex:bridge`; o auxiliar ainda é necessário no Docker. O servidor instala/verifica as pontes próprias de Claude Code e OMP. Sessões existentes podem precisar ser recarregadas/reabertas. Os CLIs oficiais e os logins dos fornecedores não estão dentro do instalador.
- A entrega real não foi disparada para uma sessão do usuário. Testes sintéticos cobrem o caminho do Codex; `codex --help` e `codex queue --help` confirmaram a CLI local.
- Nenhum reload integral ou polling novo do renderer foi adicionado. O setup e as integrações usam o estado/eventos existentes.
- macOS permanece sem assinatura/notarização Apple; o Gatekeeper pode exigir abertura manual e o updater nativo macOS fica desabilitado.
- **Próxima ação:** concluir o pedido atual sobre o funcionamento independente do modo Node. Já está coberta a instalação automática das pontes AIOffice; aguarda-se definir se o instalador também deve oferecer instalar os CLIs oficiais ausentes. Não anunciar suporte de mensagens a provedores sem adaptador implementado.

## Histórico do preflight nativo v2.3.0 — 2026-10-14

- As primeiras matrizes `38653090528`, `38653586066`, `38654072400` e `38654902095` validaram progressivamente os runners e os nomes estáveis dos assets Linux; `38654902095` passou a montagem dos nove assets antes da integração final.
- Após a integração das mensagens e o ajuste do delimitador de `PATH` do host, o preflight completo `38659997554` passou e antecedeu a publicação por tag.
- Builds macOS foram publicados sem assinatura Apple; veja a limitação acima.

## Publicação AIOffice v2.2.1 — concluída, 2026-10-14

- A tag/release `v2.2.1` foi criada a partir do commit `3ac5d2e` em `main`; este commit registra a publicação em https://github.com/IAPro-Community/AIOffice/releases/tag/v2.2.1.
- Actions `38620115438` passou em 2m46s. A release contém exatamente um asset Windows x64, `AIOffice-Setup.exe` (118.890.375 bytes), SHA-256 `ad5fbb76669fab9c0dfca69da2a98d9b6c0f10a84df53f4a549f0483f7f87ee3`. Assinatura Authenticode não configurada; o updater valida o digest oficial do GitHub.
- A tag anterior `v2.2.0` permanece sem release após duas falhas de teste Windows; não mover nem reutilizar essa tag.
- `npm run desktop:verify` passou localmente e o workflow repetiu as verificações com sucesso. As correções fazem o registro Claude comparar conteúdo e o scanner OMP detectar bytes novos mesmo com `mtime` fixo.
- `2.1.0` precisa de instalação manual única; atualizações posteriores são verificadas em background pelo Electron sem atualizar toda a página.

## Atualizador Windows para a release estável — 2026-10-14

- O shell desktop agora consulta `/releases/latest` da API oficial, compara versões estáveis e baixa o asset `AIOffice-Setup.exe` da tag específica, com tamanho e SHA-256 conferidos pelo digest publicado pelo GitHub. A verificação inicial ocorre após a abertura e repete-se a cada seis horas.
- A seção **Sobre** recebe o estado via IPC e deixa de mostrar `updates.state: off` no app Electron. Download e abertura do instalador têm confirmações próprias; atualizações não recarregam o renderer. O instalador NSIS permanece interativo.
- O workflow local agora publica somente o asset estável `AIOffice-Setup.exe` para Windows x64. A assinatura Authenticode é opcional; o digest do GitHub é obrigatório para o atualizador. SmartScreen ainda pode exibir aviso em arquivos sem assinatura.
- A instalação `2.1.0` não contém esse código e precisa de instalação manual única. A partir da `2.2.1`, o updater pode detectar releases seguintes.
- A API do GitHub aponta agora para `v2.2.1/AIOffice-Setup.exe` (118.890.375 bytes; SHA-256 `ad5fbb76669fab9c0dfca69da2a98d9b6c0f10a84df53f4a549f0483f7f87ee3`).
- Verificação local aprovada: typecheck root/app, build, i18n (2.392 por idioma), sintaxe desktop, ASAR, YAML do workflow e `git diff --check`. NSIS `2.2.0` está em `dist/installers-aioffice-updater-final2/AIOffice-Setup.exe` (117.969.885 bytes; SHA-256 `2927ACEFD31A08E26AE9BA4E7100E7906481960E2896C15AFF325BB70F48BA10`; `NotSigned`). Suites automatizadas não foram executadas.
- A release estável `v2.2.1` foi publicada; o instalador `2.1.0` atual precisa de atualização manual única antes de receber updates pelo novo fluxo.

## Candidata de release AIOffice v2.2.0 — 2026-10-14

- `package.json`, `package-lock.json` e `CHANGELOG.md` agora descrevem a candidata `2.2.0`; o changelog também recupera as notas oficiais da `2.1.0`.
- A release remota mais recente é `v2.1.0` (`origin/main` em `01e59b3`). A branch atual está duas revisões atrás e uma à frente de `main`, além de conter mudanças locais; `npm run release -- --dry-run` valida as notas, mas aponta esses bloqueios para publicação.
- O workflow da candidata publica Windows x64 e aceita signing Authenticode opcional, com falha se houver configuração parcial. macOS/Linux seguem fora dos artefatos publicados por falta de validação em runners próprios.
- `npm run desktop:verify` passou: typechecks, build, 22 testes do monorepo, 1.249 testes web (10 ignorados), 13 testes desktop, i18n e verificações de sintaxe. O bundle principal ainda supera 500 kB.
- O instalador Windows local foi gerado em `dist/installers-candidate-v2.2.0-unsigned/AIOffice-2.2.0-win-x64.exe` (117.961.753 bytes; SHA-256 `E5468B1AD2918D0F8358731E801032AABA55AB95E6E362BC492597087DB8401E`); ProductVersion/FileVersion são `2.2.0`, assinatura `NotSigned`.
- `git diff --check` passou com avisos conhecidos de normalização LF/CRLF. Nenhuma alteração foi commitada, tagueada ou enviada.
- **Compatibilidade/rollback**: não há migração de banco; o desktop copia dados legados somente quando o destino ainda não existe. Uma falha de instalação mantém a versão e os dados atuais; o workflow só cria a release depois de aprovar todos os runners. Monitorar Actions e conferir os instaladores e metadados publicados.
- Próxima ação: concluir a verificação local do atualizador; depois integrar a candidata à `main` por revisão humana e publicar uma tag estável nova para habilitar o primeiro update da versão `2.1.0` instalada.

## README e guias públicos — 2026-10-14

- README raiz reorganizado com apresentação do produto, quick start, galeria do escritório/detalhes/configurações, integrações, segurança e matriz de downloads por sistema.
- Capturas `readme-office.png`, `readme-agent.png` e `readme-settings.png` foram feitas com `?mock=1`; nenhum dado de sessão local aparece nelas.
- Guias Habblaud em inglês, português, espanhol e francês agora descrevem o código móvel de uso único, revogação de dispositivos e limites do Quick Tunnel. `apps/office-web/server/README.md`, `DEV/DESKTOP.md`, changelog e índice DEV foram alinhados.
- Só a release `v2.1.0` tem instalador público, para Windows x64. Os pacotes macOS/Linux seguem indisponíveis até builds reais nos runners e publicação do workflow. A candidata `v2.2.0` local continua sem tag/release.
- `git diff --check` aprovado; links locais e capturas conferidos. Nenhum teste de código foi executado para esta alteração documental.

## Inicialização sem janela — 2026-10-14

- **Causa confirmada**: `UtilityProcess` emite no processo pai a mensagem passada a `process.parentPort.postMessage()` como valor direto. O main tentava validar `event.data`; o health podia responder, mas a espera pelo handshake nunca liberava `createMainWindow()`. O processo escondido ainda detinha a trava de instância única.
- **Correção**: validar o payload direto; registrar handshake e janela; mostrar diagnóstico se o renderer falhar; detectar cedo a divergência de versão; permitir que a segunda abertura crie/focalize a janela se os serviços já estiverem prontos. PowerShell de inspeção da porta usa `-WindowStyle Hidden`. A página continua sem reload automático novo.
- **Prova de execução**: fechei a instância invisível antiga (PID 1364) e iniciei o executável `win-unpacked` do build novo. O log registrou handshake, serviços prontos em `4747` e janela pronta; Windows confirmou título `Habblaud` e HWND não nulo. O processo de validação está aberto enquanto o usuário instala o pacote definitivo.
- **Setup no GitHub**: substituído o único asset de `v2.1.0`, `AIOffice-Setup.exe` — 117.961.903 bytes, ProductVersion `2.1.0`, SHA-256 `d0eb5a9656fb7dc72bcbcdf37ef74a642768008c75303405a6dd1d4dfe113ee7`. O alias `latest/download` ainda redirecionou para um asset antigo em cache. Para baixar o binário atual agora, use [AIOffice-Setup.exe](https://github.com/IAPro-Community/AIOffice/releases/download/v2.1.0/AIOffice-Setup.exe?nocache=987654321). A release não tem outro asset.
- **Validação/limites**: build e inspeção ASAR passaram; `node --check` passou; testes automatizados não foram executados. Authenticode continua `NotSigned`. O caminho de saída padrão teve `EPERM`; o build final usou diretório limpo.
- **Próximo passo**: instalar o setup pelo link acima para atualizar `%LOCALAPPDATA%\Programs\AIOffice`; os dados em `%APPDATA%\AIOffice` permanecem preservados.

## Dispositivos do túnel móvel — 2026-10-14

- O Quick Tunnel não tem temporizador de inatividade: fica ativo enquanto o processo do AIOffice e o `cloudflared` permanecerem ativos. Pode ser parado pelo botão **Parar** ou pelo encerramento do servidor; uma saída inesperada do `cloudflared` encerra o listener e aparece como erro. A checagem de sessão de 10 s só fecha streams de um dispositivo revogado; não desliga o túnel.
- **Configurações → Acesso pelo celular** agora inclui uma lista local das sessões: navegador/plataforma aproximados, entrada, última atividade e validade no horário local, além de **Revogar** por dispositivo. A lista existe somente em memória e cada revogação invalida apenas aquele login. Parar ou reiniciar remove todas as sessões; a validade máxima continua em 12 horas.
- O painel busca os dados em segundo plano a cada 15 segundos somente quando está aberto, a aba está visível e o túnel está ativo. A listagem e a revogação são locais, protegidas por loopback/origem e não são encaminhadas pelo listener público. Respostas não contêm cookie, assinatura, chave, User-Agent bruto ou IP.
- Verificação do código: 24 testes focados e a suíte web completa (1.249 aprovados, 10 ignorados), typecheck, traduções (2.369/2.369 por idioma), bundle isolado do cliente e do servidor, e `git diff --check` passaram. O bundle ainda emite o aviso existente acima de 500 kB.
- **Diagnóstico do encerramento automático**: o Quick Tunnel não tem timer de inatividade. Em uma execução anterior, o servidor ouviu na porta `4747` às 14:12 UTC, mas o desktop instalado não reconheceu o handshake do `UtilityProcess`; após exatamente 360 segundos, o supervisor encerrou o serviço. Uma execução posterior recebeu o handshake, confirmou o health e abriu a janela. A fonte atual valida o payload direto do evento, como exige o Electron 44, e mantém nonce e versão. Isso explica o encerramento observado sem atribuí-lo à falta de acesso pelo celular.
- **Estado operacional**: no fim da checagem, `/api/health` respondeu `ok`, versão `2.1.0`, mas o túnel estava `disabled` e `configured=false`. Não reiniciei o AIOffice nem iniciei túnel. A UI/rotas novas do workspace ainda exigem a build normal correspondente antes de serem usadas; o início real e o teste ocioso pelo Quick Tunnel continuam pendentes.
- **Próxima validação**: depois de iniciar a build que contém estas mudanças, iniciar o túnel pelo painel, entrar de dois navegadores/dispositivos, confirmar horários e revogação individual e deixá-lo ocioso para confirmar que permanece ativo. Não usar o link antigo após reinício; o Quick Tunnel gera outro endereço.

## QA visual da gestão de sessões — 2026-10-14

- Prévia local com estado de túnel e dois dispositivos sintéticos, Chrome headless; painel aberto e conferido em 390×844, 768×1024, 1280×800 e 1440×900. Diálogo sempre dentro do viewport, sem overflow horizontal nem erros de console/página. Os botões de revogação tinham nomes acessíveis; revogar um item deixou só o outro no mock.
- Capturas ficam em `%TEMP%/aioffice-mobile-session-{390,768,1280,1440}.png`. Não há dados de usuário, telefone real ou túnel público nesta prévia.

## Porta ocupada e diagnóstico desktop — 2026-10-14

- **Falha confirmada**: o log registrou `A porta 4747 já está em uso`; no momento da investigação a porta estava com um processo Node do launcher gerenciado local.
- **Recuperação**: antes de iniciar o serviço, o desktop identifica o dono TCP. Encerra somente processos reconhecidos como utilitário Electron desta instalação/perfil ou `start-managed.mjs` do AIOffice; usa nonce + endpoint de shutdown quando disponível e envia sinal apenas ao PID identificado como fallback. Resposta 409 por PTYs ativos preserva o processo. Outros aplicativos nunca são encerrados; a mensagem informa nome/PID e opções para liberar/trocar a porta.
- **Mensagens**: porta inválida, conflito persistente, recusa por sessões interativas, erro de instalação do Maestro, pacote incompleto, permissões do sistema, falha ao criar o processo e timeout recebem instruções próprias e apontam para `aioffice.log`. Nenhuma mudança foi feita no renderer, polling ou recarga da página.
- **Build e publicação**: cliente e servidor compilaram. Uma execução do empacotamento bateu em `EPERM` ao renomear o diretório temporário para a saída padrão; o NSIS final foi concluído numa saída limpa `dist/installers-final`. O único asset `AIOffice-Setup.exe` de `v2.1.0` foi substituído: 117.957.737 bytes, ProductVersion `2.1.0`, SHA-256 `aeb0166547d5b578d28e94f9084aa8710003f1152b0a13c8ab7f418d8f65591c`. A release tem somente esse asset; o link estável respondeu HTTP 200 com o mesmo tamanho e digest remoto.
- **Verificação e limite**: sintaxe Node e inspeção do conteúdo ASAR passaram. Testes automatizados não foram executados. Não iniciei nem encerrei o serviço local da porta 4747, para preservar o processo ativo. O asset segue sem assinatura Authenticode.
- **Próximo passo**: baixar novamente pelo link estável `https://github.com/IAPro-Community/AIOffice/releases/latest/download/AIOffice-Setup.exe` e instalar. Se houver sessões ativas numa instância que aceite o handshake, feche-as antes de abrir o desktop.

## Login móvel com código de uso único — 2026-10-14

- **Contrato atual**: Quick Tunnel aleatório e QR continuam iguais. O painel local emite um código aleatório de seis caracteres alfanuméricos, válido por cinco minutos e para um único login. O código é entregue somente pela API local protegida, mostrado/copíado no painel e digitado na página do celular; não vai na URL nem no QR.
- **Armazenamento e ciclo**: somente o SHA-256 do código e seu vencimento ficam em memória. O código é invalidado após uso, substituição, parada, falha/fim do túnel ou reinício do servidor. `configure` não pede senha; credenciais legadas são removidas do `.env` durante a inicialização Quick Tunnel.
- **Safe Browsing**: `autocomplete=one-time-code` evita preenchimento de senha, mas não altera a reputação do Quick Tunnel. Se Chrome mostrar **Perigoso**, não prossiga nem informe o código.
- **Túnel**: o início espera até dois minutos pelo URL do Quick Tunnel. Não existe encerramento por falta de acesso do celular; o processo encerra ao parar explicitamente, desligar o servidor ou quando `cloudflared` sai. Código/sinal e diagnóstico sanitizado do `cloudflared` são registrados em saída inesperada; o timeout registra o stderr disponível.
- **Refresh**: emissão é um POST local; nenhum polling ou reload integral novo foi adicionado. Status e QR continuam usando o fluxo existente em background.
- **Revisão de segurança**: chave de sessão inclui nonce aleatório efêmero por listener, invalidando cookies antigos mesmo se falhar a rotação do segredo persistente. A resposta 401 da API também orienta a informar o código temporário.
- **Validação desta mudança**: build raiz, typecheck do app, i18n (2.353 chaves por idioma), `git diff --check` e 10 testes focados passaram. O launcher normal reiniciou o AIOffice; health respondeu `ok`, versão `2.1.0`. O Quick Tunnel ficou parado após o reinício, sem listener em 4748 ou processo `cloudflared`; nenhum túnel real foi iniciado. O Vite mantém o aviso de bundle acima de 500 kB.
- **Próxima ação**: iniciar o túnel pelo painel para gerar outro link/QR e testar o código novo. Se Chrome marcar o domínio temporário como perigoso, não prosseguir nem digitar o código.

## Instalador desktop: bootstrap do NPM em prefixo novo — 2026-10-14

- **Falha**: após incluir `resources/npm/node_modules`, a primeira inicialização ainda abortava porque `npm root --global` retorna o caminho global antes de criá-lo e `globalRoot()` exigia que a pasta já existisse.
- **Correção**: `globalRoot()` agora valida que o resultado do NPM seja um caminho absoluto e permite o diretório ainda ausente; assim a instalação global inicial pode criá-lo.
- **Instalador atualizado novamente**: o único asset `AIOffice-Setup.exe` de `v2.1.0` foi substituído. ProductVersion `2.1.0`, 117.950.187 bytes, SHA-256 `169884c17cde04e61641b95d3ca8478cbf8b264dafce4f6f410401657d07fd4d`. O link estável respondeu HTTP 200 e o digest da release coincide.
- **Verificação**: `node --check apps/office-web/scripts/maestro.mjs`, `npm run desktop:package:win` e NPM embutido (`11.12.1`) passaram. Com o prefixo real ainda sem `node_modules`, `npm root --global` retornou o caminho absoluto esperado. Nenhuma instalação global foi executada durante a verificação.
- **Próxima ação**: baixar novamente o setup no link estável e executar. O servidor completo não foi iniciado pelo agente; não apague dados de usuário. O setup é manual e continua sem assinatura Authenticode.

## Correção inicial do instalador: dependências NPM — 2026-10-14

- **Falha**: a versão publicada iniciava o NPM embutido sem `resources/npm/node_modules`; o primeiro `require('graceful-fs')` falhava e o serviço encerrava antes de abrir a janela.
- **Correção**: `electron-builder.config.cjs` agora copia a pasta `node_modules` do NPM em um conjunto de recursos separado e falha o build se o NPM do ambiente estiver incompleto.
- **Instalador após a primeira correção**: o único asset `AIOffice-Setup.exe` da release `v2.1.0` ficou com 117.950.239 bytes e SHA-256 `f796f82dcbea7d119fbeff30acfac44068eaa31ad4ecad77c23681e15eeb5479`; ele foi substituído novamente pela correção de bootstrap registrada acima.
- **Verificação**: `npm run desktop:package:win` e `node --check` passaram; o NPM empacotado iniciou pelo Electron e respondeu `11.12.1`, com `graceful-fs` e `semver` presentes. A assinatura continua `NotSigned`; o auto-updater permanece indisponível para esse asset manual.
- **Próxima ação**: baixar novamente o setup no link estável e executá-lo para substituir os arquivos da instalação. Nenhum arquivo de usuário precisa ser removido; o setup preserva `userData`. Código-fonte e workflow continuam apenas no checkout local.

## Auto instalação de mensagens Claude Code — 2026-10-14

- Com `HABBLAUD_MENSAGENS` habilitado, o servidor Node/Desktop instala ou confere `habblaud-mensagens` nas contas Claude Code detectadas sem bloquear o boot; `npm run docker:up` faz a instalação no host.
- A automação instala somente o plugin de mensagens. `npm run mod:install` continua instalando o mod completo, captura de uso e respostas a permissões.
- O resolvedor respeita `HABBLAUD_CLAUDE_BIN`, tenta `~/.local/bin/claude` (`claude.exe` no Windows) antes do `PATH` e exige Claude Code 2.1.287+. `HABBLAUD_MENSAGENS=0` desliga a entrega e evita a instalação automática.
- Instalação local concluída: Claude Code atualizado de 2.1.170 para 2.1.299; `npm run mod:status` confirmou marketplace e plugins `habblaud`, `habblaud-permissoes` e `habblaud-mensagens` na conta `~/.claude`.
- `npm run build`, typechecks, `i18n:check` e `desktop:build` passaram; o pacote Windows contém marketplace e fontes do plugin fora do ASAR. Testes automatizados não foram executados.
- Sessões Claude já abertas precisam de `/reload-plugins` para carregar o plugin. A automação ainda não foi confirmada por uma inicialização limpa do servidor; a próxima ação de validação operacional é abrir/reiniciar o AIOffice com segurança e conferir o log de instalação automática.

## Launcher normal, QR móvel e aviso do Chrome — 2026-10-14

- `start-aioffice.bat` recompila o projeto e inicia `npm run start:office`, com checagem de saúde antes de abrir o navegador. O launcher recusa a porta 4747 ocupada; não encerra processos Node. `start-aioffice-dev.bat` permanece como alias de compatibilidade para o modo normal, e o PowerShell do atalho também foi migrado.
- A interface gera localmente um QR PNG para o link HTTPS ativo, atualiza-o quando o endereço muda e remove-o ao parar o túnel. Não chama serviço externo de QR nem recarrega a página.
- A tela do link e o login explicam que o hostname `trycloudflare.com` é temporário. Se Chrome mostrar **Perigoso**, não prossiga nem informe o código. A autenticação por código não desativa alertas Safe Browsing.
- **Causa confirmada do host bloqueado:** o link anterior entrou no listener `server/index.ts --dev`; depois do login, `/` caía no middleware do Vite, que recusa o host `trycloudflare.com`. O modo dev agora informa que o túnel móvel só está disponível pelo servidor normal e não deixa gerar outro link quebrado.
- `cloudflared` 2026.10.0 já estava instalado em `C:\Program Files (x86)\cloudflared`, com assinatura Authenticode válida, mas não estava no `PATH`. O runtime agora detecta essa instalação e o launcher inclui a pasta ao iniciar o servidor.
- **Launcher corrigido e ativado:** `start-aioffice.ps1` estava ausente, então o `.bat` chamava um arquivo inexistente. O script foi restaurado; agora abre a instância normal já ativa ou inicia uma nova, e mantém a janela de erro visível quando falha. `start-aioffice-dev.bat` foi restaurado como alias.
- **Estado operacional:** `start-aioffice.bat` compilou e iniciou `start-managed.mjs`; `/` em `4747` e `/login` em HTTPS `4748` responderam 200 sem `@vite/client`. O status remoto está `available=true`, `configured=true`, `state=disabled`. O usuário pode clicar **Iniciar túnel** para obter link/QR novo; o endereço antigo não deve ser usado. Não iniciar túnel automaticamente.
- A árvore de trabalho segue modificada; o updater de releases continua recusando instalação automática em checkout local sujo, mesmo no modo gerenciado.

## Desktop Electron — 2026-10-14

- O shell desktop supervisiona o servidor local e só cria a janela depois do sinal de prontidão desta execução e do health check da versão correta. Dados são copiados para `userData` sem mover nem apagar o legado.
- Atualizações nativas pedem confirmação para download e instalação; build sem assinatura não instala atualizações verificáveis de Windows/macOS. O pipeline só publica após typecheck, testes, artefatos e assinatura/notarização.
- A página não faz reload automático periódico: snapshots chegam em background via SSE/polling. O banner permite recarregar por clique; idioma recarrega somente depois de seleção explícita. O Electron chama `loadURL` uma vez no início.
- Correção subsequente: o erro de import nomeado do CommonJS `electron-updater` foi corrigido por import default, com teste de regressão; desktop agora 13/13. `npm run desktop:verify` continuou aprovado: raiz 22/22, web 1.232 aprovados + 10 ignorados em 102 arquivos.
- O NSIS local foi regenerado em `dist/installers/AIOffice-2.0.0-win-x64.exe` (115.700.402 bytes); assinatura local `NotSigned`. O workflow também prepara `AIOffice-Setup.exe` como cópia idêntica do instalador Windows x64 versionado para o link estável da release mais recente.
- O manifesto e lockfile locais foram alinhados à versão GitHub `2.1.0`. O asset inicial `AIOffice-Setup.exe` (115.750.420 bytes, ProductVersion 2.1.0) foi anexado à release existente `v2.1.0`; a falha de dependências e a substituição do arquivo estão registradas na seção mais recente no topo deste handoff.
- O setup atual continua sem assinatura Authenticode e sem `latest.yml`/blockmap; use como download manual. O auto-updater do app não está ativo com essa publicação. O código-fonte da branch e o workflow local não foram enviados, e não foi criada tag ou release.
- macOS/Linux, release CI, assinatura/notarização e auto-update publicado dependem dos respectivos runners/credenciais e não foram validados localmente.

## Orquestrador-Maestro pelo NPM — 2026-10-14

- `npm run setup` instala pelo NPM o pacote oficial `@iapro/orquestrador-maestro-cli@latest` se necessário; o servidor também exige/verifica a camada central antes de aceitar tráfego.
- **Configurações → Orquestrador-Maestro** separa versão instalada da latest do NPM, consulta a cada seis horas e aplica somente após clique. O status chega pelo SSE; esse fluxo não recarrega a página nem reinicia o servidor.
- O instalador desktop inclui NPM e instala o pacote no prefixo persistente do userData no primeiro início. Docker semeia e persiste NPM + camada Maestro no volume `/maestro`, mantendo o rootfs somente leitura.
- A ponte MCP agora lê as regras centrais instaladas e falha claramente se estiverem ausentes. O updater GitHub do AIOffice permanece independente.
- Typechecks raiz/app, build, i18n, sintaxe do helper e `git diff --check` passaram; testes automatizados não foram solicitados. O status NPM somente leitura confirmou CLI global `1.0.1`, igual à versão latest.
- Nenhuma instalação/atualização real foi iniciada. O build desktop `--dir` para Windows x64 confirmou a CLI NPM e o helper no pacote; o app não foi aberto. Docker ainda precisa de validação por build/execução. A operação com uma versão futura do pacote também não foi exercitada.

## Ativação do túnel — registro anterior de 2026-10-14

- Contrato então vigente: **Configurações → Acesso pelo celular**, senha mestra e Quick Tunnel. `cloudflared` precisa estar instalado e disponível no `PATH`; essa autenticação foi substituída pelo código temporário descrito no início deste handoff.
- A interface oferece **Iniciar**, **Parar** e **Copiar link**; o endereço pode mudar ao reativar. O login atual usa código gerado no painel.
- O túnel nunca inicia automaticamente ao ligar o servidor. Após reiniciar, use **Iniciar** explicitamente no painel.
- `npm run remote:setup` e `npm run remote:off` só mostram orientações; não alteram credenciais ou arquivos e não provisionam LAN/VPN/CA. Para encerrar o túnel, use **Parar** no painel.
- A experiência AIOffice deixa de apresentar controles de versão do Habblaud. As referências de upstream abaixo são registros históricos de integração e diagnóstico.
- A atualização de estado do escritório ocorre em segundo plano, sem recarga total automática. O aviso de cliente novo só recarrega a página quando o usuário clica.
- Evidências comunicadas pelo responsável pela implementação: typecheck raiz/app e build aprovados; i18n 2.331/2.331; suíte app com 102 arquivos, 1.232 testes aprovados e 10 ignorados; 37 testes focados de polling/versão/runtime aprovados. O Vite mantém o aviso do bundle acima de 500 kB.
- **Validação operacional pendente**: a documentação e o CLI foram migrados, mas não confirmam que o serviço ativo tenha carregado a implementação nova. `cloudflared` não foi instalado nem verificado nesta sessão; nenhum túnel real foi aberto ou serviço em 4747 reiniciado.
- **Próxima ação registrada na época**: reiniciar a build normal e validar o link; a autenticação por senha descrita aqui foi substituída pelo código temporário no início deste handoff.

## Histórico operacional anterior à migração móvel

> As seções abaixo preservam evidências anteriores de atualização e acesso LAN/VPN com usuário/CA. Elas não são instruções atuais de acesso móvel; prevalece **Login móvel com código de uso único** acima.

## Canal ativo e conexão móvel — 2026-10-13

> Registro histórico anterior à execução do CLI legado em 14/10 e à migração para Quick Tunnel; consulte **Login móvel com código de uso único** acima para o contrato atual.

- A API em `127.0.0.1:4747` ainda é o backend Habblaud `0.10.0`: informa `marmottajr/habblaud` e `v0.11.0`, sem `meta.remoteAccess` ou instalador. Por isso, essa release não é uma atualização do AIOffice e o processo não expõe o estado móvel novo.
- O cliente compilado reconhece atualização somente com `meta.updates.repo === IAPro-Community/AIOffice`; o HTML servido carrega o bundle atual. Se a aba ainda mostrar **Verificar agora** para o Habblaud, force uma recarga com `Ctrl+F5` para trocar a cópia antiga do cliente.
- Para ativar a integração, encerre a instância antiga manualmente e execute `npm run start:office` na raiz deste repositório. A ferramenta bloqueou o encerramento do PID antigo, então ele permaneceu intacto.
- Acesse **Configurações → Acesso pelo celular**. Configure a conta no computador do AIOffice com `npm run remote:setup`, reinicie o servidor gerenciado e conecte o celular pela URL HTTPS privada anunciada (mesma LAN ou VPN privada). Ainda não há usuário, senha, certificado, VPN ou firewall provisionado.

## Atualização do canal de releases — 2026-10-13

- O número/repositório da release do escritório agora vêm do pacote raiz AIOffice quando roda no monorepo; Habblaud standalone continua usando seu próprio `package.json`.
- O verificador em **Sobre** acompanha releases AIOffice exclusivamente. O botão baixa e compila a tag oficial em pasta separada, aplica apenas em instalação Node gerenciada com checkout limpo, preserva artefatos de runtime, reinicia e exige confirmação da versão para retirar a badge.
- A instalação automática fica bloqueada em Docker/dev, supervisor ou opções de Node, checkout com alterações locais ou commits fora da tag oficial, submódulos, dados dentro da raiz ou PTYs ativos. Backups/journal de operações interrompidas ficam preservados para recuperação manual.
- Acesso remoto opcional usa HTTPS autenticado em uma segunda porta, com leitura por padrão e permissões explícitas; cobre Wi-Fi e VPN privada. Streams respeitam logout/expiração. `--new-ca` renova a CA ao adicionar um domínio que ela não cobre; cada dispositivo precisa remover a antiga e instalar a nova. Continua desligado até configuração com `npm run remote:setup`; nenhuma senha, CA, regra de firewall ou VPN foi provisionada.
- A integração Habblaud é seletiva. `npm run check:habblaud-upstream` consulta a release e exibe o diff sem baixar código ou modificar a árvore.
- A comparação até Habblaud `v0.11.0` está registrada em `apps/office-web/upstream-habblaud.json`. Não declarar paridade total: o manifesto lista correções já presentes e recursos adiados.
- Validação desta rodada: root/app typecheck, build, i18n (2.271/2.271 por idioma), `node --check`, ajuda de setup remoto e `git diff --check` passaram. Testes automatizados não foram executados. A simulação `npm run release` não publicou nada e apontou branch fora de `main`, árvore suja e tag local `v2.0.0` existente.
- Ativação pendente: serviço em `127.0.0.1:4747` continuou na versão `0.10.0`; health indicou `pty:false`, 6 sessões Codex e 10 OMP. O processo não tem pai ativo e a ferramenta bloqueou a tentativa de encerrá-lo, portanto não houve encerramento forçado. Para carregar a build, encerre a instância antiga e rode `npm run start:office` na raiz.
- Nenhuma release, credencial/certificado remoto, commit, push ou implantação foi criada.

## Estado atual — 2026-10-13

- A build de cliente está disponível no serviço local; o processo Node ainda serve o backend Habblaud `0.10.0` e não foi reiniciado. A API mais recente retornou 6 sessões Codex, 10 OMP e 0 Claude Code. O terminal OMP mostra atividade e conversa com o selo de provedor correto.
- A conta Claude Code local existe, mas seus dois registros e transcripts são de 22/09/2026 e não têm processo CLI correspondente ativo. O CLI `claude` está instalado na versão 2.1.170. Os processos `claude.exe` em execução pertencem ao Claude Desktop 2.37337.1; também havia uma aba Claude.ai em login.
- O usuário confirmou que a atividade ausente ocorreu em Claude Desktop → Chat/Cowork. A configuração `aioffice` está presente e o processo MCP estava rodando, mas o Habblaud não tinha agente Claude: a bridge só cria atividade quando o modelo chama `aioffice_heartbeat` ou `aioffice_report_activity`.
- MCP no Chat/Cowork não transmite automaticamente cada mensagem ou o transcript para o Habblaud. A bridge disponível é limitada a presença e resumos explícitos; não oferece mensagens de volta nem leitura do histórico.
- A extensão OMP está versionada em `apps/office-web/mod/omp/aioffice-bridge.ts`. Use `npm run omp:install`, `npm run omp:status` e `npm run omp:uninstall` na pasta `apps/office-web` para instalar, conferir e remover a ponte.
- Mensagens para Claude Code e OMP só ficam disponíveis quando a extensão da sessão consulta a caixa de entrada; Codex usa o entregador próprio. O estado `delivered` depende de confirmação do agente.
- Uma sessão OMP que já estava aberta antes da atualização precisa ser reaberta para carregar a extensão. O envio real ainda aguarda confirmação do usuário; nenhum prompt de teste foi enviado nesta preparação da release.
- Fontes de CLI integradas de ponta a ponta: Claude Code, Codex e OMP. Devin, Antigravity, OpenCode, Freebuf e Gemini CLI ainda não têm cobertura completa. Configuração MCP de Desktop Chat/Cowork disponibiliza ferramentas, sem ingestão automática de sessão.
- A build segue emitindo o aviso do bundle principal acima de 500 kB; a divisão de chunks fica como melhoria futura.

## Próxima ação registrada em 2026-10-13 (histórico)

Reiniciar o servidor MCP do Claude Desktop para carregar a bridge compilada e suas descrições corrigidas. Depois, pedir explicitamente a Claude que registre a conversa no Habblaud e validar presença/atividade. Não declarar captura passiva de Chat/Cowork sem uma API oficial de eventos. Em outra etapa, reabrir uma sessão OMP e validar composer, prompt e ACK `delivered`.

## Atualização — Central de trabalho (2026-10-13)

- Build concluída com Central de trabalho por projeto, fila de atenção, catálogo de integrações/capacidades e seis modelos reutilizáveis em português.
- Busca e filtros distinguem conta de ferramenta; ajuda e histórico mostram a cobertura disponível. O catálogo deixa explícitos os limites do MCP e os adaptadores ainda incompletos.
- A interface compilada foi aberta em uma aba de QA; para vê-la na sua janela, recarregue o Habblaud. O backend em execução não foi reiniciado, então mudanças de rotas/servidor ainda aguardam uma reinicialização segura.
- Nenhuma mensagem ou aprovação foi enviada, e nenhuma sessão foi interrompida. No CLI, o executor do Orquestrador-Maestro agora exige `--maestro-fallback`; o caminho mantém as escritas automáticas dos artefatos de demonstração. O runtime e o broker não foram alterados.

## Atualização — Layout, visibilidade e temas (2026-10-13)

- Preferência visual confirmada: preservar o pixel-art do Habblaud; adicionar variações de cenário e de paleta da interface.
- Quatro paletas disponíveis: Noite (padrão), Mata, Âmbar e Alto contraste. Doze cenários selecionáveis: Original, Natal, Halloween, Jardim, Aurora, Pôr do sol, Ano-Novo, Carnaval, Páscoa, Dia dos Namorados, Festa Junina e Independência; Automático mantém o calendário sazonal.
- Painéis e textos secundários ganharam mais contraste e legibilidade. Os seletores de tema foram reorganizados para desktop/celular, com foco e navegação por teclado. O cabeçalho compacto evita cortar a marca em telas de 320–410 px.
- Cenários novos incluem elementos pixel-art próprios (flores, cristais, sol, folhagem, céu e tapetes), mantendo os sprites e a identidade existentes.
- Typecheck, build, i18n e QA visual passaram. Capturas ficam em `apps/office-web/.frontend-excellence/after/` (diretório ignorado pelo Git).
- Para ver a alteração no Habblaud local, recarregue a página servida em `127.0.0.1:4747`; a build local já foi atualizada. Nenhum backend foi reiniciado e nenhuma sessão ativa foi interrompida.

## Atualização — Automação de temas por datas e horários (2026-10-13)

- No modo Automático, datas comemorativas brasileiras/internacionais têm prioridade e, nos outros dias, quatro faixas locais escolhem o cenário por horário. O calendário está ativado por padrão e pode ser desligado.
- Carnaval (sexta a terça antes da Quaresma) e Páscoa (sexta a domingo) são calculados anualmente; Dia dos Namorados considera 14/02 e 12/06, além de Festa Junina, Independência, Halloween, Natal e Ano-Novo.
- Os horários e cenários de cada faixa são editáveis nas Configurações e ficam salvos no navegador. Entradas inválidas ou fora de ordem são rejeitadas. A agenda usa o fuso do dispositivo; timelapse segue o instante reproduzido.
- Os seis temas de datas comemorativas também podem ser escolhidos diretamente na grade principal e mantidos fixos.
- Cenários de eventos receberam paletas, tapetes, adornos e decoração de janela em pixel-art. QA visual passou em 390/768/1280/1440 px; em 320 px o popover cabe na largura e usa rolagem vertical.
- A build atual está disponível ao recarregar `127.0.0.1:4747`; o servidor não foi reiniciado. Próximo passo seguro: testar com o usuário se desejar outra lista de eventos ou outros horários padrão.

## Atualizações automáticas do desktop — diagnóstico 2026-10-14

- A cópia limpa do `main` está atualizada no commit `01e59b3f0e5b7950986859b4ed5d7a9f1f1847be` (`v2.1.0`). A árvore principal continua em branch de integração, com alterações locais e versão candidata `2.2.0`; preserve-a, sem reset/pull.
- A instância instalada responde `2.1.0`, igual à release GitHub mais recente. O log e `/api/health` confirmam que a checagem da UI está desligada pelo `HABBLAUD_UPDATE_CHECK=0` fixado no ambiente desktop.
- O updater Electron também não pode instalar a release atual: executável sem Authenticode, asset único sem `latest.yml` e nenhuma entrada de assinatura nas listagens de secrets/variables do repositório (secrets de organização não foram inspecionados).
- O shell desktop e workflow de release estão somente na árvore local; `origin/main` ainda não os contém. A publicação segura exige integrar e publicar uma release nova com assinatura e metadados do updater. Não tente ativar apenas o `UpdateInstaller` Node para o app empacotado.
- Nenhum código foi alterado nem release/commit/tag foi publicado nesta investigação. Referência detalhada e evidências estão em `DEV/DESKTOP.md` e `DEV/VERIFY.md`.
