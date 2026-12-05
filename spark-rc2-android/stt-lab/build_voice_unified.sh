#!/usr/bin/env bash
# Consolidated candidate only; scratch copy, no workflow activation, no installation.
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
cp "$HERE/unified/build.gradle" "$tmp/app/"
cp "$HERE/unified/AndroidManifest.xml" "$tmp/app/src/main/"
mkdir -p "$tmp/app/src/main/res"
cp -R "$HERE/unified/res/." "$tmp/app/src/main/res/"
cp "$HERE/unified/"{MainActivity,NaturalVoice,UnifiedSpeech}.java "$tmp/app/src/main/java/ro/spark/memory/"
cp "$HERE/unified/natural_voice.js" "$tmp/app/src/main/assets/"
mkdir -p "$tmp/app/src/main/java/ro/spark/memory/stt/lab"
cp "$HERE/AndroidSpeechProbe.java" "$HERE/unified/"{SpeechLabActivity,SttMetrics}.java "$tmp/app/src/main/java/ro/spark/memory/stt/lab/"
python3 "$HERE/unified/bundle.py" "$tmp/app/src/main/assets/voice_unified.js"
node --check "$tmp/app/src/main/assets/voice_unified.js"
node --check "$tmp/app/src/main/assets/natural_voice.js"
node "$HERE/handsfree_session.test.cjs"
node "$HERE/unified/handsfree_session.test.cjs"
node "$HERE/unified/unified_helpers.test.cjs"
node "$HERE/unified/voice_host.test.cjs"
# Exercise original natural-voice regression on the modified overlay.
mkdir -p "$tmp/tests"
cp "$APP/tests/natural_voice.test.cjs" "$tmp/tests/"
node "$tmp/tests/natural_voice.test.cjs"
mkdir "$tmp/fixtures"
javac --release 8 -d "$tmp/fixtures" "$HERE/unified/"{SttMetrics,SttMetricsTest}.java
java -cp "$tmp/fixtures" ro.spark.memory.stt.lab.SttMetricsTest
gradle -p "$tmp" :app:assembleDebug --no-daemon
apk="$tmp/app/build/outputs/apk/debug/app-debug.apk"
out="${1:?Output directory required}"
test ! -e "$out"
mkdir -p "$out"
cp "$apk" "$out/SPARK_Voice_Unified.apk"
"$bt/apksigner" verify --verbose "$apk"
"$bt/zipalign" -c 4 "$apk"
"$bt/aapt" dump badging "$apk" | tee "$out/badging.txt"
"$bt/aapt" dump permissions "$apk" | tee "$out/permissions.txt"
grep -F "package: name='ro.spark.memory.rc3.voiceunified'" "$out/badging.txt"
grep -F "sdkVersion:'23'" "$out/badging.txt"
grep -F "android.permission.RECORD_AUDIO" "$out/permissions.txt"
if grep -F 'android.permission.INTERNET' "$out/permissions.txt"; then exit 1; fi
python3 - "$apk" "$APP/app/src/main/assets/index.html" "$tmp/app/src/main/assets" <<'PY'
import sys,zipfile
from pathlib import Path
with zipfile.ZipFile(sys.argv[1]) as z:
    assert z.testzip() is None
    assert z.read("assets/index.html")==Path(sys.argv[2]).read_bytes()
    assert not any(n.startswith("lib/") or n.endswith(".onnx") for n in z.namelist())
    for name in ("natural_voice.js","voice_unified.js"):
        assert z.read("assets/"+name)==(Path(sys.argv[3])/name).read_bytes()
print("VOICE_UNIFIED_PACKAGE_STATIC_PASS")
PY
(cd "$out" && sha256sum SPARK_Voice_Unified.apk > SHA256SUMS.txt)
test "$(du -sb "$out" | cut -f1)" -le 9437184
