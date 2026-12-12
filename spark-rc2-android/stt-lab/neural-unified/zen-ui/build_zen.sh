#!/usr/bin/env bash
# Isolated owner-test build. Source gates remain false; only this scratch candidate permits explicit model consent.
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
SMART="$HERE/smart-setup"
FLUID="$HERE/voice-fluidity"
ZEN="$HERE/zen-ui"
APP="$(cd "$HERE/../.." && pwd)"
LAB="$APP/neural-lab"
UNIFIED="$APP/stt-lab/unified"
test "$#" = 5
AAR="$1"
LITE="$2"
PATCHED="$3"
OUT="$4"
NOTICES="$5"
test -d "$NOTICES"
(cd "$NOTICES" && sha256sum -c SHA256SUMS.txt)
test -f "$NOTICES/supertonic-original.txt" && test -f "$NOTICES/litert-aar-THIRD_PARTY_NOTICE.txt.txt"
printf '%s  %s\n' 0d944a9110fed9a9602d60e0423a272903e7bd21ab060490774efc77c2275e9f "$NOTICES/supertonic-original.txt" | sha256sum -c -
test ! -e "$OUT"
(cd "$LITE" && sha256sum -c SHA256SUMS.txt)
(cd "$PATCHED" && sha256sum -c SHA256SUMS.txt)
test "$(sha256sum "$LITE/libspark_parakeet.so" | cut -d' ' -f1)" = 69e1ecaecdcab88800a8079abeeb099c9df9931553657947226aebc12fdbaff3
printf '%s  %s\n' e5b7e3413a8b428b1a1b669f368cf613058868bc7b63e10d0b9c2e6ba55c97d8 "$LITE/libLiteRt.so" b0e5854593c017f4539cf19f4764bf3f8853ab8c6099d12ab118b3c023d57bb7 "$PATCHED/arm64-v8a/libonnxruntime.so" 21b8c4ee9d63165f0e2f3727f12b4bb04b4d90c5bc35be697164b8ead6e6d73a "$PATCHED/arm64-v8a/libsherpa-onnx-jni.so" | sha256sum -c -
test "$(sha256sum "$LITE/libspark_parakeet.so"|cut -d' ' -f1)" != 9718c4e369fdaaa448e5dcae12c55aa292d243d8ac7131259c4947e365bb72c9
: "${ANDROID_HOME:?Supply Android SDK root}"
test -f "$ANDROID_HOME/platforms/android-35/android.jar"
test "$(stat -c %s "$AAR")" = 58117176
printf '%s  %s\n' 1a0408dd0b315e20c2f7a340476c56e5581e923f44e0dc38e9f7750640905efc "$AAR" | sha256sum -c -
test "$(git hash-object "$APP/app/src/main/assets/index.html")" = 0a1c44bee45260b385e0a0f3825dd7492f3d982c
grep -Fq 'NEURAL_ADMITTED = false' "$HERE/NaturalVoice.java"
grep -Fq 'RUNTIME_ADMITTED=false' "$HERE/ParakeetEntry.java"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cp "$HERE/settings_neural.gradle" "$tmp/settings.gradle"
mkdir -p "$tmp/app/src/main" "$tmp/app/libs" "$tmp/fixtures"
cp -R "$APP/app/src/main/." "$tmp/app/src/main/"
unzip -p "$AAR" classes.jar > "$tmp/app/libs/sherpa-onnx-2.0.4-classes.jar"
test -s "$tmp/app/libs/sherpa-onnx-2.0.4-classes.jar"
sha256sum "$tmp/app/libs/sherpa-onnx-2.0.4-classes.jar"
mkdir -p "$tmp/app/src/main/jniLibs/arm64-v8a"
for so in "$LITE/"*.so "$PATCHED/arm64-v8a/"*.so; do
  name="$(basename "$so")"; test ! -e "$tmp/app/src/main/jniLibs/arm64-v8a/$name"; cp "$so" "$tmp/app/src/main/jniLibs/arm64-v8a/$name"
done
READELF="$ANDROID_NDK/toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-readelf"
"$READELF" -d "$tmp/app/src/main/jniLibs/arm64-v8a/"*.so > "$tmp/needed.txt"
if grep -F "[libc++_shared.so]" "$tmp/needed.txt" >/dev/null; then
  stl="$ANDROID_NDK/toolchains/llvm/prebuilt/linux-x86_64/sysroot/usr/lib/aarch64-linux-android/libc++_shared.so"
  test -f "$stl"
  if test -f "$tmp/app/src/main/jniLibs/arm64-v8a/libc++_shared.so"; then cmp "$stl" "$tmp/app/src/main/jniLibs/arm64-v8a/libc++_shared.so"; else cp "$stl" "$tmp/app/src/main/jniLibs/arm64-v8a/"; fi
fi
cp "$FLUID/"{NaturalVoice,UnifiedSpeech}.java "$tmp/app/src/main/java/ro/spark/memory/"
cp "$ZEN/"{MainActivity,SmartVoiceSetup,DownloadNetworkPolicy}.java "$tmp/app/src/main/java/ro/spark/memory/"
cp "$ZEN/"{zen.js,zen.css} "$tmp/app/src/main/assets/"
node --check "$ZEN/zen.js"
node --check "$ZEN/voice_host.js"
sed -e 's/android:minSdkVersion="23"/android:minSdkVersion="28"/' -e '/android.permission.RECORD_AUDIO/a\    <uses-permission android:name="android.permission.INTERNET"/>\n    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE"/>' "$UNIFIED/AndroidManifest.xml" > "$tmp/app/src/main/AndroidManifest.xml"
grep -Fq 'NEURAL_ADMITTED = false' "$FLUID/NaturalVoice.java"
grep -Fq 'RUNTIME_ADMITTED=false' "$FLUID/ParakeetEntry.java"
grep -Fq 'setBlockNetworkLoads(true)' "$ZEN/MainActivity.java"
grep -Fq 'setAllowUniversalAccessFromFileURLs(false)' "$ZEN/MainActivity.java"
mkdir -p "$tmp/app/src/main/res" "$tmp/app/src/main/java/ro/spark/memory/stt/lab"
cp -R "$UNIFIED/res/." "$tmp/app/src/main/res/"
cp "$APP/stt-lab/AndroidSpeechProbe.java" "$UNIFIED/"{SpeechLabActivity,SttMetrics}.java "$FLUID/"{ParakeetCapture,BargeMonitor}.java "$tmp/app/src/main/java/ro/spark/memory/stt/lab/"
cp "$FLUID/natural_voice.js" "$tmp/app/src/main/assets/"
python3 - "$HERE" "$FLUID" "$ZEN" "$UNIFIED" "$APP/stt-lab" "$tmp/app/src/main/assets/voice_unified.js" <<'PY'
import sys
from pathlib import Path
h,smart,zen,u,s,out=map(Path,sys.argv[1:])
parts=["(function(){\n'use strict';\n"]
for name,p in [("HFCore",smart/"handsfree_session.cjs"),("STTPolicy",s/"stt_policy.cjs"),("UnifiedHelpers",u/"unified_helpers.cjs")]:
    parts.append("const "+name+"=(function(){const module={exports:{}};\n"+p.read_text(encoding="utf-8")+"\nreturn module.exports;})();\n")
parts.extend([(zen/"voice_host.js").read_text(encoding="utf-8"),"\n})();\n"])
data="".join(parts).encode("utf-8")
assert len(data)<=131072
out.write_bytes(data)
PY
node --check "$tmp/app/src/main/assets/voice_unified.js"
node --check "$tmp/app/src/main/assets/natural_voice.js"
node "$FLUID/voice_fluidity_test.cjs"
node "$FLUID/voice_fluidity_ui_test.cjs"
node "$ZEN/zen_ui_test.cjs"
node "$ZEN/sapphire_resume_test.cjs" "$APP/app/src/main/assets/index.html"
cp "$FLUID/handsfree_session.cjs" "$UNIFIED/handsfree_session.test.cjs" "$tmp/fixtures/"
node "$tmp/fixtures/handsfree_session.test.cjs"
mkdir -p "$tmp/app/src/main/java/ro/spark/memory/neural/lab"
for f in ModelStore.java PlaybackGate.java WarmEngine.java SupertonicProbe.kt NeuralPlaybackWorker.kt NeuralEntry.kt; do
    cp "$LAB/$f" "$tmp/app/src/main/java/ro/spark/memory/neural/lab/"
done
cp "$SMART/"{ModelStore,SmartModelDownload}.java "$SMART/NeuralEntry.kt" "$FLUID/"{ParakeetEntry,NarrationSegments}.java "$FLUID/NeuralPlaybackWorker.kt" "$tmp/app/src/main/java/ro/spark/memory/neural/lab/"
# Only activate in the temporary owner-test overlay. No model is selected/installed automatically.
sed -i 's/NEURAL_ADMITTED = false/NEURAL_ADMITTED = true/' "$tmp/app/src/main/java/ro/spark/memory/NaturalVoice.java"
sed -i 's/RUNTIME_ADMITTED=false/RUNTIME_ADMITTED=true/' "$tmp/app/src/main/java/ro/spark/memory/neural/lab/ParakeetEntry.java"
grep -Fq 'NEURAL_ADMITTED = true' "$tmp/app/src/main/java/ro/spark/memory/NaturalVoice.java"
grep -Fq 'RUNTIME_ADMITTED=true' "$tmp/app/src/main/java/ro/spark/memory/neural/lab/ParakeetEntry.java"
mkdir "$tmp/app/src/main/assets/neural-notices"
cp "$NOTICES/"* "$tmp/app/src/main/assets/neural-notices/"
# Bind the corresponding source to the exact commit, not a mutable branch.
git rev-parse HEAD > "$tmp/app/src/main/assets/neural-notices/SOURCE_COMMIT.txt"
sed -i 's/android:label="@string\/app_name"/android:label="SPARK"/' "$tmp/app/src/main/AndroidManifest.xml"

javac --release 8 -d "$tmp/fixtures" "$ZEN/"{DownloadNetworkPolicy,DownloadNetworkPolicyTest}.java "$FLUID/"{NarrationSegments,NarrationSegmentsTest}.java "$SMART/"{ModelStore,SmartModelDownload,SmartModelDownloadTest}.java "$LAB/"{WarmEngine,WarmEngineTest,ModelStoreTest,PlaybackGate,PlaybackGateTest}.java
java -cp "$tmp/fixtures" ro.spark.memory.DownloadNetworkPolicyTest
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
        applicationId 'ro.spark.memory.rc3.voiceneural.sapphire'
        minSdk 28
        targetSdk 35
        ndk { abiFilters 'arm64-v8a' }
        versionCode 115
        versionName '1.0-rc3-sapphire-glass'
    }
    compileOptions { sourceCompatibility JavaVersion.VERSION_1_8; targetCompatibility JavaVersion.VERSION_1_8 }
    kotlinOptions { jvmTarget = '1.8' }
    packaging { jniLibs { keepDebugSymbols += ['**/*.so']; useLegacyPackaging = false } }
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
gradle -p "$tmp" :app:assembleDebug :app:runtimeEvidence --no-daemon --max-workers=2 | tee "$tmp/gradle-result.txt"
python3 - "$tmp/gradle-result.txt" "$HERE/v111_r4_receipt.json" <<'PY'
import json, sys
from pathlib import Path
expected={n['file']:(str(n['bytes']),n['sha256']) for n in json.loads(Path(sys.argv[2]).read_text())['runtime_classpath']}
actual={}
for line in Path(sys.argv[1]).read_text().splitlines():
    if line.startswith('RUNTIME_INPUT '):
        _,name,size,sha=line.split()
        assert name not in actual
        actual[name]=(size,sha)
assert actual==expected,(actual,expected)
print('R4_RUNTIME_CLASSPATH_EXACT=PASS')
PY
apk="$tmp/app/build/outputs/apk/debug/app-debug.apk"
bt="$ANDROID_HOME/build-tools/35.0.0"
mkdir "$OUT"
"$bt/apksigner" verify --verbose --print-certs "$apk" | tee "$OUT/signature.txt"
# Isolated test package: no in-place replacement or uninstall of v114.
grep -F 'Verified using v2 scheme (APK Signature Scheme v2): true' "$OUT/signature.txt"
echo 'SIGNING=ISOLATED_TEST_PACKAGE; V114_UPDATE_NOT_SUPPORTED'
"$bt/zipalign" -c -P 16 4 "$apk"
"$bt/aapt" dump badging "$apk" | tee "$OUT/badging.txt"
"$bt/aapt" dump permissions "$apk" | tee "$OUT/permissions.txt"
grep -F "package: name='ro.spark.memory.rc3.voiceneural.sapphire'" "$OUT/badging.txt"
grep -F "sdkVersion:'28'" "$OUT/badging.txt"
grep -F "versionCode='115'" "$OUT/badging.txt"
grep -F 'android.permission.RECORD_AUDIO' "$OUT/permissions.txt"
grep -F 'android.permission.INTERNET' "$OUT/permissions.txt"
grep -F 'android.permission.ACCESS_NETWORK_STATE' "$OUT/permissions.txt"
python3 - "$OUT/permissions.txt" <<'PY'
import re,sys
s=open(sys.argv[1]).read()
p=set(re.findall(r"uses-permission: name='([^']+)'",s))
assert p=={'android.permission.RECORD_AUDIO','android.permission.INTERNET','android.permission.ACCESS_NETWORK_STATE'},p
PY
python3 - "$apk" "$APP/app/src/main/assets/index.html" "$tmp/app/src/main" "$READELF" <<'PY'
import re, subprocess, sys, zipfile
from pathlib import Path
apk, bank, src, readelf = sys.argv[1:]
src=Path(src)
libs=src/'jniLibs'/'arm64-v8a'
expected={f'lib/arm64-v8a/{p.name}' for p in libs.glob('*.so')}
required={'lib/arm64-v8a/'+n for n in ('libLiteRt.so','libspark_parakeet.so','libonnxruntime.so','libsherpa-onnx-jni.so')}
assert required<=expected
system={'libc.so','libm.so','libdl.so','liblog.so','libandroid.so','libz.so','libatomic.so','libjnigraphics.so','libEGL.so','libGLESv2.so','libGLESv3.so','libOpenSLES.so','libaaudio.so','libmediandk.so','libvulkan.so','libnativewindow.so','libsync.so'}
for p in libs.glob('*.so'):
    hdr=subprocess.check_output([readelf,'-h',str(p)],text=True)
    assert 'AArch64' in hdr,p
    dyn=subprocess.check_output([readelf,'-d',str(p)],text=True)
    needed=set(re.findall(r'NEEDED.*?\[([^\]]+)\]',dyn))
    assert needed<=system|{x.name for x in libs.glob('*.so')},(p.name,needed)
    loads=[line.split()[-1] for line in subprocess.check_output([readelf,'-lW',str(p)],text=True).splitlines() if line.strip().startswith('LOAD ')]
    assert loads and all(int(x,16)>=16384 for x in loads),(p.name,loads)
    print(p.name,sorted(needed),loads)
with zipfile.ZipFile(apk) as z:
    assert z.testzip() is None
    assert len(z.namelist())==len(set(z.namelist()))
    assert z.read('assets/index.html')==Path(bank).read_bytes()
    actual={n for n in z.namelist() if n.startswith('lib/') and n.endswith('.so')}
    assert actual==expected
    for n in actual: assert z.read(n)==(libs/Path(n).name).read_bytes()
    for n in ('natural_voice.js','voice_unified.js','zen.js','zen.css'): assert z.read('assets/'+n)==(src/'assets'/n).read_bytes()
    assert not any(n.endswith(('.onnx','.tflite')) for n in z.namelist())
    notice_dir=src/'assets'/'neural-notices'
    expected_notices={f'assets/neural-notices/{p.name}' for p in notice_dir.iterdir() if p.is_file()}
    assert expected_notices=={n for n in z.namelist() if n.startswith('assets/neural-notices/') and not n.endswith('/')}
    for n in expected_notices: assert z.read(n)==(notice_dir/Path(n).name).read_bytes()
    print('NOTICE_ASSETS_EXACT=PASS')
print('OWNER_TEST_APK_STATIC_PASS; physical inference NOT_RUN')
PY
test "$(stat -c %s "$apk")" -le 57671680
cp "$apk" "$OUT/SPARK-v115-sapphire-glass.apk"
(cd "$OUT" && sha256sum SPARK-v115-sapphire-glass.apk | tee APK-SHA256.txt)
stat -c '%s bytes' "$OUT/SPARK-v115-sapphire-glass.apk" | tee "$OUT/APK-size.txt"
printf '%s\n' 'OWNER_TEST_PACKAGE_PASS; PHYSICAL_NOT_RUN; NO_STABLE_RELEASE'
