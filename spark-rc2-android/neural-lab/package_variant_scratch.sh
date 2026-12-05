#!/usr/bin/env bash
# Packaging-only qualification in scratch. No native execution, upload or retained APK.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
APP="$(dirname "$HERE")"
AAR="${1:?Supply the exact local Sherpa AAR path}"
: "${ANDROID_HOME:?Supply Android SDK root}"
test -f "$ANDROID_HOME/platforms/android-35/android.jar"
test "$(stat -c %s "$AAR")" = 52411426
printf '%s  %s\n' 4c766e2e74c9d33d595338c21fe3b305c73ba45d47e96a235675c33142a2ec50 "$AAR" | sha256sum -c -
test "$(git hash-object "$APP/app/src/main/assets/index.html")" = 0a1c44bee45260b385e0a0f3825dd7492f3d982c
grep -Fq 'NEURAL_ADMITTED = false' "$HERE/variant/NaturalVoice.java"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cp "$APP/settings.gradle" "$tmp/"
mkdir -p "$tmp/app/src/main" "$tmp/app/libs" "$tmp/fixtures"
cp -R "$APP/app/src/main/." "$tmp/app/src/main/"
cp "$AAR" "$tmp/app/libs/sherpa-onnx-2.0.3.aar"
cp "$HERE/variant/NaturalVoice.java" "$HERE/variant/MainActivity.java" "$tmp/app/src/main/java/ro/spark/memory/"
cp "$HERE/variant/natural_voice.js" "$tmp/app/src/main/assets/"
mkdir -p "$tmp/app/src/main/java/ro/spark/memory/neural/lab"
for f in ModelStore.java PlaybackGate.java WarmEngine.java SupertonicProbe.kt NeuralPlaybackWorker.kt NeuralEntry.kt; do
    cp "$HERE/$f" "$tmp/app/src/main/java/ro/spark/memory/neural/lab/"
done
javac --release 8 -d "$tmp/fixtures" "$HERE/"{WarmEngine,WarmEngineTest,ModelStore,ModelStoreTest,PlaybackGate,PlaybackGateTest}.java
for t in WarmEngineTest ModelStoreTest PlaybackGateTest; do
    java -cp "$tmp/fixtures" "ro.spark.memory.neural.lab.$t"
done
cat > "$tmp/build.gradle" <<'GRADLE'
plugins {
    id 'com.android.application' version '8.7.3' apply false
    id 'org.jetbrains.kotlin.android' version '2.0.21' apply false
}
GRADLE
cat > "$tmp/app/build.gradle" <<'GRADLE'
plugins { id 'com.android.application'; id 'org.jetbrains.kotlin.android' }
android {
    namespace 'ro.spark.memory'
    compileSdk 35
    defaultConfig {
        applicationId 'ro.spark.memory.rc3.voicea3'
        minSdk 23
        targetSdk 35
        versionCode 105
        versionName '1.0-rc3-voice-a3-lab'
    }
    compileOptions { sourceCompatibility JavaVersion.VERSION_1_8; targetCompatibility JavaVersion.VERSION_1_8 }
    kotlinOptions { jvmTarget = '1.8' }
}
dependencies { implementation files('libs/sherpa-onnx-2.0.3.aar') }
GRADLE
gradle --version | grep -Fx 'Gradle 8.9'
# Admission remains false. This APK must not leave the scratch directory.
sed -i 's/SPARK Voice A0/SPARK Voice A5 LAB DISABLED/' "$tmp/app/src/main/AndroidManifest.xml"
gradle -p "$tmp" :app:assembleDebug --no-daemon
apk="$tmp/app/build/outputs/apk/debug/app-debug.apk"
bt="$ANDROID_HOME/build-tools/35.0.0"
test -f "$apk"
"$bt/apksigner" verify --verbose "$apk"
"$bt/zipalign" -c -P 16 4 "$apk"
"$bt/aapt" dump badging "$apk" | grep -F "package: name='ro.spark.memory.rc3.voicea3'"
"$bt/aapt" dump permissions "$apk" > "$tmp/permissions.txt"
if grep -Eq 'android.permission.(INTERNET|RECORD_AUDIO)' "$tmp/permissions.txt"; then exit 1; fi
python3 - "$apk" "$APP/app/src/main/assets/index.html" <<'PY'
import sys, zipfile
from pathlib import Path
with zipfile.ZipFile(sys.argv[1]) as z:
    assert z.testzip() is None
    assert z.read("assets/index.html")==Path(sys.argv[2]).read_bytes()
    names=z.namelist()
    assert all(not n.endswith((".onnx","voice.bin","unicode_indexer.bin")) for n in names)
    libs=[n for n in names if n.startswith("lib/") and n.endswith(".so")]
    assert len(libs)==16, libs
    assert set(n.split("/")[1] for n in libs)=={"arm64-v8a","armeabi-v7a","x86","x86_64"}
    print("A5_PACKAGING_STATIC_PASS",len(libs),"JNI entries",Path(sys.argv[1]).stat().st_size,"bytes")
PY
sha256sum "$apk"
printf '%s\n' 'A5_SCRATCH_ONLY_NO_NATIVE_EXECUTION_NO_DISTRIBUTION'

