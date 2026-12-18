#!/usr/bin/env bash
# Builds the CI-only test fixture APK (applicationId com.facebook.lite) with the same toolchain.
set -euo pipefail
SDK="${ANDROID_SDK_ROOT:-${ANDROID_SDK:-$HOME/android-sdk}}"
BT="$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)"
AJ="$(ls "$SDK"/platforms/*/android.jar | sort -V | tail -1)"
JAVA_HOME="${JAVA_HOME:-$HOME/jdk}"
OUT="build/fixture"
rm -rf "$OUT" && mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex"

"$BT/aapt2" link -o "$OUT/base.ap_" -I "$AJ" \
  --manifest fixture/AndroidManifest.xml \
  --min-sdk-version 24 --target-sdk-version 34 \
  --version-code 1 --version-name 1.0 \
  --java "$OUT/gen" \
  -A fixture/assets

"$JAVA_HOME/bin/javac" -encoding UTF-8 -nowarn -source 11 -target 11 \
  -classpath "$AJ" -d "$OUT/classes" $(find fixture/src "$OUT/gen" -name '*.java')

"$BT/d8" --lib "$AJ" --min-api 24 --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
(cd "$OUT/dex" && zip -q -X "../base.ap_" classes.dex)
"$BT/zipalign" -f -p 4 "$OUT/base.ap_" "$OUT/aligned.apk"
"$BT/apksigner" sign --ks "${KEYSTORE:-build/debug.keystore}" --ks-pass pass:android --key-pass pass:android \
  --out build/fixture-facebook-lite.apk "$OUT/aligned.apk"
ls -la build/fixture-facebook-lite.apk
