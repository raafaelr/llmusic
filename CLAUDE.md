# LLMusic — instruções para o Claude

App pessoal de estudo de violão clássico, do Rafael, dedicado às filhas Liz e Lívia.
PWA offline-first + APK Android. Repositório **público**. Tudo em **português**.

## Como trabalhar aqui

**Use a skill `ponytail` no nível `full` em toda tarefa de código.** A menor mudança
que resolve o problema inteiro. Reaproveite antes de criar. Não crie arquivo novo se
um existente pode abrigar o código. Não adicione dependência sem necessidade real.

Economia de contexto: leia só o que precisa, diffs pequenos, nada de relatório
gigante para tarefa simples.

Termine toda resposta dizendo **o que não foi verificado** e qual é o risco. Isso
importa mais do que parece: boa parte dos defeitos deste projeto foi achada medindo
(contraste calculado, pixel medido, digest de assinatura comparado), não olhando.

Não faça pela metade nem deixe "depois a gente faz". Se dá para fazer de uma vez, faça.

O dono do projeto está **aprendendo a programar** com ele. Comente o código em
português explicando *por que*, não *o que*. Não há etapa de build: o que está no
repositório é o que roda.

## Regras que não se negociam

- **Direito autoral.** Nunca comitar partitura, gravação ou material protegido. O
  repositório é público. Só domínio público ou licenciado. Em particular: nada dos
  PDFs do Henrique Pinto nem do arranjo "A neném do papai".
- **Nada de funcionalidade simulada.** Se algo exige tecnologia que não existe aqui,
  diga qual é a dependência e proponha algo viável. Não finja que funciona.
- **Nunca afirmar que o app avaliou uma execução por áudio** sem haver análise sonora
  de verdade implementada.
- **Não criar botão sem função.**
- **Sem dados pessoais, sem compartilhamento público, sem infraestrutura multiusuário.**
- **APK:** não mudar o identificador (`com.llmusic.app`), a chave de assinatura nem o
  mecanismo de atualização. Instalação por cima tem de preservar os dados.

## Arquitetura

JavaScript puro, ES modules, **sem framework e sem build**. ~110 arquivos `.js`.

- `js/main.js` — roteador por hash. O mapa `TELAS` liga rota → módulo. Cada tela
  exporta `montar(raiz, ir, arg)` e devolve uma função de desmontagem.
- `js/db.js` — IndexedDB v2. Gavetas: `config`, `pratica`, `progresso`, `sessoes`,
  `avaliacoes`. APIs: `Config`, `Pratica`, `Progresso`, `Sessoes`, `Avaliacoes`,
  `Backup.exportar/importar`.
- `js/curso/curriculo.js` — 8 níveis, 22 módulos, 167 aulas, 233 assuntos.
  `acharAula(id)`, `todasAsAulas(niveis)`, `carregarNivel(n)`.
- `js/curso/blocos.js` — vocabulário dos blocos de aula. Toda figura sai como
  `<figure class="bloco-fig emoldurado">`.
- `js/curso/treino.js` — treino diário GERADO: 26 padrões de mão direita no
  enquadramento do Op. 1 de Giuliani (Dó e Sol7 alternando, domínio público) e
  as 24 permutações dos dedos 1-2-3-4 da mão esquerda, mais cadências clássicas
  de domínio público para aplicar o padrão. `treinoDoDia(diaISO)` é rodízio
  determinístico — uma semente por eixo, senão os índices ficam correlacionados.
  Os exercícios acontecem DENTRO da aba Hoje (`js/views/plano.js`), com
  tablatura, som, metrônomo e registro; a Central de Exercícios continua como
  biblioteca de consulta.
- `js/curso/progresso.js` — `NOTA_MINIMA = 0.75`, `pedeViolao(aula)`, `proximaPratica()`.
- `js/musica/notacao.js` — gravação da pauta. Um espaço da pauta = `2 * H`. Cabeça de
  nota com a altura de um espaço, haste de 3,5 espaços, direção pela 3ª linha.
  Segue o *Behind Bars* (Gould).
- `js/musica/diagramas.js` — violão e mão. O violão é desenhado **em escala real**
  (1 mm = 0,9 unidade): escala 650 mm, corpo 487, bojos 278/243/368, pestana 52,
  boca 87. Trastes pela fórmula `1 - 2^(-n/12)`. A mão usa medidas antropométricas.
  `silhuetaViolao` é compartilhada com o diagrama de postura — mexeu nela, confira a postura.
- `js/nativo.js` — ponte com o Capacitor. `nativo()`, `plugin(nome)`,
  `salvarNoCelular`, `compartilharArquivo`, `Lembretes`.
- `js/sinc.js` — sincronização entre aparelhos por um repositório privado do
  próprio dono, pela Contents API do GitHub. Baixa, funde e devolve; conflito
  (409) refaz a fusão. O token mora só no aparelho e está em `CHAVES_PRIVADAS`
  (js/db.js), que `Backup.exportar` remove — backup vai para Drive e WhatsApp.
  `Backup.importar` **funde, não sobrescreve**: prática pelo maior, progresso
  campo a campo (estudada OR, melhor quiz, autoavaliação mais recente), sessões
  e avaliações por união, config pelo carimbo mais recente.
- `audio/violao/` — **116 gravações de violão clássico de nylon**, do conjunto
  Meta Open Sound (*Meta Nylon Guitar*), **CC0 1.0 — domínio público**. São o
  som que o app toca. Gravadas **CORDA POR CORDA**: seis zonas, e o mesmo Lá na
  5ª solta não é o mesmo arquivo do Lá na 6ª casa 5 — num violão real os dois
  não soam iguais, e é essa diferença que soundfont comum não tem (medido:
  correlação de −0,09 a 0,43 entre cordas vizinhas na mesma altura).
  Só a camada `Vel01Finger`, de **dedilhado**: as outras duas do conjunto são
  de palheta, que é outra técnica. Alcance MIDI 40–83; acima disso a síntese
  cobre. **Não reencodar**: o OGG entra como vem da fonte. Reencodar de um
  formato com perda para outro custou 28 dB de relação sinal/erro numa
  tentativa anterior. `SHA256SUMS` tem o checksum oficial de cada arquivo e
  `conferir-som.mjs` confere todos — áudio binário em repositório público se
  corrompe em silêncio. Procedência em `audio/violao/LICENCA.md`.
- `js/violao.js` — escolhe a gravação pela CORDA que a tablatura informa
  (`tocarNota(ctx, destino, midi, quando, volume, corda)`), carrega sob demanda
  com no máximo 24 decodificadas ao mesmo tempo, e tem a SÍNTESE como reserva
  de verdade: enquanto o arquivo não chegou, ou acima do alcance, o som sai
  sintetizado — nunca há silêncio por falta de arquivo. A síntese é
  Karplus-Strong estendido, com atraso FRACIONÁRIO (com comprimento inteiro a
  nota saía até 33 cents abaixo) e decaimento por TEMPO (por volta do laço, a
  nota aguda morria em meio segundo). `criarCorpo()` é a caixa de ressonância e
  vale SÓ para a síntese — gravação já traz o corpo do instrumento.
  `renderNota()` é função pura, para o conferidor medir afinação sem navegador.
- `js/musica/tablatura.js` — `eventosDaTab` devolve `cordas` ao lado de
  `midis`. Antes jogava a corda fora, e com ela ia a informação que escolhe a
  gravação certa.
- `js/icones.js` — ícones Tabler embutidos + aviso de licença.
- `sw.js` — **gerado**. Nunca edite à mão.

## Antes de dar qualquer coisa por pronta

```sh
node scripts/validar-curso.mjs       # 167 aulas, 0 erros — e a resposta certa
                                     # sempre entre as opções de cada exercício
node scripts/conferir-perguntas.mjs  # 20 mil perguntas geradas (Teoria e CAGED)
node scripts/conferir-acordes.mjs    # 264 acordes, 536 formas, tocadas no papel
node scripts/conferir-treino.mjs     # padrões do treino diário, tocados no papel
node scripts/conferir-som.mjs        # afinação da síntese, as 116 gravações e
                                     # seus checksums, a escolha por corda,
                                     # o cache offline e a procedência
node scripts/conferir-contraste.mjs  # WCAG medido na tela, nos dois temas
                                     # (precisa de playwright instalado)
node scripts/gerar-sw.mjs            # regenera sw.js, js/versao.js, versao.json
```

Os sete rodam no workflow `conferir.yml`. **Rode `gerar-sw.mjs` sempre que mudar
qualquer arquivo do app**, senão o celular continua servindo o cache velho.

**Pergunta de quiz tem uma regra que não se negocia: a resposta certa aparece na
tela, sempre.** Já esteve quebrado — o renderizador embaralhava as opções e
mostrava só as seis primeiras, e os exercícios de identificar nota têm sete
nomes. Uma rodada em sete não tinha resposta possível, e o app ainda dizia
"✗ Era Ré" com um Ré que nunca apareceu. Num app de ensino isso é o pior
defeito que existe: faz quem está aprendendo duvidar do que já sabe. Quem
mexer em `opcoesVisiveis` (js/curso/blocos.js) ou criar tipo de exercício novo
tem de manter a invariante POR CONSTRUÇÃO, e o validador prova isso em todas
as combinações — não por amostragem.

Para ver na tela: `python3 -m http.server 8765` e abrir `localhost:8765`. Playwright
(Chromium) está disponível para conferir as telas de verdade — conferir a 360 px e
nos dois temas (`data-tema="claro"` / `"escuro"`) pega quase todo problema visual.

## APK

- Workflow `.github/workflows/apk.yml`, publica em Releases na tag `apk-latest`.
- **`gh workflow run` não funciona** (GraphQL bloqueado). Use:
  `gh api -X POST repos/raafaelr/llmusic/actions/workflows/apk.yml/dispatches -f ref=main`
- Chave fixa em `chaves/debug.keystore` (senha `android`, alias `androiddebugkey`).
  O digest esperado do certificado é `6632f26e88bfd67e7d5d81cb0e2b317d371484d77492aab1f198b575259b594e`.
  Ela está no repositório de propósito, para o CI assinar sempre igual e a atualização
  instalar por cima. É uma troca consciente: qualquer pessoa pode assinar um APK com
  essa chave. Não "corrija" isso sem combinar antes.
- O `ajustar-android.sh` injeta a `signingConfig` no `build.gradle`. Copiar a chave
  para `~/.android/` **não** basta.
- `.gitignore` tem `/android/` com barra na frente — sem ela, `icons/android/` some.
- Depois de mudar o app, **gere o APK de novo**.

## Armadilhas já conhecidas (não repetir)

- O WebView do Android **não baixa arquivo** por `<a download>`: o clique é engolido
  sem erro. Quem grava é o plugin Filesystem. Foi assim que o backup "salvava" nada.
- O WebView **não tem `speechSynthesis`**. O leitor de aulas usa o plugin TTS no APK
  e a Web Speech API no navegador (`js/leitor.js`, dois motores).
- `cancel()` do `speechSynthesis` dispara `onend`. Há um contador de geração para
  ignorar o evento atrasado.
- Item de grid tem `min-width: auto` por padrão: foi isso que fez o braço empurrar a
  página inteira para o lado.
- Aviso silencioso no CI é perigoso. Os passos de assinatura e de ícones **falham**
  de propósito em vez de só avisar.
- **Nível de áudio é defeito invisível no computador.** O app ficou com o
  violão a −16 dBFS de pico — treze decibéis abaixo do normal — e no celular
  não dava volume nem no máximo. E o conjunto de gravações vem com 28,7 dB de
  diferença entre a nota mais forte e a mais fraca, o que fazia os agudos
  desaparecerem. Hoje: `normalizar()` em js/violao.js nivela cada gravação em
  0,6 de pico ao decodificar (multiplicação em float, sem reencodar o
  arquivo), o ganho da saída é 2,6× e um WaveShaper com teto em 0,8 segura o
  pico. Compressor NÃO serve: o ataque mínimo dele é de milissegundos e o
  ataque de uma corda é mais rápido — o pico passava antes da reação. A curva
  é instantânea. `conferir-som.mjs` mede a cadeia inteira em navegador e falha
  se a nota solta sair de −6..−1 dBFS, se algo passar de 0 dBFS, ou se grave e
  agudo diferirem mais de 6 dB.
- **Som: esperar a gravação antes de tocar.** O `sequencia()` disparava o
  carregamento sem esperar, "para não deixar silêncio depois do toque". O
  efeito real foi pior: o PRIMEIRO toque saía sintetizado, e quem aperta uma
  vez e julga o som ouve a reserva. O APK pareceu ter o som velho porque, na
  prática, tinha. Agora espera e avisa ("⋯ preparando o som"), com contador de
  geração para abandonar a sequência se a pessoa desistir no meio — trava
  booleana não serve, porque `sequencia()` chama `parar()` na primeira linha.
- **Quando o aparelho é a única resposta, pergunte ao aparelho.** A tela de
  configurações tem "Diagnóstico do som": baixa uma gravação, decodifica e
  mostra HTTP, bytes, taxa, duração e canais, com botão de copiar. Foi criado
  porque o APK soou pior que o navegador e não havia como saber se era codec,
  download ou ordem de carregamento. Chutar formato e converter 116 arquivos
  sem medir seria trabalho no escuro.
- **Tela nunca afirma o que não conferiu.** A tela "Atualizar e backup" dizia
  "Procurei há pouco e não havia versão nova" quando a última consulta tinha
  menos de 6 horas — sem ter consultado. Num dia de cinco publicações, isso
  escondeu a versão nova e o dono do app acreditou na tela. Agora ela guarda o
  RESULTADO da consulta (`atualizar.ultimaRelease`), responde com o que sabe,
  e sempre diz de quando é o dado ("conferido às 00:31").

## Ícones

Tabler é a biblioteca principal (24×24, traço 2). Phosphor só quando representar
melhor um conceito musical e o Tabler não tiver equivalente. Diapasão, acordes,
tablatura, braço e notação são SVG próprio — mas procure nas bibliotecas antes de
desenhar.
