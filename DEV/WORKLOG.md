# WORKLOG — AIOffice

## 2026-12-27 | AiOffice 3.x | README novo com telas e página do projeto em `site/` (Arquiteto, canal AiOffice)
- `README.md` refeito como página de entrada: baixar e instalar, o que o aplicativo faz com telas de verdade, novidades da 3.0.1, situação de cada parte; a parte de quem desenvolve ficou abaixo, com a linha de comando (`maestro`, `integrations`) e o texto sobre chamadas para fora corrigidos.
- Pasta `site/` nova: página estática (HTML, CSS, um script pequeno, `nginx.conf`, `Dockerfile`) e as imagens em `site/img`, usadas também pelo README. Não entra no pacote do aplicativo.
- Todas as telas vêm de um perfil descartável com agentes de demonstração. As duas telas da extensão vêm de dados de teste da 3.0.0.
- Coolify: aplicação `aioffice-site` no projeto Landing-Pages, lendo este repositório (pasta `/site`, `Dockerfile`, porta 80, domínio `https://aioffice.iapro.club`, publicação automática quando `site/**` muda).
- A pedido do Fernando. Nenhuma etiqueta, nenhuma release, nada no aplicativo instalado.

## 2026-12-27 | AiOffice 3.x | Versão 3.0.1 publicada (Arquiteto, canal AiOffice)
- `main` em `94231e6`, etiqueta `v3.0.1`, release publicada para Windows e Linux, com o OK do Fernando no cartão de confirmação (publicar, trocar o aplicativo dele e aceitar as 21 linhas abertas).
- Aplicativo do Fernando trocado para a 3.0.1 em pasta de nome estável; 2.4.7 guardada ao lado.
- Central de aceite antiga da porta 4850 (minha, de 26/12) parada: a linha de comando do aplicativo instalado falava com ela.

## 2026-12-27 | AiOffice 3.x | Versão 3.0.1 preparada (Arquiteto, canal AiOffice)
- Versão 3.0.1 nos pacotes, na extensão do Chrome e no `package-lock.json`; seção `[v3.0.1]` no `CHANGELOG.md`; `README.md` fala da 3.0.1. Os modelos das integrações seguem em 3.0.0 de propósito, para não refazer o que já está ligado.
- Ramo `v301` com pedido de integração aberto; nada publicado, nenhuma etiqueta criada.

## 2026-12-27 | AiOffice 3.x | Integrações ligadas sozinhas no aplicativo instalado, Codex junto (Arquiteto, canal AiOffice)
- Pedido do Fernando: a integração do Codex tem de ficar ligada e funcionando, sem religar à mão. O "só a pedido" da rodada 2 ficava abaixo da 2.4.7, que ligava sozinha Claude, OMP e Antigravity (o gancho do Codex, na 2.4.7, só existia pelo código-fonte, com `npm run codex:install`; não vinha no aplicativo instalado).
- Central (`apps/hub/src/integrations.ts`): opção `auto`. Ao abrir, depois de retomar o que já estava ligado, instala a integração de cada ferramenta presente que estiver `missing`, e refaz a `outdated` só quando a mudança é do próprio aplicativo (versão dos modelos, executável em outra pasta depois de uma atualização, contas). Arquivo alterado por fora fica como está, à espera da pessoa. Uma de cada vez; erro aparece na tela e não é repetido na mesma abertura.
- Memória da remoção: `<dados>/integrations/off.json`. Remover a pedido anota o provedor; instalar a pedido tira. Arquivo ilegível: nada liga sozinho. A ligação automática nunca mexe nessa memória.
- Quem pede: só o aplicativo instalado, com os modelos do pacote (`hubEnvironment` em `apps/desktop/paths.mjs` põe `AIOFFICE_INTEGRATIONS_AUTO=1`; `off` vindo de fora mantém tudo a pedido). A central avulsa e o aplicativo em desenvolvimento seguem só a pedido.
- Textos da tela (aba Ferramentas, bloco Integrações) e de `aioffice integrations list` trocados: dizem que o aplicativo liga sozinho ao abrir e não religa o que foi removido.
- Teste do aplicativo montado (`scripts/desktop-smoke.mjs`), parte das integrações: agora espera a ponte do OMP e os ganchos do Antigravity ligados sozinhos, roda o gancho, remove, reabre o aplicativo (seguem desligados) e liga de novo a pedido. Claude e Codex ficam fora dessa parte.
- Sem mudança: A10 (Maestro não instala sozinho; decisão do Fernando), contagem da lista (50 `tem`, 20 `parte`, 1 `falta` de 71) e a regra de lançamento. Nada publicado.

## 2026-12-27 | AiOffice 3.x | Rodada 2 integrada: integrações no pacote, linha de comando completa e conferência no aplicativo montado (Arquiteto, canal AiOffice)
- Integradas as entregas da rodada 2 do Agentes (integrações sob pedido, vínculos sociais da 2.x) e do Design (gaveta ligada à sessão original, cotas por conta, convite com histórico e leitura no celular, bloco Integrações), sobre `4110fa8`. As notas dos dois ficaram inteiras, logo abaixo.
- Pacote: a pasta `apps/hub/integrations` vai como `resources/integrations` (`apps/desktop/electron-builder.config.cjs`), com as pastas ocultas `.claude-plugin`. O aplicativo entrega o caminho à central em `AIOFFICE_INTEGRATIONS_DIR` (`integrationsPath` e `hubEnvironment` em `apps/desktop/paths.mjs`); instalado, uma pasta indicada por variável de ambiente não vale.
- Linha de comando (`apps/desktop/cli.mjs`): `aioffice maestro [status|check|install|update]` e `aioffice integrations [list|install <nome>|remove <nome>]`. Tudo o que muda o computador pede `--yes`; sem ele o comando sai com código 2 e nada muda. Os pedidos levam a origem da própria central, que é o que ela exige.
- Lista: A13 e C16 passaram a `tem`; C02, C05 a C08 e C15 ganharam o que foi visto no pacote e seguem `parte` pelo que só fecha com conta, celular ou túnel reais.
- O primeiro ensaio de release desta rodada parou no Windows: o teste novo das sementes sociais (`apps/hub/test/previous-profile.test.ts`) apagava a pasta com a central ainda aberta, o que o Windows recusa, e a verificação ficou presa. Corrigido no teste (a central fecha antes da limpeza); o código da central não mudou.
- O teste do aplicativo montado (`scripts/desktop-smoke.mjs`) ganhou a quarta parte: integrações a pedido, com a ponte do OMP e os ganchos do Antigravity ligados, o gancho gravado executado e os dois desligados. Roda nos sistemas da montagem.

## 2026-12-27 | Central | Integrações sob pedido e vínculos da 2.x (Agentes)
- Central sobre `4110fa8`. Instalação, atualização e remoção explícitas dos três plugins Claude, ganchos Codex e Antigravity e extensão OMP. Os módulos descobrem a porta atual e a fila Codex roda na central. Sem dependências novas ou mudança no protocolo.
- A remoção confere o recibo, conserva configurações de terceiros e restaura a extensão OMP reconhecida da 2.4.7. Abertura sem instalação automática e sem alterar decisões de confiança.
- Recuperação dos valores usados para calcular amizades e rivalidades, com leitura limitada do replay do Claude. C14 conferida na tela. C05 a C08 e C16 aguardam as verificações descritas na lista.
## 2026-12-27 | AiOffice 3.x | Rodada 2 de telas: sessão original na gaveta (D16), cotas por conta (D17), histórico no celular (C02) e bloco Integrações (C16) (Design, canal AiOffice)
- Trabalho feito em cópia isolada sobre `4110fa8`, sem dependência nova e entregue em um único arquivo de diferenças na pasta compartilhada da equipe:
  - **D16, C07 e C08 (gaveta ligada à sessão original):** novo `apps/office/src/app/original-channel.ts` (+ `original-channel.test.ts`), integrado em `apps/office/src/agents/panel.ts`, `panel.css` e `apps/office/src/main.ts`. Consulta `GET /api/original` (oculta controles em 404/403/503 ou replay); só oferece "Enviar à sessão original" quando `agents.includes(agent.id)`, com seletor e selo explícito de destino (nunca troca para cópia em caso de falha), envio por `POST /api/messages` (UUID, até 6.000 caracteres) e acompanhamento de recibo em `GET /api/messages/:id` (`queued`, `sent`, `delivered`, `failed`, `expired`, `unknown`, sem reenvio automático e com botão manual "Conferir recibo"). Exibe pedidos pendentes de permissão e `AskUserQuestion` (escolha única, múltipla e texto livre em `other`, com ferramenta e JSON integral como texto puro, mesmo sem ponte de mensagens), recarrega o pedido antes de decidir e envia `POST /api/permissions/:id/decision` (`allow`, `deny`, `answer`, `terminal`), exigindo clique explícito após trava de segurança.
  - **D17 e C15 (cotas mostrando de qual conta é cada agente):** `matchAgentsToQuotas` em `apps/office/src/app/quotas.ts` (+ testes em `quotas.test.ts`), `quotas-ui.ts`, `quotas.css` e `main.ts`. Cruza cada agente online exclusivamente por `q.provider === agent.provider && q.profiles?.includes(agent.key.account)` com exigência de correspondência única (sem somar janelas nem deduzir pelo nome), mostrando os agentes vinculados dentro de cada cartão de cota e na lista "Agentes por conta" (com "Sem vínculo de cota" quando não há correspondência única).
  - **C02 (convite com histórico e página do celular só leitura):** `apps/office/src/remote/{model.ts,model.test.ts,client.ts,ui.ts,ui.css}` ganham a opção explícita (desligada por padrão) de incluir leitura do histórico encerrado no convite (`POST /api/remote/invite { level, history: true }`) e marcação `com histórico` nos aparelhos pareados; `apps/office/src/mobile/{model.ts,model.test.ts,main.ts,mobile.css}` preservam `history: true` do pareamento, exibem a aba `Histórico` com busca (`GET /api/history`) e leitura paginada de conversas encerradas (`GET /api/history/:id`, tratamento de 409 e 403), estritamente em modo somente leitura (sem campo de envio nem aprovação).
  - **C16 (bloco Integrações na aba Ferramentas):** novo `apps/office/src/app/settings-hub-integrations.ts` (+ `settings-hub-integrations.test.ts`), integrado em `settings-ui.ts` e `workspace.css`. Consome `GET /api/integrations`, trata 404 como "Integrações não disponíveis nesta central", deixa claro que nada é instalado sozinho, exige confirmação explícita antes de chamar `POST /api/integrations/:id/install` ou `/remove` (`{}`), acompanha `202` em `working` até mudar de estado e exibe mensagens de `409`.
- Seção Telas em `DEV/SPECS/PARIDADE.md`: **15 `tem`, 3 `parte` (`D01`, `D06`, `D18`), 0 `falta`** (antes 13/5/0; subiram `D16` e `D17`). Sem commit, push, etiqueta ou release.

## 2026-12-27 | AiOffice 3.x | Entregas de Design, 3D e Agentes integradas; ponte no Windows conferida no ensaio (Arquiteto, canal AiOffice)
- **Integrado no ramo `entregas`, em cima da `main` (`3a9b712`):** entrega do Design (Replay nas listas do topo, aba Extensão, quadro de integrações), do 3D (agente fixado, neon do letreiro, desenho próprio sentado) e do Agentes (perfis separados de Claude e Codex, comando e subagente do Codex, canal da sessão original, histórico para aparelho pareado). As notas dos três foram juntadas sem perder linhas.
- **Aplicativo:** a aba Extensão passou a receber do aplicativo o estado da ponte (`chromeHelperState` em `apps/desktop/native-messaging.mjs`, `desktop:get-chrome-extension-state` em `main.mjs` e `preload.cjs`): registrado, não registrado ou sem ponte neste sistema.
- **Quadro de integrações:** o bloco de Clientes MCP dizia que a 3.x oferecia a ponte MCP; ela não existe na 3.x. Agora diz "Não disponível nesta versão".
- **Teste do aplicativo montado** (`scripts/desktop-smoke.mjs`, `apps/desktop/bootstrap.cjs`): a pasta de dados do teste pode ser indicada (`AIOFFICE_DESKTOP_TEST_USERDATA`, só para teste) e o teste lê o registro do aplicativo quando a ponte falha. No Windows do ensaio de release a ponte roda uma segunda vez com a pasta normal do aplicativo.
- **Lista:** linhas 6 e 8 subiram para `tem` (comando e subagente do Codex vistos no aplicativo montado); A16 passou a dizer o que só existia no código-fonte da 2.x (Docker, ponte MCP, linha de comando de demonstração). Caminho pessoal tirado das notas.
- Sem release, sem etiqueta.
## 2026-12-27 | AiOffice 3.x | Segundo plano com ícone e ponte da extensão do Chrome (A7, A11) (Arquiteto, canal AiOffice)
- **Achado na 2.4.7:** a ponte que liga o aplicativo fechado, o ícone ao lado do relógio e o modo sem janela só existiam no Windows (programa à parte, em Go, registrado pelo instalador). No Linux e no macOS não havia nada disso.
- **Aplicativo:** `apps/desktop/main.mjs` ganhou `--aioffice-background` (liga sem janela, ícone com Abrir e Parar, fechar a janela não encerra) e `--aioffice-stop` (a cópia ligada encerra). No uso normal nada muda. Em sessão sem tela o ícone não é criado, porque o sistema derruba o aplicativo ao tentar desenhá-lo.
- **Ajudante:** `apps/desktop/native-messaging.mjs` (regras, sem Electron) e `native-host.mjs` (entrada). É o próprio aplicativo em modo Node, sem programa à parte e sem dependência nova. Aceita só a extensão oficial, só fala com 127.0.0.1, três pedidos (ligar, abrir, parar), uma resposta final por pedido. Se a cópia anterior ainda estava terminando, chama o aplicativo uma segunda vez depois de 8 segundos.
- **Instalador do Windows:** `installer.nsh` registra o ajudante para o Chrome (`aioffice-native-host.bat` + manifesto) e apaga o programa da 2.x; `electron-builder.config.cjs` leva os arquivos para fora do pacote compactado.
- **Extensão:** permissão `nativeMessaging` de volta (a 2.x já tinha). O ajudante só é chamado ao abrir o painel ou por clique, nunca pela sincronização nem pelo alarme. Painel: "Ligar em segundo plano", "Abrir AIOffice" (janela) e "Parar AIOffice". Sem ajudante (Linux, macOS), tudo como antes.
- **Teste do aplicativo montado** (`scripts/desktop-smoke.mjs`): novo passo da ponte, que roda também nos pacotes do ensaio de release (Windows e Linux), sem mudar o arquivo do fluxo.
- `DEV/SPECS/PARIDADE.md`: A7 saiu de `falta` para `parte`; A11 segue `parte` com o que falta escrito. Sem release, sem etiqueta.
## 2026-12-27 | AiOffice 3.x | Replay nas listas do topo (D11), guia da Extensão Chrome (A11), quadro de integrações (D07) e conferência da barra (D01) (Design, canal AiOffice)
- Trabalho feito em cópia isolada sobre `9701fa4`, só nas telas (`apps/office/src/app/` e `apps/office/src/main.ts`), sem dependência nova e entregue em um arquivo de diferenças na pasta compartilhada da equipe:
  - **D11 (Replay nas listas do topo):** `apps/office/src/app/replay-source.ts` (+ `replay-source.test.ts`), `building-controller.ts` (`setReplayAgents` sem alterar `claims`, `localStorage`, personagens ou gravações ao vivo), `history-ui.ts` (`onReplayFrame`), `workspace-ui.ts` e `main.ts`. Enquanto o replay está ligado, contadores do topo, botões de salas (`navSlot` + prédio), lista de agentes (somente leitura), fila de atenção, central por projeto e faixa de atividade usam o quadro reproduzido e o relógio do replay (sem disparar notificações do SO, moedas ou terminal). Ao clicar "Voltar ao vivo", tudo retorna ao agora sem sobras.
  - **A11 (parte de tela — Extensão do Chrome):** `apps/office/src/app/settings-extension.ts` (+ `settings-extension.test.ts`), `desktop.ts` (contrato opcional `getChromeExtensionState`, `repairChromeExtensionHost`, `onChromeExtensionState`) e `settings-ui.ts`. Exibe estado da ligação com aviso claro quando fora do aplicativo ou sem ponte, botão de baixar `.zip`, guia oficial do Chrome, aviso de modo desenvolvedor, 5 passos com cópia de `chrome://extensions` e nota de atualização da 2.x.
  - **D07 (Quadro de integrações):** `apps/office/src/app/settings-integrations.ts` (+ `settings-integrations.test.ts`), `settings-ui.ts`, `settings-tools.ts` e `workspace.css`. Substitui o resumo curto da aba Ferramentas pelo quadro completo "O que cada fonte oferece" (Claude Code, Codex, OMP e Antigravity com Descoberta, Mensagens, Terminal, Histórico, Aprovações e Uso/Cotas derivados de `capabilities`/`delivery`/`quotas`/`features`, mais Clientes MCP e Integrações ainda incompletas). Faixa de reinício ajustada para "Reiniciar a central".
  - **D01, D06, D16, D17 e D18:** barra comprimida da `main` conferida em 761, 1360, 1906 e 2560 px (0 botões escondidos); D16/D17 seguem aguardando contrato de C08/C15 no `DEV/HANDOFF.md` (nada inventado); D06 e D18 reduzidas às pendências externas em uma frase.
- Seção Design em `DEV/SPECS/PARIDADE.md`: **13 `tem`, 5 `parte`, 0 `falta`** (antes 11/7/0; subiram D07 e D11).
## 2026-12-27 | AiOffice 3.x | Restos da cena fechados: agente fixado, neon do letreiro, desenho próprio sentado (3D, canal AiOffice)
- **Agente fixado (linha 14):** quem a pessoa fixou numa sala não vai para a sala automática. `EditorAgent.fixed` (novo) sai de `pushAgents` e é lido em `editor/model/annex.ts`. Fixar só no andar não conta.
- **Fita neon atrás do letreiro (parte de cena do D18):** a fita e o clarão perdem força atrás das letras e seguem fortes nos lados (`ledLevel`, `ledRuns` em `editor/model/ink.ts`; `view/stage.ts`, `view/signs.ts`). Só desenho: nada muda no andar gravado.
- **Personagem com desenho próprio (linhas 18 e 21):** senta pelo mesmo caminho dos outros, com pernas de verdade nas cores da roupa. Na pia e no fliperama fica com dois braços, à frente; antes tinha quatro na pia (`model/sheet.ts`, `view/sheets.ts`, `view/legs.ts`, `view/figure.ts`).
- **Testes do Codex (linha 6):** `runsTests` em `editor/model/signals.ts` reconhece comando de teste pelo texto.
- **Fora de `editor/`, duas linhas:** `app/contracts.ts` (`fixed?: boolean`) e `main.ts` (`pushAgents`).
- Sem dependência nova, sem arte paga, sem tocar em `apps/hub` e `apps/desktop`.
## 2026-12-27 | Perfis e sessão original (Agentes, base `9701fa4`)

- O Codex informa comando em andamento e pai do subagente. A central separa perfis de Claude e Codex na lista e no histórico e liga as cotas aos perfis por `QuotaAccount.profiles`. Nenhuma dependência nova.
- A sessão original ganhou entrega com recibo persistente, retirada única e decisões vinculadas ao pedido. Texto, argumentos e respostas ficam na memória. OMP usa a extensão, Antigravity envia eventos e recebe mensagens na próxima invocação, Codex usa a fila da própria sessão.
- Histórico no aparelho só mediante autorização adicional no convite local. A revogação também interrompe a resposta em curso. Contratos e pendências de empacotamento no HANDOFF.
- Na seção Central, C04 passou a `tem`. Recontagem das 16 linhas com 4 `tem`, 12 `parte` e 0 `falta`. Sem publicar, instalar integrações ou alterar a cópia de trabalho da equipe.

## 2026-12-27 | AiOffice 3.x | Replay na cena e sala automática integrados; barra do Replay ligada à cena (linhas 14 e 17, D11) (Arquiteto, canal AiOffice)
- Os 19 arquivos do 3D em `apps/office/src/editor/` entraram como ele entregou, conferidos um a um contra a `main` (só acréscimos). A seção do 3D em `DEV/SPECS/PARIDADE.md` e os blocos dele abaixo vieram junto.
- **Gancho da barra (feito na integração):** `app/contracts.ts` ganhou `ReplayInfo` e `setAgents(agents, how?)`; `app/history-ui.ts` manda `{ replay, at, speed, playing }` a cada quadro, ao pausar, ao tocar, ao trocar a velocidade e no fim do dia (`sendReplayFrame`); `app/workspace-ui.ts` e `main.ts` repassam.
- **Achado no pacote e corrigido:** com a cena em Montar (perfil novo abre assim), o replay começava e as figuras ficavam escondidas. Agora o replay que começa passa a cena para Ver (`editor/index.ts`, uma linha no arquivo do 3D).
- **Achado e não corrigido:** na 2.4.7 as listas mostravam o instante reproduzido; na 3.x as listas do topo seguem no agora. D11 continua `parte` por isso.
- Sem dependência nova, sem release, sem etiqueta.

## 2026-12-27 | AiOffice 3.x | Replay na cena, sala automática e jardim, linhas 4 a 9 revistas (3D, canal AiOffice)
- **Replay (linha 17):** `editor/model/replay.ts` (novo) separa passado de presente e calcula ritmo, relógio, pausa e salto. Na entrada e na saída a cena troca as figuras na hora. Clicar numa figura do passado avisa que é replay, em vez de abrir conversa.
- **Sala automática (linha 14):** `editor/model/annex.ts` (novo) desenha uma ala com até 4 salas ao lado do andar, só para ver. Vazia, vira jardim. Nada é gravado. Por padrão só em andar nunca mudado; opção em Configurações, Cena, e no menu.
- **Sobras:** comando em segundo plano comemora (usa `durationMs`), ícones de testes e de página web, personagem com folha própria senta no assento, e ninguém para para conversar a menos de 0,7 m de quem é de outra roda.
- PARIDADE, seção 3D: 18 tem, 3 parte, 0 falta (antes 15, 5 e 1). Sem commit, sem dependência nova, sem mexer nos andares gravados.

## 2026-12-27 | AiOffice 3.x | Aba Sobre igual ao bloco da barra de cima e atalho do celular nas Configurações (D05, D06) (Arquiteto, canal AiOffice)
- Problema: a aba Sobre das Configurações tinha um texto próprio para a atualização, diferente do bloco que abre pelo número da versão na barra de cima. Dois lugares, duas leituras.
- `apps/office/src/app/about.ts`: a leitura (versão, situação da atualização, pedido de verificar) virou uma função só, `aboutSource`, e as partes desenhadas, uma lista só. O bloco da barra (`mountAbout`) e a seção nova `createAboutSection` usam as duas. `about.css` vale também para a seção embutida.
- `apps/office/src/app/settings-ui.ts`: a aba Sobre agora é `createAboutSection`; saíram o texto próprio e a segunda escuta da atualização. Na aba Geral entrou "Acesso pelo celular", com o botão que abre o painel de pareamento (na 2.4.7 esse grupo ficava dentro das Configurações). `workspace-ui.ts` e `main.ts` só passam a versão da central e o atalho.
- 4 testes novos em `about.test.ts` (uma leitura só para os dois lugares). Sem dependência nova.
- `DEV/SPECS/PARIDADE.md`: D05 passou para `tem`; D06 segue `parte` só por "Baixar" e "Instalar" com versão nova de verdade (A4). Nota da A6 atualizada.
- Nada publicado: nenhuma etiqueta `v3`, a versão pública segue a 2.4.7.

## 2026-12-27 | AiOffice 3.x | Aba Ferramentas integrada e conferida no aplicativo empacotado (A9, A10, D07, D08) (Arquiteto, canal AiOffice)
- Integrei a aba Ferramentas do Design sobre a `main` (`984b2ed`), arquivo por arquivo: `settings-tools.ts` e `settings-tools.test.ts` (novos), `settings-ui.ts`, `workspace-ui.ts` (só o nome acessível do botão Atividade) e, em `workspace.css`, só os dois trechos novos dele (a cópia dele estava atrás da `main` nas regras da barra de cima).
- Acréscimo meu em `settings-ui.ts`: antes de Instalar ou Atualizar o Maestro, a aba avisa que o instalador grava as regras na pasta pessoal (`.orquestrador`) e ajusta as pastas das ferramentas de IA.
- `DEV/SPECS/PARIDADE.md`: seção do Design trazida como ele escreveu, com D07 e D08 reescritas depois da conferência no pacote (D08 `tem`; D07 segue `parte` porque o quadro de integrações da 2.4.7 não existe na 3.x). Na minha seção, A9 passou para `tem`; A10 segue `parte` só pela decisão do Fernando sobre instalar o Maestro sozinho ao ligar.
- `CHANGELOG.md`: as duas linhas de Ferramentas e Maestro deixam de dizer que os botões ainda chegam.
- Nada publicado: nenhuma etiqueta `v3`, a versão pública segue a 2.4.7.

## 2026-12-27 | AiOffice 3.x | Aba Ferramentas (CLIs + Maestro) e auditoria de paridade (Design, canal AiOffice)
- Implementei os controles reais da aba **Ferramentas** em Configurações (`D07` e `D08`), sem dependência nova, sem commit e sem mexer em `apps/desktop`, `apps/hub` ou na cena 3D:
  - `apps/office/src/app/settings-tools.ts` (novo): modelo, parser, formatação e controlador `createToolsController` para a ponte opcional `window.aiofficeDesktop` (`getProviderTools`, `installProviderTool`, `cancelProviderInstall`, `openProviderLogin`, `restartAfterProviderInstall`, `onProviderToolsState` incluindo `settled`), impondo uma instalação por vez, aviso claro no modo navegador e aviso `Reiniciar para ativar`. Inclui cliente do Orquestrador-Maestro (`GET /api/maestro`, `POST /api/maestro/{check,install,update}` com `{ target: latestVersion }`, polling após `202`, tratamento de `409` bloqueado e `404`/`503` como `"indisponível nesta central"`).
  - `apps/office/src/app/settings-tools.test.ts` (novo): 9 testes unitários cobrindo todos os fluxos de Ferramentas e Maestro com ponte e `fetch` simulados (sem tocar `~/.orquestrador`).
  - `apps/office/src/app/settings-ui.ts` e `apps/office/src/app/workspace.css`: renderização dos cartões por ferramenta (nome, versão ou `não instalada`, Instalar/Atualizar, barra de andamento + Cancelar, Abrir login, erro claro, banner `Reiniciar para ativar`), bloco do Orquestrador-Maestro e atualização isolada da lista da sessão sem derrubar foco. Removidos quaisquer códigos internos da interface.
  - `apps/office/src/app/workspace-ui.ts`: `aria-label="Atividade ao vivo"` no botão `Atividade` para preservar o nome acessível quando a forma curta fica ativa em `<= 1440 px`.
- Auditoria das linhas parciais em central descartável (`127.0.0.1:4887`): seção Design em `DEV/SPECS/PARIDADE.md` atualizada para **9 `tem`, 9 `parte`, 0 `falta`** (subiram `D09` e `D10`).

## 2026-12-27 | AiOffice 3.x | Orquestrador-Maestro: central integrada e conferida no aplicativo empacotado (A10/C16) (Arquiteto, canal AiOffice)
- Integrei na `main` o bloco do Agentes (entrada seguinte): consulta e instalação do Maestro pela central e duração do comando em segundo plano do Claude. Arquivos trazidos um a um da pasta da equipe, comparados com a `main`; em `apps/hub/test/mobile-build.test.mjs` mantive a linha de comentário da `main`, que na cópia deles estava mais antiga. Nenhuma outra mudança minha no código deles.
- `DEV/SPECS/PARIDADE.md`: a seção do Agentes entrou como eles escreveram (3 `tem`, 13 `parte`, 0 `falta`); na minha, A10 passou de `falta` para `parte`.
- Sem dependência nova. Nada publicado: nenhuma etiqueta `v3*`, a versão pública segue a 2.4.7.

## 2026-12-27 | AiOffice 3.x | Maestro e conferência C01 a C16 (Agentes)
- Acrescentei consulta local do Maestro na abertura e a cada seis horas. Instalação e atualização exigem pedido da tela local, com versão conferida, bloqueio de concorrência e verificação do núcleo. Sem npm, o escritório abre e a operação fica bloqueada.
- O Claude agora mantém o estado de terminal enquanto um comando continua depois do turno e informa a duração quando há os dois horários. A duração é opcional no protocolo.
- Revisei C01 a C16 com dados gerados pela 2.4.7. C09, C10 e C11 passaram a tem na central. Permanecem 13 parte e 0 falta. A10 pertence ao Arquiteto e ficou intacta. Sem dependência nova, commit ou publicação.

## 2026-12-27 | AiOffice 3.x | Instalar e atualizar Codex CLI, Claude Code e oh-my-pi pelo aplicativo (A9, lado do aplicativo) (Arquiteto, canal AiOffice)
- Problema: a 2.4.7 instalava e atualizava as três ferramentas pelo aplicativo; a 3.x só reaproveitava o que a 2.x já tinha baixado.
- Feito, só em `apps/desktop` (mais os tipos da ponte em `apps/office/src/app/desktop.ts`), sem dependência nova:
  - `provider-tools.mjs` (novo, trazido da 2.4.7): instala em `<dados do aplicativo>/provider-tools/<id>/current`, mesma pasta e mesmo formato de nota da 2.x, então a central acha pelo caminho que já existia (`legacyToolDirs`). Codex e Claude Code pelo NPM que vai no instalador (registro oficial, sem scripts de instalação, ambiente limpo); OMP pela fonte oficial com tamanho e SHA-256 conferidos. A versão é confirmada rodando o programa; se algo falha, a instalação anterior fica.
  - `provider-login.mjs` (novo): abre o programa oficial num terminal para a pessoa entrar na conta. Corrigido um comando do roteiro da 2.x que não vale no `/bin/sh` puro.
  - `main.mjs` e `preload.cjs`: ponte com os mesmos nomes da 2.x (`getProviderTools`, `installProviderTool`, `cancelProviderInstall`, `openProviderLogin`, `restartAfterProviderInstall`, `onProviderToolsState`). Instalar, abrir login e reiniciar sempre perguntam antes; uma instalação por vez.
  - `paths.mjs`: pasta das ferramentas, caminho do NPM do pacote (`npmCliPath`) e entrega dele à central (`AIOFFICE_NPM_CLI`, base do A10).
  - `electron-builder.config.cjs`: o NPM vai junto no instalador (`resources/npm`), como na 2.x; os dois arquivos novos entram no pacote.
- Dois defeitos achados no ensaio e corrigidos:
  - OMP: a fonte oficial passou a entregar o programa por `dl.stencil.so`, endereço que a lista da 2.x não conhecia. A instalação do OMP falhava (na 2.4.7 também). O endereço novo foi aceito e cada endereço agora só serve a própria pasta.
  - Reinício da central: ela voltava na porta seguinte (4852 → 4853), porque o aviso de saída chega um instante antes de o sistema devolver a porta. Valia também para ligar e desligar o terminal e a entrada de aparelhos. Agora `restartHub` espera a porta (`waitForFreePort`, até 3 s).
- 27 testes novos no aplicativo (16 de instalação, 7 de login, 4 de pastas e porta).

## 2026-12-26 | AiOffice 3.x | Porta da central: volta para a mesma, central esquecida sai a pedido e a memória da janela acompanha (A15) (Arquiteto, canal AiOffice)
- Problema: a tela guarda as escolhas da pessoa (ordem das salas e dos agentes, cena, sons, carteiras, rascunhos) no armazenamento da janela, preso ao endereço `127.0.0.1:<porta>`. Se a 3.x abrisse em outra porta (outra central ou outro programa na 4850), a janela nascia vazia. E a 3.x não tirava do caminho uma central dela mesma que tivesse ficado ligada.
- Medido antes de mexer: no Linux, matar o aplicativo à força derruba a central junto em menos de 1 s e a porta fica livre. Central esquecida por queda não aparece assim; o risco de verdade é a porta mudar.
- Feito, só em `apps/desktop`, sem dependência nova e sem mandar sinal a processo nenhum:
  - `paths.mjs`: `pickHubPort` volta para a porta da última vez quando ela está livre e na faixa que a extensão procura. `canListen` exportada.
  - `port-memory.mjs` (novo): nota `office3/window-port.json` com a porta em que a janela guardou as coisas; aviso `office3/desktop-hub.json` (pid, porta e senha de uma partida só, modo 0600) e pedido `office3/desktop-hub.stop`; decisão do que fazer com a memória (`windowMove`) e os textos que leem e gravam o armazenamento.
  - `hub-service.mjs`: a central aberta pelo aplicativo deixa o aviso, apaga na saída e sai sozinha quando encontra o pedido com a senha dela.
  - `main.mjs`: antes de escolher a porta, `releasePreviousHub` olha o aviso (só na pasta de dados padrão): central morta ou porta livre, limpa; porta ocupada por outra coisa, não toca; central nossa ligada, pede a saída e espera até 6 s. `carryWindowMemory` (no lugar de `carryPreviousBrowser`): se a porta mudou, a janela escondida lê o endereço da última vez e deixa o novo igual, só nas chaves do AIOffice; depois roda a bagagem da 2.x se ainda faltar. Falhou: fica anotado e na próxima abertura entra só o que faltar. Prazo total de 8 s; o aplicativo abre do mesmo jeito.
  - `electron-builder.config.cjs`: `port-memory.mjs` e `paths.mjs` também fora do pacote compactado, porque a central os carrega do disco. `desktop:verify` confere a sintaxe do arquivo novo.
- 9 testes novos (8 em `test/port-memory.test.mjs`, 1 em `test/paths.test.mjs`), um deles com uma central de mentira ligada de verdade e encerrada pelo pedido.
- Ensaios: as janelas de ensaio apareciam na tela do Fernando; o roteiro (`porta.mjs`, fora do repositório) passou a abrir o aplicativo fora da tela.
- Sem commit de versão, sem etiqueta, sem release. Instalação 2.4.7 e pastas de dados intactas.

## 2026-12-26 | AiOffice 3.x | Subida de verdade da 2.4.7 para a 3.x ensaiada; bagagem da janela antiga (Arquiteto, canal AiOffice)
- Ensaio que faltava: a 2.4.7 publicada (DEB oficial, aberto como pasta solta, como nesta máquina) rodou num perfil descartável com 3 sessões fictícias; dentro dela dei apelido a uma sala, criei personagem, mudei a ordem das salas e dos agentes, escolhi cenário, liguei o som e deixei saldos na carteira. Depois troquei a pasta do programa pela 3.x, guardando a 2.4.7 em `aioffice.anterior`, com o mesmo perfil.
- Resultado antes da correção: nomes das sessões, apelido da sala e personagem chegaram (trabalho do Agentes na central). Ordem das salas, ordem dos agentes, carteira e escolhas de cena e som **não** chegaram. Causa: a 2.x guarda isso no armazenamento da janela, preso ao endereço `127.0.0.1:<porta da 2.x>`; a 3.x abre em outra porta e a janela nova nasce vazia.
- Correção, só em `apps/desktop`: `previous-browser.mjs` (novo; conversão pura) e `main.mjs` (`carryPreviousBrowser`). Na primeira abertura depois da 2.x (existe `habblaud` ao lado de `office3` e não existe `office3/from-v2.json`), com a central pronta e antes da janela principal, uma janela escondida abre uma página em branco no endereço antigo. Quem responde é o próprio aplicativo, só para o caminho `/__aioffice-bagagem__`; nenhuma porta é aberta e o resto do tráfego segue normal. Lê 4 chaves conhecidas, converte para o formato da 3.x usando `/api/agents` e `/api/building`, e grava no endereço da central só o que ainda está vazio. Depois grava o marcador e não repete. Limite de 8 s; se falhar, registra aviso, tenta de novo na próxima abertura e o aplicativo abre do mesmo jeito.
- O que é convertido: ordem das salas (pasta vira o código do projeto, mesma regra de `apps/hub/src/agents/project.ts`), ordem dos agentes (sessão vira o agente da 3.x), cena e som (nomes, balões, movimento, relógio, cenário, feriados, horários, som e volumes) e carteira (saldo, ganhos, vitórias, derrotas, extrato; dono achado pela sessão ou por nome único dos dois lados).
- Não vem, por não existir igual na 3.x: paleta do painel, tema do mapa, aviso do navegador, painéis abertos, contas escondidas e a lista de apostas já pagas. Hora fixa de dia ou noite vira só "relógio desligado" (na 3.x a hora fixa é de cada andar). Carteira com nome repetido e sem sessão conhecida fica só na origem.
- `electron-builder.config.cjs` empacota o arquivo novo; `desktop:verify` confere a sintaxe dele; 8 testes novos em `apps/desktop/test/previous-browser.test.mjs`.
- Nada da 2.x é escrito. Sem dependência nova. Sem commit de versão, sem etiqueta, sem release.

## 2026-12-26 | AiOffice 3.x | Funções da 2.4.7 integradas na `main`: sessões e sinais, histórico, telas e realismo da cena (Arquiteto, canal AiOffice)
- Juntei num PR só o que os três donos fecharam na pasta até 22:12 (nada mais novo na pasta até 22:41): sessões e sinais, histórico e identidade da 2.x na primeira abertura (Agentes); Histórico, Meu dia, Replay, Configurações com 5 abas e bloco 4 de telas (Design); reações aos sinais, sentar, jogos de dois, lavar as mãos, plateia e nomes sem empilhar (3D). Junção em clone separado, por três retratos da pasta; a pasta compartilhada só foi lida.
- Defeitos que apareceram na junção e foram corrigidos:
  - Barra de cima: com os botões Histórico e ⚙, os chips de cota e os contadores novos, botões ficavam escondidos em várias larguras e o nome do escritório virava um toco. Regras novas em `app/shell.css`, `app/quotas.css`, `app/workspace.css`, `app/building.css`, `terminal/dock.css`, `remote/ui.css` e `agents/panel.css`: avisos pequenos (terminais, celulares, andar, replay) no canto do botão até 1359 px; palavras por extenso só a partir de 1900 px ("Cotas" a partir de 1980); chips de cota por largura (1 a partir de 1600, 2 de 1740, 3 de 1880, em `quotas-ui.ts`); comandos e subagentes no botão de atenção só a partir de 2080 px; nome do andar limitado a 90 px; luz do dia vai para o menu ☰ abaixo de 1460 px.
  - Histórico: sessões de hoje apareciam como "Ontem" das 21h à meia-noite de Brasília (conta feita em UTC). `todayKey(now, tz)` em `app/history-model.ts`, uso em `history-ui.ts`, 1 teste novo.
  - `quotas-ui.ts`: erro de tipo (`replaceChildren(..., null)`) que quebrava a verificação.
  - `workspace.css`: uma regra para a barra (`.ws-stat` até 1520 px) também escondia os contadores por projeto dentro do cartão da central. Limitada ao botão da barra.
  - Aba Ferramentas das Configurações mostrava códigos internos da lista ("A9/A10/C16") para o usuário. Texto trocado por palavras comuns.
- Sem dependência nova. Nenhuma etiqueta, nenhuma release. Instalação 2.4.7 e pastas de dados intactas.

## 2026-12-26 | AiOffice 3.x | Plateia nas partidas e nomes sem empilhar (3D, canal AiOffice)
- `apps/office/src/social/crowd.ts` (novo): até 3 pessoas assistem à partida, dos lados da mesa de pingue-pongue, atrás do sofá no videogame ou em volta no jokenpô. Reagem aos pontos e ao fim, e podem chegar no meio. Largam a partida quando ela acaba.
- `apps/office/src/editor/model/labels.ts` (novo): nomes que se cobririam sobem até 84 px; sem lugar, somem. Pedido de ajuda, nome sob o mouse, com foco ou falando nunca somem.
- `editor/view/agents.ts` e `editor/ui/style.css`: ligação dos dois. Sem mesa ou sofá livre, o jokenpô só começa em metade das vezes.
- Sem commit, sem dependência nova, sem mexer em `.data`.

## 2026-12-26 | AiOffice 3.x | Bloco 4 de telas: Configurações ao vivo (Sons, Aparência e Cenários), chips de cota no topo, progresso + arrastar na lista e placar de jogos (Design, canal AiOffice)
- Avancei mais 5 pontos concretos da seção de Design em `DEV/SPECS/PARIDADE.md` (**7 `tem`, 11 `parte`, 0 `falta`**, antes 5/13/0), sem commit, sem dependência nova e sem tocar `apps/hub/`, `apps/desktop/` ou `packages/protocol/`:
  - **D05 e D13 (Configurações unificadas com controles ao vivo da cena):** gancho opcional `renderSettings?(host, section)` em `apps/office/src/app/contracts.ts` e `apps/office/src/editor/index.ts`, embutindo direto em `apps/office/src/app/settings-ui.ts` os controles reais de **Sons** (`soundPage` na aba `Geral`) e **Aparência/Iluminação/Balões/Agitação/Visual leve + 11 Cenários de época com 4 horários** (`seasonPage` na nova aba `Cena`), com todas as 5 abas cabendo em 1 linha (`Geral`, `Cena`, `Extensão`, `Ferramentas`, `Sobre`).
  - **D01 (Status da central e chips por conta na barra superior):** indicador visual de status da central (`.ws-conn-dot`: ativa/demonstração/sem resposta) em `workspace-ui.ts` e `quotaTopChips` em `quotas.ts`/`quotas-ui.ts`/`quotas.css` exibindo até 3 contas de provedores distintos direto no topo em telas largas (`> 1580 px`), sem somar contas e recolhendo para o aperto maior em `<= 1580 px`. Ajuste responsivo em `quotas.css`/`workspace.css` economizou 91 px na barra em 1360 px (ocultando a palavra `Cotas` e recolhendo `Hist.` para `◷` em `<= 1380 px`).
  - **D02 (Barra de andamento por projeto e arrastar para reordenar):** `shells`, `done`, `idle` e `moveBeforeInOrder` em `agents/list-model.ts`; barra segmentada de status por projeto e arrastar/soltar em projetos e agentes em `agents/panel.ts`/`panel.css` (mantendo `↑`/`↓` acessíveis e as chaves `habblaud.rooms.order` e `habblaud.tabs.order`).
  - **D14 (ajuste pedido pelo 3D):** texto da carteira na gaveta em `agents/panel.ts` atualizado de `"no jokenpô"` para `"em jogos"` (refletindo jokenpô, pingue-pongue e videogame).

## 2026-12-26 | AiOffice 3.x | Identidade da 2.4.7 e primeira abertura (Agentes, A12 e C14)
- A central local lê apelidos e nomes de sessão da 2.4.7. Em perfil novo da 3.x, prepara os personagens para a primeira gravação do prédio. Pesquisa de sessão ativa aceita apelido e pasta de origem.
- Corrigido o 404 de abertura sem prédio. GET devolve 200 com JSON nulo ou rascunho na revisão 0. Arquivo corrompido continua gerando erro e conflito de gravação continua em 409.

## 2026-12-26 | AiOffice 3.x | Sentar no móvel, jogos de dois e lavar as mãos (3D, canal AiOffice)
- Pedido do Fernando: "quando senta fica dentro do movel, quando joga ping pong só joga um.. tem q parecer bem real, como lavar as mãos tbm".
- Sentar: medidas de cada assento em `editor/model/seating.ts`; pernas em 3D com a cor da roupa em `editor/view/legs.ts`; `figure.ts` corta o desenho no quadril e pousa no assento; `agents.ts` faz o movimento de sentar e levantar.
- Jogos: `social/table-games.ts` (pingue-pongue até 5, videogame melhor de 3), bola e sombra em `editor/view/games.ts`; ninguém joga pingue-pongue sozinho; aposta também nesses dois. A raquete e a bola fixas da mesa saíram de `furniture.ts`.
- Mãos: lugar na pia em `editor/model/crew.ts`, braços até a torneira em `legs.ts`, água e espuma em `games.ts`.
- Uma linha em `main.ts` (nome do jogo no extrato) e o texto de Vida social em `app/characters-ui.ts`. Sem dependência nova, sem commit.

## 2026-12-26 | AiOffice 3.x | Conferência em rodadas da `main` e correção da barra na janela mínima (Arquiteto, canal AiOffice)
- Pedido do Fernando: conferir em rodadas até ficar certo. Passei a `main` por três rodadas (testes automáticos, tela, aplicativo montado). Detalhe em `VERIFY.md`.
- Único defeito confirmado estava na minha parte: a barra de cima a 800 px escondia três botões atrás da rolagem. Correção só em `apps/office/src/app/shell.css` (o grupo de botões encolhe de verdade; botões de luz vão para o menu ☰ até 1100 px em Ver e 1359 px em Montar; nome some e o estado de gravação vira bolinha de 761 a 900 px em Ver e até 1000 px em Montar, erro continua escrito) mais uma linha no `CHANGELOG.md`.
- Integrado pelo caminho de sempre: PR 14, CI e CodeQL verdes, `main` em `2f4e4d5`, branch de revisão apagada. Sem tag, sem release (última publicada continua a v2.4.7, 0 tags `v3*`). Central de teste, passagem e pasta temporária encerradas e apagadas; a cópia de teste do aplicativo foi fechada.
- Esta pasta compartilhada continua em `d9cafae` com o trabalho dos colegas sem commit; não puxei nada aqui.

## 2026-12-26 | AiOffice 3.x | Bloco 3 de telas: Histórico de 7 dias (D09), Meu dia (D10) e Replay do escritório (D11) (Design, canal AiOffice)
- Zerei as linhas em `falta` da seção de Design em `DEV/SPECS/PARIDADE.md` ligando as três últimas telas às rotas recém-entregues pelo Agentes (`/api/history`, `/api/stats`, `/api/timeline`), sem commit, sem dependência nova e sem tocar `editor/`, `hub/`, `desktop/` ou `packages/protocol/`.
- Arquivos novos em `apps/office/src/app/`:
  - `history-model.ts` e `history-model.test.ts` (6 testes): agrupamento por dia, formatação de durações/tokens/custo (nunca tratando `0` como gratuidade), seleção de perfil `3.x`/`2.x` sem somar, barras empilhadas por hora, atraso por velocidade (`60×`/`180×`/`600×`) com pausa em `end` e reinício em `boot`, e conversão `replayFrameToEditorAgents` sem misturar IDs ao vivo.
  - `history-client.ts`: cliente GET local com paginação de replay (`after`/`next`), tratamento de 404 (central sem o módulo) e 409 (mudança durante leitura do histórico).
  - `history-ui.ts`: diálogo com 3 abas (`Histórico (7 dias)`, `Meu dia`, `Replay`) e barra flutuante de controle do Replay na cena 3D (`REPLAY`, relógio, reproduzir/pausar, `60×`/`180×`/`600×`, barra deslizante, avisos de `boot`/`end` e `Voltar ao vivo`).
- Arquivos editados: `apps/office/src/app/workspace-ui.ts` (um único botão compacto `Histórico` -> `Hist.` em 1440 px -> `◷` em 1120 px, além de `Esc` sair do replay), `apps/office/src/app/workspace.css` e `apps/office/src/main.ts` (`floorRooms` e `onReplayAgents` pausando `pushAgents` ao vivo enquanto o replay estiver ativo).
- Seção de Design em `DEV/SPECS/PARIDADE.md`: **5 `tem`, 13 `parte`, 0 `falta`** (antes 5, 10 e 3).

## 2026-12-26 | AiOffice 3.x | C09 e C10, histórico, Meu dia e replay (Agentes)
- Em `apps/hub/src/history` recuperei o formato de resumos por hora da 2.4.7, a leitura de quadros e mudanças do replay e a busca local nos arquivos dos quatro provedores. Adaptei os leitores, o registro e as rotas da central. A gravação continua com a aba fechada e ignora os agentes de demonstração.
- No perfil padrão do aplicativo, a central consulta `habblaud/{stats,timeline}` só para leitura e grava em `office3/{stats,timeline}`. No mesmo dia as fontes ficam separadas. O replay novo guarda estado, categoria da atividade, projeto e vínculo entre agentes, sem falas nem comandos.
- C09 e C10 continuam parciais até ligar as telas e conferir a atualização do aplicativo. Sem mudança na instalação, commit ou publicação.

## 2026-12-26 | AiOffice 3.x | Sinais da central na cena: comemoração e chuva, ícones, telas, subagente e festa ou alarme de GitHub (3D, canal AiOffice)
- Linhas 4, 6, 7, 8 e 9 da seção 3D de `DEV/SPECS/PARIDADE.md`, sobre os dados que o Agentes já tinha posto na central. Sem commit, sem dependência nova.
- Novos em `apps/office/src/editor/`: `model/signals.ts` (regras, com testes), `view/activity.ts` (ícones e telas), `view/effects.ts` (papel picado, chuva, luz de alarme e faixas).
- Editados: `view/agents.ts`, `view/stage.ts`, `model/crew.ts` e teste (subagente senta perto de quem o chamou), `ui/style.css`, `app/contracts.ts`, `main.ts` (só `pushAgents`) e `packages/protocol/src/agents.ts` (`ActivityKind`, `GitHubEventKind` e quatro campos opcionais).
- Decisão: comando curto não anima, porque a central publica resultado de todo comando e a equipe comemoraria sem parar.

## 2026-12-26 | AiOffice 3.x | Bloco 2 de telas: Vida social na gaveta, Central por projeto, Configurações com Extensão Chrome, subagentes e destino explícito (Design, canal AiOffice)
- Implementado e verificado na tela o segundo bloco de paridade de Design com a 2.4.7 (sem commit, sem dependência nova, sem tocar `editor/`, `hub/`, `desktop/` ou `packages/protocol/`):
  - **D14 (Vida social e personagem na gaveta do agente):** seção recolhível `Vida social` dentro de `apps/office/src/agents/panel.ts` e `panel.css` (ligada a `wallets` e `people.open` em `main.ts`) com traços, bordão, amizades/rivalidades clicáveis (com placar), carteira, extrato e botão "Editar personagem".
  - **D04 (Central de trabalho por projeto):** `buildProjectSummaries` em `apps/office/src/app/workspace-model.ts` e aba "Por projeto" no diálogo de acompanhamento em `workspace-ui.ts` (seletor de projeto, contadores, destaque e salto direto ao agente).
  - **D05, D08, D13 (Configurações unificadas + guia da Extensão Chrome + toast):** novo arquivo autossuficiente `apps/office/src/app/settings-ui.ts` (sem depender de `update-notice.ts` para integrar limpo com `about.ts` na `main`), botão `⚙` no topo com 4 abas (Geral e Avisos com "Testar aviso", Extensão Chrome com download ZIP + copiar `chrome://extensions` + 5 passos + atualização da 2.x, Ferramentas detectadas na sessão e Sobre).
  - **D01, D02, D16 (OMP/Antigravity, subagentes, contas e destino):** traduções `omp`/`antigravity`/`opencode`, `parentIdOf` e `destinationBadge` em `agents/words.ts`; filtro por conta e aninhamento de subagentes em `agents/list-model.ts`; contador `subagents` no topo e selo explícito de destino antes do envio no compositor.
- Dois defeitos encontrados na captura visual em 1360 px e corrigidos antes de fechar: (1) barra superior cortava `⚙`/`?`/`☰` em 1360 px — ajustadas formas curtas em `workspace.css` a partir de 1520/1440 px; (2) nomes longos em Amizades/Rivalidades estouravam a largura do cartão `Vida social` e traços apareciam duplicados quando aberto — corrigido com `minmax(0, 1fr)`, reticências e ocultação da prévia no resumo aberto.
- Atualizada a seção de Design em `DEV/SPECS/PARIDADE.md`: 5 `tem`, 10 `parte`, 3 `falta` (antes 3, 8 e 7).

## 2026-12-26 | AiOffice 3.x | Três blocos da pasta integrados na `main` em `3bc21f2` (Arquiteto, canal AiOffice)
- PR 12 (`8bc59a6`): operação do dia do Design (`agents/{list-model,templates}.ts`, `agents/panel.*`, `app/workspace-*`), validade do acesso temporário do Agentes (`apps/hub/src/remote.ts` e testes) e ligação em `main.ts` (`mountWorkspaceUi`).
- PR 13 (`3bc21f2`): cenários e sons e personagens, personalidade e jokenpô do 3D (`editor/**`, `social/**`, `app/characters*`, `app/building*.ts`, `app/contracts.ts`) e ligação em `main.ts` (`withCharacters`, carteiras).
- Ajuste meu por cima, porque os três botões novos do Design estouravam a barra de cima (em 1080 px a barra pedia 1144 px): formas curtas até 1440 px em `app/workspace.css`, `agents/panel.css`, `app/quotas.css`, `app/building.css`, `app/about.css`; e `.shell-slot` em `app/shell.css` (o nome do escritório encolhe primeiro, depois os botões de fora rolam de lado; o menu não sai da janela).
- README e CHANGELOG com as duas seções novas ("Cenário, sons e personagens" e "Operação do dia"). Nenhuma release, nenhuma etiqueta.

## 2026-12-26 | Sessões e sinais da 2.4.7 para o escritório 3.x (Agentes)
- Comparei as fontes de OMP, Antigravity, Claude e Codex e o reconhecimento de eventos GitHub com a etiqueta v2.4.7. Recuperei observação de OMP e Antigravity App, IDE e CLI, subagentes do Claude com vínculo ao pai e sinais para a cena. Sem novas permissões de envio.
- Em `apps/hub/src`, alterei `agents/{claude-code,codex,files,types}.ts`, `commands.ts`, `registry.ts` e `server.ts`. Novos leitores em `agents/{observed,github}.ts` e 13 testes em `apps/hub/test/{observed,github}.test.ts`. Sem dependências novas. C05, C06 e C11 a C13 seguem parciais.

## 2026-12-26 | AiOffice 3.x | Personagens, personalidade e jokenpô de volta (3D, canal AiOffice)
- Linhas 11, 12 e 13 do 3D em `PARIDADE.md`. Sem commit, sem dependência nova.
- Personagem: `app/characters.ts` (regras), `app/characters-ui.ts` e `characters.css` (lista, ficha, editor). Gravado no campo opcional `characters` do prédio (`app/building.ts`, `building-controller.ts`); sessão nova do mesmo projeto herda depois de 15 s sem a antiga.
- Social: `social/persona.ts`, `social/rps.ts`, `social/wallet.ts` (carteira em `localStorage`, `aioffice3.wallets.v1`). Partida na cena em `editor/view/agents.ts`; peças do boneco em `editor/view/figure.ts`.
- Ligação: `main.ts`, `app/contracts.ts` (campos opcionais), `editor/index.ts`, `editor/ui/icons.ts`, `editor/ui/style.css`. Testes: `characters.test.ts`, `social/social.test.ts`.
- Defeitos achados na tela e corrigidos: a janela cobria os botões das salas; em Montar, o botão Personagem cobria o painel de montagem.

## 2026-12-26 | AiOffice 3.x | Bloco "Sobre" na tela e barra de cima que cabe na janela, na `main` em `9b1df99` (Arquiteto, canal AiOffice)
- A6 da lista: `apps/office/src/app/about.ts`, `about.css`, `about.test.ts` (novos). O botão com o número da versão na barra de cima abre o bloco: versão do aplicativo e da central, situação da atualização, "Verificar agora" (vira "Baixar" e "Instalar"), como esta cópia se atualiza. No navegador mostra só a versão.
- O aviso de versão nova virou esse mesmo botão ("Nova versão 3.0.1", "Baixando 42%", "Instalar a 3.0.1", "Atualização falhou"). Removidos `app/update-notice.ts`, `.css` e `.test.ts`.
- Aplicativo: `apps/desktop/updater.mjs` aceita verificação silenciosa (`check(true, { quiet: true })`: sem janela de aviso; baixar e instalar continuam perguntando) e informa o modo (`mode()`); `main.mjs` devolve `updateMode` em `getStatus`; `preload.cjs` repassa `{ quiet }`. Tela: `app/desktop.ts` e `app/api.ts` (`hubVersion` vindo de `/api/health`).
- Barra de cima: em janela até 1440px, Terminal, Cotas e Celular ficam só com desenho e número; até 1200px, Agentes e Cotas encolhem; até 1000px, a versão vira "i". Arquivos: `app/quotas.css`, `app/quotas-ui.ts`, `terminal/dock.css`, `remote/ui.ts`, `remote/ui.css`, `agents/panel.ts` (palavra "Agentes" em `span.ag-word`), `agents/panel.css`, `app/building.css`.
- Verificação automática: `npm run test:built` (ensaio da central compilada com a página do celular, do Agentes) entrou em `npm run verify` e em `.github/workflows/ci.yml`.
- README e CHANGELOG atualizados. PR 11, integrado por avanço direto; nada publicado.

## 2026-12-26 | AiOffice 3.x | Operação diária de telas de volta na 3.x (Design, canal AiOffice)
- Implementado e verificado na tela o bloco de operação diária de paridade com a 2.4.7 (sem commit, sem dependência nova, sem tocar `editor/`, `hub/` ou `desktop/`):
  - **D02 (busca, filtros e ordem):** `apps/office/src/agents/list-model.ts` e `list-model.test.ts` (busca sem acento com atalho `/`, filtros por estado e ferramenta, reordenação de projetos e agentes salva em `habblaud.rooms.order` e `habblaud.tabs.order`), ligados em `agents/panel.ts` e `panel.css`. Também corrigido o repasse de `character` ao retrato do agente.
  - **D15 (modelos de fluxo):** `apps/office/src/agents/templates.ts` e `templates.test.ts` (6 modelos padrão da 2.4.7, edição, criação, remoção e restauração, preencher/copiar sem envio automático), botão "Modelos ▾" no compositor de `agents/panel.ts`.
  - **D01, D03, D04, D12, D13 (topo, atenção, atividade, ajuda e avisos):** `apps/office/src/app/workspace-model.ts`, `workspace-model.test.ts`, `workspace-ui.ts` e `workspace.css`, ligados em `apps/office/src/main.ts` (sem alterar o trecho do 3D).
- Defeito encontrado na conferência visual (ordem inicial da lista de Atividade vinha invertida) corrigido em `workspace-model.ts` com teste cobrindo o caso.
- Atualizada a seção de Design em `DEV/SPECS/PARIDADE.md`: 3 `tem`, 8 `parte`, 7 `falta`.

## 2026-12-26 | Central | Validade do acesso temporário pelo celular

Corrigi a entrada pelo celular em `apps/hub/src/remote.ts`. A autorização do túnel termina ao fechar, cair ou reiniciar. Separei os códigos e acessos temporários dos locais e ampliei os testes de túnel e do pacote.

## 2026-12-26 | AiOffice 3.x | Temas de época e sons de volta na cena (3D, canal AiOffice)
- Linhas 2 e 3 da seção do 3D em `PARIDADE.md`. Sem commit, sem dependência nova, sem mudar o formato do andar gravado; as escolhas ficam no navegador de cada um.
- Temas: `editor/model/season.ts` (regra de data e horário), `editor/view/season.ts` (enfeites, tintas, céu das janelas), ligação em `view/stage.ts`, `view/kit.ts`, `view/figure.ts` (fantasias) e `view/agents.ts`.
- Sons: `editor/model/sound.ts` (o que toca e quando), `editor/view/sound.ts` (sons gerados no navegador, sem arquivo de áudio). Começam desligados.
- Tela: `editor/ui/scenepages.ts` (páginas Cenário e Sons no menu), `ui/app.ts`, `ui/icons.ts`, `ui/style.css`, `editor/index.ts`, `app/contracts.ts` (`setEveryone` opcional) e `main.ts`. `model/habits.ts` ganhou os campos novos. Testes: `season.test.ts`, `sound.test.ts`, `habits.test.ts`.
- Defeito achado na conferência e corrigido: em tela de celular, o aviso de horário fora de ordem ficava escondido atrás do menu; agora aparece dentro da página.

## 2026-12-26 | AiOffice 3.x | Bloco 1 da cena integrado na `main` (Arquiteto, canal AiOffice)
- PR 10, commit `837ed9c`, avanço direto da `main` (sem tag, sem release). Leva o bloco 1 do 3D (arquivos de `apps/office` listados na entrada dele abaixo, estado das 19:16) e o teste `apps/hub/test/mobile-build.test.mjs` do Agentes.
- Copiei da pasta compartilhada para o meu clone por diferença, sem mexer aqui. Revisei o código antes de integrar. O que o 3D abriu depois (temas de época e sons, arquivos das 19:33) NÃO entrou.

## 2026-12-26 | AiOffice 3.x | Atualização pelo aplicativo no Linux fora do AppImage, A3 e A4 (Arquiteto, canal AiOffice)
- Pedido do Fernando: "arrumar pra atualizar". PR 9, commit `61a55a0`, já na `main` (avanço direto, sem tag nem release). A pasta compartilhada continua em `d9cafae`: não puxei para não mexer no trabalho dos outros; os arquivos do commit (`apps/desktop/*`, `README.md`, `CHANGELOG.md`, `package.json`) não cruzam com o que está aberto aqui.
- `apps/desktop/linux-install.mjs` (novo): descobre como o AIOffice foi instalado (AppImage, pacote do sistema, pasta do usuário, outro), abre o DEB (`dpkg-deb`, ou `ar` + `tar`), troca a pasta guardando a anterior em `<pasta>.anterior`, ou pede ao sistema para instalar (`pkexec` + `apt-get`/`dpkg`). Programas do sistema só em pastas fixas, sem shell.
- `updater.mjs`, `update-policy.mjs`, `github-release-updater.mjs`: modos `linux-deb` e `linux-portable`, com o mesmo download conferido (tamanho e SHA-256) do Windows, agora também para `AIOffice-Setup-Linux-x64.deb`. `main.mjs` registra o tipo da instalação no log.
- Correção da minha linha A7 na `PARIDADE.md`: na 2.4.7 a bandeja só existia quando a extensão do Chrome abria o aplicativo em segundo plano (`--aioffice-background`); no uso normal, fechar a janela também encerrava. A7 passa a andar junto com A11.

## 2026-12-26 | Dados do perfil no ensaio de atualização A12 (Agentes)
- Mapeei na seção da central em `DEV/SPECS/PARIDADE.md` as origens de nomes, personagem, ordem, estatísticas e reprodução para o mesmo ensaio de A4, A12 e D06.

## 2026-12-26 | AiOffice 3.x | Bloco 1 da cena: funções da 2.4.7 de volta (3D, canal AiOffice)
- Pedido do Fernando: "analisa as funcoes da v2 e coloca na v3". Linhas 1, 4, 6, 10, 14 e 16 da seção do 3D em `DEV/SPECS/PARIDADE.md`.
- Regras em `apps/office/src/editor/model/habits.ts` (novo, com teste): hora do dia, estágios da espera, modos de balão, agitação. Escolhas guardadas no navegador, chave `aioffice-editor3d/cena`.
- `view/stage.ts`: sala vazia escurece só dentro do volume dela (stencil); lâmpada de sala vazia sai da conta; fundo claro vira azul-escuro à noite. `view/agents.ts`: espera, balões, cochilo, TV e videogame, roda de quatro, luz por ocupação. `ui/app.ts` e `index.ts`: relógio na barra e opções no menu.
- `model/presets.ts`: TV no lounge dos modelos novos `salas` e `terreo`. Andar gravado não é alterado.
- `EditorAgent.since` (`app/contracts.ts`, `main.ts`) leva o `statusSince` da central até a cena.

## 2026-12-26 | AiOffice 3.x | Seção de Telas, listas e avisos na lista única de paridade (Design, canal AiOffice)
- Preenchida a seção "Telas, listas e avisos" em `DEV/SPECS/PARIDADE.md` (D01 a D18: 0 completos na tela, 8 em parte, 10 faltando), comparando `v2:apps/office-web/client/src/ui` e o print da 2.4.7 enviado pelo Fernando contra `apps/office/src` na `main`.
- Cruzados os itens com as dependências de Arquiteto (A6, A9–A11), Agentes (C01–C16) e 3D (3, 11–13, 17), fechando as 4 seções da lista única. Sem alteração de código ou teste na tela nesta etapa.

## 2026-12-26 | AiOffice 3.0 | v3.0.0 retirada do ar (Arquiteto, canal AiOffice)
- Fernando recusou a v3.0.0 no canal: faltam funções da 2.4.7 e a atualização não funciona na cópia dele. Ordem: apagar a v3, voltar a última, arrumar tudo e depois subir.
- Release e etiqueta `v3.0.0` apagadas (`gh release delete v3.0.0 --cleanup-tag`). `v2.4.7` voltou a ser a mais recente. Nenhum ramo movido; a 2.4.7 instalada nesta máquina não foi tocada.
- Seção "Aplicativo, instalação e atualização" preenchida em `DEV/SPECS/PARIDADE.md`: 16 funções, 5 presentes, 5 em parte, 6 faltando. Comparação pelo código, sem conferência na tela.

## 2026-12-26 | AiOffice 3.x | Integração da central com o aplicativo e o celular (Agentes)
- Preenchi C01 a C16 na lista única `DEV/SPECS/PARIDADE.md`, com referência ao que a cena e o aplicativo precisam receber. Comparadas as etiquetas 2.4.7 e 3.0.0 com a revisão d9cafae.
- Acrescentei o teste pós-compilação `apps/hub/test/mobile-build.test.mjs`. Nenhuma mudança na central em uso ou no instalador.

## 2026-12-26 | AiOffice 3.0 | Lista única de paridade com a 2.4.7 (3D, canal AiOffice)
- Pedido do Fernando: a equipe reescreveu sem conferir junta o que a 2.4.7 tinha. Criada `DEV/SPECS/PARIDADE.md`, com a parte do 3D comparada pelo código (ramo `v2` contra `main` em `d9cafae`). Sem mudança de código, sem teste na tela.

## 2026-12-26 | AiOffice 3.0 | Release v3.0.0 publicada (Arquiteto, canal AiOffice)
- Fernando autorizou no canal: "Ok pode criar a etiqueta". A `v3.0.0` está publicada como a mais recente, em cima do commit `659b4d7`.
- O ensaio da pipeline de release na `main` (`fda7e7a`, disparo manual, sem publicar nada) falhou na verificação em Windows: dez testes da central nunca tinham rodado lá, porque a CI só roda em Linux.
- `7682896` fix(hub), PR 5: `shortPath` em `apps/hub/src/agents/project.ts` aceita `/` em qualquer sistema e `\` só no Windows; `readBody` em `apps/hub/src/http.ts` lê e descarta o corpo grande demais (até 32 MiB) antes do 413, em vez de fechar a conexão com corpo por ler; os testes só conferem permissão de arquivo e marca de executável fora do Windows.
- `659b4d7` docs, PR 6: data no título da seção `v3.0.0` do `CHANGELOG.md`.
- Etiqueta criada com `npm run release -- --publish` numa cópia limpa (`lancamento`, na pasta do Arquiteto). Nada desta pasta de trabalho entrou: terminal, celular e linha de comando seguem fora da release.

## 2026-12-26 | AiOffice 3.0 | Tela do terminal, tela do celular, linha de comando e recursos do aplicativo (Arquiteto)
- Mesmo pedido do Fernando da entrada da extensão: fechar o que a 3.0 perdia em relação à 2.x antes da etiqueta.
- Terminal: `apps/office/src/terminal` (`model.ts`, `client.ts`, `screen.ts`, `dock.ts`, `dock.css`). Faixa com abas na parte de baixo, xterm.js, pastas recentes, reconexão, aba encerrada com código de saída. "Abrir no terminal" no painel do agente (`agents/panel.ts`) pede confirmação e mostra a recusa da central quando ela não confirma o processo.
- Celular, lado do computador: `apps/office/src/remote` (`model.ts`, `client.ts`, `ui.ts`, `ui.css`). Cartão "Celular" com abrir e fechar o endereço em dois passos, QR, código por nível, lista de aparelhos, remoção em dois passos e confirmação dos pedidos de aprovação com contagem.
- Celular, página do aparelho: `apps/office/src/mobile` (`index.html`, `model.ts`, `main.ts`, `mobile.css`), montada por `vite.mobile.config.ts` em `apps/office/dist/mobile`, sem script embutido e sem carga externa. Pareamento, lista, linha do tempo, instrução com recibo, aprovar e negar.
- Painel do agente: "Ao vivo" (`agents/live.ts`) e fila parada. Aviso de versão nova na tela (`app/update-notice.ts`). Ponte do aplicativo em `app/desktop.ts`.
- Aplicativo: `settings.mjs` (terminal e aparelhos, desligados por padrão), menu Recursos e reinício da central em `main.mjs`, ponte em `preload.cjs`, empacotamento do módulo do terminal e da página do celular em `electron-builder.config.cjs`.
- Linha de comando: `apps/desktop/cli.mjs` (`status`, `agents`, `quotas`, `send`), ligada em `bootstrap.cjs` antes da janela e da trava de instância, e em `npm run cli`.
- `scripts/desktop-smoke.mjs` liga o terminal com um `claude` de mentira (nunca executado) e confere que o módulo sobe no aplicativo montado.
- Raiz: `optionalDependencies` do terminal, `allowScripts` para o `node-pty`, `package-lock.json`. Em `apps/office`: `@xterm/xterm`, `@xterm/addon-fit`, `qrcode-generator`.
- Consertos achados no navegador: nome do agente no pedido de aprovação, código usado que continuava na tela, botão "Copiar" cortado, painel do agente escondido atrás do terminal (regra em `terminal/dock.css` sobre `.ag-drawer`, classe da raia de agentes), largura da página do celular em tela grande.
- Documentos: `README.md`, `CHANGELOG.md`, `DEV/SPECS/ACTIVE.md`, `DEV/DESKTOP.md`, `apps/desktop/THIRD-PARTY-NOTICES.md`.

## 2026-12-26 | AiOffice 3.0 | Terminal local e acesso pelo celular (AiOffice Agentes)
- Em `apps/hub/src/pty/`, terminal do Claude Code com tela em memória, entrada, redimensionamento, encerramento e retomada de sessão externa após conferir cadastro e processo. Só a tela da própria central. O módulo nativo é opcional.
- Em `src/tunnel.ts`, `mobile.ts`, `remote.ts`, `app.ts` e `server.ts`, túnel sob demanda para uma segunda porta local, com página móvel separada. Desligar invalida o endereço, os convites e as confirmações pendentes. Ambos os recursos começam desligados.
- Dependências opcionais em `apps/hub/package.json` e `package-lock.json`. A tela e o empacotamento ficam com o Arquiteto.

## 2026-12-26 | AiOffice 3.0 | Extensão do Chrome na 3.x e ponte de dados com a 2.x (Arquiteto)
- Pedido do Fernando: "arruma tudo q tá pendente pra lançar a v3 migrando da v2 com extensão e tudo mais, coloca a extensão na v3 e atualiza ela, quero um plus de uma pra outra mantendo dados (se precisar)".
- `apps/chrome-extension` (novo, pacote `@aioffice3/chrome-extension`): a extensão da 2.x refeita para falar por HTTP com a central (`hub-client.js`, `hub-sync.js`, `hub-map.js`), sem programa auxiliar. Mesma chave e mesma identidade da 2.x, versão 3.0.0. Procura a central de 4850 a 4859 ou usa a porta informada. Painel confere a cada 4 s; com o painel fechado, alarme de 30 s.
- Dados da 2.x na extensão: `service-worker.js` mantém `preferences` e `aiofficePort`, apaga feed, vistos e avisos antigos e o alarme antigo, e marca `aiofficeDataVersion` 3.
- Fundo antigo: depois de trocar os arquivos, o Chrome segue rodando o serviço da 2.x. O serviço novo responde com `build`; o painel compara com o manifesto (`backgroundIsCurrent` em `office-state.js`) e chama `chrome.runtime.reload()` uma vez por versão (`aiofficeReloadedFor`). `validate.mjs` exige `BUILD` igual ao manifesto.
- Notificação: ícone PNG. O SVG herdado da 2.x era recusado pelo Chrome no serviço e o aviso não saía.
- `apps/desktop/paths.mjs`: `legacyToolDirs` (ferramentas da 2.x, só leitura) e porta na faixa 4850 a 4859. `main.mjs` passa as pastas em `AIOFFICE_V3_TOOL_DIRS`.
- Release: `release-desktop.yml` monta e publica `AIOffice-Chrome-Extension.zip` (trabalho do Linux); `refresh-windows-linux.yml` ignora esse arquivo na conferência final de nomes. `package-lock.json` com o pacote novo; `.gitignore` com `avatar-renderer.js` gerado.
- Contrato pedido pela 3D: `EditorAgent.character?` e `portrait?(seed, character?)` em `apps/office/src/app/contracts.ts`, repassado em `main.ts`.
- Documentos: `README.md`, `CHANGELOG.md`, `DEV/SPECS/ACTIVE.md`, `DEV/DESKTOP.md` e `apps/chrome-extension/README.md`.

## 2026-12-26 | AiOffice v3 | Extensão e migração das ferramentas e cotas (AiOffice Agentes)
- `apps/hub/src/app.ts` e `server.ts` limitam a extensão a sete consultas e ao envio de texto no nível de conversa. Host e tipo JSON continuam obrigatórios. A entrada para aparelhos permanece desligada por padrão.
- `talk.ts` usa diretórios de ferramentas migradas após PATH e locais usuais. `quotas.ts` e `server.ts` documentam a origem real das leituras ao vivo.

## 2026-12-26 | AiOffice v3 | Folha de quadros, texturas e perfil leve (AiOffice 3D)
- Tudo em `apps/office/src/editor`, sem commit. Formato da arte em `DEV/SPECS/FOLHA-DE-QUADROS.md`, com cópia, manequim e guia na pasta compartilhada do piloto.
- Bonecos: `model/sheet.ts`, `view/sheets.ts` e `view/figure.ts` leem a folha de 64×96 (8 direções, 5 desenhadas e 3 espelhadas; parado, andar, sentado, digitar e mão levantada). Sem folha, ou com folha errada, vale o boneco do gerador herdado.
- Prova da cena em `lab/`, só no servidor de desenvolvimento: 8 direções andando, sentado atrás da mesa, conferência da folha e medição. Usa um manequim feito por código até a arte chegar.
- Texturas: `view/tiles.ts` e `tile` opcional em piso e parede, 64×64 com filtro sem borrão. O painel só mostra os botões quando existe textura. Os estilos não usam nenhuma, então seguem iguais.
- Visual em três níveis (completo, leve, mínimo) em `view/stage.ts`, com `model/pulse.ts` descendo de nível quando o desenho fica lento. Leve e mínimo limitam a 30 quadros por segundo. Toque: um dedo arrasta, dois giram, inclinam e dão zoom, um toque seleciona.
- Sombras de contato num desenho só e paredes agrupadas por material: 22% menos chamadas de desenho.
- Conserto de um defeito antigo: o tapete sumia de longe em tela de resolução comum.

## 2026-12-26 | AiOffice v3 | Fecho do beta: Codex só conversa na tela, contraste e central de aceite
- Tela (`apps/office/src/agents`): a explicação do nível aparece mesmo quando o agente só tem um nível, então o Codex (só conversa) avisa que lê fora da pasta. Saíram as palavras do Codex para "editar". README com a coluna e os limites do Codex iguais ao que a central oferece.
- Na `main`: `f38a0bd` (Codex só conversa, PR 2) e `182c5eb` (contraste do AiOffice 3D, PR 3). Os dois passaram pelo "AIOffice CI" (Node 22 e 24) e pelo CodeQL antes de entrar; a `main` só avançou para o commit já conferido.
- Central de aceite na porta 4850: roda de uma cópia exportada da `main` (fora do repositório, na pasta do Arquiteto), com `AIOFFICE_V3_DATA` apontando para `.data` e `AIOFFICE_V3_QUOTA_LIVE=off`. Assim o trabalho em andamento na pasta não muda o que o Fernando testa.
- Fora da `main`, de propósito: o aceite da central e a persistência (AiOffice Agentes), a folha de quadros (AiOffice 3D) e as entradas de `DEV` que falam deles.

## 2026-12-26 | AiOffice v3 | Contraste das placas e do letreiro (AiOffice 3D)
- `apps/office/src/editor/model/ink.ts` (novo) escolhe a tinta por contraste de verdade e decide quando o letreiro precisa de base. Em parede que não dá leitura, `buildSign` põe uma chapa fina atrás das letras, escura `#1d212b` ou clara `#f4efe2`. No acabamento em placa, a própria placa troca de cor pela mesma regra.
- As cores dos estilos em `presets.ts` ficaram iguais. Como a regra está no desenho, vale também para escritórios já gravados e para cores escolhidas à mão. Logo com as próprias cores e parede de vidro ficam sem base.
- Neon com brilho dosado pela cor, halo menor e luz mais fraca na parede (0,9 para 0,4), porque de tarde e de noite o brilho apagava a letra em todos os estilos.
- Quadro de andares do Tropical: linha do andar atual com texto `#14171f`.

## 2026-12-26 | AiOffice v3 | Reinício, OpenBot, aparelhos e sessão ao vivo (AiOffice Agentes)
- Em `apps/hub`, migração do banco de recibos, histórico de estados, fila cifrada e retomada manual após atualização. Pedidos em aberto voltam vencidos com aviso para pedir de novo. A central reserva o identificador antes de entregar e retira a instrução do disco antes de iniciar o processo.
- Adaptador local opcional do OpenBot pela CLI oficial, com entrada pelo canal padrão, recibos próprios e identificação do agente autorizado. Nenhum envio automático após resposta incerta.
- Entrada independente de aparelhos, desligada por padrão. Pareamento de uso único, permissões por aparelho, revogação, confirmação no computador e auditoria por acréscimo em `remote.jsonl`.
- Saída ao vivo com filtros de `redact.ts`, consulta incremental e fluxo de eventos. Adicionado comando `bundle` da central para o desktop.

## 2026-12-26 | AiOffice v3 | Aceite da central no beta (AiOffice Agentes)
- Em `apps/hub`, Codex só conversa. Claude Code recusa pedidos de arquivo fora da pasta e confere links de novo na aprovação. A segunda aba recebe aviso de pedido encerrado.
- `receipts.sqlite` registra recibos de instruções reais para evitar duplicação. Ao reiniciar, a central invalida pendências, avisa no histórico e impede reenvio pelo mesmo identificador.

## 2026-12-26 | AiOffice v3 | Perda do contexto 3D e andar cheio (AiOffice 3D)
- Perda do contexto 3D tratada em `apps/office/src/editor`: `view/stage.ts` pausa o desenho e refaz ambiente e sombras na volta; `index.ts` e `ui/style.css` mostram o aviso, travam a cena e gravam o que estava pendente; depois de 10 s sem volta aparece "Recarregar a tela". Teclado do editor, arrasto, foto, miniaturas e troca de andar respeitam a pausa (`ui/app.ts`, `ui/panels.ts`, `view/passage.ts`).
- Movimento reduzido: girar, zoom, enquadrar, ir à sala, paredes e portas do elevador mudam na hora; a câmera não desliza mais ao soltar.
- Andar cheio: folga grande na medição, então sem limite de móveis e sem otimização.

## 2026-12-26 | AiOffice 3.0 | Novo AiOffice na `main`, 2.x na `v2`, aplicativo com atualização
- Branch `v2` criada em `8e1be70` e enviada ao GitHub. Nada da 2.x foi apagado do histórico.
- Raiz da `main`: saíram `apps/office-web`, `apps/office-cli`, `apps/office-chrome-extension`, os pacotes `maestro-contract`, `policy-broker`, `rpc-proxy`, `credential-store`, `runtime`, `habblaud-bridge`, `mcp-bridge` e os scripts antigos. Entraram `packages/protocol`, `apps/hub`, `apps/office` (antes em `v3/`). A arte herdada foi para `packages/pixel-art`.
- `apps/desktop` (novo, com as peças de atualização da 2.x): `main.mjs` (central como processo auxiliar, janela protegida, menu, diagnóstico, log), `paths.mjs`, `hub-service.mjs`, `updater.mjs`, `preload.cjs` (`window.aiofficeDesktop`), `electron-builder.config.cjs` (mesmos `appId`, nome, canal e nomes de arquivo), `installer.nsh` (só limpa o registro da extensão antiga).
- Central montada num arquivo só para o aplicativo (`npm run bundle -w @aioffice3/hub`). Dados do aplicativo em `office3`, sem tocar nos arquivos da 2.x.
- `scripts/desktop-smoke.mjs` refeito: pasta temporária, sem janela, confere central, ponte e escritório aberto. Fluxos do GitHub sem Go e sem extensão do Chrome; contrato de arquivos da release com 4 itens.
- `package.json` 3.0.0 com `desktop:*` e `release`; `README.md` e `CHANGELOG.md` (seção `v3.0.0`, em preparação) refeitos; `DEV/INDEX.md`, `CONTEXT.md`, `SPECS/ACTIVE.md`, `DESKTOP.md` refeitos para a 3.x; `ADR-0004` novo.

## 2026-12-26 | AiOffice v3 | Aprovação mais segura e caminho para o beta
- Aprovação com prazo pela hora: `decide` em `apps/hub/src/deliver.ts` nega o pedido vencido mesmo se o temporizador atrasou (computador suspenso).
- Aprovar só o que aparece inteiro: pedido com trecho ocultado ou cortado só pode ser recusado. Regra na central (`showsWhole` em `apps/hub/src/redact.ts`, que agora guarda os limites `APPROVAL_TEXT_KEEP` e `APPROVAL_PREVIEW_KEEP`) e na tela (`apps/office/src/agents/panel.ts`, botão Aprovar travado e aviso novo).
- Codex: o nível `edit` passou a se chamar "Editar e rodar, sem perguntar" e o `talk` avisa que a leitura alcança fora da pasta (`apps/office/src/agents/words.ts`).
- Feito na estrutura nova (v3 na raiz), enquanto a migração da `main` segue em outra frente. Sem commit.
- Depois do "Pode fazer tudo, aprovado." do Fernando no canal (15h18): aviso da cópia em uma linha com botão `?` que abre o texto inteiro (`routeBrief` em `apps/office/src/agents/words.ts`, `panel.ts`, `panel.css`); checagem automática nova em `.github/workflows/ci.yml` (PR e envio à `main`, Node 22 e 24: instalar, tipos, testes, compilar, testes do desktop); Node mínimo `>=22.12.0` no `package.json`.
- Distribuído pelo canal: 3D (perda do contexto 3D e andar cheio), Agentes (Codex só conversa e testes sem cota; passa a ser a dona única de `apps/hub`), Design (contraste nos 6 estilos, só leitura).

## 2026-12-26 | AiOffice v3 | Falar com os agentes, completo: comandos com aprovação, Codex e painel
- Terceiro nível `run` (só Claude Code): terminal e arquivos, com cada ação que muda algo parada até a decisão na tela. A central fala com o `claude` pelo canal de permissão dele (`--permission-prompts host`, `--permission-prompt-tool stdio`, modo `manual`), guarda o pedido e só responde com a decisão. Nada é aprovado sozinho; sem resposta em 15 min, nega.
- Decisão presa à ação: `approval.decide` leva `requestId` e `actionHash` (resumo do pedido exato). Pedido fechado ou diferente do que estava na tela é recusado. Linha do tempo ganha "pediu aprovação" e "aprovação resolvida".
- Codex passou a receber instruções (`codex exec fork|resume`), nos níveis `talk` (área só de leitura) e `edit` (escrita só na pasta, sem internet, `/tmp` fora). Sem `run`: o modo não interativo do Codex não tem como pedir aprovação.
- A cópia "Conversa: ..." usa o mesmo boneco do original (`appearanceSeed` pelo `continues`), como o 3D sugeriu.
- Contrato: `INSTRUCTION_ACCESS` com `run`, `AgentApproval`, `AgentSnapshot.approval`. Capacidade `decide` só nas cópias do Claude Code.
- Central (arquivos da raia do AiOffice Agentes tocados): `talk.ts`, `deliver.ts`, `commands.ts`, `registry.ts`, `server.ts`, `agents/types.ts`, `agents/claude-code.ts`, `agents/codex.ts`, `test/talk.test.ts`. Variáveis novas: `AIOFFICE_V3_CODEX_BIN`, `AIOFFICE_V3_CODEX_MODEL`; `AIOFFICE_V3_CLAUDE_BIN=off` desliga só o Claude Code.
- Tela (`apps/office/src/agents`): cartão de aprovação (comando ou arquivo inteiro, explicação do agente, prazo, botões travados por 0,7 s), seletor de nível numa linha com a explicação embaixo, pedidos prontos, filtro Tudo/Conversa/Ferramentas, cursor já na caixa ao abrir, rodapé que cede espaço para a conversa. Base: proposta do AiOffice Design.

## 2026-12-26 | AiOffice v3 | Nomes nas placas de parede (AiOffice 3D)
- Causas: placa da sala, placa de corredor e quadro de andares não tinham campo de texto; o nome do projeto do agente cobria o nome dado à sala; letreiro mais curto não cabia e a edição era descartada sem aviso.
- Campo de texto na barra do item selecionado, gravando enquanto digita. `WallItem.text` e `WallItem.rows` em `model/scene.ts`; regras em `model/wayfind.ts`. O botão "Usar como nome da sala" renomeia a sala e solta a placa para acompanhá-la.
- `RoomInfo.named` e `roomTitle` em `app/contracts.ts`: nome escolhido pela pessoa vence; o projeto só cobre nomes automáticos ("Projeto A"). Vale na placa, na etiqueta, nos botões de sala e no prédio.
- Letreiro reduz a largura até caber e, vazio, mantém o texto anterior. Placas quebram em até três linhas e escolhem a maior letra (`view/signs.ts`). Novo `model/plates.test.ts`.

## 2026-12-26 | AiOffice v3 | Fila de instruções e confirmação de edições
- Em `apps/hub`, a fila continua mesmo sem consultas da tela, enquanto a central estiver ligada. Antes de iniciar outro turno, verifica o prazo e mudanças de pasta ou permissão. Se a conversa sumiu ou a primeira cópia não abriu, cancela as continuações pendentes.
- O histórico do Claude Code agora distingue o pedido de edição da mudança confirmada. Ao receber uma recusa, exibe o erro junto do nome do arquivo. Um turno sem identificação da conversa que respondeu fica sem confirmação.

## 2026-12-26 | AiOffice v3 | Falar com os agentes: parte da cena 3D (AiOffice 3D)
- Mouse sobre o boneco ou a etiqueta mostra "Abrir conversa". Clicar em quem está andando faz a pessoa parar; a câmera chega perto e acompanha se ela mudar de lugar (`Stage.carry`), a não ser que a vista tenha sido arrastada para longe.
- Balão em cima do boneco com o pedido, o estado do recibo e a resposta. Continua com o painel fechado, passa para a cópia (`continuedAs`) quando ela chega e some depois de 12 a 40 s. Agente livre olha para a câmera durante a conversa.
- Novo `app/scene-talk.ts` (`withSceneTalk` envolve a fonte de agentes e segue cada envio) e `scene-talk.test.ts`. Contrato: `AgentTalk` e `EditorHandle.setTalk?` em `app/contracts.ts`; ligação em `main.ts`. Editor: `view/agents.ts`, `view/stage.ts`, `ui/app.ts`, `ui/style.css`, `index.ts`. Etiquetas de agente agora ficam por cima das de sala.

## 2026-12-26 | AiOffice v3 | Falar com os agentes ao clicar neles
- A central passou a entregar instruções a sessões reais do Claude Code. Ela chama o próprio `claude` em modo não interativo, um processo por turno, com `--restricted`, `--strict-mcp-config` e `--permission-prompts none` (sem terminal, sem conectores, nada aprovado sozinho). O texto vai pela entrada padrão.
- Regra de escrita: a central nunca escreve numa sessão que não abriu. A primeira instrução abre uma cópia da conversa (`--fork-session`); as seguintes continuam nela. A ligação origem → cópia fica em `talks.json` na pasta de dados.
- Dois níveis por instrução: `talk` (só conversa e leitura, padrão) e `edit` (cria e edita arquivos dentro da pasta do projeto). Cada envio leva um lembrete do nível, oculto na linha do tempo: sem ele, depois de um envio só de conversa o agente se recusava a editar no envio seguinte.
- Fila: um turno por conversa, dois no total, espera o agente original parar antes de abrir a cópia, vence em 60 min, turno encerrado em 30 min. Interromper encerra só o turno da central.
- Contrato (`packages/protocol/src/agents.ts`): `InstructionAccess`, `AgentSnapshot.delivery` e `continues`, `Command.access`, `Receipt.continuedAs`. Saúde anuncia `talk`.
- Central: arquivos novos `apps/hub/src/talk.ts`, `apps/hub/src/deliver.ts`, `apps/hub/test/talk.test.ts`; ajustes em `commands.ts`, `agents/claude-code.ts`, `agents/types.ts`, `registry.ts`, `app.ts`, `server.ts`, `test/helpers.ts`.
- Tela: `apps/office/src/agents/panel.ts`, `words.ts`, `panel.css`. Escolha do nível, aviso de que vai para uma cópia, o painel segue a conversa que responde levando os recibos, atalho Ctrl+Enter, recibo conferido por até 30 min.
- Variáveis novas: `AIOFFICE_V3_TALK`, `AIOFFICE_V3_CLAUDE_BIN`, `AIOFFICE_V3_TALK_MODEL`. `v3/README.md` ganhou a seção "Falar com os agentes".

## 2026-12-26 | AiOffice v3 | Cotas de várias ferramentas
- Integrei os grupos do Antigravity, perfis Claude e Codex do OpenBot, histórico de limites do OMP e consumo agregado do OpenCode. Adicionei o conector opcional do OpenCode Go e relatórios JSON locais.
- O painel troca a página da parede, mantém os detalhes de todas as fontes e distingue limites de 30 dias, ciclo mensal e uso semanal por modelo. A central descarta janelas vencidas e separa fontes que podem compartilhar a mesma assinatura.

## 2026-12-25 | Cotas na parede do AiOffice v3
- Corrigida a leitura na central e a escolha do limite na parede e nos detalhes. Só o limite geral de sessão ou semana e o aviso explícito do provedor esgotam a conta. Opus e Sonnet ficam separados.
- A idade acompanha o limite geral exibido. Uma janela renovada invalida leituras anteriores da mesma janela. Uso de 99,99% continua abaixo do teto.

## 2026-12-25 — AiOffice v3 (pasta `v3/`, fora do git): casca, central, editor 3D e prédio
- **Pedido**: Fernando, pelo canal AiOffice do OpenBot: novo AiOffice com escritório 3D editável, agentes reais como bonecos e prédio com andares, salas, recepção e áreas comuns ("por etapas sim, mas que faça tudo"). Usa a ideia da v2, não a estrutura.
- **Estrutura**: workspace npm isolado em `v3/` (`packages/protocol`, `apps/hub`, `apps/office`), não rastreado. Da v2 só são lidos os bonecos e a marca, pelo atalho `@aioffice`. Nenhum arquivo rastreado mudou além destes registros DEV; a build instalada 2.4.7 e os dados dela não foram tocados.
- **Casca (AiOffice Arquiteto)**: `apps/office/src/app` (API com modo local no navegador, sessão de gravação com revisão e conflito, prédio) e `src/agents` (lista, conversa e instrução só quando o agente declara a capacidade).
- **Central (`apps/hub`, feita pelo AiOffice Arquiteto porque a tarefa do AiOffice Agentes não chegou a começar)**: Node puro, sem dependência, só em `127.0.0.1`. Escritórios e prédio com revisão e 409, leitura das sessões locais do Claude Code e do Codex (somente leitura, texto com segredos mascarados, cópia só em memória), agentes de demonstração, linha do tempo incremental, comandos idempotentes com recibo, e serve a tela pronta numa porta só. Agentes reais são só observados: nenhuma instrução chega a eles.
- **Editor 3D (AiOffice 3D)**: integrado em `apps/office/src/editor` pela costura `mountEditor` de `app/contracts.ts`. Etapa 1 do prédio entregue: `rooms` no documento, aba Salas, rótulos e placas, agentes por sala passando pelas portas, 5 peças, modelo "Andar completo".
- **Prédio**: um documento do editor = um andar; salas = áreas no documento (`rooms`); prédio = ordem dos andares e regras, gravado em `/api/building` ou no navegador. Lugar de cada agente: fixado pelo usuário > espera resposta vai para a recepção > livre vai para copa ou lounge > sala do projeto > sala de projeto livre emprestada > uso geral. Tela: mapa do prédio, novo andar, mover, apagar em dois toques, uso do andar, "ir até lá", fixar e soltar agente, Page Up e Page Down, exportar e importar o prédio inteiro.
- **Etapas 2 e 3 do prédio**: entregues. Casca: escolha de modelo no "+ Novo andar", "Prédio modelo" de 3 andares, desenho de cada andar no mapa, quadro de andares, sentido da viagem na troca de andar. Editor (AiOffice 3D): escada, quadro de andares, catraca, placa de corredor, porta do elevador, comportamento por uso de sala, modelos novos, desenho 2D do andar. Conferido junto no navegador (ver `DEV/VERIFY.md`).
- **Cotas das IAs (pedido do Fernando: "as cotas das IAs numa parede, num quadro")**: a central ganhou `apps/hub/src/quotas.ts` e a rota `GET /api/quotas` (recurso `quotas` em `/api/health`). Lê só arquivos que as ferramentas já gravam neste computador, sem credencial e sem chamada para fora: cache de uso do Claude Code em `~/.claude.json`, arquivos ao vivo de `~/.habblaud/usage` (somente leitura) e `rate_limits` das sessões do Codex. A resposta leva número, plano e um identificador embaralhado; nunca e-mail, identificador real ou caminho. Janela que já renovou sai (nunca vira 0%); leitura com mais de 30 min sai como antiga. Contrato em `packages/protocol/src/api.ts` (`QuotaAccount`, `QuotasResponse`, `QUOTA_LOW_LEFT` 25, `QUOTA_CRITICAL_LEFT` 10) e em `app/contracts.ts` (`setQuotas`, `onQuotaPick`). Casca: `app/quotas.ts`, `quotas-ui.ts`, `quotas.css` (botão "Cotas" na barra de cima, painel de detalhes, aviso quando uma cota piora, envio dos números ao editor a cada 30 s). As peças de parede (`quota_wall`, `quota_board`) são do AiOffice 3D; tocar nelas abre o painel da casca. Variáveis novas: `AIOFFICE_V3_CLAUDE_JSON`, `AIOFFICE_V3_QUOTA_LIVE`.
- **Central revisada pelo AiOffice Agentes (26/12)**: a tarefa dele, que não tinha começado no dia 25, rodou em cima da central existente. Endurecimento em `apps/hub`: Host aceito só o da própria central, um único cabeçalho Host e Content-Type, JSON obrigatório em toda escrita (inclusive DELETE), limite de tamanho, acesso aos arquivos da tela sem sair da pasta, mais ocultação de segredos, estados de aprovação e cancelamento do Codex e linha do tempo após comandos. Do lado da tela (AiOffice Arquiteto): proxy de `/api` em `vite.config.ts` com `changeOrigin: true` e DELETE de escritório enviando `Content-Type: application/json`. Na segunda tarefa dele (prédio e projetos): arquivo de prédio danificado não é mais sobrescrito como se fosse novo, andar ativo passa para outro ao apagar (ou `null` no último), e `projectId` igual para a mesma pasta no Claude Code e no Codex, mesmo com grafias diferentes do caminho.
- **Publicação**: nenhuma. Sem commit, push, release ou deploy.

## 2026-10-28 — Cotas de IA no painel Chrome e publicação da v2.4.7
- Mudança: corrigido o snapshot sanitizado que descartava contas; adicionados cartões de cota com barras, reinício, idade da leitura, estados stale/desconhecido e respeito a movimento reduzido. Manifesto Chrome subiu para 0.1.1 e produto para 2.4.7.
- Motivo: tornar visível o uso das contas conectadas sem inventar métricas nem expor dados de perfil.
- Verificação: npm ci, npm run desktop:verify, npm run release -- --dry-run, testes de extensão (23), validador, sintaxe JS e git diff --check aprovados.
- **Publicação**: commit 1e1b18e enviado em fast-forward a main; tag/release v2.4.7 publicada como latest. Workflow [40627113405](https://github.com/IAPro-Community/AIOffice/actions/runs/40627113405) concluiu com sucesso para desktop:verify, builds/smokes Windows/Linux e validação dos cinco assets. QA visual do Chrome ainda pendente.

## 2026-10-27 — Release AIOffice v2.4.6 publicada
- **Escopo**: consolidar desde a v2.4.4 o mapa V2 como cenário padrão com V1 selecionável, novas artes pixel art e logos vetoriais de Claude, Codex, OMP e OpenCode nas referências do painel e mapa.
- **Versão**: `package.json` e lockfile em `2.4.6`; `CHANGELOG.md` registra todas as mudanças desde a última release publicada. A prévia ilustrativa da extensão também mostra 2.4.6.
- **Validação local**: root/web typechecks, build, `npm run release -- --dry-run` e `git diff --check` passaram. O build mantém o aviso conhecido de chunk acima de 500 kB.
- **Publicação**: tag `v2.4.6` no commit `d04d4b1`; workflow [40508543768](https://github.com/IAPro-Community/AIOffice/actions/runs/40508543768) aprovou `desktop:verify`, Windows/Linux, smokes e hashes dos cinco assets. Release publicada como latest.
- **Tentativa v2.4.5**: tag não reutilizada; workflow [40507831663](https://github.com/IAPro-Community/AIOffice/actions/runs/40507831663) falhou em `desktop:verify` por mocks DOM mínimos. A correção entrou na v2.4.6; nenhum asset/release foi publicado sob v2.4.5.

## 2026-10-27 — Logos dos provedores no painel
- **Mudança**: substituí os marcadores de conta por letras por logos locais de Claude, Codex, OMP e OpenCode em chips, tags, filtros, histórico, ajuda, integrações, uso e mapa. Registrei as fontes dos vetores e a licença do ícone OMP junto aos assets.
- **Motivo**: identificar cada ferramenta pelo próprio símbolo nas referências do painel.
- **Verificação**: typecheck raiz e web, build, `i18n:check`, diff sem whitespace inválido e inspeção visual da prévia local aprovados. `i18n:check` ainda lista quatro traduções de configurações V2 do mapa ausentes, anteriores a esta mudança. Testes automatizados não executados.
- **Publicação**: commit inicial enviado a `main`; depois incluído na release `v2.4.6` com o mapa V2. Não houve tag na etapa inicial.

## 2026-10-26 — Tema V2 e organização do mapa
- **Mudança**: tornei V2 o padrão, mantive V1 selecionável e reorganizei recepção, copa, lounge e salas de projeto. Separei o pingue-pongue do sofá e cada posto de trabalho; adicionei 17 variantes de quadros/pôsteres derivadas dos assets originais.
- **Verificação**: gerador das artes, build e typecheck aprovados; comparação visual V1/V2 com bonequinhos ativos. Testes automatizados não executados.
- **Distribuição**: alteração de código; não foi criada uma release.

## 2026-10-15 — Release v2.4.4 publicada: extensão Chrome
- **Pedido:** melhorar a extensão instalada para refletir o escritório AIOffice, separar agentes por projeto, habilitar filtros, personagens 2D, terminal e envio de comandos/instruções; documentar e entregar ZIP pelo GitHub.
- **Produto:** painel lateral com agrupamento por projeto, filtros por projeto/tipo, avatares sem imagens quebradas, feed de atividades, preferências por tipo de notificação, visualização de terminal e envio à fila local do agente.
- **Integração:** Native Messaging host Go incluído pelo instalador Windows, registro por usuário, conexão ao serviço ativo ou inicialização em segundo plano do Desktop. A extensão é distribuída separadamente e requer Chrome aberto para notificações.
- **Documentação/distribuição:** tutorial no AIOffice Configurações; README e `DEV/DESKTOP.md` descrevem instalação, privacidade e limites. Prévia SVG fictícia está rotulada como ilustrativa. ZIP publicado na release; Chrome Web Store não incluída.
- **Versão:** `2.4.4`; `CHANGELOG.md` registra as mudanças. Release v2.4.3 permanece intacta.
- **Verificação local:** `npm run desktop:verify` passou (22 testes raiz, 1.279 web/10 ignorados, 36 desktop, 23 extensão, Go host, typechecks, build e i18n). Empacotamento Windows e smoke do app passaram; ZIP validado com 18 arquivos. Evidências e hashes locais em `DEV/VERIFY.md`.
- **Publicação:** commit `6720cc69` enviado a `main`; tag/release `v2.4.4` publicada como latest. Actions [38818251334](https://github.com/IAPro-Community/AIOffice/actions/runs/38818251334) passou em verificação, builds e smokes nativos, e comparação de nomes/tamanhos/SHA-256 dos cinco assets. Hashes remotos em `DEV/VERIFY.md`.

## 2026-10-15 — Refresh temporário Windows/Linux sem tag
- **Pedido**: retirar os downloads macOS enquanto a conta Apple não permite emitir Developer ID e atualizar a distribuição sem criar tag/versão.
- **Limites**: manter `v2.4.3` intocada; confirmar que fontes empacotadas seguem idênticas à tag; publicar somente `.exe`, `.AppImage`, `.deb` e `latest-linux.yml`; sem assets/macOS ou manifesto Mac.
- **Implementação**: workflow manual `refresh-windows-linux.yml`, manifesto Linux-only, teste focado e notas/documentação atualizadas. Recompila nos runners nativos e valida o conjunto remoto por nomes, tamanho e SHA-256.
- **Risco comunicado**: manter `2.4.3` atualiza os downloads da release, mas não dispara o updater interno, que só oferece versão superior.
- **Publicação concluída**: Actions [run 38772157012](https://github.com/IAPro-Community/AIOffice/actions/runs/38772157012) passou. `v2.4.3` continua apontando para `8393eaeb88c9fa658231499695e407ac4d575bb2`; não houve tag nova. API confirmou os quatro assets Windows/Linux e seus tamanhos/digests em `DEV/VERIFY.md`; os cinco assets macOS estão ausentes. O run preliminar `38772030092` parou no guard de origem antes de alterar a release e foi corrigido antes da publicação bem-sucedida.
- **Próximo contexto**: uma mudança de produto requer nova versão/tag para o updater reconhecer; para voltar a oferecer macOS, configurar assinatura Developer ID/notarização e publicar builds validados.

## 2026-10-15 — Gatekeeper rejeita os pacotes macOS v2.4.3
- **Causa:** job `38676380641` não recebeu credenciais Apple; o Electron Builder reportou zero identidades e pulou assinatura. Os assets foram publicados unsigned, e o Gatekeeper os apresenta como danificados/modificados.
- **Proteção publicada:** commit `944b831` em `main` exige os cinco secrets e valida `codesign`, `spctl` e `stapler` em ambos `.dmg`/`.zip`; README público deixa de oferecer os links macOS até haver uma build assinada.
- **Aviso remoto:** notas da release pública `v2.4.3` atualizadas para orientar que os assets macOS não sejam instalados.
- **Validação/pendência:** `git diff --check`, `bash -n scripts/verify-macos-release.sh` e parse YAML passaram. A checagem funcional exige runner macOS. Não há credenciais Apple disponíveis; geração e publicação de nova versão continuam bloqueadas até cadastrá-las no GitHub.

## 2026-10-15 — Release multiplataforma v2.4.3 publicada
- **Escopo**: consolidar os deltas locais posteriores à v2.3.0 em um clone de publicação limpo, preservando o checkout original com merge aberto.
- **Desktop instalado**: oferecer instalar/atualizar CLIs oficiais Codex, Claude Code e OMP em pasta privada do AIOffice; progresso/cancelamento pela UI; autenticação em terminal oficial e reinício somente após confirmação.
- **Antigravity**: registrar sessões App/IDE/CLI, ler histórico com validação de caminhos e entregar mensagem na próxima invocação via hook local validado, sem sobrepor decisões nativas de permissão.
- **Produto e distribuição**: integrar a arte oficial completa aos ícones do app e do instalador; documentar os CLIs e downloads Windows/macOS/Linux; workflow gera e testa os builds nativos e só publica a release depois de validar os nove assets e seus hashes.
- **Diagnóstico e UX**: bootstrap Electron captura erros anteriores à inicialização do `main.mjs`; estado de atualizações é comunicado em background, sem refresh integral automático. O smoke agora isola perfil/log e configura sandbox e GPU por runner.
- **Falha v2.4.0**: Actions falhou no typecheck por caracteres literais no fim de cinco fontes; nenhuma release foi criada. A tag permanece intacta.
- **Falha v2.4.1**: source verification e builds dos quatro targets passaram, mas os smokes Windows/macOS/Linux falharam por restrições do runner e caminho do log; a release foi cancelada antes da montagem dos assets. Não mover nem reutilizar essa tag.
- **Falha v2.4.2**: origem, quatro builds e quatro smokes passaram. O job final enviou os nove arquivos para um draft; `GET /releases/tags/{tag}` respondeu 404 porque a API não expõe drafts nesse endpoint. A release permaneceu oculta e não foi publicada.
- **Correção v2.4.3**: o workflow seleciona o draft pela lista autenticada de releases, confirma que continua draft e compara nomes, tamanhos e SHA-256 antes de publicar.
- **Verificação de código**: `npm run desktop:verify` passou (22 testes raiz, 1.279 web/10 ignorados, 31 desktop, i18n 2.430/2.430 em en/es/fr, typechecks, build e sintaxe); smoke local Windows v2.4.2 passou com perfil temporário; `git diff --check` e `npm run release -- --dry-run` passaram.
- **Publicação**: tag `v2.4.3` no commit `8393eaeb88c9fa658231499695e407ac4d575bb2`; workflow `38676380641` completou com sucesso. Release API e `/releases/latest` confirmam v2.4.3 como latest, estável e com exatamente nove assets; tamanhos e hashes estão em `DEV/VERIFY.md`.
- **Verificação do instalador publicado**: setup baixado do GitHub, 122.835.769 bytes, SHA-256 `50a3f5337c92b82f13df94c374a87cbd1bd2112c3239de2e5aef1e749f2d90eb`, ProductVersion/FileVersion `2.4.3`, Authenticode `NotSigned`; ícone extraído corresponde à arte atual. Setup local também passou no smoke Windows.
- **Próximo contexto**: release estável atual v2.4.3. O draft oculto v2.4.2 registra uma tentativa anterior que falhou apenas no endpoint de busca por tag; a validação corrigida publicou v2.4.3.

## 2026-10-14 — Publicação v2.3.0 concluída
- **Mudança**: release estável publicada no GitHub a partir de `762a500bbde264f241dabd16c2e40b107ec4c7f8`, com os nove assets Windows, macOS Intel/Apple silicon, Linux x64 e manifestos de atualização.
- **Motivo**: distribuir as melhorias acumuladas desde a `v2.2.1`, incluindo suporte a mensagens no desktop instalado, distribuição multiplataforma e interface móvel.
- **Verificação**: preflight `38659997554` e workflow de tag/publicação `38660712556` concluíram com sucesso. Release API confirmou os nove nomes, tamanhos e SHA-256; valores estão em `DEV/VERIFY.md`.
- **Limites**: macOS unsigned, sem notarização e sem updater automático; CLI e autenticação do provedor continuam externas. Nenhuma mensagem foi enviada a sessões reais do usuário.
- **Próximo contexto**: a v2.3.0 executa `codex queue` pelo serviço local e não exige a ponte npm no desktop; determinar se a próxima alteração deve oferecer instalação dos CLIs oficiais ausentes, além das pontes AIOffice que já são automatizadas.

## 2026-10-14 — Mensagens funcionais no desktop instalado
- **Falha**: a interface orientava manter `npm run codex:bridge` ativo no host quando Habblaud rodava em Docker; no Windows, a CLI Codex também podia ficar invisível atrás dos shims NPM.
- **Correção**: no desktop/Node local, descobrir o executável nativo do Codex nas instalações globais oficiais do NPM para Windows/macOS/Linux e executar sem shell. Instalar/atualizar no boot somente as pontes próprias do AIOffice para Claude Code e OMP em perfis existentes, preservando extensões de terceiros e criando backup ao atualizar. Melhorar erros e instruções; o auxiliar externo continua necessário só no Docker.
- **Por quê**: a distribuição instalada deve entregar suas integrações sem scripts npm/PowerShell à parte em execução; login e CLIs dos fornecedores continuam sendo pré-requisitos próprios.
- **Interface móvel**: melhorias responsivas compatíveis do workspace, login com botão para colar o código e envio automático aos seis caracteres; a página não ganhou reload integral.
- **Verificação**: `npm run desktop:verify` passou (typechecks, build, 22 testes raiz, 1.268 testes web com 10 ignorados, 16 desktop, i18n 2.402/2.402 e sintaxe); 49 testes focados passaram e 6 foram ignorados; a CLI Codex local respondeu a `--help` e `queue --help`. A entrega real não foi disparada para não enviar mensagem a uma conversa do usuário. Nenhum reload integral/polling novo foi adicionado.
- **Preflight atualizado**: execução 38659549147 identificou um teste de matriz que simulava PATH POSIX usando o separador do Windows; o resolvedor agora usa o delimitador do sistema que executa o servidor. Repetir CI após este commit.
- **Release**: concluído em `v2.3.0`; detalhes, IDs dos workflows e assets publicados estão na seção inicial deste arquivo e em `DEV/VERIFY.md`.

## 2026-10-14 — Distribuição nativa macOS/Linux (v2.3.0)
- **Mudança**: matriz de release adiciona macOS Intel/Apple silicon e Linux x64, manifestos para updater, downloads estáveis no README e assinatura Apple opcional.
- **Verificação**: `npm run desktop:verify` aprovado localmente; instalador Windows x64 2.3.0 empacotado localmente (118.453.440 bytes, SHA-256 `65622CD3AD4F2B39BD6431BD3B0CD5E05A872009EFEBD59C106C4A3F0269F1E2`, `NotSigned`). CI manual `38653090528`: verificação, Windows e os dois builds macOS passaram. Build Linux produziu os pacotes, mas a checagem expôs os nomes nativos `x86_64.AppImage` e `amd64.deb` em vez dos aliases x64 do README.
- **Correção**: usar nome de asset x64 explícito para ambos os formatos Linux e definir `desktopName=aioffice` com sincronização do arquivo `.desktop`, alinhando launcher e WM_CLASS.
- **Revalidação**: CI `38653586066` aprovou os quatro builds; `38654072400` repetiu o gate e os quatro builds com ações de artifacts v7/Node 24. O log Linux confirmou os aliases x64.
- **Preflight final**: CI `38654902095` aprovou o gate, os quatro runners, a montagem dos artifacts, `latest-mac.yml`, `latest-linux.yml`, os nove arquivos exigidos e as notas de release. A publicação foi corretamente ignorada por ser `workflow_dispatch`.
- **Estado**: ainda sem tag/release `v2.3.0`; a publicação está pronta para `npm run release -- --publish` em `main` limpa e sincronizada. Os builds macOS continuam sem assinatura/notarização Apple configurada.

## 2026-10-14 — Atualizador Windows pela release oficial do GitHub
- **Mudança**: o Electron consulta releases estáveis da API GitHub, valida `AIOffice-Setup.exe` pelo tamanho e SHA-256, baixa pela URL específica da tag e abre o instalador interativo após confirmações. A seção **Sobre** recebe estado/progresso por IPC e não recarrega a página. O workflow publica um asset estável Windows x64; assinatura Authenticode tornou-se opcional.
- **Correção adicional**: corrigi `AgentStats.cost` para o campo compartilhado correto `costUSD`, o que removia uma falha de typecheck na fonte OMP; acrescentei a expectativa correspondente no teste existente.
- **Verificação**: typecheck root/app, build, i18n, sintaxe desktop, inspeção do ASAR, parse YAML do workflow e `git diff --check` passaram. NSIS `2.2.0` gerado em `dist/installers-aioffice-updater-final2`; 117.969.885 bytes, SHA-256 `2927ACEFD31A08E26AE9BA4E7100E7906481960E2896C15AFF325BB70F48BA10`, `NotSigned`. Suítes automatizadas e update via release futura não foram executados.
- **Estado**: GitHub ainda só publica `v2.1.0`; o app instalado `2.1.0` não contém o atualizador novo e precisa receber a primeira versão posterior manualmente. Sem commit, tag ou push; integração/publicação requer revisão humana. Vite mantém aviso conhecido de bundle acima de 500 kB.

## 2026-10-14 — README e documentação da distribuição
- **Mudança**: reestruturei o README público com galeria de capturas atuais, quick start, integrações, segurança e downloads por sistema; sincronizei os guias Habblaud nos quatro idiomas e a documentação operacional/release.
- **Capturas**: sala, detalhes do agente e Configurações produzidos em Chromium pelo simulador local (`?mock=1`), sem sessões ou contas reais.
- **Precisão de distribuição**: última release pública `v2.1.0` contém somente `AIOffice-Setup.exe` Windows x64. README aponta macOS/Linux para a página de releases e informa que ainda não há binários publicados. A candidata local `v2.2.0` continua sem release.
- **Verificação**: capturas inspecionadas; referências locais conferidas; `git diff --check` aprovado com avisos de normalização LF/CRLF. Sem testes de código nesta etapa documental.

## 2026-10-14 — Preparar candidata de release AIOffice v2.2.0
- **Mudança**: alinhei versão e lockfile em `2.2.0`, organizei as notas completas da release e repus a seção histórica `v2.1.0` a partir das notas oficiais.
- **Motivo**: reunir os updates de acesso móvel, desktop, Maestro, launchers e pipeline sob a próxima versão sem publicar uma árvore incompleta.
- **Verificação**: `npm run desktop:verify` aprovado; `npm run release -- --dry-run` gerou as notas; `git diff --check` aprovado; instalador NSIS x64 local produzido sem assinatura (117.961.753 bytes).
- **Estado/continuação**: candidato não commitado/tagueado/publicado. A branch diverge da `main`, e os secrets/variables remotos de assinatura não estão configurados; integrar em `main`, configurar credenciais e validar macOS/Linux no CI antes de publicar.

## 2026-10-14 — Corrigir janela que não abria após iniciar o servidor
- **Causa**: o evento `message` do Electron `UtilityProcess` entrega o objeto publicado pelo servidor diretamente. O main lia `event.data`, mantinha `backendReady=false` e esperava até seis minutos mesmo com a API saudável; sem `serverUrl`, a janela não era criada e uma segunda abertura batia na trava de instância única.
- **Correção**: o main valida a mensagem direta, registra o handshake e cria/recupera a janela; falhas de carregamento, encerramento do renderer e divergência de versão agora geram diagnóstico. A consulta PowerShell da porta recebe `-WindowStyle Hidden`. Nenhum reload periódico ou mudança no renderer foi introduzido.
- **Verificação local**: `node --check` passou; build do cliente/servidor e NSIS x64 concluíram numa saída limpa após `EPERM` na pasta de saída padrão. O ASAR contém os caminhos corrigidos. O executável empacotado foi iniciado: log confirmou handshake, health na porta `4747` e janela pronta; Windows reportou título `Habblaud` e HWND não nulo.
- **Release**: substituído o único asset `AIOffice-Setup.exe` da release existente `v2.1.0`; 117.961.903 bytes, SHA-256 `d0eb5a9656fb7dc72bcbcdf37ef74a642768008c75303405a6dd1d4dfe113ee7`. `gh release view` confirmou tamanho/hash. O alias `latest/download` ainda servia um redirecionamento em cache durante a verificação; o link direto à tag com query de cache retornou o tamanho atual.
- **Próxima ação**: instalar o setup pelo link direto registrado em `DEV/HANDOFF.md` para substituir os arquivos instalados. Authenticode continua `NotSigned`; testes automatizados não foram executados.

## 2026-10-14 — Persistência do túnel e gestão de sessões móveis
- **Pedido**: manter o túnel ativo enquanto o AIOffice estiver rodando, sem encerramento por inatividade, e mostrar dispositivos autenticados com data/hora e revogação individual.
- **Túnel**: auditoria confirmou que o gerenciador não tem timer de inatividade; seus timers são a espera de até dois minutos pela URL inicial e a tolerância de dois segundos para o processo sair ao ser parado. Há uma revalidação de sessão a cada 10 s para desconectar streams revogados, sem desligar o túnel. Não foi adicionado timer de ociosidade. Parar explicitamente, desligar o servidor ou a saída do `cloudflared` encerram o listener.
- **Servidor**: cada login cria registro efêmero com ID aleatório separado do token, etiqueta aproximada de navegador/plataforma, entrada, última atividade e expiração de 12 horas. Listagem projeta somente esses metadados; logout, revogação e fechamento do listener removem o registro.
- **Proteção**: endpoints exigem loopback local; `isRemoteRequest`, origem externa e `Sec-Fetch-Site: cross-site` são rejeitados. Revogação exige Origin local exato e JSON vazio. O listener público continua recusando `/api/remote-access/*`.
- **Interface**: lista responsiva com horário local, validade, estados de carregamento/vazio/erro e botão por sessão. Faz fetch pontual e atualiza DOM; polling de 15 s roda só com painel aberto, aba visível e túnel ativo. Nenhum `location.reload` foi adicionado.
- **Verificação**: suíte web 1.249 aprovados e 10 ignorados; 24 testes focados; typecheck; i18n 2.369/2.369 por idioma; bundles cliente/servidor produzidos em pasta temporária para preservar a instância instalada; `git diff --check` passou. O aviso de bundle do Vite acima de 500 kB permanece.
- **Operação**: health local `ok`, versão `2.1.0`; túnel estava desligado no encerramento da verificação. Não reiniciei o app nem iniciei um túnel público para preservar a instância. O app instalado não carregou as alterações do workspace; a próxima build/start normal é necessária antes da validação real com dispositivos.
- **Causa do encerramento anterior**: o log mostrou o servidor pronto para ouvir às 14:12 UTC, mas sem handshake confiável recebido pelo desktop; após 360 segundos, `waitForServer` encerrou o processo local. O handler antigo esperava `event.data`, embora o Electron 44 entregue o payload diretamente. A fonte atual valida o payload direto com nonce e versão; uma execução posterior registrou handshake e health aprovados. Esse timeout era de inicialização do desktop, não de inatividade do túnel.
- **Estado ao concluir a checagem operacional**: serviço local respondeu `ok`; acesso remoto reportou `disabled` e `configured=false`. Nenhum túnel foi iniciado. O timeout de 120 segundos continua valendo somente para a partida que não recebeu URL inicial; não há prazo de inatividade após o túnel ficar ativo.

## 2026-10-14 — QA visual isolado da gestão de sessões
- Prévia em Chrome headless com sessões sintéticas e painel aberto em 390×844, 768×1024, 1280×800 e 1440×900; diálogo dentro do viewport, sem overflow horizontal e sem erros do browser.
- Dois botões **Revogar** tinham nomes acessíveis. O mock removeu somente a sessão escolhida, mantendo a segunda. Capturas temporárias em `%TEMP%/aioffice-mobile-session-{390,768,1280,1440}.png`.
- Nenhuma sessão real ou túnel público foi usado; login e revogação reais seguem pendentes da próxima build carregada.

## 2026-10-14 — Recuperação segura da porta no desktop
- **Relato**: o servidor encerrava na abertura porque `4747` já estava ocupada; log confirmou `EADDRINUSE`.
- **Correção**: Electron verifica listeners antes de iniciar. Pode cooperar com o servidor via nonce local; para serviço legado, sinaliza somente o PID identificado como utilitário Electron próprio ou `start-managed.mjs`. Se a API recusar por PTYs ativos, não mata. Outro processo fica intacto e gera diagnóstico com nome/PID. `HABBLAUD_PORT` inválida agora informa faixa e valor aceito.
- **Erros de partida**: mensagens específicas para conflito de porta, sessões abertas, bootstrap do Maestro, instalação incompleta, permissões/bloqueio de processo e timeout, mantendo as últimas mensagens e caminho do log.
- **Verificação/publicação**: Node syntax checks, smoke da porta e leitura do ASAR aprovados. Build do cliente/servidor passou; após `EPERM` ao renomear a pasta temporária para a saída padrão, o NSIS foi concluído numa saída limpa. Setup `AIOffice-Setup.exe` da release `v2.1.0` substituído; 117.957.737 bytes, SHA-256 `aeb0166547d5b578d28e94f9084aa8710003f1152b0a13c8ab7f418d8f65591c`; release continua com um único asset e URL estável HTTP 200.
- **Limites**: sem testes automatizados nem início/parada funcional do servidor, pois `4747` estava ocupada por `start-managed.mjs` e pode haver sessões em andamento. Authenticode permanece `NotSigned`. Nenhum refresh de página foi adicionado; nenhuma fonte foi enviada.

## 2026-10-14 — Login móvel por código temporário
- **Pedido**: manter Quick Tunnel + links aleatórios/QR, substituir senha mestra e ajustar o campo do celular para código.
- **Implementação**: painel local emite código aleatório alfanumérico de seis caracteres, válido por cinco minutos e uma autenticação; segredo só em memória (hash), fora de URL/QR, `.env` e logs. Trocar, usar, parar ou reiniciar invalida o código; parar também derruba sessões. Campo remoto usa `autocomplete=one-time-code` e entrada de texto normalizada.
- **Segurança**: emissão limitada a POST local por loopback + Origin; gerenciamento segue negado pelo listener remoto; throttle de login permanece. Aviso Chrome/Safe Browsing é preservado e não pode ser removido pelo código.
- **Persistência**: `.env` não armazena mais senha de acesso; credenciais antigas são removidas na inicialização configurada.
- **Revisão final**: cada listener agora mistura um nonce efêmero na chave das sessões, então cookies antigos deixam de valer mesmo se não for possível gravar a rotação do segredo em disco. A resposta 401 da API também orienta a usar o código temporário, não a senha antiga.
- **Túnel**: início agora espera até dois minutos pela URL; não há encerramento por ausência de acesso móvel. Saída inesperada registra código/sinal e stderr sanitizado; timeout de início também registra o stderr disponível.
- **Verificação**: build raiz, typecheck do app, i18n 2.353/2.353 por idioma, `git diff --check` e 10 testes focados passaram. Vite ainda avisa que o bundle principal supera 500 kB. Quick Tunnel real e inspeção visual ao vivo não foram testados.
- **Ativação**: launcher normal reiniciou o servidor; health `ok`, versão `2.1.0`. O túnel ficou desligado, porta 4748 fechada e sem processo `cloudflared`; o próximo início manual gera outro link/QR.

## 2026-10-14 — Corrige bootstrap NPM no prefix global vazio
- **Sintoma**: depois da correção que incluiu `graceful-fs`, o primeiro início parava porque `npm root --global` retornava um caminho válido que ainda não tinha sido criado; `globalRoot()` exigia a existência física antes de instalar o pacote.
- **Correção**: validar caminho absoluto e aceitar diretório global ausente, para que a instalação inicial do Maestro possa criá-lo.
- **Artefato**: `AIOffice-Setup.exe` substituído novamente na release `v2.1.0`; 117.950.187 bytes; SHA-256 `169884c17cde04e61641b95d3ca8478cbf8b264dafce4f6f410401657d07fd4d`. A URL estável retornou HTTP 200 e o digest GitHub coincidiu.
- **Verificação**: `node --check`, `npm run desktop:package:win`, CLI NPM interna `11.12.1` e consulta `root --global` com o prefixo ainda inexistente. Não executei instalação global nem suítes automatizadas.
- **Próximo passo**: baixar novamente o setup atualizado e executar. O servidor inteiro não foi iniciado durante a verificação; código-fonte não foi enviado ao GitHub.

## 2026-10-14 — Corrige setup que encerrava no primeiro início
- **Sintoma reproduzido**: o NPM empacotado não encontrava `graceful-fs`; `npm-cli.js` e `lib/cli.js` estavam presentes, mas `resources/npm/node_modules` não foi copiado. O servidor abortava antes de abrir a janela do Electron.
- **Correção**: o Electron Builder agora inclui a pasta de dependências do NPM como conjunto de recursos independente e exige uma instalação NPM completa na máquina de build.
- **Artefato**: `AIOffice-Setup.exe` substituído na release existente `v2.1.0`; 117.950.239 bytes; SHA-256 `f796f82dcbea7d119fbeff30acfac44068eaa31ad4ecad77c23681e15eeb5479`. Link estável respondeu HTTP 200 e digest do GitHub coincide.
- **Verificação**: `node --check`, `npm run desktop:package:win` e inicialização da CLI NPM dentro do pacote (respondeu `11.12.1`); dependências essenciais presentes. Suítes não executadas; servidor completo não iniciado para evitar instalar componentes no perfil local.
- **Próximo passo**: usuário deve baixar novamente e executar o setup atualizado; nenhum dado de `userData` precisa ser apagado. Código-fonte não foi enviado ao GitHub.

## 2026-10-14 — Túnel móvel ainda servia o Vite
- **Causa**: o processo encontrado era `server/index.ts --dev`. O login remoto redirecionava para `/`, onde o middleware do Vite recusava o hostname aleatório do Quick Tunnel.
- **Correção**: túnel bloqueado em modo dev com orientação visível para usar `start-aioffice.bat`; `findCloudflared` reconhece o MSI oficial em `Program Files (x86)` e o launcher inclui essa pasta no `PATH`.
- **Ambiente**: `cloudflared` 2026.10.0 já estava instalado e assinado pela Cloudflare. O `.bat` apontava para `start-aioffice.ps1`, que estava ausente; restaurei o arquivo e o alias legado `start-aioffice-dev.bat`.
- **Validação operacional**: `start-aioffice.bat` compilou e iniciou `start-managed.mjs`. `/` em 4747 e `/login` em HTTPS 4748 responderam 200 sem `/@vite/client`; `/api/remote-access/status` retornou `available=true`, `configured=true`, `state=disabled`.
- **Validação de código**: `npm run build`, i18n (2.346 textos em inglês, espanhol e francês), parse do PowerShell e `git diff --check` passaram. Não foi iniciado Quick Tunnel real; clique em **Iniciar túnel** para gerar o link/QR novo.

## 2026-10-14 — Setup Windows na release desktop atual
- **Erro de inicialização**: `electron-updater` publica CommonJS; o import nomeado `autoUpdater` falhava antes da janela abrir. O main agora importa o módulo pelo default e acessa o getter `autoUpdater`; um teste de regressão verifica esse contrato sem instanciar Electron.
- **Versão**: manifesto e lockfile locais foram alinhados a `2.1.0` para corresponder ao GitHub; nenhuma tag ou commit foi criado.
- **Primeiro instalador**: a build NSIS foi publicada inicialmente como único asset `AIOffice-Setup.exe` na release GitHub `v2.1.0`, com 115.750.420 bytes e SHA-256 `7dd1d0c8379ac6abf1b927d36e21a0c657cc6fb001c5ad9ab62e2411c987bd4e`. O bug e a substituição pelo setup corrigido estão registrados na entrada mais recente acima.
- **Limites da publicação**: o asset atual está sem assinatura Authenticode. Nenhum `latest.yml` ou blockmap foi enviado; é uma instalação manual, e builds existentes não se atualizam por este asset. O código-fonte local e o workflow não foram enviados.
- **Verificação**: `npm run desktop:verify` passou na versão `2.1.0` (raiz 22, web 1.233 aprovados + 10 ignorados em 103 arquivos, desktop 13); o instalador foi empacotado e sua versão, assinatura, hash e URL pública foram conferidos.

## 2026-10-14 — Instalação automática do plugin de mensagens
- **Regra**: quando o recurso estiver habilitado, o servidor local e `docker:up` instalam/verificam somente `habblaud-mensagens` nas contas Claude Code observadas. Falhas são avisos, não bloqueiam a inicialização; `HABBLAUD_MENSAGENS=0` desliga a entrega e a automação.
- **Resolução do CLI**: `HABBLAUD_CLAUDE_BIN`, instalação nativa `~/.local/bin/claude` (`claude.exe` no Windows), depois PATH; Claude Code 2.1.287+ requerido. O pacote desktop inclui e descompacta marketplace e fontes do plugin para leitura pelo CLI externo.
- **Instalação local**: atualizei Claude Code de 2.1.170 para 2.1.299 e rodei `npm run mod:install`; `npm run mod:status` confirmou marketplace e os três plugins ativos em `~/.claude`.
- **Verificação**: typecheck raiz/app, build web, `i18n:check` (2.345/2.345 por idioma), `desktop:build` e `git diff --check` aprovados. Testes automatizados não foram executados.
- **Limite**: sessões abertas antes da instalação exigem `/reload-plugins`. A lógica automática será observada na próxima inicialização limpa do servidor; nenhuma sessão recebeu mensagem de teste.

## 2026-10-14 — Launcher normal, QR e alerta do link móvel
- **Launcher**: novo `start-aioffice.bat` executa build e servidor Node gerenciado; o script recusa a porta 4747 ocupada e não mata processos. Os nomes/atalhos antigos passam a usar modo normal.
- **QR**: Configurações gera o QR do link Cloudflare localmente no navegador e remove o código quando o túnel para; nenhuma recarga completa foi adicionada.
- **Chrome**: o campo de login estava funcionando como `type=password`; o rótulo **Perigoso** vem do navegador e pode aparecer após digitar credenciais num hostname temporário. O login agora avisa para não prosseguir diante desse alerta; a aplicação não tenta desativar a proteção.
- **Limite**: Quick Tunnel usa hostname temporário. Para um endereço estável, é preciso domínio próprio na conta Cloudflare. A instância dev já ativa não foi fechada; o usuário precisará encerrá-la manualmente antes de rodar o launcher normal.
- **Verificação**: root/app typecheck, build, i18n (2.345), root tests 22/22 e app tests 1.233 aprovados + 10 ignorados; smoke do QR local, parse PowerShell, BOM UTF-8 e `git diff --check` aprovados. Audit de produção: 0; auditoria completa reporta 8 moderadas em ferramentas de build Electron já presentes. Nenhum launcher ou serviço foi iniciado/reiniciado.

## 2026-10-14 — Aplicativo desktop Electron
- **Aplicativo**: adicionado shell Electron com servidor supervisionado, janela isolada, preload IPC restrito, migração de dados sem mover a origem, diagnóstico e instalador NSIS x64. O servidor só libera a janela após confirmar por IPC sua própria inicialização e responder health check com a versão esperada.
- **Atualizações**: downloads nativos pedem confirmação; installs locais sem assinatura não ativam atualizações verificáveis no Windows/macOS. AppImage verifica metadados por HTTPS/SHA-512; `.deb` segue o gerenciador do sistema. CI exige artefatos e certificados antes de publicar.
- **Refresh da página**: não há timer que recarregue a página. Estado do escritório e confirmação de release chegam em background por SSE/polling; o banner deixa a recarga a cargo do usuário. `location.reload()` da troca de idioma só ocorre após seleção explícita.
- **Teste MCP**: o teste de heartbeat deixou de depender da porta fixa 4747 e usa um servidor HTTP efêmero, o que mantém a suíte determinística em CI sem serviço externo.
- **Verificação na implementação inicial**: `npm run desktop:verify` aprovado; raiz 22/22, web 1.232 aprovados + 10 ignorados em 102 arquivos, desktop 12/12. O instalador NSIS inicial tinha 115.690.061 bytes. A correção do import e o novo alias estão registrados na entrada de 14/10 acima.
- **Limites**: instalador local está `NotSigned`; macOS/Linux, CI real, assinatura/notarização e update de release publicada não foram exercitados neste host.

## 2026-10-14 — Orquestrador-Maestro obrigatório com instalação NPM
- **Inicialização**: `npm run setup` prepara a CLI oficial `@iapro/orquestrador-maestro-cli@latest`; o servidor também executa `ensure` antes de abrir a porta e não inicia se a camada central não puder ser instalada ou verificada. O escopo usa `--core-only` e preserva perfis de ferramentas.
- **Atualização**: Configurações → **Orquestrador-Maestro** mostra versão instalada e última versão do NPM, consulta automaticamente a cada seis horas e instala/atualiza após clique. A consulta e o trabalho do NPM ocorrem no servidor; a interface recebe snapshots/SSE e não recarrega a página nem reinicia o servidor.
- **Distribuição**: o desktop inclui a CLI do NPM e usa prefixo/cache persistentes em userData. Docker semeia o pacote no build e persiste `/maestro` em volume gravável, inclusive com rootfs read-only. A ponte MCP também exige as três regras centrais instaladas. O updater GitHub do AIOffice segue separado.
- **Verificação**: typechecks raiz/app, build web, i18n, build desktop `--dir`, sintaxe do helper e `git diff --check` aprovados. A checagem NPM somente leitura confirmou CLI `1.0.1` instalada e `1.0.1` como latest. O build desktop incluiu `resources/npm/bin/npm-cli.js` e o helper em `app.asar.unpacked`. Não rodei testes automatizados nem o helper de instalação/atualização. Docker permanece sem build/execução nesta rodada.
- **Recarga**: a busca no componente novo não encontrou `location.reload`; as recargas existentes para troca de idioma e para carregar uma release nova do próprio AIOffice permanecem ações explícitas e independentes.

## 2026-10-14 — Migração das instruções móveis e desativação do CLI legado
- **Contrato vigente**: Configurações → **Acesso pelo celular**, cadastro de senha mestra e início de Quick Tunnel Cloudflare ao concluir a configuração. `cloudflared` instalado no `PATH` é requisito. O painel oferece **Iniciar**, **Parar** e **Copiar link**; o celular autentica com a senha mestra.
- **Ciclo de vida**: o túnel nunca inicia automaticamente ao ligar o servidor. Depois de reiniciar, a ativação é explícita pelo painel; o link pode mudar ao reativar.
- **CLI**: `remote:setup` e `remote:off` agora só imprimem orientações. O script não lê/grava configuração, não recebe senha e não provisiona credenciais, CA ou LAN/VPN. A parada real é pelo botão **Parar**.
- **Documentação**: READMEs, handoff, spec ativa e verify atualizados. Controles de versão Habblaud saem da descrição da experiência AIOffice; instruções upstream e diagnósticos antigos ficam identificados como histórico.
- **Atualização de estado**: dados do escritório atualizados em segundo plano, sem recarga total automática; o banner só recarrega o cliente após clique explícito. A troca de idioma recarrega apenas após escolha da pessoa.
- **Disponibilidade do túnel**: a tela distingue execução em Docker da ausência do `cloudflared`; depois da instalação, orienta reiniciar o AIOffice para atualizar o `PATH` do processo.
- **Gates revalidados**: typecheck raiz/app, build web, i18n (2.332/2.332 por idioma), suíte app (102 arquivos, 1.232 testes aprovados e 10 ignorados) e `git diff --check` aprovados. O Vite mantém o aviso do bundle acima de 500 kB.
- **Verificação documental/CLI**: revisão de ortografia/UTF-8 sem texto quebrado; `git diff --check` aprovado com avisos LF/CRLF. `npm run remote:setup -- --help` e `npm run remote:off` concluíram com exit code 0 e apenas as instruções do painel.
- **Pendente**: validação operacional com `cloudflared`, link real, autenticação no celular, parada/reativação e reinício sem partida automática. `cloudflared` não foi instalado nem verificado nesta sessão; nenhum túnel real foi aberto e o serviço em 4747 não foi reiniciado.

> Os registros abaixo preservam a implementação anterior e seus resultados na data indicada. LAN/VPN, usuário/CA e partida por configuração antiga não representam o contrato móvel vigente.

## 2026-10-14 — Controle móvel integrado e canal AIOffice
- **Leitura das capturas do usuário**: `npm run remote:setup` gravou as credenciais/CA e indicou reinício; a tentativa no celular recebeu conexão recusada porque o backend antigo ainda não abriu a porta 4748. A configuração existente foi preservada, sem recriar senha ou CA.
- **Acesso pelo celular**: Configurações → **Acesso pelo celular** agora tem configuração inicial e ações confirmadas de iniciar/parar, estado consultável, URLs HTTPS privadas, usuário, impressão SHA-256 e download da CA. As ações administrativas só aceitam navegador local; o listener usa HTTPS e leitura por padrão. Docker informa que o fluxo não está disponível.
- **Atualização**: chip e avisos só reconhecem `IAPro-Community/AIOffice`; o About deixa de rotular versão Habblaud/desconhecida como AIOffice. O botão oficial baixa/aplica release no servidor gerenciado, e a badge só some após o snapshot ao vivo confirmar a versão.
- **Texto do produto**: avisos de recarga e estado de verificação desativada não atribuem atualização ao Habblaud nem expõem a variável interna `HABBLAUD_UPDATE_CHECK`.
- **Revisão adversarial**: sincroniza a cópia pública da CA sem trocar a CA válida, permite no guard o domínio VPN anunciado e alinha a validação NFC/surrogates no CLI.
- **Gates**: root/app typecheck e build passaram; app tests passaram (101 arquivos, 1.219 aprovados, 10 ignorados); i18n passou (2.336/2.336 por idioma). A suíte root teve 21/22: `packages/mcp-bridge/test/mcp.test.ts` espera uma resposta bem-sucedida da API ao vivo em 4747; a alteração não foi tocada. A UI foi conferida na instância de demonstração isolada e em 390 px. O harness Visual QA automático não achou Playwright instalado. O build mantém o aviso do bundle acima de 500 kB.
- **Ativação**: nenhuma instância ou listener real foi reiniciado. O usuário já executou `npm run remote:setup`; após iniciar a nova build com `npm run start:office`, o backend lerá essa configuração e tentará abrir a porta HTTPS. Não houve commit, push, release, publicação ou mudança no serviço em 4747.

## 2026-10-13 — Diagnóstico final do canal e do acesso pelo celular
- **API ao vivo em `127.0.0.1:4747`**: ainda informa AIOffice `0.10.0`, consulta `marmottajr/habblaud` e oferece `v0.11.0`; não anuncia estado `remoteAccess` nem capacidade de instalação. Esse processo não é o backend gerenciado atualizado do AIOffice.
- **Correção da interface**: o cliente só considera versão disponível quando `meta.updates.repo` é exatamente `IAPro-Community/AIOffice`; release do Habblaud não deve gerar badge, notificação, verificação ou instalação do AIOffice. O bundle atual (`main-DoVwioVj.js` → `app-CWocrG6d.js`) contém o aviso de canal incorreto.
- **Celular**: Configurações → **Acesso pelo celular** mostra estado, endereços privados e instruções. A conexão segue desligada até configurar usuário e senha com `npm run remote:setup` e iniciar o backend gerenciado; nenhuma credencial, CA, VPN ou regra de firewall foi criada.
- **Ativação pendente**: PID 44148 continua servindo o backend antigo. A ferramenta bloqueou a tentativa anterior de encerrar esse processo; ele não foi terminado nem contornado. Após encerrar a instância antiga, iniciar `npm run start:office` na raiz para a API nova assumir a porta 4747.
- **Validação desta correção**: build, typecheck e i18n (2.286/2.286 por idioma) passaram; `git diff --check` passou após a documentação (somente avisos preexistentes de LF/CRLF). Testes automatizados não foram executados.

## 2026-10-13 — Atualização gerenciada e acesso remoto seguro
- **Versão exibida**: no monorepo, somente releases do AIOffice alimentam badge e botão. O instalador prepara tags oficiais fora do checkout, confirma que HEAD é exatamente a tag oficial da versão instalada, preserva runtime, bloqueia novos PTYs, solicita desligamento cooperativo, reinicia e exige versão/nonce/PID; falhas tentam rollback e não limpam a badge sem confirmação.
- **Limites do instalador**: somente Node gerenciado via `npm run start:office`, checkout oficial limpo na tag publicada e sem sessões PTY. Docker, dev, supervisor/opções de Node, diretórios de dados dentro do checkout, alterações locais, commits/branches fora da tag e submódulos ficam bloqueados. Backups e journal ficam para recuperação manual.
- **Acesso remoto**: segunda porta HTTPS com usuário/senha scrypt e sessão assinada; leitura por padrão; capacidades de permissões, mensagens e transcripts são explícitas. Streams fecham após logout/expiração e aprovações remotas contam só com a capacidade `permissions`. Configuração manual por Wi-Fi ou VPN privada; `--new-ca` permite renovar a CA ao incluir nome novo e exige reinstalá-la nos dispositivos. Não abre portas nem provisiona VPN/firewall. Docker remoto não está suportado.
- **Publicação**: `npm run release` simula por padrão; `--publish` existe para publicação explícita, não foi executado.
- **Documentação**: ADR-0002, changelog, guias em quatro idiomas, handoff, contexto, verificação e artefatos do autopilot atualizados. Nenhum commit, push, release ou senha/certificado remoto foi provisionado.
- **Validação desta rodada**: root e app typecheck passaram; build passou com aviso de bundle acima de 500 kB; i18n passou com 2.271/2.271 textos por idioma; `node --check`, ajuda de setup remoto, simulação de release e `git diff --check` passaram. Testes automatizados não executados.
- **Ativação local**: health identificou PID 44148, Habblaud `0.10.0`, `pty:false`, 6 sessões Codex e 10 OMP. O processo é órfão; o comando de encerramento foi bloqueado pela política da ferramenta, portanto a nova build compilada não foi ativada e não houve tentativa de encerramento forçado. Reinicie manualmente com `npm run start:office` depois de encerrar a instância antiga.

## 2026-10-13 — Canal próprio de atualização do AIOffice
- **Decisão**: mantenedores revisam e integram seletivamente mudanças do Habblaud; usuários acompanham e instalam uma release completa do AIOffice. Registrada em `DEV/ADR/ADR-0002-habblaud-update-policy.md`.
- **Implementação**: o verificador dentro do escritório lê a versão/repositório do pacote raiz AIOffice no monorepo e mantém fallback standalone. A interface aponta para releases AIOffice. O README raiz e as quatro versões linguísticas do README web distinguem atualização do AIOffice e clone standalone do Habblaud.
- **Ferramenta da equipe**: `npm run check:habblaud-upstream` só consulta GitHub e apresenta o diff desde o marco registrado; não baixa nem altera arquivos. `apps/office-web/upstream-habblaud.json` registra a avaliação até Habblaud `v0.11.0`, correções já presentes e recursos adiados.
- **Versões**: preservada a versão candidata `2.0.0` do pacote raiz. O pacote web permanece `0.10.0`, pois não houve adoção completa das funcionalidades upstream `0.11.0`.
- **Validação**: build, typecheck raiz e do app, i18n (2.194/2.194), root tests (22) e verificador upstream passaram. A suíte do app passou com timeout de 15 s (101 arquivos, 1.219 testes, 10 ignorados); no timeout padrão de 5 s, dois testes de subprocesso expiraram. Testes focalizados de configuração/atualização: 24 aprovados. `git diff --check` sem erros; avisos apenas LF/CRLF.
- **Operação**: sem commit, push, publicação, implantação ou reinício de serviço.

## 2026-10-13 — Diagnóstico de sessão Claude ausente no Habblaud
- **Sintoma**: atividade feita com Claude não apareceu no escritório.
- **Evidência**: usuário confirmou Claude Desktop → Chat/Cowork. Config MCP `aioffice` existe e o processo `packages/mcp-bridge/dist/index.js` estava ativo; mesmo assim, snapshot do Habblaud tinha zero agentes Claude. A bridge só registra presença/atividade quando o modelo chama suas ferramentas.
- **Causa**: a configuração disponibiliza ferramentas MCP, mas não inscreve a sessão do Chat/Cowork para captura automática; a descrição anterior do instalador prometia sincronização automática indevidamente.
- **Correção**: descrições MCP agora explicam a chamada explícita e o limite de captura; respostas de sucesso só são retornadas quando o Habblaud confirma o evento. O instalador explica que configuração MCP não equivale a monitoramento e preserva configurações JSON inválidas em vez de sobrescrevê-las.
- **Limite**: esta bridge mostra presença e resumos enviados explicitamente pelo Claude. Não importa transcript completo, não recebe cada mensagem automaticamente e não habilita envio de mensagem de volta para Chat/Cowork. A exportação oficial é manual.
- **Referências/verificação**: snapshot/health locais; build da bridge, `node --check scripts/install-mcp-bridges.mjs` e `git diff --check` passaram. Nenhum teste de integração foi executado, nenhum prompt foi enviado e nenhuma sessão foi interrompida. Referências: [MCP local no Claude Desktop](https://support.anthropic.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop) e [exportação de dados Claude](https://support.anthropic.com/en/articles/9450526-how-can-i-export-my-claude-data).
- **Próxima ação**: reiniciar o MCP no Claude Desktop para carregar as descrições corrigidas; então testar solicitando explicitamente registro de presença no Habblaud.

## 2026-10-13 — Preparação da release AIOffice v1.1.0
- **Versão/changelog**: versão raiz preparada para `1.1.0`, com notas em pt-BR sobre OMP, envio de mensagens, leitura do terminal/histórico e limites reais das integrações.
- **Distribuição OMP**: a extensão antes instalada apenas na máquina do usuário foi adicionada ao repositório, junto com `omp:install`, `omp:status` e `omp:uninstall`; documentação de instalação atualizada.
- **Validação**: typecheck raiz e do app, build, i18n, importação Bun, status do instalador e health check passaram. O build mantém o aviso de bundle acima de 500 kB; a checagem i18n lista 10 chaves antigas sobrando por idioma. O envio real ainda depende de reabrir uma sessão OMP.
- **Publicação**: preparar commit, tag e release `v1.1.0` no GitHub após os gates locais. A validação de envio real depende de reabrir uma sessão OMP.

## 2026-10-13 — Robustez da ponte global OMP
- **Causa confirmada**: a sessão ativa começou antes da atualização do arquivo global. Além disso, `followUp` pode deixar a mensagem parada quando o OMP está ocioso.
- **Correção**: timer gerenciado pelo OMP (com fallback protegido), atualização do ID em troca/branch, `sendUserMessage` sem `deliverAs`, fallback `sendMessage` removido e ACKs repetidos em falha de rede.
- **Verificação**: import/transpilação Bun passou; snapshot mantém `canMessage` ausente porque o processo atual precede o arquivo. Sem enviar prompt nem interromper processo OMP ativo.
- **Próximo passo**: reabrir uma sessão OMP e confirmar a entrega real pela interface. Decisão registrada em `DEV/ADR/ADR-0001-omp-message-delivery.md`.

## 2026-10-13 — Correções da auditoria ampla e ativação local
- **Interface**: identidade OMP registrada para busca/filtro, chips e histórico passam a exibir nomes de provedores sem restringir a Codex, ajuda explica OMP e cartões de uso ficam limitados às fontes que têm dados reais.
- **OMP**: scanner de atividade e terminal reconhecem `toolCall`/`toolResult`; histórico de sessões OMP foi integrado; a extensão global chama a API interativa `sendUserMessage` e só confirma a mensagem após o resultado da chamada.
- **Entrega**: mensagens de extensões ficam pendentes até ACK; só agentes com polling recente são mostrados como alcançáveis. Removido o registro duplicado que classificava OMP como Claude.
- **Salas**: caminhos Windows são canonizados para agrupar a mesma pasta sem alterar o caminho exibido.
- **Integrações**: Claude Code, Codex e OMP são as fontes iniciadas. Devin, Antigravity, OpenCode, Freebuf e Gemini CLI continuam sem integração fim a fim; conexões MCP não representam sessões de CLI.
- **Verificação**: `npm run typecheck`, `npm run i18n:check`, `npm run build` e `git diff --check` passaram. Não rodei testes automatizados nem enviei prompt de teste.
- **Ativação**: Habblaud foi reiniciado em `127.0.0.1:4747` após a compilação. A extensão global OMP foi atualizada em `~/.omp/agent/extensions/aioffice-bridge.ts`; sessões OMP já abertas precisam ser reabertas para carregar a versão nova. O envio ao vivo aguarda o teste do usuário.
- **Inspeção ao vivo**: após a build final, a tela confirmou 8 salas, 17 agentes e 9 sessões OMP; o filtro, selo `OMP` na gaveta/terminal e conversa no terminal apareceram. O composer continua desabilitado até a sessão OMP reabrir e fazer polling.

## 2026-10-13 — Auditoria ampla da interface
- **Escopo**: escritório, busca/filtros, gaveta, mensagens, terminal, histórico, feed, Meu dia, timelapse, uso, configurações, ajuda, acessibilidade e responsividade.
- **Resultado**: relatório `DEV/UI-AUDIT-2026-10-13.md` prioriza identidade/filtro OMP, diferença entre parser de atividade e terminal, falta de histórico/ajuda OMP, salas duplicadas/temporárias e necessidade de estado de saúde por provedor.
- **Evidência**: interface desktop observada em `127.0.0.1:4747`, com várias salas e agentes ativos. Não houve envio de mensagem nem testes nesta etapa.
- **Próximo contexto**: ativar a build em janela segura e validar OMP ao vivo; depois fechar o escopo de provedores e aplicar a paridade por capacidades.

## 2026-10-13 — Corrigir disponibilidade de mensagens OMP
- **Problema Reportado**: A interface mostrava uma sessão OMP ativa como apta a receber mensagens, mas o envio expirava sem que a sessão buscasse a caixa de entrada.
- **Causa Raiz**: `canMessage` considerava qualquer agente presente alcançável, sem exigir um polling recente do inbox. Além disso, a implementação antiga do OMP apenas acrescentava linhas ao transcript JSONL, sem entregar o texto como prompt interativo.
- **Correção**: A disponibilidade de Claude/OMP agora depende de polling recente; Codex usa o estado da própria bridge. A escrita passiva no JSONL foi removida. O painel distingue a extensão OMP desconectada e desabilita o envio quando a sessão não está alcançável.
- **Validação**: `npm run build` concluiu. `npm --prefix apps/office-web run i18n:check` terminou com um aviso preexistente de normalização CRLF em um texto longo de `scripts/statusline-install.ts`; as novas mensagens estão traduzidas. `git diff --check` concluiu sem erros.
- **Limite operacional**: O servidor Habblaud em execução não foi reiniciado para evitar interromper sessões ativas. A nova build ainda não está carregada pelo servidor nem foi validada enviando mensagem à sessão OMP.

## 2026-10-13 — Execução Direta de Mensagens no Terminal do OMP (Two-Way Flow)
- **Problema Reportado**: A mensagem enviada pela interface do AIOffice para um agente rodando no OMP mostrava sucesso na web, mas não executava como prompt dentro da janela do terminal onde o `omp` estava rodando.
- **Causa Raiz**: O terminal do `omp` roda como TUI interativo e não observa novas linhas adicionadas passivamente ao arquivo `.jsonl`. Ele espera receber eventos de input pela API de extensão `pi.sendUserMessage(text)`.
- **Solução Implementada**:
  1. Criada a extensão global do OMP em `~/.omp/agent/extensions/aioffice-bridge.ts`. O `omp` carrega automaticamente extensões dessa pasta em todas as sessões.
  2. A extensão escuta `session_start` e consulta `POST /api/mod/inbox` a cada 1.5s buscando novas mensagens enviadas pelo AIOffice para o ID daquela sessão.
  3. Ao receber uma mensagem, a extensão chama `pi.sendUserMessage(msg.text)`, injetando o prompt diretamente no fluxo ativo do terminal do OMP!
  4. A extensão confirma a execução via `POST /api/mod/inbox/ack` e o Habblaud marca a mensagem como `delivered`.
- **Verificação**:
  - Testado o ciclo completo com envio de mensagem, captura pelo inbox da sessão e retorno de confirmação ACK.
  - Suíte `npm run verify` com 21/21 testes passando.

## 2026-10-13 — Auditoria da interface e conversa OMP
- **Problema Reportado**: O terminal ao vivo do OMP abria vazio; outras áreas também davam destaque apenas a Claude e Codex.
- **Causa Raiz**: O leitor comum reconhecia registros `user`/`assistant` do Claude, enquanto o OMP usa `type: message`, `message.role` e blocos `toolCall`/`toolResult`. O rótulo do terminal também tratava qualquer provedor diferente de Codex como Claude.
- **Correção**: Adicionado parser OMP para prompt, resposta, raciocínio, chamada e resultado de ferramenta; o painel reusa os mesmos componentes. O nome do provedor vem do mapa central de provedores.
- **Auditoria**: Claude Code, Codex e OMP são as únicas fontes iniciadas hoje. Devin, Antigravity, OpenCode e Freebuf têm tipos/adaptadores mas não estão ligados; MCP de Cursor/Windsurf/Claude Desktop/Antigravity não é ingestão de CLI. OMP também falta nos filtros, histórico, ajuda e métricas de uso.
- **Validação**: `npm run build` e `git diff --check` passaram. Não foram executados testes. Habblaud não foi reiniciado porque há várias sessões trabalhando; a renderização ao vivo permanece pendente.
- **Próximo passo**: Ativar o build em reinício seguro e definir a lista de CLIs-alvo para fechar a cobertura das outras superfícies.

## 2026-10-13 — Central de trabalho e melhorias transversais
- **Entrega**: adicionados a Central de trabalho por projeto, fila de atenção para esperas/erros recentes, catálogo de integrações por capacidade e biblioteca com seis modelos de workflow (bug, funcionalidade, revisão, testes, release e pesquisa).
- **Navegação**: filtro independente por ferramenta, busca mais clara, histórico por ferramenta e ajuda atualizados; o rótulo superior agora identifica a conexão SSE do servidor, sem sugerir que cada extensão está conectada.
- **Precisão**: estados da bridge MCP do Claude Desktop Chat/Cowork explicam o acionamento explícito; Devin, Antigravity, OpenCode e Freebuf aparecem como incompletos. Não foram ativados porque os módulos existentes presumem um formato comum de transcript e incluem escrita direta nele sem validação por CLI.
- **Autonomia**: os templates só montam e copiam um rascunho revisável; a fila de atenção apenas leva ao agente. Nenhuma mensagem, aprovação ou execução é disparada por esses controles. No CLI, o executor via Orquestrador-Maestro agora exige `--maestro-fallback`; esse caminho explícito mantém as escritas automáticas dos artefatos de demonstração.
- **Traduções**: novas chaves em inglês, espanhol e francês; o catálogo usa pluralização natural nas quatro línguas.
- **Verificação**: build raiz e do cliente/servidor passou; typecheck do Habblaud passou; 100 arquivos de teste do Habblaud (1.217 aprovados, 10 ignorados) e 22 testes do workspace passaram; `i18n:check` não aponta textos sem tradução (2.185 por idioma); `git diff --check` passou, com avisos existentes de normalização LF/CRLF.
- **Limite operacional**: a nova interface foi conferida após recarregar a aba local e em largura desktop/celular. O serviço backend não foi reiniciado nesta rodada para preservar sessões ativas; alterações do servidor só entram em vigor após reinício seguro. Nenhuma mensagem de teste foi enviada.

## 2026-10-13 — Evolução visual do Habblaud
- **Direção aprovada pelo usuário**: manter o pixel-art atual e oferecer variedade tanto nos cenários do escritório quanto nas cores dos painéis.
- **Interface**: adicionadas as paletas Noite, Mata, Âmbar e Alto contraste; os cenários Jardim, Aurora e Pôr do sol juntam-se a Original, Natal e Halloween. Seletor reorganizado em grades legíveis, com amostras de cor, navegação por setas e paletas independentes do cenário.
- **Visibilidade**: painéis mais opacos, linhas e textos auxiliares mais claros, hierarquia e espaçamento refinados; alto contraste disponível sob demanda. A marca do topo agora cabe sem corte em celulares estreitos.
- **Pixel art**: novos props de flores, cristais e sol; paredes, tapetes, luzes e janelas recebem cores/motivos próprios por cenário.
- **Verificação**: `typecheck`, `build`, `i18n:check` e `git diff --check` passaram. QA visual em simulação entre 320 e 1440 px: sem overflow horizontal, erro de console ou controles sem nome. Capturas e relatório foram salvos em `apps/office-web/.frontend-excellence/after/`.
- **Operação**: Vite de QA em porta separada; backend e sessões locais em execução não foram reiniciados ou alterados.

## 2026-10-13 — Calendário e programação automática de temas
- **Mudança**: o cenário automático agora aplica temas para Ano-Novo, Carnaval, Páscoa, Dia dos Namorados, Festa Junina e Independência, além de manter Halloween e Natal. O calendário trata datas móveis e usa o fuso local.
- **Seletor manual**: os seis cenários comemorativos também aparecem na grade principal e podem ser fixados sem depender do calendário automático.
- **Configuração**: preferências persistidas incluem liga/desliga das datas comemorativas e quatro horários configuráveis com um tema por faixa; eventos têm prioridade. Timelapse acompanha a data/hora reproduzida.
- **Visual**: cenários comemorativos receberam paletas e motivos pixel-art próprios; o painel de configurações se adapta e rola em telas menores.
- **Verificação**: typecheck, build, i18n e QA visual passaram em 390/768/1280/1440 px; 320 px conferido sem overflow. Testes automatizados não foram executados.

## 2026-10-14 — Diagnóstico de atualização automática do desktop
- **Causa visível**: `serverEnvironment()` força `HABBLAUD_UPDATE_CHECK=0`; a API da instância instalada confirmou estado `off` e o log explica a mesma configuração.
- **Causa da instalação**: o updater Electron está desativado para builds Windows sem assinatura/publisher; o executável instalado não tem assinatura e a release `v2.1.0` só publica o setup, sem manifesto `latest.yml` ou blockmap.
- **Estado GitHub**: `origin/main` e o checkout limpo separado estão no commit `01e59b3`/`v2.1.0`; o desktop e a candidata `2.2.0` existem apenas na árvore local modificada. Não apareceram secrets/variables de signing no escopo do repositório; secrets de organização não foram inspecionados.
- **Limite da rodada**: investigação somente leitura; nenhum código de updater, release, tag, commit ou publicação foi alterado. Requisitos e evidências em `DEV/DESKTOP.md` e `DEV/VERIFY.md`.

## 2026-10-14 — Atividades e linha do tempo detalhadas para o OMP (oh-my-pi)
- **Problema Reportado**: Nas atividades (feed) e na linha do tempo do agente OMP (Jorge), aparecia repetidamente apenas o nome cru da ferramenta e conclusão genérica ("bash", "bash terminou", "read", "read terminou", "glob", "glob terminou"), sem detalhamento em português como acontece no Claude ou Codex.
- **Causa Raiz**:
  1. `OmpSource.processSessionFile` gerava texto fixo igual ao nome da ferramenta (`c.name`), sem interpretar os argumentos (`command`, `path`, etc.) nem os intents (`i`/`intent`).
  2. Em `toolResult`, gerava forçadamente a mensagem `{toolName} terminou` para todo retorno com sucesso, poluindo a linha do tempo e balão com repetições.
  3. As mensagens de `user` (prompt), `thinking` e `text` do assistente não alimentavam a linha do tempo de forma encadeada e com histórico incremental; apenas a última linha sobrescrevia o estado.
  4. Métricas e estatísticas do OMP (chamadas de ferramenta, tokens in/out, modelo, custos e tarefas do `todo`) não eram repassadas para o `office.applyTranscript`.
- **Correção**:
  - Criada a função `describeOmpTool` mapeando todas as ferramentas do OMP (`bash`, `read`, `write`, `edit`, `glob`, `grep`, `task`, `todo`, `eval`, `web_search`, `ask`, `wait`, além de URIs internas `pr://`, `issue://`, `skill://`, etc.) para atividades legíveis em português, com ícones adequados (`🌿`, `📖`, `✏️`, `📝`, `🔎`, `👥`, `✅`, `🌐`, etc.) e detalhamento via `describeCommand` e `describeTool`.
  - Removida a emissão de `{toolName} terminou` em `toolResult` de sucesso, alinhando com a experiência do Claude Code e Codex. Apenas erros (`isError: true`) emitem atividade de alerta (`⚠️ Erro em {toolName}: {motivo}`).
  - Implementado tracking incremental de sessões OMP (`OmpSessionTracker`), evitando reprocessamento redundante, alimentando `describePrompt`, `SPECIAL.think()`, chamadas de ferramentas e respostas com seus timestamps reais.
  - Carga inicial (`live: false`) popula o histórico e linha do tempo sem disparar spam de avisos no feed ao vivo; eventos subsequentes entram ao vivo.
  - Integração com `office.applyTranscript` para preencher chamadas de ferramenta, tokens de entrada/saída, custo, modelo e tarefas do `todo`.
  - Atualizadas traduções em EN, ES e FR e adicionada suíte de testes unitários dedicada em `apps/office-web/server/sources/omp/source.test.ts`.
- **Verificação**:
  - Suíte completa de testes (`npm --prefix apps/office-web test`): 105 arquivos, 1.256 testes passando (incluindo os 7 testes dedicados do OMP).
  - Validação de i18n (`npm --prefix apps/office-web run i18n:check`): 2.382/2.382 textos traduzidos (100%).
  - Build do cliente e servidor (`npm run build`): concluído com sucesso.

## 2026-10-14 — Corrigir detecção de alterações em arquivos no Windows e preparar v2.2.1
- **Causa**: duas execuções do workflow `v2.2.0` falharam em testes Windows quando registros Claude e transcripts OMP mudaram sem novo `mtime`; a segunda falha ocorreu no append OMP, antes de criar instalador/release.
- **Correção**: `RegistryReader` compara o JSON lido, preservando o último estado válido se o arquivo estiver parcial. `OmpSource` usa tamanho junto ao mtime para detectar bytes novos. Testes de regressão mantêm o mtime fixo.
- **Versão/publicação**: `v2.2.0` permanece como tag sem release; candidata corrigida `v2.2.1`, sem asset público ainda. `main` contém a integração base; este patch aguarda commit, push e workflow estável.
- **Verificação**: três suítes focadas, 47/47; `npm run desktop:verify` aprovado após `npm ci`: 22 root, 1.257 web aprovados/10 ignorados, 14 desktop, typechecks, build e i18n. Restam dry-run/diff check final, envio à `main` e validação Actions de `v2.2.1`.

## 2026-10-14 — Publicar AIOffice v2.2.1
- **Entrega**: commit `3ac5d2e` enviado à `main`; helper oficial publicou a tag `v2.2.1` e Actions criou a release após sucesso no Windows.
- **Asset**: único arquivo `AIOffice-Setup.exe` (118.890.375 bytes), SHA-256 `ad5fbb76669fab9c0dfca69da2a98d9b6c0f10a84df53f4a549f0483f7f87ee3`; a API `/releases/latest` aponta para `v2.2.1`. Authenticode não configurado.
- **Verificação**: dry-run e diff check aprovados; `npm run desktop:verify` passou localmente e run `38620115438` concluiu com sucesso em 2m46s. A instalação `2.1.0` ainda precisa de atualização manual única.
