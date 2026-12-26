# VERIFY — AIOffice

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
