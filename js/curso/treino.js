// TREINO DIÁRIO: padrões de mão direita e de mão esquerda, gerados.
//
// Por que gerado e não digitado
// -----------------------------
// Treino de técnica não é repertório: o que se pratica é o PADRÃO, e o padrão
// tem de mudar todo dia, senão a mão decora a sequência em vez de aprender o
// movimento. Digitar centenas de variações à mão garantiria erro — e erro de
// digitação num exercício ensina o movimento errado, que é pior do que não
// treinar. Aqui as combinações saem de uma regra, e scripts/conferir-treino.mjs
// toca cada uma no papel para conferir corda, casa e dedo.
//
// Sobre as referências clássicas
// ------------------------------
// O enquadramento da mão direita é o dos 120 estudos de mão direita de Mauro
// Giuliani (1781–1829), Op. 1: a mão esquerda alterna DÓ MAIOR e SOL COM
// SÉTIMA, e a direita percorre os padrões por cima. Isso é domínio público e
// está documentado. O que este arquivo NÃO faz é numerar as fórmulas de
// Giuliani: não achei fonte acessível que liste a digitação de cada uma, e
// citar "fórmula nº 7" sem conferir seria inventar. Os padrões aqui são
// gerados por combinação, e o texto diz exatamente isso.
//
// A mão esquerda usa as 24 permutações dos dedos 1-2-3-4 — a ginástica que
// Aguado, Carcassi e Carlevaro usam de formas diferentes. Permutação não é
// de ninguém: são as 24 ordens possíveis de quatro dedos.
//
// Nada aqui é transcrito de edição moderna. O repositório é público.

// ---------------------------------------------------------------------------
// MÃO DIREITA — o quadro harmônico de Giuliani
// ---------------------------------------------------------------------------
// Dó maior (x32010) e Sol com sétima (320001). O baixo de Dó é a 5ª corda na
// casa 3; o de Sol7 é a 6ª corda na casa 3. As três cordas agudas ficam para
// i, m e a: 3ª, 2ª e 1ª, nessa ordem — que é a correspondência usual.
export const QUADROS = [
  { acorde: 'C', baixo: [5, 3], agudas: { i: [3, 0], m: [2, 1], a: [1, 0] } },
  { acorde: 'G7', baixo: [6, 3], agudas: { i: [3, 0], m: [2, 0], a: [1, 1] } }
];

// Os padrões. Cada um é uma lista de TOQUES, e cada toque é um conjunto de
// dedos que soam juntos. ['p'] é o baixo sozinho; ['p','a'] é baixo e anelar
// no mesmo instante; ['i'] é o indicador sozinho.
//
// A lista é construída por regra, não digitada:
//   · subidas e descidas de i-m-a em todos os comprimentos
//   · idas e voltas (i m a m i), que é o que mais aparece em música
//   · alternâncias de dois dedos, a base do tremolo e da escala
//   · padrões com o polegar junto de um dedo (a "pinça")
function padroesMaoDireita() {
  const fora = [];
  const DEDOS = ['i', 'm', 'a'];

  // 1. Baixo seguido de um dedo só: o primeiro exercício de qualquer método.
  for (const d of DEDOS) fora.push({ nome: 'p ' + d, toques: [['p'], [d]], tipo: 'simples' });

  // 2. Baixo seguido de dois dedos, nas seis ordens possíveis.
  for (const a of DEDOS) for (const b of DEDOS) {
    if (a === b) continue;
    fora.push({ nome: 'p ' + a + ' ' + b, toques: [['p'], [a], [b]], tipo: 'duplo' });
  }

  // 3. Baixo e os três dedos, nas seis ordens possíveis. Aqui mora o arpejo
  //    clássico (p i m a) e o seu contrário (p a m i).
  for (const a of DEDOS) for (const b of DEDOS) for (const c of DEDOS) {
    if (a === b || b === c || a === c) continue;
    fora.push({ nome: 'p ' + a + ' ' + b + ' ' + c, toques: [['p'], [a], [b], [c]], tipo: 'arpejo' });
  }

  // 4. Ida e volta: o dedo do meio não repete na virada, senão a mão trava.
  //    i m a m e a m i m são os dois que mais aparecem no repertório.
  for (const [x, y, z] of [['i', 'm', 'a'], ['a', 'm', 'i']]) {
    fora.push({ nome: 'p ' + x + ' ' + y + ' ' + z + ' ' + y, toques: [['p'], [x], [y], [z], [y]], tipo: 'ida-e-volta' });
  }

  // 5. Alternância de dois dedos sobre um baixo: a base da escala (i m) e a
  //    preparação do tremolo (a m i).
  for (const [a, b] of [['i', 'm'], ['m', 'i'], ['m', 'a'], ['a', 'm']]) {
    fora.push({ nome: 'p ' + a + ' ' + b + ' ' + a + ' ' + b, toques: [['p'], [a], [b], [a], [b]], tipo: 'alternancia' });
  }
  fora.push({ nome: 'p a m i (tremolo)', toques: [['p'], ['a'], ['m'], ['i']], tipo: 'tremolo' });

  // 6. Pinça: polegar junto de um dedo. Treina o ataque simultâneo, que é
  //    outro movimento — e é o que segura a melodia com baixo embaixo.
  for (const d of DEDOS) {
    fora.push({ nome: 'p+' + d + ' depois os outros', toques: [['p', d], ...DEDOS.filter((x) => x !== d).map((x) => [x])], tipo: 'pinca' });
  }
  // 7. Acorde cheio: tudo junto, que é como um estudo de Giuliani começa.
  fora.push({ nome: 'p i m a juntos', toques: [['p', 'i', 'm', 'a']], tipo: 'bloco' });

  return fora;
}
export const PADROES_DIREITA = padroesMaoDireita();

// Um padrão vira compassos de tablatura: um compasso por acorde do quadro.
// O "dedo" que aparece embaixo da tablatura é o da MÃO DIREITA, porque é ele
// que está sendo treinado aqui.
export function compassosDireita(padrao, voltas = 2) {
  const fig = padrao.toques.length >= 5 ? 'colcheia' : padrao.toques.length >= 3 ? 'colcheia' : 'seminima';
  const compassos = [];
  for (let v = 0; v < voltas; v++) {
    for (const q of QUADROS) {
      const notas = padrao.toques.map((toque) => ({
        pos: toque.map((d) => (d === 'p' ? q.baixo : q.agudas[d])),
        fig,
        dedo: toque.join('')
      }));
      compassos.push({ acorde: q.acorde, notas });
    }
  }
  return compassos;
}

// ---------------------------------------------------------------------------
// MÃO ESQUERDA — as 24 permutações de 1-2-3-4
// ---------------------------------------------------------------------------
// Quatro dedos, quatro casas consecutivas. A permutação diz a ORDEM em que os
// dedos descem. 1-2-3-4 é fácil; 1-3-2-4 e 4-2-3-1 é que separam quem tem
// independência de quem só tem força.
function permutacoes(lista) {
  if (lista.length <= 1) return [lista];
  const fora = [];
  lista.forEach((x, i) => {
    const resto = [...lista.slice(0, i), ...lista.slice(i + 1)];
    for (const p of permutacoes(resto)) fora.push([x, ...p]);
  });
  return fora;
}
export const PERMUTACOES = permutacoes([1, 2, 3, 4]);

// A permutação aplicada ao braço: uma posição (casa do dedo 1) e um caminho
// pelas cordas. Sobe da 6ª à 1ª e volta — ir e voltar é o que fixa, porque a
// descida usa um movimento diferente da subida.
export function compassosEsquerda(perm, casa, { cordas = [6, 5, 4, 3, 2, 1], voltar = true } = {}) {
  const caminho = voltar ? [...cordas, ...cordas.slice(0, -1).reverse()] : cordas;
  return caminho.map((corda) => ({
    notas: perm.map((dedo) => ({ pos: [[corda, casa + dedo - 1]], fig: 'colcheia', dedo: String(dedo) }))
  }));
}

// ---------------------------------------------------------------------------
// TRECHOS CLÁSSICOS — onde o padrão aparece na música
// ---------------------------------------------------------------------------
// Só obra de domínio público, e só o que dá para afirmar com segurança: a
// CADÊNCIA e a FORMA, escritas aqui como exercício de aplicação, não como
// transcrição de edição. Giuliani (1781–1829), Carulli (1770–1841), Sor
// (1778–1839) e Carcassi (1792–1853) morreram há mais de um século.
//
// Villa-Lobos (1887–1959) NÃO entra: no Brasil a proteção vai até 2029.
export const APLICACOES = [
  {
    id: 'giuliani-cadencia',
    titulo: 'A cadência de Giuliani',
    fonte: 'Mauro Giuliani (1781–1829), enquadramento do Op. 1',
    o_que: 'Dó maior e Sol com sétima alternando. É sobre estes dois acordes que os 120 estudos '
      + 'de mão direita acontecem: a mão esquerda quase não se move, e toda a atenção fica na direita.',
    acordes: [['C', [-1, 3, 2, 0, 1, 0]], ['G7', [3, 2, 0, 0, 0, 1]]]
  },
  {
    id: 'carulli-ciclo',
    titulo: 'O ciclo de Carulli',
    fonte: 'Ferdinando Carulli (1770–1841), cadência dos estudos iniciais',
    o_que: 'Dó, Lá menor, Ré menor, Sol com sétima, Dó. É a volta completa do campo harmônico '
      + 'de Dó maior, e quase todo estudo de método antigo começa por ela.',
    acordes: [['C', [-1, 3, 2, 0, 1, 0]], ['Am', [-1, 0, 2, 2, 1, 0]], ['Dm', [-1, -1, 0, 2, 3, 1]], ['G7', [3, 2, 0, 0, 0, 1]], ['C', [-1, 3, 2, 0, 1, 0]]]
  },
  {
    id: 'sor-menor',
    titulo: 'A cadência menor de Sor',
    fonte: 'Fernando Sor (1778–1839), cadência dos estudos em Mi menor',
    o_que: 'Mi menor, Lá menor, Si com sétima, Mi menor. A sensível (Ré sustenido, dentro do Si7) '
      + 'é o que faz o ouvido pedir o Mi menor de volta.',
    acordes: [['Em', [0, 2, 2, 0, 0, 0]], ['Am', [-1, 0, 2, 2, 1, 0]], ['B7', [-1, 2, 1, 2, 0, 2]], ['Em', [0, 2, 2, 0, 0, 0]]]
  }
];

// A aplicação vira tablatura: o padrão da mão direita tocado sobre cada acorde
// da cadência. É aqui que o exercício técnico vira música.
export function compassosAplicacao(aplicacao, padrao) {
  return aplicacao.acordes.map(([nome, forma]) => {
    // Da forma (6ª→1ª, -1 = não toca) saem o baixo e as três agudas.
    const tocadas = [];
    forma.forEach((casa, k) => { if (casa >= 0) tocadas.push([6 - k, casa]); });
    const baixo = tocadas.reduce((a, b) => (a[0] > b[0] ? a : b));   // a corda mais grave tocada
    const agudas = {
      i: tocadas.find((x) => x[0] === 3) || baixo,
      m: tocadas.find((x) => x[0] === 2) || baixo,
      a: tocadas.find((x) => x[0] === 1) || baixo
    };
    const fig = padrao.toques.length >= 3 ? 'colcheia' : 'seminima';
    return {
      acorde: nome,
      notas: padrao.toques.map((toque) => ({
        pos: toque.map((d) => (d === 'p' ? baixo : agudas[d])),
        fig,
        dedo: toque.join('')
      }))
    };
  });
}

// ---------------------------------------------------------------------------
// O TREINO DO DIA
// ---------------------------------------------------------------------------
// Determinístico pela data: o mesmo dia dá o mesmo treino (dá para voltar e
// continuar de onde parou), e dias seguidos dão treinos diferentes. Não é
// sorteio — é rodízio, para nenhum padrão ficar meses sem aparecer.
// Uma semente POR EIXO, e não um hash só deslocado.
//
// A primeira versão tirava os quatro índices do mesmo número com >>> 3,
// >>> 7 e >>> 11. Parecia independente e não era: os bits altos de um
// índice são os bits baixos do outro, então permutação e casa andavam
// juntas. Resultado medido pelo conferidor: num ano o rodízio da mão
// esquerda visitava 70 das 168 combinações, e as outras 98 nunca
// apareciam. Misturar o nome do eixo junto com a data desfaz a correlação.
function semente(diaISO, eixo) {
  let h = 2166136261;
  for (const c of String(eixo) + '|' + String(diaISO)) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  // Embaralhamento final (avalanche): sem isto, datas vizinhas ainda caem perto.
  h ^= h >>> 15; h = Math.imul(h, 2246822507) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 3266489909) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

export function treinoDoDia(diaISO, { bpm = 60 } = {}) {
  const padrao = PADROES_DIREITA[semente(diaISO, 'direita') % PADROES_DIREITA.length];
  const perm = PERMUTACOES[semente(diaISO, 'permutacao') % PERMUTACOES.length];
  // Casa 1 a 7: mais acima o braço fica estreito e a mão de quem começa não
  // alcança quatro casas confortavelmente mais abaixo da 1.
  const casa = 1 + (semente(diaISO, 'casa') % 7);
  const aplicacao = APLICACOES[semente(diaISO, 'aplicacao') % APLICACOES.length];
  return {
    dia: diaISO,
    bpm,
    direita: {
      id: 'md-' + PADROES_DIREITA.indexOf(padrao),
      titulo: 'Mão direita · ' + padrao.nome,
      padrao,
      // Texto curto de propósito: isto é lido com o violão na mão. A ressalva
      // sobre a numeração fica no comentário do topo deste arquivo e no README,
      // não ocupando quatro linhas da tela toda vez.
      fonte: 'Giuliani (1781–1829), enquadramento do Op. 1: Dó maior e Sol7 alternando.',
      compassos: compassosDireita(padrao),
      comoFazer: [
        'A mão esquerda só segura o acorde. Toda a atenção é na direita.',
        'Cada dedo toca sempre a mesma corda: i na 3ª, m na 2ª, a na 1ª.',
        'Comece devagar o bastante para ouvir cada nota separada.',
        'Só suba o andamento depois de um minuto inteiro sem tropeço.'
      ]
    },
    esquerda: {
      id: 'me-' + perm.join('') + '-' + casa,
      titulo: 'Mão esquerda · dedos ' + perm.join('-') + ', a partir da casa ' + casa,
      perm, casa,
      fonte: 'Uma das 24 ordens possíveis dos dedos 1-2-3-4.',
      compassos: compassosEsquerda(perm, casa),
      comoFazer: [
        'Um dedo por casa: 1 na casa ' + casa + ', 2 na ' + (casa + 1) + ', 3 na ' + (casa + 2) + ', 4 na ' + (casa + 3) + '.',
        'Deixe o dedo que já desceu APOIADO enquanto o próximo desce. É isso que treina a independência.',
        'Mão direita alternando i e m, sem parar.',
        'Suba da 6ª corda até a 1ª e volte.'
      ]
    },
    aplicacao: {
      id: aplicacao.id,
      titulo: 'Na música · ' + aplicacao.titulo,
      fonte: aplicacao.fonte,
      o_que: aplicacao.o_que,
      compassos: compassosAplicacao(aplicacao, padrao),
      comoFazer: [
        'O mesmo padrão de mão direita de hoje, agora sobre a cadência inteira.',
        'A mão esquerda muda de acorde; a direita não muda nada.',
        'Troque de acorde sem parar o andamento — mesmo que o acorde saia sujo.'
      ]
    }
  };
}
