#!/bin/sh
# 重新生成字体子集：改了标题类文案后跑一次。需要 fonttools + brotli，以及两份原始字体（OFL 授权）：
#   https://github.com/google/fonts/tree/main/ofl/zcoolqingkehuangyou
#   https://github.com/google/fonts/tree/main/ofl/rubik
# 用法：sh tools-subset.sh <庆科黄油体.ttf> <Rubik[wght].ttf>
cd "$(dirname "$0")" || exit 1
# 先去掉注释再收集用字，字体能小一半
npx esbuild src/*.js --minify --charset=utf8 --outdir=/tmp/cs-js.$$ --log-level=error
cat /tmp/cs-js.$$/*.js src/index.html | sed 's/<!--.*-->//; s/<meta name="claude.*//' > /tmp/cs-text.$$
pyftsubset "$1" --text-file=/tmp/cs-text.$$ --flavor=woff2 --output-file=assets/qk-subset.woff2 --layout-features=''
pyftsubset "$2" --unicodes=U+0020-007E,U+00D7,U+00B7 --flavor=woff2 --output-file=assets/rubik-subset.woff2
rm -rf /tmp/cs-text.$$ /tmp/cs-js.$$; ls -la assets
