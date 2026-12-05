// Configurações: aparência, acessibilidade e dados.
// Rota #/config.
//
// Regra desta tela: nada decorativo. Toda opção aqui muda alguma coisa de
// verdade e fica guardada no aparelho.
import { TEMAS, TAMANHOS, trocarTema, trocarTamanho, trocarMovimento, lerTema, lerTamanho, lerMovimento } from '../tema.js';
import { Config } from '../db.js';
import { deveConferir, ligarConferencia, abrirEspelho } from '../postura.js';
import { botaoIcone } from '../icones.js';

function el(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

export function montar(raiz, ir) {
  let encerrada = false;
  const tela = el('main', 'tela');
  raiz.append(tela);

  async function desenhar() {
    const tema = await lerTema();
    const tamanho = await lerTamanho();
    const semAnim = await lerMovimento();
    const meta = await Config.obter('habitos.meta', 15);
    const conferir = await deveConferir();
    if (encerrada) return;

    tela.innerHTML = '';
    const topo = el('header', 'topo');
    const voltar = botaoIcone('botao-texto', 'voltar', 'Início');
    voltar.onclick = () => ir('');
    topo.append(voltar, el('h1', 'titulo-tela', 'Configurações'));
    tela.append(topo);

    // ------------------------------------------------------------ aparência
    const sec1 = el('section', 'grupo');
    sec1.append(el('h2', 'rotulo-grupo', 'Tema'));
    sec1.append(el('p', 'dica', 'A escolha vale em todas as telas e fica guardada no aparelho.'));
    TEMAS.forEach((t) => {
      const c = el('button', 'cartao' + (tema === t.id ? ' cartao-destaque' : ''));
      const cab = el('div', 'tec-cab');
      cab.append(el('h3', 'cartao-nome', t.nome));
      if (tema === t.id) cab.append(el('span', 'tec-ok', 'em uso'));
      c.append(cab);
      c.append(el('p', 'cartao-desc', t.desc));
      c.onclick = async () => { await trocarTema(t.id); if (!encerrada) desenhar(); };
      sec1.append(c);
    });
    tela.append(sec1);

    // ------------------------------------------------------- tamanho da letra
    const sec2 = el('section', 'grupo');
    sec2.append(el('h2', 'rotulo-grupo', 'Tamanho da letra'));
    sec2.append(el('p', 'dica', 'Aumenta tudo junto: textos, botões e diagramas acompanham.'));
    const chips = el('div', 'chips');
    TAMANHOS.forEach((t) => {
      const b = el('button', 'chip' + (tamanho === t.id ? ' ativo' : ''), t.nome + (t.desc ? ' (' + t.desc + ')' : ''));
      b.setAttribute('aria-pressed', String(tamanho === t.id));
      b.onclick = async () => { await trocarTamanho(t.id); if (!encerrada) desenhar(); };
      chips.append(b);
    });
    sec2.append(chips);
    tela.append(sec2);

    // ------------------------------------------------------- acessibilidade
    const sec3 = el('section', 'grupo');
    sec3.append(el('h2', 'rotulo-grupo', 'Movimento'));
    const linha = el('label', 'config-linha');
    const cx = document.createElement('input');
    cx.type = 'checkbox'; cx.checked = !!semAnim;
    cx.onchange = async () => { await trocarMovimento(cx.checked); };
    linha.append(cx);
    const txt = el('div');
    txt.append(el('strong', '', 'Reduzir animações'));
    txt.append(el('span', 'cartao-desc', 'Desliga transições e deslizamentos. Se o seu celular já pede movimento reduzido, o app respeita isso sozinho.'));
    linha.append(txt);
    sec3.append(linha);
    tela.append(sec3);

    // ------------------------------------------------------------- meta
    const sec4 = el('section', 'grupo');
    sec4.append(el('h2', 'rotulo-grupo', 'Meta diária de prática'));
    sec4.append(el('p', 'dica', 'Usada na sequência de dias: um dia conta quando você passa desse tempo.'));
    const linhaMeta = el('div', 'campo-bpm');
    const inp = document.createElement('input');
    inp.type = 'number'; inp.className = 'campo-num'; inp.min = '5'; inp.max = '240'; inp.step = '5';
    inp.value = String(meta);
    inp.setAttribute('aria-label', 'Minutos por dia');
    const salvar = el('button', 'botao-sec sm', 'Salvar');
    const fb = el('span', 'feedback', '');
    salvar.onclick = async () => {
      const v = Math.max(5, Math.min(240, Number(inp.value) || 15));
      await Config.guardar('habitos.meta', v);
      if (encerrada) return;
      inp.value = String(v);
      fb.textContent = '✓ salvo'; fb.className = 'feedback certo';
    };
    linhaMeta.append(inp, el('span', '', 'minutos por dia'), salvar, fb);
    sec4.append(linhaMeta);
    tela.append(sec4);

    // ----------------------------------------------------------- postura
    const secP = el('section', 'grupo');
    secP.append(el('h2', 'rotulo-grupo', 'Postura'));
    secP.append(el('p', 'dica', 'Estudando sozinho, ninguém corrige a sua postura — e vício de postura '
      + 'não dói no primeiro mês, dói no segundo ano. O app lembra e deixa você olhar; '
      + 'ele não analisa a imagem da câmera.'));
    const linhaP = el('label', 'config-linha');
    const cxP = document.createElement('input');
    cxP.type = 'checkbox'; cxP.checked = !!conferir;
    cxP.onchange = async () => { await ligarConferencia(cxP.checked); };
    linhaP.append(cxP);
    const txtP = el('div');
    txtP.append(el('strong', '', 'Conferir a postura ao entrar no Modo Estudo'));
    txtP.append(el('span', 'cartao-desc', 'Cinco itens com desenho, antes de cada sessão.'));
    linhaP.append(txtP);
    secP.append(linhaP);
    const btEsp = botaoIcone('botao-sec', 'camera', 'Abrir o espelho agora');
    btEsp.onclick = () => abrirEspelho();
    secP.append(btEsp);
    tela.append(secP);

    // ------------------------------------------------------------- dados
    const sec5 = el('section', 'grupo');
    sec5.append(el('h2', 'rotulo-grupo', 'Seus dados'));
    sec5.append(el('p', 'dica', 'Progresso, sessões, avaliações, anotações e preferências ficam só neste aparelho, '
      + 'num banco local. Nada é enviado para servidor nenhum.'));
    const bts = el('div', 'bloco-botoes');
    const b1 = el('button', 'botao-principal', 'Atualizar e backup');
    b1.onclick = () => ir('atualizar');
    const b1b = el('button', 'botao-sec', 'Pacotes extras');
    b1b.onclick = () => ir('pacotes');
    const b2 = el('button', 'botao-sec', 'Biblioteca de Materiais');
    b2.onclick = () => ir('materiais');
    bts.append(b1, b1b, b2);
    sec5.append(bts);
    tela.append(sec5);

    // CRÉDITOS E LICENÇAS.
    //
    // As amostras de violão são CC0 (domínio público), então o crédito aqui
    // NÃO é obrigação de licença — é o certo a fazer. Os ícones Tabler são
    // MIT, que pede o aviso de copyright. Se algum dia entrar material com
    // licença que exija crédito visível, é aqui que ele vai: o APK vai para o
    // celular sem levar o repositório, e comentário no código não cumpre.
    const secL = el('section', 'grupo');
    secL.append(el('h2', 'rotulo-grupo', 'Créditos e licenças'));
    const creditos = [
      ['Som do violão', 'Gravações de violão clássico de nylon do conjunto Meta Open '
        + 'Sound (Meta Nylon Guitar), em domínio público pela licença CC0 1.0. Gravadas '
        + 'corda por corda: o mesmo Lá na 5ª solta e na 6ª casa 5 são gravações '
        + 'diferentes, como num instrumento de verdade. Camada de dedilhado.'],
      ['Ícones', 'Tabler Icons, de Paweł Kuna. Licença MIT.'],
      ['Exercícios de técnica', 'Padrões de mão direita no enquadramento do Op. 1 de '
        + 'Mauro Giuliani (1781–1829) e cadências de Carulli (1770–1841) e Sor '
        + '(1778–1839) — todos em domínio público. Os padrões são gerados por '
        + 'combinação, não reproduzidos de edição moderna.'],
      ['O programa', 'Código do LLMusic sob licença MIT.']
    ];
    creditos.forEach(([titulo, texto]) => {
      const d = el('div', 'cartao-estatico');
      d.append(el('h3', 'cartao-nome', titulo), el('p', 'cartao-desc', texto));
      secL.append(d);
    });
    // DIAGNÓSTICO DO SOM.
    //
    // Por que existe: o APK soou pior do que o mesmo app no navegador, e eu
    // não tinha como saber por quê — se o WebView não decodifica as
    // gravações, se elas não chegam, ou se o som saiu antes de carregarem.
    // Perguntar ao aparelho é a única resposta que não é chute. Mostra o que
    // mediu, com um botão que copia o texto para mandar.
    const secD = el('section', 'grupo');
    secD.append(el('h2', 'rotulo-grupo', 'Diagnóstico do som'));
    secD.append(el('p', 'cartao-desc', 'Se o violão soar artificial, toque aqui: '
      + 'o app tenta carregar uma gravação e diz exatamente o que aconteceu.'));
    const saidaD = el('pre', 'area-tab');
    saidaD.hidden = true;
    const btD = el('button', 'botao-sec', 'Testar o som do violão');
    btD.onclick = async () => {
      btD.disabled = true; btD.textContent = 'Testando…';
      const linhas = [];
      try {
        const V = await import('../violao.js');
        const arq = V.arquivoDaNota(45, 5);          // Lá da 5ª corda solta
        linhas.push('arquivo esperado: ' + arq);
        const r = await fetch('./audio/violao/' + arq);
        linhas.push('download: HTTP ' + r.status + ' · tipo ' + (r.headers.get('content-type') || '?'));
        const dados = await r.arrayBuffer();
        linhas.push('bytes recebidos: ' + dados.byteLength);
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        linhas.push('taxa do aparelho: ' + ctx.sampleRate + ' Hz');
        const buf = await new Promise((ok, falhou) => {
          const ret = ctx.decodeAudioData(dados.slice(0), ok, falhou);
          if (ret && ret.then) ret.then(ok, falhou);
        });
        linhas.push('DECODIFICOU: ' + buf.duration.toFixed(2) + ' s · '
          + buf.numberOfChannels + ' canal · ' + buf.sampleRate + ' Hz');
        linhas.push('→ as gravações funcionam neste aparelho.');
        ctx.close().catch(() => {});
      } catch (e) {
        linhas.push('FALHOU: ' + (e && e.message ? e.message : e));
        linhas.push('→ o som está saindo da síntese de reserva. É isto que preciso saber.');
      }
      saidaD.textContent = linhas.join('\n');
      saidaD.hidden = false;
      btD.disabled = false; btD.textContent = 'Testar de novo';
    };
    const btCopiaD = el('button', 'botao-texto', 'Copiar o resultado');
    btCopiaD.onclick = () => {
      const t = saidaD.textContent;
      if (!t) return;
      const naoDeu = () => {
        const sel = window.getSelection(); const rg = document.createRange();
        rg.selectNodeContents(saidaD); sel.removeAllRanges(); sel.addRange(rg);
        btCopiaD.textContent = 'Selecionei: copie à mão';
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t).then(() => { btCopiaD.textContent = 'Copiado'; }, naoDeu);
      } else naoDeu();
    };
    secD.append(btD, saidaD, btCopiaD);
    tela.append(secD);

    tela.append(secL);

    window.scrollTo(0, 0);
  }

  desenhar();
  return () => { encerrada = true; };
}
