#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
. scripts/android-env.sh
source_dir="$PWD/src-tauri/gen/android/hev-socks5-tunnel"
# Android assets must not carry the desktop core.
rm -rf src-tauri/gen/android/app/src/main/assets/binaries
"$NDK_HOME/ndk-build" -C "$source_dir" NDK_PROJECT_PATH=. APP_BUILD_SCRIPT=Android.mk \
    NDK_APPLICATION_MK=Application.mk APP_ABI=arm64-v8a APP_PLATFORM=android-26 \
    APP_MODULES=hev-socks5-tunnel -j8
cp "$source_dir/libs/arm64-v8a/libhev-socks5-tunnel.so" \
    src-tauri/gen/android/app/src/main/jniLibs/arm64-v8a/libhev-socks5-tunnel.so
