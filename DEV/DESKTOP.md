# Aplicativo de computador — AIOffice 3.x

A versão 2.x deste documento está na branch `v2`.

## Como funciona
```
 bootstrap.cjs --> main.mjs --+--> hub-service.mjs --> apps/hub/dist/server.mjs   (processo auxiliar, só 127.0.0.1)
 (nome, pasta de dados)       +--> janela --> http://127.0.0.1:<porta>/            (tela de apps/office/dist)
                              +--> updater.mjs                                     (atualização)
```
- `paths.mjs`: porta (primeira livre de 4850 a 4859, a faixa onde a extensão do Chrome procura; fora dela só se todas
  estiverem ocupadas; `AIOFFICE_V3_PORT` fixa uma), pasta de dados (`office3` dentro da pasta do aplicativo;
  `AIOFFICE_V3_DATA` troca) e conferência de que a resposta de saúde é mesmo da central.
- `paths.mjs` `legacyToolDirs`: lê `provider-tools/<id>/current/aioffice-provider.json` da 2.x (só leitura, mesmas
  conferências da 2.x: sem atalho simbólico em `current`, id, sistema e arquitetura iguais, programa dentro da pasta)
  e passa as pastas dos programas à central em `AIOFFICE_V3_TOOL_DIRS`. Variável já definida pela pessoa vence.
- `main.mjs`: instância única, log com rodízio (`aioffice.log`, 5 MB), espera a central responder, abre a janela,
  menu (Arquivo, Editar, Exibir, Ajuda), diagnóstico, encerra a central ao sair.
- Janela: sem Node na página, isolada, sem `webview`, sem janelas novas (links de fora abrem no navegador), sem câmera,
  microfone e afins, e com regra de conteúdo que só deixa carregar o que vem da própria central.
- `preload.cjs` expõe `window.aiofficeDesktop`: `getStatus`, `checkForUpdates`, `getUpdateState`, `onUpdateState`.
  Só responde à página da central.
- Pasta de dados do aplicativo: `<dados do sistema>/AIOffice` instalado, `AIOffice-dev` rodando do código. É a mesma pasta
  da 2.x de propósito; a 3.x só grava em `office3` e no log.

## Atualização (`updater.mjs`, `update-policy.mjs`, `github-release-updater.mjs`)
| Instalação | Modo | O que faz |
|---|---|---|
| Windows | `github-installer` | Lê a release "latest", exige tag estável `vX.Y.Z`, baixa `AIOffice-Setup.exe`, confere tamanho e SHA-256 publicados, abre o instalador |
| Linux AppImage | `automatic` | `electron-updater` com `latest-linux.yml` |
| Linux DEB | `manual` | Explica e abre a página de releases |
| macOS sem assinatura, rodando do código, `AIOFFICE_DISABLE_UPDATES=1` | `disabled` | Não consulta |

Primeira consulta 7 s depois de abrir, depois a cada 6 h. Baixar e instalar sempre pedem confirmação.
O que mantém a ponte com a 2.x: `appId`, nome do produto, canal e nomes dos arquivos em `electron-builder.config.cjs`.
Não mudar sem ler `DEV/ADR/ADR-0004-linha-3-na-main.md`.

## Comandos
| Comando | Para quê |
|---|---|
| `npm run desktop:dev` | Monta e abre o aplicativo a partir do código |
| `npm run desktop:test` | Testes do aplicativo (`apps/desktop/test`) |
| `npm run desktop:verify` | Tipos, testes, montagem, testes do aplicativo e sintaxe dos scripts |
| `npm run desktop:build` | Aplicativo sem instalador em `dist/installers/<sistema>-unpacked` |
| `npm run desktop:package:linux` / `:win` / `:mac` | Instaladores |
| `node scripts/desktop-smoke.mjs linux` | Abre o aplicativo montado numa pasta temporária, sem janela, e confere central, ponte, escritório aberto e o módulo do terminal (falha no Linux se ele não subir; nos outros sistemas só avisa) |
| `npm run cli -- status` | Linha de comando a partir do código (`apps/desktop/cli.mjs`) |

Teste automático: `AIOFFICE_DESKTOP_SMOKE=1` com `AIOFFICE_DESKTOP_SMOKE_USERDATA=<pasta>` (obrigatório para não usar a
pasta real). `AIOFFICE_DESKTOP_SMOKE_SCREENSHOT=<arquivo.png>` grava uma imagem da tela, desenhada fora da tela.

## Recursos opcionais e linha de comando
- `settings.mjs` guarda em `settings.json`, na pasta de dados, se o terminal e a entrada de aparelhos estão ligados. Os dois
  vêm desligados. `main.mjs` traduz para `AIOFFICE_V3_PTY=1` e `AIOFFICE_V3_REMOTE_PORT=auto` ao subir a central; variável
  já posta no ambiente vence e o menu **Recursos** mostra o item travado. Mudar reinicia só a central.
- A tela fala com isso pela ponte (`preload.cjs`): `getFeatures`, `setFeature`, `pickFolder`.
- Empacotamento: `node-pty`, `@xterm/headless` e `@xterm/addon-serialize` ficam fora do ASAR (`asarUnpack`), junto com
  `apps/office/dist` (que inclui `dist/mobile`, a página do celular). `npmRebuild: false`: valem os binários que o
  `node-pty` traz prontos. No npm 12 o script de instalação dele precisa estar em `allowScripts` no `package.json` da raiz.
- `bootstrap.cjs` olha os argumentos antes de tudo. Com `status`, `agents`, `quotas`, `send` ou `help`, roda `cli.mjs` e
  sai: não abre janela, não sobe central, não pega a trava de instância única. O Chromium ainda grava arquivos de cache
  na pasta de dados. Argumento desconhecido abre o aplicativo como sempre.

## Publicar
1. Versão no `package.json` da raiz (e nos três pacotes), seção `## [vX.Y.Z]` única no `CHANGELOG.md`.
2. `npm run release` mostra as notas e os bloqueios. `npm run release -- --publish` envia a tag.
3. `.github/workflows/release-desktop.yml` confere, monta Windows e Linux, roda o teste do aplicativo montado, cria rascunho,
   confere nomes, tamanhos e SHA-256 e publica como "latest". Arquivos: `AIOffice-Setup.exe`,
   `AIOffice-Setup-Linux-x64.AppImage`, `AIOffice-Setup-Linux-x64.deb`, `latest-linux.yml` e
   `AIOffice-Chrome-Extension.zip` (montado no trabalho do Linux por `apps/chrome-extension`).
4. Só com autorização do Fernando. macOS fica de fora até haver assinatura e notarização Apple.

## Ainda não conferido
- Instalador do Windows (só se monta no Windows ou na automação do GitHub).
- A atualização de ponta a ponta de uma 2.4.7 instalada para a 3.0.0 (só acontece com a release publicada).
- Menu **Recursos** clicado de verdade (aqui o OpenBot não consegue clicar em janelas); a troca é coberta por teste de
  unidade e a central com o terminal ligado pelo teste do aplicativo montado.
- Terminal no Windows (ConPTY) e no macOS (`spawn-helper`), e a saída da linha de comando no console do Windows.
- O aplicativo montado achando as ferramentas da 2.x numa instalação real (conferido por teste e por leitura da pasta
  desta máquina, não com o aplicativo instalado).
