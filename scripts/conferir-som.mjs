// CONFERE O SOM DO VIOLÃO SINTETIZADO
//
// Por que existe: o som é gerado por um algoritmo, e um algoritmo desafinado
// desafina em silêncio. A versão anterior usava comprimento inteiro de linha
// de atraso e saía até 33 CENTS abaixo da nota — um terço de semitom, nas
// cordas agudas. Num app que ensina intervalo, tem afinador e manda o aluno
// comparar o que ele toca com o que o app toca, isso ensina o ouvido errado.
//
// O que se mede aqui, na saída de verdade do sintetizador:
//   1. AFINAÇÃO, por autocorrelação — a mesma conta que um afinador faz.
//      Tolerância: 2 cents. Ouvido treinado começa a perceber por volta de 5.
//   2. SUSTENTAÇÃO: a nota tem de durar e tem de morrer. Corda que para em
//      0,2 s é "plec"; corda que não morre é órgão, não violão.
//   3. NADA DE ESTOURO: amostra fora de −1..1 vira estalo no celular.
//   4. SEM ESTALO no ataque: a primeira amostra não pode saltar do silêncio.
//
// Uso: node scripts/conferir-som.mjs [caminho-do-repo]
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = resolve(process.argv[2] || process.cwd());
const { renderNota, frequencia, VARIANTES } = await import(pathToFileURL(RAIZ + '/js/violao.js').href);

let erros = 0, avisos = 0;
const erro = (m) => { erros++; console.log('ERRO  ' + m); };
const aviso = (m) => { avisos++; console.log('aviso ' + m); };

// Frequência medida por autocorrelação, com refinamento por parábola — é
// assim que um afinador acha a altura de um som que não é uma senoide pura.
function medirHz(x, sr, fMin = 60, fMax = 1600) {
  const nMin = Math.floor(sr / fMax), nMax = Math.ceil(sr / fMin);
  // Janela estável: pula o ataque, onde o ruído da excitação ainda domina.
  const ini = Math.floor(sr * 0.08), tam = Math.min(x.length - ini, Math.floor(sr * 0.25));
  if (tam < nMax * 2) return null;
  let melhor = -1, melhorN = -1;
  const corr = new Float64Array(nMax + 1);
  for (let n = nMin; n <= nMax; n++) {
    let s = 0;
    for (let i = 0; i < tam - n; i++) s += x[ini + i] * x[ini + i + n];
    corr[n] = s;
    if (s > melhor) { melhor = s; melhorN = n; }
  }
  if (melhorN < 0) return null;
  // Refina o pico com uma parábola pelos três pontos: dá precisão de fração
  // de amostra, que é justamente o que o atraso fracionário conserta.
  const a = corr[melhorN - 1] || 0, b = corr[melhorN], c = corr[melhorN + 1] || 0;
  const den = a - 2 * b + c;
  const desvio = den !== 0 ? 0.5 * (a - c) / den : 0;
  return sr / (melhorN + desvio);
}
const cents = (a, b) => 1200 * Math.log2(a / b);

// Toda a extensão do violão: Mi grave (40) até o Mi da casa 12 da 1ª (88).
const NOTAS = [];
for (let m = 40; m <= 88; m++) NOTAS.push(m);

for (const sr of [44100, 48000]) {
  console.log('--- ' + sr + ' Hz ---');
  let pior = 0, piorNota = null;
  for (const midi of NOTAS) {
   for (let variante = 0; variante < VARIANTES.length; variante++) {
    const x = renderNota(sr, midi, 2.4, { variante });
    const alvo = frequencia(midi);

    // 1. afinação
    const hz = medirHz(x, sr);
    if (hz === null) { erro('midi ' + midi + ': não consegui medir a frequência'); continue; }
    const e = cents(hz, alvo);
    if (Math.abs(e) > Math.abs(pior)) { pior = e; piorNota = midi; }
    if (Math.abs(e) > 2) erro('midi ' + midi + ' (' + alvo.toFixed(1) + ' Hz): saiu ' + hz.toFixed(1) + ' Hz, ' + e.toFixed(1) + ' cents');

    // 2. sustentação: energia ainda presente a 0,5 s, e já caindo a 2 s
    const rms = (ini, fim) => {
      let s = 0, n = 0;
      for (let i = Math.floor(ini * sr); i < Math.min(x.length, Math.floor(fim * sr)); i++) { s += x[i] * x[i]; n++; }
      return n ? Math.sqrt(s / n) : 0;
    };
    const r0 = rms(0.02, 0.1), r5 = rms(0.5, 0.6), r2 = rms(2.0, 2.1);
    if (r0 <= 0) { erro('midi ' + midi + ': não soa nada'); continue; }
    if (r5 / r0 < 0.02) erro('midi ' + midi + ': morre antes de meio segundo (' + (r5 / r0).toFixed(3) + ' do ataque)');
    if (r2 / r0 > 0.8) erro('midi ' + midi + ': não morre — ' + (r2 / r0).toFixed(2) + ' do ataque ainda em 2 s');

    // 3. nada fora de −1..1
    let max = 0;
    for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > max) max = a; }
    if (max > 1) erro('midi ' + midi + ': estoura em ' + max.toFixed(2));
    if (max < 0.2) aviso('midi ' + midi + ': muito baixo (pico ' + max.toFixed(2) + ')');

    // 4. ataque sem estalo
    if (Math.abs(x[0]) > 0.02) erro('midi ' + midi + ': a primeira amostra já vale ' + x[0].toFixed(3) + ' (estalo)');
   }
  }

  // 5. AS VARIANTES TÊM DE VARIAR. Se fossem quase iguais, o cache estaria
  //    de volta na prática: a mesma nota soando idêntica toda vez, que é o
  //    que faz o ouvido reconhecer máquina. E têm de variar SÓ no timbre:
  //    variante que muda a afinação seria desafinação, não naturalidade.
  for (const midi of [45, 60, 76]) {
    const vs = VARIANTES.map((_, i) => renderNota(sr, midi, 1.0, { variante: i }));
    for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) {
      let dif = 0;
      for (let k = 0; k < vs[i].length; k++) dif = Math.max(dif, Math.abs(vs[i][k] - vs[j][k]));
      if (dif < 0.05) erro('midi ' + midi + ': variantes ' + i + ' e ' + j + ' são quase idênticas (' + dif.toFixed(4) + ')');
    }
  }
  console.log('  ' + NOTAS.length + ' notas · pior desvio: ' + pior.toFixed(2) + ' cents (midi ' + piorNota + ')');
}

// ===========================================================================
// AS AMOSTRAS GRAVADAS
//
// A síntese acima é a RESERVA. O som que o app toca de verdade vem de
// audio/violao/: 49 gravações de violão nylon, uma por nota. O que se confere
// aqui é que o conjunto está completo e íntegro — arquivo faltando significa
// nota saindo sintetizada sem ninguém perceber, e é esse tipo de degradação
// silenciosa que já custou caro neste projeto.
import { statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
const { todosOsArquivos, arquivoDaNota, MIDI_MIN, MIDI_MAX } = await import(pathToFileURL(RAIZ + '/js/violao.js').href);

console.log('\n--- AMOSTRAS GRAVADAS ---');
const PASTA = RAIZ + '/audio/violao';
if (!existsSync(PASTA)) {
  erro('a pasta audio/violao/ não existe — o app cairia todo na síntese de reserva');
} else {
  // 1. o conjunto está completo?
  const esperados = todosOsArquivos();
  let bytes = 0, faltando = 0;
  for (const a of esperados) {
    const f = PASTA + '/' + a;
    if (!existsSync(f)) { erro('falta a gravação ' + a); faltando++; continue; }
    bytes += statSync(f).size;
  }
  console.log('  ' + (esperados.length - faltando) + ' de ' + esperados.length
    + ' gravações · ' + (bytes / 1048576).toFixed(1) + ' MB');

  // 2. INTEGRIDADE pelos checksums oficiais da fonte. Arquivo binário em
  //    repositório público se corrompe em silêncio (um rebase mal resolvido,
  //    um filtro de texto que não devia rodar), e som corrompido é estalo no
  //    ouvido de quem está estudando.
  const somas = PASTA + '/SHA256SUMS';
  if (!existsSync(somas)) erro('falta audio/violao/SHA256SUMS — sem ele não há como provar que o áudio está íntegro');
  else {
    let ok = 0, ruins = 0;
    for (const linha of readFileSync(somas, 'utf8').split('\n')) {
      const m = /^([0-9a-f]{64})\s+(.+)$/.exec(linha.trim());
      if (!m) continue;
      const f = PASTA + '/' + m[2].replace(/^ogg\//, '');
      if (!existsSync(f)) continue;
      const real = createHash('sha256').update(readFileSync(f)).digest('hex');
      if (real === m[1]) ok++;
      else { erro(m[2] + ': checksum não bate — arquivo corrompido'); ruins++; }
    }
    console.log('  ' + ok + ' checksums conferidos' + (ruins ? ', ' + ruins + ' CORROMPIDOS' : ', nenhum corrompido'));
  }

  // 3. A ESCOLHA POR CORDA tem de funcionar: é o motivo de o som ser de
  //    violão e não de teclado. Duas cordas diferentes na mesma altura têm de
  //    apontar para arquivos diferentes.
  const paresDeTeste = [[45, 5, 6], [52, 4, 6], [60, 3, 5], [64, 2, 1]];
  for (const [midi, ca, cb] of paresDeTeste) {
    const a = arquivoDaNota(midi, ca), b = arquivoDaNota(midi, cb);
    if (!a || !b) { erro('MIDI ' + midi + ': não achou gravação nas cordas ' + ca + ' e ' + cb); continue; }
    if (a === b) erro('MIDI ' + midi + ' nas cordas ' + ca + ' e ' + cb + ' aponta para o MESMO arquivo — a escolha por corda não está funcionando');
  }
  // E sem corda informada tem de escolher alguma coisa válida.
  for (let m = MIDI_MIN; m <= MIDI_MAX; m++) {
    const a = arquivoDaNota(m);
    if (!a) erro('MIDI ' + m + ': sem gravação mesmo estando no alcance do conjunto');
    else if (!existsSync(PASTA + '/' + a)) erro('MIDI ' + m + ': escolhe ' + a + ', que não existe');
  }
  console.log('  escolha por corda conferida em todo o alcance');

  // 4. procedência e crédito
  const lic = PASTA + '/LICENCA.md';
  if (!existsSync(lic)) erro('falta audio/violao/LICENCA.md — procedência de áudio binário em repositório público');
  else {
    const t = readFileSync(lic, 'utf8');
    for (const exigido of ['CC0', 'Meta Open Sound', 'SHA256SUMS']) {
      if (!t.includes(exigido)) erro('LICENCA.md não menciona "' + exigido + '"');
    }
  }
  // Procura trechos CURTOS: o texto do crédito é uma concatenação de linhas
  // no código, e "Meta Open Sound" fica partido entre duas delas. Conferidor
  // que lê código-fonte tem de casar com pedaço que sobrevive à quebra de
  // linha, senão acusa falha onde não tem — foi o que aconteceu aqui.
  const cfg = readFileSync(RAIZ + '/js/views/config.js', 'utf8');
  if (!cfg.includes('Meta Nylon Guitar') || !cfg.includes('CC0')) {
    erro('a tela de Créditos não cita a fonte das gravações');
  }

  // 5. e todas no cache offline, senão o som real some sem rede
  const sw = readFileSync(RAIZ + '/sw.js', 'utf8');
  const fora = esperados.filter((a) => !sw.includes('audio/violao/' + a)).length;
  if (fora) erro(fora + ' gravação(ões) fora do sw.js — sem rede o app perde o som real');
  else console.log('  todas no cache offline');
}

console.log(`\nErros: ${erros} · Avisos: ${avisos}`);
process.exit(erros ? 1 : 0);
