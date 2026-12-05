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
import { readdirSync, statSync, existsSync } from 'node:fs';
const { arquivoDaNota, MIDI_MIN, MIDI_MAX } = await import(pathToFileURL(RAIZ + '/js/violao.js').href);

console.log('\n--- AMOSTRAS GRAVADAS ---');
const PASTA = RAIZ + '/audio/violao';
if (!existsSync(PASTA)) {
  erro('a pasta audio/violao/ não existe — o app cairia todo na síntese de reserva');
} else {
  let bytes = 0, faltando = 0;
  for (let m = MIDI_MIN; m <= MIDI_MAX; m++) {
    const f = PASTA + '/' + arquivoDaNota(m);
    if (!existsSync(f)) { erro('falta a amostra da nota MIDI ' + m + ' (' + arquivoDaNota(m) + ')'); faltando++; continue; }
    const tam = statSync(f).size;
    bytes += tam;
    // MP3 de 3 s por volta de 16 KB. Muito menor é arquivo truncado.
    if (tam < 3000) erro(arquivoDaNota(m) + ': só ' + tam + ' bytes — truncado?');
  }
  console.log('  ' + (MIDI_MAX - MIDI_MIN + 1 - faltando) + ' de ' + (MIDI_MAX - MIDI_MIN + 1)
    + ' notas · ' + (bytes / 1024).toFixed(0) + ' KB');

  // A licença CC BY-SA obriga crédito e obriga dizer que houve modificação.
  // Sem o aviso, a distribuição está irregular — e o repositório é público.
  const lic = PASTA + '/LICENCA.md';
  if (!existsSync(lic)) erro('falta audio/violao/LICENCA.md — CC BY-SA exige o crédito junto da obra');
  else {
    const t = readFileSync(lic, 'utf8');
    for (const exigido of ['CC BY-SA', 'Musyng Kite', 'Modificações']) {
      if (!t.includes(exigido)) erro('LICENCA.md não menciona "' + exigido + '"');
    }
  }

  // O crédito tem de estar na TELA também: o APK vai para o celular sem
  // levar o repositório, e a licença exige crédito para quem recebe a obra.
  const cfg = readFileSync(RAIZ + '/js/views/config.js', 'utf8');
  if (!cfg.includes('Musyng Kite') || !cfg.includes('CompartilhaIgual')) {
    erro('a tela de configurações não mostra o crédito das amostras (CC BY-SA exige)');
  }

  // E têm de entrar no cache offline, senão o som real desaparece sem rede.
  const sw = readFileSync(RAIZ + '/sw.js', 'utf8');
  let foraDoCache = 0;
  for (let m = MIDI_MIN; m <= MIDI_MAX; m++) if (!sw.includes('audio/violao/' + arquivoDaNota(m))) foraDoCache++;
  if (foraDoCache) erro(foraDoCache + ' amostra(s) fora do sw.js — sem rede o app perde o som real');
  else console.log('  todas no cache offline');
}

console.log(`\nErros: ${erros} · Avisos: ${avisos}`);
process.exit(erros ? 1 : 0);
