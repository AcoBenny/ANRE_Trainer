#!/usr/bin/env bash
# Explicit build only; scratch copy, no workflow activation, no installation.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
APP="$(dirname "$HERE")"
: "${ANDROID_HOME:?SDK required}"
bt="$ANDROID_HOME/build-tools/35.0.0"
test -f "$ANDROID_HOME/platforms/android-35/android.jar"
for tool in apksigner zipalign aapt; do test -x "$bt/$tool"; done
test "$(git hash-object "$APP/app/src/main/assets/index.html")" = 0a1c44bee45260b385e0a0f3825dd7492f3d982c
gradle --version | grep -Fx 'Gradle 8.9'
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cp "$APP/settings.gradle" "$APP/build.gradle" "$tmp/"
mkdir -p "$tmp/app/src/main"
cp -R "$APP/app/src/main/." "$tmp/app/src/main/"
cp "$HERE/variant/build.gradle" "$tmp/app/"
cp "$HERE/variant/AndroidManifest.xml" "$tmp/app/src/main/"
cp "$HERE/variant/MainActivity.java" "$tmp/app/src/main/java/ro/spark/memory/"
mkdir -p "$tmp/app/src/main/java/ro/spark/memory/stt/lab"
cp "$HERE/AndroidSpeechProbe.java" "$HERE/SpeechLabActivity.java" "$tmp/app/src/main/java/ro/spark/memory/stt/lab/"
gradle -p "$tmp" :app:assembleDebug --no-daemon
apk="$tmp/app/build/outputs/apk/debug/app-debug.apk"
out="${1:?Output directory required}"
test ! -e "$out"
mkdir -p "$out"
cp "$apk" "$out/SPARK_STT_Lab.apk"
"$bt/apksigner" verify --verbose "$apk"
"$bt/zipalign" -c 4 "$apk"
"$bt/aapt" dump badging "$apk" | tee "$out/badging.txt"
"$bt/aapt" dump permissions "$apk" | tee "$out/permissions.txt"
grep -F "package: name='ro.spark.memory.rc3.sttlab'" "$out/badging.txt"
grep -F "sdkVersion:'23'" "$out/badging.txt"
grep -F "android.permission.RECORD_AUDIO" "$out/permissions.txt"
if grep -F 'android.permission.INTERNET' "$out/permissions.txt"; then exit 1; fi
python3 - "$apk" "$APP/app/src/main/assets/index.html" <<'PY'
import sys,zipfile
from pathlib import Path
with zipfile.ZipFile(sys.argv[1]) as z:
    assert z.testzip() is None
    assert z.read("assets/index.html")==Path(sys.argv[2]).read_bytes()
    assert not any(n.startswith("lib/") or n.endswith(".onnx") for n in z.namelist())
print("STT_LAB_PACKAGE_STATIC_PASS")
PY
(cd "$out" && sha256sum SPARK_STT_Lab.apk > SHA256SUMS.txt)
test "$(du -sb "$out" | cut -f1)" -le 9437184
