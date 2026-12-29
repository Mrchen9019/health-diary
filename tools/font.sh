#!/bin/sh
# 改了畫面文字後重做標題字型，只留用到的字。需要：pip install fonttools brotli
# 用法：sh tools/font.sh LXGWWenKaiTC_700Bold.ttf
cat docs/index.html src/*.js > /tmp/wenkai.txt
pyftsubset "$1" --text-file=/tmp/wenkai.txt --unicodes=U+0020-007E --flavor=woff2 --layout-features='kern,tnum' --output-file=docs/wenkai.woff2
