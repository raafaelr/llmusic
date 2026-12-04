// CONFERE AS PERGUNTAS GERADAS (Teoria e CAGED)
//
// Por que existe
// --------------
// As perguntas das 167 aulas são digitadas e conferidas por
// scripts/validar-curso.mjs. Mas há um segundo banco de perguntas que NÃO é
// digitado: as da Teoria e as do CAGED são montadas em código, sorteando
// tonalidade, grau, forma e casa. Uma pergunta gerada errada não aparece em
// diff nenhum e pode ficar meses sem ninguém notar — foi exatamente assim
// que um exercício de leitura passou meses mostrando seis botões para sete
// respostas possíveis.
//
// Aqui cada gerador é rodado em muitas combinações, com sorteio
// determinístico, e as perguntas são conferidas uma a uma. Não há "amostra":
// se o gerador tem 12 tonalidades × 5 formas, roda-se o suficiente para
// cobrir isso várias vezes.
//
// O que se exige de toda pergunta:
//   1. a resposta certa está entre as opções (o defeito que mais machuca)
//   2. o índice `correta` aponta mesmo para ela
//   3. nenhuma opção repetida — duas iguais e uma delas estaria "errada"
//   4. no mínimo 2 e no máximo 6 opções (é o que a tela mostra)
//   5. nada de "undefined", "NaN" ou vazio no enunciado, nas opções ou na
//      explicação: é assim que um índice errado se revela
//
// Uso: node scripts/conferir-perguntas.mjs [caminho-do-repo]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const RAIZ = resolve(process.argv[2] || process.cwd());
const { gerarQuiz } = await import(pathToFileURL(RAIZ + '/js/teoria.js').href);
const { LICOES } = await import(pathToFileURL(RAIZ + '/js/licoes.js').href);
const { NOMES_TIPOS, gerarPerguntaCaged } = await import(pathToFileURL(RAIZ + '/js/caged-quiz.js').href);

let erros = 0, conferidas = 0;
const erro = (m) => { erros++; console.log('ERRO  ' + m); };

// Sorteio determinístico: um gerador que só falha de vez em quando precisa
// falhar sempre no mesmo lugar, senão o conserto não tem como ser conferido.
function prngDe(semente) {
  let x = (semente * 2654435761 + 1) & 0x7fffffff;
  return () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; };
}

// Sem a flag "i", e com fronteira de palavra: estes são literais do
// JavaScript e têm grafia fixa. Com /i a palavra "domi-nan-te" casava com
// NaN e o conferidor acusava 1200 perguntas corretas.
const SUSPEITO = /undefined|\bNaN\b|\bnull\b|\[object/;

function conferir(onde, q) {
  conferidas++;
  if (!q || typeof q !== 'object') return erro(onde + ': não devolveu uma pergunta');
  if (!q.texto || SUSPEITO.test(q.texto)) return erro(onde + ': enunciado vazio ou com lixo: "' + q.texto + '"');
  if (!Array.isArray(q.opcoes)) return erro(onde + ': sem lista de opções');
  if (q.opcoes.length < 2) return erro(onde + ': só ' + q.opcoes.length + ' opção');
  if (q.opcoes.length > 6) return erro(onde + ': ' + q.opcoes.length + ' opções, e a tela mostra 6');
  for (const o of q.opcoes) {
    if (o === undefined || o === null || String(o).trim() === '') return erro(onde + ': opção vazia');
    if (SUSPEITO.test(String(o))) return erro(onde + ': opção com lixo: "' + o + '"');
  }
  if (new Set(q.opcoes.map(String)).size !== q.opcoes.length) {
    return erro(onde + ': opções repetidas (' + q.opcoes.join(' | ') + ')');
  }
  // O coração da conferência: o índice tem de apontar para uma opção que
  // existe. Se apontar para fora, a tela mostra "Resposta: undefined".
  if (!(Number.isInteger(q.correta) && q.correta >= 0 && q.correta < q.opcoes.length)) {
    return erro(onde + ': índice da resposta inválido (' + q.correta + ' para ' + q.opcoes.length + ' opções)');
  }
  if (q.explicacao && SUSPEITO.test(q.explicacao)) {
    return erro(onde + ': explicação com lixo: "' + q.explicacao + '"');
  }
}

// ---- Teoria: seis lições, cada uma com quatro perguntas geradas ----
console.log('--- TEORIA ---');
for (const l of LICOES) {
  if (typeof gerarQuiz !== 'function') break;
  let n = 0;
  for (let s = 0; s < 400; s++) {
    let perguntas;
    try { perguntas = gerarQuiz(l.id, prngDe(s)); } catch (e) { erro(l.id + ' semente ' + s + ': estourou — ' + e.message); break; }
    if (!Array.isArray(perguntas) || !perguntas.length) { erro(l.id + ' semente ' + s + ': não gerou pergunta'); break; }
    perguntas.forEach((q, i) => conferir(l.id + ' semente ' + s + ' pergunta ' + i, q));
    n += perguntas.length;
  }
  console.log('  ' + l.id.padEnd(12) + n + ' perguntas');
}

// ---- CAGED: nove tipos, sorteando forma, tonalidade e casa ----
console.log('\n--- CAGED ---');
for (const tipo of NOMES_TIPOS) {
  let n = 0;
  // 12 tonalidades × 5 formas × 11 deslocamentos: 1200 sementes cobrem o
  // espaço várias vezes, e rodam em menos de um segundo.
  for (let s = 0; s < 1200; s++) {
    let q;
    try { q = gerarPerguntaCaged(tipo, prngDe(s)); } catch (e) { erro('caged/' + tipo + ' semente ' + s + ': estourou — ' + e.message); break; }
    conferir('caged/' + tipo + ' semente ' + s, q);
    n++;
  }
  console.log('  ' + tipo.padEnd(12) + n + ' perguntas');
}

// ===========================================================================
// A RESPOSTA MARCADA ESTÁ MUSICALMENTE CERTA?
//
// O que vem acima prova que a pergunta é bem-formada. Não prova que ela está
// certa: um gerador pode montar quatro opções impecáveis e marcar a errada.
// Isso ninguém pega lendo, porque o código que gera a pergunta é o mesmo que
// escolhe a resposta — ele concorda consigo mesmo.
//
// Então aqui a teoria é refeita DO ZERO, sem chamar nada de js/teoria.js: as
// notas por semitons, a escala maior pela sequência de letras, o campo
// harmônico pelos graus. Se as duas contas discordarem, uma das duas está
// errada e vale investigar — que é o ponto.
const PC = { 'Dó': 0, 'Ré': 2, 'Mi': 4, 'Fá': 5, 'Sol': 7, 'Lá': 9, 'Si': 11 };
const LETRAS = ['Dó', 'Ré', 'Mi', 'Fá', 'Sol', 'Lá', 'Si'];
const GRAUS_MAIOR = [0, 2, 4, 5, 7, 9, 11];
const mod12 = (n) => ((n % 12) + 12) % 12;

// "Fá♯" → { letra: 'Fá', pc: 6 }. Aceita ♯ ♭ # b.
function lerNota(txt) {
  const m = /^(Dó|Ré|Mi|Fá|Sol|Lá|Si)\s*(♯|#|♭|b)?$/.exec(String(txt).trim());
  if (!m) return null;
  const alt = m[2] === '♯' || m[2] === '#' ? 1 : (m[2] === '♭' || m[2] === 'b') ? -1 : 0;
  return { letra: m[1], pc: mod12(PC[m[1]] + alt) };
}
// Escreve a nota usando a LETRA pedida: a 3ª de Mi é Sol♯, nunca Lá♭.
function escrever(letra, pc) {
  const d = mod12(pc - PC[letra]);
  if (d === 0) return letra;
  if (d === 1) return letra + '♯';
  if (d === 11) return letra + '♭';
  if (d === 2) return letra + '♯♯';
  if (d === 10) return letra + '♭♭';
  return null;                         // alteração dupla para cima: não acontece aqui
}
// A escala maior, por letras consecutivas — o que garante a grafia certa.
function escalaMaiorIndep(tonicaTxt) {
  const t = lerNota(tonicaTxt);
  if (!t) return null;
  const i0 = LETRAS.indexOf(t.letra);
  return GRAUS_MAIOR.map((semi, i) => escrever(LETRAS[(i0 + i) % 7], mod12(t.pc + semi)));
}
const igual = (a, b) => {
  const x = lerNota(a), y = lerNota(b);
  return x && y ? (x.letra === y.letra && x.pc === y.pc) : String(a).trim() === String(b).trim();
};

let semanticas = 0, pulos = 0;
function conferirSentido(onde, q) {
  const marcada = q.opcoes[q.correta];
  const t = q.texto;
  let esperado = null, nota = '';

  let m;
  if ((m = /^Qual é a (\d)ª nota da escala de (.+?) maior\?$/.exec(t))) {
    const e = escalaMaiorIndep(m[2]);
    if (e) { esperado = e[Number(m[1]) - 1]; nota = 'grau ' + m[1] + ' de ' + m[2]; }
  } else if ((m = /^Qual é a 5ª justa de (.+?)\?$/.exec(t))) {
    const e = escalaMaiorIndep(m[1]);
    if (e) { esperado = e[4]; nota = '5ª justa de ' + m[1]; }
  } else if ((m = /^Quantos semitons tem uma (.+?)\?$/.exec(t))) {
    const tab = { '3ª menor': 3, '3ª maior': 4, '4ª justa': 5, '5ª justa': 7, '7ª menor': 10, 'oitava': 12 };
    if (tab[m[1]] !== undefined) { esperado = String(tab[m[1]]); nota = m[1]; }
  } else if ((m = /^Qual é o intervalo de (.+?) até (.+?)\?$/.exec(t))) {
    const a = lerNota(m[1]), b = lerNota(m[2]);
    const e = escalaMaiorIndep(m[1]);
    if (a && b && e) {
      const grau = e.findIndex((n) => igual(n, m[2]));
      const nomes = ['uníssono', '2ª maior', '3ª maior', '4ª justa', '5ª justa', '6ª maior', '7ª maior'];
      if (grau > 0) { esperado = nomes[grau]; nota = m[1] + ' → ' + m[2]; }
    }
  } else if ((m = /^Quantos semitons \(casas\) há entre (.+?) e (.+?)\?$/.exec(t))) {
    const a = lerNota(m[1]), b = lerNota(m[2]);
    if (a && b) { esperado = String(mod12(b.pc - a.pc)); nota = m[1] + ' → ' + m[2]; }
  } else if ((m = /^Qual nota fica um semitom acima de (.+?)\?$/.exec(t))) {
    const a = lerNota(m[1]);
    if (a) { esperado = m[1] + '#'; nota = 'um semitom acima de ' + m[1]; }
  } else if ((m = /^A forma de ([CAGED]), deslizada (\d+) casa\(s\) para cima, toca qual acorde maior\?$/.exec(t))) {
    const raiz = { C: 'Dó', A: 'Lá', G: 'Sol', E: 'Mi', D: 'Ré' }[m[1]];
    const alvo = mod12(PC[raiz] + Number(m[2]));
    // Aqui só o som importa (a cifra do app não distingue grafia), então
    // compara-se por altura e não por letra.
    const mk = lerNota(marcada);
    semanticas++;
    if (!mk || mk.pc !== alvo) {
      return erro(onde + ': ' + raiz + ' + ' + m[2] + ' semitons = altura ' + alvo + ', mas a marcada é "' + marcada + '"');
    }
    return;
  } else if ((m = /^Qual (?:nota fica na|nota é a) (\d)ª corda, casa (\d+)\?$/.exec(t))) {
    // Cordas soltas da 1ª à 6ª: Mi Si Sol Ré Lá Mi. A casa soma semitons.
    const SOLTAS = { 1: 4, 2: 11, 3: 7, 4: 2, 5: 9, 6: 4 };
    const alvo = mod12(SOLTAS[Number(m[1])] + Number(m[2]));
    const mk = lerNota(marcada);
    semanticas++;
    if (!mk || mk.pc !== alvo) return erro(onde + ': ' + m[1] + 'ª corda casa ' + m[2] + ' soa a altura ' + alvo + ', mas a marcada é "' + marcada + '"');
    return;
  } else if ((m = /^Qual é o nome da (\d)ª corda solta\?$/.exec(t))) {
    const SOLTAS_N = { 1: 'Mi', 2: 'Si', 3: 'Sol', 4: 'Ré', 5: 'Lá', 6: 'Mi' };
    esperado = SOLTAS_N[Number(m[1])]; nota = m[1] + 'ª corda solta';
  } else if ((m = /^Qual nota corresponde à cifra ([A-G])\?$/.exec(t))) {
    esperado = { A: 'Lá', B: 'Si', C: 'Dó', D: 'Ré', E: 'Mi', F: 'Fá', G: 'Sol' }[m[1]];
    nota = 'cifra ' + m[1];
  } else if ((m = /^Qual é a (primeira|segunda|terceira|quarta|quinta|sexta|sétima) nota de (.+?) maior\?$/.exec(t))) {
    const ord = ['primeira', 'segunda', 'terceira', 'quarta', 'quinta', 'sexta', 'sétima'].indexOf(m[1]);
    const e = escalaMaiorIndep(m[2]);
    if (e) { esperado = e[ord]; nota = m[1] + ' nota de ' + m[2]; }
  } else if ((m = /^Na forma de ([CAGED]), em qual corda fica a nota raiz/.exec(t))) {
    const corda = { C: 5, A: 5, G: 6, E: 6, D: 4 }[m[1]];
    esperado = corda + 'ª corda'; nota = 'raiz da forma de ' + m[1];
  }

  if (esperado === null) { pulos++; return; }
  semanticas++;
  if (!igual(marcada, esperado)) {
    erro(onde + ': ' + nota + ' deveria ser "' + esperado + '", mas a marcada é "' + marcada + '"');
  }
}

console.log('\n--- A RESPOSTA MARCADA ESTÁ CERTA? (teoria refeita do zero) ---');
for (const l of LICOES) {
  for (let s = 0; s < 400; s++) {
    let ps; try { ps = gerarQuiz(l.id, prngDe(s)); } catch { break; }
    (ps || []).forEach((q, i) => { if (q && Array.isArray(q.opcoes)) conferirSentido(l.id + ' semente ' + s + ' pergunta ' + i, q); });
  }
}
for (const tipo of NOMES_TIPOS) {
  for (let s = 0; s < 1200; s++) {
    let q; try { q = gerarPerguntaCaged(tipo, prngDe(s)); } catch { break; }
    if (q && Array.isArray(q.opcoes)) conferirSentido('caged/' + tipo + ' semente ' + s, q);
  }
}
// As mesmas contas valem para as perguntas DIGITADAS das 167 aulas. Elas já
// passam pelo validar-curso.mjs, mas aquele confere estrutura; errar a nota
// numa pergunta escrita à mão é tão fácil quanto errar num gerador, e mais
// difícil de notar, porque parece texto revisado.
const { MAPA, carregarNivel } = await import(pathToFileURL(RAIZ + '/js/curso/curriculo.js').href);
const niveisC = [];
for (const meta of MAPA) niveisC.push(await carregarNivel(meta.n));
let doCurso = 0;
for (const nv of niveisC) {
  for (const mod of nv.modulos || []) {
    for (const a of mod.aulas || []) {
      (a.quiz || []).forEach((q, i) => {
        if (q && Array.isArray(q.opcoes)) { doCurso++; conferirSentido(a.id + ' quiz ' + i, q); }
      });
      (a.blocos || []).forEach((b, i) => {
        if (b.t !== 'exercicio' || b.tipo !== 'perguntas') return;
        (b.perguntas || []).forEach((p, k) => {
          if (p && Array.isArray(p.opcoes)) { doCurso++; conferirSentido(a.id + ' bloco ' + i + ' pergunta ' + k, p); }
        });
      });
    }
  }
}
console.log('  recalculadas: ' + semanticas + ' · sem fórmula para conferir: ' + pulos);
console.log('  (inclui ' + doCurso + ' perguntas digitadas das aulas)');

console.log(`\nPerguntas geradas conferidas: ${conferidas} · Erros: ${erros}`);
process.exit(erros ? 1 : 0);
