// CONFERE O TREINO DIÁRIO
//
// Os padrões de mão direita e de mão esquerda são gerados, não digitados. Um
// gerador errado produz centenas de exercícios errados em silêncio, e
// exercício errado ensina o movimento errado — que é pior do que não treinar.
//
// Aqui cada padrão é "tocado" no papel: confere-se corda, casa, dedo e o som
// que sai. E roda-se um ano inteiro de datas, para nenhum dia do rodízio
// produzir um treino impossível.
//
// Uso: node scripts/conferir-treino.mjs [caminho-do-repo]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const RAIZ = resolve(process.argv[2] || process.cwd());
const T = await import(pathToFileURL(RAIZ + '/js/curso/treino.js').href);
const { midiDaPosicao } = await import(pathToFileURL(RAIZ + '/js/curso/audio.js').href);

let erros = 0, avisos = 0;
const erro = (m) => { erros++; console.log('ERRO  ' + m); };
const aviso = (m) => { avisos++; console.log('aviso ' + m); };

const NOMES = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'Lá', 'Lá#', 'Si'];
const mod12 = (n) => ((n % 12) + 12) % 12;
const nome = (midi) => NOMES[mod12(midi)];

// Confere um conjunto de compassos de tablatura: posições possíveis no braço,
// dedo declarado e nada de nota fora do alcance de uma mão.
function conferirCompassos(onde, compassos, { maxCasa = 15, dedoDireita = false } = {}) {
  if (!Array.isArray(compassos) || !compassos.length) return erro(onde + ': sem compassos');
  compassos.forEach((c, i) => {
    const notas = c.notas || [];
    if (!notas.length) return erro(onde + ' compasso ' + i + ': sem notas');
    const casasDoCompasso = [];
    notas.forEach((n, k) => {
      const q = onde + ' compasso ' + i + ' nota ' + k;
      if (!Array.isArray(n.pos) || !n.pos.length) return erro(q + ': sem posição');
      const cordasUsadas = new Set();
      n.pos.forEach(([corda, casa]) => {
        if (!(corda >= 1 && corda <= 6)) return erro(q + ': corda ' + corda + ' fora de 1 a 6');
        if (!(casa >= 0 && casa <= maxCasa)) return erro(q + ': casa ' + casa + ' fora de 0 a ' + maxCasa);
        // Duas notas simultâneas na MESMA corda são impossíveis de tocar.
        if (cordasUsadas.has(corda)) erro(q + ': duas notas ao mesmo tempo na corda ' + corda);
        cordasUsadas.add(corda);
        if (casa > 0) casasDoCompasso.push(casa);
      });
      if (!n.dedo) erro(q + ': sem dedo indicado');
      if (dedoDireita && !/^[pima]+$/.test(n.dedo)) erro(q + ': dedo de mão direita inválido "' + n.dedo + '"');
      if (!dedoDireita && !/^[1-4]$/.test(n.dedo)) erro(q + ': dedo de mão esquerda inválido "' + n.dedo + '"');
      // Um dedo da direita toca uma corda por vez: p+i+m+a são quatro dedos,
      // quatro cordas. Repetir letra seria pedir o mesmo dedo em duas cordas.
      if (dedoDireita && new Set(n.dedo.split('')).size !== n.dedo.length) erro(q + ': dedo repetido no mesmo toque');
      if (dedoDireita && n.dedo.length !== n.pos.length) erro(q + ': ' + n.dedo.length + ' dedos para ' + n.pos.length + ' cordas');
    });
    // A mão não abre mais do que quatro casas sem mudar de posição.
    if (casasDoCompasso.length) {
      const abre = Math.max(...casasDoCompasso) - Math.min(...casasDoCompasso) + 1;
      if (abre > 4) erro(onde + ' compasso ' + i + ': a mão teria de abrir ' + abre + ' casas');
    }
  });
}

// --- 1. Mão direita: todo padrão, no quadro de Giuliani ---
console.log('--- MÃO DIREITA (' + T.PADROES_DIREITA.length + ' padrões) ---');
for (const p of T.PADROES_DIREITA) {
  if (!p.toques.length) { erro(p.nome + ': padrão vazio'); continue; }
  // Todo toque usa p, i, m ou a, e nada além disso.
  for (const toque of p.toques) {
    for (const d of toque) if (!'pima'.includes(d)) erro(p.nome + ': dedo desconhecido "' + d + '"');
  }
  conferirCompassos('direita/' + p.nome, T.compassosDireita(p), { maxCasa: 5, dedoDireita: true });
}
// O quadro tem de soar mesmo os acordes que diz soar.
for (const q of T.QUADROS) {
  const sons = [q.baixo, q.agudas.i, q.agudas.m, q.agudas.a].map(([c, f]) => mod12(midiDaPosicao(c, f)));
  const esperado = q.acorde === 'C' ? [0, 7, 0, 4] : [7, 7, 11, 5];   // Dó: C G C E · Sol7: G G B F
  sons.forEach((pc, i) => {
    if (pc !== esperado[i]) erro('quadro ' + q.acorde + ': a ' + ['1ª','2ª','3ª','4ª'][i] + ' voz soa ' + nome(pc) + ', esperava ' + nome(esperado[i]));
  });
}
console.log('  quadros C e G7 conferidos nota a nota');

// --- 2. Mão esquerda: as 24 permutações, em todas as casas oferecidas ---
console.log('\n--- MÃO ESQUERDA (' + T.PERMUTACOES.length + ' permutações) ---');
if (T.PERMUTACOES.length !== 24) erro('esperava 24 permutações, achei ' + T.PERMUTACOES.length);
const vistas = new Set();
for (const perm of T.PERMUTACOES) {
  const chave = perm.join('');
  if (vistas.has(chave)) erro('permutação repetida: ' + chave);
  vistas.add(chave);
  if (new Set(perm).size !== 4) erro('permutação com dedo repetido: ' + chave);
  for (let casa = 1; casa <= 7; casa++) {
    conferirCompassos('esquerda/' + chave + '/casa' + casa, T.compassosEsquerda(perm, casa), { maxCasa: 11 });
  }
}
console.log('  24 permutações × 7 posições conferidas');

// --- 3. Aplicações: a cadência tocada com cada padrão ---
console.log('\n--- NA MÚSICA (' + T.APLICACOES.length + ' cadências) ---');
for (const ap of T.APLICACOES) {
  if (!ap.fonte || !/\d{4}/.test(ap.fonte)) aviso(ap.id + ': a fonte não traz as datas do compositor');
  // Domínio público: o compositor tem de ter morrido há mais de 70 anos.
  const anos = (ap.fonte.match(/\d{4}/g) || []).map(Number);
  const morte = anos.length > 1 ? Math.max(...anos) : null;
  if (morte && morte > 1955) erro(ap.id + ': "' + ap.fonte + '" — obra possivelmente protegida (morte em ' + morte + ')');
  for (const p of T.PADROES_DIREITA) {
    conferirCompassos('aplicacao/' + ap.id + '/' + p.nome, T.compassosAplicacao(ap, p), { maxCasa: 5, dedoDireita: true });
  }
}

// --- 4. Um ano de rodízio: nenhum dia pode produzir treino inválido ---
console.log('\n--- RODÍZIO (365 dias) ---');
const vistosMD = new Set(), vistosME = new Set();
const d0 = new Date('2026-01-01T00:00:00Z');
for (let i = 0; i < 365; i++) {
  const d = new Date(d0.getTime() + i * 86400000).toISOString().slice(0, 10);
  let t;
  try { t = T.treinoDoDia(d); } catch (e) { erro(d + ': estourou — ' + e.message); continue; }
  for (const parte of ['direita', 'esquerda', 'aplicacao']) {
    if (!t[parte] || !t[parte].titulo) { erro(d + ': falta a parte "' + parte + '"'); continue; }
    conferirCompassos(d + '/' + parte, t[parte].compassos, {
      maxCasa: parte === 'esquerda' ? 11 : 5,
      dedoDireita: parte !== 'esquerda'
    });
    if (!Array.isArray(t[parte].comoFazer) || !t[parte].comoFazer.length) erro(d + '/' + parte + ': sem instruções');
  }
  vistosMD.add(t.direita.id); vistosME.add(t.esquerda.id);
}
console.log('  padrões de mão direita usados no ano: ' + vistosMD.size + ' de ' + T.PADROES_DIREITA.length);
console.log('  posições de mão esquerda usadas no ano: ' + vistosME.size + ' de ' + (24 * 7));
// Rodízio que só usa um punhado de padrões não é rodízio.
if (vistosMD.size < T.PADROES_DIREITA.length * 0.8) erro('o rodízio da mão direita cobre só ' + vistosMD.size + ' padrões em um ano');
if (vistosME.size < 24 * 7 * 0.5) erro('o rodízio da mão esquerda cobre só ' + vistosME.size + ' posições em um ano');

console.log(`\nErros: ${erros} · Avisos: ${avisos}`);
process.exit(erros ? 1 : 0);
