#!/bin/sh
# Copia só os arquivos do app (sem node_modules, .git etc.) para a pasta www/,
# que o Capacitor empacota no APK.
set -e
rm -rf www
mkdir -p www
# Lista fixa de propósito: é mais seguro declarar o que entra do que excluir o
# que não entra. Mas lista fixa esquece — ver a conferência no fim deste
# arquivo, que existe porque ela JÁ esqueceu.
cp -r index.html manifest.webmanifest sw.js versao.json css js fonts icons pacotes audio www/

# CONFERÊNCIA: tudo que o sw.js promete cachear tem de estar em www/.
#
# Por que existe: as 49 gravações de violão entraram no repositório e no
# sw.js, mas `audio` não estava na linha de cópia acima. O APK saiu com ZERO
# arquivos de som e o app caiu inteiro na síntese de reserva — em silêncio,
# porque a reserva funciona. Ninguém percebeu pelo tamanho: 668 KB a mais num
# APK de 5,5 MB não chamam atenção.
#
# E quando esta conferência rodou pela primeira vez, descobriu que `fonts` e
# `versao.json` TAMBÉM nunca tinham sido copiados. Ou seja: o APK desenhava
# com a fonte do sistema em vez da Cormorant Garamond e da Inter do projeto,
# desde sempre. Pior, `cache.addAll` rejeita inteiro se UM arquivo faltar —
# com 8 ausentes, o service worker do APK nunca instalou, e o cache offline
# estava morto ali (o app funcionava só porque o Capacitor serve dos assets
# locais). Três defeitos que uma lista fixa esconde e uma conferência pega
# de uma vez.
#
# Agora qualquer arquivo que o sw.js liste e que não chegue ao www/ FAZ O
# BUILD FALHAR. Aviso silencioso no CI é perigoso — esta é a terceira vez que
# este projeto aprende isso.
faltando=0
for arq in $(sed -n "s/^[[:space:]]*'\\.\\/\\([^']*\\)',\\?$/\\1/p" sw.js); do
  if [ ! -e "www/$arq" ]; then
    echo "ERRO: sw.js promete cachear '$arq', mas ele não está em www/." >&2
    faltando=$((faltando + 1))
  fi
done
if [ "$faltando" -gt 0 ]; then
  echo "ERRO: $faltando arquivo(s) do cache ficaram fora do APK." >&2
  echo "      Acrescente a pasta na linha 'cp -r' deste script." >&2
  exit 1
fi

echo "Pasta www/ pronta: $(find www -type f | wc -l) arquivos, todos os do sw.js presentes."
