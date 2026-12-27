# FORMATO DA ARTE DA CENA — bonecos e texturas (versão 1)

Acordo entre a cena 3D e quem desenha. O código que lê isto é `apps/office/src/editor/model/sheet.ts`.
Molde pronto: `OpenBot/Shared/aioffice-arte-piloto/formato/` (`guia.png` mostra a grade, `manequim.png` é uma folha válida para usar de referência de pose).

## Boneco: dois arquivos com o mesmo nome
`<id>.png` e `<id>.json`. O `id` usa letras minúsculas sem acento, números e hífen (`piloto-01`).

### Imagem
- PNG com fundo transparente, **896 × 480 px**: 14 colunas × 5 linhas de quadros de **64 × 96**, sem margem nem espaço entre eles.
- 1 pixel do desenho = 1 pixel do arquivo. Cada pixel é cheio ou vazio, sem meia transparência.

Linhas, de cima para baixo:

| Linha | Direção | O que aparece |
|---|---|---|
| 1 | S | de frente |
| 2 | SE | três quartos de frente, virado para a **direita da imagem** |
| 3 | E | perfil, olhando para a **direita da imagem** |
| 4 | NE | três quartos de costas, virado para a **direita da imagem** |
| 5 | N | de costas |

SW, W e NW são feitas pela cena espelhando SE, E e NE. Por isso nada de texto, crachá ou logotipo no desenho.

Colunas, da esquerda para a direita:

| Colunas | Animação | Quadros |
|---|---|---|
| 1 e 2 | parado | 2, respirando |
| 3 a 6 | andar | passo com uma perna à frente, pernas se cruzando, passo com a outra, pernas se cruzando |
| 7 e 8 | sentado | 2, mãos no colo |
| 9 a 12 | digitar | 4, **sentado**, só as mãos mexem |
| 13 e 14 | mão levantada | 2, **em pé**, acenando |

### Medidas dentro do quadro (contando do zero, a partir do canto de cima)
- **Chão:** a última linha pintada do pé é a **y = 92**, em todos os quadros. As linhas 93, 94 e 95 ficam vazias. Andando, pelo menos um pé encosta nela.
- **Meio:** a linha vertical entre as colunas 31 e 32 (x = 32) passa entre os pés. Sentado, ela passa pelo **quadril**, e os pés avançam para onde ele olha.
- **Altura:** em pé, cerca de **80 px** do chão ao topo da cabeça (topo em y ≈ 13). Personagem mais alto ou mais baixo: desenhe com mais ou menos pixels, até 90. A escala é a mesma para todos (80 px = 1,70 m).
- **Sentado:** o quadril fica perto de 26 px do chão (y ≈ 67). As mãos digitando ficam perto de 39 px do chão (y ≈ 54), acima do tampo da mesa, que está a 35 px.
- **O que a cena troca:** sentado num móvel, o desenho é usado do quadril para cima e as pernas viram pernas de verdade, dobradas no assento, com as cores lidas do quadro 7 da linha E. Na pia, os braços também são da cena, com as cores do rosto e da manga do quadro 1 da linha S. Em pé, as mãos penduradas ficam entre 31 e 38 px do chão.
- **Folga:** nada encosta nas bordas do quadro, nem a mão levantada.
- **Sem cadeira, sem mesa, sem objeto e sem sombra no chão:** isso vem da cena. Luz de cima e da esquerda.
- Desenhe de frente, na altura dos olhos. A cena compensa a câmera alta.

### Descrição
```json
{ "format": "aioffice-boneco@1", "id": "piloto-01", "name": "Piloto" }
```
Opcional: `"ms": { "idle": 700, "walk": 150, "sit": 900, "type": 140, "raise": 380 }`, a duração de cada quadro em milésimos de segundo.

Folha fora da medida ou descrição errada não quebra nada: a cena usa o boneco de reserva.

## Textura: um arquivo
- PNG **64 × 64**, sem transparência, que se repete sem emenda nos quatro lados. Sem sombra nem luz direcionada.
- Cobre **2 m × 2 m** (32 px por metro): uma tábua de 25 cm tem 8 px.
- O nome diz onde usa: `piso-madeira.png`, `piso-concreto.png`, `parede-lisa.png`. Na parede, o lado de baixo da imagem fica para baixo.

## Onde entregar
Arte pronta em `OpenBot/Shared/aioffice-arte-piloto/` (`bonecos/` e `texturas/`). O AiOffice 3D confere e instala em `apps/office/src/editor/art/`.
