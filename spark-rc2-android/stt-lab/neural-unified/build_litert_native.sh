#!/usr/bin/env bash
# Explicit local inputs only. No downloads or CI.
set -euo pipefail
test "$#" = 3
HERE="$(cd "$(dirname "$0")" && pwd)"
SDK="$1"; AAR="$2"; OUT="$3"
test -n "$ANDROID_NDK"
test "$(sha256sum "$SDK"|cut -d' ' -f1)" = 44ebb188ae1a510f233639fa499928fdaaba46436a153a2dbfbb9d87d59728d2
test "$(sha256sum "$AAR"|cut -d' ' -f1)" = 9508c6e9142646f0f2bc1fe68b3925fb470ee7ddd29114540339a04a8ab189dc
grep -Eq '^Pkg.Revision[[:space:]]*=[[:space:]]*29\.0\.14206865[[:space:]]* "$ANDROID_NDK/source.properties"
test ! -e "$OUT"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
unzip -q "$SDK" 'litert_cc_sdk/litert/c/*' 'litert_cc_sdk/litert/build_common/*' -d "$TMP"
sed -E 's/^#cmakedefine01 ([A-Z_]+)/#define \1 0/' "$TMP/litert_cc_sdk/litert/build_common/build_config.h.in" > "$TMP/litert_cc_sdk/litert/build_common/build_config.h"
mkdir "$TMP/libs"
unzip -q -j "$AAR" jni/arm64-v8a/libLiteRt.so -d "$TMP/libs"
CXX="$ANDROID_NDK/toolchains/llvm/prebuilt/linux-x86_64/bin/aarch64-linux-android28-clang++"
test -x "$CXX"
"$CXX" -std=c++17 -O2 -Wall -Wextra -fPIC -shared -static-libstdc++ -Wl,--no-undefined,-z,max-page-size=16384 -I "$TMP/litert_cc_sdk" "$HERE/ParakeetNative.cpp" -L "$TMP/libs" -lLiteRt -o "$TMP/libs/libspark_parakeet.so"
mkdir "$OUT"
cp "$TMP/libs/"*.so "$OUT/"
(cd "$OUT" && sha256sum ./*.so > SHA256SUMS.txt)
 "$ANDROID_NDK/source.properties"
test ! -e "$OUT"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
unzip -q "$SDK" 'litert_cc_sdk/litert/c/*' 'litert_cc_sdk/litert/build_common/*' -d "$TMP"
sed -E 's/^#cmakedefine01 ([A-Z_]+)/#define \1 0/' "$TMP/litert_cc_sdk/litert/build_common/build_config.h.in" > "$TMP/litert_cc_sdk/litert/build_common/build_config.h"
mkdir "$TMP/libs"
unzip -q -j "$AAR" jni/arm64-v8a/libLiteRt.so -d "$TMP/libs"
CXX="$ANDROID_NDK/toolchains/llvm/prebuilt/linux-x86_64/bin/aarch64-linux-android28-clang++"
test -x "$CXX"
"$CXX" -std=c++17 -O2 -Wall -Wextra -fPIC -shared -static-libstdc++ -Wl,--no-undefined,-z,max-page-size=16384 -I "$TMP/litert_cc_sdk" "$HERE/ParakeetNative.cpp" -L "$TMP/libs" -lLiteRt -o "$TMP/libs/libspark_parakeet.so"
mkdir "$OUT"
cp "$TMP/libs/"*.so "$OUT/"
(cd "$OUT" && sha256sum ./*.so > SHA256SUMS.txt)
