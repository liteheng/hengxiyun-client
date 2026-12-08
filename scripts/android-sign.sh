#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
. scripts/android-env.sh
input=${1:?Usage: android-sign.sh unsigned.apk}
store="$HOME/.hengxiyun-android.keystore"
password="$HOME/.hengxiyun-android.keystore.password"
if [ ! -f "$store" ]; then
    umask 077
    if [ ! -f "$password" ]; then openssl rand -hex 24 > "$password"; fi
    keytool -genkeypair -keystore "$store" -storepass:file "$password" \
        -keypass:file "$password" -alias hengxiyun -keyalg RSA -keysize 3072 \
        -validity 10000 -dname "CN=HengXiYun Android, O=HengXiYun"
fi
[ -f "$password" ] || { echo "Existing keystore requires its password file: $password" >&2; exit 1; }
mkdir -p src-tauri/target/android
output="src-tauri/target/android/恒汐云-1.0.0-arm64.apk"
zipalign -f -p 4 "$input" "$output.aligned"
apksigner sign --ks "$store" --ks-key-alias hengxiyun --ks-pass "file:$password" \
    --out "$output" "$output.aligned"
rm "$output.aligned"
apksigner verify --verbose "$output"
unzip -l "$output"
