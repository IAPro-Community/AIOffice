<div align="center">

<img src="site/img/logo.png" width="112" alt="AIOffice">

# AIOffice

**O escritório 3D dos seus agentes de IA.**

Monte, mobilie e pinte o escritório. Claude Code, Codex e companhia viram personagens que andam, sentam e trabalham
na sala do projeto. Você acompanha, conversa e aprova cada ação. Tudo roda no seu computador.

[![Versão](https://img.shields.io/github/v/release/IAPro-Community/AIOffice?label=vers%C3%A3o&color=7cc4ff)](https://github.com/IAPro-Community/AIOffice/releases/latest)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-4ade80)](LICENSE)
[![Windows e Linux](https://img.shields.io/badge/roda%20em-Windows%20%7C%20Linux-f6b73c)](#baixar-e-instalar)
[![Site](https://img.shields.io/badge/site-aioffice.iapro.club-7cc4ff)](https://aioffice.iapro.club)

[**Site**](https://aioffice.iapro.club) · [**Baixar**](#baixar-e-instalar) · [**O que faz**](#o-que-ele-faz) · [**Novidades da 3.0.1**](#novidades-da-301) · [**Para quem desenvolve**](#para-quem-desenvolve)

<img src="site/img/escritorio-vivo.gif" width="860" alt="Escritório 3D à noite com agentes de demonstração andando e trabalhando">

<sub>Gravação da versão 3.0.1. Todas as telas deste README usam agentes e números de demonstração.</sub>

</div>

## Baixar e instalar

| Sistema | Arquivo | Como instalar |
|---|---|---|
| **Windows** | [`AIOffice-Setup.exe`](https://github.com/IAPro-Community/AIOffice/releases/latest/download/AIOffice-Setup.exe) (cerca de 128 MB) | Baixe, abra e siga os passos |
| **Linux (AppImage)** | [`AIOffice-Setup-Linux-x64.AppImage`](https://github.com/IAPro-Community/AIOffice/releases/latest/download/AIOffice-Setup-Linux-x64.AppImage) (cerca de 131 MB) | `chmod +x AIOffice-Setup-Linux-x64.AppImage` e abra |
| **Linux (DEB)** | [`AIOffice-Setup-Linux-x64.deb`](https://github.com/IAPro-Community/AIOffice/releases/latest/download/AIOffice-Setup-Linux-x64.deb) (cerca de 104 MB) | `sudo apt install ./AIOffice-Setup-Linux-x64.deb` |
| **Extensão do Chrome** (opcional) | [`AIOffice-Chrome-Extension.zip`](https://github.com/IAPro-Community/AIOffice/releases/latest/download/AIOffice-Chrome-Extension.zip) | Extraia, abra `chrome://extensions`, ligue o Modo do desenvolvedor e use "Carregar sem compactação" |

- **Já tem a 2.x?** No Windows e no AppImage a 3.x chega pelo atualizador que você já tem. No DEB da 2.x, baixe o pacote
  novo uma vez; da 3.x em diante ele se atualiza pelo aplicativo. Detalhes em [Quem vem da 2.x](#quem-vem-da-2x).
- **macOS:** ainda sem pacote (depende de assinatura Apple).
- **Sem agente nenhum na máquina?** O escritório abre com agentes de demonstração, marcados como demo.
- Os links apontam sempre para a [versão mais nova](https://github.com/IAPro-Community/AIOffice/releases/latest). A linha anterior (2.x, escritório 2D)
  está preservada na branch [`v2`](https://github.com/IAPro-Community/AIOffice/tree/v2).

## O que ele faz

### Um escritório do seu jeito

Comece de uma planta pronta ou de um andar vazio. Arraste móveis, divida o andar em salas, pinte cada parede e pendure a sua logo.

<p align="center"><img src="site/img/montar-moveis.webp" width="860" alt="Modo Montar com o catálogo de móveis ao lado do escritório 3D"></p>

| Plantas prontas | Paredes e piso | Logo e letreiro |
|:---:|:---:|:---:|
| <img src="site/img/montar-planta.webp" alt="Aba Planta"> | <img src="site/img/montar-paredes.webp" alt="Aba Paredes e piso"> | <img src="site/img/montar-logo.webp" alt="Aba Logo e letreiro"> |
| Home office, Estúdio, Salão aberto, Andar completo, Térreo com recepção ou Vazio | Tijolo, ripado, concreto, azulejo, cores, rejunte e fita de LED | Sua imagem ou um letreiro em neon, relevo, placa ou adesivo |

### Seis estilos com um clique

O estilo troca paredes, piso, luz e as cores dos móveis. A arrumação fica igual.

| Loft industrial | Cyberpunk | Minimalista |
|:---:|:---:|:---:|
| <img src="site/img/estilo-loft-industrial.webp" alt="Estilo Loft industrial"> | <img src="site/img/estilo-cyberpunk.webp" alt="Estilo Cyberpunk"> | <img src="site/img/estilo-minimalista.webp" alt="Estilo Minimalista"> |
| **Home office** | **Tropical** | **Fliperama 90** |
| <img src="site/img/estilo-home-office.webp" alt="Estilo Home office"> | <img src="site/img/estilo-tropical.webp" alt="Estilo Tropical"> | <img src="site/img/estilo-fliperama-90.webp" alt="Estilo Fliperama 90"> |

### O escritório acompanha o relógio e o calendário

Dia, fim de tarde e noite pela hora do aparelho, e 12 cenários (Original, Jardim, Pôr do sol, Aurora, Natal, Halloween,
Ano-Novo, Carnaval, Páscoa, Dia dos Namorados, Festa Junina e Independência) que entram sozinhos nas datas ou ficam fixos.

| Natal | Halloween | Festa Junina | Ano-Novo |
|:---:|:---:|:---:|:---:|
| <img src="site/img/cenario-natal.webp" alt="Cenário de Natal"> | <img src="site/img/cenario-halloween.webp" alt="Cenário de Halloween"> | <img src="site/img/cenario-festa-junina.webp" alt="Cenário de Festa Junina"> | <img src="site/img/cenario-ano-novo.webp" alt="Cenário de Ano-Novo"> |
| **Jardim** | **Pôr do sol** | **Aurora** | **Carnaval** |
| <img src="site/img/cenario-jardim.webp" alt="Cenário Jardim"> | <img src="site/img/cenario-por-do-sol.webp" alt="Cenário Pôr do sol"> | <img src="site/img/cenario-aurora.webp" alt="Cenário Aurora"> | <img src="site/img/cenario-carnaval.webp" alt="Cenário de Carnaval"> |

### Os agentes de verdade, dentro da cena

O AIOffice lê as sessões que já existem no seu computador (Claude Code, Codex, OMP e Antigravity) e mostra cada uma
como um personagem, na sala do projeto em que ela trabalha. Clique no personagem e a conversa abre.

<p align="center"><img src="site/img/agente-conversa.webp" width="860" alt="Painel de um agente com a conversa, as ferramentas usadas e um pedido de aprovação"></p>

- **A conversa inteira:** o que você pediu, o que o agente disse, cada arquivo alterado e cada teste rodado.
- **Instrução com recibo:** envie agora ou deixe na fila para o próximo turno.
- **Três níveis de permissão** no Claude Code: só conversar, editar arquivos, rodar comandos. O padrão é sempre o mais contido.
- **Aprovação por ação:** o agente pede, a tela mostra o comando inteiro e nada roda sem o seu clique.
- **Limite de hoje:** ordem direta funciona com Claude Code e Codex (no Codex, só conversa). Os demais aparecem para acompanhar.

| Todo mundo numa lista só | Personagens com vida própria |
|:---:|:---:|
| <img src="site/img/agentes.webp" alt="Lista de agentes agrupada por projeto"> | <img src="site/img/personagem.webp" alt="Ficha de um personagem"> |
| Por projeto, com busca, filtros, várias contas e subagentes | Nome, aparência, personalidade, amizades, rivalidades e carteira de moedas de brincadeira |

Quem está livre vai para a copa ou o lounge, joga pingue-pongue, videogame e jokenpô, com plateia.

| Sala do projeto | Lounge | Reunião |
|:---:|:---:|:---:|
| <img src="site/img/sala-projeto.webp" alt="Sala de projeto vista de perto"> | <img src="site/img/sala-lounge.webp" alt="Lounge"> | <img src="site/img/sala-reuniao.webp" alt="Sala de reunião"> |

### Uma sala de controle

| Fila de atenção | Cotas das IAs |
|:---:|:---:|
| <img src="site/img/central.webp" alt="Central de trabalho com a fila de atenção"> | <img src="site/img/cotas.webp" alt="Painel Cotas das IAs"> |
| Quem espera a sua resposta aparece na fila e vai para a recepção. "Ir ao próximo" leva ao mais urgente | Quanto resta da sessão e da semana de cada conta, no painel e nos tubos da parede |
| **Atividade ao vivo** | **Prédio com andares** |
| <img src="site/img/atividade.webp" alt="Faixa de atividade"> | <img src="site/img/predio.webp" alt="Cartão Prédio"> |
| O que os agentes fizeram, filtrado por atenção, trabalho e concluídos | Vários andares, salas por projeto e regras de quem fica onde. Projeto novo ganha sala sozinho, se você quiser |

### No celular e no navegador

| Página do celular | Extensão do Chrome |
|:---:|:---:|
| <img src="site/img/celular-agentes.webp" width="200" alt="Página do celular com a lista de agentes"> <img src="site/img/celular-conversa.webp" width="200" alt="Página do celular com a conversa de um agente"> | <img src="site/img/extensao-painel.webp" width="200" alt="Painel lateral da extensão"> <img src="site/img/extensao-conversa.webp" width="200" alt="Conversa dentro da extensão"> |
| Acompanhe, mande instrução de conversa e responda pedidos de aprovação. Pareado por código de 8 dígitos, com três níveis de permissão. Vem desligado e cada aprovação só vale depois de confirmada no computador | Painel lateral com a atividade, as cotas e a conversa de cada agente, mais notificações com o painel fechado. Só fala com o AIOffice deste computador |

<sub>O acesso pelo celular foi conferido com túnel de teste neste projeto; ainda não com celular e túnel de verdade. As telas da extensão foram capturadas com dados de teste.</sub>

### E mais

| | |
|---|---|
| **Terminal dentro do escritório** | O Claude Code em abas, com cores, na pasta que você escolher. "Abrir no terminal" traz a conversa de um agente para a tela. Vem desligado |
| **Histórico, Meu dia e Replay** | Sete dias de histórico e o replay do dia dentro da cena, em 60×, 180× ou 600×, com pausa e volta ao vivo num clique |
| **Linha de comando** | `aioffice status`, `agents`, `quotas`, `send`, `maestro` e `integrations`, com saída em JSON para scripts |
| **Ferramentas pelo aplicativo** | Instalar e atualizar Codex CLI, Claude Code e oh-my-pi em Configurações > Ferramentas. Pergunta antes, baixa da fonte oficial e confere |
| **Integrações ligadas sozinhas** | Ao abrir, o aplicativo liga os plugins do Claude Code, os ganchos do Codex e do Antigravity e a ponte do OMP das ferramentas presentes. Dá para remover em Configurações > Ferramentas > Integrações |
| **Atualização pelo aplicativo** | Windows, AppImage e DEB, com conferência de tamanho e SHA-256. Nada instala sem você confirmar |
| **Sons e configurações** | Sons do escritório gerados no programa (vêm desligados) e tudo num lugar só: Geral, Cena, Extensão, Ferramentas e Sobre |

### Seu computador, suas regras

- **Só em `127.0.0.1`:** a central escuta apenas no seu computador. O acesso pelo celular passa por uma entrada separada,
  com pareamento próprio, e nunca abre a central para a rede.
- **Conversas só na memória:** o texto das sessões passa por um filtro que esconde chaves e senhas antes de ir para a
  tela, e a central não grava as conversas em disco.
- **Nada aprovado sozinho:** nenhuma opção pula permissões. Sem resposta em 15 minutos, o pedido é negado.
- **O que sai da máquina:** as consultas de cota descritas em [Cotas das IAs](#cotas-das-ias), a conferência de versão
  nova do aplicativo e do Orquestrador-Maestro, e o endereço do celular quando você manda abrir.

## Novidades da 3.0.1

Primeira versão da linha 3.x para quem está na 2.4.7: a atualização sai de dentro do aplicativo e mantém os dados.

- **Terminal** do Claude Code dentro do escritório, em abas.
- **Acesso pelo celular**, com pareamento por código e aprovação confirmada no computador.
- **Linha de comando** `aioffice`.
- **Replay do dia**, histórico de sete dias e Meu dia.
- **Sala automática** para projeto novo.
- **Instalar e atualizar** Codex CLI, Claude Code e oh-my-pi pelo aplicativo.
- **Integrações** com as ferramentas ligadas sozinhas, incluindo o Codex.
- **Mensagem direto para a sessão original** e pedidos de permissão dela na tela ("Permitir uma vez", "Recusar", "Devolver ao terminal").
- **Cotas por conta**, com os agentes que usam cada uma, e várias contas ao mesmo tempo.
- **12 cenários de época**, sons e personagens com personalidade, carteira e jogos.
- **Cena mais real:** sentar em cima do móvel, pingue-pongue e videogame a dois, lavar as mãos, plateia nas partidas.
- **DEB atualiza pelo aplicativo** e bloco "Sobre" com a situação da atualização.

Lista completa: [CHANGELOG.md](CHANGELOG.md) e [notas da versão](https://github.com/IAPro-Community/AIOffice/releases/latest).

## Situação de cada parte

| Parte | Situação |
|---|---|
| Escritório 3D: planta, salas, móveis, paredes, estilos visuais, logo | pronto |
| Prédio com andares e regra de quem fica em qual sala | pronto |
| Agentes reais do Claude Code e do Codex aparecendo como bonecos, com a conversa de cada um | pronto |
| Sessões de OMP e Antigravity, subagentes e eventos do GitHub na cena | pronto (só observar) |
| Falar com os agentes (instrução com recibo, níveis de permissão, aprovação por ação) | pronto para Claude Code; Codex só conversa |
| Cotas das IAs na parede e no painel | pronto |
| Aplicativo de computador com atualização | pronto (Windows e Linux; macOS depende de assinatura Apple) |
| Extensão do Chrome: painel lateral, notificações, cotas e conversa | pronta; quem tinha a da 2.x mantém as preferências |
| Terminal do Claude Code dentro do escritório (abas, cores, continuar uma conversa aberta em outro lugar) | pronto; vem desligado, liga no menu Recursos |
| Acompanhar e comandar pelo celular (endereço temporário, código de pareamento, três níveis de permissão) | pronto; vem desligado e só abre endereço na internet quando você pede. Falta teste com celular de verdade |
| Linha de comando (`aioffice status`, `agents`, `quotas`, `send`, `maestro`, `integrations`) | pronta |
| Instalar e atualizar Codex CLI, Claude Code e oh-my-pi pelo aplicativo | pronto (Configurações > Ferramentas) |
| Cenários de época (12, por data e horário ou fixos) e sons do escritório | pronto. Os sons vêm desligados |
| Personagens: nome e aparência de cada agente, personalidade, carteira de moedas de brincadeira e jogos entre quem está livre | pronto |
| Operação do dia: fila de atenção, faixa de atividade, ajuda rápida, busca e filtros na lista de agentes, modelos de fluxo | pronto. Avisos do sistema vêm desligados |
| Ordem direta a agentes do OpenBot, Hermes, Muse e demais | ainda não (hoje só observar) |
| Bonecos novos em pixel art (HD-2D) | piloto encomendado; hoje os bonecos usam o gerador herdado da 2.x |

### Quem vem da 2.x

A 3.x é um programa novo que chega pelo atualizador que você já tem.

| Da 2.x | Na 3.x |
|---|---|
| Aplicativo instalado | recebe a 3.x pelo atualizador (Windows e AppImage). No DEB da 2.x, baixar o pacote novo uma vez; da 3.x em diante ele se atualiza pelo aplicativo |
| Extensão do Chrome | continua, refeita para a 3.x; preferências mantidas ([como atualizar](apps/chrome-extension/README.md)) |
| Ferramentas instaladas pela 2.x (Claude Code, Codex) | a 3.x encontra e usa as que já estão na pasta de dados, sem copiar nem alterar |
| Arquivos e configurações da 2.x | ficam intactos; a 3.x grava só na subpasta `office3` |
| Nomes de sessões, apelidos de projetos, personagens, ordem das salas e carteiras | a 3.x traz na primeira abertura, uma vez, sem alterar nada da 2.x |
| Escritórios 2D | não são convertidos (o escritório agora é 3D e se monta de novo) |
| Terminal interativo | volta dentro do escritório, só para o Claude Code. Vem desligado (menu Recursos) |
| Acesso por rede | entra o acesso pelo celular: página própria, pareada por código, sem abrir a central para a rede. Vem desligado |
| Linha de comando | a da 2.x era a do Maestro e não volta. A 3.x tem a sua: `aioffice status`, `agents`, `quotas`, `send`, `maestro` e `integrations` |
| Instalação automática das ferramentas (Claude Code, Codex, oh-my-pi) | voltou: Configurações > Ferramentas, sempre perguntando antes |

# Para quem desenvolve

## Rodar a partir do código

Precisa de Node 22.6 ou mais novo.

```bash
npm install
npm run dev        # central em http://127.0.0.1:4850 e tela em http://127.0.0.1:4851
```

- Só a tela, sem central: `npm run dev:office`. A tela grava no navegador e mostra agentes de demonstração (marcados como demo).
- Tudo numa porta só: `npm run build` e depois `npm run start`. A central serve a tela pronta em `http://127.0.0.1:4850`.
- Conferir: `npm run verify` (tipos, testes e montagem).
- Dados da central: pasta `.data` na raiz (mude com `AIOFFICE_V3_DATA`). Fica fora do git.
- Na primeira vez que a tela encontra a central, os andares que estavam só no navegador são copiados para ela (uma vez; nada é apagado do navegador).

## Aplicativo de computador (`apps/desktop`)

Uma janela que liga a central num processo auxiliar e abre a tela. Não precisa de Node instalado.

```bash
npm run desktop:dev            # abre o aplicativo a partir do código
npm run desktop:build          # monta o aplicativo sem instalador (dist/installers)
npm run desktop:package:linux  # AppImage e DEB
npm run desktop:package:win    # instalador do Windows
npm run desktop:verify         # tudo acima conferido: tipos, testes, montagem e testes do aplicativo
node scripts/desktop-smoke.mjs linux   # abre o aplicativo montado numa pasta temporária e confere que o escritório abriu
```

- A central do aplicativo usa a porta 4850; se estiver ocupada (por exemplo pela central de desenvolvimento), usa a próxima
  livre até a 4859, que é a faixa onde a extensão do Chrome procura. Só fora dela se todas estiverem ocupadas.
- Ferramentas que a 2.x instalou em `provider-tools` (Claude Code, Codex) são encontradas e usadas de onde estão, só leitura.
- Dados: subpasta `office3` da pasta de dados do AIOffice (`~/.config/AIOffice` no Linux, `%APPDATA%\AIOffice` no Windows).
  O diagnóstico fica em `aioffice.log` na mesma pasta. Menu Ajuda abre as duas.
- A janela só navega dentro da central local, não abre outras janelas, recusa pedidos de câmera, microfone e afins,
  e só carrega o que vem da própria central.
- Menu **Recursos**: liga e desliga o terminal e a entrada de aparelhos (celular). Os dois vêm desligados; a escolha
  fica em `settings.json` na pasta de dados e a central reinicia sozinha ao mudar. Se `AIOFFICE_V3_PTY` ou
  `AIOFFICE_V3_REMOTE_PORT` vierem do ambiente, vale o ambiente e o menu avisa.

### Linha de comando

O mesmo programa responde no terminal quando recebe um comando, sem abrir janela. Fala só com a central deste computador
(procura entre as portas 4850 e 4859, ou na de `AIOFFICE_V3_PORT`), então o aplicativo precisa estar aberto.

```bash
aioffice status                      # central ligada? quantos agentes, o que está ligado
aioffice agents                      # agentes e o que cada um faz agora
aioffice quotas                      # quanto resta das cotas das IAs
aioffice send <agente> <texto>       # instrução de conversa; espera e mostra a resposta
aioffice send <agente> <texto> --no-wait
aioffice maestro                     # o Orquestrador-Maestro está instalado? qual versão
aioffice maestro check               # confere a versão mais nova no NPM, sem instalar nada
aioffice maestro install --yes       # instala (update --yes atualiza)
aioffice integrations                # plugins e pontes das IAs: o que está ligado
aioffice integrations install <nome> --yes   # liga (remove <nome> --yes desliga)
aioffice <comando> --json            # resposta em JSON, para scripts
npm run cli -- status                # o mesmo, a partir do código
```

`<agente>` é o nome, o começo do nome ou o código da lista. A instrução vai no nível "só conversar": o agente lê os
arquivos do projeto e não altera nada. O que muda o computador (`maestro install`, `maestro update`,
`integrations install`, `integrations remove`) só roda com `--yes`. Saída: `0` deu certo, `1` não deu, `2` pedido mal escrito, `3` central desligada.
No Windows, um programa de janela não escreve no console: use `AIOffice.exe status | more` (não conferido em Windows).

### Atualização

O aplicativo 3.x usa o mesmo identificador, o mesmo nome e os mesmos arquivos de release da 2.x. Por isso quem tem a 2.4.x
instalada recebe a 3.x pelo atualizador que já tem, sem reinstalar nada à mão.

| Instalação | Como atualiza |
|---|---|
| Windows | Baixa o `AIOffice-Setup.exe` da release oficial, confere tamanho e SHA-256 e abre o instalador |
| Linux AppImage | Atualização embutida, pelo `latest-linux.yml` da release |
| Linux DEB instalado pelo sistema | Baixa o `AIOffice-Setup-Linux-x64.deb` da release oficial, confere tamanho e SHA-256 e pede ao sistema para instalar (janela de senha de administrador) |
| Linux DEB extraído numa pasta sua | Baixa e confere o mesmo DEB, troca a pasta do aplicativo pela versão nova e guarda a anterior ao lado, em `<pasta>.anterior` |
| Outras instalações no Linux | Manual: aviso com o link da página de releases |
| macOS | Desligada enquanto não houver assinatura Apple |

Nada é baixado nem instalado sem a pessoa confirmar. `AIOFFICE_DISABLE_UPDATES=1` desliga a consulta.

Na tela, o botão com o número da versão na barra de cima abre o bloco "Sobre": versão do aplicativo e da central, situação da
atualização, "Verificar agora" e como esta cópia se atualiza. Quando há versão nova, o próprio botão avisa ("Nova versão
3.0.1") e o bloco passa a oferecer "Baixar" e depois "Instalar". O menu Ajuda do aplicativo continua valendo. Aberto pelo
navegador, o bloco mostra só a versão: quem atualiza é o aplicativo.

Publicar uma versão: `npm run release` mostra o que sairia; `npm run release -- --publish` envia a tag `v<versão>` e a
automação monta, confere e publica os instaladores. Só o Fernando autoriza. Uma release de manutenção da 2.x, feita a partir
da branch `v2`, não pode ser marcada como "latest": isso esconderia a 3.x de quem está atualizando.

## Extensão do Chrome (`apps/chrome-extension`)

Painel lateral com a atividade dos agentes, as cotas, a conversa de cada um e um campo de instrução, mais notificações
com o painel fechado. Só fala com o AIOffice deste computador.

- Instalar: baixar [`AIOffice-Chrome-Extension.zip`](https://github.com/IAPro-Community/AIOffice/releases/latest/download/AIOffice-Chrome-Extension.zip),
  extrair, abrir `chrome://extensions`, ligar o Modo do desenvolvedor e usar "Carregar sem compactação".
- Quem tem a extensão da 2.x: extrair por cima da mesma pasta, sem remover a antiga. As preferências ficam.
- Do código: `npm --workspace @aioffice3/chrome-extension test` e `... run package`.

Passo a passo, permissões e o que foi conferido: [`apps/chrome-extension/README.md`](apps/chrome-extension/README.md).

## Central (`apps/hub`)

Escuta só em `127.0.0.1`. Guarda os andares e o prédio em arquivos, lê as sessões do Claude Code e do Codex
desta máquina (só leitura) e mostra cada uma como um agente. Para fora da máquina ela só faz as consultas de cota
descritas em "Cotas das IAs" e a conferência de versão do Orquestrador-Maestro no NPM (ao abrir e a cada seis horas, sem
instalar nada). Quem consulta a release oficial para saber se há versão nova é o aplicativo.

| Variável | Padrão | Para quê |
|---|---|---|
| `AIOFFICE_V3_PORT` | `4850` | Porta da central |
| `AIOFFICE_V3_DATA` | `.data` na raiz (no aplicativo instalado: `office3` na pasta de dados do AIOffice) | Pasta dos andares e do prédio |
| `AIOFFICE_V3_DEMO` | `auto` | `auto`: agentes de demonstração só quando não há nenhum real. `1`: sempre. `0`: nunca |
| `AIOFFICE_V3_MAX_AGENTS` | `12` | Quantos agentes reais aparecem (os mais recentes) |
| `AIOFFICE_V3_RECENT_HOURS` | `6` | Sessão parada há mais tempo que isso não aparece |
| `AIOFFICE_V3_CLAUDE_DIR` | `~/.claude/projects` | Sessões do Claude Code. `off` desliga |
| `AIOFFICE_V3_CODEX_DIR` | `~/.codex/sessions` | Sessões do Codex. `off` desliga |
| `AIOFFICE_V3_CLAUDE_JSON` | `~/.claude.json` | De onde sai a cota do Claude Code (cache de uso). `off` desliga |
| `AIOFFICE_V3_QUOTA_LIVE` | `~/.habblaud/usage` | Números de cota ao vivo gravados por um AIOffice 2.x instalado, quando existem. `off` desliga |
| `AIOFFICE_V3_AGY` | `~/.local/bin/agy` | Executável do Antigravity. `off` desliga a consulta |
| `AIOFFICE_V3_OPENBOT` | `~/.config/OpenBot` | Perfis registrados do Claude e Codex. `off` desliga |
| `AIOFFICE_V3_OMP_DB` | `~/.omp/agent/agent.db` | Histórico de uso OMP. `off` desliga |
| `AIOFFICE_V3_OPENCODE_DB` | `~/.local/share/opencode/opencode.db` | Consumo agregado do OpenCode. `off` desliga |
| `AIOFFICE_V3_GO_KEY_FILE` | desativado | Caminho do arquivo protegido com a chave do OpenCode Go, fora do projeto |
| `AIOFFICE_V3_QUOTA_DIR` | `quotas` na pasta de dados | Relatórios JSON locais. `off` desliga |
| `AIOFFICE_V3_STATIC` | ligado | `0` para não servir a tela pronta de `apps/office/dist` |
| `AIOFFICE_V3_TALK` | ligado | `off` desliga a entrega de instruções a agentes reais |
| `AIOFFICE_V3_CLAUDE_BIN` | procura no `PATH` | Caminho do programa `claude` usado para entregar instruções. `off` desliga só o Claude Code |
| `AIOFFICE_V3_TALK_MODEL` | o da conta | Modelo dos turnos do Claude Code abertos pela central (ex.: `sonnet`, `haiku`) |
| `AIOFFICE_V3_CODEX_BIN` | procura no `PATH` | Caminho do programa `codex` usado para entregar instruções. `off` desliga só o Codex |
| `AIOFFICE_V3_CODEX_MODEL` | o da conta | Modelo dos turnos do Codex abertos pela central |
| `AIOFFICE_V3_TOOL_DIRS` | vazio (o aplicativo preenche com as ferramentas da 2.x) | Pastas extras onde procurar `claude` e `codex`, separadas como o `PATH` |
| `AIOFFICE_V3_EXTENSION_ORIGINS` | a extensão oficial | Extensões do Chrome aceitas, separadas por vírgula. `off` não aceita nenhuma |
| `AIOFFICE_V3_OPENBOT_CLI` | desligado | Caminho da linha de comando do OpenBot, para ordem direta a um agente dele. Em teste |
| `AIOFFICE_V3_PTY` | desligado | `1` liga o terminal do Claude Code dentro do escritório. Precisa do módulo `node-pty` e do `claude` instalado |
| `AIOFFICE_V3_REMOTE_PORT` | desligado | `auto` (ou um número de porta) liga a entrada de aparelhos: uma segunda porta, só em `127.0.0.1`, que serve a página do celular. Sozinha não abre acesso externo |
| `AIOFFICE_V3_CLOUDFLARED_BIN` | procura no `PATH` | Caminho do `cloudflared`, usado só quando você manda abrir o endereço para o celular |

Limites de hoje, de propósito:

- Instrução a agente real: sessões do Claude Code e do Codex, sempre por uma cópia da conversa (ver "Falar com os agentes").
  Os outros provedores continuam só para observar; o pedido volta recusado, com o motivo.
  Agentes de demonstração simulam a entrega e dizem que é simulação.
- O texto das sessões passa por um filtro que esconde chaves e senhas antes de ir para a tela, e fica só na memória
  (até 1.500 eventos por agente). Nada das sessões é gravado em disco pela central.
- Pedido de permissão do Claude Code não aparece no arquivo da sessão, então a central não sabe quando ele espera um "sim".
- Recibos de comando ficam só na memória e somem quando a central reinicia.

## Pastas e donos

| Pasta | O que é | Dono |
|---|---|---|
| `packages/protocol` | Formatos combinados: agentes, linha do tempo, comandos, API da central | Arquiteto |
| `apps/hub` | Central local: grava escritórios, lê agentes reais, recibos de comando | Agentes (primeira versão feita pelo Arquiteto) |
| `apps/office/src/editor` | Editor 3D: cena, catálogo, estilos, pintura, logo, bonecos | 3D |
| `apps/office/src/app` | Casca: conversa com a central, gravação, prédio (andares, quem fica onde), costuras | Arquiteto |
| `apps/office/src/agents` | Painel de agentes: lista, sessão, instrução com recibo | Arquiteto |
| `apps/office` (resto) | `index.html`, `main.ts`, `package.json`, `vite.config.ts` | Arquiteto |
| `apps/desktop` | Aplicativo de computador: liga a central, abre a tela, atualiza | Arquiteto |
| `packages/pixel-art` | Gerador de bonecos em pixel art, marca e quadros herdados da linha 2.x (MIT) | Arquiteto |
| `site` | Página do projeto ([aioffice.iapro.club](https://aioffice.iapro.club)) e as imagens deste README | Arquiteto |

Cada um mexe só na sua pasta. Mudança de contrato (`packages/protocol`,
`apps/office/src/app/contracts.ts`) passa pelo Arquiteto.

## Como as partes conversam

```
 tela (janela do aplicativo ou navegador)        central (127.0.0.1:4850)
+-------------------------------+               +---------------------------+
| editor 3D   <-- costura -->   |   /api/...    | escritórios (JSON+revisão)|
| casca  (grava, busca agentes) | <-----------> | agentes, linha do tempo   |
| painel de agentes             |               | comandos com recibo       |
+-------------------------------+               +------------+--------------+
                                                             | só leitura
                                                 sessões do Claude Code, Codex...
```

## Falar com os agentes

Clicar num boneco (ou no nome dele) abre a conversa, já com o cursor na caixa de instrução (no computador).
Vale para sessões do Claude Code e do Codex, com a central ligada e o programa de cada um instalado.

```
 você escreve --> central --> claude -p --resume <sessão> [--fork-session]   (um processo por turno)
                     |        codex exec <fork|resume> <sessão>
                     | recibo             +--> grava a resposta no arquivo da conversa (é o programa do provedor que grava)
                     v                                   |
                   tela  <------ leitura de sempre ------+

 nível "rodar comandos" (só Claude Code):
 agente quer agir --> central segura --> cartão na tela --> você aprova ou recusa --> central responde ao agente
                                            (sem resposta em 15 min: negado)
```

- A central nunca escreve numa sessão que não abriu. A primeira instrução a um agente abre uma **cópia** da conversa dele
  (mesma memória, mesma pasta); as seguintes continuam nessa cópia. O agente original segue o trabalho e não vê a instrução.
  A cópia aparece na lista como `Conversa: <nome>` e o painel vai para ela sozinho.
  A cópia usa o mesmo boneco do agente original.
- Níveis por instrução, escolhidos na tela. O padrão é sempre o mais contido.

  | Nível | Claude Code | Codex |
  | --- | --- | --- |
  | **Só conversar** | Lê arquivos do projeto, não altera nada | Área isolada só de leitura; lê arquivos com comandos de leitura |
  | **Editar arquivos** | Cria e edita só dentro da pasta do projeto, sem terminal | Não existe (no Codex este nível rodaria comandos sem pedir aprovação) |
  | **Rodar comandos** | Terminal e arquivos; cada ação que muda algo espera a sua decisão na tela | Não existe (o Codex não tem como pedir aprovação neste modo) |

- Rodar comandos (Claude Code): o agente pede, a central segura o pedido e a tela mostra um cartão com o comando ou o arquivo
  por inteiro. Aprovar vale só para aquela ação: a decisão vai presa ao pedido e ao conteúdo exato dele, e a central recusa se
  não for o mesmo. Sem resposta em 15 minutos, a central nega. Leitura dentro da pasta do projeto (ex.: `ls`) passa sem pedir.
  Segredos no texto do pedido são ocultados e textos longos são cortados; a tela avisa nos dois casos.
- Fixo em todos os níveis: sem conectores, sem abrir páginas, nada aprovado sozinho, nenhuma opção que pule permissões.
  Fora do nível de comandos, o que pediria aprovação é negado e o recibo conta quantas ações ficaram de fora.
  O texto vai pela entrada padrão, nunca pela linha de comando.
- Um turno por vez em cada conversa, no máximo dois ao mesmo tempo no total. O resto espera na fila (vence em 60 minutos).
  Antes de existir a cópia, a central espera o agente original parar. Um turno é encerrado depois de 30 minutos.
  A central verifica a fila mesmo com a aba fechada. Reiniciar a central descarta a fila e os recibos.
  Se a cópia desaparecer, a central cancela as mensagens que aguardavam nela. Confira o destino antes de reenviar.
- O histórico registra a tentativa de edição e só indica arquivo alterado quando chega o resultado correspondente com sucesso.
- "Interromper" só existe na conversa aberta pela central e encerra só o turno dela. O que estava na fila continua.
  Também aparece enquanto um pedido de aprovação está aberto.
- Painel: pedidos prontos (preenchem a caixa, você confere antes de enviar), filtro da conversa (tudo, conversa, ferramentas)
  e busca. O balão em cima do boneco acompanha o envio.
- A central guarda apenas quais conversas ela abriu (`talks.json` na pasta de dados: identificadores, sem texto e sem pasta).
- Código: `apps/hub/src/talk.ts` (chamadas do Claude Code e do Codex), `apps/hub/src/deliver.ts` (cópia, fila, recibos,
  pedidos de aprovação), `apps/office/src/agents/panel.ts` (caixa de instrução e cartão de aprovação).

Limites conhecidos:

- Sessão de agente do OpenBot: quem responde é uma cópia rodando no Claude Code puro, sem as ferramentas do OpenBot.
  O agente vivo do OpenBot não recebe a ordem. Isso pede um adaptador próprio do OpenBot.
- Cada instrução relê a conversa inteira: em conversa longa, gasta cota na mesma proporção.
- Codex: só conversa. Ele não tem aprovação por ação, por isso editar e rodar comandos ficaram de fora. Mesmo só
  conversando, ele consegue ler arquivos fora da pasta do projeto, e a tela avisa.
- Pedido de aprovação vive na memória da central: reiniciar a central nega o que estava aberto.
- Antigravity, OpenCode, OMP e os demais: só observar.
- Com a integração da ferramenta ligada, o painel também manda mensagem direto para a sessão original (com recibo, sem
  reenvio automático) e mostra os pedidos de permissão dela, com "Permitir uma vez", "Recusar" e "Devolver ao terminal".

- O editor não fala com a central. Ele recebe o documento, avisa quando muda e recebe a lista de agentes.
  Contrato: `apps/office/src/app/contracts.ts`.
- A central guarda o documento do escritório sem interpretar o conteúdo. Contrato: `packages/protocol/src/api.ts`.
- Agentes, eventos, comandos e recibos: `packages/protocol/src/agents.ts`.

## Cenário, sons e personagens

Tudo no menu **Mais opções** (☰) da barra de cima.

- **Cenário**: Original, Jardim, Pôr do sol, Aurora, Natal, Halloween, Ano-Novo, Carnaval, Páscoa, Dia dos Namorados,
  Festa Junina e Independência. Em "Automático" troca pelas datas comemorativas e pelo horário (amanhecer, dia, fim de
  tarde, noite), com o relógio do aparelho. Aparece no modo Ver. A escolha fica guardada nesta cópia do programa.
- **Sons**: gerados no próprio programa, sem arquivo de áudio, com volume. Vêm desligados. Com a janela escondida toca
  só o aviso de "precisa de você".
- **Personagens**: lista dos agentes com a ficha de cada um. "Editar" muda nome, pele, cabelo, barba, olhos, roupa,
  sapatos e acessório. O nome e a aparência ficam gravados no prédio (campo `characters`), então valem na cena, na
  lista de agentes e depois de reabrir. Sessão nova do mesmo projeto herda o personagem da anterior.
- **Personalidade e carteira**: cada agente tem traços, bordão, amizades e rivalidades. As moedas são de brincadeira:
  cada pedido terminado paga 5 e o jokenpô entre quem está livre faz elas trocarem de mãos. A carteira fica nesta
  cópia do programa e não vale nada fora dela.
- Código: `apps/office/src/editor/{model,view}/{season,sound}.ts`, `editor/ui/scenepages.ts`, `app/characters*.ts` e
  `apps/office/src/social`.

## Operação do dia

Três botões na barra de cima e duas ferramentas na lista de agentes, para tocar vários agentes sem caçar boneco por boneco.

- **Fila de atenção**: quantos agentes precisam de você, quantos estão trabalhando e quantos terminaram. "Ir ao próximo"
  leva ao primeiro da fila (o mais urgente; entre iguais, quem espera há mais tempo). Os avisos do sistema vêm desligados e só ligam quando você pede.
- **Atividade**: faixa embaixo com o que os agentes fizeram, filtrada por Tudo, Atenção, Trabalho e Concluídos.
- **Ajuda** (`?`): o que cada pose do boneco quer dizer e os atalhos (`/` abre a busca de agentes, `Esc` fecha os cartões).
- **Lista de agentes**: busca por nome, projeto ou ferramenta, filtros por situação e por ferramenta, e setas para mudar a
  ordem dos projetos. A ordem fica guardada nesta cópia do programa.
- **Modelos de fluxo**: textos prontos (investigar bug, nova função, revisão, corrigir teste, preparar release e outros)
  que você pode editar. "Preencher" e "Copiar" nunca enviam a mensagem sozinhos.
- Barra de cima: cada botão tem forma curta para janela média. Se ainda faltar espaço, o nome do escritório encolhe
  primeiro e depois os botões rolam de lado; o menu nunca sai da janela.
- Código: `apps/office/src/app/workspace-*.ts` e `apps/office/src/agents/{list-model,templates}.ts`.

## Prédio

- Um documento do editor é um andar. As salas são áreas com nome dentro do andar (`rooms` no documento).
- O prédio é a ordem dos andares mais as regras de quem fica onde. É da casca e fica em `/api/building`
  (ou no navegador, sem a central).
- Onde cada agente fica: fixado por você > esperando resposta vai para a recepção > livre vai para copa ou lounge >
  sala do projeto dele > sala de projeto livre > uso geral. Agente desligado não aparece.
- A casca manda para o editor só os agentes do andar aberto, cada um com a sala (`roomId`). O editor obedece.

## Cotas das IAs

Quanto resta do plano de cada IA, dentro do escritório: nos tubos e no quadro de cota da parede (peças do editor),
no botão "Cotas" da barra de cima e no painel que abre ao tocar em qualquer um deles.

- A tela pede `/api/quotas` a cada 30 segundos. As setas no painel trocam as leituras na parede, quatro por página.
- Claude Code e Codex usam os registros de uso locais, incluindo os perfis cadastrados no OpenBot. OMP usa seu histórico de limites. As leituras podem representar a mesma assinatura e não são somadas.
- O Antigravity usa a sessão da própria ferramenta para consultar `/usage`. A central só aceita resultados com zero turnos e separa Gemini de Claude + GPT. A ferramenta pode se atualizar automaticamente.
- O OpenCode informa localmente o total de sessões e tokens de todos os provedores. O [OpenCode Go](https://opencode.ai/docs/console/go/#usage) aceita consulta autenticada dos limites de 5 horas, semana e ciclo mensal. A central só consulta o Go se houver arquivo de chave configurado.
- As duas consultas externas rodam em segundo plano, no máximo uma vez a cada cinco minutos por fonte. Uma falha marca a leitura anterior como antiga.
- Outras ferramentas podem fornecer relatórios em arquivos `.json` de até 64 KiB na pasta de cotas. Cada arquivo representa uma conta. Exemplo fictício com horários em milissegundos desde 1970 e percentual **usado**.

```json
{"provider":"hermes","readAt":1800000000000,"windows":[{"kind":"week","usedPercent":35,"resetsAt":1800604800000}]}
```

- Provedores aceitos em `apps/hub/src/quota-local.ts` e períodos em `packages/protocol/src/api.ts`. A leitura precisa estar no passado e a renovação no futuro. Sem relatório, esses provedores não têm consulta automática.
- Da conta só saem os números, o nome do plano e um identificador embaralhado. E-mail e identificador real ficam de fora.
- A tela mostra o que resta: até 25% é "Atenção", até 10% é "Quase no fim", 0 é "Acabou"
  (`QUOTA_LOW_LEFT` e `QUOTA_CRITICAL_LEFT` em `packages/protocol/src/api.ts`, usados pela parede e pelo painel).
- Janela que já renovou some em vez de virar 0%. Leitura com mais de 30 min aparece como antiga, escrita "resta até X%":
  dentro da mesma janela o uso só sobe, então o número velho é o teto.
- Sem nenhuma leitura real, aparecem contas de exemplo marcadas como demo (segue `AIOFFICE_V3_DEMO`).
- Costura com o editor: `setQuotas(contas, agora)` e `onQuotaPick()` em `apps/office/src/app/contracts.ts`.

## Terminal

Um terminal de verdade com o Claude Code, dentro do escritório, em abas. Vem desligado.

- Ligar: menu **Recursos** do aplicativo, ou `AIOFFICE_V3_PTY=1` ao abrir a central.
- Abre o `claude` na pasta que você escolher, com a sua conta. O uso conta na sua cota como em qualquer terminal.
- No painel de um agente do Claude Code, **Abrir no terminal** traz a conversa para a tela: a central encerra o programa
  que está com ela e reabre a mesma conversa aqui. Se não tiver certeza de qual é o programa, não encerra nada.
- Só atende a tela local da central. Não passa pela extensão do Chrome nem pela entrada do celular.
- O que ficou na tela de um terminal encerrado some em 10 minutos. Até 12 terminais abertos.
- Código: `apps/hub/src/pty` (central) e `apps/office/src/terminal` (tela).

## Acesso pelo celular

Uma página pequena para acompanhar os agentes, mandar instrução de conversa e responder pedidos de aprovação pelo celular.
Vem desligado, e ligar a entrada não põe nada na internet.

1. Ligue a entrada de aparelhos (menu **Recursos**, ou `AIOFFICE_V3_REMOTE_PORT=auto`).
2. No escritório, **Celular** > **Abrir o endereço para o celular**. A tela explica o que vai acontecer e pede confirmação.
   O endereço é um Cloudflare Quick Tunnel (precisa do `cloudflared` instalado) e leva só à página do celular.
3. Escolha a permissão do aparelho (só ver; ver e conversar; ver, conversar e aprovar). Sai um código de 8 dígitos,
   que vale 2 minutos e serve para um aparelho só.
4. No celular, abra o endereço (há um QR na tela) e digite o código.

- A tela do escritório, o terminal e os arquivos não passam por esse endereço.
- Aprovar ou negar pelo celular só vale depois de confirmado no computador, em até 1 minuto.
- Instrução pelo celular é sempre no nível "só conversar". Agentes de demonstração e os que só podem ser vistos recusam.
- O endereço muda cada vez que é aberto, e o celular precisa de um código novo. O acesso pareado por um endereço vale só
  enquanto aquele endereço está aberto e não é gravado; fechou, acabou. Remova os aparelhos que não usa mais.
- Fechou o endereço (ou o aplicativo), ele deixa de existir.
- Conferido com túnel e Claude Code de mentira, neste computador. Ainda não testado com celular e túnel de verdade.
- Código: `apps/hub/src/remote.ts`, `tunnel.ts`, `mobile.ts` (central), `apps/office/src/remote` (tela do computador)
  e `apps/office/src/mobile` (página do celular, montada em `apps/office/dist/mobile`).

## Regras do projeto

- A central escuta só em `127.0.0.1`. O acesso pelo celular passa por uma entrada separada, com pareamento e permissões próprias, e nunca abre a central para a rede.
- A tela só oferece o que o adaptador do agente declara em `capabilities`. Nada de botão que finge.
- Texto vindo de agente é dado: vai para a tela como texto puro, nunca como HTML nem como ordem.
- Código TypeScript sem `enum` nem atalhos de construtor; imports com `.ts` no fim. O Node roda os arquivos direto.
- Sem dependência nova sem combinar com o Arquiteto.
- Sem commit, push, release ou deploy sem autorização do Fernando.
