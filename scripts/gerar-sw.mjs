// GERADOR DO SERVICE WORKER
//
// Por que isto existe: o sw.js guarda uma lista escrita à mão dos arquivos do
// app e um número de versão. Se eu criar um arquivo novo e esquecer de pôr na
// lista, o app quebra offline. Se eu mudar um arquivo e esquecer de subir a
// versão, o celular continua servindo o arquivo velho — e aí nem a correção
// chega, porque o cache antigo tem prioridade. Os dois erros são silenciosos:
// no computador tudo parece certo, e só no celular o app "morre".
//
// Este script tira os dois erros da mão humana. Ele varre a pasta do projeto,
// monta a lista sozinho e calcula a versão a partir do conteúdo dos arquivos:
// mudou qualquer byte, muda a versão. Não há etapa de build — o sw.js continua
// sendo um arquivo normal, legível e versionado no git. O script só escreve
// esse arquivo para mim.
//
// Como usar:
//   node scripts/gerar-sw.mjs            escreve o sw.js
//   node scripts/gerar-sw.mjs --conferir  só confere, sem escrever (para o CI)
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, resolve, sep } from 'node:path';

const RAIZ = resolve(process.argv.find((a) => !a.startsWith('--') && a !== process.argv[0] && a !== process.argv[1]) || process.cwd());
const SO_CONFERIR = process.argv.includes('--conferir');

// Pastas que nunca entram no cache.
// `www` é SAÍDA do empacotamento (scripts/preparar-web.sh), não fonte. Sem
// excluí-la, o sw.js listava cada arquivo duas vezes — 373 entradas em vez
// de 243 — e o celular baixaria tudo em dobro. Apareceu no momento em que as
// 116 gravações entraram e o número ficou grande o bastante para estranhar.
const PASTAS_FORA = new Set(['.git', '.github', 'node_modules', 'scripts', 'android', 'docs', 'ferramentas', 'www']);
// Os ícones do lançador só existem para o APK; o app web nunca os pede, e
// guardá-los offline seria peso morto.
const CAMINHOS_FORA = new Set(['icons/android']);
// Extensões que o app precisa ter offline.
// .ogg entrou junto com as amostras de violão: sem isto, as 116 gravações
// ficam fora do cache e o app perde o som real quando está offline — que é
// justamente o caso de uso de um app de estudo no celular.
const EXTENSOES = new Set(['.html', '.css', '.js', '.mjs', '.woff2', '.svg', '.png', '.webmanifest', '.json', '.ogg']);
// Arquivos soltos que não fazem parte do app.
const ARQUIVOS_FORA = new Set(['sw.js', 'package.json', 'package-lock.json', 'capacitor.config.json']);

// PESADOS E POUCO USADOS: ficam no cache SOB DEMANDA, não na instalação.
//
// js/vendor tem 2,6 MB — metade do app — e serve a uma tela só, a de importar
// partitura. Quem nunca importa nada baixava isso à toa na primeira abertura.
// Agora o service worker guarda esses arquivos na primeira vez que a tela de
// importar os pede; da segunda em diante funcionam offline como todo o resto.
// O preço é honesto e está dito na própria tela: a PRIMEIRA importação precisa
// de internet. Eles continuam entrando no cálculo da versão — mudou a
// biblioteca, muda a versão do app.
const SOB_DEMANDA = (rel) => rel.startsWith('js/vendor/');

function varrer(dir, achados = []) {
  for (const nome of readdirSync(dir).sort()) {
    const caminho = join(dir, nome);
    const rel = relative(RAIZ, caminho).split(sep).join('/');
    if (statSync(caminho).isDirectory()) {
      if (!PASTAS_FORA.has(nome) && !nome.startsWith('.') && !CAMINHOS_FORA.has(rel)) varrer(caminho, achados);
      continue;
    }
    if (ARQUIVOS_FORA.has(rel) || nome.startsWith('.')) continue;
    const ponto = nome.lastIndexOf('.');
    if (ponto < 0 || !EXTENSOES.has(nome.slice(ponto))) continue;
    achados.push(rel);
  }
  return achados;
}

// Arquivos que o gerador escreve e que, por isso, NÃO entram no cálculo da
// versão: se entrassem, escrever a versão mudaria o conteúdo, que mudaria a
// versão, que mudaria o conteúdo — o hash nunca assentaria. Eles continuam
// no cache offline; só ficam de fora da conta.
const GERADOS = new Set(['js/versao.js', 'versao.json']);

// A versão é a impressão digital do conteúdo de todos os arquivos juntos.
// Dois conteúdos iguais dão a mesma versão; um byte diferente dá outra.
function impressaoDigital(arquivos) {
  const h = createHash('sha256');
  for (const rel of arquivos) {
    if (GERADOS.has(rel)) continue;
    h.update(rel);
    h.update(readFileSync(join(RAIZ, rel)));
  }
  return h.digest('hex').slice(0, 12);
}

const arquivos = varrer(RAIZ);
const versao = 'llmusic-' + impressaoDigital(arquivos);

// index.html é o que o navegador pede quando você abre o app pela raiz,
// por isso './' entra na lista além do próprio arquivo.
const lista = ['./', ...arquivos.filter((r) => !SOB_DEMANDA(r)).map((r) => './' + r)];
const listaDemanda = arquivos.filter(SOB_DEMANDA).map((r) => './' + r);

const conteudo = `// Service worker: é o que faz o app funcionar sem internet.
// Na primeira visita ele guarda todos os arquivos abaixo no celular (o "cache").
// Depois disso, o app abre direto do cache, mesmo no modo avião.
//
// ATENÇÃO: este arquivo é GERADO. Não edite a lista nem a versão na mão —
// rode "node scripts/gerar-sw.mjs" depois de mudar qualquer arquivo do app.
// A versão abaixo é a impressão digital do conteúdo: mudou um byte, muda ela,
// e o celular troca o cache velho pelo novo sozinho.
//
// Arquivos no cache: ${lista.length} na instalação + ${listaDemanda.length} sob demanda
const VERSAO = '${versao}';

const ARQUIVOS = [
${lista.map((a) => "  '" + a + "'").join(',\n')}
];

// Estes NÃO são baixados na instalação: são pesados e servem só à tela de
// importar partitura. O service worker guarda cada um na primeira vez que ele
// é pedido de verdade. Por isso a primeira importação precisa de internet.
const SOB_DEMANDA = [
${listaDemanda.map((a) => "  '" + a + "'").join(',\n')}
];
const ehSobDemanda = (url) => SOB_DEMANDA.some((a) => url.endsWith(a.slice(1)));

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(VERSAO)
      .then((cache) => cache.addAll(ARQUIVOS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== VERSAO).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

// Para cada pedido de arquivo: primeiro procura no cache; se não achar, vai à internet.
self.addEventListener('fetch', (evento) => {
  if (evento.request.method !== 'GET') return;
  evento.respondWith(
    caches.match(evento.request, { ignoreSearch: true }).then((guardado) => {
      if (guardado) return guardado;
      return fetch(evento.request).then((resposta) => {
        // Guarda os pesados na primeira vez que forem realmente usados, para
        // a segunda importação já funcionar offline. Só o que veio inteiro e
        // sem erro: meia biblioteca no cache é pior do que nenhuma.
        if (resposta && resposta.ok && ehSobDemanda(evento.request.url)) {
          const copia = resposta.clone();
          caches.open(VERSAO).then((cache) => cache.put(evento.request, copia)).catch(() => {});
        }
        return resposta;
      }).catch(() => {
        if (evento.request.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});
`;

// Além do sw.js, o gerador escreve a versão em dois lugares:
//  - js/versao.js, que vai dentro do app (é o que o aparelho sabe de si);
//  - versao.json, publicado na web e lido pelo workflow do APK.
// É a comparação entre os dois que diz se há atualização.
const versaoJs = `// GERADO por scripts/gerar-sw.mjs. Não edite à mão.
// É a impressão digital do conteúdo do app — a mesma que nomeia o cache.
export const VERSAO_APP = '${versao}';
export const ARQUIVOS_APP = ${lista.length};
`;
const versaoJson = JSON.stringify({ versao, arquivos: lista.length }, null, 2) + '\n';

const destino = join(RAIZ, 'sw.js');
const atual = (() => { try { return readFileSync(destino, 'utf8'); } catch { return ''; } })();

const atualJs = (() => { try { return readFileSync(join(RAIZ, 'js/versao.js'), 'utf8'); } catch { return ''; } })();
const atualJson = (() => { try { return readFileSync(join(RAIZ, 'versao.json'), 'utf8'); } catch { return ''; } })();

if (SO_CONFERIR) {
  if (atual === conteudo && atualJs === versaoJs && atualJson === versaoJson) {
    console.log(`sw.js está em dia (${lista.length} arquivos, versão ${versao}).`);
    process.exit(0);
  }
  console.error('sw.js está DESATUALIZADO. Rode: node scripts/gerar-sw.mjs');
  // Mostra o que mudou, para o erro ser útil e não só um "não bate".
  const naLista = new Set((atual.match(/'\.\/[^']*'/g) || []).map((s) => s.slice(1, -1)));
  const novos = lista.filter((a) => !naLista.has(a));
  const sumidos = [...naLista].filter((a) => !lista.includes(a));
  if (novos.length) console.error('  faltam no cache: ' + novos.join(', '));
  if (sumidos.length) console.error('  não existem mais: ' + sumidos.join(', '));
  if (!novos.length && !sumidos.length) console.error('  a lista está certa, mas o conteúdo mudou: falta subir a versão.');
  process.exit(1);
}

writeFileSync(destino, conteudo);
writeFileSync(join(RAIZ, 'js/versao.js'), versaoJs);
writeFileSync(join(RAIZ, 'versao.json'), versaoJson);
console.log(`sw.js, js/versao.js e versao.json gerados: ${lista.length} arquivos, versão ${versao}.`);
