# ADR-0004 — Linha 3.x na `main`, linha 2.x na `v2`, mesmo canal de atualização

- **Data**: 2026-12-26
- **Status**: aceita (pedido do Fernando)
- **Substitui**: a ideia anterior de manter o novo AiOffice isolado numa pasta `v3/` ao lado da 2.x.

## Contexto
O novo AiOffice (escritório 3D, central local nova) nasceu numa pasta `v3/` não rastreada, ao lado do código 2.x.
O Fernando pediu que o novo fique na branch principal e que a linha atual vá para uma branch `v2`, porque a
atualização do aplicativo precisa levar quem já instalou a 2.x para o programa novo inteiro.

## Decisão
1. `main` passa a conter só a linha 3.x, na raiz do repositório. A branch `v2` guarda a linha 2.x no commit `8e1be70`.
2. O aplicativo 3.x mantém o que o atualizador da 2.x usa para reconhecer uma versão nova:
   `appId` `community.iapro.aioffice`, nome `AIOffice`, canal `latest`, mesmo repositório de releases e os mesmos nomes de
   arquivo (`AIOffice-Setup.exe`, `AIOffice-Setup-Linux-x64.AppImage`, `AIOffice-Setup-Linux-x64.deb`, `latest-linux.yml`).
3. A versão passa a `3.0.0` (maior que qualquer 2.x). A mesma pasta de dados do aplicativo é usada; a 3.x grava só na
   subpasta `office3` e não lê nem altera os arquivos da 2.x.
4. Do código 2.x ficam na `main` só as peças que a 3.x usa: o gerador de bonecos em pixel art, a marca e seis quadros
   (`packages/pixel-art`, MIT) e as partes do aplicativo que cuidam da atualização (`apps/desktop`).

## Consequências
- Quem tem a 2.4.x instalada recebe a 3.x pelo atualizador que já tem (Windows e Linux AppImage). No DEB a troca é manual.
- A 3.x ainda não tem tudo o que a 2.x tinha: terminal interativo, linha de comando, extensão do Chrome, acesso por rede,
  instalação das ferramentas dos provedores. Publicar a `v3.0.0` tira isso de quem atualizar. Por isso a tag é uma decisão
  separada do Fernando.
- Os escritórios 2D não são convertidos.
- Uma release de manutenção da 2.x (a partir da `v2`) não pode ser marcada como "latest". O fluxo de release que está na
  `v2` marca; antes de usar, é preciso trocar `--latest` por `--latest=false` lá.
- Voltar atrás, se preciso: a `v2` tem o estado anterior completo; `git revert` do commit de migração na `main` restaura a 2.x.
