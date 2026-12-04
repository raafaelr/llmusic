// Validador do curso do LLMusic: estrutura, pré-requisitos, cobertura e blocos.
// Uso: node validar.mjs [/caminho/do/repo]
// Uso: node scripts/validar-curso.mjs [caminho-do-repo]  (padrão: pasta atual)
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const RAIZ = resolve(process.argv[2] || process.cwd());
const { MAPA, carregarNivel, auditar } = await import(pathToFileURL(RAIZ + '/js/curso/curriculo.js').href);

let erros = 0, avisos = 0;
const erro = (m) => { erros++; console.log('ERRO  ' + m); };
const aviso = (m) => { avisos++; console.log('aviso ' + m); };

const BLOCOS_OK = new Set(['p', 'h', 'h3', 'dica', 'aviso', 'def', 'lista', 'passos', 'erros', 'resumo', 'tabela',
  'comparar', 'pauta', 'tab', 'braco', 'acorde', 'figuras', 'compasso', 'violao', 'mao', 'postura', 'teclado',
  'semitons', 'ciclo', 'regua', 'metronomo', 'tocar', 'check', 'exercicio', 'ouvir', 'ir']);
const EX_OK = new Set(['identificar-nota', 'figura', 'nome-figura', 'corda', 'ouvido', 'perguntas']);
const FIG_OK = new Set(['semibreve', 'minima', 'seminima', 'colcheia', 'semicolcheia', 'fusa']);
const ROTAS = new Set(['', 'metronomo', 'afinador', 'braco', 'leitura', 'partituras', 'habitos', 'pacotes', 'caged',
  'teoria', 'ritmo', 'caged-aulas', 'importar', 'curso', 'aula', 'painel', 'auditoria', 'tecnicas', 'exercicios',
  'plano', 'repertorio', 'avaliacoes', 'tutor', 'materiais', 'jornada', 'dicionario']);

const niveis = [];
for (const meta of MAPA) niveis.push(await carregarNivel(meta.n));

const todasIds = new Set();
const porId = new Map();
for (const nv of niveis) {
  for (const m of nv.modulos || []) {
    for (const a of m.aulas || []) {
      if (todasIds.has(a.id)) erro('id repetido: ' + a.id);
      todasIds.add(a.id);
      porId.set(a.id, { a, m, nv });
    }
  }
}

const assuntosDoMapa = new Set(MAPA.flatMap((n) => n.modulos.flatMap((m) => m.assuntos)));

for (const [id, { a, m, nv }] of porId) {
  const onde = `${id} (${nv.n}.${m.id})`;
  if (!/^n\d+\.\d+\.\d+$/.test(id)) erro(onde + ': id fora do padrão nN.M.A');
  if (!id.startsWith('n' + nv.n + '.')) erro(onde + ': id não corresponde ao nível');
  if (!a.titulo) erro(onde + ': sem título');
  if (!a.objetivo) erro(onde + ': sem objetivo de aprendizagem');
  if (!Number.isFinite(a.minutos)) erro(onde + ': sem minutos');
  if (!Array.isArray(a.disciplinas) || !a.disciplinas.length) erro(onde + ': sem disciplinas');
  if (!Array.isArray(a.cobre) || !a.cobre.length) erro(onde + ': sem "cobre"');
  (a.cobre || []).forEach((c) => { if (!assuntosDoMapa.has(c)) erro(onde + ': cobre assunto inexistente no MAPA: "' + c + '"'); });
  (a.prereq || []).forEach((p) => { if (!porId.has(p)) erro(onde + ': prereq inexistente: ' + p); });
  if (!Array.isArray(a.blocos) || a.blocos.length < 5) erro(onde + ': menos de 5 blocos');
  if (!Array.isArray(a.quiz) || a.quiz.length < 4) erro(onde + ': quiz com menos de 4 perguntas');
  if (!a.pratica || !Array.isArray(a.pratica.itens) || !a.pratica.criterio) erro(onde + ': sem avaliação prática completa');

  // exigência pedagógica: visual + prática + fixação
  const tipos = (a.blocos || []).map((b) => b.t);
  const temVisual = tipos.some((t) => ['pauta', 'tab', 'braco', 'acorde', 'figuras', 'compasso', 'violao', 'mao', 'postura', 'teclado', 'semitons', 'ciclo', 'regua', 'tabela', 'comparar'].includes(t));
  const temPratica = tipos.some((t) => ['tocar', 'metronomo', 'check', 'exercicio', 'ouvir'].includes(t));
  const temFixacao = tipos.includes('exercicio');
  const temResumo = tipos.includes('resumo');
  const temErros = tipos.includes('erros');
  if (!temVisual) erro(onde + ': sem nenhuma representação visual');
  if (!temPratica) erro(onde + ': sem nenhuma atividade prática');
  if (!temFixacao) aviso(onde + ': sem exercício interativo de fixação');
  if (!temResumo) aviso(onde + ': sem resumo');
  if (!temErros) aviso(onde + ': sem erros comuns');

  (a.quiz || []).forEach((q, i) => {
    if (!q.texto) erro(onde + ' quiz ' + i + ': sem texto');
    if (!Array.isArray(q.opcoes) || q.opcoes.length < 3) erro(onde + ' quiz ' + i + ': menos de 3 opções');
    if (new Set(q.opcoes).size !== (q.opcoes || []).length) erro(onde + ' quiz ' + i + ': opções repetidas');
    if (!(q.correta >= 0 && q.correta < (q.opcoes || []).length)) erro(onde + ' quiz ' + i + ': índice correto inválido');
  });

  (a.blocos || []).forEach((b, i) => {
    const q = onde + ' bloco ' + i + ' (' + b.t + ')';
    if (!BLOCOS_OK.has(b.t)) erro(q + ': tipo de bloco desconhecido');
    if (b.t === 'exercicio') {
      if (!EX_OK.has(b.tipo)) erro(q + ': tipo de exercício desconhecido: ' + b.tipo);
      if (b.tipo === 'perguntas') {
        if (!Array.isArray(b.perguntas) || !b.perguntas.length) erro(q + ': sem perguntas');
        // O bloco percorre as perguntas em ordem e dá a volta: pedir mais
        // rodadas do que há perguntas faz a mesma pergunta aparecer duas vezes.
        const nq = (b.perguntas || []).length;
        if ((b.rodadas || 8) > nq) erro(q + ': ' + (b.rodadas || 8) + ' rodadas para ' + nq + ' perguntas (vão se repetir)');
        (b.perguntas || []).forEach((p, k) => {
          if (!Array.isArray(p.opcoes) || p.opcoes.length < 3) erro(q + ' pergunta ' + k + ': menos de 3 opções');
          // O bloco embaralha e mostra só as 6 primeiras: com mais de 6, a
          // resposta certa pode simplesmente não aparecer na tela.
          if ((p.opcoes || []).length > 6) erro(q + ' pergunta ' + k + ': ' + p.opcoes.length + ' opções, e só 6 são mostradas');
          if (new Set(p.opcoes).size !== p.opcoes.length) erro(q + ' pergunta ' + k + ': opções repetidas');
          if (!(p.correta >= 0 && p.correta < p.opcoes.length)) erro(q + ' pergunta ' + k + ': correta inválida');
          if (!p.explicacao) aviso(q + ' pergunta ' + k + ': sem explicação');
        });
      }
    }
    if (b.t === 'tabela') {
      const n = (b.cab || []).length;
      (b.linhas || []).forEach((l, k) => { if (n && l.length !== n) erro(q + ' linha ' + k + ': ' + l.length + ' células para ' + n + ' colunas'); });
    }
    if (b.t === 'tab') {
      (b.compassos || []).forEach((c, k) => {
        (c.notas || []).forEach((nt, j) => {
          if (nt.fig && !FIG_OK.has(nt.fig)) erro(q + ' c' + k + ' n' + j + ': figura inválida ' + nt.fig);
          (nt.pos || []).forEach((pp) => {
            if (!Array.isArray(pp) || pp.length !== 2) return erro(q + ' c' + k + ' n' + j + ': posição malformada');
            const [corda, casa] = pp;
            if (!(corda >= 1 && corda <= 6)) erro(q + ' c' + k + ' n' + j + ': corda ' + corda);
            if (!(casa >= 0 && casa <= 19)) erro(q + ' c' + k + ' n' + j + ': casa ' + casa);
          });
        });
      });
    }
    if (b.t === 'braco') {
      (b.notas || []).forEach((nt, j) => {
        if (!(nt.corda >= 1 && nt.corda <= 6)) erro(q + ' nota ' + j + ': corda ' + nt.corda);
        if (!(nt.casa >= 0 && nt.casa <= (b.casas || 12))) erro(q + ' nota ' + j + ': casa ' + nt.casa + ' fora de ' + (b.casas || 12));
      });
    }
    if (b.t === 'acorde') {
      (b.lista || [b]).forEach((ac, j) => {
        if (!Array.isArray(ac.cordas) || ac.cordas.length !== 6) erro(q + ' acorde ' + j + ': precisa de 6 cordas');
        (ac.cordas || []).forEach((c) => { if (!(c >= -1 && c <= 19)) erro(q + ' acorde ' + j + ': casa ' + c); });
      });
    }
    if (b.t === 'tocar') {
      (b.seq || []).forEach((p, j) => {
        const corda = Array.isArray(p) ? p[0] : p.corda;
        const casa = Array.isArray(p) ? p[1] : p.casa;
        if (p.midi === undefined && !(corda >= 1 && corda <= 6 && casa >= 0 && casa <= 19)) erro(q + ' seq ' + j + ': posição inválida');
      });
    }
    if (b.t === 'ir' && !ROTAS.has(String(b.rota).split('/')[0])) erro(q + ': rota inexistente "' + b.rota + '"');
    if (b.t === 'pauta' && b.txt) {
      b.txt.split('|').forEach((parte) => {
        parte.trim().split(/\s+/).filter(Boolean).forEach((tok0) => {
          const tok = tok0.replace(/~$/, '');
          const [alt, fig = 'q'] = tok.split('/');
          if (!/^[obqcsf]\.?$/.test(fig)) erro(q + ': figura "' + fig + '" em "' + tok0 + '"');
          if (alt !== 'z' && alt !== 'Z') {
            alt.split('+').forEach((nota) => {
              if (!/^[a-gA-G][#b]?-?\d$/.test(nota)) erro(q + ': nota "' + nota + '" em "' + tok0 + '"');
            });
          }
        });
      });
    }
  });
}

// pré-requisitos sem ciclos e sempre apontando para trás
for (const [id, { a }] of porId) {
  (a.prereq || []).forEach((p) => {
    const ordem = (x) => x.replace(/[^0-9.]/g, '').split('.').map(Number);
    const [an, am, aa] = ordem(id), [bn, bm, bb] = ordem(p);
    if (bn > an || (bn === an && (bm > am || (bm === am && bb >= aa)))) erro(id + ': prereq ' + p + ' não vem antes');
  });
}

// ---------------------------------------------------------------------------
// A RESPOSTA CERTA SEMPRE APARECE NA TELA
//
// Isto já esteve quebrado e passou despercebido por meses: o renderizador
// embaralhava as opções e mostrava só as seis primeiras. Nos exercícios de
// identificar nota na pauta são sete nomes para seis botões — uma rodada a
// cada sete não tinha resposta possível, e o app ainda dizia "✗ Era Ré" com
// um Ré que nunca esteve na tela.
//
// A validação de antes conferia só os blocos do tipo "perguntas", e conferia
// a quantidade de opções digitadas — não o que o renderizador mostra. Então
// não tinha como pegar este caso, que vem de uma lista CALCULADA.
//
// Agora o teste é direto: para cada lista de opções que o curso produz, e
// para cada resposta possível dentro dela, chama a mesma função que a tela
// chama e confere que a certa está entre as mostradas. Com embaralhamento
// determinístico, para o resultado não depender de sorte.
const { opcoesVisiveis } = await import(pathToFileURL(RAIZ + '/js/curso/blocos.js').href);

function conferirOpcoes(nome, lista) {
  const unicas = [...new Set(lista)];
  for (const certa of unicas) {
    // Vários embaralhamentos: um só poderia passar por acaso.
    for (let s = 0; s < 40; s++) {
      let x = s * 2654435761 + 1;
      const prng = () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; };
      const vistas = opcoesVisiveis(unicas, certa, 6, prng);
      if (!vistas.includes(certa)) {
        return erro(nome + ': a resposta "' + certa + '" não aparece entre as opções mostradas');
      }
      if (vistas.length > 6) return erro(nome + ': ' + vistas.length + ' opções mostradas (o máximo é 6)');
      if (new Set(vistas).size !== vistas.length) return erro(nome + ': opção repetida na tela');
    }
  }
}

// As listas que cada tipo de exercício monta, reproduzidas aqui a partir dos
// mesmos dados da aula. Se um tipo novo aparecer, EX_OK obriga a declará-lo,
// e esta lista também precisa crescer — por isso o erro no final.
const PC_NOTA = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const midiDeTexto = (t) => {
  const m = /^([a-g])(#|b)?(\d)$/.exec(t);
  return m ? 12 * (Number(m[3]) + 1) + PC_NOTA[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) : null;
};
const { nomeDaNota } = await import(pathToFileURL(RAIZ + '/js/leitura.js').href);
const NOME_FIGURA_V = { semibreve: 'Semibreve', minima: 'Mínima', seminima: 'Semínima', colcheia: 'Colcheia', semicolcheia: 'Semicolcheia', fusa: 'Fusa' };
const NOMES_CORDA_V = { 1: 'Mi (fina)', 2: 'Si', 3: 'Sol', 4: 'Ré', 5: 'Lá', 6: 'Mi (grossa)' };
const SEM_OPCOES = new Set(['ouvido']);   // só "Subiu" e "Desceu"

let blocosConferidos = 0;
for (const [id, { a }] of porId) {
  (a.blocos || []).forEach((b, i) => {
    if (b.t !== 'exercicio' || SEM_OPCOES.has(b.tipo)) return;
    const onde = id + ' bloco ' + i + ' (' + b.tipo + ')';
    let lista = null;
    if (b.tipo === 'identificar-nota') {
      const pool = b.notas || ['e4', 'f4', 'g4', 'a4', 'b4', 'c5', 'd5', 'e5'];
      const midis = pool.map(midiDeTexto);
      if (midis.some((m) => m === null)) return erro(onde + ': nota em formato desconhecido na lista');
      lista = midis.map(nomeDaNota);
    } else if (b.tipo === 'nome-figura') {
      lista = (b.figuras || ['semibreve', 'minima', 'seminima', 'colcheia', 'semicolcheia']).map((f) => NOME_FIGURA_V[f]);
      if (lista.some((x) => !x)) return erro(onde + ': figura sem nome conhecido');
    } else if (b.tipo === 'corda') {
      lista = (b.cordas || [1, 2, 3, 4, 5, 6]).map((c) => NOMES_CORDA_V[c]);
      if (lista.some((x) => !x)) return erro(onde + ': corda fora de 1 a 6');
    } else if (b.tipo === 'figura') {
      lista = ['4 tempos', '2 tempos', '1 tempo', '½ tempo', '¼ de tempo'];
    } else if (b.tipo === 'perguntas') {
      (b.perguntas || []).forEach((p, k) => conferirOpcoes(onde + ' pergunta ' + k, p.opcoes || []));
      blocosConferidos++;
      return;
    } else {
      return erro(onde + ': tipo de exercício sem conferência de opções — acrescente-o em validar-curso.mjs');
    }
    conferirOpcoes(onde, lista);
    blocosConferidos++;
  });
}

const aud = auditar(niveis);
console.log('\n--- Cobertura curricular ---');
console.log(`Opções conferidas em ${blocosConferidos} blocos de exercício.`);
aud.porNivel.forEach((n) => console.log(`Nível ${n.n}: ${n.feitos}/${n.total} assuntos (${n.pct}%) — ${n.titulo}`));
console.log(`TOTAL: ${aud.feitos}/${aud.total} (${aud.pct}%)`);
console.log(`\nAulas: ${porId.size} · Erros: ${erros} · Avisos: ${avisos}`);
process.exit(erros ? 1 : 0);
