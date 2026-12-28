# VERIFY — AIOffice

## 2026-12-27 | AiOffice 3.x | README novo com telas e página do projeto em `site/` (Arquiteto, canal AiOffice)
- **Página com o servidor de verdade:** imagem montada com `site/Dockerfile` e aberta em `127.0.0.1`: página 200, `/saude` ok, CSS, script, imagens e vídeos 200 com o tipo certo, endereço inexistente 404. No navegador: 32 de 32 imagens carregadas, nenhuma quebrada, vídeo tocando, ampliação de imagem abrindo, nenhuma violação da política de conteúdo, nenhum estilo embutido. Contêiner e imagem do ensaio removidos.
- **Leitura em tela pequena (390 px), antes, com servidor simples:** sem rolagem lateral; topo, números, listas e figuras empilhadas certas.
- **Textos:** cada afirmação da página e do README conferida com o README anterior, o `CHANGELOG.md` e o código (`apps/desktop/cli.mjs` para a linha de comando).
- **Verificação do repositório** no pedido de integração: tipos, testes e montagem em Node 22 e 24 e CodeQL, tudo verde.
- **Coolify:** primeira publicação terminada a partir do ramo do pedido de integração; contêiner `running:healthy` pela checagem do próprio `Dockerfile` (`/saude`).
- **Não conferido:** a página aberta pelo endereço público (o registro de DNS de `aioffice.iapro.club` ainda não existia quando estas notas foram escritas); certificado HTTPS no endereço público; README visto no GitHub em celular; acesso pelo celular com aparelho e túnel de verdade (segue como na lista de paridade); telas do terminal e do histórico não foram fotografadas (só texto).

## 2026-12-27 | AiOffice 3.x | Versão 3.0.1 publicada e aplicativo do Fernando trocado (Arquiteto, canal AiOffice)
- **Publicação** (etiqueta `v3.0.1` em `94231e6`, fluxo `release-desktop.yml`): os quatro trabalhos com sucesso. Release `v3.0.1` marcada como a última, com `AIOffice-Setup.exe`, `AIOffice-Setup-Linux-x64.deb`, `AIOffice-Setup-Linux-x64.AppImage`, `latest-linux.yml` e `AIOffice-Chrome-Extension.zip`, cada um com SHA-256.
- **Quem está na 2.4.7 no Windows:** o código de atualização da própria 2.4.7 (`github-release-updater.mjs`, tirado do pacote 2.4.7) rodou contra a release de verdade: achou a 3.0.1, julgou maior que a 2.4.7, baixou 128.216.485 bytes e a conferência do SHA-256 deu verdadeiro. O instalador não foi aberto num Windows.
- **Quem está na 2.4.7 em AppImage:** `latest-linux.yml` com versão 3.0.1; o AppImage publicado tem o tamanho (130.783.186) e o SHA-512 que o arquivo anuncia. As janelas "Baixar" e "Instalar" da 2.4.7 não foram clicadas.
- **DEB publicado:** SHA-256 igual ao da release; aberto de uma pasta de usuário, fora da tela, em perfil descartável: central 3.0.1 respondeu e fechou sem sobra.
- **Troca nesta máquina (com o OK no cartão):** 2.4.7 fechada sem processo de agente embaixo dela; 3.0.1 em `~/.local/opt/aioffice`; lançador e atalho apontados para ela; `aioffice-2.4.7` intacta ao lado. A 3.0.1 abriu na sessão gráfica (janela na tela), central em 3.0.1 com as fontes Claude Code, Codex, OMP e Antigravity, 12 agentes listados, dados da 2.x aproveitados (`from-v2.json`). Ela se reconhece como cópia em pasta (`portable`).
- **Integrações de verdade:** as quatro `installed` na primeira abertura, sem clique. Três plugins do AIOffice no `claude` de verdade, ao lado dos da 2.x; `hooks.json` do Codex com `SessionEnd` (3 s) e `PermissionRequest` (35 s) apontando para a pasta estável; o comando do gancho de fim de sessão rodou nesta máquina com saída 0. O Codex de verdade (`codex-cli 0.180.0`, `hooks/list`, sem chamada de conta e sem cota) lista os dois ganchos, ligados, sem aviso nem erro, como **não confiados**.
- **Linha de comando do aplicativo instalado:** `aioffice status` e `aioffice integrations` responderam pela central do aplicativo (3.0.1, quatro integrações ligadas). Antes disso respondiam pela central de aceite antiga que eu mesmo tinha deixado na porta 4850; parei essa central.
- **Não conferido:** pedido de permissão de uma sessão real do Codex chegando à gaveta (depende da confiança em `/hooks`), mensagem em sessão real pelos plugins, instalador num Windows de verdade, AppImage 2.4.7 atualizando por clique, macOS, próxima atualização trocando a pasta sozinha.

## 2026-12-27 | AiOffice 3.x | Versão 3.0.1 preparada e pacotes do ensaio conferidos (Arquiteto, canal AiOffice)
- **Verificação completa** (`npm run desktop:verify`, Linux) com a versão 3.0.1 em todos os pacotes e na extensão, saída 0: extensão 54/54, central 202/202, tela 437/437 em 42 arquivos, central compilada 1/1, aplicativo 118 de 119 com 1 pulado.
- **Ensaio de publicação** (`workflow_dispatch` do `release-desktop.yml`, não publica nada) no ramo `v301`: os quatro trabalhos com sucesso (verificação no Windows, pacote Linux, pacote Windows, montagem dos arquivos). O teste de fumaça dos dois pacotes confirmou as integrações do OMP e do Antigravity ligando sozinhas ao abrir, desligadas depois de removidas e ligadas de novo sob pedido. O primeiro ensaio falhou porque a extensão do Chrome ainda estava em 3.0.0; corrigido.
- **Pacote Linux do ensaio (DEB 3.0.1) aberto de uma pasta de usuário**, casa descartável e ferramentas de mentira: `auto-app.mjs` e `auto-migrado.mjs` com saída 0 e os mesmos resultados do bloco abaixo (as quatro integrações ligadas sem clique, Codex junto; remoção lembrada; refeitas depois da troca de pasta; conteúdo de outros donos preservado).
- **Não conferido:** atualização de verdade saindo da 2.4.7 (precisa da versão publicada), instalador do Windows aberto por uma pessoa, macOS, AppImage.

## 2026-12-27 | AiOffice 3.x | Integrações ligadas sozinhas no aplicativo instalado, Codex junto (Arquiteto, canal AiOffice)
- **Verificação completa** (`npm run desktop:verify`, Linux), saída 0: extensão 54/54, central 202/202, tela 437/437 em 42 arquivos, central compilada 1/1, aplicativo 118 de 119 com 1 pulado. **812 passaram, 0 falharam, 1 pulado.** Testes novos: três na central (ligar sozinho e respeitar a remoção, inclusive depois de reabrir e depois de o executável mudar de lugar; memória ilegível e arquivo alterado por fora; sem ferramentas nada é gravado) e um no aplicativo (quem pede a ligação automática).
- **Pacote Linux montado desta revisão**, teste de fumaça fora da tela, saída 0: central, tela e terminal; ponte do Chrome; integrações: OMP e Antigravity ligaram sozinhos ao abrir, o gancho gravado rodou com o executável do pacote, os dois ficaram desligados depois de removidos e de reabrir o aplicativo, e ligaram de novo a pedido.
- **Ensaio no pacote** (`auto-app.mjs`, casa descartável, `claude`, `codex`, `omp` e `agy` de mentira, janela fora da tela), saída 0:
  - Ao abrir, sem nenhum clique: as quatro `installed` na versão 3.0.0; `hooks.json` do Codex, ganchos do Antigravity, extensão do OMP e os três plugins do Claude no lugar; sem memória de remoção. Na tela, os quatro cartões com "Remover" e o aviso novo.
  - Gancho do Codex: eventos `SessionEnd` e `PermissionRequest`, executável do pacote em modo Node, 35 s. Pedido de permissão: chegou à central e à gaveta do agente, botões travados no primeiro instante, "Recusar" devolveu `deny` com saída 0 e o pedido saiu da lista.
  - Reabrir sem mudar nada: as quatro seguem `installed` e nenhuma foi refeita (mesmas chaves de instalação).
  - `integrations remove codex --yes`: `missing`, `hooks.json` fora, memória com `codex`. Reabrir: Codex segue `missing`, as outras três ligadas. `integrations install codex --yes`: ligado de novo e a memória some.
  - Atualização simulada (aplicativo fechado, pasta do aplicativo trocada de nome, aberto da pasta nova): as quatro refeitas sozinhas, ganchos do Codex e do Antigravity apontando para a pasta nova, um só grupo do AIOffice no `hooks.json`; o pedido de permissão repetido pelo gancho novo funcionou igual.
  - Os programas de mentira `codex`, `omp` e `agy` não foram chamados; nenhum processo sobrou; pasta de teste apagada; regras, ganchos e extensão de verdade desta máquina com os mesmos tamanhos e datas.
- **Ensaio de quem vem da 2.4.7** (`auto-migrado.mjs`), saída 0: sem nenhum pedido, as quatro ligaram por cima do que a 2.4.7 e outros donos deixaram (chaves antigas do Antigravity iguais, gancho alheio do Codex em primeiro lugar, `config.toml` igual, loja e plugin antigos do Claude presentes, extensão do OMP da 2.4.7 trocada). Ao remover: tudo de volta byte a byte, menos o `hooks.json` do Codex, com o mesmo conteúdo reformatado.
- **Codex de verdade, sem conta e sem gastar cota** (`codex-cli 0.180.0`, pasta de configuração descartável): os ganchos gravados pelo instalador da central foram lidos pelo próprio Codex (`hooks/list` do `codex app-server`): `permissionRequest` (35 s) e `sessionEnd` (3 s), fonte "user", ligados, sem avisos nem erros, confiança **"untrusted"**. Ou seja: o Codex reconhece os ganchos e só passa a rodá-los depois que a pessoa confia neles em `/hooks`, uma vez. Esse passo é do Codex e o AIOffice não o pula.
- **Não conferido:** sessão real do Codex com conta (pedido de permissão de verdade até a gaveta), plugins do Claude com o `claude` de verdade, Windows com Claude e Codex, macOS. No Windows a parte automática de OMP e Antigravity roda no ensaio de release.

## 2026-12-27 | AiOffice 3.x | Rodada 2 integrada: integrações no pacote, linha de comando completa e conferência no aplicativo montado (Arquiteto, canal AiOffice)
- **Verificação completa** (`npm run desktop:verify`, Linux, cópia isolada com as duas entregas, o pacote e a linha de comando), saída 0: extensão 54/54, central 199/199, tela 437/437 em 42 arquivos, central compilada 1/1, aplicativo 117 de 118 com 1 pulado. **808 passaram, 0 falharam, 1 pulado.**
- **Pacote Linux montado desta revisão** (`linux-unpacked`): `resources/integrations` tem os 17 arquivos, incluindo as quatro pastas `.claude-plugin`. Teste de fumaça do pacote, saída 0: central subiu, tela carregou, terminal funcionando, ponte do Chrome ligando em segundo plano, janela a pedido e parar.
- **Ensaio da rodada 2 no pacote** (`rodada2-app.mjs`, casa descartável, programas `claude`, `codex`, `omp` e `agy` de mentira, janela fora da tela, porta 4852), saída 0:
  - Ao abrir: as quatro integrações `missing`, versão 3.0.0, nenhum arquivo de integração na casa e nenhuma pasta de recibos.
  - Tela, aba Ferramentas, bloco Integrações: quatro cartões com "Instalar". OMP: clique, pergunta de confirmação, arquivo ainda ausente; depois de confirmar, `installed` e a extensão no lugar. Remover pela tela, com confirmação: `missing` e arquivo fora.
  - Linha de comando: `integrations list` com a tabela; `install codex` sem `--yes` saiu com 2 e nada gravou; com `--yes` ligou Codex, Antigravity e Claude (três plugins, loja dentro da pasta de dados do teste). `remove` sem `--yes` saiu com 2; com `--yes` desligou os três. Nome desconhecido: saída 2 com aviso.
  - Ganchos: os comandos gravados usam o executável do pacote em modo Node. Um pedido de permissão enviado pelo gancho do Codex chegou à central e à gaveta do agente (cartão "Permissão na sessão original", ferramenta e entrada); os botões estavam travados no primeiro instante e destravaram sozinhos; "Recusar" devolveu `deny` ao gancho, com saída 0, e o pedido saiu da lista. O gancho do Antigravity rodou com saída 0.
  - Maestro pela linha de comando, com pasta de regras e npm de teste: estado, recusa sem `--yes`, `install --yes` em 17 s (versão 1.3.1 do NPM público, as três regras na pasta de teste), estado final `ok`.
  - Cotas: o agente Codex de teste apareceu ligado à conta dele. Celular: a entrada de aparelhos vem desligada no pacote, então o convite com histórico **não** foi aberto ali.
  - Os programas de mentira `codex`, `omp` e `agy` não foram chamados nenhuma vez. Nenhum processo sobrou; a pasta de teste foi apagada. Regras, ganchos e extensão de verdade desta máquina: mesmos tamanhos e datas antes e depois.
- **Ensaio de quem vem da 2.4.7** (`rodada2-migrado.mjs`, mesma forma, porta própria), saída 0: com a extensão do OMP tirada do pacote 2.4.7 instalado (a impressão digital bate com a que a central espera) e ganchos de outros donos no Codex e no Antigravity, as quatro integrações ligaram; o que já existia ficou (chaves antigas do Antigravity iguais, gancho alheio do Codex em primeiro lugar, `config.toml` igual, loja e plugin antigos do Claude presentes). Ao desligar: extensão do OMP, `hooks.json` do Antigravity, `config.toml` e estado do Claude idênticos byte a byte; o `hooks.json` do Codex voltou com o mesmo conteúdo, mas reformatado (recuo de duas casas).
- **Ensaios anteriores repetidos neste pacote**, saída 0 nos dois: `entregas-app.mjs` (aba Extensão, quadro de fontes, Replay nas listas) e `codex-app.mjs` (Codex na cena, subagente, perfis e cotas).
- **Não conferido aqui:** mensagem enviada da gaveta à sessão original no pacote (só o pedido de permissão foi), perguntas do Claude no pacote, convite com histórico e aba Histórico do celular no pacote, Windows e macOS com a pasta de integrações (fica para o ensaio de release), e qualquer coisa com conta, ferramenta, celular ou túnel reais.
- **Ensaios de release** (`workflow_dispatch`, nada publicado):
  - `52133001941` em `e53a06c`: **parou**. A verificação roda no Windows e o teste das sementes sociais falhou com `EPERM` ao apagar a pasta, deixando o arquivo de teste preso por 11 minutos; cancelado por mim. No Linux o mesmo teste passava.
  - `52134880271` em `df1d3f2`, depois da correção: **os quatro trabalhos passaram**. Verificação no Windows: extensão 54/54, central 183 de 199 com 16 pulados, tela 42 arquivos, aplicativo 102 de 118 com 16 pulados, 0 falhas. Pacote Windows e pacote Linux: central, tela, terminal, ponte do Chrome (com ícone criado) e a parte nova das integrações (nada instalado ao abrir; OMP e Antigravity ligados a pedido; gancho gravado rodou com o executável do pacote, no Windows pelo `runner.cmd`; os dois removidos).
- **Atenção ao que o Windows pula:** dos 16 testes da central pulados lá, 9 são os de instalar e remover integrações (usam programas de teste em shell). No Windows, portanto, só OMP e Antigravity foram conferidos, e só no pacote; ganchos do Codex e plugins do Claude no Windows **não foram conferidos**. macOS não entra na montagem e não foi conferido.

## 2026-12-27 | Central | Integrações sob pedido e vínculos da 2.x (Agentes)
- Linux, revisão `4110fa8`, HOME, dados, prefixo npm e programas descartáveis. `npm run typecheck -w @aioffice3/hub` e `npm run build:hub` concluídos. `npm test -w @aioffice3/hub` passou em 199/199, sem falhas ou pulos, incluindo 12 testes de integração e 2 de vínculos novos. `npm run test:built` passou em 1/1 separado.
- Exercitados origem local, recusas de extensão e encaminhamento, ausência de ferramenta, troca de porta, configuração preexistente, arquivo alterado, link, recibo inválido e provedor desligado. Com ferramentas falsas, testados fila e recusa no Codex, entrega e cota no Claude, resposta de pergunta, OMP e injeção no próximo pedido do Antigravity.
- Central compilada em 127.0.0.1 na porta 49136 com cópia externa dos modelos e quatro executáveis falsos. A consulta inicial mostrou quatro itens ausentes. Instalar e remover OMP passaram por 202 e `working`, com restauração byte a byte da extensão obtida de `origin/v2`.
- **C14 na tela**. Com dez sessões Codex fictícias e nomes no formato antigo, a gaveta Vida social de um personagem mostrou exatamente as duas amizades e as duas rivalidades previstas na 2.4.7. A leitura em série das dez gavetas excedeu o tempo do navegador. Em comparação separada das funções de vínculo e hash dos dois ramos, 496 pares sintéticos coincidiram (146 amizades, 51 rivalidades e 299 sem vínculo). Testes cobrem replay Claude ambíguo e arquivos antigos intactos.
- Sem contas ou terminais autenticados, botão de integração no pacote, Windows, macOS, celular, túnel ou comparação com a 2.4.7 instalada. A verificação de ganchos usou o executável de desenvolvimento, sem Electron empacotado.
## 2026-12-27 | AiOffice 3.x | Rodada 2 de telas: D16, D17, C02 (celular) e C16 (Integrações) sobre `4110fa8` (Design, canal AiOffice)
- Cópia isolada sobre `4110fa8`:
  - `npm run typecheck`: limpo em todos os workspaces (`@aioffice3/protocol`, `@aioffice3/hub`, `@aioffice3/office`).
  - `npm test -w @aioffice3/office`: **437/437 testes passando** em **42 arquivos** (11 novos cobrindo `original-channel.test.ts`, `settings-hub-integrations.test.ts`, `quotas.test.ts`, `remote/model.test.ts` e `mobile/model.test.ts`), 0 falhas.
  - `npm run build -w @aioffice3/office`: build desktop e build mobile (`dist/mobile`) verdes.
- Conferência real no navegador contra central descartável sintética em `127.0.0.1:4923` (tela principal) e `127.0.0.1:4924` (página móvel com a mesma CSP de `apps/hub/src/mobile.ts`; portas fora de 4850–4859; sem conta real, sem tocar na 2.4.7 nem em dados pessoais; servidor encerrado e abas fechadas ao final):
  - **D17 / C15 (Cotas em `1360×900 px` e `390×844 px`):** cartões exibiram `Claude 1` → `Agente Alpha`, `Claude 2` → `Agente Delta`, `Codex Trabalho` → `Agente Beta`, e a seção "Agentes por conta" listou todos os quatro agentes, incluindo `Agente Gamma` como `Sem vínculo de cota`. Zero estouro horizontal (`cardOverflow: false`, `pageOverflow: false` nos dois tamanhos).
  - **D16 / C07 / C08 (Gaveta da sessão original em `1360×900 px` e `390×844 px`):**
    - `Agente Alpha` (com cópia + ponte original + `AskUserQuestion`): começou em `Destino: cópia da conversa`, trocou para `Destino: sessão original`, enviou por `POST /api/messages` (UUID) com recibo evoluindo `queued` → `delivered` por `GET /api/messages/:id` sem reenvio; botão `Enviar respostas` ficou desabilitado até todas as perguntas estarem respondidas e enviou `POST /api/permissions/orig-req-q1/decision` com `behavior: 'answer'` e índices + `other` corretos.
    - `Agente Beta` (sem ponte de mensagem, mas com pedido `Bash` pendente): não ofereceu "Enviar à sessão original", exibiu o pedido `Bash` com JSON integral em texto puro e enviou `behavior: 'allow'` apenas após clique explícito.
    - `Agente Gamma` (OMP sem cópia, presente em `original.agents`): exibiu compositor direto para `Destino: sessão original` com botão `Enviar à sessão original`. Zero estouro em `1360 px` e `390×844 px`.
  - **C02 (Celular desktop em `1360 px` e `390×844 px` + página do celular em `390×844 px`):** opção de histórico começou desmarcada (`checked: false`); marcada, enviou `POST /api/remote/invite { level: 'view', history: true }`, mostrou código com aviso de histórico e selo `com histórico` no aparelho pareado. Na página móvel (`390×844 px`, `scrollWidth: 381 <= 390`), pareamento com `history: true` liberou a aba `Histórico`, filtrou pela busca `"cotas"` e abriu a sessão encerrada com selo `Só leitura` e 0 caixas de envio.
  - **C16 (Configurações > Ferramentas > Integrações em `1360 px` e `390×844 px`):** aviso explícito de que nada é instalado sozinho, 4 integrações exibidas com seus estados; clique em `Instalar` abriu confirmação sem disparar POST (`state` continuou `missing`); após clicar `Confirmar: Instalar`, recebeu `202` (`working`) e consultou novamente até `installed` (`v1.2.0`). Zero estouro nos dois tamanhos. Tratamento de `404` e `409` validado em `settings-hub-integrations.test.ts`.
- **Não conferido:** central real do Agentes com `/api/integrations` em execução no pacote instalado, plugins/ganchos reais em sessões autenticadas de Claude/Codex/OMP/Antigravity, contas reais simultâneas (C15), celular físico via túnel real, leitor de tela, Windows/macOS e comparação lado a lado com a 2.4.7 instalada.

## 2026-12-27 | AiOffice 3.x | Entregas de Design, 3D e Agentes integradas; ponte no Windows conferida no ensaio (Arquiteto, canal AiOffice)
- `npm run desktop:verify` no ramo com as três entregas, saída 0: extensão 54/54, central 185/185, tela 426/426 (40 arquivos), central compilada 1/1, aplicativo 111 de 112 (1 pulado: o teste do arquivo `.bat`, que só roda no Windows). **777 passaram, 0 falhas, 1 pulado.**
- Aplicativo montado no Linux (`npm run desktop:build`), fora da tela, perfil descartável:
  - `node scripts/desktop-smoke.mjs linux`, saída 0: central, tela, terminal e ponte.
  - `ensaio/entregas-app.mjs`: aba Extensão com o estado vindo do aplicativo; quadro de integrações sem prometer MCP; Replay ligado muda os contadores e a lista do topo para o instante reproduzido e volta ao vivo.
  - `ensaio/codex-app.mjs`, com sessões de Codex **inventadas** em dois perfis: a central listou 3 agentes de Codex com códigos diferentes (duas contas e um subagente ligado a quem o chamou, só para observar); `npm test` e `npx vitest run` saíram na cena com o ícone de testes, `ls -la` com o de terminal, depois a ampulheta com o tempo; o subagente apareceu sentado com o selo SUB; as cotas vieram separadas por perfil; o canal da sessão original respondeu vazio, sem erro.
- **Ensaio de release** (`workflow_dispatch`, não publica nada):
  - Na `main` (`3a9b712`): **falhou** no Windows, no passo da ponte ("O AIOffice foi chamado, mas não respondeu a tempo"), sem registro para ler.
  - No ramo, com a pasta de dados do teste indicada: os quatro trabalhos passaram.
  - No ramo, com a ponte rodando também com a pasta normal do aplicativo no Windows: os quatro passaram e o Windows imprimiu a ponte funcionando nas duas formas (ligar em segundo plano, janela a pedido, parar, ícone criado).
  - **Causa da falha na `main`:** o teste misturava a pasta de dados de verdade do sistema com variáveis de ambiente apontando para pastas temporárias, situação que nenhuma pessoa tem. Com a pasta coerente (a de teste ou a normal), passa. A causa exata dentro do aplicativo não foi isolada.
- **Não conferido:** os plugins e as pontes do Agentes ligados de verdade (ainda não vão no pacote); a gaveta e o painel de cotas ligados aos contratos novos; Codex e Claude de verdade com dois perfis; a ponte num Windows de verdade com Chrome; macOS; as mudanças do 3D no pacote além dos testes automáticos.
## 2026-12-27 | AiOffice 3.x | Segundo plano com ícone e ponte da extensão do Chrome (A7, A11) (Arquiteto, canal AiOffice)
- `npm run desktop:verify` no código final, saída 0: extensão 54/54, central 169/169, tela 411/411, central compilada 1/1, aplicativo 110 de 111 (1 pulado: o teste do arquivo `.bat`, que só roda no Windows). **745 passaram, 0 falhas, 1 pulado.**
- Aplicativo montado no Linux (`npm run desktop:build`), fora da tela, perfil descartável:
  - `node scripts/desktop-smoke.mjs linux`, saída 0: central, tela e terminal como antes; ponte: ligar sem janela, janela a pedido e parar.
  - `ensaio/ponte-app.mjs`: ligado em segundo plano, 0 janelas; segundo pedido não muda nada; abrir, 1 janela; fechar a janela, central segue ligada; abrir de novo; parar, central fora; parar sem nada ligado sai sem ligar nada; no modo normal, fechar a janela encerra.
  - `ensaio/chrome-ponte.mjs`, **navegador de verdade** (Chromium de teste 156, extensão carregada da pasta, ajudante chamado pelo canal oficial do Chrome), em rede isolada, 3 rodadas iguais: abrir o painel ligou o aplicativo sem janela e o painel mostrou "AIOffice 3.0.0 conectado"; "Abrir AIOffice" abriu 1 janela; "Parar AIOffice" encerrou e o painel passou a oferecer "Ligar em segundo plano"; esse botão ligou de novo; parar no fim; 5 chamadas do ajudante, todas com a origem da extensão oficial.
- **Achado no ensaio e corrigido:** fora da tela, o aplicativo caía logo depois de ligar em segundo plano, ao tentar desenhar o ícone sem tela. Agora o ícone não é criado nesse caso.
- **Desvio do caminho real no ensaio com navegador:** o ajudante foi registrado à mão no perfil temporário e chamou o aplicativo por um atalho que acrescenta as opções de rodar fora da tela.
- **Não conferido:** nada disto no Windows (registro pelo instalador, arquivo `.bat`, ajudante chamando o `AIOffice.exe`, ícone); o ícone e o menu dele numa tela de verdade; o painel preso na lateral de um Chrome comum; macOS.
## 2026-12-27 | AiOffice 3.x | D11, A11 (tela), D01 e D07 sobre `9701fa4` (Design, canal AiOffice)
- Base isolada em `9701fa4`, Node local:
  - `npm test -w @aioffice3/office`: **418/418 testes passando** em **40 arquivos** (7 novos em `replay-source.test.ts`, `settings-extension.test.ts` e `settings-integrations.test.ts`), 0 falhas.
  - `npm run typecheck`: limpo em todos os workspaces (`protocol`, `hub`, `office`).
  - `npm run build`: build desktop + mobile (`apps/office`) e `apps/hub` verdes.
- Conferência real no navegador (`openbot_browser`) contra central descartável sintética em `127.0.0.1:4893` (4 agentes ao vivo, 3 contas de cota, Terminal, Celular, Sobre, dia sintético de replay com 3 quadros incluindo `end: true`; servidor encerrado e aba fechada ao fim; 2.4.7 e dados do Fernando não tocados):
  - **D01 (barra superior comprimida da `main` em Ver e Montar, pior caso):**
    - `761 px`: Montar 16 botões (`slot` 482/482), Ver 14 botões (`slot` 482/482) — **0 escondidos**.
    - `1360 px`: Montar 16 botões (`slot` 559/559), Ver 14 botões (`slot` 559/559) — **0 escondidos**.
    - `1906 px`: Montar 20 botões (`slot` 913/913), Ver 18 botões (`slot` 913/913) — **0 escondidos**.
    - `2560 px`: Montar 20 botões (`slot` 1420/1420), Ver 18 botões (`slot` 1420/1420) — **0 escondidos**.
  - **D11 (replay nas listas do topo):** antes: Agentes `4`, Precisam `1`, salas `Projeto Alpha 2 · Recepção 1 · Copa 1`. No quadro 0 (`09:00`): Agentes `2`, Precisam `1` (`Replay (09:00)`), salas `Projeto Alpha 1 · Recepção 1` (`Copa` vazia), gaveta Agentes só com `Claude Code · Projeto Alpha` e `Codex · Projeto Alpha` (sem ao vivo), Fila de atenção com relógio do replay. No quadro `end` (`09:30`): Agentes `0`, Precisam `0`, salas todas vazias. Ao clicar "Voltar ao vivo": Agentes `4`, Precisam `1`, salas iguais ao início, Atividade e gaveta Agentes com 0 sobras de replay.
  - **A11 (aba Extensão):** aviso claro de modo navegador, botões "Baixar AIOffice de computador", "Baixar extensão (.zip)", "Ver guia oficial do Chrome", 5 passos, copiar `chrome://extensions` e nota da 2.x; 0 estouro horizontal em 1360 px e 390×844 px. Contrato opcional `getChromeExtensionState`/`repairChromeExtensionHost`/`onChromeExtensionState` validado em teste unitário (`settings-extension.test.ts`).
  - **D07 (quadro "O que cada fonte oferece"):** 4 provedores (`Claude Code`, `Codex`, `OMP`, `Antigravity`) × 6 capacidades, Clientes MCP e Integrações incompletas (`OpenCode`, `Devin`), 0 códigos internos visíveis, 0 estouro em 1360 px e 390×844 px.
  - **D18 (mobile `390×844 px`):** Configurações > Ferramentas (`0` px estouro), Configurações > Extensão (`0` px estouro) e barra Replay (`0` px estouro).
- **Não conferido:** ponte real da extensão no aplicativo empacotado (A11 — Arquiteto), quadro de integrações e replay no aplicativo empacotado, replay de um dia real, contas simultâneas/reais (C15), perguntas da sessão original (C08), versão publicada para "Baixar"/"Instalar" (D06), contraste da fita neon no Cyberpunk/Fliperama (3D), celular físico, leitor de tela, Windows/macOS e comparação lado a lado com a 2.4.7 instalada.
## 2026-12-27 | AiOffice 3.x | Restos da cena fechados: agente fixado, neon do letreiro, desenho próprio sentado (3D, canal AiOffice)
- Cópia própria em cima de `9701fa4`: tela **419/419** em 37 arquivos (eram 411), tipos limpos, build do computador e do celular verdes. Extensão, central e aplicativo não foram rodados: nada mudou neles.
- **Agente fixado:** na tela, com projeto inventado sem sala: o colega foi para a sala automática e o fixado ficou na Reunião; solto, foi também.
- **Letreiro à noite, medido na tela (contraste típico / pior décimo):** Cyberpunk 4,0/2,3 → 6,7/4,2; Fliperama 2,2/1,5 → 4,5/3,2. O tema Loft não piorou.
- **Desenho próprio, com o manequim de teste:** ao lado de um boneco comum em cadeira, sofá, banqueta, puff e banco, de 4 lados: mesma altura, coxas no assento, pés no chão. Pia e fliperama vistos de 3 lados: dois braços.
- **Pedido de 26/12, repetido no aplicativo de desenvolvimento com agentes inventados:** pingue-pongue sempre com dois, um de cada lado, bola com sombra, plateia; fliperama termina com recorde ou quase; mãos lavadas com água e espuma.
- **Codex inventado:** `npm test` mostra o ícone de testes, `No terminal: npm run build` mostra terminal; subagente com selo SUB senta ao lado de quem o chamou.
- **Não conferido:** aplicativo empacotado; Codex real; PR e CI reais; lado a lado com a 2.4.7; personagem com desenho próprio de verdade (o projeto não tem nenhum); celular real.
## 2026-12-27 | Perfis e sessão original (Agentes, base `9701fa4`)

- Linux, Node 22.23.4, clone isolado, perfil temporário e programas de teste. `npm test -w @aioffice3/hub` passou 185/185, sem falhas ou pulos. `npm run typecheck -w @aioffice3/hub` e `npm run build -w @aioffice3/hub` passaram. `npm run test:built` passou 1/1 em cópia da mesma base com a tela compilada e o novo `server.mjs`.
- C04, C11, C12 e C15. Navegador na tela da base, central em 127.0.0.1:49821 com dados sintéticos. Filtros de dois perfis Claude e dois Codex mostraram 1, 1, 2 e 1 agentes. Filho sob o pai e comando `No terminal: npm test` visível. Painel com quatro leituras distintas. Cruzamento das respostas no navegador encontrou uma cota para cada um dos cinco agentes. Em teste separado, quatro perfis com o mesmo identificador de sessão deram quatro destinos e três cotas, pois dois perfis Claude compartilhavam assinatura. Cache de outra conta descartado.
- C05 a C08. `original.test.ts` cobriu OMP com API simulada, processo de evento Antigravity, executável Codex falso, destino ambíguo, concorrência, recibo após reinício, recusa, escolha, vencimento e bloqueio de acesso indevido. Ensaio na central compilada com `git show origin/v2:apps/office-web/mod/...` para `habblaud-mensagens/hooks/register.ts`, `habblaud-permissoes/hooks/permission-hook.mjs` e `habblaud-codex/hook.mjs`. O plugin de mensagens com interface simulada submeteu uma vez em duas consultas. Com duas sessões Claude indistinguíveis a pergunta ficou no terminal. Com destino único, a escolha voltou ao Claude e a recusa ao Codex.
- C02. Na central compilada e na porta local 49822, convite sem histórico recusou a leitura (403) mesmo com solicitação do aparelho. Convite habilitado permitiu buscar e abrir uma sessão de ontem em leitura (200), revogação voltou a bloquear (403) e arquivo permaneceu idêntico. Testes também excluíram sessões ativas por lista e ID e revogaram durante a consulta. Portas de teste encerradas.
- O navegador foi conferido antes dos últimos ajustes de cache, validação de sessão e histórico remoto. A suíte, o teste compilado e os ensaios com plugins e aparelho simulado foram repetidos depois. Sem D16/D17 novas, pacote instalado, autenticação real, Maestro com subagentes reais, túnel público, celular físico, PR e CI reais, relações sociais migradas ou Windows. C14 e C16 aproveitam registros anteriores de carteira e da aba Ferramentas. Nenhuma cota de IA usada nos ensaios.

## 2026-12-27 | AiOffice 3.x | Replay na cena e sala automática integrados; barra do Replay ligada à cena (linhas 14 e 17, D11) (Arquiteto, canal AiOffice)
- `npm run desktop:verify` no código final, saída 0: extensão 51/51, central 169/169, tela 411/411 (37 arquivos), central compilada 1/1, aplicativo 101/101. **733 testes, 0 falhas, 0 pulados.**
- Pacote `.deb` montado do mesmo código, saída 0. Ensaio `ensaio/cena-app.mjs <deb>`, saída 0: aplicativo empacotado, janela fora da tela, perfil descartável, dia inventado de 39 quadros (dois projetos, três agentes, uma hora vazia e um salto de 50 minutos), central na 4852.
  - **Antes:** 5 figuras de agora, cena em Montar. **Ao iniciar:** cena passa para Ver, moldura de passado, 2 figuras, todas do passado, nenhuma de agora.
  - **Pausa:** ritmo da cena 0 e a barra parada por 2,5 s. **Velocidades tocando:** ritmo 6 em 60×, 10 em 180×, 16 em 600×; pausado, 0 nas três.
  - **Relógio:** a hora da cena igual à do quadro da barra em todas as leituras (início, pausa, três velocidades, hora vazia, depois do salto, volta no tempo, fim do dia).
  - **Hora vazia:** 0 figuras e o aviso "Ninguém no escritório nesta hora." à vista. **Fim do dia:** para no quadro 39/39, botão volta a "Reproduzir".
  - **Voltar ao vivo:** barra some, moldura some, 5 figuras de agora, nenhuma do passado. Arquivo do dia intacto, nenhuma pergunta do aplicativo, 0 processos sobrando, pasta temporária apagada.
- **Não conferido:** replay de um dia real; fluidez do movimento (sem tela); sala automática e jardim no pacote (no ensaio os projetos couberam nas 7 salas do andar e nenhuma sala abriu); linhas 4, 6, 8 e 9 no pacote; lado a lado com a 2.4.7; Windows e macOS. O que o 3D conferiu no navegador está no bloco dele, abaixo, e não foi repetido por mim.

## 2026-12-27 | AiOffice 3.x | Replay na cena, sala automática e jardim, linhas 4 a 9 revistas (3D, canal AiOffice)
- Pasta local (`d9cafae` com alterações da equipe): 398/398 testes da tela em 37 arquivos, tipos limpos, build verde.
- Cópia descartável da `main` em `984b2ed` com só os 19 arquivos desta entrega: 398/398 testes em 36 arquivos, tipos limpos, build verde. Essa cópia não foi aberta no navegador.
- Navegador, central separada (4870/4871, já encerrada), dados inventados. **Replay:** dia de 383 quadros em 60×, 180× e 600×; só figuras do passado; quadro vazio mostra "Ninguém no escritório nesta hora."; saltos, fim do dia, volta ao começo; "Voltar ao vivo" deixou só os 5 de agora. Em 390 px o replay também rodou, sem rolagem lateral.
- **Sala automática:** criação, jardim, andar editado intocado, Montar, desfazer, recarregar, três opções do menu e das Configurações.
- **Linhas 4, 6, 8 e 9:** comando de 240 s em segundo plano comemora, falha de 60 s vira chuva, ícones de testes e web, subagente entrega e sai, cinco eventos de GitHub simulados e push sem reação.
- **Lounge cheio:** 16 pessoas, 7 rodadas de 60 s, 420 amostras, ninguém a menos de 0,6 m de outra pessoa (antes havia casos de 0).
- Os andares gravados do Fernando conferem byte a byte com a cópia de antes; 4850 e 4851 respondem.
- **Não conferido:** PR, CI e comando em segundo plano reais; replay de um dia real; gancho opcional pela barra do Design (só chamado direto na cena); fluidez do movimento (a aba de teste roda perto de 1 quadro por segundo); lado a lado com a 2.4.7; aplicativo instalado.

## 2026-12-27 | AiOffice 3.x | Aba Sobre igual ao bloco da barra de cima e atalho do celular nas Configurações (D05, D06) (Arquiteto, canal AiOffice)
- Ramo `sobre-unico` sobre `6f35acd`, Node 22. `npm run desktop:verify` saiu com 0:

| Conjunto | Testes | Falhas |
|---|---|---|
| Extensão do Chrome | 51 | 0 |
| Central | 169 | 0 |
| Tela (35 arquivos, com os 4 novos de `about.test.ts`) | 382 | 0 |
| Central compilada | 1 | 0 |
| Aplicativo | 101 | 0 |
| **Total** | **704** | **0** |

- Pacote DEB montado deste ramo e aberto fora da tela, em perfil descartável, clicando nos botões de verdade pela janela do aplicativo (`ensaio/sobre-app.mjs <deb>`, na pasta do Arquiteto). Central na porta 4852.
  - **As cinco abas:** Geral (avisos, sons, personagens, acesso pelo celular, conexão local), Cena (aparência e iluminação, cenários), Extensão, Ferramentas e Sobre. Nenhuma estoura a largura.
  - **Atalho do celular:** o botão "Abrir Acesso pelo celular" fecha as Configurações e abre o painel "Acesso pelo celular"; o painel fecha pelo ×.
  - **Aba Sobre ao abrir:** "Aplicativo: 3.0.0 para Linux", "Central: 3.0.0", "Ainda não verifiquei…", botão "Verificar agora" e como esta cópia se atualiza. O bloco da barra de cima mostrou o mesmo texto.
  - **Verificar agora, clicado na aba:** "Verificando se há versão nova…" e depois "Esta cópia (3.0.0) está à frente da última versão publicada (2.4.7).", com "Verificado agora há pouco." e o link "Ver o que mudou". Foi uma consulta de verdade à página pública. A aba e o bloco da barra ficaram iguais em todas as leituras, durante e depois.
  - **Com a atualização desligada (segunda rodada):** "As atualizações automáticas foram desativadas nas configurações.", sem botão, nos dois lugares.
  - **Aba Ferramentas repetida no mesmo código (`ensaio/aba-app.mjs`):** todos os passos de antes passaram de novo.
  - **Limpeza e máquina:** 0 perguntas do aplicativo, 0 processos sobrando, pastas temporárias apagadas. A 2.4.7 instalada e os dados dela não foram tocados. Nenhuma conta usada, nenhuma cota gasta.
- **Não conferido:** "Baixar" e "Instalar" pela aba com uma versão nova de verdade (só teste automático; fica para o ensaio conjunto A4/D06); o pareamento de um celular a partir do atalho (C01 a C03, do Agentes); Windows e macOS; comparação lado a lado com a 2.4.7 aberta.

## 2026-12-27 | AiOffice 3.x | Aba Ferramentas integrada e conferida no aplicativo empacotado (A9, A10, D07, D08) (Arquiteto, canal AiOffice)
- Ramo `aba-ferramentas` sobre `984b2ed`, Node 22. `npm run desktop:verify` saiu com 0:

| Conjunto | Testes | Falhas |
|---|---|---|
| Extensão do Chrome | 51 | 0 |
| Central | 169 | 0 |
| Tela (35 arquivos, com os 9 novos de `settings-tools.test.ts`) | 378 | 0 |
| Central compilada | 1 | 0 |
| Aplicativo | 101 | 0 |
| **Total** | **700** | **0** |

- Pacote DEB montado deste ramo e aberto fora da tela, em perfil descartável (`HOME`, `XDG_CONFIG_HOME` e `AIOFFICE_MAESTRO_HOME` temporários, terminais de mentira na frente do `PATH`), clicando nos botões de verdade da aba pela janela do aplicativo; as perguntas do aplicativo foram respondidas pelo processo principal. Central na porta 4852.
  - **Ao abrir:** três cartões "não instalada" com Instalar; Maestro "não está instalado neste computador", "NPM: v1.3.1", o aviso da pasta pessoal e os botões Verificar no NPM e Instalar.
  - **Recusar a pergunta:** "Instalação cancelada.", nenhuma pasta criada.
  - **Instalar o Codex pelo botão:** "Preparando instalação…" → "Baixando…" → "Instalada · v0.180.0" em 5 s. Durante a instalação o Instalar do Claude Code ficou travado e o cartão do Codex mostrou Cancelar. Depois: Atualizar, Abrir login e a faixa "Reiniciar para ativar".
  - **Cancelar no meio de um download de verdade (Claude Code):** "Instalação cancelada.", sem pasta `current`.
  - **Abrir login:** o terminal de mentira foi chamado; aviso "Terminal aberto para login…".
  - **Maestro, Instalar:** "Instalando o Maestro…" → "instalado e atualizado. Instalada: v1.3.1 · NPM: v1.3.1" em 6 s; `rules.md`, `maestro.md` e `PERSISTENCE.md` na pasta de teste; sobra só Verificar no NPM, que mantém o estado.
  - **Maestro, Atualizar (segunda rodada, com a 1.3.0 posta antes na pasta de teste pelo Node e NPM do pacote):** a aba mostrou "Há uma versão mais nova no NPM (v1.3.1)", "Instalada: v1.3.0", e o botão Atualizar levou a "Instalada: v1.3.1 · NPM: v1.3.1" em 10 s.
  - **Reiniciar para ativar:** a central saiu e voltou na mesma porta 4852; o registro passou de instruções desligadas (não achava `claude` nem `codex`) para ligadas com o Codex; a aba depois do reinício mostra o Codex instalado e o Maestro em ordem.
  - **Limpeza e máquina:** 0 processos sobrando; a pasta de regras de verdade (`~/.orquestrador`, 625 itens) igual antes e depois nas duas rodadas; nenhuma trava na `~/.aioffice`; pastas temporárias apagadas. A 2.4.7 instalada e os dados dela não foram tocados. Nenhuma conta usada, nenhuma cota gasta.
- **Não conferido:** uma pessoa clicando na pergunta do sistema; login até o fim num terminal de verdade (precisa de conta); instalar o OMP pelo botão (instalou pela ponte no mesmo dia); Windows e macOS; as pastas que o instalador do Maestro cria numa pasta pessoal de verdade (`.agents`, `.claude`, `.codex`, `.cursor`, `.gemini`, `.opencode`, `.windsurf` e outras, vistas na pasta de teste); as conferências de tela que o Design relata nas outras linhas, além dos testes automáticos acima.
- Achado na integração: a 2.4.7 tinha o quadro "Integrações: o que cada fonte oferece" (descoberta, mensagens, terminal, histórico, aprovações e uso por ferramenta, fontes inativas e clientes MCP). A 3.x não tem. Por isso D07 segue `parte`.
- Detalhe de texto, não mudado: a faixa diz "Reinicie o aplicativo", mas só a central reinicia.

## 2026-12-27 | AiOffice 3.x | Aba Ferramentas (CLIs + Maestro) e auditoria das linhas parciais (Design, canal AiOffice)
- Cópia local em `d9cafae` (sem `804bd63`), Node 22. `npm --workspace @aioffice3/office run typecheck` limpo; `npm --workspace @aioffice3/office test` com **369/369 testes passando** (35 arquivos, incluindo 9 novos em `src/app/settings-tools.test.ts`); `npm --workspace @aioffice3/office run build` desktop + mobile verde.
- Testes automatizados de `settings-tools.test.ts`: ordenação e sanitização de `codex`/`claude`/`omp`, formatação de versão e `não instalada`, eventos de fase/progresso/`settled`, trava de uma instalação por vez, cancelamento, erro claro, `Abrir login`, `Reiniciar para ativar`, modo navegador sem ponte, e Maestro (`GET /api/maestro`, `POST /api/maestro/check`, `POST /api/maestro/install`, `POST /api/maestro/update` com `{ target: "1.3.1" }`, polling pós-`202`, bloqueio `409`, recusa com `canUpdate: false`, e indisponibilidade `404`/`503`) tudo com respostas simuladas.
- Conferência na tela em navegador real contra central descartável (`http://127.0.0.1:4887`, pasta temporária `/tmp/aioffice-design-audit` encerrada e apagada após o teste; `AIOFFICE_MAESTRO_HOME` isolado; todos os diretórios reais do usuário em `off`; instalação 2.4.7 e `~/.orquestrador` intocados):
  - **Configurações (D05, D07, D08):** 5 abas (`Geral`, `Cena`, `Extensão`, `Ferramentas`, `Sobre`), Sons e Aparência/11 Cenários ao vivo, link do ZIP da Extensão Chrome. Na aba `Ferramentas`, modo navegador mostra aviso de aplicativo de computador, zero códigos internos no texto, `GET /api/maestro` leu o estado da central descartável sem chamar install/update reais; com `fetch` simulado na página conferiu `404` e `503` (`"Orquestrador-Maestro indisponível nesta central."`), fluxo `1.3.0 → 1.3.1` enviando `POST /api/maestro/update` com `{"target":"1.3.1"}` e polling até `ok`, e `409` bloqueado exibindo a mensagem.
  - **Histórico 7 dias (D09):** 2 sessões sintéticas (1 dia e 6 dias) agrupadas em `Ontem (1)` e `Seg., 21/12 (1)` com a de 8 dias fora; busca `"vitrine"` reduziu para 1; detalhe abriu 2 eventos em modo somente leitura (`hasTextarea: false`, `hasSendBtn: false`).
  - **Meu dia (D10):** 4 cartões KPI, 24 colunas por hora + tabela acessível, alternância `3.x (atual)` vs `2.x (anterior)` separando `Loja 3x` e `Loja Legado 2x` sem somar.
  - **Replay (D11):** barra flutuante `REPLAY` com relógio, pausar, `60×`/`180×`/`600×`, progresso `4/6` e `Voltar ao vivo` fechando limpo.
  - **Cotas (D17) e Gaveta (D16):** 2 contas/4 barras no painel de Cotas; seção `Vida social` e selo de destino na gaveta.
  - **Barra superior e responsivo (D01, D18):** 0 botões ocultos em 761 px, 1360 px, 1906 px e 2560 px (nenhum botão novo adicionado na barra); `Configurações > Ferramentas` em 390×844 px com `overflowX: false` e `bodyOverflowX: false`.
- **Não conferido:** ponte real `window.aiofficeDesktop` (A9) e instalação/atualização real do Maestro (A10) no aplicativo empacotado, integração na `main` (`804bd63`), `about.ts` unificado na aba Sobre, contas reais (C15), perguntas da sessão original (C08), modo replay dedicado no 3D (item 17), contraste neon do Cyberpunk/Fliperama, celular físico, leitor de tela e comparação lado a lado com a 2.4.7 instalada.

## 2026-12-27 | AiOffice 3.x | Orquestrador-Maestro: central integrada e conferida no aplicativo empacotado (A10/C16) (Arquiteto, canal AiOffice)
- `npm run desktop:verify` com o bloco na base `bfdf25c`: saída 0. Extensão 51/51, central 169/169 (162 + 7 do Maestro), tela 369/369 (34 arquivos), central compilada 1/1, aplicativo 101/101. **691 testes, 0 falhas, 0 pulados.** DEB gerado de novo com saída 0.
- Ensaio no aplicativo empacotado (DEB extraído, Linux, janela fora da tela, perfil descartável, `AIOFFICE_MAESTRO_HOME` e pasta do NPM em pasta temporária, central em 127.0.0.1:4852, roteiro `ensaio/maestro-app.mjs` fora do repositório). Ao abrir: `missing`, versão mais recente 1.3.1, `canUpdate: true`, nada instalado. POST de outra origem: 403. POST sem origem: 403. GET com cabeçalho de repasse (como o túnel manda): 403. Atualizar sem ter instalado: 409. Instalar: 202; segundo pedido durante a instalação: 409 ("Aguarde a operação em andamento."). Seis segundos depois: `ok`, versão instalada 1.3.1, `rules.md`, `maestro.md` e `PERSISTENCE.md` presentes na pasta de teste, trava liberada. Instalar de novo: 409 ("O Maestro já está instalado."). Nova consulta: 202 e `ok`. Nenhum processo sobrou e a pasta temporária foi apagada.
- A pasta de regras de verdade desta máquina (`~/.orquestrador`, 625 itens) teve a mesma impressão digital antes e depois; nenhuma trava ficou em `~/.aioffice`.
- Observado: o instalador oficial do Maestro, além de `.orquestrador`, cria na pasta pessoal `AGENTS.md` e pastas de ferramentas (`.agents`, `.antigravity-skills`, `.claude`, `.codex`, `.cursor`, `.gemini`, `.opencode`, `.windsurf`). No ensaio isso ficou na pasta de teste. Vale avisar na tela antes de instalar.
- Não conferido: os botões (a aba do Design não chegou); atualizar de uma versão antiga pelo pacote (o Agentes relata 1.3.0 → 1.3.1 na central compilada; não repeti); reparo; instalação numa pasta pessoal de verdade; Windows e macOS; os números da conferência C01 a C16 do Agentes (entrada seguinte), fora os testes automáticos, que rodei.

## 2026-12-27 | AiOffice 3.x | Maestro e conferência C01 a C16 (Agentes)
- Linux, Node 22.23.4, npm 12.2.3, cópia local em `d9cafae` com mudanças prévias. Li `origin/v2` (`8e1be70`) com `git show`. Os geradores usados correspondem à 2.4.7 (`1e1b18e`). A revisão `804bd63` não estava disponível. Sem ensaio desta mudança na main integrada ou no aplicativo instalado.
- `node_modules/.bin/tsc -p apps/hub` passou. `node --experimental-strip-types --test "apps/hub/test/*.test.ts"` passou 169/169, inclusive 7 do Maestro. Uma asserção anterior não esperava os 2 ms do comando e agora exige esse valor. Compilei `apps/hub/src/server.ts` com Rolldown para Node em diretório descartável e rodei `node --test apps/hub/test/mobile-build.test.mjs` na cópia com os ajustes do desktop e a tela compilada, 1/1. Total de 170 testes diferentes, sem falhas ou pulos na rodada final. Os ensaios abaixo não entram nessa soma.
- Ambiente descartável com HOME, USERPROFILE, cache, prefixo npm, `AIOFFICE_MAESTRO_HOME` e pastas dos provedores isolados. Centrais em 127.0.0.1 nas portas 49378, 49379, 49401 e 49402, além das portas efêmeras dos testes. Sem mensagens a provedores, contas pessoais ou alterações na instalação de Fernando.
- A10/C16. Na central compilada, o pacote oficial `@iapro/orquestrador-maestro-cli` ficou ausente até o POST. Instalação 1.3.1 em perfil vazio, reparo após retirar apenas `rules.md` do exemplo e atualização de 1.3.0 para 1.3.1 terminaram em `ok` após nova consulta. Sem npm e com Node isolado, saúde normal e `canUpdate: false`. Testes cobrem 202, 409, alteração do alvo, CLI sem sobrescrever regras existentes, erros sem saída interna, origem, host, extensão, proxy e bloqueio do aparelho pareado. Não conferi botões do pacote, instaladores das outras ferramentas nem extensão real.
- C01 a C03. Túnel simulado, página móvel compilada, convite, revogação, reabertura, direitos por nível e bloqueio de terminal e Maestro remotos. A 2.x libera consulta de sessões com direito de leitura de terminal, a 3.x remota só expõe a linha do tempo de agentes presentes. Terminal nativo Linux com programa substituto conferiu diretório, perfil, entrada, tamanho, reconexão, saída e fechamento. Assumir sessão só em teste controlado. Sem celular físico, túnel público, Claude autenticado, Windows ou macOS.
- C04 e C15. `discoverClaudeDirs` e `discoverCodexDirs` da 2.x reconheceram duas pastas por provedor. A 3.x encontrou uma de cada vez, ambas com conta `default`. Comparei utilização e renovação de cinco horas e sete dias com `UsageStore`, `usageFromWindows` e `usageFromRateLimits`. Claude recente 23/77% usados e antigo 44/65%, com saldos 77/23% e até 56/35% na tela. Codex em duas execuções separadas 37/80% e 38/81% usados. Horários coincidiram. Identidade real e duplicidade de assinatura não conferidas.
- C05 a C08. Testes de arquivos OMP e Antigravity App, IDE e CLI cobriram leitura, separação de sessões, eventos e restrição de envio. Claude e Codex usam cópias. Testes de fila, recibos, negação, expiração e retomada não provam entrega ou decisão no terminal original.
- C09 e C10. Usei `L`, `writeLines` e `appendLines` de `server/test/fixtures`, `DayStatsService` e `TimelineRecorder` da 2.x. No navegador local (1906 × 938), vi sessões encerradas de um e seis dias, sem a de oito, filtrei pelo título da de seis dias e abri pergunta e resposta em leitura. A lista persistiu ao reiniciar. Meu dia mostrou 1 min de espera, 2 min de trabalho e 1 min livre para 61, 121 e 61 segundos da origem. O dia antigo foi selecionado em separado. A API devolveu os 245 horários na mesma ordem, do início ao fim, sem saltos. Reprodução a 60× até 245/245 e volta ao vivo disponível. Sem validação da separação dos personagens atuais e antigos na cena. Houve falhas iniciais de cache de fontes, sem impedir a conferência.
- C11 a C13. Na tela, subagente com selo, leitura, terminal, sucesso, falha, PR aberto e CI com erro. Na API, comandos de 10.346 e 15.507 ms e erro de 0 ms. Com `L.bgLaunched` e `L.notification`, a central compilada manteve `shell` após o turno e passou a `done` com 12.320 ms. Teste de erro de 15.000 ms descartou aviso alheio e duplicatas. Os detectores das duas versões coincidiram para push, abertura e integração de PR, release, CI com sucesso e com falha. Dados sintéticos, sem PR, CI ou delegação real do Maestro. Consumo da nova duração pela cena não conferido.
- C14. `NameStore` e `RoomAliases` da 2.x criaram duas sessões no mesmo projeto. Nomes e apelido permaneceram na tela após reinício, personagem e sessão dona conferidos na API. SHA-256 idêntico antes e depois para nomes, apelidos, estatísticas e gravação do dia. Não conferi carteira e relações no aplicativo atualizado.

## 2026-12-27 | AiOffice 3.x | Instalar e atualizar Codex CLI, Claude Code e oh-my-pi pelo aplicativo (A9, lado do aplicativo) (Arquiteto, canal AiOffice)
- `npm run desktop:verify`: saída 0. Extensão 51/51, central 162/162, tela 369/369 (34 arquivos), central compilada 1/1, aplicativo 101/101 (74 + 27 novos). **684 testes, 0 falhas, 0 pulados.** DEB gerado com saída 0 (103,7 MB; antes 101,7 MB).
- No pacote: `resources/npm` presente (16 MB) e o NPM roda com o próprio aplicativo fazendo o papel do Node (`npm --version` → 12.2.3). Os dois arquivos novos estão dentro do pacote.
- Motor de instalação do pacote, com download de verdade para uma pasta temporária: Codex CLI 0.180.0, Claude Code 2.1.358 e OMP 19.8.14 instalados; cada programa respondeu `--version`. Antes da correção o OMP parava em "endereço de download não permitido".
- Ensaio de ponta a ponta no aplicativo empacotado (DEB deste estado, perfil descartável, janela fora da tela, 5 agentes de exemplo, rede normal; a central ficou na 4852 só neste computador). As perguntas do aplicativo foram respondidas pelo ensaio por fora, pela porta de inspeção; o produto não tem resposta automática:
  - Lista inicial: as três como ausentes e instaláveis. A central dizia "instruções a agentes reais desligadas: não achei o programa claude nem o codex".
  - Nome inválido: recusado sem pergunta. "Cancelar" na pergunta: nada baixado. Login sem instalar: "Instale a ferramenta antes de entrar na conta."
  - Instalar Codex: pergunta, depois preparar, baixar, conferir, ativar; 8 s. Duas ao mesmo tempo: a primeira instala, a segunda recebe "Já existe uma instalação em andamento.". OMP em seguida: instalado.
  - Reiniciar para ativar: pergunta; a central saiu e voltou na **mesma porta** com "Ferramentas instaladas pelo AIOffice: 3 pasta(s)" e passou a dizer "instruções a agentes reais ligadas: Claude Code; Codex". A janela recarregou no mesmo endereço, com a ponte no lugar. Antes da correção voltava na 4853.
  - Atualizar por cima (instalar o Codex de novo): certo, e a pasta ficou só com `current`.
  - Abrir login: pergunta; o terminal foi chamado com o roteiro (modo 700) que roda o Codex instalado com `login`. No ensaio o terminal era de mentira, para nada abrir na tela nem começar um login.
  - Ao fechar: 0 processos; pasta temporária apagada (1,1 GB de ferramentas).
- **Não conferido:** a pergunta do sistema clicada por uma pessoa; um terminal de verdade abrindo e o login até o fim (precisa de conta); Cancelar no meio de um download de verdade (só no teste automático); Windows e macOS; os botões na tela, que ainda não existem (Design).
- Não toquei na 2.4.7 instalada nem em `~/.config/AIOffice`, `~/.habblaud`, `~/.aioffice`, `~/.orquestrador`. Nenhuma conta usada e nenhuma cota gasta.

## 2026-12-26 | AiOffice 3.x | Porta da central: volta para a mesma, central esquecida sai a pedido e a memória da janela acompanha (A15) (Arquiteto, canal AiOffice)
- `npm run desktop:verify`: saída 0. Extensão 51/51, central 162/162, tela 369/369 (34 arquivos), central compilada 1/1, aplicativo 74/74 (65 + 9 novos). **657 testes, 0 falhas, 0 pulados.** DEB gerado com saída 0.
- Ensaio no aplicativo empacotado (DEB deste estado, pasta e perfil temporários, 5 agentes de exemplo), dentro de uma rede isolada só do ensaio, para não disputar as portas 4850 e 4851 do computador:
  - Perfil novo: abriu na 4850; nota com a porta e aviso da central gravados; 0 erros na página. Na tela: nomes desligados, cenário trocado; carteira com saldo marcado.
  - Fechar e abrir: mesma porta, aviso da central apagado na saída, nenhuma mudança anotada, escolhas no lugar.
  - 4850 tomada por outro programa (que não é central): abriu na 4851 com "A porta da central mudou de 4850 para 4851; a memória da janela veio junto". Na tela e no armazenamento: nomes desligados, cenário e saldo iguais. Uma chave de outro programa no endereço antigo não foi copiada.
  - Reabrir com a 4850 ainda tomada: 4851 de novo, sem nova mudança. 4850 liberada: continuou na 4851.
  - Mudanças feitas na 4851 (movimento "Animada", cenário, saldo, uma chave a mais) e 4851 tomada: abriu na 4850 igual à 4851 (3 itens gravados). Chave retirada na 4850 e volta para a 4851: 1 item retirado, o resto igual. A chave de outro programa na 4850 continuou lá.
  - Central esquecida de mentira (a central do pacote ligada sozinha na 4851, com a pasta de dados do aplicativo): ao abrir, "A central da última vez tinha ficado ligada na porta 4851; saiu a pedido e devolveu a porta."; o processo saiu, o aplicativo abriu na 4851 em 0,8 s, escolhas no lugar.
  - Morte à força do aplicativo: 0 processos e nenhuma porta em uso 1,5 s depois; o aviso velho ficou; ao reabrir, mesma porta, aviso novo, nenhuma linha de central esquecida, 0 erros na página.
  - Registro do ensaio inteiro (15 aberturas): 0 erros; aviso só o da central esquecida. Aberturas de 0,6 a 2,6 s.
- Um susto no ensaio, conferido: numa das voltas o cenário apareceu como "Natal". O histórico de gravações do perfil mostra que a troca foi feita na tela, na porta de origem, antes da mudança, com a janela de ensaio visível na tela do computador; a mudança copiou o que havia. Refiz a sequência duas vezes (uma com a janela fora da tela) e não se repetiu.
- Varredura do que muda: sem e-mail, caminho pessoal ou segredo.
- **Não conferido:** Windows, macOS e AppImage; uma central esquecida de verdade (no Linux ela não sobra quando o aplicativo morre; foi imitada); central esquecida que não responde ao pedido dentro de 6 s (só no teste automático); dados de verdade do Fernando.
- Portas 4747, 4850 e 4851 do computador não usadas. Central de aceite e instalação 2.4.7 com seus dados não tocadas. Perfil temporário apagado.

## 2026-12-26 | AiOffice 3.x | Subida de verdade da 2.4.7 para a 3.x ensaiada; bagagem da janela antiga (Arquiteto, canal AiOffice)
- `npm run desktop:verify`: saída 0. Extensão 51/51, central 162/162, tela 369/369 (34 arquivos), central compilada 1/1, aplicativo 65/65 (57 + 8 novos). **648 testes, 0 falhas, 0 pulados.** DEB gerado com saída 0.
- Ensaio 1, pacote 3.x de antes da correção, perfil descartável com a 2.4.7 publicada: aplicativo abriu ("Starting AIOffice 3.0.0", cópia em pasta), 0 erros na página. Chegaram 3 nomes de sessão, o apelido da sala e o personagem. Não chegaram ordem das salas, ordem dos agentes, carteira (todos em 100) e cena e som (nenhuma chave no endereço novo). Arquivos da 2.x iguais byte a byte antes e depois.
- Ensaio 2, do zero, pacote com a correção: 2.4.7 de verdade, mesmas ações e saldos 135, 170 e 205. Depois da troca: registro "Bagagem da janela da 2.x: 4 item(ns) encontrado(s), 4 trazido(s)." cerca de 0,1 s depois da central pronta; marcador com 4 achados e 4 gravados; lista de agentes na ordem escolhida na 2.x; carteiras 135 (140 ganhos, 1 vitória, 1 derrota, extrato mantido), 170 e 205, e 100 para os 3 agentes que a 2.x não conhecia; Configurações > Cena mostra na tela Jardim, Relógio, Só importantes e Normal; histórico de 7 dias responde com sessões; 0 erros na página; arquivos da 2.x iguais byte a byte.
- Segunda abertura: troquei "Mostrar nomes" na 3.x, fechei e abri. A bagagem não rodou de novo (1 linha em 2 partidas), a escolha feita na 3.x ficou, ordem e carteiras intactas, `aioffice.anterior` no lugar.
- Perfil novo, sem 2.x, com o mesmo pacote: abriu com 5 agentes de exemplo, 0 erros na página, nenhuma linha de bagagem, nenhum marcador, nenhum aviso ou erro no registro.
- Dados do ensaio todos fictícios. Varredura do que muda: sem e-mail, caminho pessoal ou segredo.
- **Não conferido:** 2.x na porta padrão 4747 (não usei para não disputar a porta do aplicativo em uso; só o teste de unidade cobre); Windows, macOS e AppImage; arrastar com o mouse na 2.x (as ordens foram gravadas no formato dela); a posição do interruptor de som na tela da 3.x (li só o valor guardado); dados de verdade do Fernando; o download da atualização a partir da 2.4.7, que não existe para pasta solta (a troca foi feita como a troca única faria).
- Central de aceite em 4850 e instalação 2.4.7 com seus dados não tocadas. Porta 4747 não usada. Perfis temporários apagados.

## 2026-12-26 | AiOffice 3.x | Funções da 2.4.7 integradas na `main`: sessões e sinais, histórico, telas e realismo da cena (Arquiteto, canal AiOffice)
- `npm run desktop:verify` no estado final: saída 0. Extensão 51/51, central 162/162, tela 369/369 (34 arquivos), central compilada 1/1, aplicativo 57/57. **640 testes, 0 falhas, 0 pulados.** Tipos e build limpos.
- Barra de cima, tela compilada no navegador do OpenBot, em Montar e em Ver, com conteúdo normal e com o pior caso (12 em atenção, 12 trabalhando, 12 comandos, 12 subagentes, 99 na atividade, 12 agentes, 3 terminais, 2 celulares, andar com aviso, replay ligado, nome de andar longo, cota esgotada ou chips no máximo). Critério: nenhum botão escondido, nenhuma rolagem, 11 botões, menu dentro da janela, nome do escritório inteiro escondido ou com 50 px ou mais.
  - Central de demonstração (2 contas de cota): 38 larguras de 761 a 2560 px, 152 medidas, 0 ruins.
  - Central com sessões fictícias (sem cota): 32 larguras de 761 a 2560 px, 128 medidas, 0 ruins.
- Sessões fictícias numa central separada (antes do terceiro retrato): salas por projeto, balões com ícone de atividade, comando que deu certo e que falhou, subagente dentro do pai, eventos de GitHub com faixa, pedido de atenção, Histórico com 4 sessões em "Hoje", Meu dia e barra do Replay. Sem erro na página.
- Depois do terceiro retrato, em 800×620 e 1360×900: Configurações abre com 5 abas (Geral, Cena, Extensão, Ferramentas, Sobre), tudo dentro da janela, sem sobra lateral; lista de agentes com barra de andamento por projeto, itens de arrastar e setas. 0 erros na página. Texto novo da aba Ferramentas visto na tela, sem códigos internos. Depois dessa troca de texto: tipos limpos, build limpo e os testes de extensão, central e tela de novo (51, 162 e 369, 0 falhas).
- Aplicativo empacotado (DEB deste estado, aberto de pasta temporária com dados temporários e agentes de exemplo): barra em 800, 900, 1000, 1100, 1200 e 1360 px, em Montar e em Ver, 12 medidas, 0 botões escondidos, 11 botões, menu dentro, sem rolagem. Em 800×620: cartões do Prédio, Cotas, Celular, Sobre, Atenção, Histórico (abas Histórico, Meu dia e Replay), Configurações (5 abas, todas dentro) e Ajuda dentro da janela. 0 erros na página. A gaveta de agentes foi lida no meio da animação de entrada (13 px para fora); a posição final, encostada na borda, tinha sido vista no navegador.
- Varredura do que muda em relação à `main`: sem e-mail, caminho pessoal ou segredo (só dados de teste).
- **Não conferido:** os controles de dentro de cada aba das Configurações e o arrastar na lista (só a presença); plateia, nomes e realismo da cena depois da junção (valem as medidas do 3D acima); contadores por projeto no cartão da central em 1360 px; o fim das sessões fictícias; atualização de verdade a partir da 2.4.7; comparação lado a lado com a 2.4.7.
- Visto e ainda aberto: no Replay as figuras do passado ficam junto das de agora (linha 17 do 3D); numa cena muito baixa (300 px) nomes ainda se cobrem.
- Central de aceite em 4850 e instalação 2.4.7 não tocadas. Centrais de teste em 4873 a 4876 encerradas e pastas temporárias apagadas.

## 2026-12-26 | AiOffice 3.x | Plateia nas partidas e nomes sem empilhar (3D, canal AiOffice)
- `apps/office`: 360/360 testes (34 arquivos), tipos limpos e build verde.
- Navegador, central de teste separada, 12 pessoas em Lounge e Copa, 10 minutos simulados com os quadros acionados à mão: 24 partidas (14 jokenpô, 6 pingue-pongue, 4 videogame), 14 com plateia, 0 erros, 0 lugar repetido.
- Nomes em 390 px: antes, cerca de 22 pares cobertos por amostra; agora cerca de 0,5. O que resta são cruzamentos enquanto o nome desliza (o mais longo durou cerca de 1,4 s).
- Poltrona vista de frente: pessoa em cima do assento. Vista de trás não conferida.
- Visto antes desta rodada: com 12 pessoas no Lounge, às vezes duas em pé ficam a menos de 0,6 m.
- **Não conferido:** fluidez em velocidade normal numa tela real e aplicativo instalado.
- `.data` idêntico ao início (md5) e 4850/4851 respondendo 200.

## 2026-12-26 | AiOffice 3.x | Bloco 4 de telas: Configurações ao vivo, chips de cota, progresso na lista e conferência responsiva (Design, canal AiOffice)
- `apps/office`: `typecheck` limpo; `vitest run` com **355/355 testes passando** (32 arquivos, +2 casos novos cobrindo `quotaTopChips`, `moveBeforeInOrder` e distribuição de estados por projeto); `vite build` desktop + mobile verde.
- Conferência interativa e visual por capturas no navegador do OpenBot em `http://127.0.0.1:4882` (central compilada com pasta temporária descartável `/tmp/aioffice-design-qa`, encerrada e apagada após o teste; instalação 2.4.7 e `.data` intocados):
  - **1906 px:** barra superior sem corte (`topScrollW: 1906`, `menuRight: 1894`), indicador verde de central ativa, chips de cota no topo exibindo 3 provedores distintos com desambiguador (`OMP #2 ≤21%`, `Claude 32%`, `Codex ≤38%`, `+7`) sem somar contas.
  - **1360×820 px (com captura visual):** após ajuste responsivo (economizando 91 px no `.slot`, de 857 para 766 px), barra superior em Ver com 0 botões cortados (`topScrollW: 1345`, `menuRight: 1333`, logo `34×34` intacto) e 5 abas de Configurações em uma única linha (`top: 124`). Na base `d9cafae` (sem o `2f4e4d5` da `main`), o modo Montar em 1360 px ainda precisa da compressão da barra do editor já integrada na `main`.
  - **Configurações ao vivo (Geral e Cena):** alternância do interruptor `Sons do escritório` (`false → true → false`), volume + 4 categorias (`Avisos`, `Teclado`, `Elevador`, `Rodas`), 10 opções de iluminação/balões/agitação, 3 interruptores (nomes, apagar sala vazia, visual leve), 13 opções de cenário (`Automático`, `Original` + 11 temas) e alternância real `Automático (4 horários) → Natal (0 horários) → Automático (4 horários)`.
  - **Lista lateral e gaveta:** 7 barras de andamento por projeto visíveis e cabeçalhos arrastáveis (`draggable="true"`), e seção `Vida social` sem a expressão antiga `"no jokenpô"`.
  - **390×844 px (com captura visual):** todos os 6 painéis/cartões (`Configurações`, `Agentes`, `Histórico`, `Central de trabalho`, `Cotas`, `Ajuda`) abrem dentro da tela com `fitsX: true`, `fitsY: true` e `overflowsX: false`.
- **Não conferido:** arrastar com mouse real no aplicativo empacotado, sons ouvidos em caixa de som, notificações nativas com janela minimizada, barra em 1080/800 px combinada com o `2f4e4d5` da `main`, celular físico, leitor de tela e comparação lado a lado com a 2.4.7 instalada.

## 2026-12-26 | AiOffice 3.x | Identidade da 2.4.7 e primeira abertura (Agentes, A12 e C14)
- Reproduzido GET /api/building com 404 antes da correção. No Linux com Node 22, npm run typecheck passou. npm --workspace @aioffice3/hub test passou duas vezes, 162/162 por rodada, sem pulos. Casos incluem perfis inválidos, links, ambiguidade de pasta, nomes, busca, concorrência e preferência pelo prédio atual.
- NameStore e RoomAliases de v2.4.7 geraram perfil descartável. Com a central 3.x compilada em porta livre, readBuilding, reconcile, dress e handedOver da tela preservaram nome, apelido, semente, cabelo, sessão dona e sucessão. Gravada edição e reaberta a central com a edição mantida e ambos os arquivos antigos idênticos. Sem janela do aplicativo, sessões reais ou instalação.

## 2026-12-26 | AiOffice 3.x | Sentar no móvel, jogos de dois e lavar as mãos (3D, canal AiOffice)
- `vitest run` em `apps/office`: 32 arquivos, 353 testes, 0 falhas. `tsc --noEmit -p apps/office` limpo. `vite build` em pasta temporária concluído.
- Navegador, central separada com agentes de exemplo (4870 e 4871, já encerradas), 1921 px: sentado no sofá (frente e costas), puff, cadeira de mesa trabalhando no computador, cadeira de reunião, banco e banqueta; pingue-pongue escolhido pela própria cena, bola no ar e fim em 5 a 2; videogame em dupla; lavar as mãos de lado e de costas.
- Cena acelerada: 10 minutos no lounge com 18 partidas (10 de videogame, 7 de pingue-pongue, 1 jokenpô), 10 minutos na copa com 15 lavagens de mãos; 0 erros, nenhum lugar ocupado por dois. Em cerca de 30 s desses 10 minutos um jogador esperava o outro chegar à mesa.
- Os 5 arquivos de andares gravados não mudaram (md5) e 4850 e 4851 respondem 200.
- **Não conferido:** tela de 390 px, poltrona, personagem com folha de desenho própria sentado, fluidez em tempo real (a aba de teste avança quadro a quadro), aplicativo instalado.

## 2026-12-26 | AiOffice 3.x | Rodadas de conferência da `main` e barra de cima na janela mínima (Arquiteto, canal AiOffice)
- Código conferido: `origin/main` `3bc21f2` e, depois da correção, `2f4e4d5` (PR 14, CI Node 22 e 24 e CodeQL verdes). Tudo em clone próprio, pasta temporária e agentes de demonstração; nada na instalação 2.4.7 nem nos dados do Fernando.
- **Rodada automática** (`npm run desktop:verify`, rodada 3 vezes, a última no código final): extensão 51/51, central 133/133, tela 332/332 (28 arquivos), central compilada com a página do celular 1/1, aplicativo 57/57. Total 574, 0 falhas, 0 pulados; tipos e compilação limpos.
- **Rodada na tela** (navegador do OpenBot, central de teste em porta local, 0 exceções e 0 erros de console em todos os passos): as 6 abas do Montar; troca de estilo com gravar, desfazer, refazer e recarregar; colocar móvel; criar e apagar andar; lista e conversa de agente com envio de instrução (demonstração: recebida e na fila); cartões de Cotas, Celular, Sobre, Fila de atenção e Ajuda; terminal (desligado, não liguei); menu ☰ (nomes, balões, agitação, foto, exportar, visual leve, cenário); atalho de sala.
- **Rodada no aplicativo montado** (DEB novo do mesmo código, aberto por CDP): abre a cerca de 144 quadros por segundo, ponte e saúde corretas, os 7 cartões dentro da janela, "Verificar agora" no Sobre responde, páginas Personagens e Sons, andar inteiro enquadrado em Montar e em Ver.
- **Defeito achado e corrigido** (`apps/office/src/app/shell.css`): a 800 px, o mínimo da janela, a fila de atenção, a atividade e a ajuda ficavam escondidas atrás da rolagem lateral da barra; abaixo de 760 px o menu ☰ saía da janela. Depois da correção, medido de 761 a 1920 px (15 larguras, Ver e Montar, contador de atividade forçado ao maior tamanho): 0 botões escondidos, menu dentro, sem rolagem de página. No aplicativo montado: 800, 900, 1000, 1100 e 1360 px nos dois modos, 0 escondidos, e os 7 cartões dentro de 800×620. Abaixo de 760 px (só navegador) o menu fica dentro e os 2 a 4 últimos botões rolam de lado.
- Vistos e não tratados como defeito confirmado: etiquetas de nome se sobrepõem quando dois bonecos ficam juntos (3D); linha de erro `404 /api/building` a cada abertura enquanto o prédio nunca foi gravado (central); uma vez a câmera apareceu aproximada com a conversa de um agente aberta sem comando meu, não reproduzido em 100 s de observação nem após recarregar (a janela de teste ficou na área de trabalho do Fernando, um clique real é a causa mais provável).
- Não conferido: partida de jokenpô ou pingue-pongue e lavar as mãos acontecendo (nenhuma apareceu nas fotos), sons de ouvido, avisos nativos, "Ligar o terminal" e "Ligar a entrada de aparelhos" pela pergunta nativa de verdade, celular e túnel reais, agentes reais, Windows e macOS, leitor de tela, baixar e instalar pelo Sobre, janela de senha do sistema e a subida real 2.4.7 → 3.x. A largura da janela no aplicativo foi simulada pelo CDP, não arrastada com o mouse.

## 2026-12-26 | AiOffice 3.x | Bloco 3 de telas: D09 Histórico, D10 Meu dia e D11 Replay (Design, canal AiOffice)
- `apps/office`: `typecheck` limpo; `vitest run` com 344/344 testes passando (30 arquivos, 6 testes novos em `history-model.test.ts`); `vite build` desktop + mobile verde; `apps/hub` compilado para o ensaio local.
- Conferência interativa e visual no navegador do OpenBot em `http://127.0.0.1:4881` (central compilada em pasta temporária própria fora de `.data` e fora de `~/.aioffice`, encerrada e apagada após o teste):
  - **Barra superior:** `1921 px` (`menuRight: 1894`, sem corte) e `1360 px` (`menuRight: 1340`, sem corte, botão recolhendo para `Hist.`). Em `1080 px` na base `d9cafae` (5 commits atrás da `main` `3bc21f2` que já tem `.shell-slot` com rolagem lateral e botões mais curtos), `ws-hist-btn` encolheu para `◷` (32 px), mas a barra antiga ainda estoura (`1292 px`) até integrar com a `main`.
  - **D09 Histórico (7 dias):** listou 30 sessões reais desta máquina (2 dias, 8 ativas com botão `Abrir conversa` e 22 encerradas com selo `Encerrada · só leitura`); clique abriu a leitura com 4 eventos reais, selo `Somente leitura`, aviso de recorte recente e nenhuma caixa de envio.
  - **D10 Meu dia:** exibiu os 4 cartões de destaque (gargalo esperando você, trabalhando, atividade e consumo parcial `249 mil tok · custo não informado`), nota explícita de que ausência de custo não significa gratuidade, legenda interativa, gráfico empilhado de 24 horas + tabela recolhível e 8 linhas de projetos/contas sem warnings.
  - **D11 Replay:** exibiu seletor de dias e troca de origem `3.x (atual)` vs `2.x (anterior)` (sem somar); `Iniciar replay na cena 3D` fechou o diálogo, abriu a barra flutuante `REPLAY` com relógio (`14:01:00` → `21:19:26`), velocidades `60×`/`180×`/`600×`, barra deslizante e contagem de quadros (`7/7`); `Voltar ao vivo` ocultou a barra e restaurou o estado ao vivo.
  - **Limitação observada na captura do Replay:** ao entrar em replay, os bonecos ao vivo saem andando até a porta (comportamento atual de `editor/view/agents.ts` quando um agente sai da lista), ficando brevemente na cena junto com os bonecos `replay:*` nos primeiros segundos até chegarem à saída. Anotado em `HANDOFF.md` para o 3D ao implementar o item 17.
- Não conferido: largura 1080/800 px combinada com a barra comprimida da `main` (`3bc21f2`), erro 409 ao vivo no leitor de histórico (tratado no cliente), celular físico, leitor de tela e comparação lado a lado com a 2.4.7 no pacote instalado.

## 2026-12-26 | AiOffice 3.x | C09 e C10, histórico, Meu dia e replay (Agentes)
- Linux, Node 22, dados fictícios. Tipos da raiz sem erro e 154/154 testes locais da central. Em cópia de `d9cafae` com o bloco de sessões e o de histórico, sem os quatro testes do túnel, passaram tipos da central, 150/150 testes e compilação. O anexo de código passou em `git apply --check` sobre a base com sessões.
- Oito casos novos em `apps/hub/test/history.test.ts`. Busca e paginação HTTP, restrição da extensão, mudança durante leitura, meia-noite, esperas simultâneas, suspensão, reinício, consumo, arquivos antigos, retenção, dano e link simbólico. Reproduzi três falhas e corrigi a contagem dupla de edição no Claude, o ícone preso na volta ao repouso e a tradução da atividade antiga de terminal.
- Ensaio separado gerou resumo e replay com os módulos de `v2.4.7:apps/office-web/shared` e abriu duas vezes a central 3.x compilada em portas locais livres. Nas duas execuções conferi 42 s de trabalho, 300 tokens de entrada, espera seguida de trabalho, busca de sessão, gravação nova e originais idênticos byte a byte. Faltam tela, aplicativo instalado, Windows e perfis reais.

## 2026-12-26 | AiOffice 3.x | Sinais da central na cena: linhas 3D 4, 6, 7, 8 e 9 (3D, canal AiOffice)
- `tsc -p apps/office` limpo, 338 de 338 testes de `apps/office` verdes e build da tela em pasta temporária.
- Do começo ao fim, com sessão de Claude de exemplo gravada em pasta temporária e a central de verdade em 4870: ícone e tela trocam, comando de 12 s com `gh pr merge` termina, quem fez comemora de pé, a sala comemora e a faixa "PR mergeado!" dura 12 s; o subagente leva os papéis, diz "Terminei. Aqui está!", ouve "Recebido" e sai.
- Com dados postos direto na cena: comando que falha (chuva), comando de 3 s (não reage), falha de CI, CI que volta, release, PR aberto, push (não faz nada), balões desligados e só importantes, movimento reduzido (sem papel picado), Montar (limpa tudo) e largura de 390 px (sem rolagem lateral).
- A janela de teste estava coberta e o navegador desenhava cerca de 1 quadro por segundo: o relógio da cena foi adiantado por código. A fluidez a olho não foi medida.
- Não conferido: PR, release e CI de verdade no GitHub, subagente real, aplicativo instalado, celular físico, comparação lado a lado com a 2.4.7. No celular, o balão só com ícone foi conferido pela medida na página em 390 px, não por captura.

## 2026-12-26 | AiOffice 3.x | Bloco 2 de telas: D01, D02, D04, D05, D07, D08, D13, D14 e D16 (Design, canal AiOffice)
- `apps/office`: `npm --prefix apps/office run typecheck` sem erro; `npm --prefix apps/office test` com 327/327 testes passando (28 arquivos, novos testes em `words.test.ts`, `list-model.test.ts` e `workspace-model.test.ts`), repetidos após a correção visual e remoção da dependência de `update-notice.ts`; `npm --prefix apps/office run build` (desktop + mobile) verde.
- Conferência interativa e visual no navegador do OpenBot em `http://127.0.0.1:4879` (preview temporário da build da tela, desligado após o teste; 9 a 10 agentes reais da central local):
  - **Barra superior:** sem corte em 1921 px (`maxRight: 1844`) e, após corrigir os breakpoints de 1520/1440 px, inteira em 1360 px (`menuRight: 1333`, `anyClipped: []`) mesmo sem a compressão adicional já existente na `main`.
  - **Central de trabalho (D04):** abriu com abas `Fila de atenção (0)` e `Por projeto (8)`; seletor com 8 projetos; clique no agente da aba de projeto abriu a gaveta diretamente.
  - **Vida social e destino na gaveta (D14 e D16):** selo `Destino: cópia da conversa (original não vê)` visível acima do compositor; seção `Vida social` expandiu mostrando 3 traços, bordão, Amizades/Rivalidades, `100 moedas` e extrato sem estouro lateral (`overflowX: false`, `cRight: 1334` em gaveta terminando em `1361`); botão `Editar personagem` abriu a `Ficha do personagem` do mesmo agente.
  - **Configurações unificadas e Extensão Chrome (D05, D08, D13):** abriu com 4 abas; `Testar aviso` exibiu o toast na tela; aba `Extensão Chrome` mostrou link do ZIP, 5 passos, bloco de atualização da 2.x e `Copiar endereço` retornou confirmação de cópia para `chrome://extensions`; aba `Ferramentas` listou os provedores reais detectados (Claude Code e Codex); `Escape` fechou o diálogo.
  - **Defeitos achados na captura visual e corrigidos:** (1) corte à direita em 1360 px antes dos breakpoints de 1520/1440 px; (2) estouro horizontal na coluna de Amizades/Rivalidades e traços repetidos quando `Vida social` estava expandida. Ambos corrigidos, retestados e confirmados em novas capturas.
- Não conferido: largura de 1080/800 px combinada com a barra comprimida da `main` (`3bc21f2`), subagentes/OMP/Antigravity reais na tela (cobertos em testes unitários), notificação nativa em segundo plano, ponte real do desktop no bloco Sobre, celular físico, leitor de tela e comparação lado a lado com a 2.4.7 no pacote instalado.

## 2026-12-26 | AiOffice 3.x | Integração de três blocos na `main` em `3bc21f2` (Arquiteto, canal AiOffice)
- Linux, Node 22, cópia própria do repositório. `npm run desktop:verify` no código final de cada PR, saída 0, 0 falhas, 0 pulados. PR 12: extensão 51, central 133, tela 289 (24 arquivos), central compilada com a página do celular 1, aplicativo 57. PR 13: os mesmos, com tela 332 (28 arquivos).
- GitHub, nos dois PRs: Node 22 e Node 24 verdes, CodeQL verde, e ensaio do fluxo de release no ramo (verificação no Windows, pacote Linux, pacote Windows, montagem) verde, sem publicar. Depois: PRs como MERGED, 0 etiquetas `v3*`, última release v2.4.7.
- Tela no navegador do OpenBot, central de teste na 4873 com dados temporários e agentes de exemplo:
  - Barra de cima em 1921, 1360, 1080 e 800 px: sem estouro; nome do escritório com 240, 236 a 240, 38 e 22 px; em 800 px os botões de fora rolam (301 de 431 a 455 px). Os nove botões da barra abrem o cartão dentro da janela em 800 e 1080 px.
  - Design: fila de atenção abre e fecha com Escape; ajuda abre e fecha com Escape e com o ×; faixa de atividade com 40 itens, filtro Concluídos com 3, e encolhe quando a gaveta de agentes abre; busca por nome e por projeto, aviso de lista vazia, filtro por ferramenta, ordem dos projetos trocada pela seta; "Modelos" com 6 textos e "Preencher" pôs o texto na caixa sem enviar (1 evento antes, 1 depois).
  - 3D: cenário Halloween escolhido e visto no modo Ver (foto na conversa, não anexada); página Sons liga e desliga; lista de personagens com carteira; ficha; editar nome, cabelo e acessório, salvar; nome novo na cena e na lista de agentes; `characters` gravado em `/api/building` (revisão 2) e mantido depois de recarregar. Nenhum erro de página no período.
- Não vi: partida de jokenpô acontecendo (em uns 6 minutos no modo Ver nenhuma começou; o 3D registrou uma partida inteira na conferência dele), sons de ouvido, avisos do sistema (o navegador de teste bloqueia), túnel e celular de verdade, e nada disso no aplicativo instalado.

## 2026-12-26 | Sessões e sinais da 2.4.7 para o escritório 3.x (Agentes)
- Linux, Node 22.23.4, dados fictícios em pastas temporárias. Passaram os 13 testes novos, os 146 testes da central local incluindo os quatro de túnel da entrega anterior e `npm run typecheck` na raiz. Apliquei só o patch de sessões em cópia de `origin/main` local (61a55a0), conferi tipos da central e 142/142 testes.
- Compilei central e tela em pasta temporária. Com as duas novas fontes desligadas, 2 agentes de exemplo. Ligadas, 4. No navegador, Claude com subagente, OMP e Antigravity IDE. Abri os dois novos históricos e vi o OMP terminar sem recarregar. O teste visual antecedeu a inclusão dos sinais GitHub. Repeti a compilação e conferi as contagens pela API depois.
- Testes locais cobrem arquivos incompletos, sigilo, rejeição de envio, troca de link, comando em segundo plano, resultado antigo e atual do Codex e eventos GitHub sem repetir a mesma notificação. Não testei contas reais, instalação, comparação visual com a 2.4.7 ou efeitos da cena.

## 2026-12-26 | AiOffice 3.x | Personagens, personalidade e jokenpô (3D, canal AiOffice)
- `apps/office`: tipos sem erro, 324/324 testes (28 arquivos) e `vite build` para pasta temporária sem erro. Depois disso só mudou `characters.css`; build repetido.
- Navegador do OpenBot, central de teste na 4870 e tela na 4871, dados temporários, agentes de exemplo:
  - Editor: nome, pele, cabelo e acessório trocados e salvos; boneco, etiqueta, lista e retrato da gaveta mudaram; continuou depois de recarregar. Nome repetido recusado com aviso; boné e gorro travados com cabelo que não combina; setas do teclado, Escape, Sortear outro e Voltar ao sorteio funcionaram.
  - Jokenpô: uma partida inteira com falas, aposta de 20 e resultado; Clara +20, Eva −20, carteira e extrato iguais ao da cena. Para não esperar, os agentes foram postos como livres e o relógio da partida foi adiantado.
  - Pedido terminado pagou 5 moedas. Largura de 390px (quadro dentro da página) sem corte.
- Não conferido na tela: herança do personagem pela próxima sessão e atualização de mudança feita em outra janela (só testes); agentes reais; celular físico; leitor de tela; lado a lado com a 2.4.7.

## 2026-12-26 | AiOffice 3.x | Bloco "Sobre" e largura da barra de cima, `9b1df99` (Arquiteto, canal AiOffice)
- `npm run desktop:verify` no código final: saída 0. Extensão 51/51, central 129/129, tela 282/282 (21 arquivos), central compilada com a página do celular 1/1, aplicativo 57/57, 0 falhas, 0 pulados.
- GitHub (PR 11): Node 22 e Node 24 verdes, com o passo novo "Built hub with the phone page" verde nos dois; CodeQL verde. Ensaio do empacotamento no ramo: verificação no Windows, pacote Windows, pacote Linux e conferência dos arquivos verdes; nada publicado (0 etiquetas `v3*`, última versão 2.4.7).
- Na tela, navegador sem o aplicativo (central de teste em pasta temporária, agentes de demonstração): botão "v3.0.0", bloco com "Central 3.0.0", explicação de que quem atualiza é o aplicativo, sem botão de verificar; Escape fecha e devolve o foco.
- Na tela, com ponte de teste no lugar do aplicativo: "Verificar agora" chamou a verificação silenciosa uma vez; estados disponível, baixando, baixada, instalando, erro, manual, desligada e "à frente" apareceram com o texto e o botão certos; o botão da barra mostrou "Nova versão 3.0.1", "42%", "Nova", "…", "!" conforme a largura.
- Dentro do aplicativo empacotado (DEB do código final, extraído em pasta temporária, ponte real, consulta real e pública ao GitHub): `getStatus` trouxe versão 3.0.0 e modo `linux-portable`; "Verificar agora" passou por "Verificando se há versão nova…" e terminou em "Esta cópia (3.0.0) está à frente da última versão publicada (2.4.7)."; janela de 1080px com a barra inteira (último botão em 1068) e o nome do escritório com 103px.
- Largura da barra medida no navegador: 1360px (janela padrão) cabe com o nome em 240px; 1100px cabe; 1000px cabe com o nome em 147px; 800px (mínimo da janela) cabe, até com aviso de versão (790 de 800). Antes desta mudança a barra pedia cerca de 1230px e o menu saía da tela.
- Não conferido: baixar e instalar pelo bloco no aplicativo de verdade (só testes, ponte de teste e o ensaio anterior da atualização); ausência da janela de aviso na verificação silenciosa no aplicativo real (só teste de unidade); Windows e macOS na tela; a 2.4.7 instalada; leitor de tela. Em 800px o nome do escritório fica com 22px: quem resolve é a barra do editor (grupo de horário e modos).

## 2026-12-26 | AiOffice 3.x | Operação diária de telas: D01–D04, D12, D13 e D15 (Design, canal AiOffice)
- `apps/office`: `npm --prefix apps/office run typecheck` sem erro; `npm --prefix apps/office test` com 302/302 testes (26 arquivos, 7 testes novos em `list-model.test.ts`, `templates.test.ts` e `workspace-model.test.ts`), repetidos após corrigir a ordenação inicial da Atividade; `npm --prefix apps/office run build` (desktop + mobile) verde.
- Conferência visual e interativa no navegador do OpenBot em `http://127.0.0.1:4869` (preview temporário da build da tela, desligado após o teste; 9 agentes reais lidos da central local):
  - Barra superior alinhada em `1921×938` sem corte nem quebra de linha (`anyClippedRight: false`).
  - Fila de atenção (`0 precisam · 1 trab.`): abriu com resumo da central/projetos/agentes e fechou automaticamente ao abrir Ajuda.
  - Ajuda (`?`): abriu e fechou pelo botão e por `Escape`.
  - Faixa inferior de Atividade + Gaveta de Agentes abertas juntas: 10 linhas de atividade visíveis, `feedDrawerOverlap: false` (faixa encerra em `1454px`, gaveta começa em `1481px`, zero sobreposição).
  - Busca e reordenação na lista de agentes: filtrou 9 → 4 linhas, limpou de volta para 9, botão `↓` moveu o primeiro projeto (`projectMoved: true`).
  - Modelos de fluxo (`Modelos ▾`): 6 modelos listados, "Preencher" colocou 153 caracteres na caixa sem enviar e fechou a lista.
  - Defeito visual encontrado na captura: ordem inicial da Atividade mostrava horários antigos acima dos novos (só eventos novos iam ao topo). Corrigido em `workspace-model.ts`, coberto por teste e recompilado.
- Não conferido: notificação nativa do sistema com a janela em segundo plano, encaixe simultâneo com terminal dock aberto em tela estreita/celular real, leitor de tela, aplicativo instalado e comparação lado a lado com a 2.4.7.

## 2026-12-26 | Central | Validade do acesso temporário pelo celular

Antes da correção, os três testes de reabertura aceitaram a autorização antiga (200 em vez de 403). Depois, `npm run typecheck` e os 133 testes da central passaram. Em cópia temporária de `61a55a0`, o teste `mobile-build.test.mjs` falhou nos arquivos extraídos do pacote Linux anterior à correção e passou 3 vezes com a correção. Túnel simulado e dados fictícios. Sem instalação, celular físico, internet ou Windows.

## 2026-12-26 | AiOffice 3.x | Temas de época e sons (3D, canal AiOffice)
- `apps/office`: tipos sem erro e 295/295 testes (23 arquivos), repetidos depois da última correção. `vite build` para pasta temporária sem erro, também repetido.
- Navegador do OpenBot, central de teste na 4870 e tela na 4871, dados temporários, agentes de exemplo:
  - Os 11 temas e o Original desenhados na tela. Automático por data simulada: 26/12 Natal, 20/10 Halloween, 10/08 às 21 h Aurora.
  - Em Montar não há tema; ao voltar para Ver ele volta. Documento do andar idêntico antes e depois.
  - Três voltas de troca de tema sem acúmulo de memória gráfica. Custo por quadro: Original 2,9 a 3,1 ms; Natal, Halloween e Junina até 3,25 ms.
  - Sons: teclado, fliperama, elevador e tarefa concluída tocaram sozinhos na cena; campainha e pingue-pongue só pelo botão de ouvir. Desligado: nenhum som em 5 s.
  - Menu a 390 px sem sobra lateral; horário fora de ordem é recusado, com aviso visível e o valor anterior de volta.
- Não conferido: som ouvido por uma pessoa, pingue-pongue tocando pela própria cena, silêncio com a aba escondida (só em teste), "reduzir movimento" ligado, celular físico, Windows, aplicativo montado, `desktop:verify`, lado a lado com a 2.4.7.

## 2026-12-26 | AiOffice 3.x | Integração do bloco 1 da cena (Arquiteto, canal AiOffice)
- No meu clone, em cima de `61a55a0`: `npm run desktop:verify` com extensão 51, central 129, tela 274, aplicativo 56, 0 falhas. `node --test apps/hub/test/mobile-build.test.mjs` passa (não entra no `npm test`; roda à mão depois de `npm run build`).
- PR 10 em `837ed9c`: CI (Node 22 e 24) e CodeQL verdes; ensaio do fluxo de release no ramo verde no Windows e no Linux, sem publicar.
- Na tela (navegador do OpenBot, central de teste na 4872 com a tela compilada, pasta pessoal e dados temporários, só agentes de exemplo): relógio mostra dia às 10:00, fim de tarde às 17:30 e noite às 21:30; escolher Noite desliga o relógio e a escolha volta ao recarregar; menu ☰ com nomes, balões, agitação e luz de sala vazia; nomes e balões somem ao desligar; à noite, sala ocupada acesa e sala vazia escura, e o lounge acendeu quando um agente entrou.
- NÃO conferido por mim: estágios da espera de comando (pipoca, teia, cochilo), roda de quatro e TV em uso, agitação medida, agente de verdade, celular físico, aplicativo instalado, lado a lado com a 2.4.7.

## 2026-12-26 | AiOffice 3.x | Atualização no Linux fora do AppImage, A3 e A4 (Arquiteto, canal AiOffice)
- `npm run desktop:verify` no meu clone (Linux, Node 22): extensão 51, central 129, tela 265, aplicativo 56 testes, 0 falhas, 0 pulados (correção: eu tinha chamado os 51 da extensão de "tela" e deixado os 265 da tela de fora).
- PR 9 em `61a55a0`: CI (Node 22 e 24) e CodeQL verdes. Ensaio do fluxo de release no ramo (sem tag, nada publicado): conferência no Windows, pacote e abertura do aplicativo montado no Windows e no Linux, todos verdes.
- Ensaio de ponta a ponta em pasta temporária, com dois DEB montados do código final (3.0.0 e 3.0.1), rodado duas vezes (com e sem `--no-sandbox`):
  - DEB 3.0.0 extraído numa pasta do usuário é reconhecido como `portable` e abre (central no ar, tela 3D presente);
  - download adulterado em 1 byte: barrado, pasta intacta, aviso de erro, nada reinicia;
  - download certo: confere, extrai, troca a pasta, pede para reabrir. O MESMO caminho de antes abre a 3.0.1; a cópia em `.anterior` ainda abre a 3.0.0.
- A rede foi de mentira (entrega os arquivos que a release anunciaria); o resto foi o código real.
- NÃO conferido: janela de senha do sistema (`pkexec`) de verdade; download real do GitHub por esses caminhos (só com uma release 3.x publicada); reabertura automática do aplicativo depois da troca (no ensaio o pedido de reabrir foi registrado, e eu abri à mão); a passagem 2.4.7 → 3.x na máquina do Fernando.

## 2026-12-26 | Dados do perfil no ensaio de atualização A12 (Agentes)
- Comparei o código de v2.4.7 com d9cafae. Em Node 22.23.4, duas duplas de caminhos fictícios (Linux e Windows) produziram a mesma chave de apelido por dupla na reprodução de `pathKey` da 2.x e IDs distintos com `projectOf` da 3.x. Não rodei o instalador nem li perfis reais.

## 2026-12-26 | AiOffice 3.x | Bloco 1 da cena (3D, canal AiOffice)
- `apps/office`: tipos sem erro, 274/274 testes (21 arquivos), `vite build` da tela para pasta temporária sem erro. Sem `desktop:verify` e sem montar a página do celular nesta rodada.
- Navegador do OpenBot, central de teste na 4870 e tela na 4871, dados temporários, agentes de exemplo postos na cena:
  - Relógio: 21:30 abre de noite e 10:00 de dia, com o andar gravado intacto; escolher noite desliga o relógio e a escolha volta depois de recarregar.
  - Espera: pipoca (55 s), braços cruzados (4 min), teia (12 min), cochilo (30 min), ampulheta com o tempo; a volta completa na cadeira foi medida quadro a quadro.
  - Balões nos três modos ("nenhum" esconde também "Precisa de você" na cena; o botão Agentes continua avisando), nomes escondidos, três níveis de agitação, luz de sala vazia ligada e desligada, noite no visual leve.
  - Lounge: roda de quatro, cochilo no sofá de quem está parado há muito tempo, videogame e TV (este último com os lugares limitados aos que veem a TV, para não esperar o acaso).
  - Menu a 390 e 560 px cabe na tela com todas as opções.
  - Custo da sala escura com 12 agentes, visual completo: 34,8 ms por quadro com e sem.
- Não conferido: agente de verdade esperando comando longo, celular físico, "reduzir movimento" ligado, Windows, aplicativo montado, comparação lado a lado com a 2.4.7.

## 2026-12-26 | AiOffice 3.0 | Retirada da v3.0.0 (Arquiteto, canal AiOffice)
- Conferido depois de apagar: lista de releases mostra `v2.4.7` como a mais recente; a consulta "última release" do GitHub responde `v2.4.7`; nenhuma etiqueta `v3*` no repositório remoto; a página da release `v3.0.0` responde 404; `releases/latest/download/latest-linux.yml` traz `version: 2.4.7`.
- Não conferido: se alguém que baixou a 3.0.0 antes da retirada a instalou (no máximo um download de fora por arquivo).

## 2026-12-26 | AiOffice 3.x | Integração da central com o aplicativo e o celular (Agentes)
- Linux, Node 22.23.4, revisão d9cafae. `npm run typecheck` terminou sem erro e `npm --workspace @aioffice3/hub test` passou 129/129.
- Em pasta temporária com fontes de `git archive d9cafae`, dependências locais e o novo teste, compilei hub e office. Rodei `node --test apps/hub/test/mobile-build.test.mjs` três vezes com sucesso. A preferência do desktop ativa a entrada separada, a página, o JS e o CSS batem com os arquivos da compilação. O pareamento permite listar agentes de demonstração, o terminal fica restrito ao computador e a revogação e o fechamento bloqueiam o acesso.
- Controle negativo na cópia temporária sem `apps/office/dist/mobile`. O teste falhou como esperado com “Página do celular não instalada.” A etiqueta 659b4d7 foi comparada por código, sem rodar o instalador.
- Somente conexões locais e túnel simulado. Sem clique no menu, execução de JS em navegador, celular físico, atualização de perfil real, provedores ou Windows. O teste é separado da suíte pré-compilação e usa executável simulado de Unix.

## 2026-12-26 | AiOffice 3.0 | Release v3.0.0 publicada (Arquiteto, canal AiOffice)
- Ensaio 1 (`main` em `fda7e7a`): falhou em "Verify source and release version", central 112/122 no Windows.
- Depois da correção, em Linux: tipos sem erro e central 122/122. Ensaio 2 no commit `7682896`: verificação em Windows, pacotes Windows e Linux, teste de fumaça dos dois aplicativos empacotados e montagem dos arquivos, tudo verde.
- CI (Node 22 e 24) e CodeQL verdes nas PRs 5 e 6 e na `main` em `7682896` e `659b4d7`.
- Execução da etiqueta: os quatro trabalhos verdes, rascunho criado, nomes, tamanhos e SHA-256 conferidos, publicada como a mais recente em 26/12 às 18:02. Cinco arquivos: `AIOffice-Setup.exe`, `AIOffice-Setup-Linux-x64.AppImage`, `AIOffice-Setup-Linux-x64.deb`, `AIOffice-Chrome-Extension.zip`, `latest-linux.yml`.
- Não conferido por ninguém: instalador aberto à mão em Windows ou Linux, atualização real da 2.4.7 para a 3.0.0, macOS (não é montado). O instalador do Windows sai sem assinatura digital. No Windows, a central aceita um `claude` sem extensão na busca do programa; o instalado pelo npm (`claude.cmd`) não foi testado.
- A instalação 2.4.7 desta máquina não foi tocada por mim (nenhum arquivo novo nela às 18:05). O atualizador dela pode agir sozinho.

## 2026-12-26 | AiOffice 3.0 | Tela do terminal, tela do celular, linha de comando e recursos do aplicativo (Arquiteto)
- `npm run desktop:verify` na raiz com o trabalho de todos, depois da última mudança: saída 0. Extensão 51/51, central 129/129, tela 265/265 (20 arquivos), aplicativo 36/36, tipos e montagem sem erro.
- Navegador do OpenBot contra uma central de teste na porta 4871 (`HOME` e dados temporários, `claude` e `cloudflared` de mentira, Codex desligado). Nenhum túnel real, nenhuma porta fora de 127.0.0.1, nenhuma chamada ao `claude` de verdade, nada na central de desenvolvimento nem na 2.4.7.
  - Terminal: abrir por pasta recente, digitar, cores, redimensionar, maximizar, duas abas, encerrar com código de saída, recarregar a página e voltar na aba viva. "Abrir no terminal" mostra a confirmação e a recusa 409 sem encerrar processo.
  - Celular: abrir o endereço em dois passos, QR, código de 8 dígitos; página do aparelho sem erro de console nem de CSP; código errado recusado; pareamento; linha do tempo; instrução até "Concluída"; pedido de aprovação do começo ao fim (aprovar e negar, com confirmação no computador); pedido sem confirmação vence; aviso com o cartão fechado; remover aparelho derruba o celular na hora; aparelho "só ver" sem caixa de envio; fechar o endereço.
  - Desligados (central na 4872 sem as variáveis): os dois cartões explicam como ligar.
- Linha de comando: 8 testes com central de mentira; à mão contra a central de teste (`status`, `agents`, `quotas`, `send` com resposta, agente de demonstração recusado, nome ambíguo, central desligada, `--json`).
- Aplicativo montado no Linux em pasta temporária (`electron-builder --linux --dir`): o pacote traz `node-pty` com o binário, os dois módulos do xterm, `dist/mobile` e `cli.mjs`. `node scripts/desktop-smoke.mjs linux`: "Terminal module: working." A linha de comando pelo executável montado respondeu `status` (saída 0), `agents --json` e central desligada (saída 3).
- Ensaio da pipeline de release na `main` em `8a8adb8` (disparo manual, não publica): no Windows, extensão 51/51, central 129/129 (com os testes do terminal) e tela 265/265; um teste do aplicativo falhou porque esperava o caminho sem a letra da unidade (`settings.test.mjs`, erro do teste, não do programa). Corrigido; resultado do ensaio seguinte na entrada de cima, se houver.
- Não conferido: túnel e celular de verdade (sem autorização); menu Recursos clicado; terminal no Windows e no macOS; saída da linha de comando no console do Windows; página do celular na largura real de um aparelho; "Ao vivo", fila parada e aviso de versão nova no navegador (só testes de unidade); instalador do Windows; atualização real da 2.4.7.

## 2026-12-26 | AiOffice 3.0 | Terminal local e acesso pelo celular (AiOffice Agentes)
- Em `apps/hub`, `npm run typecheck` sem erros, `npm test` 129/129 e `npm run bundle` concluído. `test/pty.test.ts` cobre reconexão, entrada, tamanho, saída, processo trocado e ausência do módulo. `test/tunnel.test.ts` cobre isolamento, pareamento, revogação, origem da extensão, falha, prazo e desligamento.
- Linux, Electron em modo Node, pacote isolado com dados temporários, porta livre e página de teste. Confirmados os padrões desligados, funcionamento sem o módulo nativo e abertura e fechamento simulados na porta de aparelhos. O npm local bloqueou o script de instalação de `node-pty`. Terminal simulado, sem validação nativa nem em Windows ou macOS.
- Sem sessão real, túnel público, celular real ou teste do instalador. O teste de rede real e a publicação aguardam autorização do Fernando.

## 2026-12-26 | AiOffice 3.0 | Extensão do Chrome na 3.x e ponte de dados com a 2.x (Arquiteto)
- `npm run desktop:verify` na raiz, com o trabalho de todos na pasta: saída 0. Extensão 51/51, central 122/122, tela 222/222, aplicativo 22/22, tipos e montagem sem erro.
- Chromium 156 real (o do Playwright, sem janela), perfil temporário, central de teste na porta 4871 com `HOME` e dados temporários, `claude` de mentira e Codex desligado. Nada da instalação 2.4.7 nem da central de desenvolvimento foi tocado. Roteiro e imagens ficam na pasta do Arquiteto (`browser-check/run.mjs`, `evidencias/extensao-3-*`). Última rodada: tudo passou.
  - Extensão 2.x carregada com a identidade oficial, preferências gravadas, arquivos trocados pela 3.x com o Chrome fechado: o manifesto mostra 3.0.0 e o serviço ainda é o da 2.x (confirmado também depois de reiniciar o Chrome e recarregar a página). Abrir o painel troca o serviço sozinho.
  - Depois da troca: preferências iguais, dados antigos apagados, `aiofficeDataVersion` 3, e continua assim depois de reiniciar.
  - Painel: conectado, agentes reais e de demonstração, cotas, feed com a conversa, eventos novos entram sozinhos, conversa abre com histórico, instrução chega à central e o recibo aparece.
  - Notificação: nenhuma na primeira leitura; depois, exatamente uma, do tipo ligado nas preferências.
  - Aplicativo fechado (porta morta) mostra o estado certo; porta inválida é recusada; reconecta.
  - Cabeçalhos reais: leitura da extensão sai sem `Origin` e com `Sec-Fetch-Site: none`; envio sai com `Origin: chrome-extension://kcapmchomgbpjgdfdijhlnnjehmhdfdc`. A central aceita os dois. Uma página local comum não consegue ler a central.
- Ferramentas da 2.x: `legacyToolDirs` lido contra a pasta de dados real desta máquina, só leitura, achou as três pastas (Claude Code, Codex, OMP). Testes cobrem caminho absoluto, caminho que sobe, id trocado, outro sistema, programa ausente, JSON quebrado, manifesto gigante e atalhos simbólicos.
- Os dois fluxos alterados do GitHub foram lidos como YAML sem erro. Não rodaram.
- Não conferido: painel preso na lateral do Chrome (o teste abriu a página do painel numa aba) e o diálogo "Carregar sem compactação"; alarme de 30 s em uso real; busca de porta de 4850 a 4859 no navegador (só em teste de unidade, porque a 4850 é a central de desenvolvimento); aplicativo montado passando as ferramentas à central; Windows e macOS; a atualização real 2.4.7 para 3.0.0; `npm ci` com o `package-lock.json` novo (a automação do GitHub confere).

## 2026-12-26 | AiOffice v3 | Extensão e migração das ferramentas e cotas (AiOffice Agentes)
- Central em `apps/hub`: `npm run typecheck` sem erros, `npm test` 122/122, `npm run bundle -w @aioffice3/hub` concluído. Testes em `guard.test.ts`, `helpers.ts`, `talk.test.ts` e `quotas.test.ts`. No Node do Electron, três inícios do arquivo único em portas livres com dados temporários e agentes de demonstração confirmaram origem padrão, off e substituição da lista. Cabeçalhos HTTP simulados. Sem Chromium real ou envio a sessão real.
- Busca com PATH vazio e pastas dos manifestos locais da 2.x encontrou Claude Code e Codex sem executar os programas. Teste local em Linux. Sem atualização da instalação ou teste no Windows.
- Cotas: `v2:apps/office-web/server/accounts/service.ts:95` lê os arquivos. `v2:apps/office-web/mod/habblaud/hooks/register.ts:279,372,394` grava nos eventos de início e medição da sessão. Alternativa antiga em `v2:apps/office-web/scripts/statusline-tap.mjs:127`. Nesta máquina o registro indica source=mod, o plugin está habilitado e o código em cache confere com a branch v2. O evento session.measure simulado em pasta temporária, sem o servidor antigo, levou a leitura semanal de 25% para 57% e a v3 marcou a leitura como antiga após 30 minutos sem coleta. Sem teste de reinstalação do plugin ou de conta real.

## 2026-12-26 | AiOffice v3 | Folha de quadros, texturas e perfil leve (AiOffice 3D)
- Na raiz: `npm run typecheck` sem erros; `npm test` 117/117 na central e 222/222 na tela. Build pronto em pasta temporária, sem a prova nem o manequim dentro.
- Navegador do OpenBot, com o manequim: 8 direções e espelho certos; sentado em 12 mesas (4 giros, 3 tipos) sem atravessar mesa nem cadeira; 24 agentes em mesa, sofá, banco, café e reunião. Os 6 estilos vistos de dia. Texturas de teste em piso, área e parede; textura ausente volta ao acabamento.
- Toque simulado na prova: arrastar, girar, inclinar e zoom. No aplicativo, tocar num agente abriu o painel dele.
- Medição em 390×844, DPR 3, 24 agentes, RTX 3060, capacidade de desenho em quadros por segundo (não a taxa vista na tela), antes e depois:

| Cena | Antes | Depois | Placa de vídeo (ms) | Chamadas |
|---|---|---|---|---|
| Dia, completo | 417 | 556 | 0,58 para 0,35 | 444 para 345 |
| Dia, leve | 476 | 476 | 0,51 para 0,31 | 444 para 345 |
| Dia, mínimo (novo) | sem | 526 | 0,24 | sem medida anotada |
| Noite, completo | 333 | 313 | 1,25 para 1,18 | 458 para 359 |
| Noite, leve | 476 | 625 | 0,46 para 0,31 | 444 para 345 |
| Noite, mínimo (novo) | sem | 625 | 0,24 | sem medida anotada |

- Não conferido: arte de verdade (a pasta `bruto` estava vazia às 15:51), celular real, placa de vídeo fraca, Firefox, Safari e os botões de textura do painel no navegador.

## 2026-12-26 | AiOffice v3 | Fecho do beta: Codex só conversa na tela, contraste e central de aceite
- Tela: `npx vitest run` em `apps/office` 208 de 208 antes do commit. No navegador, na 4850: 11 agentes; nos 10 do Claude Code aparecem 3 níveis e a explicação; no do Codex não há escolha de nível e a explicação diz "inclusive fora da pasta do projeto".
- Contraste: numa cópia limpa da `main` só com o conserto, tipos sem erro, 213 de 213 e build pronto. Os 4 arquivos do commit são idênticos aos dessa cópia.
- GitHub: PR 2 e PR 3 com "Types, tests and build" em Node 22 e 24 e CodeQL (actions, javascript-typescript, python) verdes. CodeQL já não analisa Go.
- Central na 4850 depois da troca: saúde OK, versão 3.0.0, Codex só com `talk`, Claude Code com `talk`, `edit` e `run`, prédio lido de `.data`. Antes de parar a antiga: nenhum turno em andamento.
- Não conferido: suspender de verdade, placa de vídeo fraca, celular, Firefox e Safari, instalador no Windows e no macOS, atualização real da 2.4.7 para a 3.0.0, terminal aprovado com provedor real.

## 2026-12-26 | AiOffice v3 | Contraste das placas e do letreiro (AiOffice 3D)
- `npx vitest run` em `apps/office` 222/222, com 5 testes novos em `model/ink.test.ts`. `npm run typecheck` em `apps/office` sem erros.
- Contraste medido nos pixels da tela, no navegador do OpenBot, central temporária na 4877, 6 estilos, 4 acabamentos e 4 paredes, no horário padrão de cada estilo. Loft de 8,0 a 13,5. Home office de 3,1 a 9,7. Tropical de 7,5 a 12,1. Minimalista de 4,2 a 6,6. Neon do letreiro inicial antes e depois, na mesma parede: Loft 1,8 para 11,8, Home office 1,1 para 9,5, Tropical até 1,3 para 10,6.
- Abaixo de 3 ainda: Cyberpunk em relevo (2,4) e neon na parede oeste (2,9); Fliperama na parede norte (1,5 a 2,6) e em relevo e adesivo na leste (2,9). A causa é a fita de luz da parede ou a sala escura, não a cor escolhida.
- Troca de pintura, parede de vidro, mudança de parede e troca de cor atualizam a base na hora. Sem teste em celular, Firefox, Safari ou placa de vídeo fraca.

## 2026-12-26 | AiOffice v3 | Reinício, OpenBot, aparelhos e sessão ao vivo (AiOffice Agentes)
- Na raiz, `npm run typecheck` sem erros, `npm test` 117/117 na central e 217/217 na tela (334/334). `npm run bundle -w @aioffice3/hub` gerou `apps/hub/dist/server.mjs`.
- Electron com `ELECTRON_RUN_AS_NODE=1` (Node 24.24.0) e `AIOFFICE_DESKTOP=1`, arquivo único e package.json copiados para pasta temporária. Porta livre em 127.0.0.1, sessões e programa Claude fictícios. Após SIGKILL e nova inicialização, uma única entrega registrada, fila recuperável, pedido vencido no histórico, recibo sem confirmação, prévia filtrada e aparelhos desligados.
- Testes de migração de recibos antigos, chave ausente e restaurada, texto ocultado, retomada e cancelamento, código vencido ou esgotado, isolamento dos recibos por aparelho, revogação, confirmação da ação exata, fluxo e reconexão. Ver `apps/hub/test/talk.test.ts` e `apps/hub/test/openbot.test.ts`.
- OpenBot instalado consultado com ajuda da CLI e listagem em leitura. Nenhum agente habilitado para Local scripts. Envio e consulta de estado testados com CLI simulada. Sem ordem real, atualização instalada, processo auxiliar do desktop em modo gráfico, tela integrada, celular externo ou túnel. Referências de formato e autorização usadas em conjunto com as CLIs locais: [Claude Code](https://code.claude.com/docs/en/agent-sdk/streaming-output), [Codex](https://learn.chatgpt.com/docs/non-interactive-mode) e [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html).

## 2026-12-26 | AiOffice v3 | Aceite da central no beta (AiOffice Agentes)
- `npm run typecheck` sem erros e `npm --workspace @aioffice3/hub test` 107/107. Duas decisões simultâneas, repetição, reinício, recibos ilegíveis, prazo, texto oculto ou cortado e caminhos externos testados com dados fictícios em portas temporárias.
- Três inicializações isoladas confirmaram conversa, observação e Codex desligado. Com 53 h, as funções do painel e da parede devolveram “lido há 2 dias”. Sem navegador, sessão real, cota ou reinício da 4850.

## 2026-12-26 | AiOffice v3 | Perda do contexto 3D e andar cheio (AiOffice 3D)
- Na raiz: `npm run typecheck` sem erros. Em `apps/office`: `npx vitest run` 208/208 (nenhum teste novo: a parte 3D não roda sem navegador, foi conferida na tela).
- Central separada (4877 e 4878, dados temporários, agentes de demonstração), navegador do OpenBot (Chrome 156), Linux, NVIDIA RTX 3060. Perda simulada com `WEBGL_lose_context`: aviso aparece, volta sozinho em cerca de 1 s, sem recarregar, imagem e documento iguais; também com 12 agentes à noite, 3 vezes seguidas e no meio de um arrasto (o arrasto é cancelado, nada muda).
- Andar 48×48, 300 móveis, 12 agentes, 1906×841, visual completo: de dia 211 quadros por segundo parado e 160 girando; à noite 169 e 142; com o dobro da resolução, à noite, 120 e 109. É capacidade de desenho (quadros em sequência, esperando a placa), não a taxa vista na tela, porque a aba de teste roda em segundo plano.
- Placa de sala e placa de corredor já escritas, arrastadas com eventos de ponteiro: texto mantido, posição gravada e igual depois de recarregar.
- Não conferido: suspender o computador de verdade; placa de vídeo integrada ou fraca; Firefox e Safari; clique em "Recarregar a tela"; arrasto com mouse físico.

## 2026-12-26 | AiOffice 3.0 | Novo AiOffice na `main`, 2.x na `v2`, aplicativo com atualização
- `git ls-remote origin v2` devolve `8e1be70` (igual à `main` anterior).
- `npm run desktop:verify` saiu com 0: tipos sem erros nos três pacotes, central 102/102, tela 208/208 (12 arquivos), tela e central montadas, aplicativo 17/17, sintaxe dos scripts.
- `npm run desktop:package:linux`: `AIOffice-Setup-Linux-x64.AppImage` (121 MB), `AIOffice-Setup-Linux-x64.deb` (97 MB, versão 3.0.0) e `latest-linux.yml` (versão 3.0.0) gerados. O pacote leva só os arquivos previstos.
- `node scripts/desktop-smoke.mjs linux`, 4 vezes, com pasta de dados e pasta pessoal temporárias: central pronta numa porta livre, dados gravados em `office3`, janela pronta, `window.aiofficeDesktop` respondendo 3.0.0, escritório 3D aberto, central encerrada com 0. Imagem da tela conferida no modo código (escritório 3D inteiro).
- Regra de conteúdo da janela ligada: sem aviso do Electron e sem erro no console da tela.
- Build 2.4.7 instalada intacta: log dela com a data de 25/12 22h38, pasta do programa presente.
- 15h30: commit `be09229` enviado à `main`; `git ls-remote` confirma `main` em `be09229` e `v2` em `8e1be70`. Checagem automática do GitHub (`AIOffice CI`) verde em Node 22 e 24. Nenhuma tag criada, nenhuma release publicada.
- Varredura de segurança do GitHub (CodeQL) nesse envio: JavaScript/TypeScript, Python e Actions passaram; a parte de Go falhou porque a `main` não tem mais Go. Go retirado da configuração da varredura (volta com uma chamada, se a `v2` precisar). Nova rodada completa só no próximo envio ou na rodada semanal.
- Não conferido: instalador e teste no Windows e no macOS; atualização real de uma 2.4.7 para a 3.0.0; o fluxo de release do GitHub rodando (só roda com tag); `npm audit` (9 avisos, 8 moderados e 1 alto, sem análise).

## 2026-12-26 | AiOffice v3 | Aprovação mais segura e caminho para o beta
- 15h05, na raiz: `npm run typecheck` sem erros nos três pacotes; central 102/102 (1 teste novo e 1 reescrito em `test/talk.test.ts`); tela 208/208.
- Às 14h56, ainda em `v3/`: central 101/101, tela 208/208, tipos sem erros; build instalada 2.4.7 sem arquivo alterado desde 25/12.
- Não conferido: compilação (`npm run build`) depois destas mudanças;- 15h25, cópia limpa em pasta temporária só com os 259 arquivos que entrariam no commit, pasta pessoal vazia e sem `claude` nem `codex` no caminho: `npm ci` concluído, tipos sem erros, central 102/102, tela 208/208, compilação concluída, desktop 17/17. Varredura nessa cópia: nenhum caminho pessoal, e-mail real ou identificador de sessão; chaves só de mentira nos testes da central.
- Aviso da cópia em uma linha conferido no navegador (porta 4851): uma linha fechado, texto inteiro ao tocar em `?`, volta com `menos`.
- (linha das 15h07, parte já superada pelo item acima) Não conferido: compilação (`npm run build`) depois destas mudanças; as regras novas na tela com a central ligada (4850 e 4851 estavam desligadas às 15h07); `npm ci` em cópia limpa; nada no celular; perda do contexto 3D; andar cheio.

## 2026-12-26 | AiOffice v3 | Falar com os agentes, completo: comandos com aprovação, Codex e painel
- Em `v3/`: tipos dos três pacotes sem erros, central 101/101 (12 novos em `test/talk.test.ts`, com programas de mentira), tela 208/208 (7 novos em `words.test.ts`), compilação da tela concluída.
- Ponta a ponta com o Claude Code real (2.1.337), central separada na porta 4852, modelo `haiku`, só sessões de teste numa pasta de `/tmp`: pedido pronto "Rodar testes" subiu o nível sozinho; envio em "rodar comandos" abriu a cópia e o cartão apareceu com o comando inteiro; "Aprovar" rodou o comando e o arquivo foi criado; no envio seguinte, "Recusar" deixou o arquivo intacto e o recibo disse que 1 ação ficou de fora; filtros da conversa e medidas do painel (conversa com 140 px mesmo com cartão aberto, em 1906 × 938). Depois de reiniciar a central, a cópia continuou ligada ao original e com o mesmo boneco.
- Codex real (0.180.0), um turno só, pela API da mesma central: recibo concluído em 6 s, a cópia apareceu como `Conversa: Codex ...` ligada ao original, com a resposta na linha do tempo.
- Central da 4850 reiniciada com o código final e `AIOFFICE_V3_QUOTA_LIVE=off`, sem turnos em andamento: 9 agentes reais, 7 do Claude Code com os três níveis e 2 do Codex com dois. Sessões e arquivos de teste apagados.
- Não conferido: instrução a sessão real do Fernando (de propósito); nível de edição do Codex pela central (conferido só direto no programa, antes); prazo de 15 min e pedido de arquivo (Write/Edit) ao vivo (cobertos por teste com programa de mentira); cartão no celular; leitor de tela; conversa muito longa.

## 2026-12-26 | AiOffice v3 | Nomes nas placas de parede (AiOffice 3D)
- Tela 201/201 e central 89/89. Tela recompilada e servida pela 4850.
- Tipos: nenhum erro nos arquivos desta mudança. Havia 3 erros da permissão `run`, em edição por outra pessoa da equipe (`apps/hub/test/talk.test.ts` e `src/agents/words.ts`).
- No navegador, em central separada (já encerrada): escrever na placa e recarregar, usar como nome da sala, renomear projeto em Salas com clique seguinte valendo, desfazer e refazer, letreiro encurtado, placa de corredor, quadro de andares, duplicar com nome longo, largura de celular.
- Não conferido: edição nos andares gravados do Fernando, celular físico, arrastar a placa depois de escrever.

## 2026-12-26 | AiOffice v3 | Fila de instruções e confirmação de edições
- Tipos da central, protocolo e tela sem erros. Passaram 89 testes da central, incluindo 7 novos, e 193 da tela. Os testes cobrem respostas fora de ordem, edição recusada, validade da fila, perda da conversa, troca de pasta e recibo sem confirmação.
- Central separada com dados temporários e programa fictício. Deixei uma instrução na fila, simulei o fim do trabalho original e confirmei a execução sem consultas da tela. Repetir o pedido devolveu o mesmo recibo. Um turno apenas, sem alteração da sessão original.
- Reiniciei a central local sem turnos ativos ou recibos visíveis. Portas 4850 e 4851 com conversa habilitada para 6 de 8 agentes e prédio na revisão 22 antes e depois. Somente consultas às sessões reais. Não repeti a validação visual nem enviei instruções reais.

## 2026-12-26 | AiOffice v3 | Falar com os agentes: parte da cena 3D (AiOffice 3D)
- Em `v3/`: tipos sem erros, central 87/87, tela 193/193 (9 em `scene-talk.test.ts`), tela recompilada e servida pela 4850.
- No navegador, com agentes de demonstração numa central separada (já encerrada): dica ao passar o mouse, clique no corpo de quem andava (parou), recebida, na fila, entregue, resposta e concluída no balão, recusa com motivo, câmera acompanhando, balão com painel fechado, passagem para a cópia (entrega simulada) e balão sumindo. 1906, 1440 e 390 px.
- Na 4850, só leitura: clicar num agente real abriu o painel com a caixa de texto.
- Não conferido: ordem a um agente real com o balão (gasta cota), celular físico, movimento reduzido.

## 2026-12-26 | AiOffice v3 | Falar com os agentes ao clicar neles
- Em `v3/`: tipos dos três pacotes sem erros, testes da central 82/82 (20 novos em `test/talk.test.ts`, com programa de mentira), tela 193/193, compilação da tela concluída.
- Ponta a ponta com o Claude Code real (2.1.337), só em sessões de teste criadas em `/tmp` e numa central separada na porta 4852 com modelo `haiku`: clique no nome do boneco abriu o painel com a caixa; envio em "só conversar" abriu a cópia, o painel foi para ela em cerca de 6 s, a resposta lembrava a conversa original e a criação de arquivo foi negada (recibo: 1 ação ficou de fora); envio em "pode criar e editar" criou o arquivo dentro da pasta e negou o de fora; segundo envio continuou na mesma cópia (um só arquivo de sessão novo); reiniciar a central manteve a ligação; interromper cancelou o turno e a instrução da fila rodou em seguida. O arquivo da sessão original ficou com a mesma data. O lembrete do nível não aparece na linha do tempo.
- Central da porta 4850 reiniciada com o código final e `AIOFFICE_V3_QUOTA_LIVE=off`: saúde anuncia `talk`; 8 agentes reais, 6 aceitam instrução, nenhuma pasta pessoal na resposta. Sessões e arquivos de teste apagados depois.
- Não conferido: instrução a uma sessão real do Fernando (de propósito, não enviei nada a elas); sessão de agente do OpenBot como origem; conversa muito longa; clique no corpo do boneco (cliquei no nome, que usa o mesmo caminho); celular; Codex (sem entrega).

## 2026-12-26 | AiOffice v3 | Cotas de várias ferramentas
- Em `v3/`, tipos de `@aioffice3/protocol`, `@aioffice3/hub` e `@aioffice3/office` sem erros. Testes da central 62/62, tela 180/180 e compilação da tela concluída. Go conferido com resposta simulada e chave fictícia.
- As portas 4850 e 4851 responderam 200 em saúde, cotas, escritórios e prédio. Três andares preservados. Treze cartões, cinco com leitura recente, sete com leitura antiga e um de consumo local. Na amostra de cotas não encontrei e-mail, caminho da pasta pessoal nem identificadores brutos de conta.
- No navegador, conferi o painel e a navegação nas quatro páginas em desktop e em 390 × 844 com redução de movimento. As quatro fontes de texto carregaram após avisos de cache. Sem teste em celular físico. Antigravity respondeu com zero turnos. Sua CLI se atualizou automaticamente durante a consulta.

## 2026-12-25 | Cotas na parede do AiOffice v3
- Em `v3/`, passaram `npm run typecheck`, `npm test` (42 testes da central e 175 da tela) e a compilação da tela com saída temporária.
- Central de teste via HTTP e funções de exibição do tubo, cartão e resumo concordaram em cinco casos simulados. Opus esgotado com 60% gerais restantes, somente Sonnet, uso de 99,99%, esgotamento geral e renovação sem nova leitura.
- Comparei a lógica da parede e dos detalhes com a resposta local real de Claude e Codex. Codex com leitura antiga. Sem teste visual desta correção ou reinício da central compartilhada.

## AiOffice v3 — casca, central, prédio e cotas — 2026-12-25 (local, sem release)

| Verificação | Evidência |
|---|---|
| Testes | Em `v3/`, em 26/12 às 08:47, `npm test`: central 56 de 56; tela 10 arquivos, 175 de 175 (inclui os testes do editor e das cotas). |
| Typecheck | `npm run typecheck` em 26/12 às 08:47: protocolo, central e tela sem erros. |
| Build | `npm run build` em 26/12 às 08:39: concluído. |
| Proteções da central (26/12) | Em `127.0.0.1:4850`: Host de outro nome 403; pedido marcado como vindo de outro site 403; PUT sem JSON 415; caminho tentando sair da pasta da tela 404. Pela tela de desenvolvimento (4851, proxy com `changeOrigin`): `/api/health`, `/api/quotas` e `/api/building` 200. |
| Porta única com agentes reais (26/12) | `http://127.0.0.1:4850/` servindo a tela pronta: estado "Gravado", 4 fontes carregadas, 5 agentes reais do Claude Code distribuídos nas salas, cotas no botão e no painel, sessão de um agente real abre com a linha do tempo e sem caixa de instrução (só observação). Conferido por texto, sem captura de tela. Depois da última reinicialização da central (08:46): prédio na revisão 20 com 3 andares, andar ativo preservado, 5 agentes reais todos com projeto e só com a capacidade `observe`, troca de andar por Page Up e Page Down e estado "Gravado". |
| Central com agentes reais | `127.0.0.1:4850`, reiniciada às 22:57: 12 agentes do Claude Code e 3 do Codex encontrados; `/api/health` com os recursos `building` e `quotas`. Só contagens; nenhum conteúdo de sessão foi copiado. |
| Cotas, central com dados reais | `/api/quotas`: 2 contas (Claude e Codex), 409 bytes, sem `@`, sem identificador de conta e sem caminho de pasta. Claude: leitura recente, só a janela da semana (58% usado); não havia número da sessão de 5 h nos arquivos naquele momento. Codex: leitura de cerca de 47 h, marcada como antiga; a janela de 5 h já tinha renovado e saiu; semana com 75% usado. |
| Cotas, navegador com dados reais | `http://127.0.0.1:4851/`: botão "Cotas resta até 25%" em amarelo; painel abre embaixo do botão com foco no fechar; Claude "Folgado, semana resta 42%"; Codex "Atenção, resta até 25%" com o aviso de leitura antiga; Esc fecha e devolve o foco. Conferido por texto, sem captura de tela. |
| Cotas, navegador com exemplo | Central de demonstração em `127.0.0.1:4852` (todas as fontes reais desligadas): contas marcadas como demo, aviso de números de exemplo, tubos de cota na parede do térreo recebendo os números, e o toque nos tubos abre o painel da casca. Processo encerrado depois. |
| Etapas 2 e 3 do prédio, navegador | Na central de demonstração: "+ Novo andar" oferece 8 modelos; "Prédio modelo" cria 3 andares e avisa onde ficaram; mapa com o desenho de cada andar; quadro de andares no térreo; troca de andar pelo mapa e por Page Up e Page Down (cerca de 1 s, medido pelo roteiro de teste, com a espera embutida). |
| Modo local (antes da central) | Criar andar, uso do andar, Page Up e Page Down, recarregar, "ir até lá", fixar e soltar, mover, apagar em dois toques, exportar e importar o prédio, arquivo inválido recusado. |
| Não verificado | Aviso de cota piorando na tela (só nos testes: as contas de exemplo nunca avisam). Peça `quota_board` na tela (só a `quota_wall` foi vista). Segunda conta do Claude com arquivos reais (só em teste com dados inventados). Toque na escada abrindo o mapa. Agente real esperando resposta indo para a recepção. Aprovação pendente do Codex em dados reais. Pedidos de permissão do Claude Code (não aparecem nos arquivos de sessão). Conflito entre duas janelas pela tela. Celular e toque. "Reduzir movimento". |

## Release v2.4.7 — publicada em 2026-10-28

| Verificação | Evidência |
|---|---|
| Versão e changelog | package.json/package-lock.json em 2.4.7; manifesto Chrome em 0.1.1; release dry-run gerou as notas da versão. |
| Dependências | npm ci concluído. Foram reportadas 3 vulnerabilidades já presentes no lockfile (1 moderada e 2 altas); esta release não alterou dependências. |
| Preflight local | npm run desktop:verify aprovado: typechecks e builds raiz/web, suítes raiz/web/desktop/extensão, i18n, validador e testes Go do host. Web: 1.279 aprovados e 10 ignorados; desktop: 36; extensão: 23. |
| GitHub Actions | [Run 40627113405](https://github.com/IAPro-Community/AIOffice/actions/runs/40627113405) success: desktop:verify, empacotamento, smokes Windows/Linux e validação final. |
| Release pública | [AIOffice v2.4.7](https://github.com/IAPro-Community/AIOffice/releases/tag/v2.4.7), latest; tag aponta para 1e1b18e5809460c23b536bd2b25fac473a9c7598. |
| QA visual do Chrome | Pendente; recarregar a extensão e verificar o painel em Chrome antes de registrar validação visual. |

| Asset público | Bytes | SHA-256 GitHub |
|---|---:|---|
| AIOffice-Setup.exe | 124610890 | 4f2ce1c8aa86c7511c765d2de5d1964d3a85f18a150284a96360d0f704a5436d |
| AIOffice-Chrome-Extension.zip | 102622 | 8b60dc3627af14a9f7bf1298b9f25121e5b488bfdb82136a008bbf98bf3e6903 |
| AIOffice-Setup-Linux-x64.AppImage | 133800412 | dcd37fe49531db4de970c8f4288b84786c59bfa4e1595e60e349300e59e5040a |
| AIOffice-Setup-Linux-x64.deb | 106595548 | 391b08185adc58a85390de17a9f63502250ac5195c5a727c3b3f102a61ab1188 |
| latest-linux.yml | 371 | 767fd5470fb7b65b379162d770f6a08e2548d4eee4ea707768b2b6d2b61b9917 |

## Release v2.4.6 — publicada em 2026-10-27

| Verificação | Evidência |
|---|---|
| Versão e changelog | `package.json`/`package-lock.json` em `2.4.6`; `npm run release -- --dry-run` gerou notas cobrindo o intervalo desde a v2.4.4. |
| Typechecks/build locais | `npm run typecheck`, `npm --prefix apps/office-web run typecheck` e `npm run build` aprovados. O cliente mantém o aviso de chunk acima de 500 kB. |
| GitHub Actions | [Run 40508543768](https://github.com/IAPro-Community/AIOffice/actions/runs/40508543768) `success`: `desktop:verify`, empacotamento e smoke Windows/Linux, manifesto e conferência dos nomes, tamanhos e SHA-256. |
| Release pública | [AIOffice v2.4.6](https://github.com/IAPro-Community/AIOffice/releases/tag/v2.4.6), publicada como latest; tag aponta para `d04d4b1c9d825a8dde5d55a533bc756e107a339a`. |
| Tag v2.4.5 | [Run 40507831663](https://github.com/IAPro-Community/AIOffice/actions/runs/40507831663) falhou em `desktop:verify` porque mocks DOM não implementam `prepend`/`replaceChildren`. A tag foi mantida; não houve release nem assets. A correção passou no run v2.4.6. |

| Asset público | Bytes | SHA-256 GitHub |
|---|---:|---|
| `AIOffice-Setup.exe` | 124610238 | `87032b11d25a2a8550f92efe25984cddc1973107b2fd7910f549a0a95d92eac8` |
| `AIOffice-Chrome-Extension.zip` | 98338 | `9fe7cd4094c9e87d73c94ebd8718a5985b479f6aec0d59460f654e20c0a44e29` |
| `AIOffice-Setup-Linux-x64.AppImage` | 133800425 | `c5b5dfbce842634eadf152e6339b579289f480f7ae406f5fcc78575ac14bfef3` |
| `AIOffice-Setup-Linux-x64.deb` | 106595652 | `5f6ed2976bcc3b13ab85f1047b7f1fe93a1c0a2a6d138105bac99206a910fd9f` |
| `latest-linux.yml` | 371 | `97d6ffba1cef76dfd8b92db4072f32d3ef8159501cf3bf027af55e1147e2f37d` |

## Logos dos provedores — 2026-10-27

| Verificação | Evidência |
|---|---|
| Descoberta visual | Resultado `unresolved` (confidence 0): o repositório não configura biblioteca/perfil de design central. O escopo solicitado preserva os componentes locais e troca somente as marcas das ferramentas. |
| Root e app typecheck | `npm run typecheck` e `npm --prefix apps/office-web run typecheck` aprovados. |
| Build | `npm run build` aprovado; cliente e servidor compilados. O aviso existente de chunk acima de 500 kB permanece. |
| Traduções | `npm --prefix apps/office-web run i18n:check` terminou com código 0; reportou quatro traduções V2 do mapa já ausentes antes da mudança. |
| QA visual | Prévia local `?mock=1`: logos conferidos nos chips, filtros, etiquetas do mapa e ajuda. |
| Diff | `git diff --check` aprovado. |
| Testes automatizados | Não executados localmente na etapa inicial; `desktop:verify` passou na CI da v2.4.6 depois da correção dos mocks DOM. |
| Publicação | A mudança entrou na tag/release `v2.4.6`; workflow e digests estão na seção inicial. O commit `91dbfd1` foi a etapa inicial sem release.

## Mapa V2 de escritório — 2026-10-26

| Verificação | Evidência |
|---|---|
| `npm run build` | Aprovado na base v2.4.4 com V2; cliente e servidor compilaram. Permanece o aviso de chunk do cliente acima de 500 kB. |
| `npm --prefix apps/office-web run typecheck` | Aprovado; TypeScript de cliente e servidor sem erros. |
| Gerador de assets | `python -E scripts/assets/map_v2.py` gerou as 17 variantes e atualizou o manifesto, preservando o estilo e encaixe pixel art. |
| QA visual | Comparei a prévia local em V1 e V2; V1 mantém o cenário original, V2 separa lounge e estações, e os bonequinhos continuam ativos. |
| Testes automatizados | Não executados nesta mudança. |

## Release v2.4.4 — extensão Chrome — publicada e conferida

| Verificação | Evidência |
|---|---|
| `npm run desktop:verify` | Aprovado: typechecks e build, 22 testes raiz, 1.279 testes web (10 ignorados), 36 desktop, i18n, 23 testes da extensão, validador (23 categorias e 5 permissões), Go host e sintaxe. |
| ZIP da extensão | `package-extension.ps1` aprovado; 18 arquivos na raiz, 98.184 bytes, SHA-256 local `a73a7191ee6b0b7f5c19aa4dc90501bb54ee32f197abaf092ed148d03f56d65a`. Validado após empacotar. |
| Setup Windows | Gerado com Native Messaging host Go de 6.479.360 bytes; framing smoke passou. Instalador `AIOffice-Setup.exe`: 124.432.231 bytes, SHA-256 local `96bb11316e6325a22bbf2802b8633f13ee153d429d8e070541af240037869563`. |
| Smoke do desktop | `node scripts/desktop-smoke.mjs windows` passou: serviços locais iniciaram e interface carregou no app empacotado. |
| Dry run e diff | `npm run release -- --dry-run` gerou as notas `v2.4.4`; `git diff --check` passou. |
| GitHub Actions | Aprovado no [run 38818251334](https://github.com/IAPro-Community/AIOffice/actions/runs/38818251334): verificação, builds/smokes Windows/Linux, draft e igualdade de nomes, tamanhos e SHA-256 remotos. Release publicada como latest; Mac e `latest-mac.yml` ausentes intencionalmente. |
| README | Referência SVG existe; a imagem é identificada como prévia ilustrativa, com dados sintéticos, e as instruções explicam baixar, extrair e carregar a extensão unpacked. |

Release pública: [AIOffice v2.4.4](https://github.com/IAPro-Community/AIOffice/releases/tag/v2.4.4), commit/tag `6720cc69a7ab34b5b53369e1949bc5c4e4201433`.

| Asset público | Bytes | SHA-256 GitHub |
|---|---:|---|
| `AIOffice-Setup.exe` | 124.580.761 | `95bf5d47728721b874389c80a0ee91c58cf713785824caf545f11ae426fb24c1` |
| `AIOffice-Chrome-Extension.zip` | 98.335 | `49744e4d0cdb0f46a66c82cb210600f5eb533f97df78506558fec121b0f634bd` |
| `AIOffice-Setup-Linux-x64.AppImage` | 133.775.728 | `1df155eaa085522f1628616a7b9f457ce3bb772157722f70ad8fa1025e140dcb` |
| `AIOffice-Setup-Linux-x64.deb` | 106.572.904 | `fd53e0ee8733b6f332e9575756b3d39acdebd8ead3c59a1b335b9331a301f9a1` |
| `latest-linux.yml` | 371 | `fc23033040107867962d145736a881c7c89d6ef74e84f3d8b0440f1a6d2b6e6e` |

Os hashes locais documentados acima são apenas evidência do empacotamento Windows; a tabela registra os arquivos finais publicados e verificados pela API do GitHub.

## Refresh Windows/Linux na release existente — 2026-10-15

| Verificação | Resultado |
|---|---|
| Estado antes do refresh | `main` limpo e sincronizado; latest pública `v2.4.3`; release sem assets macOS e com setup Windows, AppImage/deb Linux e manifesto Linux. Fontes empacotadas não diferem da tag. |
| Atualizador | Reenviar os mesmos pacotes sob `v2.4.3` mantém o semver; o atualizador instalado não apresenta a mesma versão como upgrade. Este fluxo atualiza links diretos/downloads. |
| Workflow | `refresh-windows-linux.yml` executado com sucesso no [run 38772157012](https://github.com/IAPro-Community/AIOffice/actions/runs/38772157012): verificação, builds/smokes Windows/Linux, substituição dos assets e validação remota de nomes/tamanhos/SHA-256. Nenhum job cria/move tag. |
| Teste do manifesto | `node --test apps/office-desktop/test/update-manifests.test.mjs`: 3/3 aprovados, inclusive geração Linux-only sem pacotes Mac. |
| Verificação desktop local | `npm run desktop:verify`: aprovado; 22 testes raiz, 1.279 web (10 ignorados), 32 desktop, typechecks/build/i18n/sintaxe. |
| YAML e diff local | YAML do workflow interpretado; `git diff --check` e `node --check` dos arquivos alterados passaram. |
| Publicação GitHub | Concluída. `v2.4.3` continua apontando para `8393eaeb88c9fa658231499695e407ac4d575bb2`; a release continua estável/latest, sem tag nova. O run preliminar `38772030092` parou no guard de origem antes de tocar nos assets; a execução seguinte passou. |

Assets atuais da release [v2.4.3](https://github.com/IAPro-Community/AIOffice/releases/tag/v2.4.3), conferidos pela API do GitHub:

| Asset | Bytes | SHA-256 |
|---|---:|---|
| `AIOffice-Setup.exe` | 122.835.705 | `7eae0c47d74e0bc934e3936c9c33d6876deba70ebf7f5126f1dda473e63c60c6` |
| `AIOffice-Setup-Linux-x64.AppImage` | 133.771.511 | `e5f69e33d3a99ac7f10e4f9767972d41985414d13a94e7d529284e1456166dec` |
| `AIOffice-Setup-Linux-x64.deb` | 106.569.168 | `3b0bc83fc9e228e5b275fd242a66c20e7ef075af85bf1cbdf3a2f1d09cab9f4d` |
| `latest-linux.yml` | 371 | `015365dc91e2c853711dc88b830c398c7fe53c41cc5c880a253fca5473547506` |

Os cinco assets macOS (`.dmg`, `.zip` e `latest-mac.yml`) estão ausentes. A descrição da release informa que foram removidos temporariamente e que a versão mantida não será oferecida como atualização pelo updater interno.

## Diagnóstico e bloqueio macOS pós-release — 2026-10-15

| Verificação | Resultado |
|---|---|
| Log do job macOS Intel na execução `38676380641` | Confirmou `provided=0` para as credenciais Apple; Electron Builder registrou `0 identities found` e `skipped macOS application code signing`. Os `.dmg` e `.zip` foram mesmo assim publicados sem assinatura/notarização. |
| API do GitHub | Na inspeção original, antes do refresh documentado acima, a release `v2.4.3` ainda continha os quatro assets macOS listados no registro histórico abaixo. Eles foram removidos pelo run `38772157012`; a tag não foi reutilizada nem movida. |
| Aviso de segurança na release | Notas públicas da `v2.4.3` atualizadas para alertar que os pacotes macOS não devem ser instalados até a publicação de uma compilação assinada/notarizada. |
| Secrets | Nenhum secret de repositório apareceu em `gh secret list`; a API de secrets da organização retornou HTTP 403 por falta de permissão de admin. O log do runner confirma que nenhuma credencial Apple foi disponibilizada no job. |
| Proteção no pipeline | Publicada em `main` no commit `944b831`: jobs macOS falham se os cinco secrets estiverem ausentes/parciais e invocam `scripts/verify-macos-release.sh` para conferir assinatura Developer ID, avaliação `spctl` e ticket `stapler` tanto no `.dmg` como no `.zip`. |
| README | Publicado em `main` no commit `944b831`: downloads macOS marcados indisponíveis e removida a orientação “Abrir Mesmo Assim” para estes pacotes. |
| Validação da correção | `git diff --check`, `bash -n scripts/verify-macos-release.sh` e parse YAML do workflow passaram. Validação funcional em runner macOS e do pacote assinado/notarizado permanece pendente; a substituição não pode ser compilada/publicada sem esses secrets. |

## Release v2.4.3 publicada — 2026-10-15

| Verificação | Resultado |
|---|---|
| Clone de trabalho / checkout original | Candidato revisado em `AIOfficeBeta-publish-v2.3.0`; checkout original com merge preservado sem escrita. |
| CLIs oficiais instaláveis | 15 testes de `provider-tools` aprovados antes desta rodada; instalação/login real não executados. |
| Antigravity | 9 testes focados, `node --check` do hook e runner Windows em modo Node aprovados; `desktop:verify` também valida a sintaxe do hook. |
| Correção local do smoke Windows | `node --check scripts/desktop-smoke.mjs` e `node scripts/desktop-smoke.mjs windows` passaram após permitir bootstrap Maestro somente no perfil de smoke. |
| `npm run desktop:verify` | Aprovado: typechecks, build, 22 testes raiz, 1.279 testes web (10 ignorados), 31 testes desktop, i18n 2.430/2.430 em en/es/fr e verificações de sintaxe. |
| `AIOffice-Setup.exe` local v2.4.3 | 122.398.662 bytes; SHA-256 `52458E3A2066A7C03F3872A168AE6799C4778E352A6D0C5D9213B572FD1693BB`; ProductVersion/FileVersion `2.4.3`; Authenticode `NotSigned`. |
| Smoke local Windows v2.4.3 | `node scripts/desktop-smoke.mjs windows` passou: serviços locais, janela e hook Antigravity iniciados com perfil temporário. |
| Ícone do setup Windows | Ícone associado extraído do asset público `AIOffice-Setup.exe` em 32×32 corresponde visualmente à arte oficial atual; configuração NSIS define `icon.ico` para setup e desinstalador, e `win.icon` define o ícone do app. |
| QA visual dos CLIs | App instalado exibiu AIOffice v2.4.0 e três cartões (Codex CLI, Claude Code, OMP), com status e ações dentro da coluna rolável; API de CLI do preload presente. Os controles permanecem iguais na v2.4.1, que atualiza a arte dos ícones. |
| Workflow tag v2.4.1 (`38673127713`) | Verificação de origem e builds Windows, macOS Intel/Apple silicon e Linux passaram; os quatro smokes falharam por configuração da validação. Nenhum asset/release foi publicado. |
| Workflow tag v2.4.2 (`38675243193`) | Origem, quatro builds e quatro smokes passaram. Montagem produziu os nove assets no draft; verificação final falhou porque `GET /releases/tags/{tag}` retorna 404 para drafts. Nada foi publicado. |
| Correção v2.4.3 do lookup | Workflow usa a lista de releases autenticada (`releases?per_page=100`) e filtra o draft pelo `tag_name`; a lista foi confirmada localmente com o draft e seus nove assets. |
| Workflow v2.4.3 (`38676380641`) | `success`: gate de origem, Windows, macOS Intel/Apple silicon, Linux, smokes, montagem, lookup do draft, nove nomes/tamanhos/digests e publicação passaram. |
| Release v2.4.3 no lançamento original | A API do GitHub e `/releases/latest` confirmaram a tag `v2.4.3`, não draft/não prerelease, como latest; naquele momento havia nove assets. O refresh registrado no topo substituiu esse conjunto por quatro assets Windows/Linux. Link: [GitHub Releases](https://github.com/IAPro-Community/AIOffice/releases/tag/v2.4.3). |
| Setup público baixado | 122.835.769 bytes; SHA-256 `50a3f5337c92b82f13df94c374a87cbd1bd2112c3239de2e5aef1e749f2d90eb`; ProductVersion/FileVersion `2.4.3`; Authenticode `NotSigned`. O arquivo foi baixado da release e o ícone foi extraído para conferência. |
| Refresh da página | Nenhum reload automático periódico novo encontrado. Atualização do desktop chega por IPC; atualizações do servidor oferecem botão manual e trocar idioma recarrega apenas após ação explícita. |

### Assets públicos v2.4.3 no lançamento original (histórico; substituídos no refresh acima)

| Asset | Tamanho (bytes) | SHA-256 GitHub |
|---|---:|---|
| `AIOffice-Setup.exe` | 122.835.769 | `50a3f5337c92b82f13df94c374a87cbd1bd2112c3239de2e5aef1e749f2d90eb` |
| `AIOffice-Setup-macOS-arm64.dmg` | 138.751.829 | `7a6080c7990c84147e10115d4091c1b2ff1261fcbab73309fb711c65cc486370` |
| `AIOffice-Setup-macOS-arm64.zip` | 138.546.575 | `30b111662c4132e0704abfd997596eec509503a3d424c94c9b60fdfd6d377db3` |
| `AIOffice-Setup-macOS-x64.dmg` | 142.301.434 | `86c98d7f12cd44b99832bd4395aa0e925946a0c9757dd10e09c24326c1026143` |
| `AIOffice-Setup-macOS-x64.zip` | 142.124.158 | `5119f94920e1f9e8c714c990fd1bd366f393b2739f2056f1da1fe06e9b7d8d4f` |
| `AIOffice-Setup-Linux-x64.AppImage` | 133.771.475 | `e089e434cf49c65203eccb8c8257cbdc51638fb5174f896da537618e92326935` |
| `AIOffice-Setup-Linux-x64.deb` | 106.568.792 | `da72f4d036cf841ca966df9109be83350c9eebd300cb66129fed3d17c7fc947d` |
| `latest-linux.yml` | 371 | `901536cc28a9b2cbdd4e3f4250f2eb9695e1c344aa8d5ad8ca8317ce88ea2fea` |
| `latest-mac.yml` | 528 | `c28784a43173027f507195ad7e75b9982ae8785885c013eb0ca55920b86ef113` |

O draft da tentativa `v2.4.2` continua oculto e não é a versão latest; sua montagem falhou no lookup REST por tag. A `v2.4.3` publicou os mesmos nove contratos de asset pelo workflow corrigido.

## Publicação da release v2.3.0 — 2026-10-14

| Verificação | Resultado |
|---|---|
| Tag e commit | `v2.3.0` aponta para `762a500bbde264f241dabd16c2e40b107ec4c7f8`; release publicada em [GitHub Releases](https://github.com/IAPro-Community/AIOffice/releases/tag/v2.3.0). |
| Preflight e publicação | Workflows `38659997554` (`workflow_dispatch`) e `38660712556` (push da tag) concluíram com `success`. |
| `AIOffice-Setup.exe` | 118.895.748 bytes; SHA-256 `f1a372c6617b4a3f7f05209e845ebc08d0f85d65755c70850c2a9037dd175717`. |
| `AIOffice-Setup-macOS-x64.dmg` / `.zip` | 136.525.504 bytes, SHA-256 `4cbc863c3e62a4e89d0eb73002f6b9ec8313795162525d2d0b6bcbd0f1126642`; 137.616.414 bytes, SHA-256 `775422373e775d730999a347a2e9c32cc2863a81afd36a81411809494c32328a`. |
| `AIOffice-Setup-macOS-arm64.dmg` / `.zip` | 132.996.024 bytes, SHA-256 `327d8f1dd6e621fdedd9739f5766adc9a9db850dedc36249771760fd57dc1098`; 134.038.831 bytes, SHA-256 `9fa23eb940e533017922aff4d0308b16edab81e4cd14fb36ec02afd554ca0b90`. |
| `AIOffice-Setup-Linux-x64.AppImage` / `.deb` | 130.487.223 bytes, SHA-256 `aaf73ae655774ed8ffe73f3e5a425e4994908eec316df8508e6873d34840bdcf`; 102.829.220 bytes, SHA-256 `a9f7396485362679f5a2ff0337621162d744971d76685dc2525204dc84fd9acb`. |
| `latest-mac.yml` / `latest-linux.yml` | 528 bytes, SHA-256 `c967564558582da4b420f4560cfb06a22cab60dd5293c398b9908532ab1b278d`; 371 bytes, SHA-256 `6a896f562b2856b3d642774eb51bcb8fda70310a6173c8a6b2638ee914d82764`. |
| Limite de assinatura | Windows sem Authenticode e macOS sem Developer ID/notarização; macOS exige abertura manual e não recebe atualização automática unsigned. |

## Mensagens no desktop instalado — verificação local, 2026-10-14

| Verificação | Resultado |
|---|---|
| Resolvedor do Codex | CLI nativa local respondeu a `codex --help` e `codex queue --help`. No instalador, o serviço detecta o binário nativo pela instalação oficial global do NPM e executa `codex queue` sem iniciar PowerShell/cmd. |
| Matriz do pacote Codex | Testes sintéticos passaram para Windows x64, macOS x64/arm64 e Linux x64/arm64; Windows também cobre prefixo global do NPM encontrado pelo `APPDATA`, mesmo fora do `PATH`. |
| Testes de integração | Resolver/delivery Codex, resolução Claude, extensão OMP, composer e fluxo remoto estão cobertos pela suíte web completa: 1.268 aprovados, 10 ignorados. |
| `npm run desktop:verify` | Aprovado: typechecks root/app, build, 22 testes raiz, 1.268 testes web (10 ignorados), i18n 2.402/2.402 por idioma, 16 testes Electron e verificações de sintaxe. |
| Instalador Windows local de pré-publicação | Aprovado para NSIS x64 `2.3.0` em `dist/installers-v2.3.0-final2`: 118.458.638 bytes e SHA-256 `1A1113C8000111FCF9770E4A113C90F38D004F228E3EFC1DC6CE52200C5904D4`. Este arquivo local precede o último ajuste do resolvedor e **não** é o binário publicado; consulte o hash publicado acima. |
| Conteúdo do app empacotado | Bundle do servidor, extensão OMP, marketplace e plugin Claude Code presentes no diretório de runtime do pacote. O Codex externo não é copiado: usa instalação local autenticada do usuário. |
| Entrega efetiva | Não enviei mensagem a uma sessão real do usuário. Entrega com binário falso está coberta pela suíte; CLI real foi consultada só com help. |
| Interface | Nenhum reload integral ou polling novo; instalação das pontes ocorre no boot do servidor e estados continuam no fluxo SSE/fetch existente. |
| QA responsivo e login | 320, 360, 390, 500, 700, 768, 1.280 e 1.440 px sem overflow horizontal do documento. Login em 320, 390, 768 e 1.280 px; nomes acessíveis, conversão abc123 → ABC123, envio após seis caracteres e erro acessível verificados com clipboard/fetch simulados. |
| Preflight atualizado | A execução `38659549147` identificou teste de matriz com delimitador de `PATH` incorreto; a correção usa o delimitador do host e o preflight final `38659997554` passou. |
| Release | Publicação `v2.3.0` verificada pelo workflow `38660712556`; os nove assets e digests foram consultados diretamente na API do GitHub. |

## Matriz nativa v2.3.0 — preflight completo, 2026-10-14

| Verificação | Resultado |
|---|---|
| Workflow manual `38654902095` | Aprovado: gate completo, builds Windows x64/macOS Intel/macOS arm64/Linux x64, montagem dos quatro artifacts e notas da release. |
| Manifestos | `latest-mac.yml` e `latest-linux.yml` gerados e validados contra os pacotes correspondentes. |
| Conjunto de release | Aprovação dos nove arquivos esperados: setup Windows, quatro arquivos macOS, dois arquivos Linux e dois manifestos. |
| Publicação | O preflight `workflow_dispatch` ignorou publicação corretamente. A tag estável foi enviada depois; veja a seção **Publicação da release v2.3.0** acima. |

## Matriz nativa v2.3.0 — primeira validação manual, 2026-10-14

| Verificação | Resultado |
|---|---|
| `npm run desktop:verify` local | Aprovado: typechecks, build, 22 testes monorepo, 1.257 testes web (10 ignorados), 16 testes desktop e verificações de sintaxe. |
| Instalador Windows local | `AIOffice-Setup.exe`, versão 2.3.0, 118.453.440 bytes, SHA-256 `65622CD3AD4F2B39BD6431BD3B0CD5E05A872009EFEBD59C106C4A3F0269F1E2`, assinatura `NotSigned`. |
| Workflow manual `38653090528` | Verificação completa e empacotamento/validação Windows x64, macOS Intel e macOS arm64 aprovados. |
| Linux x64 | AppImage e `.deb` foram compilados, mas o gate detectou que a ferramenta emitia nomes `...x86_64.AppImage` e `...amd64.deb`, diferentes dos aliases estáveis documentados. |
| Publicação | Não houve tag nem release. Configuração Linux corrigida para nomes explícitos x64; repetir matriz antes de `v2.3.0`. |

## Matriz nativa v2.3.0 — builds aprovados, montagem final pendente, 2026-10-14

| Verificação | Resultado |
|---|---|
| Workflow manual `38653586066` | Gate completo e pacotes Windows x64, macOS Intel/arm64 e Linux x64 passaram. Actions de artifacts ainda emitiram aviso de runtime Node 20. |
| Workflow manual `38654072400` | Gate completo e os quatro pacotes passaram novamente. `checkout`/`setup-node` v5 e `upload/download-artifact` v7 usam Node 24; não houve warning de runtime Node 20. |
| Nomes/saída Linux | O log confirmou nomes estáveis `AIOffice-Setup-Linux-x64.AppImage` e `.deb`; associação de launcher sincronizada com `desktopName=aioffice`. |
| Publicação | Essas execuções foram disparadas por `workflow_dispatch`; nenhuma tag/release foi criada. Workflow ajustado para também exercitar download dos quatro artifacts, criação dos dois manifestos, notes e conjunto de nove arquivos no próximo preflight manual; `gh release create` só roda para tags. |

## Publicação v2.2.1 e correção de detecção no Windows — 2026-10-14

| Verificação | Resultado |
|---|---|
| Primeira execução tag `v2.2.0` | Falhou em `watcher.test.ts:145`: após `busy` → `idle`, o cache baseado em mtime/tamanho manteve `working`. |
| Segunda execução da mesma tag | Falhou em `omp/source.test.ts:330`: a varredura ignorou linhas anexadas ao JSONL porque comparava somente `mtime`. A release não foi criada; a tag permanece imutável. |
| Causa | Alguns runners Windows podem manter o mesmo `mtime` em gravações rápidas. O registro Claude também pode mudar `busy` → `idle` com o mesmo tamanho. Ambas as otimizações de cache ignoravam conteúdo novo. |
| Correção | `RegistryReader` compara os pequenos arquivos de estado pelo conteúdo lido a cada poll, preservando a última entrada válida durante gravação parcial. `OmpSource` usa `mtime` e tamanho para detectar novos bytes. |
| Testes de regressão | `registry.test.ts` força status de mesmo tamanho e `mtime`; `omp/source.test.ts` mantém o `mtime` constante enquanto anexa linhas. As três suítes focadas passaram: 47/47. |
| `npm run desktop:verify` local | Aprovado após `npm ci`: 22 testes do monorepo, 105 arquivos web/1.257 aprovados/10 ignorados, 14 testes desktop, typechecks, build, i18n (2.392 por idioma) e sintaxe. |
| Diff/release dry-run | Ambos passaram antes do commit/tag; release publicada pelo helper oficial em árvore limpa. |
| Actions `38620115438` | Aprovado em 2m46s: instalação, suíte completa, build do Windows x64 e criação da release. |
| Release/asset | `v2.2.1` é a resposta de `/releases/latest`; único asset `AIOffice-Setup.exe`, 118.890.375 bytes; SHA-256 `ad5fbb76669fab9c0dfca69da2a98d9b6c0f10a84df53f4a549f0483f7f87ee3`. Authenticode não configurado. |
| Resultado | `main`/tag `v2.2.1` em `3ac5d2e`; instalação `2.1.0` requer uma instalação manual única para obter o atualizador. Releases seguintes são verificadas em background sem reload. |

## Atualizador Windows pela release oficial do GitHub — 2026-10-14

| Verificação | Resultado |
|---|---|
| `npm run typecheck` | Aprovado. |
| `npm --prefix apps/office-web run typecheck` | Aprovado; cliente e servidor. A rodada inicial encontrou `AgentStats.cost` na fonte OMP; o campo foi corrigido para `costUSD` e a repetição passou. |
| `npm run build` | Aprovado para monorepo, cliente e servidor. Aviso Vite conhecido: bundle principal com 758,73 kB. |
| `npm --prefix apps/office-web run i18n:check` | 2.392/2.392 textos traduzidos em en/es/fr; o relatório lista chaves antigas sem uso. |
| Sintaxe Electron | `node --check` passou para `main.mjs`, `github-release-updater.mjs`, `update-policy.mjs` e `preload.cjs`. |
| NSIS Windows x64 | `AIOffice-2.2.0-win-x64.exe` e cópia `AIOffice-Setup.exe` gerados em `dist/installers-aioffice-updater-final2`; 117.969.885 bytes, SHA-256 `2927ACEFD31A08E26AE9BA4E7100E7906481960E2896C15AFF325BB70F48BA10`, Product/FileVersion `2.2.0`, Authenticode `NotSigned`. |
| ASAR | Inclui main, preload e `github-release-updater.mjs`. |
| Workflow | `.github/workflows/release-desktop.yml` foi parseado com `js-yaml`; há job Windows e etapa que publica apenas `AIOffice-Setup.exe`. Actions não foram executadas. |
| `git diff --check` | Aprovado; permanecem avisos conhecidos de normalização LF/CRLF em arquivos modificados. |
| Atualização de ponta a ponta | Pendente: a release pública ainda é `v2.1.0`, igual à instalação. O binário v2.1 não contém este atualizador; a primeira instalação do v2.2 precisa ser manual. Nenhuma release futura foi baixada/instalada. |
| Testes automatizados | Não executados nesta rodada. |

## README e documentação pública — 2026-10-14

| Verificação | Resultado |
|---|---|
| README raiz | Reescrito com descrição, início rápido, integrações, segurança e tabela que aponta para o asset Windows `v2.1.0` e identifica macOS/Linux como indisponíveis. |
| Capturas | `readme-office.png`, `readme-agent.png` e `readme-settings.png` capturadas em Chromium com a simulação local `?mock=1`; telas da sala, gaveta de agente e Configurações foram inspecionadas. |
| Guias Habblaud | Readmes en/pt-BR/es/fr alinhados para código móvel temporário, Cloudflare Quick Tunnel, sessão/revogação e atualização standalone. Corrigido também o link interno para a seção móvel em pt-BR. |
| Documentação de release | `CHANGELOG.md`, `DEV/DESKTOP.md`, `DEV/HANDOFF.md`, `DEV/INDEX.md`, `DEV/CONTEXT.md` e `DEV/SPECS/ACTIVE.md` registram o estado real: release pública só contém o instalador Windows; candidato `v2.2.0` ainda não publicado. |
| `git diff --check` | Aprovado. Git emite avisos preexistentes de normalização LF/CRLF. |
| Testes de código | Não executados; a alteração desta etapa foi documental e de imagens. |

## Candidata de release AIOffice v2.2.0 — 2026-10-14

| Verificação | Resultado |
|---|---|
| Versão e lockfile | `package.json`, `package-lock.json` e `packages[""].version` conferidos em `2.2.0`. |
| `npm run desktop:verify` | Aprovado: typechecks do monorepo e do app, build, 22 testes do monorepo, 104 arquivos/1.249 testes web aprovados/10 ignorados, i18n, 13 testes desktop e verificações `node --check`. |
| `npm run release -- --dry-run` | Aprovado: seção `v2.2.0` extraída corretamente e notas renderizadas. Sem escrita remota; apontou branch fora da `main` e árvore local suja. |
| Instalador Windows local | NSIS x64 `AIOffice-2.2.0-win-x64.exe` concluído em diretório isolado; 117.961.753 bytes, SHA-256 `E5468B1AD2918D0F8358731E801032AABA55AB95E6E362BC492597087DB8401E`, ProductVersion `2.2.0`. `Get-AuthenticodeSignature` confirmou `NotSigned`; não é artefato elegível para atualização automática. |
| `git diff --check` | Aprovado; Git emitiu apenas avisos de normalização LF/CRLF em arquivos modificados. |
| Estado remoto | Última release `v2.1.0`; `main` remota em `01e59b3`. Listas de secrets/variables de assinatura vazias. Não houve tag, push nem publicação. |
| Limites restantes | macOS/Linux e assinaturas Windows/macOS dependem dos runners e certificados do workflow; a publicação exige integrar as mudanças na `main` limpa e atualizada. |

O build Vite continua avisando que o bundle principal excede 500 kB. Isso não falhou nos gates.

## Janela desktop não abria — 2026-10-14

| Verificação | Resultado |
|---|---|
| Causa | Electron documenta `UtilityProcess` `'message'` no processo pai como o objeto publicado; `process.parentPort` no filho entrega um evento com `.data`. O código lia `.data` também no pai, portanto nunca aceitava o handshake. |
| Sintaxe | `node --check apps/office-desktop/main.mjs` e `node --check apps/office-desktop/startup.mjs` passaram. |
| Build Windows | Cliente/servidor compilaram e o NSIS x64 `2.1.0` concluiu em `dist/installers-handshake-fix`. A saída padrão falhou com `EPERM` na renomeação do Electron temporário. Aviso Vite acima de 500 kB permanece. |
| ASAR | Confirma mensagem direta, ausência da leitura incorreta `event.data`, recuperação da janela em segunda instância, diagnóstico de falha de interface e `-WindowStyle Hidden` no PowerShell. |
| Smoke do desktop empacotado | `aioffice.log` registrou handshake confiável, serviço pronto em `127.0.0.1:4747` e janela pronta. `Get-Process` confirmou `WindowTitle=Habblaud` e handle não nulo. Execução feita pelo `win-unpacked`; o processo permanece aberto enquanto o usuário instala o setup permanente. |
| Release estável | `v2.1.0` tem somente `AIOffice-Setup.exe`; 117.961.903 bytes, SHA-256 local/remoto `d0eb5a9656fb7dc72bcbcdf37ef74a642768008c75303405a6dd1d4dfe113ee7`. Authenticode `NotSigned`. |
| Link de download | O alias `/releases/latest/download/AIOffice-Setup.exe` respondeu com um asset antigo em cache. O caminho direto `/releases/download/v2.1.0/AIOffice-Setup.exe?nocache=987654321` respondeu `200`, 117.961.903 bytes; usar este link para a instalação imediata. |
| Refresh e testes | Renderer/polling não foram alterados; `loadURL` segue no início da janela. Nenhum teste automatizado foi executado. |

## Sessões do túnel móvel — 2026-10-14

| Verificação | Resultado |
|---|---|
| Túnel ocioso | Revisão do gerenciador: nenhum timer de inatividade. Os 120 s são somente o limite para receber a URL inicial; 2 s é a tolerância de encerramento após **Parar**. A revalidação a cada 10 s encerra apenas streams de sessões revogadas. |
| Rotas locais | `GET /api/remote-access/sessions` e `POST /api/remote-access/sessions/:id/revoke`; loopback/host local obrigatórios, gestão negada no listener remoto, origem externa e `cross-site` recusados. Revogação exige Origin local exato e objeto JSON vazio. |
| Privacidade de sessão | ID aleatório opaco independente do token; lista contém somente ID, rótulo aproximado, entrada, última atividade e vencimento. User-Agent bruto, IP, cookie, assinatura e chave não são devolvidos ou persistidos. Sessões ficam em memória e vencem em 12 h. |
| Suíte focada | `npm --prefix apps/office-web run test -- --run server/http/remote-sessions.test.ts server/http/remote-login.test.ts server/test/remote-runtime.test.ts`: 24/24 aprovados. |
| Suíte web | `npm run test -- --testTimeout=15000` no `apps/office-web`: 104 arquivos; 1.249 aprovados, 10 ignorados. |
| Tipos e traduções | `npm --prefix apps/office-web run typecheck` passou. `i18n:check`: 2.369/2.369 textos en/es/fr; ainda lista chaves antigas sem uso, sem ausências de tradução. |
| Bundles sem indisponibilizar o processo | Vite client e esbuild server compilaram em diretório temporário fora do checkout; aviso existente de chunk Vite acima de 500 kB. Evitei `npm run build` no diretório de runtime porque ele substituiria arquivos servidos pela instância aberta. |
| Diff | `git diff --check` passou; apenas avisos normais de LF→CRLF. |
| QA visual isolado | Chrome headless com painel aberto em 390×844, 768×1024, 1280×800 e 1440×900; diálogo dentro da janela, sem overflow horizontal/erros. Dois botões com nomes acessíveis; revogação removeu um item sintético. Capturas em `%TEMP%`. |
| Diagnóstico do timeout antigo | O log registrou o serviço ouvindo às 14:12 UTC e o desktop encerrando-o após 360 s porque não recebeu o handshake esperado. O pacote antigo lia `event.data`; Electron 44 entrega o payload diretamente. Uma execução posterior registrou handshake às 14:24 UTC e health aprovado. O timeout de startup é diferente de um timeout de inatividade do Quick Tunnel. |
| Smoke local | `/api/health`: `ok=true`, versão `2.1.0`; estado remoto `disabled`, `configured=false`. Não reiniciei o serviço nem iniciei túnel. |
| Limite operacional | A fonte do desktop já valida o payload direto do handshake, mas o fluxo de publicação/instalação dessa correção e a validação real de sessão móvel em túnel ocioso ainda precisam ocorrer. QA visual usou mock; login/revogação por dispositivo real também permanecem pendentes. |

## Recuperação de porta do desktop — 2026-10-14

| Verificação | Resultado |
|---|---|
| Sintaxe | `node --check` passou para `main.mjs`, `startup.mjs`, `start-managed.mjs` e `electron-builder.config.cjs`. |
| Porta configurada | Smoke de `configuredServerPort`: porta padrão `4747` e valor válido `4848` aceitos; entradas inválidas geram erro explícito. |
| Build/instalador Windows | Cliente e servidor compilaram; uma execução de `npm run desktop:package:win` falhou com `EPERM` ao renomear a pasta temporária para a saída padrão. `electron-builder` concluiu o NSIS x64 `2.1.0` numa saída limpa `dist/installers-final`; permanece o aviso Vite de bundle acima de 500 kB. |
| Conteúdo do pacote | ASAR inclui `apps/office-desktop/startup.mjs` com identificação do listener, shutdown cooperativo, fallback direcionado e guarda para resposta de sessões ativas; o `main.mjs` passa nonce efêmero ao serviço. |
| Processo ativo no workspace | Porta `4747` estava em uso por `node.exe` executando `apps/office-web/scripts/start-managed.mjs`. Apenas consulta de processo; o agente não encerrou nem reiniciou o serviço. |
| Release | A release existente `v2.1.0` contém só `AIOffice-Setup.exe`: 117.957.737 bytes, SHA-256 remoto/local `aeb0166547d5b578d28e94f9084aa8710003f1152b0a13c8ab7f418d8f65591c`. O link `releases/latest/download/AIOffice-Setup.exe` respondeu 200 com o mesmo tamanho. |
| Assinatura/testes | Authenticode `NotSigned`; testes automatizados não executados. Não foi feita inicialização funcional porque o serviço local está ativo e pode ter sessões. |
| Refresh | Nenhum arquivo renderer/polling foi alterado; o Electron ainda chama `loadURL` uma vez ao abrir a janela. |

## Código temporário de login móvel — 2026-10-14

| Verificação | Resultado |
|---|---|
| `npm run typecheck`, `npm --prefix apps/office-web run typecheck` | Aprovados após a implementação do código de uso único e do nonce de sessão por listener. |
| `npm run build` | Aprovado; o aviso existente do Vite para bundle principal acima de 500 kB permanece. |
| `npm --prefix apps/office-web run i18n:check` | Aprovado: 2.353/2.353 traduções em en/es/fr. |
| `git diff --check` | Aprovado; apenas avisos de normalização LF/CRLF. |
| Autenticação | Código alfanumérico aleatório de seis caracteres, hash SHA-256 apenas em memória, expira em cinco minutos, uso único; novo código invalida o anterior. |
| Exposição/CSRF | Código retornado somente por POST local, protegido por loopback + Origin; nunca segue em status/SSE, URL, QR, `.env` ou logs. Rotas de gerenciamento seguem bloqueadas no listener remoto. |
| Ciclo de vida | Código e sessões removidos ao parar/falhar túnel ou inicializar servidor; nenhuma partida automática. |
| Inicialização do Quick Tunnel | Espera de até dois minutos pela URL; stderr sanitizado é registrado no timeout e junto do código/sinal em saída inesperada. Não há timeout por falta de conexão móvel. |
| Testes focados | `remote-login.test.ts` e `remote-runtime.test.ts`: 10 testes aprovados, incluindo formato/tamanho do código, uso único, expiração e limite de dois minutos. |
| Serviço local | Launcher normal reiniciado; `/api/health` respondeu `ok=true`, versão `2.1.0`. Estado remoto `disabled`, porta 4748 fechada e nenhum `cloudflared` ativo após o reinício. |
| Build, tipos, traduções e diff | `npm run build`, typecheck do app, `i18n:check` (2.353/2.353 por idioma) e `git diff --check` aprovados. Vite mantém o aviso existente para bundle principal acima de 500 kB. |
| Refresh | Sem reload integral: código via fetch pontual; status segue no fluxo existente. |
| Safe Browsing | Campo usa `autocomplete=one-time-code`, mas não contorna a reputação do hostname temporário; interface orienta a não prosseguir diante de aviso. |
| Revisão | Revisão adversarial encontrou mensagem 401 desatualizada e risco de reaproveitar segredo se a rotação em disco falhar; mensagem corrigida e chave passou a incluir nonce aleatório novo por listener. |
| Testes/execução operacional | 10 testes focados aprovados e serviço normal reiniciado pelo launcher; health `ok`, versão `2.1.0`. QR/login via Quick Tunnel real e inspeção visual ao vivo não executados; túnel deixado desligado para início manual pelo painel. |

## Correção do bootstrap global do NPM — 2026-10-14

| Verificação | Resultado |
|---|---|
| Reprodução | Com prefixo global persistente ainda ausente, `npm root --global` respondeu `C:\Users\fbolz\AppData\Roaming\AIOffice\maestro-npm\node_modules`; a verificação antiga falhava porque a pasta ainda não existia antes da instalação inicial. |
| `node --check apps/office-web/scripts/maestro.mjs` | Aprovado após trocar o requisito de existência por validação de caminho absoluto. |
| `npm run desktop:package:win` | Aprovado: NSIS Windows x64 `2.1.0`; permanece o aviso do Vite para o bundle principal acima de 500 kB. |
| NPM dentro do pacote | `AIOffice.exe` iniciou a CLI embutida, que respondeu `11.12.1`; `npm root --global` retornou o prefixo configurado mesmo sem `node_modules` criado. Nenhuma instalação foi executada. |
| Asset de `v2.1.0` | Substituído novamente por `AIOffice-Setup.exe`, ProductVersion `2.1.0`, 117.950.187 bytes, SHA-256 remoto/local `169884c17cde04e61641b95d3ca8478cbf8b264dafce4f6f410401657d07fd4d`. |
| Link estável | Respondeu HTTP 200 com 117.950.187 bytes; release GitHub contém somente `AIOffice-Setup.exe`. |
| Escopo | Suítes automatizadas não executadas. O processo servidor completo não foi iniciado para evitar instalar o pacote Maestro no perfil local. |

## Correção do setup desktop: dependências do NPM — 2026-10-14

| Verificação | Resultado |
|---|---|
| Reprodução mínima | Falhou antes da correção: NPM 11.12.1 iniciado pelo executável do app não encontrou `graceful-fs`; a árvore publicada não continha `resources/npm/node_modules`. |
| `node --check apps/office-desktop/electron-builder.config.cjs` | Aprovado após a alteração. |
| `npm run desktop:package:win` | Aprovado: build do cliente e NSIS Windows x64 `2.1.0`. Permanece o aviso existente do Vite sobre bundle acima de 500 kB. |
| Conteúdo e smoke do recurso empacotado | `resources/npm/bin/npm-cli.js`, `lib/cli.js`, `lib/cli/entry.js`, `node_modules/graceful-fs` e `node_modules/semver` presentes; iniciado por `AIOffice.exe` com `ELECTRON_RUN_AS_NODE=1`, o NPM respondeu `11.12.1`. O servidor completo não foi iniciado para evitar instalação/alteração do perfil local do Maestro. |
| Asset da release `v2.1.0` após a primeira correção | `AIOffice-Setup.exe`, ProductVersion `2.1.0`, 117.950.239 bytes, SHA-256 `f796f82dcbea7d119fbeff30acfac44068eaa31ad4ecad77c23681e15eeb5479`; substituído novamente conforme a seção acima. |
| Link estável nessa primeira correção | `https://github.com/IAPro-Community/AIOffice/releases/latest/download/AIOffice-Setup.exe` respondeu HTTP 200 com 117.950.239 bytes. |
| Assinatura e atualização | Authenticode `NotSigned`; sem `latest.yml` ou blockmap publicado. A instalação é manual e o auto-updater não está ativo. |
| Suítes de teste | Não executadas nesta correção. |

## Instalação automática do plugin de mensagens — 2026-10-14

| Verificação | Resultado |
|---|---|
| Instalação local | `claude update` atualizou a instalação nativa de 2.1.170 para 2.1.299; `npm run mod:install -- --claude C:\Users\fbolz\.local\bin\claude.exe` instalou marketplace e os três plugins em `~/.claude`. |
| `npm run mod:status` | Aprovado: Claude Code 2.1.299; `habblaud`, `habblaud-permissoes` e `habblaud-mensagens` instalados, ligados e versão 0.10.0; saúde local indica mensagens ligadas. |
| `npm run typecheck` e `npm --prefix apps/office-web run typecheck` | Aprovados após a alteração. |
| `npm run build` | Aprovado para workspace, cliente e servidor; aviso existente do Vite para o bundle principal acima de 500 kB. |
| `npm --prefix apps/office-web run i18n:check` | Aprovado: 2.345/2.345 textos traduzidos em inglês, espanhol e francês; uma chave antiga sem uso. |
| `npm run desktop:build` | Aprovado para Windows x64 `--dir`; `.claude-plugin/marketplace.json` e `mod/habblaud-mensagens/hooks/register.ts` aparecem em `app.asar.unpacked/apps/office-web`. |
| Testes e inicialização limpa | Testes automatizados não foram executados. A instalação manual/status foi verificada; o fluxo automático não foi observado em uma nova inicialização do servidor. Sessões já abertas precisam de `/reload-plugins`. |
| Segurança/escopo | A automação instala só o plugin de mensagens. `HABBLAUD_MENSAGENS=0` desliga a entrega e evita a instalação automática; nenhum prompt foi enviado. |

## Launcher normal, QR móvel e alerta do navegador — 2026-10-14

| Verificação | Resultado |
|---|---|
| `npm run build` / `npm run typecheck` | Aprovados. Vite separa o gerador de QR no chunk `browser` (23,46 kB); bundle principal 747,36 kB continua acima do limite de aviso de 500 kB. |
| `npm --prefix apps/office-web run typecheck` | Aprovado após o import dinâmico do QR, a tela de login e o teste focado. |
| `npm --prefix apps/office-web run i18n:check` | Aprovado: 2.345/2.345 textos traduzidos em inglês; a ferramenta ainda lista chaves legadas sem uso. |
| `npm test` | Aprovado: 22/22 testes raiz. |
| `npm --prefix apps/office-web run test -- --testTimeout=15000` | Aprovado: 103 arquivos, 1.233 testes aprovados e 10 ignorados. |
| Smoke do QR local | Aprovado: produziu Data URL PNG a partir de link de exemplo, sem chamada externa. O teste de login confirma `type=password`, campo não desativado e aviso visível. |
| Auditoria de dependências | `npm audit --omit=dev --audit-level=moderate`: 0 vulnerabilidades em produção. Auditoria completa reporta 8 moderadas em ferramentas de build desktop (`electron-builder`/dependências); não pertencem ao QR e não foram atualizadas nesta tarefa. |
| Launcher PowerShell e `.bat` | `Parser::ParseFile` aprovou `start-aioffice.ps1`; arquivo salvo em UTF-8 com BOM. Revisão confirma que nenhum launcher chama `taskkill`, `Stop-Process` ou `npm run dev`. Os launchers não foram executados para preservar o servidor ativo. |
| `git diff --check` | Aprovado; Git só avisa que normalizará LF para CRLF em arquivos já modificados. |
| QR/reload | URL é convertida em QR no navegador; a dependência fica em chunk dinâmico. Nenhum reload periódico ou automático foi adicionado; a troca de idioma existente segue explícita. |
| Segurança do aviso Chrome | O login aceita digitação mascarada e só autentica no envio. A classificação **Perigoso** é do navegador; o AIOffice não a ignora. Um hostname Quick Tunnel é temporário; não prossiga se o Chrome indicar risco. |
| Serviço ativo | Não reiniciado. O host Vite bloqueado deve desaparecer somente depois de fechar manualmente a instância dev e abrir `start-aioffice.bat`, que usa `start:office` e a porta HTTPS do túnel. |
| Atualizador de releases | Continua bloqueado para esta árvore suja, por proteção do checkout local; modo gerenciado sozinho não transforma desenvolvimento em instalação oficial limpa. |

## AIOffice Desktop — 2026-10-14

| Verificação | Resultado |
|---|---|
| `npm run typecheck` e `npm --prefix apps/office-web run typecheck` | Aprovados. |
| `npm run build` | Aprovado; Vite mantém aviso de bundle principal acima de 500 kB. |
| `npm --prefix apps/office-web run i18n:check` | Aprovado: 2.332/2.332 textos em inglês; catálogo mantém chaves antigas sem uso. |
| `npm --prefix apps/office-web run test -- --testTimeout=15000` | Aprovado: 102 arquivos, 1.232 testes aprovados e 10 ignorados. |
| `npm run desktop:test` | Aprovado: 13 testes do shell Electron, incluindo regressão para a importação CommonJS de `electron-updater`, readiness com nonce, caminhos fora do ASAR e updater assinado. |
| `npm test` (raiz) | Aprovado: 22/22. O teste do heartbeat MCP usa um servidor HTTP efêmero e não depende de uma instância AIOffice externa. |
| `npm run desktop:verify` | Aprovado ponta a ponta após isolar a dependência do teste MCP. |
| `npm run desktop:package:win` (primeiro pacote, antes da correção) | Aprovado: NSIS Windows x64 em `dist/installers/AIOffice-2.1.0-win-x64.exe` (115.750.420 bytes), com `latest.yml` e blockmap gerados localmente. Authenticode local: `NotSigned`. Pacote superado pela verificação no início deste arquivo. |
| URL estável do setup Windows (primeiro envio) | `https://github.com/IAPro-Community/AIOffice/releases/latest/download/AIOffice-Setup.exe` respondeu HTTP 200; SHA-256 inicial: `7dd1d0c8379ac6abf1b927d36e21a0c657cc6fb001c5ad9ab62e2411c987bd4e`. O asset atual está registrado no início deste arquivo. |
| Instalador publicado inicialmente | ProductVersion `2.1.0`, 115.750.420 bytes. Authenticode `NotSigned`; nenhum `latest.yml` ou blockmap enviado, portanto era uma instalação manual, não atualização nativa. |
| Import de `electron-updater` | Reproduzido o erro de import nomeado em Node ESM; import default e regressão de contrato aprovados. |
| Sintaxe/configuração e workflow | `node --check` passou para main, service, preload, config electron-builder e helper de release; YAML carregado e expôs os jobs `build` e `publish`. |
| `npm audit --omit=dev --audit-level=moderate` | Aprovado: 0 vulnerabilidades nas dependências de produção. |
| Atualização da página | Nenhum refresh periódico de página: servidor/cliente atualizam estado por SSE ou polling em background. A nova build mostra banner; `location.reload()` ocorre apenas no clique **Recarregar agora**. A troca de idioma também recarrega somente após escolha explícita. O shell carrega a URL local uma vez ao iniciar; o updater nativo pede confirmação antes de baixar e instalar. |
| Revisão de caminhos e prontidão | A janela aguarda confirmação IPC do processo servidor iniciado nesta execução e health check com a versão esperada; a inicialização usa um diretório real de dados, não o caminho `app.asar`. |
| Limites | Workflow de release validado estaticamente, mas não executado. Builds macOS/Linux, assinatura/notarização, instalação real e atualização de uma release publicada continuam pendentes nos runners e com os certificados correspondentes. |

## Orquestrador-Maestro via NPM — 2026-10-14

| Verificação | Resultado |
|---|---|
| `npm run typecheck` | Aprovado após a integração. |
| `npm --prefix apps/office-web run typecheck` | Aprovado para cliente e servidor. |
| `npm run build` | Aprovado; aviso conhecido do Vite para bundle acima de 500 kB. |
| `npm --prefix apps/office-web run i18n:check` | Aprovado: catálogo inglês reportou 2.332/2.332; existem chaves antigas sem uso. |
| `node --check` | Aprovado para helper Maestro, processo desktop, armazenamento desktop e configuração electron-builder; verificação repetida após a última edição do helper. |
| `node apps/office-web/scripts/maestro.mjs status` | Aprovado, somente leitura: CLI global instalada `1.0.1`, latest NPM `1.0.1`, `available: false`. Nenhuma instalação ou atualização foi executada. |
| `npm run desktop:build` | Aprovado para Windows x64 (`--dir`); os artefatos contêm `resources/npm/bin/npm-cli.js` e o helper em `app.asar.unpacked/apps/office-web/scripts/maestro.mjs`. O aplicativo não foi iniciado. |
| Atualização da UI | Busca no novo componente não encontrou recarga de página. A checagem e atualização usam chamadas `fetch` e estado via snapshots/SSE. O reload existente do updater AIOffice só ocorre no clique de **Recarregar agora**; a troca de idioma também é explícita. |
| `git diff --check` | Aprovado, sem erros de whitespace; Git emite avisos de normalização LF/CRLF em arquivos já alterados. |
| Testes automatizados do Maestro | Não executados nesta verificação específica; a suíte de regressão do app web consta na seção de migração móvel abaixo. |
| Docker | Não construído nem executado nesta rodada. A atualização real para uma versão de Maestro mais nova também não foi exercitada, pois o NPM já informa a versão instalada como latest. |

## Histórico: migração inicial para Quick Tunnel e senha mestra — 2026-10-14

| Verificação | Resultado |
|---|---|
| Contrato documental | READMEs, handoff e spec descrevem Configurações → Acesso pelo celular, cadastro de senha mestra, Quick Tunnel Cloudflare e requisito de `cloudflared` no `PATH` |
| CLI legado | Substituído por orientação ao painel; sem operações de arquivos, senha, hash, CA ou rede; `--off` orienta usar **Parar** |
| `npm run remote:setup -- --help` e `npm run remote:off` | Aprovados, exit code 0; imprimem o fluxo de Configurações e a orientação de parada pelo botão, sem provisionar acesso |
| Ciclo de vida documentado | Configuração inicia o túnel; **Iniciar**, **Parar** e **Copiar link** controlam o acesso; partida automática ao ligar o servidor é proibida |
| Identidade AIOffice | Documentação atual não apresenta controles de versão Habblaud como experiência do AIOffice; textos upstream e evidências anteriores são históricos |
| `git diff --check` no escopo documental/CLI | Aprovado; somente avisos de normalização LF/CRLF |
| Typecheck raiz/app | Aprovados, conforme evidência comunicada pelo responsável pela implementação |
| `npm run build` | Aprovado, conforme evidência da implementação; aviso existente Vite de bundle acima de 500 kB |
| i18n | Aprovado: 2.332/2.332 por idioma |
| Suíte app | Aprovada: 102 arquivos, 1.232 testes aprovados e 10 ignorados, conforme evidência da implementação |
| Testes focados de polling/versão/runtime | 37 aprovados, conforme evidência da implementação |
| Estado em segundo plano | Implementação atualiza os dados sem recarga total automática; banner de cliente novo recarrega apenas após clique explícito |
| Disponibilidade do túnel | A interface diferencia servidor em Docker de `cloudflared` ausente; após instalar o executável, orienta reiniciar o AIOffice para recarregar o `PATH` do processo |
| Operação real | Pendente: detectar `cloudflared`/ausência, cadastrar senha, iniciar/copiar link, autenticar no celular, parar/reativar e reiniciar o servidor sem partida automática |

`cloudflared` não foi instalado nem verificado nesta sessão. Nenhum túnel real foi aberto e o serviço em 4747 não foi reiniciado. A validação operacional/publicação do túnel permanece pendente.

> Histórico: as seções abaixo registram verificações anteriores ao contrato Quick Tunnel/senha mestra. Resultados de LAN/VPN/usuário/CA e dos antigos controles de versão não comprovam o fluxo vigente.

## Integração do controle móvel e atualização própria — 2026-10-14

| Verificação | Resultado |
|---|---|
| `npm run typecheck` | Aprovado |
| `npm --prefix apps/office-web run typecheck` | Aprovado para cliente e servidor |
| `npm run build` | Aprovado; o Vite mantém aviso de bundle principal acima de 500 kB |
| `npm --prefix apps/office-web test -- --testTimeout=15000` | Aprovado: 101 arquivos, 1.219 testes aprovados, 10 ignorados |
| `npm --prefix apps/office-web run i18n:check` | Aprovado: 2.336/2.336 textos por idioma em en/es/fr; há chaves antigas sem uso |
| `npm test` (raiz) | 21/22. `packages/mcp-bridge/test/mcp.test.ts` falha porque não recebeu `result.content` do endpoint local 4747 esperado pelo teste; arquivos da bridge não pertencem a esta alteração |
| UI / responsividade | Instância temporária em perfil isolado; **Acesso pelo celular** e **Sobre** conferidos em 1280 px e 390 px; sem overflow horizontal visível. O harness automatizado `visual-qa.mjs` não pôde rodar porque Playwright não está instalado |
| API remota real | Não exercitada: a porta 4748 da configuração do usuário continua sem listener até a nova build iniciar; o serviço ativo não foi reiniciado |
| `git diff --check` | Aprovado; somente avisos de normalização LF/CRLF |

A cópia de recarga pós-atualização e o estado de verificação desativada não usam mais marca/variável interna do Habblaud na interface.

## Diagnóstico do updater e acesso móvel — 2026-10-13

| Verificação | Resultado |
|---|---|
| Bundle servido em `127.0.0.1:4747/` | `main-DoVwioVj.js` carrega `app-CWocrG6d.js`, que inclui a restrição à origem oficial `IAPro-Community/AIOffice` e a mensagem para backend no canal Habblaud |
| `GET /api/health` | Responde, mas ainda anuncia versão `0.10.0`, repositório `marmottajr/habblaud` e release upstream `0.11.0` |
| `GET /api/snapshot` | Não inclui `meta.remoteAccess` nem capacidade `updates.installation`; o backend na porta é anterior à integração |
| `npm run build` | Aprovado para workspace, cliente e servidor; aviso existente do Vite para bundle principal acima de 500 kB |
| `npm --prefix apps/office-web run i18n:check` | Aprovado: 2.286/2.286 textos por idioma em en/es/fr |
| Ativação do backend gerenciado | Pendente: o processo antigo não foi encerrado porque a ferramenta bloqueou essa ação; nenhum método alternativo foi usado |

Registro histórico de 13/10, anterior às capturas de 14/10: nessa data o painel não tinha credenciais provisionadas. Depois, o usuário executou o CLI legado. O contrato vigente está na seção **Código temporário de login móvel** no início deste documento.

## Atualizador AIOffice e acesso HTTPS remoto — 2026-10-13

| Verificação | Resultado |
|---|---|
| `npm run typecheck` | Aprovado |
| `npm --prefix apps/office-web run typecheck` | Aprovado para cliente e servidor |
| `npm run build` | Aprovado para workspace, cliente e servidor; o Vite mantém o aviso do bundle principal acima de 500 kB |
| `npm --prefix apps/office-web run i18n:check` | Aprovado: 2.271/2.271 textos por idioma em en/es/fr; somente chaves antigas sem uso |
| `node --check` dos scripts gerenciados | Aprovado para `start-managed.mjs`, `apply-update.mjs` e `release-aioffice.mjs` |
| `npm run remote:setup -- --help` | Aprovado; somente ajuda, sem criar senha ou certificados |
| `npm run release` | Simulação aprovada; nenhuma tag/release criada. Publicação bloqueada: branch fora de `main`, árvore suja e tag local `v2.0.0` já existe |
| `git diff --check` | Aprovado; Git informa apenas normalização LF/CRLF em arquivos já alterados |
| Revisão frontend | Intent FIX / PRESERVE, criatividade baixa; discovery local resolvido (confiança 0,95). Após recarga no Chrome, a badge não aparece, **Verificar agora** fica oculto para o repositório Habblaud e Configurações mostra o aviso do backend antigo e a seção móvel; inspeção com o backend gerenciado segue pendente |
| Health/atividade remota | `127.0.0.1:4747` ainda responde Habblaud `0.10.0`, `pty:false`, 6 sessões Codex e 10 OMP; não há `.env` de acesso remoto nem listener na porta 4748 |
| Ativação da build | Pendente: PID 44148 não tem processo pai; a ferramenta bloqueou o comando de encerramento. Nenhum processo foi parado por força |

O instalador e o rollback real não foram executados, nenhuma release foi publicada e o acesso remoto segue desligado até configuração explícita. Testes automatizados não foram executados nesta rodada. O backend ativo precisa ser encerrado manualmente e reiniciado com `npm run start:office` para carregar a versão `2.0.0` compilada.

## Release v1.1.0 — 2026-10-13

### Gates locais

| Verificação | Resultado |
|---|---|
| `npm run typecheck` | Aprovado |
| `npm --prefix apps/office-web run typecheck` | Aprovado |
| `npm run build` | Aprovado para cliente e servidor |
| `npm --prefix apps/office-web run i18n:check` | Aprovado: 2054/2054 textos por idioma; 10 chaves antigas sobram em cada idioma |
| `git diff --check` | Aprovado; Git avisa sobre normalização LF/CRLF em arquivos modificados |
| `npm --prefix apps/office-web run omp:status` | Aprovado; extensão local igual à fonte versionada |
| Importação da extensão com Bun | Aprovado |
| `GET /api/health` no serviço local | Aprovado; Claude Code, Codex e OMP detectados |

O Vite ainda avisa que o bundle principal passa de 500 kB. Testes automatizados não foram executados nesta preparação.

### Validação operacional pendente

- A extensão OMP usa `sendUserMessage`, monitora troca de sessão e só confirma a entrega após o resultado da chamada.
- Sessões OMP abertas antes de instalar ou atualizar a extensão precisam ser reabertas para carregá-la.
- Não foi enviada mensagem de teste nem interrompida uma sessão ativa. O usuário ainda precisa confirmar o envio real e o ACK `delivered`.

## Cobertura atual

| Provedor | Sessões/atividade | Conversa e histórico | Mensagens pelo escritório | Observação |
|---|---|---|---|---|
| Claude Code CLI | Integrado | Integrado | Mod instalado na sessão | Diagnóstico local em 2026-10-13: CLI 2.1.170 instalado, sem processo ativo; registros/transcripts locais antigos |
| Claude Desktop Chat/Cowork | Presença/atividade MCP explícitas | Não integrado | Não integrado | Exige chamadas de ferramenta; transcript e mensagens não são capturados automaticamente |
| Claude Desktop Code e Claude.ai | Não integrado como fonte | Não integrado | Não integrado | Desktop Code separa o histórico do CLI; as sessões não entram no watcher atual |
| Codex | Integrado | Integrado | Entregador Codex | No Docker, requer `npm run codex:bridge` no host |
| oh-my-pi (OMP) | Integrado | Parser e histórico ligados | Extensão AIOffice | Reabrir a sessão para carregar; teste real pendente |
| Devin, Antigravity, OpenCode, Freebuf e Gemini CLI | Não integrado de ponta a ponta | Não garantido | Não garantido | Tipos, executáveis locais ou configuração MCP não bastam para declarar suporte |

Conexões MCP de Cursor, Windsurf, Claude Desktop ou Antigravity são uma integração diferente da leitura de sessões de CLI. No Claude Desktop Chat/Cowork, MCP só gera eventos enviados explicitamente por chamadas de ferramenta; não serve como watcher passivo.

## Limites e próximos passos

- A API local `/api/health` respondeu `ok`; fontes atuais: Claude Code 0, Codex 8 e OMP 10. O escritório refletia agentes Codex e OMP, sem agente Claude.
- Confirmado em 2026-10-13: a atividade ausente veio de Claude Desktop Chat/Cowork. `aioffice` estava configurado e o processo MCP ativo, mas não houve chamada de heartbeat/atividade.
- Confirmar o ciclo completo de mensagem OMP em uma sessão reaberta.
- Definir quais CLIs entram na próxima etapa; integrar cada uma por capacidade real (descoberta, atividade, terminal, histórico, mensagens, permissões e uso).
- Avaliar divisão do bundle principal para remover o aviso de tamanho.

## Melhorias da interface — 2026-10-13

| Verificação | Resultado |
|---|---|
| `npm run build` | Aprovado; cliente e servidor compilados. O Vite ainda avisa que o bundle principal excede 500 kB. |
| `npm --prefix apps/office-web run typecheck` | Aprovado para cliente e servidor. |
| `npm --prefix apps/office-web test` | 100 arquivos, 1.217 aprovados e 10 ignorados. |
| `npm test` | 22 aprovados em 8 suítes, incluindo a verificação de que o CLI não inicia o executor Maestro sem `--maestro-fallback`. |
| `npm --prefix apps/office-web run i18n:check` | 2.185/2.185 textos por idioma em en/es/fr; há chaves antigas não utilizadas, sem textos ativos sem tradução. |
| `git diff --check` | Aprovado; apenas avisos de normalização LF/CRLF em alterações preexistentes e documentação. |
| QA visual | Central de trabalho e catálogo inspecionados na interface local; layout responsivo conferido em 390 px e desktop. |

**Operação:** a build do cliente está disponível para recarga no serviço local. O processo backend não foi reiniciado e segue na versão em execução, para não interromper sessões ativas. As alterações de terminal/servidor desta rodada ainda precisam de reinício seguro antes de validação operacional; não foram enviados prompts nem mensagens.

## Evolução visual do Habblaud — 2026-10-13

| Verificação | Resultado |
|---|---|
| `npm --prefix apps/office-web run typecheck` | Aprovado para cliente e servidor. |
| `npm --prefix apps/office-web run build` | Aprovado; cliente e servidor compilados. O aviso existente de bundle acima de 500 kB permanece. |
| `npm --prefix apps/office-web run i18n:check` | Aprovado: 2.195/2.195 textos ativos em en/es/fr; somente chaves antigas não utilizadas. |
| `git diff --check` | Aprovado; Git reportou somente avisos de normalização LF/CRLF em arquivos já modificados. |
| QA visual | Simulação carregada e inspecionada em 320, 341, 375, 390, 410, 768, 1280 e 1440 px. Sem overflow horizontal; cabeçalho permaneceu em uma linha sem corte nos tamanhos estreitos. Em 390/768/1280/1440 px: sem erros de console/página ou controles sem nome. Paleta alto contraste, seletor e cenário Aurora conferidos visualmente em desktop; seletor conferido em celular. |

**Operação:** verificação executada em Vite separado na porta 5174 com dados mockados. O serviço 4747 e as sessões ativas não foram reiniciados. Nenhuma mensagem ou ação real foi enviada.

## Canal de atualização do AIOffice — 2026-10-13

| Verificação | Resultado |
|---|---|
| `npm run build` | Aprovado para workspaces, cliente e servidor. Permanece o aviso existente de bundle acima de 500 kB. |
| `npm --prefix apps/office-web run typecheck` | Aprovado para cliente e servidor. |
| `npm test` | 22 testes aprovados em 8 suítes. |
| `npm --prefix apps/office-web run i18n:check` | Aprovado: 2.194/2.194 textos por idioma em en/es/fr; há chaves antigas sem uso. |
| Testes completos do app (`npx vitest run --testTimeout=15000`) | 101 arquivos; 1.219 aprovados e 10 ignorados. |
| `npm --prefix apps/office-web test` com limite padrão | Dois testes que iniciam subprocessos excederam 5 s (`codex-hook` e `permission-hook`). Com limite de 15 s, a suíte completa passou. |
| Testes específicos do versionamento/configuração | 3 arquivos, 24 testes aprovados. |
| `npm run check:habblaud-upstream` | Aprovado; API do GitHub confirmou que a release upstream mais recente segue em `v0.11.0`, igual ao marco revisado. Consulta somente de leitura. |
| `git diff --check` | Aprovado; Git exibiu apenas avisos de normalização LF/CRLF em arquivos alterados. |

**Operação:** nenhuma release foi publicada, nenhum servidor foi reiniciado e nenhum processo ou sessão ativa foi interrompido.

## Calendário e programação automática de temas — 2026-10-13

| Verificação | Resultado |
|---|---|
| `npm --prefix apps/office-web run typecheck` | Aprovado para cliente e servidor. |
| `npm --prefix apps/office-web run build` | Aprovado; aviso existente do bundle cliente acima de 500 kB permanece. |
| `npm --prefix apps/office-web run i18n:check` | 2.210/2.210 textos ativos em en/es/fr; somente chaves antigas sem uso. |
| `git diff --check` | Aprovado; apenas avisos existentes de normalização LF/CRLF. |
| Frontend visual QA | PASS em 390, 768, 1280 e 1440 px: sem erro de console/página, overflow ou controle sem nome. |
| Popover em 320×568 | Largura 304 px, documento sem overflow; conteúdo de configurações permanece acessível por rolagem vertical. |
| Inspeção de cenários | Carnaval, Páscoa e Ano-Novo conferidos no canvas em pixel-art. |

**Testes automatizados:** não executados nesta etapa.

## Diagnóstico da atualização automática do desktop — 2026-10-14

| Verificação | Resultado |
|---|---|
| `git fetch origin` | Aprovado; `origin/main` aponta para `01e59b3f0e5b7950986859b4ed5d7a9f1f1847be`. |
| Checkout limpo `AIOfficeBeta-release-v2.1.0` | `main...origin/main`, mesmo commit atual do GitHub; pacote `2.1.0`; árvore limpa. |
| `gh release view` | Release estável mais recente `v2.1.0`; único asset `AIOffice-Setup.exe`, sem manifesto `latest.yml` ou blockmap. |
| API local `/api/health` | Aprovado; servidor instalado responde `2.1.0` com `updates.state: off`. |
| `aioffice.log` | Confirma literalmente `Versão nova: verificação desligada (HABBLAUD_UPDATE_CHECK)`. |
| `serverEnvironment()` e `updateStrategy()` | Código força `HABBLAUD_UPDATE_CHECK=0`; updater nativo Windows requer metadados marcados como assinados e publisher configurado. |
| Assinatura PE de `AIOffice.exe` instalado | `NotSigned`. `gh secret list` e `gh variable list` no escopo do repositório não retornaram entradas de signing; secrets de organização não foram inspecionados. |
| Diferença entre candidato local e GitHub | A árvore atual tem pacote `2.2.0` e mudanças locais; `origin/main` v2.1.0 não inclui `apps/office-desktop` nem workflow de release desktop. |

**Testes/build:** não executados; esta rodada foi uma investigação de estado e configuração somente leitura.

**Operação:** build do cliente atualizada no serviço local; backend e sessões não foram reiniciados.

## Seletor manual de cenários comemorativos — 2026-10-13

| Verificação | Resultado |
|---|---|
| Seletor principal após build | 13 opções visíveis: Automático e os 12 cenários fixos, incluindo os seis comemorativos. |
| Seleção de cenário | Carnaval pode ser selecionado diretamente e passa a ser a opção marcada como fixa. |
| Inspeção visual em 390×844 e 320×568 | Todos os nomes aparecem sem corte; rótulos longos quebram linha e o painel mantém rolagem vertical no celular estreito. |
| Frontend visual QA | PASS em 390, 768, 1280 e 1440 px; sem erros de console/página, overflow horizontal, controles sem nome ou achados de contraste. |
| `npm --prefix apps/office-web run typecheck` e `build` | Aprovados; o aviso existente do bundle cliente acima de 500 kB permanece. |
| `npm --prefix apps/office-web run i18n:check` | Exit code 0; as novas opções usam chaves já traduzidas. O relatório também lista textos de servidor já sem tradução. |
| `git diff --check` | Aprovado; somente avisos LF/CRLF nos arquivos modificados. |

**Testes automatizados:** não executados nesta etapa.
