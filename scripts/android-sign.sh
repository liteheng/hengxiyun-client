#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
. scripts/android-env.sh
input=${1:?Usage: android-sign.sh unsigned.apk}
store="$HOME/.hengxiyun-android.keystore"
password="$HOME/.hengxiyun-android.keystore.password"
[ -f "$store" ] || { echo "Release upgrade requires existing keystore: $store" >&2; exit 1; }
[ -f "$password" ] || { echo "Existing keystore requires its password file: $password" >&2; exit 1; }
mkdir -p src-tauri/target/android
output="src-tauri/target/android/恒汐云-2.0.0-arm64.apk"
zipalign -f -p 4 "$input" "$output.aligned"
apksigner sign --ks "$store" --ks-key-alias hengxiyun --ks-pass "file:$password" \
    --out "$output" "$output.aligned"
rm "$output.aligned"
apksigner verify --verbose "$output"
unzip -l "$output"
