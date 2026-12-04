// CONFERE O CONTRASTE DAS CORES, NOS DOIS TEMAS, NA TELA DE VERDADE
//
// Por que este script foi reescrito
// ---------------------------------
// A versão anterior lia os tokens do CSS e conferia uma lista de pares
// escrita à mão (`texto` sobre `fundo`, `suave` sobre `superficie`...). Ela
// dizia "Contraste em dia nos dois temas" enquanto as capas de nível tinham
// texto a 3,92:1 — abaixo do mínimo da WCAG. O motivo é simples e vale
// aprender: a lista conferia as capas só contra `--vl-marfim`, e os dois
// textos pequenos da capa (`.capa-obj`, `.capa-conta`) usam
// `--vl-cinza-papel`. O par que falhava não estava na lista.
//
// Nenhuma lista escrita à mão vai conter o par que ninguém pensou em
// escrever. Pior: para saber que `.capa-obj` fica em cima de `.capa-nivel`,
// não basta ler o CSS — essa relação só existe quando a página monta. E
// `opacity` num elemento pai derruba o contraste de tudo que está dentro,
// o que arquivo nenhum revela.
//
// Então agora o script abre o app num navegador de verdade, nos dois temas,
// percorre cada elemento que tem texto e mede o que o olho vai ver: a cor
// efetiva do texto e a cor efetiva do fundo atrás dele, já com as opacidades
// de todos os pais multiplicadas e compostas.
//
// Alvos (WCAG 2.1):
//   4.5  texto normal (critério 1.4.3)
//   3.0  texto grande — 24px, ou 18,66px em negrito (critério 1.4.3)
//   3.0  borda de campo e de botão (critério 1.4.11)
//
// O que este script NÃO faz, de propósito: não confere estado de foco, nem
// :hover, nem :active, porque só o estado de repouso é renderizado. E só
// alcança as telas que abrem sem dado nenhum salvo — as que ficarem vazias
// são listadas na saída, porque o pecado do conferidor anterior foi cobrir
// menos do que anunciava.
//
// Limitação conhecida: em HTML, o fundo é procurado subindo pelos pais. Um
// elemento posicionado que cubra outro sem ser seu pai não é visto. Em SVG
// isso é a regra e não a exceção, então ali o navegador é consultado por
// ponto (ver fundoPintadoSob).
//
// Uso: node scripts/conferir-contraste.mjs [caminho-do-repo]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, join, extname } from 'node:path';

const RAIZ = resolve(process.argv[2] || process.cwd());

// O navegador é obrigatório. Se faltar, o script FALHA em vez de avisar:
// passo que só avisa no CI é passo que ninguém lê, e foi exatamente assim
// que o 3,92:1 sobreviveu a meses de commits verdes.
// Carregado por `require` e não por `import`: num módulo ESM, o `import()`
// ignora o NODE_PATH, então um playwright instalado globalmente não é
// encontrado. `createRequire` acha nos dois casos — local e global.
let chromium;
try {
  const req = (await import('node:module')).createRequire(import.meta.url);
  ({ chromium } = req('playwright'));
} catch {
  console.error('ERRO: playwright não está instalado, e sem navegador não há como medir.');
  console.error('      npm i -D playwright && npx playwright install chromium');
  process.exit(1);
}

/* ---------------- servidor estático mínimo (sem dependência) -------------- */
const TIPOS = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json'
};
const servidor = createServer(async (req, res) => {
  const caminho = decodeURIComponent(req.url.split('?')[0]);
  const arquivo = join(RAIZ, caminho === '/' ? 'index.html' : caminho);
  // Não serve nada fora do repositório.
  if (!arquivo.startsWith(RAIZ)) { res.writeHead(403).end(); return; }
  try {
    const dados = await readFile(arquivo);
    res.writeHead(200, { 'Content-Type': TIPOS[extname(arquivo)] || 'application/octet-stream' });
    res.end(dados);
  } catch { res.writeHead(404).end('404'); }
});
await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
const BASE = 'http://127.0.0.1:' + servidor.address().port;

/* --------- as rotas: todas as do roteador, lidas do próprio main.js ------- */
// Lidas do arquivo, e não digitadas aqui, para que uma tela nova entre na
// conferência sozinha. Se o formato do mapa TELAS mudar, o script reclama.
const main = await readFile(join(RAIZ, 'js/main.js'), 'utf8');
const bloco = main.slice(main.indexOf('const TELAS = {'), main.indexOf('};', main.indexOf('const TELAS = {')));
const ROTAS = [...bloco.matchAll(/^\s*'([a-z-]*)':/gm)].map((m) => m[1]);
if (ROTAS.length < 20) {
  console.error('ERRO: achei só ' + ROTAS.length + ' rotas no mapa TELAS de js/main.js.');
  console.error('      O formato mudou? Sem a lista certa, a conferência cobre menos do que diz cobrir.');
  process.exit(1);
}
// Uma aula de verdade: a tela de aula só tem conteúdo com um identificador.
ROTAS.push('aula/n1.1.1');

/* ------------------------------- a medição -------------------------------- */
// Roda dentro da página: só lá existe o DOM montado e o estilo computado.
const MEDIR = () => {
  const num = (s) => (s.match(/[\d.]+/g) || []).map(Number);
  // "rgb(1, 2, 3)" e "rgba(1, 2, 3, .5)" → [r, g, b, a]
  const cor = (s) => { const n = num(s); return n.length >= 3 ? [n[0], n[1], n[2], n.length > 3 ? n[3] : 1] : null; };
  const compor = (frente, atras) => {
    const a = frente[3];
    return [0, 1, 2].map((i) => frente[i] * a + atras[i] * (1 - a)).concat(1);
  };

  // Todas as paradas de cor de um gradiente. Um gradiente não tem "a" cor,
  // então o contraste é medido contra a parada mais desfavorável.
  const paradasDe = (img) => [...img.matchAll(/rgba?\([^)]+\)/g)].map((m) => cor(m[0])).filter(Boolean);

  // O fundo efetivo atrás de um elemento: sobe a árvore até achar algo
  // opaco, compondo cada camada semitransparente que encontra no caminho.
  // É aqui que `opacity` num pai aparece — e era isso que o conferidor
  // antigo não tinha como ver.
  // Em SVG, quem pinta atrás de um texto é um IRMÃO, não um pai: o número do
  // dedo fica sobre a bolinha, e a bolinha é um <circle> ao lado, não em
  // volta. Subir pela árvore de pais ali dá a cor do cartão e inventa uma
  // falha que não existe — foi o que aconteceu na primeira execução deste
  // script, que acusou texto a 1,00:1 no dicionário. Então em SVG pergunta-se
  // ao navegador o que está debaixo do ponto, em ordem de pintura.
  // Por geometria, e não por `elementsFromPoint`: o hit-test do navegador
  // ignora quem tem `pointer-events: none`, e é justamente o caso dos
  // rótulos e das bolinhas dos diagramas. Em SVG, quem vem depois pinta por
  // cima, então o fundo do texto é a última forma anterior a ele cuja caixa
  // contém o centro do texto e que realmente pinta.
  const FORMAS = 'circle,ellipse,rect,path,polygon';
  function fundoPintadoSob(el) {
    const svg = el.ownerSVGElement;
    if (!svg) return null;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let achado = null;
    for (const n of svg.querySelectorAll(FORMAS)) {
      // Só o que é pintado ANTES do texto pode estar atrás dele.
      if (!(el.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_PRECEDING)) continue;
      const e = getComputedStyle(n);
      const f = cor(e.fill);
      const alfa = f ? f[3] * Number(e.fillOpacity || 1) * Number(e.opacity) : 0;
      if (!f || alfa < 0.999) continue;   // transparente ou meia-tinta: não serve de fundo
      const b = n.getBoundingClientRect();
      if (cx < b.left || cx > b.right || cy < b.top || cy > b.bottom) continue;
      achado = [f[0], f[1], f[2], 1];     // o último que passar é o de cima
    }
    return achado;
  }

  function fundosDe(el) {
    let pilha = [];
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const e = getComputedStyle(n);
      const op = Number(e.opacity);
      const img = e.backgroundImage;
      if (img && img !== 'none' && paradasDe(img).length) {
        // Guarda cada parada do gradiente como uma camada candidata.
        pilha.push({ camadas: paradasDe(img).map((c) => [c[0], c[1], c[2], c[3] * op]) });
      }
      const c = cor(e.backgroundColor);
      if (c && c[3] > 0) pilha.push({ camadas: [[c[0], c[1], c[2], c[3] * op]] });
      if (c && c[3] * op >= 0.999 && (!img || img === 'none')) break;
    }
    // O chão: o navegador pinta branco atrás de tudo.
    pilha.push({ camadas: [[255, 255, 255, 1]] });
    // Compõe de baixo para cima. Com gradiente, gera uma variante por parada.
    let resultados = [[255, 255, 255, 1]];
    for (let i = pilha.length - 2; i >= 0; i--) {
      const novas = [];
      for (const base of resultados) for (const camada of pilha[i].camadas) novas.push(compor(camada, base));
      resultados = novas.slice(0, 8); // não explode com vários gradientes
    }
    return resultados;
  }

  // A opacidade acumulada de todos os pais, que também apaga o texto.
  const opacidadeAte = (el) => {
    let o = 1;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
    return o;
  };

  const achados = [];
  const visto = new Set();
  // Uma assinatura por regra, não por elemento: 167 aulas numa lista geram
  // 167 elementos idênticos, e repetir o mesmo achado 167 vezes faz ninguém
  // ler a saída.
  // `className` num elemento de SVG é um SVGAnimatedString, não um texto:
  // imprimi-lo dá "[object SVGAnimatedString]". O atributo serve nos dois.
  const assinar = (el) => {
    const c = (el.getAttribute('class') || '').trim().replace(/\s+/g, '.');
    return el.tagName.toLowerCase() + (c ? '.' + c : '');
  };

  // A WCAG 1.4.3 isenta "componente de interface inativo" do mínimo de
  // contraste: desabilitado deve parecer indisponível. Mas isenção não é
  // desculpa para ilegível — quem usa precisa ler o rótulo para saber o que
  // está desabilitado. Então estes casos saem da contagem de falhas e vão
  // para uma lista própria, à vista. Descartar em silêncio é o que fez o
  // conferidor anterior anunciar mais cobertura do que tinha.
  const inativo = (el) => !!el.closest('[disabled],[aria-disabled="true"],.em-breve');

  for (const el of document.querySelectorAll('*')) {
    const e = getComputedStyle(el);
    if (e.visibility === 'hidden' || e.display === 'none') continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;

    // Só texto que é texto deste elemento, não dos filhos.
    const proprio = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const svgPintado = el.namespaceURI === 'http://www.w3.org/2000/svg' && el.tagName.toLowerCase() === 'text';

    if (proprio || svgPintado) {
      const base = cor(svgPintado ? e.fill : e.color);
      if (base) {
        const px = parseFloat(e.fontSize) || 16;
        const peso = parseInt(e.fontWeight, 10) || 400;
        // "texto grande" pela WCAG: 24px, ou 18,66px se for negrito.
        const alvo = px >= 24 || (px >= 18.66 && peso >= 700) ? 3 : 4.5;
        const op = opacidadeAte(el);
        const pintado = svgPintado ? fundoPintadoSob(el) : null;
        for (const fundo of (pintado ? [pintado] : fundosDe(el))) {
          const frente = compor([base[0], base[1], base[2], base[3] * op], fundo);
          achados.push({ tipo: 'texto', sel: assinar(el), frente, fundo, alvo, px, inativo: inativo(el), texto: el.textContent.trim().slice(0, 40) });
        }
      }
    }

    // Borda de campo e de botão: a WCAG 1.4.11 pede 3:1 para o contorno do
    // que se opera. Borda decorativa de cartão fica de fora — não delimita
    // nada que se clique, e exigir 3:1 dela deixaria a interface pesada.
    const operavel = /^(button|input|select|textarea)$/.test(el.tagName.toLowerCase());
    if (operavel && parseFloat(e.borderTopWidth) > 0) {
      const b = cor(e.borderTopColor);
      if (b && b[3] > 0) {
        const op = opacidadeAte(el);
        // A borda contrasta com o que está FORA do elemento, não com seu
        // próprio fundo: é por isso que o pai entra aqui.
        for (const fundo of fundosDe(el.parentElement || el)) {
          const frente = compor([b[0], b[1], b[2], b[3] * op], fundo);
          achados.push({ tipo: 'borda', sel: assinar(el), frente, fundo, alvo: 3, px: 0, inativo: inativo(el), texto: el.textContent.trim().slice(0, 40) });
        }
      }
    }
  }
  return { achados, elementos: document.querySelectorAll('*').length };
};

/* ------------------------- a conta da WCAG, aqui ------------------------- */
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const lum = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
const razao = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const hx = (rgb) => '#' + rgb.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

const navegador = await chromium.launch();
const falhas = new Map();   // assinatura+tema → o pior caso
const inativos = new Map(); // os isentos pela WCAG, listados mas não contados
let vazias = [], medidos = 0;

for (const tema of ['escuro', 'claro']) {
  const ctx = await navegador.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    // O service worker serve cache velho e mediria o app de ontem.
    serviceWorkers: 'block'
  });
  const pg = await ctx.newPage();
  for (const rota of ROTAS) {
    await pg.goto(BASE + '/#/' + rota, { waitUntil: 'load' });
    await pg.evaluate((t) => document.documentElement.setAttribute('data-tema', t), tema);
    // As telas leem o IndexedDB antes de desenhar; sem esta espera, mede-se
    // a tela vazia e o script aprova o que nunca viu.
    await pg.waitForTimeout(450);
    const { achados, elementos } = await pg.evaluate(MEDIR);
    if (elementos < 15) vazias.push(tema + ' #/' + rota + ' (' + elementos + ' elementos)');
    medidos += achados.length;
    for (const a of achados) {
      const r = razao(a.frente, a.fundo);
      if (r >= a.alvo) continue;
      const onde = a.inativo ? inativos : falhas;
      const chave = tema + '|' + a.tipo + '|' + a.sel;
      const antes = onde.get(chave);
      if (!antes || r < antes.r) {
        onde.set(chave, { r, tema, rota, ...a, fg: hx(a.frente), bg: hx(a.fundo) });
      }
    }
  }
  await ctx.close();
}
await navegador.close();
servidor.close();

/* --------------------------------- saída --------------------------------- */
console.log(`Medidos ${medidos} pares em ${ROTAS.length} rotas × 2 temas, a 390px.\n`);

// Tela que não desenhou nada não foi conferida. Dizer isso alto é o ponto:
// a falha anterior deste script foi cobrir menos do que anunciava.
if (vazias.length) {
  console.log('NÃO CONFERIDAS (a tela não desenhou nada; conteúdo pode depender de dado salvo):');
  for (const v of vazias) console.log('  · ' + v);
  console.log();
}

const linha = (f) => {
  const tipo = f.tipo === 'borda' ? 'borda' : Math.round(f.px) + 'px';
  return `${f.r.toFixed(2).padStart(5)} (alvo ${f.alvo})  [${f.tema}] ${f.sel}\n`
    + `        ${f.fg} sobre ${f.bg} · ${tipo} · #/${f.rota}${f.texto ? ' · "' + f.texto + '"' : ''}`;
};

// Isentos pela WCAG, mas ditos em voz alta: se um deles estiver ilegível
// demais, o rótulo não conta mais o que está desabilitado.
if (inativos.size) {
  console.log('ISENTOS (componente inativo, WCAG 1.4.3 — não contam como falha):');
  for (const f of [...inativos.values()].sort((a, b) => a.r - b.r)) console.log('  ' + linha(f));
  console.log();
}

if (!falhas.size) {
  console.log('Contraste em dia nos dois temas, medido na tela.');
  process.exit(0);
}

const lista = [...falhas.values()].sort((a, b) => a.r - b.r);
for (const f of lista) console.log('BAIXO ' + linha(f));
console.error(`\n${lista.length} caso(s) abaixo do alvo. Ajuste as cores em css/style.css.`);
process.exit(1);
