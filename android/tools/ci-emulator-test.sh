#!/usr/bin/env bash
# Runs inside the GitHub Actions emulator. Proves the machinery on a real Android runtime:
# the APK installs, the accessibility service binds, the tree is read, the overlay draws, the dump
# screen writes a file. It never signs into Facebook - the fixture page stands in for Facebook Lite,
# which is WebView-based like the fixture.
set -euo pipefail
mkdir -p artifacts/dumps

adb wait-for-device
adb shell input keyevent 82 || true

adb install -r build/tathabbut-android-0.1.0.apk
adb install -r build/fixture-facebook-lite.apk

# Starts the engine from cold with the given extra flags, then puts the fixture in front and scrolls
# once so the WebView builds its accessibility layer. A cold start is the only way the debug intent is
# certain to be delivered: re-starting an app that is already running does not reliably reach
# onNewIntent, and a silent no-op there would look exactly like a broken feature.
start_engine() {
  adb shell am force-stop com.tathabbut.android || true
  adb shell settings put secure accessibility_enabled 1
  adb shell settings put secure enabled_accessibility_services \
    com.tathabbut.android/com.tathabbut.android.TathabbutService
  sleep 2
  adb shell am start -n com.tathabbut.android/.MainActivity --ez enable true --ez auto_dump true \
    --es language ar "$@"
  sleep 2
  adb shell am start -n com.facebook.lite/com.facebook.lite.FixtureActivity
  sleep 8
  adb shell input swipe 540 1600 540 900 300
  sleep 3
}

shot() {
  adb exec-out screencap -p > "artifacts/$1"
  adb logcat -d > "artifacts/logcat-$2.txt"
  node tools/last-covers.mjs "artifacts/logcat-$2.txt" > "artifacts/last-covers-$2.json"
}

adb logcat -c

# 1. Plain notice, light and dark.
start_engine
shot overlay.png light
node tools/check-overlay.mjs artifacts/overlay.png artifacts/last-covers-light.json "light frame" \
  | tee artifacts/overlay-check.txt
adb exec-out run-as com.tathabbut.android ls files/dumps > /dev/null 2>&1 || true
for name in $(adb shell run-as com.tathabbut.android ls files/dumps 2>/dev/null | tr -d '\r'); do
  adb exec-out run-as com.tathabbut.android cat "files/dumps/$name" > "artifacts/dumps/$name"
done
dump="$(ls artifacts/dumps/*.json 2>/dev/null | head -1 || true)"
if [ -z "$dump" ]; then
  echo "FAIL no dump file was written"
  exit 1
fi
node tools/assert-dump.mjs "$dump"
node tools/analyze-dump.mjs "$dump" | tee artifacts/dump-analysis.txt
adb logcat -d -s TATHABBUT_SERVICE TATHABBUT_OVERLAY > artifacts/service-log.txt || true
cat artifacts/service-log.txt

if ! grep -q "overlay attached" artifacts/logcat-light.txt; then
  echo "FAIL the overlay window was never attached"
  exit 1
fi
echo "overlay attached: ok"

adb shell cmd uimode night yes
sleep 4
shot overlay-dark.png dark
node tools/check-overlay.mjs artifacts/overlay-dark.png artifacts/last-covers-dark.json "dark frame" \
  | tee artifacts/overlay-check-dark.txt
adb shell cmd uimode night no
sleep 4

# 2. The Ajr replacement, light and dark: a green-tinted reminder box instead of the plain notice.
start_engine --ez ajr true
shot overlay-ajr.png ajr
node tools/check-overlay.mjs artifacts/overlay-ajr.png artifacts/last-covers-ajr.json "ajr light frame" \
  --border '#10b981' | tee artifacts/overlay-check-ajr.txt
adb logcat -d -s TATHABBUT_SERVICE TATHABBUT_OVERLAY > artifacts/service-log-ajr.txt || true
grep -E "ajr|language set" artifacts/service-log-ajr.txt || true

adb shell cmd uimode night yes
sleep 4
shot overlay-ajr-dark.png ajr-dark
node tools/check-overlay.mjs artifacts/overlay-ajr-dark.png artifacts/last-covers-ajr-dark.json \
  "ajr dark frame" --border '#2ea06b' | tee artifacts/overlay-check-ajr-dark.txt
adb shell cmd uimode night no
sleep 4

# 3. Tapping the reveal pill brings that one comment back and leaves the others hidden.
tapped=$(( $(node -e 'console.log(require("./artifacts/last-covers-ajr-dark.json").covers.length)') - 1 ))
cx=$(node -e 'const c=require("./artifacts/last-covers-ajr-dark.json").pills; const b=c[c.length-1]; console.log(Math.round((b[0]+b[2])/2))')
cy=$(node -e 'const c=require("./artifacts/last-covers-ajr-dark.json").pills; const b=c[c.length-1]; console.log(Math.round((b[1]+b[3])/2))')
echo "tapping the pill of cover $tapped at $cx,$cy"
adb exec-out screencap -p > artifacts/overlay-before-tap.png
adb shell input tap "$cx" "$cy"
sleep 2
adb exec-out screencap -p > artifacts/overlay-revealed.png
node tools/check-reveal.mjs artifacts/overlay-before-tap.png artifacts/overlay-revealed.png \
  artifacts/last-covers-ajr-dark.json "$tapped" | tee artifacts/overlay-reveal-check.txt

if ! adb shell dumpsys accessibility | grep -qi tathabbut; then
  echo "FAIL the accessibility service is not listed as bound"
  exit 1
fi
echo "service bound: ok"

adb logcat -d > artifacts/logcat.txt
adb logcat -d -b crash | tail -40 | tee artifacts/crash.txt
if grep -q "FATAL EXCEPTION" artifacts/logcat.txt; then
  echo "FAIL the app crashed"
  grep -A 25 "FATAL EXCEPTION" artifacts/logcat.txt
  exit 1
fi
echo "no crash in logcat: ok"
