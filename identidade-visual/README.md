## Essência

A marca celebra os 30 anos do revezamento Volta à Ilha: 140 km ao redor de Florianópolis, com 19 postos de troca. Ela tem dois modos, e cada tela pertence a um deles.

- **Celebração**: fundo `noite`, curvas e títulos em dourado. Para abertura, login, resultados e conquistas.
- **Orientação**: fundo claro, linhas em `tinta`, dourado só em detalhes. Para mapa, trechos, regras e tudo o que se lê durante a prova.

Na dúvida, use Orientação. Quem corre ou dirige precisa entender a tela em segundos, sob sol forte.

## Cor

| Papel | Token | Hex |
| --- | --- | --- |
| Dourado da marca | `ouro-300` | #CBA75C |
| Dourado profundo | `ouro-500` | #906C21 |
| Dourado legível em fundo claro | `ouro-700` | #664600 |
| Brilho | `ouro-100` | #FFE4AB |
| Texto, linhas, molduras | `tinta` | #332E2C |
| Fundo de capa | `noite` | #232218 |
| Terra no mapa | `areia` | #EEEADC |
| Água no mapa | `espuma` | #FFFDF4 |

- Nas telas, use os tokens de papel (`fundo`, `superficie`, `texto`, `acao`). Eles trocam sozinhos entre os temas claro e escuro.
- Escreva em `ouro-300` somente sobre `noite` ou `tinta`. Sobre branco o contraste é de 2,3:1; use `texto-acento`.
- Não use preto puro no lugar de `tinta`.
- Reserve o gradiente dourado para títulos de capa e para o painel da legenda.
- `erro` e `sucesso` não existem no material original. Foram criados para o app e sempre levam ícone e texto.
- As cores de patrocinadores ficam dentro da área do anúncio.

## Tipografia

- **Anton** (`capa`, `manchete`, `numeral`): sempre em maiúsculas, em títulos curtos e números de mapa. Nunca em parágrafo.
- **Inter** (`titulo`, `subtitulo`, `corpo`, `rotulo`, `nota`): toda a interface e a leitura.
- Itálico só em nome de bairro no mapa, com `bairro`.
- Nada abaixo de 13px. Instrução de prova usa `corpo`, 16px.

O PDF não identifica suas fontes. Anton é a alternativa livre mais próxima da letra dos títulos, e Inter corresponde visualmente aos textos. Se a organização tiver a fonte original dos títulos, troque `font-display`.

## Forma e espaço

- Canto reto é o padrão: moldura, aba, cartão e botão usam `raio-0`.
- Círculo significa ponto no mapa: posto, direção, atenção, lupa.
- Balões de instrução usam `raio-3`.
- Separe com linha de 2px (`traco-moldura`), não com sombra.
- Margem lateral de `espaco-4` no celular; `espaco-6` entre blocos.
- Área de toque mínima de `espaco-12` (48px).
- Curvas douradas só em telas de Celebração.

## Mapa

- Atleta: linha contínua. Carro: linha tracejada. A travessia de barco Sambaqui–Daniela é a única exceção.
- Ordem das camadas: água, terra, ruas, rota do carro, rota do atleta, direção, postos, rótulos.
- Os números de posto ficam sempre na horizontal, mesmo com o mapa girado.
- Rua em `nota`, ligada ao ponto por linha de 1px. Bairro em `bairro`, sem linha.
- Mapas detalhados levam moldura e aba numerada.

## Ícones

Use os vetores oficiais de `assets/Icones`: estacionar, direção, atenção, importante, sentido e posto. Para ícones que o mapa não tem, desenhe em traço de 2px com pontas retas. Não use emoji.

## Logo

- Sobre `noite`, em ouro ou creme. Em tela clara, coloque o logo dentro de um bloco `noite`.
- Deixe ao redor um respiro igual à altura do “140km”.
- Largura mínima de 120px.
- Não recolora, incline, contorne nem separe o “30” do nome.

## Voz

Português do Brasil, direto e no imperativo ou na regra. Frases reais do mapa que servem de modelo:

- “Após o posto 4, os carros deverão ir em direção ao posto 5.”
- “Atleta não sobe o viaduto.”
- “Estacionamento permitido apenas para o Carro 1.”

Diga quem deve agir (atleta, Carro 1, Carro 2) e onde. Use sempre os termos do mapa: **posto de troca**, **trecho**, **percurso**, **largada** e **chegada**. Botões começam com verbo: “Ver percurso”.

## Movimento

Transições de 150 a 200 ms, sem quique. A linha da rota pode se desenhar uma vez na abertura. Com movimento reduzido ativado no aparelho, mostre o estado final direto.

## Como usar no código

Carregue `tokens.css` e depois `components/bundle.css`. Defina o tema com `data-theme="claro"` ou `data-theme="escuro"` no `html`. As classes começam com `vi-`.
