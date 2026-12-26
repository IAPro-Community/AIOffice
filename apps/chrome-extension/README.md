# Extensão do Chrome — AIOffice 3

Painel lateral do Chrome para acompanhar o AIOffice sem trocar de janela: quem está trabalhando, o que cada agente
acabou de fazer, as cotas das IAs, a conversa de cada um e um campo para mandar instrução. Com o painel fechado,
o Chrome avisa por notificação.

Ela só conversa com o AIOffice aberto **neste computador** (`127.0.0.1`). Nada sai da máquina.

## O que precisa
- Chrome 120 ou mais novo (ou outro navegador da família Chromium com painel lateral).
- AIOffice 3 aberto neste computador.

## Instalar
1. Baixe `AIOffice-Chrome-Extension.zip` da [release mais recente](https://github.com/IAPro-Community/AIOffice/releases/latest/download/AIOffice-Chrome-Extension.zip).
2. Extraia numa pasta que vá ficar no lugar (o Chrome lê a extensão dessa pasta toda vez que abre).
3. Abra `chrome://extensions` e ligue o **Modo do desenvolvedor**.
4. Clique em **Carregar sem compactação** e escolha a pasta extraída.
5. Clique no ícone do AIOffice na barra do Chrome para abrir o painel.

## Atualizar a partir da extensão da 2.x
A extensão 3 tem a mesma identidade da 2.x, então o Chrome a trata como atualização e as preferências ficam.

1. Feche o Chrome.
2. Extraia o ZIP novo **por cima da mesma pasta** da extensão antiga.
3. Abra o Chrome e o painel do AIOffice.

O Chrome costuma manter a parte antiga da extensão rodando depois da troca de arquivos. O painel percebe isso e
recarrega a extensão sozinho, uma vez; basta abrir o painel de novo. Se ele pedir, abra `chrome://extensions` e
clique em recarregar (↻) no AIOffice.

**Não remova a extensão antiga antes de instalar a nova.** Remover apaga as preferências.

| Dado da 2.x | O que acontece |
|---|---|
| Preferências (tipos de aviso, detalhes nas notificações, avisar com o painel fechado) | mantidas |
| Feed, avisos pendentes e lista do que já foi visto | descartados; o feed recomeça com o que o AIOffice 3 mostrar |
| Programa auxiliar instalado pela 2.x (`com.iapro.aioffice`) | não é mais usado; o instalador do Windows limpa o registro dele |

## Como funciona
```
 painel lateral ──┐
                  ├──> service-worker.js ──HTTP──> central do AIOffice (127.0.0.1:4850 a 4859)
 alarme de 30 s ──┘          │
                             └──> notificações do Chrome
```
- **Porta**: a extensão procura o AIOffice nas portas 4850 a 4859. O aplicativo usa a primeira livre dessa faixa.
  Se o AIOffice foi configurado para outra porta, informe em Preferências > Porta do AIOffice.
- **Com o painel aberto**: confere a cada 4 segundos.
- **Com o painel fechado**: confere a cada 30 segundos, se "Avisar com o painel fechado" estiver ligado.
- **Notificações**: a primeira leitura não avisa nada (só marca o ponto de partida); depois, no máximo 6 avisos por
  leitura, só dos tipos ligados nas preferências.
- **Instruções**: seguem as mesmas regras do aplicativo (recibo, nível "só conversar"). A central trata a extensão
  como origem limitada: ela não muda escritórios, prédio nem configurações.

## Permissões
| Permissão | Para quê |
|---|---|
| `sidePanel` | Mostrar o painel lateral |
| `notifications` | Avisos do que os agentes fazem |
| `alarms` | Conferir o AIOffice com o painel fechado |
| `storage` | Guardar preferências e o feed recente neste navegador |
| `http://127.0.0.1/*` | Falar com o AIOffice deste computador. Nenhum outro endereço |

Não lê páginas, abas, histórico nem cookies.

## Desenvolvimento
```bash
npm --workspace @aioffice3/chrome-extension test         # monta o desenho dos bonecos, valida e roda os testes
npm --workspace @aioffice3/chrome-extension run package  # gera dist/release-assets/AIOffice-Chrome-Extension.zip
```
- `avatar-renderer.js` é gerado a partir de `packages/pixel-art` e fica fora do git.
- `validate.mjs` trava a lista de arquivos que vão no ZIP, as permissões, a identidade e exige que a marca `BUILD`
  de `service-worker.js` seja igual à versão do manifesto. É essa marca que deixa o painel reconhecer a parte antiga.
- Ícone de notificação é PNG de propósito: o Chrome recusa SVG em notificação criada pelo serviço da extensão.
- Para carregar direto do código: rode o `build` e aponte "Carregar sem compactação" para esta pasta.

## Conferido e não conferido
Conferido num Chromium 156 real, com perfil temporário e uma central de teste isolada: troca da 2.x pela 3 na mesma
pasta, preferências mantidas, feed, cotas, conversa, envio de instrução, uma notificação por evento, aplicativo
fechado, porta inválida e reconexão.

Ainda não conferido: o painel preso na lateral do Chrome (o teste abriu a página do painel numa aba), o alarme de
30 segundos em uso real, a busca de porta com o aplicativo instalado, e Windows e macOS.
