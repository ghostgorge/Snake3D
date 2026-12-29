#!/bin/sh
# 按抖音版用到的字重新裁字体（平台不收 woff2）。需要 fonttools，三份原始字体都来自 github.com/google/fonts（OFL 1.1）
# 用法：sh douyin/tools/fonts.sh <ZCOOLQingKeHuangYou-Regular.ttf> <NotoSansSC[wght].ttf> <Rubik[wght].ttf>
set -e; cd "$(dirname "$0")/../.."; T=$(mktemp -d)
cat douyin/*.js douyin/scenes/*.js src/worlds.js src/art.js > "$T/t.txt"; printf ' 0123456789+-×/:.,%%#！？，。、：（）·' >> "$T/t.txt"
pyftsubset "$1" --text-file="$T/t.txt" --output-file=douyin/fonts/qk.ttf --layout-features=''
fonttools varLib.instancer "$2" wght=700 -q -o "$T/n.ttf"; pyftsubset "$T/n.ttf" --text-file="$T/t.txt" --output-file=douyin/fonts/body.ttf --layout-features=''
fonttools varLib.instancer "$3" wght=800 -q -o "$T/r.ttf"; pyftsubset "$T/r.ttf" --unicodes=U+0020-007E,U+00D7,U+00B7 --output-file=douyin/fonts/num.ttf --layout-features=''
rm -rf "$T"; ls -la douyin/fonts
