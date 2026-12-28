#!/usr/bin/env bash
# Installs the APK on the running emulator, opens the app and fails if it crashes. Used by android-test.yml.
set -euo pipefail
apk=$1
pkg=no.cie.varde
mkdir -p smoke
adb install -r "$apk"
adb logcat -c
adb shell monkey -p "$pkg" -c android.intent.category.LAUNCHER 1
sleep 30
adb exec-out screencap -p > smoke/start.png
adb shell uiautomator dump /sdcard/ui.xml || true
adb pull /sdcard/ui.xml smoke/ui.xml || true
adb logcat -d > smoke/logcat.txt
if grep -E "FATAL EXCEPTION|Fatal signal|ReactNativeJS.*(Error|Exception)" smoke/logcat.txt; then
  echo "Crash or JS error found"; exit 1
fi
adb shell pidof "$pkg" || { echo "App is not running"; exit 1; }
