#!/usr/bin/env bash
# Only on the branch trial/onboarding: records the first start in each design on the booted runner's simulator, with the real
# keyboard. Usage: trial-record.sh <app id> <device> <out> <run>…; a run is <design>:<light|dark>[:short]. Stills and one video per run.
set -uo pipefail
app=~/Developer/studium-autopilot-apps/$1.app device=$2 out=$3
shift 3
bundle=io.github.pdotwalt.studiumautopilot
mkdir -p "$out"
defaults write com.apple.iphonesimulator ConnectHardwareKeyboard -bool false
udid=$(xcrun simctl list devices available | grep -F "    $device (" | head -1 | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/')
[ -n "$udid" ] || { echo "no simulator $device"; exit 1; }
work=$(mktemp -d)
cp -R scripts/rotator "$work/src"
(cd "$work/src" && xcodegen generate --quiet && xcodebuild build-for-testing -project SARotator.xcodeproj -scheme Rotator \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath "$work/dd" -quiet) > "$out/driver-build.log" 2>&1 \
  || { tail -30 "$out/driver-build.log"; exit 1; }
xctestrun=$(ls "$work"/dd/Build/Products/*.xctestrun | head -1)
xcrun simctl boot "$udid" 2> /dev/null || true
xcrun simctl bootstatus "$udid" -b > /dev/null
until=$(( $(date +%s) + 60 ))
while [ "$(date +%s)" -lt "$until" ] && [ "$(sysctl -n vm.loadavg | awk '{print int($2)}')" -ge 6 ]; do sleep 3; done
xcrun simctl ui "$udid" content_size large
xcrun simctl status_bar "$udid" override --time 9:41 --batteryState charged --batteryLevel 100 --wifiBars 3 --cellularBars 4 || true
# No "slide to type" card and no autocorrect over the first field.
for key in DidShowContinuousPathIntroduction KeyboardDidShowProductivityTutorial; do
  xcrun simctl spawn "$udid" defaults write com.apple.keyboard.preferences "$key" -bool true || true
  xcrun simctl spawn "$udid" defaults write com.apple.Preferences "$key" -bool true || true
done
failed=0
for run in "$@"; do
  IFS=: read -r design look short <<< "$run"
  dir=$out/$design-$look
  mkdir -p "$dir"
  xcrun simctl ui "$udid" appearance "$look"
  xcrun simctl uninstall "$udid" "$bundle" 2> /dev/null || true
  xcrun simctl install "$udid" "$app"
  xcrun simctl io "$udid" recordVideo --codec h264 --force "$dir.mov" > "$dir/record.log" 2>&1 &
  recorder=$!
  for _ in $(seq 1 100); do grep -q "Recording started" "$dir/record.log" && break; sleep 0.1; done
  python3 -c 'import time; print(time.time())' > "$dir/began.txt"
  TEST_RUNNER_SA_FAST=$([ "$look" = dark ] && echo 1 || echo 0) TEST_RUNNER_SA_DESIGN=$design TEST_RUNNER_SA_OUT=$dir TEST_RUNNER_SA_SHORT=$([ "$short" = short ] && echo 1 || echo 0) \
    xcodebuild test-without-building -xctestrun "$xctestrun" -destination "id=$udid" \
    -only-testing:RotatorUITests/StartTests/testStart > "$dir/test.log" 2>&1 || { failed=1; grep -E "error|XCTAssert" "$dir/test.log" | head -5; }
  kill -INT "$recorder" 2> /dev/null
  wait "$recorder" 2> /dev/null
  echo "$run: $(ls "$dir"/*.png 2> /dev/null | wc -l | tr -d ' ') stills"
done
xcrun simctl shutdown "$udid" || true
exit "$failed"
