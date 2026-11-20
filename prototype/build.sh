#!/bin/sh
# Inline the crest into index.html
cd "$(dirname "$0")" && python3 -c "
s=open('src.html').read(); b=open('crest.b64').read().strip()
open('index.html','w').write(s.replace('__CREST__',b))"
