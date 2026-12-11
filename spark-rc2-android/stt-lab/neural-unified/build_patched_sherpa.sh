#!/usr/bin/env bash
# Explicit future local-source qualification; upstream build can fetch dependencies.
# No execution by this commit; review/prefetch dependencies before authorization.
set -euo pipefail
test "$#" = 3
ORT="$(realpath "$1")"
SHERPA="$(realpath "$2")"
OUT="$(realpath -m "$3")"
test -n "$ANDROID_HOME"; test -n "$ANDROID_NDK"
test "$(git -C "$ORT" rev-parse HEAD)" = 0d68ff6b3b72b04aac578decd6c4c45d322bb962
test "$(git -C "$SHERPA" rev-parse HEAD)" = 4d40f91e0ddedf4bc7937aee5a2ca5862785a745
test -z "$(git -C "$ORT" status --porcelain --untracked-files=no)"
test -z "$(git -C "$SHERPA" status --porcelain --untracked-files=no)"
test ! -e "$OUT"
test ! -e "$SHERPA/build-android-arm64-v8a"
mkdir "$OUT"
"$ORT/build.sh" --build_dir "$OUT/ort-build" --config Release --update --build --build_shared_lib --android --android_abi arm64-v8a --android_api 28 --android_sdk_path "$ANDROID_HOME" --android_ndk_path "$ANDROID_NDK" --skip_tests --parallel 3 --cmake_generator Ninja --cmake_extra_defines onnxruntime_BUILD_UNIT_TESTS=OFF
ORTLIB="$OUT/ort-build/Release/libonnxruntime.so"
test -f "$ORTLIB"
test -f "$ORT/include/onnxruntime/core/session/onnxruntime_cxx_api.h"
mkdir "$OUT/ort-input" "$OUT/notices"
cp -L "$ORTLIB" "$OUT/ort-input/libonnxruntime.so"
sha256sum "$OUT/ort-input/libonnxruntime.so"
READELF="$ANDROID_NDK/toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-readelf"
"$READELF" -d "$OUT/ort-input/libonnxruntime.so" | tee "$OUT/ORT-dynamic.txt"
grep -E 'SONAME.*\[libonnxruntime\.so\]' "$OUT/ORT-dynamic.txt"
cp "$ORT/LICENSE" "$OUT/notices/ORT-LICENSE"
cp "$ORT/ThirdPartyNotices.txt" "$OUT/notices/ORT-ThirdPartyNotices.txt"
cp "$SHERPA/LICENSE" "$OUT/notices/Sherpa-LICENSE"
(
 cd "$SHERPA"
 export SHERPA_ONNXRUNTIME_LIB_DIR="$OUT/ort-input"
 export SHERPA_ONNXRUNTIME_INCLUDE_DIR="$ORT/include/onnxruntime/core/session"
 export SHERPA_ONNX_ONNXRUNTIME_VERSION=1.28.3
 export BUILD_SHARED_LIBS=ON SHERPA_ONNX_ENABLE_TTS=ON SHERPA_ONNX_ENABLE_SPEAKER_DIARIZATION=OFF
 export SHERPA_ONNX_ENABLE_JNI=ON SHERPA_ONNX_ENABLE_C_API=OFF SHERPA_ONNX_ANDROID_PLATFORM=android-28
 bash build-android-arm64-v8a.sh 2>&1 | tee "$OUT/sherpa-build.log"
)
LIB="$SHERPA/build-android-arm64-v8a/install/lib"
test -f "$LIB/libsherpa-onnx-jni.so"
cmp "$LIB/libonnxruntime.so" "$OUT/ort-input/libonnxruntime.so"
grep -F "Using externally provided ONNX Runtime" "$OUT/sherpa-build.log"
mkdir "$OUT/arm64-v8a"
cp -L "$LIB/"*.so "$OUT/arm64-v8a/"
READELF="$ANDROID_NDK/toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-readelf"
for so in "$OUT/arm64-v8a/"*.so; do "$READELF" -h -d -lW "$so"; done > "$OUT/ELF.txt"
(cd "$OUT" && sha256sum arm64-v8a/*.so notices/* > SHA256SUMS.txt)
printf '%s\n' 'SOURCE_BUILD_CANDIDATE_ONLY; A5B remains HOLD until actual evidence is reviewed.' > "$OUT/STATUS.txt"
