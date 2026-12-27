# Changelog

All notable changes to AIOffice will be documented in this file.

## [Não lançado]

## [v3.0.1] - 2026-12-27

Primeira versão da linha 3.x para quem está na 2.4.7: a atualização sai de dentro do aplicativo e mantém os dados.

### Adicionado

- Terminal do Claude Code dentro do escritório, em abas, com cores e redimensionamento. "Abrir no terminal" no painel de um agente traz a conversa dele para a tela. Vem desligado; liga no menu Recursos.
- Acesso pelo celular: página própria para acompanhar os agentes, mandar instrução de conversa e responder pedidos de aprovação. Pareamento por código de 8 dígitos, três níveis de permissão, e cada aprovação só vale depois de confirmada no computador. Vem desligado e o endereço na internet (Cloudflare Quick Tunnel) só abre quando você pede.
- Linha de comando: `aioffice status`, `agents`, `quotas` e `send`, falando só com a central deste computador.
- Replay do dia dentro do escritório: só as figuras daquele dia aparecem, em 60×, 180× ou 600×, com pausa, salto na barra e volta ao vivo num clique. A cena segue a hora, a velocidade e a pausa da barra.
- Sala criada sozinha para projeto novo, numa ala ao lado do andar; vazia, vira jardim. Vale para andar que você nunca mudou, ou para todos se escolher em Configurações, Cena.
- Instalar e atualizar Codex CLI, Claude Code e oh-my-pi pelo aplicativo, como na 2.x: pergunta antes, baixa da fonte oficial para a pasta privada do AIOffice, confere e só então troca; a instalação anterior fica se algo falhar. "Abrir login" chama o programa oficial num terminal; o AIOffice não vê senha nem token. Depois de instalar, só a central reinicia. Os botões ficam em Configurações > Ferramentas.
- Orquestrador-Maestro: a central confere a versão no NPM ao abrir e a cada seis horas, sem instalar nada. Instalar e atualizar só a pedido, pela tela deste computador; pedidos vindos do celular, do túnel ou de outra página são recusados. Os botões Verificar no NPM, Instalar e Atualizar ficam em Configurações > Ferramentas, com o aviso de que o instalador grava na pasta pessoal.
- Comando do Claude Code que continua rodando depois do turno: o agente segue em estado de terminal até o aviso de fim, e o resultado traz a duração.
- Menu Recursos no aplicativo, para ligar e desligar o terminal e a entrada de aparelhos.
- Painel do agente: acompanhamento "Ao vivo" do turno em andamento e aviso de fila parada. Aviso de versão nova dentro do escritório.
- Atualização pelo aplicativo no Linux fora do AppImage. Pacote DEB instalado pelo sistema: o aplicativo baixa o DEB novo da release oficial, confere tamanho e SHA-256 e pede ao sistema para instalar, com a janela de senha de administrador. DEB extraído numa pasta do usuário: o aplicativo troca a pasta pela versão nova e guarda a anterior ao lado (`<pasta>.anterior`). Antes, nesses dois casos, só havia um aviso para baixar à mão.
- Bloco "Sobre" na tela, como na 2.x: o número da versão na barra de cima abre a versão do aplicativo e da central, a situação da atualização, o botão "Verificar agora" (que vira "Baixar" e "Instalar" quando há versão nova) e como esta cópia se atualiza. Baixar e instalar continuam pedindo confirmação na janela do aplicativo. O aviso de versão nova passou a ser esse mesmo botão, em vez de um segundo aviso na barra.
- Cenários de época na cena, como na 2.x: 12 cenários (Natal, Halloween, Ano-Novo, Carnaval, Páscoa e outros), automáticos por data e horário ou fixos. Sons do escritório gerados no programa, com volume; vêm desligados.
- Personagens: nome e aparência de cada agente (pele, cabelo, barba, olhos, roupa, sapatos, acessório), gravados no prédio. Ficha com personalidade, amizades, rivalidades e carteira de moedas de brincadeira. Jokenpô entre agentes livres.
- Quem vem da 2.x: na primeira abertura a 3.x traz da janela antiga a ordem das salas e dos agentes, as escolhas de cena e som e a carteira de cada agente. Acontece uma vez, não apaga nem altera nada da 2.x e não troca o que já foi escolhido na 3.x.
- Porta da central: o aplicativo volta para a mesma porta da última vez. Se uma central dele tiver ficado ligada, ela sai a pedido e devolve a porta. Se a porta mudar mesmo assim, o que a janela guarda (ordem das salas e dos agentes, cena, sons, carteiras) vai junto para o endereço novo.
- Operação do dia na tela: fila de atenção (quem precisa de você, com "Ir ao próximo"), faixa de atividade com filtros, ajuda rápida com os atalhos, busca e filtros na lista de agentes, ordem dos projetos e modelos de fluxo que preenchem a caixa de mensagem sem enviar. Avisos do sistema vêm desligados.
- Sessões e sinais como na 2.x: a central acompanha também sessões de OMP e Antigravity, mostra subagente dentro do agente que o chamou, o tipo de atividade, o último comando (deu certo ou falhou) e eventos do GitHub (PR aberto ou aceito, verificação que passou ou falhou, release). Na cena isso vira comemoração, nuvem de chuva, ícones nos balões e faixa de aviso.
- Histórico de 7 dias, Meu dia e Replay do escritório, com os dados guardados pela central.
- Quem vem da 2.x: na primeira abertura a 3.x lê nomes de sessões, apelidos de projetos e personagens da versão anterior, sem alterar os dados dela.
- Configurações num lugar só (botão ⚙), com as abas Geral, Cena, Extensão, Ferramentas e Sobre; sons, aparência e cenários mudam na hora. A aba Sobre mostra o mesmo bloco do número da versão, e a aba Geral tem o atalho para o acesso pelo celular.
- Barra de cima: sinal de ligação com a central, cotas por conta em janela larga. Lista de agentes: barra de andamento por projeto e reordenar arrastando ou pelas setas.
- Extensão do Chrome no Windows, como na 2.x: abrir o painel liga o AIOffice que estava fechado, em segundo plano, com um ícone ao lado do relógio (Abrir e Parar). O painel ganhou "Ligar em segundo plano", "Abrir AIOffice" (mostra a janela) e "Parar AIOffice". O instalador registra o ajudante só para a extensão oficial; ele é o próprio aplicativo, sem programa à parte, e só fala com este computador. A extensão volta a pedir a permissão de falar com o aplicativo instalado, a mesma que a da 2.x já tinha.
- Cena mais real: a pessoa senta em cima do móvel, pingue-pongue e videogame com dois jogadores, lavar as mãos, plateia nas partidas e nomes que não se empilham.
- Replay também nas listas do topo: com o replay ligado, os contadores, os botões das salas e a lista de agentes mostram aquele instante do dia, só para leitura, e voltam ao vivo ao sair.
- Aba Extensão nas Configurações: estado da ligação com o Chrome informado pelo aplicativo, baixar a extensão, passo a passo de instalação e o que muda para quem vem da 2.x.
- Aba Ferramentas: quadro "O que cada fonte oferece" (descoberta, mensagens, terminal, histórico, aprovações e cotas de Claude Code, Codex, OMP e Antigravity).
- Várias contas ao mesmo tempo, como na 2.x: perfis separados de Claude Code e de Codex aparecem cada um com as suas sessões, o seu histórico e a sua cota.
- Codex na cena, como na 2.x: o comando que está rodando aparece no balão (com o ícone de testes quando é teste) e o subagente vira boneco próprio, com o selo SUB.
- Agente fixado numa sala fica nela mesmo com a sala automática ligada. Personagem com desenho próprio também senta.
- Integrações com as ferramentas, ligadas sozinhas como na 2.x: ao abrir, o aplicativo instalado liga os plugins do Claude Code, os ganchos do Codex e do Antigravity e a ponte do OMP de cada ferramenta que estiver no computador, e refaz a ligação depois de uma atualização. O Codex, que na 2.x só ligava à mão pelo código-fonte, agora entra junto. O que você remover em Configurações > Ferramentas > Integrações fica desligado até você ligar de novo. O que já existia na configuração da ferramenta é preservado e a remoção desfaz só o que o AIOffice gravou. No Codex, a confiança no gancho continua sendo dada por você no terminal, em `/hooks`.
- Painel do agente: mensagem direto para a sessão original (com recibo, sem reenvio automático) e pedidos de permissão e perguntas da sessão original, com "Permitir uma vez", "Recusar" e "Devolver ao terminal". Nada é aprovado sem clique.
- Cotas: cada conta mostra os agentes que estão usando ela, e cada agente mostra a conta dele.
- Celular: convite com leitura do histórico (só leitura) e aba Histórico na página do celular.
- Quem vem da 2.x: amizades e rivalidades dos personagens continuam as mesmas quando a sessão antiga é reconhecida com segurança.
- Linha de comando: `aioffice maestro` (ver, verificar, instalar, atualizar) e `aioffice integrations` (listar, ligar, desligar). O que muda o computador só roda com `--yes`.

### Alterado

- O teste do aplicativo montado confere também se o módulo do terminal sobe.
- Ao reiniciar a central (ligar ou desligar o terminal, a entrada de aparelhos ou ativar uma ferramenta), ela volta na mesma porta. Antes podia voltar na porta seguinte e a janela mudava de endereço.
- oh-my-pi: a fonte oficial passou a entregar o programa por outro endereço, e a instalação pelo aplicativo falhava (também na 2.4.7). O endereço novo foi aceito, preso à pasta dele.
- Barra de cima cabe na janela: em janela média os botões Terminal, Cotas e Celular ficam só com o desenho e o número, e em janela estreita Agentes e a versão também encolhem. Antes o menu podia sair da tela.
- A verificação automática roda também o ensaio da central compilada com a página do celular (`npm run test:built`).
- Celular: o acesso pareado por um endereço temporário vale só enquanto aquele endereço está aberto e não fica gravado. Aparelho pareado na porta local continua valendo só por ela.
- Barra de cima com os botões novos: formas curtas até 1440 px de janela; abaixo disso o nome do escritório encolhe e, no limite, os botões rolam de lado sem empurrar o menu para fora.
- Barra de cima na janela mínima do aplicativo (800 px): antes a fila de atenção, a atividade e a ajuda ficavam escondidas atrás da rolagem lateral. Agora, de 761 a 1920 px, todos os botões cabem em Ver e em Montar: os botões de luz vão para o menu ☰ em janela menor, o nome do escritório some quando não cabe e o estado de gravação vira só a bolinha (um erro de gravação continua escrito). Abaixo de 760 px, que só existe no navegador, o menu fica sempre dentro da janela e os últimos botões rolam de lado.
- Barra de cima com Histórico, Configurações, cotas por conta e contadores novos: nenhum botão fica escondido de 761 a 2560 px de janela, mesmo com todos os contadores cheios. Em janela menor que a padrão, os avisos pequenos ficam no canto do botão.
- Histórico: sessões de hoje não aparecem mais como "Ontem" à noite.
- Letreiro com fita neon: as letras ficam legíveis nos estilos Cyberpunk e Fliperama.
- O teste do aplicativo montado confere a ponte da extensão do Chrome também com a pasta normal do aplicativo no Windows e mostra o registro do aplicativo quando a ponte falha.

## [v3.0.0] - 2026-12-26

Programa novo. A linha 2.x continua disponível na branch `v2` e nas releases antigas.

### Adicionado
- Escritório 3D que você monta: planta, salas, móveis, pintura de paredes, estilos visuais prontos, cores e logo próprios.
- Prédio com vários andares e regra de quem fica em qual sala (fixado por você, recepção para quem espera resposta, copa e lounge para quem está livre, sala do projeto).
- Agentes reais do Claude Code e do Codex como bonecos no escritório, com a conversa de cada um, filtro e busca.
- Falar com os agentes: instrução com recibo, sempre numa cópia da conversa, com três níveis (só conversar, editar arquivos, rodar comandos) e aprovação por ação no nível de comandos do Claude Code.
- Cotas das IAs na parede do escritório e no painel: Claude Code, Codex, OMP, Antigravity, OpenCode e relatórios locais de outras ferramentas.
- Central local nova, que escuta só neste computador e guarda escritórios e prédio com controle de revisão.
- Extensão do Chrome refeita para a 3.x: painel lateral com atividade dos agentes, cotas, conversa e envio de instrução, e notificações com o painel fechado. Fala direto com a central deste computador, sem programa auxiliar. A release volta a incluir `AIOffice-Chrome-Extension.zip`.
- O aplicativo encontra e usa as ferramentas que a 2.x instalou (Claude Code e Codex em `provider-tools`), sem copiar nem alterar nada.

### Alterado
- O aplicativo de computador foi refeito em volta da central nova. Identificador, nome e arquivos de release são os mesmos da 2.x, então quem tem a 2.4.x instalada recebe esta versão pelo atualizador que já tem.
- Os dados da 3.x ficam numa subpasta própria (`office3`) da pasta de dados do AIOffice. Os arquivos da 2.x ficam intactos.
- Extensão do Chrome: mesma identidade da 2.x, então as preferências ficam ao atualizar. O feed antigo é descartado. Se o Chrome mantiver a parte antiga da extensão no ar depois da troca de arquivos, o painel recarrega a extensão sozinho.
- A central do aplicativo usa a primeira porta livre entre 4850 e 4859, a faixa onde a extensão procura.

### Corrigido
- Notificações da extensão com o painel fechado: o Chrome recusava o ícone em SVG e o aviso não aparecia. O ícone agora é PNG.

### Removido
- Escritório 2D, terminal interativo, linha de comando, acesso por rede e instalação automática das ferramentas dos provedores. Os escritórios 2D não são convertidos.
- Programa auxiliar da extensão do Chrome (`com.iapro.aioffice`): a extensão nova não precisa dele. O instalador do Windows limpa o registro antigo.

## [v2.4.7] - 2026-10-28

### Adicionado
- Cotas individuais de uso no painel lateral Chrome para contas Claude Code e Codex, com janelas de sessão, semana e por modelo, horário da leitura e previsão de renovação.

### Corrigido
- O companion preserva no snapshot somente os campos permitidos das contas e leituras de uso, permitindo que o painel receba os limites sem expor configurações ou credenciais.

## [v2.4.6] - 2026-10-27

### Adicionado
- Tema V2 como cenário padrão do escritório, com recepção, copa, lounge e salas de projeto reorganizados; V1 continua disponível nas configurações. Foram adicionados 17 quadros e pôsteres pixel art derivados dos assets existentes.
- Logos vetoriais de Claude, Codex, OMP e OpenCode nas referências de conta e provedor, incluindo chips, filtros, etiquetas do mapa, cartões, histórico, integrações e ajuda.

### Alterado
- O mapa usa os mesmos assets V2 e preserva lugares, interações e movimento dos agentes. Cores de borda continuam diferenciando contas, e os chips mantêm nomes acessíveis.
- Os SVGs dos provedores são servidos localmente; origens e licença estão documentadas junto aos arquivos.

## [v2.4.4] - 2026-10-15

### Adicionado
- Extensão Manifest V3 para o painel lateral do Chrome, com notificações configuráveis para todos os tipos de atividade e filtros por projeto e tipo.
- Identificação do projeto, provedor, estado e personagem pixel art em cada agente e evento; sessões de terminal ao vivo e envio de instruções para a fila local do agente.
- Companion Native Messaging para Windows: conecta ao Desktop já aberto ou inicia o serviço em segundo plano, com acesso à bandeja e encerramento cooperativo.
- Tutorial de instalação em Configurações, pacote `AIOffice-Chrome-Extension.zip` nas releases e ícones AIOffice nos tamanhos exigidos pelo Chrome.

### Alterado
- O instalador Windows registra o Native Messaging host por usuário. A extensão continua separada do Desktop e exige que o Chrome esteja aberto para entregar notificações.
- A release distribui os pacotes Windows e Linux e o ZIP da extensão; os downloads macOS continuam suspensos até que assinatura Developer ID e notarização sejam verificadas.
- README e documentação descrevem instalação, permissões, filtros, ações, privacidade, limites de reconexão e requisitos da extensão.

## [v2.4.3] - 2026-10-15

### Adicionado
- Gestão opcional dos CLIs oficiais Codex, Claude Code e OMP pelo app desktop: instalação/atualização no perfil privado do AIOffice, progresso e cancelamento, confirmação explícita e abertura do CLI oficial em terminal interativo para autenticação.
- Integração de sessões e mensagens com Google Antigravity por hook local validado; mensagens só ficam disponíveis após atividade recente do hook aceito pelo servidor.
- Nova identidade visual do AIOffice distribuída nas builds: a arte oficial completa aparece no app, nos ícones, nos favicons, na imagem social e no instalador.
- A janela Electron, o setup NSIS e o desinstalador do Windows usam explicitamente o novo ícone AIOffice; os assets são regenerados pela pipeline a partir da arte oficial.

### Alterado
- A instalação de CLIs não altera o `PATH` global nem coleta credenciais. Reiniciar o AIOffice para ativar uma instalação é uma ação explícita; consultas e progresso chegam à interface sem recarregar a página.
- O painel **Ferramentas de IA** organiza status, progresso e ações de cada CLI em uma lista responsiva; a tela de conexão preserva a identidade visual mesmo se a imagem da marca falhar.
- Falhas ocorridas durante a carga inicial do processo Electron agora são registradas em `aioffice.log`, antes da criação da janela principal, com uma mensagem de diagnóstico acionável.
- O workflow agora inicia o aplicativo empacotado em cada runner de Windows, macOS e Linux, mantém a release como rascunho durante os uploads, verifica nomes/tamanhos/SHA-256 dos nove assets e só então publica.
- A validação final consulta a lista de releases para incluir rascunhos; o endpoint REST de busca por tag não retorna releases não publicadas.
- README e documentação explicam downloads por arquitetura, autenticação dos provedores, assinatura dos pacotes e limites de atualização de cada sistema.
- O smoke multiplataforma usa o perfil temporário correto em todos os sistemas e adapta os sinalizadores de sandbox/gráficos do runner; a inicialização normal do app não recebe esses sinalizadores.

## [v2.3.0] - 2026-10-14

### Adicionado
- Instaladores nativos para Windows x64, macOS Intel, macOS Apple silicon e Linux x64: `.exe`, `.dmg`, `.AppImage` e `.deb`.
- Workflow de release com verificação comum e builds em runners nativos. A publicação só acontece após todos os sistemas e a validação do conjunto completo de arquivos.
- Manifestos `latest-mac.yml` e `latest-linux.yml` com hashes SHA-512 e tamanhos para as atualizações nativas.
- Downloads por sistema no README, com links estáveis para a última release publicada e instruções específicas de instalação.
- Integrações de mensagens prontas no desktop instalado: instalação/verificação automática do plugin Claude Code e da extensão OMP, além da descoberta da CLI nativa do Codex para `codex queue`.

### Alterado
- A publicação de uma nova versão usa aliases estáveis separados por plataforma e arquitetura; o README aponta sempre para os assets da última release.
- A barra superior e a Central de trabalho se adaptam a telas estreitas sem criar rolagem horizontal na página; a faixa de indicadores mantém sua própria rolagem.
- O login móvel aceita colar o código de acesso, normaliza letras para maiúsculas e envia automaticamente quando os seis caracteres forem preenchidos.
- A compilação macOS pode ser assinada e notarizada quando os segredos Apple estiverem configurados. Sem eles, os pacotes são unsigned, podem exigir autorização manual do Gatekeeper e não habilitam atualização automática no macOS.
- AppImage Linux recebe manifesto para atualização em background; `.deb` permanece sob gestão do sistema de pacotes. A verificação de atualização do desktop não recarrega a página.
- As CLIs dos provedores continuam independentes: precisam estar instaladas e autenticadas. Não é necessário rodar scripts `npm` no desktop instalado; sessões já abertas podem precisar ser recarregadas ou reabertas. Docker continua usando o auxiliar Codex no host.

## [v2.2.1] - 2026-10-14

### Adicionado
- **Acesso pelo celular com código de uso único:** Quick Tunnel da Cloudflare com ações locais para iniciar/parar, link copiável e QR gerado no navegador. O painel emite um código alfanumérico de seis caracteres, válido por cinco minutos e um login; ele não aparece no link nem no QR. O túnel não inicia automaticamente e `cloudflared` é instalado pelo operador.
- **Gestão de sessões móveis:** o painel local lista navegador/plataforma aproximados, horário de entrada, última atividade e validade; é possível revogar um dispositivo individualmente. Registros são efêmeros, duram até 12 horas e não guardam IP nem User-Agent bruto.
- **Aplicativo desktop Electron:** serviços locais supervisionados, dados em `userData`, migração não destrutiva de configurações legadas e fluxo de atualização estável no Windows. Esta release publica o instalador Windows x64; instaladores macOS/Linux ainda não estão publicados.
- **Orquestrador-Maestro pelo NPM:** instalação e verificação do pacote oficial na inicialização, consulta de versões e atualização iniciada pela pessoa na interface. O Docker prepara a camada central em volume persistente.
- **Pipeline de release desktop:** workflow por tag valida o código e compila o instalador Windows x64, publicando um único asset `AIOffice-Setup.exe`. O SHA-256 do GitHub é validado pelo atualizador. Authenticode é opcional; instalações sem assinatura podem exibir o aviso do SmartScreen.
- Instalação/verificação opcional de `habblaud-mensagens` nas contas Claude Code detectadas, controlada por `HABBLAUD_MENSAGENS`.
- Comando `npm run release` para validar e pré-visualizar as notas antes da publicação explícita.

### Alterado
- O selo e o atualizador acompanham exclusivamente releases de `IAPro-Community/AIOffice`. A atualização gerenciada prepara a tag oficial fora do checkout, preserva dados e runtime, reinicia de forma cooperativa, confirma versão/nonce/PID e tenta rollback em caso de falha.
- Os launchers Windows iniciam o modo normal do servidor gerenciado; o desktop só tenta encerrar processos reconhecidos como AIOffice e respeita sessões interativas ativas.
- README principal reformulado com capturas atuais da interface e uma matriz de downloads que distingue o instalador Windows publicado dos pacotes macOS/Linux ainda indisponíveis. Guias do Habblaud atualizados para o login móvel por código temporário.

### Corrigido
- O handshake do processo Electron agora libera a janela após o health check; falhas de renderer, versão divergente e conflito de porta recebem diagnóstico acionável.
- QR do Quick Tunnel é gerado localmente, sem enviar a URL a um serviço externo. Códigos temporários e sessões são invalidados ao parar o túnel ou reiniciar o servidor.
- **Atividades e linha do tempo do OMP (oh-my-pi):** removida a repetição excessiva de eventos genéricos ("bash", "bash terminou", "read", "read terminou"). As ferramentas do OMP (`bash`, `read`, `write`, `edit`, `glob`, `grep`, `task`, `todo`, `eval`, `web_search`, `ask`) agora são descritas detalhadamente em português com ícones próprios. Chamadas de ferramentas, tokens de entrada/saída, custos e modelo alimentam corretamente as estatísticas e a linha do tempo do agente.
- Registros de sessão e transcripts OMP agora detectam mudanças mesmo quando o sistema de arquivos mantém o mesmo horário de modificação.

### Segurança
- O código de acesso existe em memória somente como hash, não é persistido nem aparece em URL, QR ou logs. Listagem e revogação de sessões aceitam somente acesso local; a lista não armazena IP nem User-Agent bruto.

## [v2.1.0] - 2026-10-13

### Adicionado
- Quatro paletas de interface: Noite, Mata, Âmbar e Alto contraste.
- Doze cenários pixel-art, incluindo Carnaval, Páscoa, Dia dos Namorados, Festa Junina e Independência.
- Temas automáticos por datas comemorativas e quatro faixas de horário local configuráveis; o timelapse acompanha a data e hora reproduzidas.

### Alterado
- A seção **Sobre** acompanha releases oficiais do AIOffice e apresenta instruções sem instalar arquivos automaticamente.

## [v2.0.0] - 2026-10-13

### Adicionado
- **Central de trabalho por projeto:** reúne sessões, agentes, estado das tarefas, sinais observados de build/teste e erros recentes.
- **Fila de atenção:** destaca agentes aguardando e erros recentes, com navegação direta para o agente.
- **Catálogo de integrações:** mostra capacidades e limites reais de Claude Code, Codex, OMP, MCP e adaptadores ainda incompletos.
- **Seis modelos de workflow:** investigação de bug, funcionalidade, revisão de código, testes/correções, release e pesquisa; todos permitem revisar e copiar antes de usar.

### Alterado
- **Incompatível — execução pelo CLI:** `npm start -- "..."` agora prepara a decisão e não inicia um executor. `--maestro-fallback` ativa explicitamente o executor Maestro de demonstração como último recurso. Esse caminho grava artefatos e aprova essas escritas automaticamente.
- Busca, filtro e histórico separam melhor a ferramenta da conta. O estado de conexão do servidor não é apresentado como saúde de cada provedor.
- A interface inclui traduções atualizadas em inglês, espanhol e francês.

### Corrigido
- Atualização do cliente e estados do túnel seguem em background; nenhuma recarga total acontece automaticamente. A pessoa recarrega quando quiser para carregar um bundle recém-atualizado.
- Terminal OMP não apresenta conteúdo de demonstração quando falta um transcript real; responde com erro explícito.
- A chamada do Codex no Windows usa o executável `codex.exe` e argumentos sem montagem de comando shell.
- A bridge MCP só confirma eventos aceitos pelo Habblaud, e o instalador preserva arquivos de configuração inválidos para evitar sobrescrita destrutiva.

### Limites conhecidos
- Claude Desktop Chat/Cowork só reporta atividade por chamadas MCP explícitas. OpenCode, Antigravity, Devin, Freebuf e Gemini CLI ainda não têm integração completa de sessões e mensagens.
- O bundle principal ainda supera 500 kB; dividir os chunks fica para uma versão futura.

## [v1.1.0] - 2026-10-13

### Adicionado
- **Envio de mensagens para sessões do oh-my-pi (OMP).** A ponte global entrega o texto como prompt na sessão ativa e
  só confirma a mensagem depois do ACK do OMP. Instale com `npm --prefix apps/office-web run omp:install`, confira
  com `npm --prefix apps/office-web run omp:status` e remova com `npm --prefix apps/office-web run omp:uninstall`;
  abra uma nova sessão OMP depois de instalar.
- **Leitura completa das conversas OMP.** O terminal e o histórico reconhecem prompts, respostas, raciocínio e chamadas
  e resultados de ferramentas.
- **Identidade OMP nas superfícies do escritório.** Busca, filtro, gaveta, terminal e histórico exibem o provedor
  correto, e as métricas de uso aparecem somente para fontes que fornecem esses dados.

### Alterado
- **Disponibilidade de mensagens baseada na conexão real.** Claude Code e OMP precisam consultar a caixa de entrada;
  Codex precisa do próprio entregador. A interface explica quando a extensão ou a ponte não está conectada.
- **Reconhecimento de salas no Windows.** Variações de maiúsculas, separadores e caminhos equivalentes não criam salas
  duplicadas, sem alterar o caminho original mostrado ao usuário.
- **Cobertura documentada com precisão.** Claude Code, Codex e OMP são as fontes de CLI integradas de ponta a ponta.
  Devin, Antigravity, OpenCode, Freebuf e Gemini CLI ainda não têm integração completa de sessões e mensagens.

### Corrigido
- Mensagens para OMP deixam de ser gravadas apenas no arquivo de conversa, o que não as fazia chegar ao terminal
  interativo. Agora entram pelo fluxo de entrada da sessão e falhas de rede mantêm o ACK pendente para nova tentativa.
- A interface deixa de marcar uma sessão como pronta para receber mensagens antes que o entregador correspondente
  esteja conectado.
- Atividades e chamadas de ferramentas do OMP aparecem corretamente no feed e no terminal, em vez de deixar a
  conversa vazia ou rotular a sessão como Claude Code.

### Segurança
- A ponte OMP comunica-se apenas com o serviço local em `127.0.0.1:4747`; a proteção de acesso local e a configuração
  `HABBLAUD_MENSAGENS` continuam sendo aplicadas pelo servidor.

## [v1.0.0-beta] - 2026-10-13

### Added
- Provider type extended with devin, antigravity, opencode, freebuf (shared/types.ts)
- AgentSource implementations for devin, antigravity, opencode, freebuf
- OMP terminalParser for realtime terminal output
- Statistics weekly/5h window calculation fix in service.ts
- Message routing entries for new providers in registry.ts
- Provider tag display for all 7 providers in UI (provider.ts)
- SKILLS_ROUTER.json updated with provider triggers

### Changed
- ALIAS_TOOLS updated in detect.ts for all new providers
- AgentSource source directories restructured
- Account provider detection logic enhanced
- Fallback short letter generation for all providers
- Provider name and tag rendering consistency

### Fixed
- Statistics weekly percentage display (was showing 16% instead of 80%)
- Provider tag rendering for devin, antigravity, opencode, freebuf
- Message routing for all provider types

### Deprecated
- None

### Removed
- None

### Security
- None

[Não lançado]: https://github.com/IAPro-Community/AIOffice/compare/v2.4.6...HEAD
[v2.4.6]: https://github.com/IAPro-Community/AIOffice/compare/v2.4.4...v2.4.6
[v2.4.4]: https://github.com/IAPro-Community/AIOffice/compare/v2.4.3...v2.4.4
[v2.2.1]: https://github.com/IAPro-Community/AIOffice/releases/tag/v2.2.1
[v2.1.0]: https://github.com/IAPro-Community/AIOffice/releases/tag/v2.1.0
[v2.0.0]: https://github.com/IAPro-Community/AIOffice/releases/tag/v2.0.0
[v1.1.0]: https://github.com/IAPro-Community/AIOffice/releases/tag/v1.1.0
[v1.0.0-beta]: https://github.com/IAPro-Community/AIOffice/releases/tag/v1.0.0-beta
