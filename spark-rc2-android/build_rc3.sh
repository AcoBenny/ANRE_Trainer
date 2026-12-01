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
if [[ "${RC3_OFFLINE:-1}" == 1 ]]; then args+=(--offline); fi
gradle "${args[@]}"
mkdir -p dist
apk=dist/SPARK_Memory_RC3.apk
cp app/build/outputs/apk/debug/app-debug.apk "$apk"
"$bt/apksigner" verify --verbose --print-certs "$apk" | tee dist/signature.txt
"$bt/zipalign" -c 4 "$apk"
"$bt/aapt" dump badging "$apk" | tee dist/badging.txt
"$bt/aapt" dump permissions "$apk" | tee dist/permissions.txt
grep -F "package: name='ro.spark.memory.rc3' versionCode='103' versionName='1.0-rc3'" dist/badging.txt
grep -F "sdkVersion:'23'" dist/badging.txt
grep -F "targetSdkVersion:'35'" dist/badging.txt
if grep -Eq 'android.permission.(INTERNET|RECORD_AUDIO)' dist/permissions.txt; then exit 1; fi
python3 - "$apk" "$hash" <<'PY'
import hashlib, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    assert z.testzip() is None
    assert {"AndroidManifest.xml", "classes.dex", "assets/index.html"} <= set(z.namelist())
    assert hashlib.sha256(z.read("assets/index.html")).hexdigest() == sys.argv[2]
print("APK CRC, DEX and RC3 asset identity: PASS")
PY
(cd dist && sha256sum SPARK_Memory_RC3.apk > SHA256SUMS.txt)
cat dist/SHA256SUMS.txt
