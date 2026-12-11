#!/usr/bin/env bash
# Explicit compile-only qualification; no APK, no upload, no native execution.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
APP="$(cd "$HERE/../.." && pwd)"
LAB="$APP/neural-lab"
UNIFIED="$APP/stt-lab/unified"
AAR="${1:?Supply the exact local Sherpa AAR path}"
: "${ANDROID_HOME:?Supply Android SDK root}"
test -f "$ANDROID_HOME/platforms/android-35/android.jar"
test "$(stat -c %s "$AAR")" = 52411426
printf '%s  %s\n' 4c766e2e74c9d33d595338c21fe3b305c73ba45d47e96a235675c33142a2ec50 "$AAR" | sha256sum -c -
test "$(git hash-object "$APP/app/src/main/assets/index.html")" = 0a1c44bee45260b385e0a0f3825dd7492f3d982c
grep -Fq 'NEURAL_ADMITTED = false' "$HERE/NaturalVoice.java"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cp "$APP/settings.gradle" "$tmp/"
mkdir -p "$tmp/app/src/main" "$tmp/app/libs" "$tmp/fixtures"
cp -R "$APP/app/src/main/." "$tmp/app/src/main/"
cp "$AAR" "$tmp/app/libs/sherpa-onnx-2.0.3.aar"
cp "$HERE/"{NaturalVoice,MainActivity,UnifiedSpeech}.java "$tmp/app/src/main/java/ro/spark/memory/"
cp "$UNIFIED/AndroidManifest.xml" "$tmp/app/src/main/"
mkdir -p "$tmp/app/src/main/res" "$tmp/app/src/main/java/ro/spark/memory/stt/lab"
cp -R "$UNIFIED/res/." "$tmp/app/src/main/res/"
cp "$APP/stt-lab/AndroidSpeechProbe.java" "$UNIFIED/"{SpeechLabActivity,SttMetrics}.java "$HERE/ParakeetCapture.java" "$tmp/app/src/main/java/ro/spark/memory/stt/lab/"
cp "$HERE/natural_voice.js" "$tmp/app/src/main/assets/"
python3 - "$HERE" "$UNIFIED" "$APP/stt-lab" "$tmp/app/src/main/assets/voice_unified.js" <<'PY'
import sys
from pathlib import Path
h,u,s,out=map(Path,sys.argv[1:])
parts=["(function(){\n'use strict';\n"]
for name,p in [("HFCore",h/"handsfree_session.cjs"),("STTPolicy",s/"stt_policy.cjs"),("UnifiedHelpers",u/"unified_helpers.cjs")]:
    parts.append("const "+name+"=(function(){const module={exports:{}};\n"+p.read_text(encoding="utf-8")+"\nreturn module.exports;})();\n")
parts.extend([(h/"voice_host.js").read_text(encoding="utf-8"),"\n})();\n"])
data="".join(parts).encode("utf-8")
assert len(data)<=131072
out.write_bytes(data)
PY
node --check "$tmp/app/src/main/assets/voice_unified.js"
node --check "$tmp/app/src/main/assets/natural_voice.js"
mkdir -p "$tmp/app/src/main/java/ro/spark/memory/neural/lab"
for f in ModelStore.java PlaybackGate.java WarmEngine.java SupertonicProbe.kt NeuralPlaybackWorker.kt NeuralEntry.kt; do
    cp "$LAB/$f" "$tmp/app/src/main/java/ro/spark/memory/neural/lab/"
done
cp "$HERE/"{ModelStore,ParakeetEntry}.java "$tmp/app/src/main/java/ro/spark/memory/neural/lab/"
javac --release 8 -d "$tmp/fixtures" "$HERE/ModelStore.java" "$LAB/"{WarmEngine,WarmEngineTest,ModelStoreTest,PlaybackGate,PlaybackGateTest}.java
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
        applicationId 'ro.spark.memory.rc3.voiceneural'
        minSdk 28
        targetSdk 35
        versionCode 110
        versionName '1.0-rc3-neural-closure-lab'
    }
    compileOptions { sourceCompatibility JavaVersion.VERSION_1_8; targetCompatibility JavaVersion.VERSION_1_8 }
    kotlinOptions { jvmTarget = '1.8' }
}
dependencies { implementation files('libs/sherpa-onnx-2.0.3.aar') }
GRADLE
gradle --version | grep -Fx 'Gradle 8.9'
gradle -p "$tmp" :app:compileDebugKotlin :app:compileDebugJavaWithJavac --no-daemon
test ! -d "$tmp/app/build/outputs/apk"
printf '%s\n' 'NEURAL_UNIFIED_COMPILE_ONLY=PASS'
