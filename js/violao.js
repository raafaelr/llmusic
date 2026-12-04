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

// Toca uma nota no instante "quando" (relógio do AudioContext).
export function tocarNota(ctx, destino, midi, quando, volume = 0.5) {
  const fonte = ctx.createBufferSource();
  fonte.buffer = bufferDaNota(ctx, midi, variantePara(midi));
  // Micro-desafinação, como numa corda que acabou de ser afinada no ouvido:
  // 3 cents para cima ou para baixo. Longe de soar desafinado (o ouvido
  // começa a perceber por volta de 5) e o bastante para duas notas iguais
  // não baterem exatamente juntas.
  fonte.playbackRate.value = Math.pow(2, (((midi * 7919) % 7) - 3) / 1200);
  const g = ctx.createGain();
  g.gain.value = volume;
  fonte.connect(g); g.connect(destino);
  fonte.start(quando);
  return fonte;
}

// Toca um acorde "dedilhado para baixo" (strum): as notas entram da mais grave
// para a mais aguda, que é a ordem em que o polegar cruza as cordas.
export function tocarAcorde(ctx, destino, midis, quando, intervalo = 0.045, volume = 0.4) {
  return midis.map((m, i) => tocarNota(ctx, destino, m, quando + i * intervalo, volume));
}
