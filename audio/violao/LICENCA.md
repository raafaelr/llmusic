# Amostras de violão nylon — licença e procedência

Os 116 arquivos `.ogg` desta pasta são **gravações de um violão clássico de
nylon**, feitas corda por corda.

## Licença: CC0 1.0 (domínio público)

- **Obra:** *Meta Nylon Guitar*, do conjunto
  [Meta Open Sound](https://github.com/facebookincubator/Meta-open-sound),
  da equipe de áudio da Meta.
- **Licença:** [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/)
  — domínio público. Texto completo em `LICENSE-CC0.txt`.

CC0 **não exige crédito nem compartilhamento igual**. O crédito está aqui e na
tela de Créditos do app porque é certo dar, não porque a licença obrigue. E
porque procedência de arquivo binário em repositório público importa: quem
achar estes `.ogg` daqui a cinco anos precisa saber de onde vieram.

Isso também simplificou o projeto: a versão anterior destas amostras era
CC BY-SA 3.0, que é viral sobre adaptações e obrigava a documentar cada
modificação. Com CC0 não há essa amarra.

## O que são

- **116 gravações**: 6 zonas de corda × as notas que cada corda alcança.
- **Alcance:** MIDI 40 a 83 (Mi2 a Si5). Acima disso a síntese de
  `js/violao.js` cobre.
- **Camada:** `Vel01Finger` — **dedilhado**. O conjunto tem outras duas
  camadas, de palheta, que ficaram de fora de propósito: palheta é outra
  técnica, não se usa em violão clássico, e o app não tem notação de dinâmica
  que justificasse o peso delas.
- **Formato:** OGG Vorbis mono, como vem da fonte. **Não foram reencodados** —
  reencodar de um formato com perda para outro perde de novo, e numa medição
  anterior esse erro custou 28 dB de relação sinal/erro.

## Por que gravada por corda, e não por nota

É a diferença que faz o som ser de violão. O mesmo Lá pode sair da 5ª corda
solta ou da 6ª corda na casa 5 — e num instrumento real os dois **não soam
iguais**: corda mais grossa lê mais escura e mais grossa na mesma altura.

Soundfont comum tem uma gravação por altura e ignora a corda. Aqui são seis
zonas, e `js/violao.js` escolhe a gravação pela corda que a tablatura informa.
Medido: a mesma nota em cordas vizinhas dá correlação de −0,09 a 0,43, ou
seja, são gravações realmente distintas.

## Integridade

`SHA256SUMS` traz o checksum oficial de cada arquivo, copiado da fonte. Para
reconferir:

```sh
cd audio/violao && sha256sum -c SHA256SUMS
```

`scripts/conferir-som.mjs` confere a lista completa, e o CI roda ele.
