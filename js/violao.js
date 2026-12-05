// Som de violão sintetizado (Karplus-Strong estendido), sem nenhum arquivo de áudio.
//
// A ideia básica: um pouco de ruído "gira" dentro de uma linha de atraso do
// tamanho de um período da nota, perdendo energia nos agudos a cada volta —
// como uma corda de verdade, em que o agudo morre antes do grave.
//
// POR QUE ISTO FOI REESCRITO
// --------------------------
// A versão anterior usava `N = Math.round(sr / f)`: o laço só aceitava
// comprimento inteiro em amostras, e a sobra virava erro de AFINAÇÃO. Medido:
// −8,9 cents no Si da 2ª corda solta, −9,2 no Mi da 1ª, −15,6 no Mi agudo e
// −32,8 cents no Si da casa 12 — um terço de semitom. Num app que ensina
// intervalo e tem afinador, a referência sonora estar baixa não é questão de
// gosto: ensina o ouvido errado.
//
// O conserto é o atraso fracionário. O laço agora tem uma parte inteira e um
// filtro passa-tudo que atrasa a fração restante, então o período fecha
// exatamente onde deveria. scripts/conferir-som.mjs mede a frequência que sai
// por autocorrelação — a mesma conta de um afinador — e exige menos de 2
// cents em toda a extensão do violão.
//
// O QUE MAIS MUDOU, PARA SOAR MENOS "ELÁSTICO" E MAIS "MADEIRA"
// -------------------------------------------------------------
// 1. Posição da palhetada. Tocar a 1/5 do comprimento da corda anula o 5º
//    harmônico — é por isso que tocar perto do cavalete é metálico e perto
//    da boca é redondo. Um filtro pente na excitação reproduz isso.
// 2. Perda dependente da corda. Corda grave é mais pesada e soa por mais
//    tempo; a aguda morre rápido. Antes eram dois valores fixos.
// 3. Caixa de ressonância (criarCorpo). Corda sozinha soa fina porque falta
//    o corpo do instrumento. São filtros realçando as regiões em que a caixa
//    de um violão clássico ressoa. É APROXIMAÇÃO por filtro, não a resposta
//    medida de um violão real — não existe gravação nenhuma neste projeto.

const cache = new Map();

export function frequencia(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

// Ruído determinístico: o mesmo violão em toda execução, e o conferidor pode
// medir o resultado. Math.random() deixaria o teste instável sem ganho nenhum
// — ninguém ouve a diferença entre dois ruídos.
function ruido(semente) {
  let x = semente >>> 0;
  return () => {
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    return (x / 4294967296) * 2 - 1;
  };
}

// O coração, como função pura: enche um Float32Array. Separado do navegador
// de propósito, para scripts/conferir-som.mjs poder medir a afinação sem
// precisar de AudioContext.
// As variantes existem para quebrar a repetição mecânica.
//
// Antes, o buffer de cada nota era gerado uma vez e reaproveitado: duas notas
// iguais seguidas eram a MESMA forma de onda, amostra por amostra (medido:
// diferença máxima 0,0000000000). Violão nenhum repete idêntico — o dedo cai
// um pouco diferente, mais perto ou mais longe do cavalete, com mais ou menos
// unha. É esse "efeito metralhadora" que o ouvido reconhece na hora como
// máquina, mesmo quando o timbre está bom.
//
// Três variantes bastam: o ouvido não conta até três, só percebe que não
// repetiu. Cada uma muda a posição da palhetada, o brilho do ataque e um
// pouco o volume.
export const VARIANTES = [
  { posicao: 0.170, brilho: 1.00, ganho: 1.00, unha: 0.055 },
  { posicao: 0.205, brilho: 0.88, ganho: 0.94, unha: 0.042 },
  { posicao: 0.235, brilho: 1.10, ganho: 0.98, unha: 0.065 }
];

export function renderNota(sr, midi, segundos = 2.4, { variante = 0 } = {}) {
  const v = VARIANTES[((variante % VARIANTES.length) + VARIANTES.length) % VARIANTES.length];
  const posicao = v.posicao;
  const f = frequencia(midi);
  // O atraso total do laço tem de valer um período exato. O filtro de média
  // (y = (x[n] + x[n-1]) / 2) já atrasa meia amostra, então ele é descontado.
  const D = sr / f - 0.5;
  if (D < 3) return new Float32Array(1);        // acima do alcance: nada a tocar
  const N = Math.floor(D);
  const frac = D - N;
  // Passa-tudo de 1ª ordem para a fração: atrasa `frac` amostra sem mexer no
  // volume de nenhuma frequência (é isso que "passa-tudo" quer dizer).
  const c = (1 - frac) / (1 + frac);

  const total = Math.floor(sr * segundos);
  const out = new Float32Array(total);
  const linha = new Float32Array(N + 1);

  // Excitação: ruído suavizado (dedo, não palheta de plástico) e depois o
  // filtro pente da posição da palhetada.
  const rnd = ruido(midi * 2654435761 + variante * 97 + 1);
  let ant = 0;
  // O brilho da variante muda o quanto o ruído é suavizado: mais suave = dedo
  // na polpa, mais cru = unha. É a diferença entre duas palhetadas da mesma
  // pessoa, não entre dois instrumentos.
  const sua = Math.min(0.9, Math.max(0.1, 0.5 / v.brilho));
  for (let i = 0; i <= N; i++) { ant = ant * sua + rnd() * (1 - sua); linha[i] = ant; }
  const atraso = Math.max(1, Math.round((N + 1) * posicao));
  const copia = Float32Array.from(linha);
  for (let i = 0; i <= N; i++) linha[i] = copia[i] - (i >= atraso ? copia[i - atraso] : 0);

  // Quanto a nota demora para morrer.
  //
  // O erro da primeira tentativa foi fixar a perda POR VOLTA do laço. Uma
  // nota aguda dá muito mais voltas por segundo que uma grave, então a mesma
  // perda por volta apagava o agudo em menos de meio segundo — medido: o Mi
  // da casa 12 chegava a 0,8% do ataque em 0,5 s, o que é um "plec", não um
  // violão.
  //
  // O certo é raciocinar em TEMPO: tau é quanto a nota leva para cair a 1/e
  // (uns 37%) do volume inicial. A corda grave é mais pesada e soa mais
  // tempo; a aguda morre antes — mas em segundos, não em voltas. A perda por
  // volta sai daí, e muda com a frequência sozinha.
  const t = Math.min(1, Math.max(0, (midi - 40) / 48));
  const tau = 3.2 - 2.1 * t;                      // 3,2 s no Mi grave, 1,1 s no agudo
  const perda = Math.exp(-1 / (f * tau));

  let p = 0, apAnt = 0, apSaidaAnt = 0, maximo = 0;
  for (let i = 0; i < total; i++) {
    const v = linha[p];
    out[i] = v;
    const prox = (p + 1) % (N + 1);
    // filtro de média (perde agudo a cada volta, como a corda real)
    const media = (v + linha[prox]) * 0.5 * perda;
    // passa-tudo: fecha a fração que falta do período
    const ap = c * media + apAnt - c * apSaidaAnt;
    apAnt = media; apSaidaAnt = ap;
    linha[p] = ap;
    p = prox;
    const a = Math.abs(v); if (a > maximo) maximo = a;
  }

  // Normaliza e tira o estalo do começo e do fim.
  const g = (maximo > 0 ? 0.6 / maximo : 1) * v.ganho;
  const fim = Math.floor(sr * 0.15);
  for (let i = 0; i < total; i++) {
    let m = g;
    if (i < 64) m *= i / 64;
    if (i > total - fim) m *= (total - i) / fim;
    out[i] *= m;
  }

  // O TRANSIENTE DA UNHA.
  //
  // Numa corda real a unha raspa e solta ANTES de a corda começar a vibrar:
  // é um estalo curto e brilhante, de uns 3 ms, que não tem altura definida.
  // Sem ele a nota "aparece" em vez de ser tocada, e é isso que mais entrega
  // que o som é sintetizado — mais do que o timbre da corda em si.
  //
  // Feito com ruído passado por uma diferença de primeira ordem (passa-alta
  // simples: realça o agudo, que é o que a unha tem) e decaimento rápido.
  // A subida de 0,3 ms evita que o salto do silêncio vire estouro no
  // alto-falante — unha é estalo, não clique de defeito.
  const rndU = ruido(midi * 40503 + variante * 7919 + 13);
  const nAtaque = Math.floor(sr * 0.012);
  const subida = Math.max(4, Math.floor(sr * 0.0003));
  let antU = 0;
  for (let i = 0; i < nAtaque && i < total; i++) {
    const n = rndU();
    const passaAlta = n - antU; antU = n;
    const env = Math.exp(-i / (sr * 0.0022)) * (i < subida ? i / subida : 1);
    out[i] += passaAlta * v.unha * env;
  }
  return out;
}

// Gera o buffer de áudio de uma nota. Guardado em cache por contexto e nota:
// gerar 2,4 s de áudio a cada toque travaria o celular numa escala rápida.
export function bufferDaNota(ctx, midi, variante = 0, segundos = 2.4) {
  const chave = ctx.sampleRate + ':' + midi + ':' + variante;
  if (cache.has(chave)) return cache.get(chave);
  const dados = renderNota(ctx.sampleRate, midi, segundos, { variante });
  const buf = ctx.createBuffer(1, dados.length, ctx.sampleRate);
  buf.getChannelData(0).set(dados);
  cache.set(chave, buf);
  return buf;
}

// Qual variante toca na próxima vez. Um contador POR NOTA, e não um sorteio:
// sorteio repete por acaso, e repetir é justamente o que se quer evitar. O
// contador garante que a mesma nota nunca sai igual duas vezes seguidas.
const proxima = new Map();
function variantePara(midi) {
  const n = (proxima.get(midi) || 0) % VARIANTES.length;
  proxima.set(midi, n + 1);
  return n;
}

// A CAIXA DO VIOLÃO.
//
// Uma corda esticada no ar soa fina e sem graça; o que dá "madeira" é a caixa
// ressoando. Aqui são quatro realces nas regiões onde a caixa de um violão
// clássico responde mais — o ar da boca por volta de 100 Hz, o tampo por
// volta de 200, e dois modos mais agudos — mais um corte no brilho acima de
// 5 kHz, que é onde a síntese soa artificial.
//
// Isto é APROXIMAÇÃO por filtro, não a resposta medida de um violão real.
// Dizer o contrário seria fingir funcionalidade que não existe aqui.
export function criarCorpo(ctx) {
  const faz = (freq, q, ganho, tipo = 'peaking') => {
    const b = ctx.createBiquadFilter();
    b.type = tipo; b.frequency.value = freq; b.Q.value = q;
    if (tipo === 'peaking' || tipo === 'highshelf') b.gain.value = ganho;
    return b;
  };
  const cadeia = [
    faz(102, 2.2, 6),     // ressonância do ar dentro da caixa (Helmholtz)
    faz(204, 2.6, 5),     // primeiro modo do tampo
    faz(400, 3.0, 3),     // segundo modo
    faz(2600, 1.2, -2),   // tira a aspereza do meio-agudo
    faz(5200, 0.7, -8, 'highshelf')   // brilho sintético fora
  ];
  for (let i = 0; i < cadeia.length - 1; i++) cadeia[i].connect(cadeia[i + 1]);
  // Um pouco de compensação: os realces somam volume.
  const saida = ctx.createGain();
  saida.gain.value = 0.62;
  cadeia[cadeia.length - 1].connect(saida);
  return { entrada: cadeia[0], saida };
}

// ---------------------------------------------------------------------------
// AMOSTRAS REAIS — violão nylon gravado, uma nota por arquivo
// ---------------------------------------------------------------------------
// Por que existem, depois de tanto trabalho na síntese: "metalizado" é a
// assinatura do Karplus-Strong, não um ajuste que faltou. O algoritmo modela
// uma corda esticada e o que sai é uma corda esticada. Afinação, decaimento,
// posição de palhetada, caixa de ressonância, variantes e transiente de unha
// melhoraram cada um a sua parte — e continuou não soando como violão,
// porque não é.
//
// As amostras são do soundfont Musyng Kite, CC BY-SA 3.0 (crédito e detalhes
// em audio/violao/LICENCA.md). Escolhido medindo contra a outra opção:
// soundfont GM às vezes estica UMA gravação para várias notas, e aí a nota
// aguda soa como a grave acelerada. Medido por correlação entre a nota n
// acelerada em um semitom e a nota n+1 — no FluidR3, 18 dos 48 pares eram a
// mesma gravação; no Musyng Kite, 1.
//
// A SÍNTESE NÃO FOI REMOVIDA, e é reserva de verdade: enquanto o arquivo da
// nota não chegou (primeira abertura, rede lenta, cache ainda vazio) ou se
// faltar, o som sai sintetizado. Nunca há silêncio por falta de arquivo.

// As zonas de corda do conjunto Meta Nylon Guitar.
//
// Por que isto importa mais do que parece: o mesmo Lá pode ser tocado na 5ª
// corda solta ou na 6ª casa 5, e num violão de verdade os dois NÃO soam
// iguais — corda mais grossa lê mais escura e mais grossa na mesma altura.
// Soundfont GM tem uma gravação por altura e ignora isso; aqui são seis
// zonas, uma por corda. Medido: a mesma nota em cordas vizinhas dá
// correlação de −0,09 a 0,43, ou seja, são gravações realmente distintas.
//
// A ordem do app é 1 = Mi fino, 6 = Mi grosso; o conjunto nomeia pela corda.
const ZONAS = {
  1: { nome: 'StringHighE', min: 64, max: 83 },
  2: { nome: 'StringB', min: 59, max: 77 },
  3: { nome: 'StringG', min: 55, max: 73 },
  4: { nome: 'StringD', min: 50, max: 68 },
  5: { nome: 'StringA', min: 45, max: 63 },
  6: { nome: 'StringLowE', min: 40, max: 59 }
};
// Só a camada de DEDILHADO. As outras duas do conjunto são de palheta, que é
// outra técnica: num app de violão clássico não se toca com palheta, e o app
// não tem notação de dinâmica que justificasse carregar o peso delas.
const CAMADA = 'Vel01Finger';
// Sustenido se escreve com "s" nos nomes de arquivo (As2 = Lá#2).
const PC_ARQ = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B'];

export const MIDI_MIN = 40, MIDI_MAX = 83;   // E2 a B5, o que o conjunto cobre

// Qual corda tocaria esta nota, quando quem chamou não disse.
// Escolhe a corda mais grave que alcança a nota sem subir muito o braço — é
// a primeira posição, que é onde a mão fica na maior parte do tempo.
function cordaProvavel(midi) {
  let melhor = null, menorCasa = 99;
  for (const c of [6, 5, 4, 3, 2, 1]) {
    const z = ZONAS[c];
    if (midi < z.min || midi > z.max) continue;
    const casa = midi - z.min;
    if (casa <= 4) return c;            // cabe na primeira posição: pronto
    if (casa < menorCasa) { menorCasa = casa; melhor = c; }
  }
  return melhor;
}

// O arquivo de uma nota numa corda. Devolve null quando não existe gravação
// (fora do alcance do conjunto), e aí a síntese cobre.
export function arquivoDaNota(midi, corda) {
  const c = (corda && ZONAS[corda] && midi >= ZONAS[corda].min && midi <= ZONAS[corda].max)
    ? corda : cordaProvavel(midi);
  if (!c) return null;
  const nota = PC_ARQ[midi % 12] + (Math.floor(midi / 12) - 1);
  return 'INSGuitarNylon_' + ZONAS[c].nome + '_' + CAMADA + '_' + nota + '_01.ogg';
}
// Todos os arquivos que o conjunto tem — usado pelo conferidor.
export function todosOsArquivos() {
  const fora = [];
  for (const c of [1, 2, 3, 4, 5, 6]) {
    const z = ZONAS[c];
    for (let m = z.min; m <= z.max; m++) {
      fora.push('INSGuitarNylon_' + z.nome + '_' + CAMADA + '_' + PC_ARQ[m % 12] + (Math.floor(m / 12) - 1) + '_01.ogg');
    }
  }
  return fora;
}

// Decodificado por contexto, com limite: as 116 gravações passam de 3 a 11 s
// cada, e decodificar todas de uma vez seriam centenas de megabytes de RAM.
// Guarda as últimas usadas e descarta as mais antigas.
const LIMITE_DECODIFICADO = 24;
const amostras = new WeakMap();    // ctx → Map(arquivo → AudioBuffer)
const carregando = new WeakMap();  // ctx → Map(arquivo → Promise)

function gaveta(mapa, ctx) {
  if (!mapa.has(ctx)) mapa.set(ctx, new Map());
  return mapa.get(ctx);
}

// NIVELAR AS GRAVAÇÕES.
//
// Medido no conjunto como ele vem: o pico vai de −9,0 dBFS (Fá#2 na 6ª corda)
// a −37,7 dBFS (Mi5 na 1ª). São 28,7 dB de diferença entre a nota mais forte e
// a mais fraca. Num violão real o Mi grave é mais forte que o agudo, mas não
// 29 dB — isso é inconsistência de nível de um conjunto cru, e o efeito é as
// notas agudas simplesmente desaparecerem no celular.
//
// Então cada gravação é escalada para o mesmo pico ao ser decodificada. É
// multiplicação em float sobre o áudio já decodificado: não reencoda nada e
// não perde qualidade (o arquivo no disco continua intocado). Nivelar amostra
// por amostra é o que todo sampler faz; o que não se pode é mexer no arquivo.
//
// O alvo é 0,6, o MESMO pico para onde a síntese normaliza — assim a reserva
// não entra mais alta nem mais baixa que a gravação, e a troca é imperceptível
// em volume.
const ALVO_PICO = 0.6;
function normalizar(buf) {
  let pico = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const x = buf.getChannelData(c);
    for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > pico) pico = v; }
  }
  if (pico <= 0) return;
  const g = ALVO_PICO / pico;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const x = buf.getChannelData(c);
    for (let i = 0; i < x.length; i++) x[i] *= g;
  }
}

// Carrega e decodifica. Falha em silêncio de propósito: a síntese cobre, e
// travar o estudo por um arquivo de áudio seria pior do que som menos bonito.
export function carregarAmostra(ctx, midi, corda) {
  const arq = arquivoDaNota(midi, corda);
  if (!arq) return Promise.resolve(null);
  const prontas = gaveta(amostras, ctx);
  if (prontas.has(arq)) return Promise.resolve(prontas.get(arq));
  const emCurso = gaveta(carregando, ctx);
  if (emCurso.has(arq)) return emCurso.get(arq);

  const p = fetch('./audio/violao/' + arq)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('HTTP ' + r.status))))
    // decodeAudioData com promessa não existe em WebView antigo; o callback
    // existe em todos. Daí as duas formas.
    .then((dados) => new Promise((ok, falhou) => {
      const ret = ctx.decodeAudioData(dados, ok, falhou);
      if (ret && ret.then) ret.then(ok, falhou);
    }))
    .then((buf) => {
      normalizar(buf);
      prontas.set(arq, buf);
      while (prontas.size > LIMITE_DECODIFICADO) prontas.delete(prontas.keys().next().value);
      emCurso.delete(arq);
      return buf;
    })
    .catch(() => { emCurso.delete(arq); return null; });

  emCurso.set(arq, p);
  return p;
}

// Carrega de uma vez o que uma peça ou exercício vai usar, para o primeiro
// toque já sair com som real. Aceita [midi] ou [[midi, corda]].
export function precarregar(ctx, notas) {
  const pares = notas.map((n) => (Array.isArray(n) ? n : [n, null]));
  const vistos = new Set(), fila = [];
  for (const [m, c] of pares) {
    const a = arquivoDaNota(m, c);
    if (a && !vistos.has(a)) { vistos.add(a); fila.push([m, c]); }
  }
  return Promise.all(fila.map(([m, c]) => carregarAmostra(ctx, m, c)));
}

// A caixa de ressonância fica aqui, uma por contexto, e vale SÓ para a
// síntese: a gravação já traz o corpo do instrumento dentro, e filtrar de
// novo embarraria o som.
const corpos = new WeakMap();
function corpoDe(ctx, destino) {
  let c = corpos.get(ctx);
  if (!c) { c = criarCorpo(ctx); corpos.set(ctx, c); c.ligados = new Set(); }
  if (!c.ligados.has(destino)) { c.saida.connect(destino); c.ligados.add(destino); }
  return c.entrada;
}

// Toca uma nota no instante "quando" (relógio do AudioContext).
export function tocarNota(ctx, destino, midi, quando, volume = 0.5, corda = null) {
  const fonte = ctx.createBufferSource();
  const arq = arquivoDaNota(midi, corda);
  const real = arq ? gaveta(amostras, ctx).get(arq) : null;
  if (real) {
    // Som gravado: vai direto, sem a caixa de filtros.
    fonte.buffer = real;
    const g = ctx.createGain();
    g.gain.value = volume;
    fonte.connect(g); g.connect(destino);
    fonte.start(quando);
    return fonte;
  }
  // Ainda não chegou: toca sintetizado AGORA e pede o arquivo para a próxima
  // vez. Quem está estudando não espera download.
  carregarAmostra(ctx, midi, corda);
  fonte.buffer = bufferDaNota(ctx, midi, variantePara(midi));
  // Micro-desafinação, como numa corda que acabou de ser afinada no ouvido:
  // 3 cents para cima ou para baixo. Longe de soar desafinado (o ouvido
  // começa a perceber por volta de 5) e o bastante para duas notas iguais
  // não baterem exatamente juntas.
  // A micro-desafinação vale só para a síntese: gravação de verdade já traz
  // a variação natural da corda, e mexer nela seria desafinar de propósito.
  fonte.playbackRate.value = Math.pow(2, (((midi * 7919) % 7) - 3) / 1200);
  const g = ctx.createGain();
  g.gain.value = volume;
  fonte.connect(g); g.connect(corpoDe(ctx, destino));
  fonte.start(quando);
  return fonte;
}

// Toca um acorde "dedilhado para baixo" (strum): as notas entram da mais grave
// para a mais aguda, que é a ordem em que o polegar cruza as cordas.
// Aceita [midi] ou [[midi, corda]]: o acorde dedilhado "para baixo" entra da
// corda mais grave para a mais aguda, que é a ordem em que o polegar cruza.
export function tocarAcorde(ctx, destino, notas, quando, intervalo = 0.045, volume = 0.4) {
  return notas.map((n, i) => {
    const [m, c] = Array.isArray(n) ? n : [n, null];
    return tocarNota(ctx, destino, m, quando + i * intervalo, volume, c);
  });
}
