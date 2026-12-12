#!/usr/bin/env bash
# Explicit compile-only qualification; no APK, no upload, no native execution.
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
SMART="$HERE/smart-setup"
FLUID="$HERE/voice-fluidity"
APP="$(cd "$HERE/../.." && pwd)"
LAB="$APP/neural-lab"
UNIFIED="$APP/stt-lab/unified"
AAR="${1:?Supply the exact local Sherpa AAR path}"
: "${ANDROID_HOME:?Supply Android SDK root}"
test -f "$ANDROID_HOME/platforms/android-35/android.jar"
test "$(stat -c %s "$AAR")" = 58117176
printf '%s  %s\n' 1a0408dd0b315e20c2f7a340476c56e5581e923f44e0dc38e9f7750640905efc "$AAR" | sha256sum -c -
test "$(git hash-object "$APP/app/src/main/assets/index.html")" = 0a1c44bee45260b385e0a0f3825dd7492f3d982c
grep -Fq 'NEURAL_ADMITTED = false' "$HERE/NaturalVoice.java"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cp "$HERE/settings_neural.gradle" "$tmp/settings.gradle"
mkdir -p "$tmp/app/src/main" "$tmp/app/libs" "$tmp/fixtures"
cp -R "$APP/app/src/main/." "$tmp/app/src/main/"
unzip -p "$AAR" classes.jar > "$tmp/app/libs/sherpa-onnx-2.0.4-classes.jar"
test -s "$tmp/app/libs/sherpa-onnx-2.0.4-classes.jar"
sha256sum "$tmp/app/libs/sherpa-onnx-2.0.4-classes.jar"
cp "$FLUID/"{NaturalVoice,MainActivity,UnifiedSpeech,SmartVoiceSetup}.java "$tmp/app/src/main/java/ro/spark/memory/"
sed -e 's/android:minSdkVersion="23"/android:minSdkVersion="28"/' -e '/android.permission.RECORD_AUDIO/a\    <uses-permission android:name="android.permission.INTERNET"/>\n    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE"/>' "$UNIFIED/AndroidManifest.xml" > "$tmp/app/src/main/AndroidManifest.xml"
grep -Fq 'NEURAL_ADMITTED = false' "$FLUID/NaturalVoice.java"
grep -Fq 'RUNTIME_ADMITTED=false' "$FLUID/ParakeetEntry.java"
grep -Fq 'setBlockNetworkLoads(true)' "$FLUID/MainActivity.java"
grep -Fq 'setAllowUniversalAccessFromFileURLs(false)' "$FLUID/MainActivity.java"
mkdir -p "$tmp/app/src/main/res" "$tmp/app/src/main/java/ro/spark/memory/stt/lab"
cp -R "$UNIFIED/res/." "$tmp/app/src/main/res/"
cp "$APP/stt-lab/AndroidSpeechProbe.java" "$UNIFIED/"{SpeechLabActivity,SttMetrics}.java "$FLUID/"{ParakeetCapture,BargeMonitor}.java "$tmp/app/src/main/java/ro/spark/memory/stt/lab/"
cp "$FLUID/natural_voice.js" "$tmp/app/src/main/assets/"
python3 - "$HERE" "$FLUID" "$UNIFIED" "$APP/stt-lab" "$tmp/app/src/main/assets/voice_unified.js" <<'PY'
import sys
from pathlib import Path
h,smart,u,s,out=map(Path,sys.argv[1:])
parts=["(function(){\n'use strict';\n"]
for name,p in [("HFCore",smart/"handsfree_session.cjs"),("STTPolicy",s/"stt_policy.cjs"),("UnifiedHelpers",u/"unified_helpers.cjs")]:
    parts.append("const "+name+"=(function(){const module={exports:{}};\n"+p.read_text(encoding="utf-8")+"\nreturn module.exports;})();\n")
parts.extend([(smart/"voice_host.js").read_text(encoding="utf-8"),"\n})();\n"])
data="".join(parts).encode("utf-8")
assert len(data)<=131072
out.write_bytes(data)
PY
node --check "$tmp/app/src/main/assets/voice_unified.js"
node --check "$tmp/app/src/main/assets/natural_voice.js"
node "$FLUID/voice_fluidity_test.cjs"
mkdir -p "$tmp/app/src/main/java/ro/spark/memory/neural/lab"
for f in ModelStore.java PlaybackGate.java WarmEngine.java SupertonicProbe.kt NeuralPlaybackWorker.kt NeuralEntry.kt; do
    cp "$LAB/$f" "$tmp/app/src/main/java/ro/spark/memory/neural/lab/"
done
cp "$SMART/"{ModelStore,SmartModelDownload}.java "$SMART/NeuralEntry.kt" "$FLUID/"{ParakeetEntry,NarrationSegments}.java "$FLUID/NeuralPlaybackWorker.kt" "$tmp/app/src/main/java/ro/spark/memory/neural/lab/"
javac --release 8 -d "$tmp/fixtures" "$FLUID/"{NarrationSegments,NarrationSegmentsTest}.java "$SMART/"{ModelStore,SmartModelDownload,SmartModelDownloadTest}.java "$LAB/"{WarmEngine,WarmEngineTest,ModelStoreTest,PlaybackGate,PlaybackGateTest}.java
for t in WarmEngineTest ModelStoreTest PlaybackGateTest SmartModelDownloadTest NarrationSegmentsTest; do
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
        applicationId 'ro.spark.memory.rc3.voiceneural.setup'
        minSdk 28
        targetSdk 35
        versionCode 114
        versionName '1.0-rc3-voice-fluidity-lab'
    }
    compileOptions { sourceCompatibility JavaVersion.VERSION_1_8; targetCompatibility JavaVersion.VERSION_1_8 }
    kotlinOptions { jvmTarget = '1.8' }
}
dependencies { implementation files('libs/sherpa-onnx-2.0.4-classes.jar') }
// Report exact packaged runtime classpath and archive notice entries, not just declared coordinates.
tasks.register('runtimeEvidence') {
    doLast {
        configurations.debugRuntimeClasspath.files.sort { it.name }.each { f ->
            if (!f.isFile()) throw new GradleException("Unexpected non-file runtime input")
            def md = java.security.MessageDigest.getInstance('SHA-256')
            f.withInputStream { input ->
                byte[] buf = new byte[65536]
                int n
                while ((n = input.read(buf)) != -1) md.update(buf, 0, n)
            }
            println("RUNTIME_INPUT " + f.name + " " + f.length() + " " + md.digest().encodeHex().toString())
            if (f.name.endsWith('.jar') || f.name.endsWith('.aar')) {
                new java.util.zip.ZipFile(f).withCloseable { z ->
                    z.entries().each { e ->
                        if (!e.directory && e.name.toLowerCase(java.util.Locale.ROOT).matches('.*(license|notice|copying|copyright).*')) {
                            if (e.size < 0 || e.size > 2097152) throw new GradleException("Notice size outside audit bounds")
                            byte[] data = z.getInputStream(e).withCloseable { it.bytes }
                            println("RUNTIME_NOTICE " + f.name + " " + e.name + " " + java.security.MessageDigest.getInstance('SHA-256').digest(data).encodeHex().toString())
                        }
                    }
                }
            }
        }
    }
}
GRADLE
gradle --version | grep -Fx 'Gradle 8.9'
gradle -p "$tmp" :app:compileDebugKotlin :app:compileDebugJavaWithJavac :app:runtimeEvidence --no-daemon --max-workers=2
test ! -d "$tmp/app/build/outputs/apk"
printf '%s\n' 'NEURAL_UNIFIED_COMPILE_ONLY=PASS'
