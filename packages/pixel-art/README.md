# pixel-art

Peças herdadas da linha 2.x que a tela nova ainda usa: o gerador de bonecos em pixel art
(`client/src/art`), duas tabelas de apoio (`shared`) e as imagens da marca e dos quadros
(`client/public/assets`). A origem é o Habblaud, licença MIT (ver `LICENSE`).

As pastas mantêm o desenho antigo de propósito, para o atalho `@aioffice` da tela continuar valendo
(`apps/office/vite.config.ts`). O resto do código 2.x está na branch `v2`.

Quando os bonecos novos em sprite entrarem, o gerador sai daqui e ficam só as imagens.
