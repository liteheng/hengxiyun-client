#!/usr/bin/env python3
import sys,re,json
s=open(sys.argv[1]).read()
print(json.dumps({'scenario_bar':bool(re.search(r'<div class="ctrl-strip">',s)), 'responsive_680': '@media(max-width:680px)' in s, 'native_adapter':'src="/app.js"' in s,'brand_icons':len(re.findall(r'^    \w+:\{bg:',s,re.M))},sort_keys=True))
