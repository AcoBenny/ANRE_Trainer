#!/usr/bin/env bash
# Explicit invocation only. No Actions trigger, no installs, no release.
set -euo pipefail
cd "$(dirname "$0")"
hash=51dd79331226b4785c1337b038d3d30a869b03e1dc73b51dd2c88242e3051e4f
asset=app/src/main/assets/index.html
printf '%s  %s\n' "$hash" "$asset" | sha256sum -c -
: "${ANDROID_HOME:?Set ANDROID_HOME to a qualified Android SDK}"
bt="$ANDROID_HOME/build-tools/35.0.0"
test -f "$ANDROID_HOME/platforms/android-35/android.jar"
for tool in apksigner zipalign aapt; do test -x "$bt/$tool"; done
command -v gradle >/dev/null
gradle --version | grep -Fx 'Gradle 8.9'
args=(assembleDebug --no-daemon)
if [[ "${VOICE_A0_OFFLINE:-1}" == 1 ]]; then args+=(--offline); fi
node tests/natural_voice.test.cjs
gradle "${args[@]}"
mkdir -p dist/voice-a0
apk=dist/voice-a0/SPARK_NaturalVoice_A0.apk
cp app/build/outputs/apk/debug/app-debug.apk "$apk"
"$bt/apksigner" verify --verbose --print-certs "$apk" | tee dist/voice-a0/signature.txt
"$bt/zipalign" -c 4 "$apk"
"$bt/aapt" dump badging "$apk" | tee dist/voice-a0/badging.txt
"$bt/aapt" dump permissions "$apk" | tee dist/voice-a0/permissions.txt
grep -F "package: name='ro.spark.memory.rc3.voicea0' versionCode='104' versionName='1.0-rc3-voice-a0'" dist/voice-a0/badging.txt
grep -F "sdkVersion:'23'" dist/voice-a0/badging.txt
grep -F "targetSdkVersion:'35'" dist/voice-a0/badging.txt
if grep -Eq 'android.permission.(INTERNET|RECORD_AUDIO)' dist/voice-a0/permissions.txt; then exit 1; fi
python3 - "$apk" "$hash" <<'PY'
import hashlib, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    assert z.testzip() is None
    assert {"AndroidManifest.xml", "classes.dex", "assets/index.html"} <= set(z.namelist())
    assert hashlib.sha256(z.read("assets/index.html")).hexdigest() == sys.argv[2]
    from pathlib import Path
    assert z.read("assets/natural_voice.js") == Path("app/src/main/assets/natural_voice.js").read_bytes()
print("APK CRC, DEX and RC3 bank and A0 asset identity: PASS")
PY
test "$(stat -c %s "$apk")" -le 10485760
(cd dist/voice-a0 && sha256sum SPARK_NaturalVoice_A0.apk > SHA256SUMS.txt)
cat dist/voice-a0/SHA256SUMS.txt
# Cap the complete upload payload, leaving 1 MiB for ZIP overhead.
test "$(find dist/voice-a0 -type f | wc -l)" -eq 5
test "$(du -sb dist/voice-a0 | cut -f1)" -le 9437184
