#!/usr/bin/env bash
# Prefer the documented hosted runner SDK; only provision missing components.
set -euo pipefail
: "${RUNNER_TEMP:?}" "${GITHUB_ENV:?}"
ndk=29.0.14206865
sdk=''
for candidate in "${ANDROID_HOME:-}" "${ANDROID_SDK_ROOT:-}" /usr/local/lib/android/sdk; do
  if [[ -n "$candidate" && -f "$candidate/platforms/android-35/android.jar" && -x "$candidate/build-tools/35.0.0/apksigner" && -x "$candidate/ndk/$ndk/toolchains/llvm/prebuilt/linux-x86_64/bin/aarch64-linux-android28-clang++" ]]; then
    sdk="$candidate"; break
  fi
done
if [[ -z "$sdk" ]]; then
  for candidate in "${ANDROID_HOME:-}" "${ANDROID_SDK_ROOT:-}" /usr/local/lib/android/sdk; do
    if [[ -n "$candidate" && -d "$candidate" && -w "$candidate" ]]; then sdk="$candidate"; break; fi
  done
  if [[ -z "$sdk" ]]; then sdk="$RUNNER_TEMP/android-sdk"; mkdir -p "$sdk"; fi
  manager=''
  for candidate in "$sdk/cmdline-tools/latest/bin/sdkmanager" "$sdk"/cmdline-tools/*/bin/sdkmanager; do
    if [[ -x "$candidate" ]]; then manager="$candidate"; break; fi
  done
  if [[ -z "$manager" ]]; then
    archive="$RUNNER_TEMP/android-cmdline-15859902.zip"
    curl -fL --retry 2 -o "$archive" https://dl.google.com/android/repository/commandlinetools-linux-15859902_latest.zip
    printf '%s  %s\n' 4e4c464f145a7512b57d088ac6c278c03c9eea610886b35a5e0804e74eedf583 "$archive" | sha256sum -c -
    unpack="$(mktemp -d "$RUNNER_TEMP/android-cli.XXXXXX")"
    unzip -q "$archive" -d "$unpack"
    mkdir -p "$sdk/cmdline-tools"
    test ! -e "$sdk/cmdline-tools/15859902"
    mv "$unpack/cmdline-tools" "$sdk/cmdline-tools/15859902"
    manager="$sdk/cmdline-tools/15859902/bin/sdkmanager"
    rm -f "$archive"; rmdir "$unpack"
  fi
  # Reuse the runner's already accepted SDK licenses; do not silently accept new terms.
  missing=()
  [[ -f "$sdk/platforms/android-35/android.jar" ]] || missing+=('platforms;android-35')
  [[ -x "$sdk/build-tools/35.0.0/apksigner" ]] || missing+=('build-tools;35.0.0')
  [[ -x "$sdk/ndk/$ndk/toolchains/llvm/prebuilt/linux-x86_64/bin/aarch64-linux-android28-clang++" ]] || missing+=("ndk;$ndk")
  if (( ${#missing[@]} )); then "$manager" --sdk_root="$sdk" --install "${missing[@]}" </dev/null; fi
fi
ndk_root="$sdk/ndk/$ndk"
test -f "$sdk/platforms/android-35/android.jar"
for tool in apksigner zipalign aapt; do test -x "$sdk/build-tools/35.0.0/$tool"; done
test -x "$ndk_root/toolchains/llvm/prebuilt/linux-x86_64/bin/aarch64-linux-android28-clang++"
grep -Eq '^Pkg.Revision[[:space:]]*=[[:space:]]*29\.0\.14206865[[:space:]]*$' "$ndk_root/source.properties"
printf 'ANDROID_HOME=%s\nANDROID_SDK_ROOT=%s\nANDROID_NDK=%s\nANDROID_NDK_HOME=%s\nANDROID_NDK_ROOT=%s\n' "$sdk" "$sdk" "$ndk_root" "$ndk_root" "$ndk_root" >> "$GITHUB_ENV"
printf 'SDK=%s\nNDK=%s\n' "$sdk" "$ndk_root"
