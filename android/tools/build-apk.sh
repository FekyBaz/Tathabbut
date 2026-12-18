#!/usr/bin/env bash
# Builds the APK without Gradle: aapt2 -> javac -> d8 -> zipalign -> apksigner.
set -euo pipefail
SDK="${ANDROID_SDK_ROOT:-${ANDROID_SDK:-$HOME/android-sdk}}"
BT="$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)"
AJ="$(ls "$SDK"/platforms/*/android.jar | sort -V | tail -1)"
JAVA_HOME="${JAVA_HOME:-$HOME/jdk}"
OUT="build"
rm -rf "$OUT" && mkdir -p "$OUT/res" "$OUT/gen" "$OUT/classes" "$OUT/dex"

"$BT/aapt2" compile --dir app/src/main/res -o "$OUT/res/resources.zip"
# DEBUG_MODE=1 marks the APK debuggable, which is what lets CI drive the dump through an intent.
AAPT_EXTRA=""
if [ "${DEBUG_MODE:-0}" = "1" ]; then AAPT_EXTRA="--debug-mode"; fi

"$BT/aapt2" link -o "$OUT/base.ap_" -I "$AJ" $AAPT_EXTRA \
  --manifest app/src/main/AndroidManifest.xml \
  --min-sdk-version 24 --target-sdk-version 34 \
  --version-code 1 --version-name 0.1.0 \
  --java "$OUT/gen" \
  "$OUT/res/resources.zip"

"$JAVA_HOME/bin/javac" -encoding UTF-8 -nowarn -source 11 -target 11 \
  -classpath "$AJ" -d "$OUT/classes" \
  $(find app/src/main/java "$OUT/gen" -name '*.java')

"$BT/d8" --lib "$AJ" --min-api 24 --output "$OUT/dex" \
  $(find "$OUT/classes" -name '*.class')

(cd "$OUT/dex" && zip -q -X "../base.ap_" classes.dex)
"$BT/zipalign" -f -p 4 "$OUT/base.ap_" "$OUT/aligned.apk"

KEYSTORE="${KEYSTORE:-build/debug.keystore}"
if [ ! -f "$KEYSTORE" ]; then
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$KEYSTORE" -storepass android -keypass android \
    -alias tathabbut -dname "CN=Tathabbut Debug,O=Tathabbut,C=EG" -keyalg RSA -keysize 2048 \
    -validity 10000 >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass pass:android --key-pass pass:android \
  --out "$OUT/tathabbut-android-0.1.0.apk" "$OUT/aligned.apk"
"$BT/apksigner" verify --print-certs "$OUT/tathabbut-android-0.1.0.apk" | head -3
ls -la "$OUT/tathabbut-android-0.1.0.apk"
