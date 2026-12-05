// Meu Plano de Estudos: rotina do dia com cronômetro, plano semanal editável,
// metas e histórico de sessões. Rota #/plano.
import { ROTINAS, rotinaPorId, DIAS, DIAS_CURTO, SEMANA_PADRAO, METAS_SUGERIDAS, exercicioDoDia } from '../curso/plano.js';
import { Config, Pratica, Sessoes } from '../db.js';
import { hojeISO, comecarPratica, pararPratica, minutosTexto } from '../pratica.js';
import { icone, botaoIcone } from '../icones.js';
import { treinoDoDia } from '../curso/treino.js';
import { desenharTab, eventosDaTab } from '../musica/tablatura.js';
import { criarTocador } from '../curso/audio.js';

function el(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

const C_SEMANA = 'plano.semana';
const C_METAS = 'plano.metas';
const C_SESSAO = 'plano.sessaoAtual';   // blocos marcados da sessão em andamento
const C_EXERC = 'exercicios.registro'; // mesma gaveta que a Central de Exercícios usa

// Datas dos últimos n dias, da mais antiga para a mais recente.
function ultimosDias(n) {
  const fora = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    fora.push({ iso: hojeISO(d), diaSemana: d.getDay(), num: d.getDate() });
  }
  return fora;
}

export function montar(raiz, ir) {
  let encerrada = false;
  let cronometro = null;
  let inicio = null;
  const tela = el('main', 'tela plano-tela');
  raiz.append(tela);

  // Um tocador e um metrônomo para a tela inteira: vários blocos de treino
  // dividem os dois, e dois contextos de áudio abertos ao mesmo tempo é o
  // caminho certo para o som picotar no celular.
  const tocador = criarTocador();
  let metro = null;            // { parar() } do metrônomo em andamento
  let tocandoQual = null;      // qual bloco está soando, para o botão voltar ao normal

  function pararSom() {
    tocador.parar();
    if (metro) { metro.parar(); metro = null; }
    tocandoQual = null;
  }

  // Metrônomo simples, construído sobre o mesmo contexto de áudio do tocador.
  // Não reusei js/views/metronomo.js porque aquilo é uma TELA inteira; aqui
  // só preciso do clique, e puxar a tela toda traria junto botões, estado e
  // layout que não cabem dentro de um bloco da rotina.
  function baterMetronomo(bpm, acentoCada = 0) {
    const ctx = tocador.contexto();
    if (!ctx) return null;
    let n = 0;
    const id = setInterval(() => {
      const forte = acentoCada && n % acentoCada === 0;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.frequency.value = forte ? 1600 : 1000;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(forte ? 0.5 : 0.3, ctx.currentTime + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.05);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.06);
      n++;
    }, 60000 / bpm);
    return { parar: () => clearInterval(id) };
  }

  function parar() {
    if (cronometro) { clearInterval(cronometro); cronometro = null; }
    pararSom();
    pararPratica();
  }

  // -------------------------------------------------------------------------
  // O TREINADOR DENTRO DO "HOJE"
  // -------------------------------------------------------------------------
  // Antes, um bloco de técnica era um link: saía do Hoje, abria a Central de
  // Exercícios e mostrava uma ficha de TEXTO (explicação, digitação escrita,
  // botão "registrei"). Nada tocava, nada se movia, e no meio da sessão você
  // perdia o cronômetro de vista. Agora o exercício acontece aqui: a
  // tablatura do dia, o som para ouvir o alvo antes de tentar, o metrônomo e
  // o registro — sem sair da aba.
  function montarTreino(parte, registro) {
    const caixa = el('div', 'treino');
    caixa.append(el('h3', 'treino-titulo', parte.titulo));
    caixa.append(el('p', 'treino-fonte', parte.fonte));
    if (parte.o_que) caixa.append(el('p', 'cartao-desc', parte.o_que));

    // A tablatura. Rola na horizontal porque uma cadência de cinco acordes
    // não cabe em 360px sem ficar ilegível — e ilegível não se pratica.
    const rola = el('div', 'rola-h');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    rola.append(svg);
    // `largura` define o viewBox, e é ele que decide o tamanho real do número
    // da casa na tela. Com o padrão (1000) a tablatura saía a 52% e o número
    // ficava com 7px — pequeno demais para ler com o violão na mão. Com 520,
    // que é a largura que ela ocupa, a escala vira 1:1 e o número sai nos
    // 14px de projeto. Dois compassos por linha: um por linha deixaria o
    // bloco da mão esquerda com onze linhas de altura.
    // Quantos compassos por linha: o alvo são ~11 notas por linha, que é o
    // que cabe em 520px sem os números se encostarem. Compasso de 4 notas
    // (mão esquerda) cabe 3 por linha; de 5 (arpejos), 2. Fixar em 2 deixava
    // o bloco da mão esquerda com quase 2000px de altura — duas telas e meia
    // para um exercício só, medido.
    const porCompasso = Math.max(1, parte.compassos[0].notas.length);
    const quebrar = Math.max(1, Math.round(11 / porCompasso));
    desenharTab(svg, { compassos: parte.compassos, dedos: true, quebrar, largura: 520 });
    // A classe entra DEPOIS: desenharTab faz svg.setAttribute('class', ...) e
    // sobrescreve o que estiver lá. Pôr antes não funcionava, e o resultado
    // era a tablatura herdando outro estilo e saindo pequena demais para ler.
    svg.classList.add('treino-tab');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Tablatura do exercício: ' + parte.titulo);
    caixa.append(rola);

    const eventos = eventosDaTab(parte.compassos);
    // Cada nota da tablatura é um <g class="tabl-nota" data-i="N">, e o N é a
    // ordem dentro do compasso. Como eventosDaTab devolve os eventos de todos
    // os compassos em sequência, a ordem no documento é a mesma — por isso dá
    // para destacar pela posição na lista.
    const notasSvg = () => [...svg.querySelectorAll('g.tabl-nota')];

    // Controles.
    const linha = el('div', 'treino-controles');
    const rotBpm = el('label', 'campo-bpm');
    rotBpm.append(el('span', '', 'BPM '));
    const inpBpm = document.createElement('input');
    inpBpm.type = 'number'; inpBpm.min = 40; inpBpm.max = 180; inpBpm.step = 4;
    inpBpm.value = (registro[parte.id] && registro[parte.id].bpm) || 60;
    inpBpm.className = 'campo-num';
    inpBpm.setAttribute('aria-label', 'Andamento em batidas por minuto');
    rotBpm.append(inpBpm);

    const btOuvir = el('button', 'botao-sec', '▶ Ouvir o padrão');
    const btMetro = el('button', 'botao-sec', '◌ Metrônomo');
    btMetro.setAttribute('aria-pressed', 'false');
    linha.append(rotBpm, btOuvir, btMetro);
    caixa.append(linha);

    const estado = el('p', 'feedback treino-estado', '');
    estado.setAttribute('aria-live', 'polite');
    caixa.append(estado);

    btOuvir.onclick = async () => {
      if (tocandoQual === parte.id) { pararSom(); btOuvir.textContent = '▶ Ouvir o padrão'; estado.textContent = ''; return; }
      pararSom();
      tocandoQual = parte.id;
      btOuvir.textContent = '■ Parar';
      estado.textContent = 'Ouça o alvo antes de tentar.';
      const alvos = notasSvg();
      await tocador.sequencia(eventos, {
        bpm: Number(inpBpm.value) || 60,
        // Enquanto as gravações chegam, o botão diz. Antes o som saía
        // sintetizado nesse intervalo e ninguém era avisado.
        aoCarregar: (carregando) => {
          if (carregando) { btOuvir.textContent = '⋯ preparando o som'; btOuvir.disabled = true; }
          else { btOuvir.disabled = false; btOuvir.textContent = '■ Parar'; }
        },
        // Destaca a nota que está soando: ver e ouvir juntos é o que ensina
        // qual dedo faz qual som.
        aoTocar: (i) => {
          alvos.forEach((n) => n.classList.remove('tocando'));
          if (alvos[i]) alvos[i].classList.add('tocando');
        },
        aoFim: () => {
          alvos.forEach((n) => n.classList.remove('tocando'));
          if (tocandoQual === parte.id) { tocandoQual = null; btOuvir.textContent = '▶ Ouvir o padrão'; estado.textContent = ''; }
        }
      });
    };

    btMetro.onclick = () => {
      if (metro) { metro.parar(); metro = null; btMetro.setAttribute('aria-pressed', 'false'); btMetro.textContent = '◌ Metrônomo'; return; }
      metro = baterMetronomo(Number(inpBpm.value) || 60, parte.compassos[0] ? parte.compassos[0].notas.length : 0);
      if (!metro) { estado.textContent = 'Não consegui ligar o som neste aparelho.'; return; }
      btMetro.setAttribute('aria-pressed', 'true');
      btMetro.textContent = '■ Parar o metrônomo';
    };

    // Como fazer: passos curtos, porque isto é lido com o violão na mão.
    const passos = el('ol', 'treino-passos');
    parte.comoFazer.forEach((p) => passos.append(el('li', '', p)));
    caixa.append(passos);

    // Registro, na mesma gaveta da Central — o histórico continua um só.
    const r = registro[parte.id] || { vezes: 0, bpm: null };
    const hist = el('p', 'legenda treino-hist', r.vezes
      ? 'Feito ' + r.vezes + ' vez(es)' + (r.bpm ? ' · melhor andamento: ' + r.bpm + ' BPM' : '')
      : 'Ainda não registrado.');
    const btReg = el('button', 'botao-principal', '✓ Pratiquei este');
    btReg.onclick = async () => {
      const atual = await Config.obter(C_EXERC, {});
      const antes = atual[parte.id] || { vezes: 0, bpm: null };
      const bpm = Number(inpBpm.value) || 60;
      atual[parte.id] = { vezes: (antes.vezes || 0) + 1, ultimo: hojeISO(), bpm: Math.max(antes.bpm || 0, bpm) };
      await Config.guardar(C_EXERC, atual);
      hist.textContent = 'Feito ' + atual[parte.id].vezes + ' vez(es) · melhor andamento: ' + atual[parte.id].bpm + ' BPM';
      estado.textContent = '✓ Registrado.';
      estado.className = 'feedback treino-estado certo';
    };
    caixa.append(hist, btReg);
    return caixa;
  }

  async function desenhar() {
    const hoje = new Date();
    const semana = await Config.obter(C_SEMANA, SEMANA_PADRAO);
    const metas = await Config.obter(C_METAS, []);
    const marcados = await Config.obter(C_SESSAO, {});
    const regExerc = await Config.obter(C_EXERC, {});
    const praticaTudo = await Pratica.todos();
    const sessoes = Object.values(await Sessoes.todos()).sort((a, b) => (a.em < b.em ? 1 : -1));
    if (encerrada) return;

    const doDia = semana[hoje.getDay()] || SEMANA_PADRAO[hoje.getDay()];
    const rotina = rotinaPorId(doDia.rotina);

    tela.innerHTML = '';
    const topo = el('header', 'topo');
    const voltar = botaoIcone('botao-texto', 'voltar', 'Início');
    voltar.onclick = () => ir('');
    topo.append(voltar, el('h1', 'titulo-tela', 'Meu Plano de Estudos'));
    tela.append(topo);

    // ------------------------------------------------ hoje
    const sec1 = el('section', 'grupo');
    sec1.append(el('h2', 'rotulo-grupo', DIAS[hoje.getDay()] + ' · ' + rotina.nome));
    sec1.append(el('p', 'dica', doDia.foco));

    const segHoje = praticaTudo[hojeISO()] || 0;
    const alvo = rotina.minutos * 60;
    const barra = el('div', 'plano-barra');
    const preenche = el('span');
    preenche.style.width = Math.min(100, Math.round((segHoje / alvo) * 100)) + '%';
    barra.append(preenche);
    sec1.append(barra);
    const contador = el('p', 'legenda', minutosTexto(segHoje) + ' de ' + rotina.minutos + ' min hoje');
    sec1.append(contador);

    // cronômetro
    const botoes = el('div', 'bloco-botoes');
    const bt = el('button', 'botao-principal');
    const rotular = () => { bt.textContent = ''; bt.append(icone(cronometro ? 'parar' : 'tocar'),
      document.createTextNode(cronometro ? ' Parar o cronômetro' : ' Começar a praticar')); };
    rotular();
    bt.onclick = async () => {
      if (cronometro) {
        parar();
        cronometro = null; rotular();
        await desenhar();
        return;
      }
      inicio = Date.now();
      comecarPratica();
      cronometro = setInterval(async () => {
        if (encerrada) return;
        const s = (praticaTudo[hojeISO()] || 0) + Math.floor((Date.now() - inicio) / 1000);
        contador.textContent = minutosTexto(s) + ' de ' + rotina.minutos + ' min hoje';
        preenche.style.width = Math.min(100, Math.round((s / alvo) * 100)) + '%';
      }, 1000);
      rotular();   // só agora cronometro existe, e o rótulo vira "Parar"
    };
    botoes.append(bt);
    const trocar = el('button', 'botao-sec', 'Trocar a rotina de hoje');
    trocar.onclick = () => escolherRotina(hoje.getDay());
    botoes.append(trocar);
    sec1.append(botoes);

    // blocos da rotina
    const jaEscolhidos = [];   // para o exercício secundário não repetir o principal
    rotina.blocos.forEach((b, i) => {
      const chave = hojeISO() + '.' + rotina.id + '.' + i;
      const feito = !!marcados[chave];
      const caixa = el('div', 'plano-bloco' + (feito ? ' feito' : ''));
      caixa.append(el('div', 'min', b.min + ' min'));
      const corpo = el('div', 'corpo');
      corpo.append(el('strong', '', b.titulo));
      corpo.append(el('span', 'cartao-desc', b.o_que));
      // Blocos de técnica abrem direto no exercício do dia, em vez de jogarem o
      // aluno na Central com a lista inteira para filtrar no meio da sessão.
      // Bloco com treino próprio: o exercício acontece AQUI, não em outra aba.
      // `treino` pode ser um nome só ou uma lista: nas rotinas curtas o mesmo
      // bloco carrega as duas mãos, porque praticar as duas TODO DIA é o
      // objetivo — e num dia de 20 minutos não existe bloco separado para cada.
      const treinosDoBloco = [];
      const doDia = b.treino ? treinoDoDia(hojeISO()) : null;
      const partes = doDia ? [].concat(b.treino).map((k) => doDia[k]).filter(Boolean) : [];
      const ex = (!partes.length && b.tipos) ? exercicioDoDia(b, { registro: regExerc, diaISO: hojeISO(), excluir: jaEscolhidos }) : null;
      if (partes.length) {
        // Os treinos entram no BLOCO, não na coluna do texto. O bloco é uma
        // linha de três colunas (minutos · texto · caixa de seleção), e em
        // 320px sobram 190px para o texto — medido. A tablatura e os botões
        // não cabem ali: "Ouvir o padrão" quebrava dentro do próprio botão.
        // Com flex-wrap no bloco, o treino desce para uma linha só dele, com
        // a largura inteira.
        partes.forEach((p) => treinosDoBloco.push(montarTreino(p, regExerc)));
      } else if (ex) {
        jaEscolhidos.push(ex.id);
        corpo.append(el('span', 'cartao-desc hoje-ex', 'Hoje: ' + ex.nome + ' · ' + ex.minutos
          + ' min · ' + ex.dificuldade + '. Escolhido no rodízio, entre os que você menos praticou.'));
        const l = el('button', 'link-aula', 'Abrir: ' + ex.nome);
        l.onclick = () => ir('exercicios/' + ex.id);
        corpo.append(l);
      } else if (b.rota) {
        const l = el('button', 'link-aula', 'Abrir a ferramenta');
        l.onclick = () => ir(b.rota);
        corpo.append(l);
      }
      caixa.append(corpo);
      const cx = document.createElement('input');
      cx.type = 'checkbox'; cx.checked = feito;
      cx.setAttribute('aria-label', 'Concluí: ' + b.titulo);
      cx.onchange = async () => {
        const m = await Config.obter(C_SESSAO, {});
        if (cx.checked) m[chave] = true; else delete m[chave];
        await Config.guardar(C_SESSAO, m);
        caixa.classList.toggle('feito', cx.checked);
      };
      // O rótulo em volta é o que dá os 44px de alvo; a caixinha fica com 22.
      const alvo = el('label', 'cx-alvo');
      alvo.append(cx);
      caixa.append(alvo);
      // Depois da caixa de seleção: com flex-wrap, cada treino cai numa linha
      // própria, ocupando o bloco inteiro.
      treinosDoBloco.forEach((t) => caixa.append(t));
      sec1.append(caixa);
    });
    tela.append(sec1);

    // ------------------------------------------------ registrar sessão
    const sec2 = el('section', 'grupo');
    sec2.append(el('h2', 'rotulo-grupo', 'Registrar a sessão de hoje'));
    sec2.append(el('p', 'legenda', 'O registro é o que permite comparar semanas e perceber o progresso. '
      + 'Anote o que funcionou e o que ficou para a próxima.'));
    const ta = document.createElement('textarea');
    ta.className = 'campo-texto'; ta.rows = 3;
    ta.placeholder = 'O que estudei, andamentos atingidos, o que ficou para a próxima sessão…';
    const bs = el('button', 'botao-principal', 'Registrar sessão');
    const fb = el('p', 'feedback', '');
    bs.onclick = async () => {
      parar();
      const m = await Config.obter(C_SESSAO, {});
      const feitos = rotina.blocos.filter((b, i) => m[hojeISO() + '.' + rotina.id + '.' + i]).map((b) => b.titulo);
      await Sessoes.registrar({
        dia: hojeISO(), rotina: rotina.id, rotinaNome: rotina.nome,
        segundos: (await Pratica.segundosDoDia(hojeISO())),
        blocos: feitos, anotacao: ta.value
      });
      if (encerrada) return;
      fb.textContent = '✓ Sessão registrada.';
      fb.className = 'feedback certo';
      ta.value = '';
      setTimeout(() => { if (!encerrada) desenhar(); }, 600);
    };
    sec2.append(ta, bs, fb);
    tela.append(sec2);

    // ------------------------------------------------ semana
    const sec3 = el('section', 'grupo');
    sec3.append(el('h2', 'rotulo-grupo', 'Os últimos sete dias'));
    const grade = el('div', 'plano-semana');
    ultimosDias(7).forEach((d) => {
      const seg = praticaTudo[d.iso] || 0;
      const c = el('div', 'plano-dia' + (seg > 0 ? ' praticado' : '') + (d.iso === hojeISO() ? ' hoje' : ''));
      c.append(el('span', '', DIAS_CURTO[d.diaSemana]));
      c.append(el('span', 'n', String(Math.round(seg / 60))));
      c.title = d.iso + ': ' + minutosTexto(seg);
      grade.append(c);
    });
    sec3.append(grade);
    const total = ultimosDias(7).reduce((a, d) => a + (praticaTudo[d.iso] || 0), 0);
    const dias = ultimosDias(7).filter((d) => (praticaTudo[d.iso] || 0) > 0).length;
    sec3.append(el('p', 'legenda', 'Total da semana: ' + minutosTexto(total) + ' em ' + dias + ' dia(s). '
      + (dias >= 5 ? 'Regularidade boa: é ela que faz o progresso.' : 'Tente chegar a cinco dias por semana — regularidade rende mais que sessões longas.')));
    tela.append(sec3);

    // ------------------------------------------------ plano semanal
    const sec4 = el('section', 'grupo');
    sec4.append(el('h2', 'rotulo-grupo', 'Plano da semana'));
    sec4.append(el('p', 'legenda', 'Qual rotina e qual foco em cada dia. Toque num dia para mudar.'));
    DIAS.forEach((nome, i) => {
      const d = semana[i] || SEMANA_PADRAO[i];
      const r = rotinaPorId(d.rotina);
      const caixa = el('div', 'plano-bloco' + (i === hoje.getDay() ? ' feito' : ''));
      caixa.append(el('div', 'min', nome.slice(0, 3)));
      const corpo = el('div', 'corpo');
      corpo.append(el('strong', '', r.nome));
      corpo.append(el('span', 'cartao-desc', d.foco));
      caixa.append(corpo);
      const b = el('button', 'botao-sec sm', 'Mudar');
      b.onclick = () => escolherRotina(i);
      caixa.append(b);
      sec4.append(caixa);
    });
    const restaurar = el('button', 'botao-texto', 'Restaurar o plano padrão');
    restaurar.onclick = async () => { await Config.guardar(C_SEMANA, SEMANA_PADRAO); if (!encerrada) desenhar(); };
    sec4.append(restaurar);
    tela.append(sec4);

    // ------------------------------------------------ metas
    const sec5 = el('section', 'grupo');
    sec5.append(el('h2', 'rotulo-grupo', 'Minhas metas'));
    if (!metas.length) sec5.append(el('p', 'legenda', 'Nenhuma meta ainda. Uma meta boa é verificável: dá para responder sim ou não.'));
    metas.forEach((m, i) => {
      const caixa = el('div', 'plano-bloco' + (m.feita ? ' feito' : ''));
      const cx = document.createElement('input');
      cx.type = 'checkbox'; cx.checked = !!m.feita;
      cx.setAttribute('aria-label', 'Meta cumprida');
      cx.onchange = async () => {
        const lista = await Config.obter(C_METAS, []);
        lista[i].feita = cx.checked;
        lista[i].em = new Date().toISOString();
        await Config.guardar(C_METAS, lista);
        if (!encerrada) desenhar();
      };
      const alvoMeta = el('label', 'cx-alvo');
      alvoMeta.append(cx);
      caixa.append(alvoMeta);
      const corpo = el('div', 'corpo');
      corpo.append(el('strong', '', m.texto));
      if (m.prazo) corpo.append(el('span', 'cartao-desc', 'Prazo: ' + m.prazo));
      caixa.append(corpo);
      const x = botaoIcone('botao-texto', 'fechar');
      x.setAttribute('aria-label', 'Remover meta');
      x.onclick = async () => {
        const lista = await Config.obter(C_METAS, []);
        lista.splice(i, 1);
        await Config.guardar(C_METAS, lista);
        if (!encerrada) desenhar();
      };
      caixa.append(x);
      sec5.append(caixa);
    });

    const nova = el('div', 'grupo');
    const inp = document.createElement('input');
    inp.type = 'text'; inp.className = 'campo-busca'; inp.placeholder = 'Nova meta verificável…';
    const inpP = document.createElement('input');
    inpP.type = 'date'; inpP.className = 'campo-num'; inpP.style.width = '150px';
    inpP.setAttribute('aria-label', 'Prazo da meta');
    const add = el('button', 'botao-sec', 'Adicionar meta');
    add.onclick = async () => {
      const texto = inp.value.trim();
      if (!texto) return;
      const lista = await Config.obter(C_METAS, []);
      lista.push({ texto, prazo: inpP.value || '', feita: false, criada: new Date().toISOString() });
      await Config.guardar(C_METAS, lista);
      if (!encerrada) desenhar();
    };
    nova.append(inp, inpP, add);
    sec5.append(nova);

    const sug = el('details', 'grupo');
    sug.append(el('summary', 'rotulo-grupo', 'Sugestões de meta por nível'));
    METAS_SUGERIDAS.forEach((s) => {
      const b = el('button', 'chip', 'N' + s.nivel + ' · ' + s.texto);
      b.onclick = async () => {
        const lista = await Config.obter(C_METAS, []);
        lista.push({ texto: s.texto, prazo: '', feita: false, criada: new Date().toISOString() });
        await Config.guardar(C_METAS, lista);
        if (!encerrada) desenhar();
      };
      sug.append(b);
    });
    sec5.append(sug);
    tela.append(sec5);

    // ------------------------------------------------ histórico
    const sec6 = el('section', 'grupo');
    sec6.append(el('h2', 'rotulo-grupo', 'Histórico de sessões'));
    if (!sessoes.length) {
      sec6.append(el('p', 'legenda', 'Nenhuma sessão registrada ainda. Registre a de hoje no fim do estudo.'));
    } else {
      sec6.append(el('p', 'legenda', sessoes.length + ' sessão(ões) registrada(s).'));
      sessoes.slice(0, 15).forEach((s) => {
        const caixa = el('div', 'plano-bloco');
        caixa.append(el('div', 'min', s.dia.slice(8) + '/' + s.dia.slice(5, 7)));
        const corpo = el('div', 'corpo');
        corpo.append(el('strong', '', (s.rotinaNome || 'Sessão') + ' · ' + minutosTexto(s.segundos || 0)));
        if ((s.blocos || []).length) corpo.append(el('span', 'cartao-desc', 'Blocos: ' + s.blocos.join(', ')));
        if (s.anotacao) corpo.append(el('span', 'cartao-desc', s.anotacao));
        caixa.append(corpo);
        sec6.append(caixa);
      });
    }
    tela.append(sec6);
    window.scrollTo(0, 0);
  }

  async function escolherRotina(dia) {
    tela.innerHTML = '';
    const topo = el('header', 'topo');
    const voltar = botaoIcone('botao-texto', 'voltar', 'Plano');
    voltar.onclick = desenhar;
    topo.append(voltar, el('h1', 'titulo-tela', DIAS[dia]));
    tela.append(topo);
    tela.append(el('p', 'dica', 'Escolha a rotina deste dia da semana. Você pode mudar quando quiser.'));

    const semana = (await Config.obter(C_SEMANA, SEMANA_PADRAO)).slice();
    if (encerrada) return;

    ROTINAS.forEach((r) => {
      const c = el('button', 'cartao' + (semana[dia] && semana[dia].rotina === r.id ? ' exerc-cartao feito' : ''));
      c.append(el('h3', 'cartao-nome', r.nome));
      c.append(el('p', 'cartao-desc', r.para));
      const selos = el('div', 'aula-selos');
      r.blocos.forEach((b) => selos.append(el('span', 'selo-aula disc', b.min + ' min · ' + b.titulo)));
      c.append(selos);
      c.onclick = async () => {
        semana[dia] = { rotina: r.id, foco: (semana[dia] && semana[dia].foco) || SEMANA_PADRAO[dia].foco };
        await Config.guardar(C_SEMANA, semana);
        if (!encerrada) escolherRotina(dia);
      };
      tela.append(c);
    });

    const g = el('section', 'grupo');
    g.append(el('h2', 'rotulo-grupo', 'Foco deste dia'));
    const ta = document.createElement('textarea');
    ta.className = 'campo-texto'; ta.rows = 2;
    ta.value = (semana[dia] && semana[dia].foco) || '';
    const b = el('button', 'botao-principal', 'Salvar foco');
    b.onclick = async () => {
      semana[dia] = { rotina: (semana[dia] && semana[dia].rotina) || SEMANA_PADRAO[dia].rotina, foco: ta.value };
      await Config.guardar(C_SEMANA, semana);
      if (!encerrada) desenhar();
    };
    g.append(ta, b);
    tela.append(g);
    window.scrollTo(0, 0);
  }

  desenhar();
  return () => { encerrada = true; parar(); tocador.fechar(); };
}
