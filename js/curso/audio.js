// Tocador de exemplos das aulas: nota solta, acorde, escala e trechos de partitura.
// Som: amostras de violão nylon gravado (audio/violao/, CC BY-SA 3.0) com a
// síntese de js/violao.js como reserva enquanto o arquivo da nota não chegou.
// Um tocador por tela: a tela cria com criarTocador() e chama fechar() ao sair.
import { tocarNota, tocarAcorde, precarregar } from '../violao.js';
import { VALOR } from '../musica/notacao.js';

export function criarTocador() {
  let ctx = null;
  let saida = null;
  let fontes = [];
  let timers = [];
  let tocandoAgora = false;
  // Contador de geração: cada sequência pega um número ao começar, e parar()
  // incrementa. Se o número mudou enquanto as gravações carregavam, a pessoa
  // desistiu e a sequência é abandonada. Trava booleana não serve aqui porque
  // a própria sequencia() chama parar() na primeira linha — foi o erro da
  // primeira tentativa deste conserto. Mesmo padrão que js/leitor.js usa para
  // ignorar o onend atrasado do speechSynthesis.
  let geracao = 0;
  let encerrado = false;   // a tela saiu enquanto carregava

  function ligar() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      saida = ctx.createGain();
      // VOLUME.
      //
      // Era 0.9, e com o volume de nota em 0.5 o pico que chegava no
      // alto-falante era −16 dBFS — treze decibéis abaixo do que um app
      // entrega. No celular, mesmo no volume máximo, o violão ficava baixo.
      // Medido, não estimado.
      //
      // Agora as gravações são niveladas em 0,6 de pico (ver normalizar(), em
      // js/violao.js) e esta etapa leva uma nota solta para −2,2 dBFS, medido
      // na saída da cadeia inteira. Acima disso o limitador começaria a atuar
      // sobre nota solta, e nota solta não deve ser comprimida.
      saida.gain.value = 2.6;

      // LIMITADOR, porque somar notas estoura.
      //
      // Um acorde de quatro notas simultâneas a 0,6 de pico soma mais de 1,0 e
      // vira estalo digital — o padrão "p i m a juntos" do treino faz
      // exatamente isso. Medido: +0,2 dBFS, ou seja, cortado.
      //
      // A primeira tentativa usou um DynamicsCompressor e NÃO resolveu: o
      // ataque mínimo útil dele é de milissegundos, e o ataque de uma corda é
      // mais rápido que isso — o pico passava antes de o compressor reagir.
      //
      // Aqui é uma CURVA, aplicada amostra por amostra, sem tempo de reação:
      // abaixo de 0,8 ela é a identidade (não mexe em nada, nota solta passa
      // intacta) e acima disso satura suavemente, sem nunca chegar a 1,0. É o
      // mesmo princípio de um limitador de fita: o que passa do teto encosta
      // em vez de bater.
      const limite = ctx.createWaveShaper();
      const N = 2048, T = 0.8, curva = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const x = (i / (N - 1)) * 2 - 1;          // -1 a +1
        const a = Math.abs(x);
        const y = a <= T ? a : T + (1 - T) * Math.tanh((a - T) / (1 - T));
        curva[i] = Math.sign(x) * y;
      }
      limite.curve = curva;
      limite.oversample = '4x';                   // menos distorção no agudo

      // A caixa de ressonância NÃO entra aqui: ela vale só para o som
      // sintetizado, e quem cuida disso é o js/violao.js. Amostra gravada já
      // tem o corpo do instrumento dentro — filtrar de novo embarraria.
      saida.connect(limite);
      limite.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function parar() {
    geracao++;
    fontes.forEach((f) => { try { f.stop(); } catch (e) { /* já parou */ } });
    fontes = [];
    timers.forEach(clearTimeout);
    timers = [];
    tocandoAgora = false;
  }

  // Toca uma nota (número MIDI do som real, não o escrito).
  function nota(midi, { volume = 0.55, quando = 0, corda = null } = {}) {
    const c = ligar();
    fontes.push(tocarNota(c, saida, midi, c.currentTime + quando, volume, corda));
  }

  // Toca várias notas juntas, levemente defasadas, como um dedilhado para baixo.
  // Aceita [midi] ou [[midi, corda]] — a corda escolhe a gravação certa.
  function acorde(notas, { volume = 0.42, quando = 0, intervalo = 0.05 } = {}) {
    const c = ligar();
    fontes.push(...tocarAcorde(c, saida, notas, c.currentTime + quando, intervalo, volume));
  }

  // Toca uma sequência de eventos no tempo. Cada evento:
  //   { midis: [..] | midi, fig: 'seminima', ponto: false, pausa: 'seminima' }
  // aoTocar(i) é chamado quando cada evento soa (para acender a nota na tela).
  // Devolve uma promessa que termina quando a sequência acaba.
  async function sequencia(eventos, { bpm = 72, aoTocar = null, aoFim = null, volume = 0.5, aoCarregar = null } = {}) {
    parar();
    const c = ligar();
    // ESPERA as gravações antes de tocar.
    //
    // Antes isto era disparado sem esperar, com o raciocínio de que esperar
    // deixaria um silêncio depois do toque no botão. O efeito real foi pior:
    // o primeiro toque saía SINTETIZADO, e quem aperta uma vez e julga o som
    // ouve a reserva, não o violão. Foi o que aconteceu — o APK pareceu ter
    // o som velho porque, na prática, tinha.
    //
    // Agora espera, e avisa na tela que está preparando. Um instante de
    // "preparando o som" é honesto; tocar o som errado sem dizer, não.
    // Pares [midi, corda] quando a origem sabe a corda (tablatura), midi
    // sozinho quando não sabe (pauta).
    const pedidos = eventos.flatMap((e) => {
      const ms = e.midis || (e.midi !== undefined ? [e.midi] : []);
      return ms.map((m, k) => [m, e.cordas ? e.cordas[k] : null]);
    });
    const minha = geracao;
    if (aoCarregar) aoCarregar(true);
    try { await precarregar(c, pedidos); } catch (e) { /* a síntese cobre */ }
    if (aoCarregar) aoCarregar(false);
    // Se parar() rodou enquanto carregava, a pessoa desistiu: não toca.
    if (minha !== geracao || encerrado) return;
    const seg = 60 / bpm;
    tocandoAgora = true;
    let t = 0.12;
    eventos.forEach((e, i) => {
      const d = (VALOR[e.fig || e.pausa || 'seminima'] || 1) * (e.ponto ? 1.5 : 1) * seg;
      if (!e.pausa) {
        const ms = (e.midis || [e.midi]).filter((m) => m !== undefined && m !== null);
        const cs = e.cordas || [];
        if (ms.length > 1) acorde(ms.map((m, k) => [m, cs[k] || null]), { quando: t, volume });
        else if (ms.length === 1) nota(ms[0], { quando: t, volume, corda: cs[0] || null });
      }
      if (aoTocar) timers.push(setTimeout(() => aoTocar(i, e), t * 1000));
      t += d;
    });
    return new Promise((ok) => {
      timers.push(setTimeout(() => {
        tocandoAgora = false;
        if (aoTocar) aoTocar(-1);
        if (aoFim) aoFim();
        ok();
      }, t * 1000 + 120));
    });
  }

  function fechar() {
    encerrado = true;
    parar();
    if (ctx) { ctx.close().catch(() => {}); ctx = null; }
  }

  return { nota, acorde, sequencia, parar, fechar, tocando: () => tocandoAgora, contexto: () => ctx };
}

// Afinação padrão (som real) da 1ª para a 6ª corda.
export const CORDAS_MIDI = [64, 59, 55, 50, 45, 40];
// Som real de uma posição no braço: corda 1 é a mais fina.
export const midiDaPosicao = (corda, casa) => CORDAS_MIDI[corda - 1] + casa;
// A partitura de violão soa uma oitava abaixo do escrito.
export const soaComoEscrito = (midiEscrito) => midiEscrito - 12;
