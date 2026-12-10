#!/usr/bin/env bash
# The student's folder on Android across a restart, a kill and an uninstall, as one command (AGENTS.md › the student's folder on
# Android). `connectedAndroidTest` runs every test in one process, so it can't show what outlives a process; this runs tests in
# processes of their own:
#   1. a fresh install of the test APK picks Documents/SA-A3a-Test through the system picker and writes a file (writeForRestart);
#   2. the process is stopped (am force-stop), and a new one reads the file without a pick (readableAfterRestart): the grant held;
#   3. a run killed while it replaced a file (KilledPlaceTest): the next process finds the student's file only under its hidden
#      name, and back with its bytes after the sweep the app runs at start;
#   4. uninstalling leaves the file in the folder (adb shell);
#   5. control: reinstalled, the read without a pick must fail, so step 2 proves the kept grant and nothing else.
#
#   bash apps/mobile/modules/document-files/android/restart-check.sh [<adb serial>]
#
# Needs the prebuilt app (`npx expo prebuild --platform android` in apps/mobile), a booted emulator or device, and the SDK's
# tools on PATH (on the PC: `. /d/android/env.sh`). Last line "restart-check: OK" and exit 0, else the step that failed, exit 1.
set -euo pipefail
# Git Bash would rewrite the device paths below into Windows paths.
export MSYS_NO_PATHCONV=1

SERIAL=${1:-${ANDROID_SERIAL:-}}
adb() { command adb ${SERIAL:+-s "$SERIAL"} "$@"; }

# Git Bash: the Windows form (D:/…), which adb.exe takes now that path rewriting is off.
HERE=$(cd "$(dirname "$0")" && { pwd -W 2>/dev/null || pwd; })
PROJECT="$HERE/../../../android"
TEST_PACKAGE=io.github.pdotwalt.studiumautopilot.documentfiles.test
RUNNER=$TEST_PACKAGE/androidx.test.runner.AndroidJUnitRunner
TESTS=io.github.pdotwalt.studiumautopilot.documentfiles
FOLDER=/sdcard/Documents/SA-A3a-Test
FILE="kept after restart.txt"
CR=$(printf '\r')

fail() {
  echo "restart-check: FAILED at $1" >&2
  exit 1
}

[ -x "$PROJECT/gradlew" ] || fail "no prebuilt project at $PROJECT (npx expo prebuild --platform android)"
echo "== build the test APK"
# The app's build.gradle refuses a build whose EXPO_PUBLIC_SA_DEBUG differs from the prebuild's (updates off for the debug start
# URL); the module's test APK has no updates, so it takes whichever the prebuild had.
if grep -q 'expo.modules.updates.ENABLED" android:value="false"' "$PROJECT/app/src/main/AndroidManifest.xml"; then
  export EXPO_PUBLIC_SA_DEBUG=1
else
  unset EXPO_PUBLIC_SA_DEBUG
fi
(cd "$PROJECT" && ./gradlew :document-files:assembleDebugAndroidTest --max-workers=2 -q)
APK=$(ls "$HERE"/build/outputs/apk/androidTest/debug/*.apk | head -n 1)
[ -f "$APK" ] || fail "build: no test APK"

# One test (Class#method) in its own process. Raw output: a pass has a status 0 and no negative status (-2 failure, -3 ignored,
# -4 an assumption that didn't hold, which a missing argument gives).
run() {
  local test=$1
  shift
  adb shell am instrument -w -r "$@" -e class "$TESTS.$test" "$RUNNER" | tr -d "$CR"
}
passed() { grep -q '^INSTRUMENTATION_STATUS_CODE: 0$' <<<"$1" && ! grep -q '^INSTRUMENTATION_STATUS_CODE: -' <<<"$1"; }
failed() { grep -q '^INSTRUMENTATION_STATUS_CODE: -2$' <<<"$1"; }
shown() { grep -E 'Error|Exception|expected|shortMsg' <<<"$1" | head -n 5 || true; }

echo "== 1. fresh install, pick the folder, write"
adb uninstall "$TEST_PACKAGE" >/dev/null 2>&1 || true
adb install -r -t "$APK" >/dev/null
out=$(run TreeAccessTest#writeForRestart)
passed "$out" || { shown "$out"; fail "1. writeForRestart"; }

echo "== 2. stop the process, read in a new one without a pick"
adb shell am force-stop "$TEST_PACKAGE"
[ -z "$(adb shell pidof "$TEST_PACKAGE" | tr -d "$CR")" ] || fail "2. the process is still running"
out=$(run TreeAccessTest#readableAfterRestart -e afterRestart 1)
passed "$out" || { shown "$out"; fail "2. readableAfterRestart: the grant didn't outlive the process"; }
echo "readableAfterRestart: OK"

echo "== 3. a run killed while it replaced a file; the next process finds the file back after the sweep"
out=$(run KilledPlaceTest#killWhileReplacing -e killedPlace kill)
grep -q 'Process crashed' <<<"$out" || { shown "$out"; fail "3. the process wasn't killed while replacing"; }
out=$(run KilledPlaceTest#afterTheKill -e killedPlace after)
passed "$out" || { shown "$out"; fail "3. afterTheKill"; }
echo "afterTheKill: OK"

echo "== 4. uninstall; the file stays"
adb uninstall "$TEST_PACKAGE" >/dev/null
[ -z "$(adb shell pm list packages "$TEST_PACKAGE" | tr -d "$CR")" ] || fail "4. still installed"
listing=$(adb shell ls -l "$FOLDER" | tr -d "$CR")
echo "$listing"
grep -qF "$FILE" <<<"$listing" || fail "4. the file is gone after the uninstall"
[ "$(adb shell cat "'$FOLDER/$FILE'" | tr -d "$CR")" = "kept" ] || fail "4. the file's content changed"

echo "== 5. control: reinstalled, a read without a pick fails"
adb install -r -t "$APK" >/dev/null
out=$(run TreeAccessTest#readableAfterRestart -e afterRestart 1)
failed "$out" || { shown "$out"; fail "5. the reinstalled package read the folder without a pick"; }
echo "control: the read fails without the grant, as it must"
adb uninstall "$TEST_PACKAGE" >/dev/null

echo "restart-check: OK"
