#!/bin/sh
# Usage: fetch-mihomo.sh [darwin-arm64|darwin-amd64|windows-amd64] [Rust target]
set -eu
cd "$(dirname "$0")/.."
platform=${1:-darwin-arm64}
case "$platform" in
 darwin-arm64) target=${2:-aarch64-apple-darwin}; asset=darwin-arm64; ext=gz; suffix=;;
 darwin-amd64) target=${2:-x86_64-apple-darwin}; asset=darwin-amd64-compatible; ext=gz; suffix=;;
 windows-amd64) target=${2:-x86_64-pc-windows-msvc}; asset=windows-amd64-compatible; ext=zip; suffix=.exe;;
 *) echo 'Unsupported sidecar target' >&2; exit 1;;
esac
mkdir -p src-tauri/binaries
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
download() {
 if curl --http1.1 -fLsS --connect-timeout 10 --max-time 45 "$1" -o "$2"; then return 0; fi
 python3 scripts/download-mihomo.py "$1" "$2"
}
if ! download https://api.github.com/repos/MetaCubeX/mihomo/releases/latest "$tmp/release.json"; then echo 'WARNING: unable to fetch Mihomo; install a system mihomo before connecting.' >&2; exit 0; fi
url=$(python3 - "$tmp/release.json" "$asset" "$ext" <<'PY'
import json,sys
r=json.load(open(sys.argv[1])); name='mihomo-'+sys.argv[2]+'-'+r['tag_name']+'.'+sys.argv[3]
print(next((x['browser_download_url'] for x in r['assets'] if x['name']==name),''))
PY
)
if [ -z "$url" ] || ! download "$url" "$tmp/core.$ext"; then echo 'WARNING: official Mihomo download unavailable; system binary fallback remains enabled.' >&2; exit 0; fi
python3 - "$tmp/release.json" "$url" "$tmp/core.$ext" <<'PYHASH'
import sys,json,hashlib
r=json.load(open(sys.argv[1]));a=next(a for a in r['assets'] if a['browser_download_url']==sys.argv[2]);digest=a.get('digest')
if not digest or not digest.startswith('sha256:'): raise SystemExit('Official release has no SHA256 digest; refusing to execute')
actual='sha256:'+hashlib.sha256(open(sys.argv[3],'rb').read()).hexdigest()
if actual!=digest: raise SystemExit('Mihomo checksum mismatch')
print(a['name'],actual)
PYHASH
if [ "$ext" = gz ]; then gzip -dc "$tmp/core.gz" > "$tmp/mihomo"; else unzip -q "$tmp/core.zip" -d "$tmp/unzip"; find "$tmp/unzip" -name '*.exe' -exec cp {} "$tmp/mihomo" \;; fi
cp "$tmp/mihomo" "src-tauri/binaries/mihomo$suffix"; chmod +x "src-tauri/binaries/mihomo$suffix"
cp "$tmp/mihomo" "src-tauri/binaries/mihomo-$target$suffix"; chmod +x "src-tauri/binaries/mihomo-$target$suffix"
python3 - <<'PY'
import json
p='src-tauri/tauri.conf.json';d=json.load(open(p));d['bundle']['externalBin']=['binaries/mihomo'];open(p,'w').write(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
PY
case "$platform" in darwin-*) "src-tauri/binaries/mihomo$suffix" -v;; esac
