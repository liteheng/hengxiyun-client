#!/usr/bin/env python3
"""TLS fallback downloader; release asset is verified by fetch-mihomo.sh before execution."""
import sys,time,urllib.request
url,dest=sys.argv[1:]
for attempt in range(3):
 try:
  with urllib.request.urlopen(url,timeout=90) as response,open(dest,'wb') as out:
   expected=response.headers.get('Content-Length');total=0
   while True:
    chunk=response.read(256*1024)
    if not chunk: break
    out.write(chunk);total+=len(chunk)
   if expected and total!=int(expected):raise IOError('Incomplete download')
  break
 except Exception:
  if attempt==2:raise
  time.sleep(1)
