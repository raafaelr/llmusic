# Amostras de violão nylon — licença e crédito

Os 49 arquivos `.mp3` desta pasta são **gravações de violão nylon**, uma por
nota, do Mi grave da 6ª corda (MIDI 40) ao Mi da casa 12 da 1ª (MIDI 88).

## Crédito

- **Obra original:** soundfont *Musyng Kite*, distribuído em
  <http://www.synthfont.com/SoundFonts/Musyng.sfpack>
- **Fonte destes arquivos:** instrumento `acoustic_guitar_nylon` do projeto
  [gleitz/midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts),
  que pré-renderizou o soundfont em MP3 por nota.
- **Licença:** [Creative Commons Atribuição-CompartilhaIgual 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
  (CC BY-SA 3.0)

## Modificações feitas aqui

Os arquivos **foram alterados** em relação aos originais, e a licença exige
dizer isso:

1. Convertidos de estéreo para **mono** (um violão amostrado não ganha nada
   com dois canais num celular, e mono é metade da memória ao decodificar).
2. Reencodados em MP3 VBR (`ffmpeg -ac 1 -q:a 5`).
3. Recortados ao alcance do braço do violão: só as 49 notas de MIDI 40 a 88,
   das 128 do soundfont original.

## O que a CompartilhaIgual obriga

A CC BY-SA 3.0 é **viral sobre adaptações**. Como estes arquivos são
adaptações (ver acima), **eles próprios continuam sob CC BY-SA 3.0** e
qualquer um pode reusá-los sob a mesma licença, com o mesmo crédito.

Isso **não** contamina o resto do projeto. A cláusula 4(b) da própria licença
diz que uma Coleção — código e obra licenciada distribuídos juntos, sem que o
código seja derivado da obra — não precisa adotar a licença da obra. O código
do LLMusic segue **MIT** (ver `LICENSE` na raiz). A fronteira é clara: o som
gravado é CC BY-SA, o programa que o toca é MIT.

Se um dia estas amostras saírem do projeto, a síntese em `js/violao.js`
continua funcionando sozinha — ela é a reserva e nunca foi removida.
