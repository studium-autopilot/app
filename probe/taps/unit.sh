#!/bin/bash
# Runs on Sara's Mac, under its lock: one headless simulator, testTaps, then shut down. No clock, no sudo, no sound; demo data only.
# testTapsPlanned needs another date and stays on GitHub. Arguments: device name, app id. Writes into ./out; out/finished says how it ended.
set -uo pipefail
cd "$(dirname "$0")"; here=$PWD; device=$1; app=~/Developer/studium-autopilot-apps/$2.app
bundle=io.github.pdotwalt.studiumautopilot; out=$here/out; dir=$here/talk
rm -rf "$out" "$dir"; mkdir -p "$out" "$dir"
udid=$(xcrun simctl list devices available | grep -F "    $device (" | head -1 | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/')
loop="" film="" burner="" test="" verdict="stopped early"
finish() {
  trap '' HUP TERM INT
  [ -z "$loop$burner$test" ] || kill $loop $burner $test 2> /dev/null
  [ -z "$film" ] || { kill -INT "$film" 2> /dev/null; for _ in 1 2 3 4 5 6 7 8 9 10; do kill -0 "$film" 2> /dev/null || break; sleep 1; done; kill "$film" 2> /dev/null; }
  if [ -n "$udid" ]; then
    xcrun simctl uninstall "$udid" $bundle > /dev/null 2>&1
    xcrun simctl shutdown "$udid" > /dev/null 2>&1
  fi
  cp "$dir"/* "$out/" 2> /dev/null
  echo "$verdict" > "$out/finished"
}
trap finish EXIT
trap 'exit 1' HUP TERM INT
[ -n "$udid" ] && [ -d "$app" ] || { verdict="no device $device or no app $2"; exit 1; }
xcodegen generate --quiet
nice -n 15 xcodebuild build-for-testing -project SARotator.xcodeproj -scheme Rotator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath dd -quiet > "$out/build.log" 2>&1 < /dev/null || { verdict="the test didn't build"; exit 1; }
xcrun simctl boot "$udid" 2> /dev/null; xcrun simctl bootstatus "$udid" -b > /dev/null
( while sleep 20; do pkill -STOP -f 'simruntime.*(MercuryPosterExtension|intelligencecontextd)' 2> /dev/null; done ) & burner=$!
xcrun simctl uninstall "$udid" $bundle 2> /dev/null; xcrun simctl install "$udid" "$app" || { verdict="install failed"; exit 1; }
( while sleep 0.3; do
    [ -f "$dir/req" ] || continue
    what=$(sed -n 1p "$dir/req"); arg=$(sed -n 2p "$dir/req"); rm -f "$dir/req"
    if [ "$what" = push ]; then
      printf '{"aps":{"alert":{"title":"Abgabe 3 in B110","body":"morgen, 12:00"}},"body":{"route":"%s"}}' "$arg" > "$dir/push.json"
      xcrun simctl push "$udid" $bundle "$dir/push.json"
    fi
    touch "$dir/done"
  done ) > /dev/null 2>&1 & loop=$!
xcrun simctl io "$udid" recordVideo --codec=h264 --force "$out/film.mp4" > /dev/null 2>&1 & film=$!
TEST_RUNNER_SA_DIR=$dir xcodebuild test-without-building -xctestrun "$(ls dd/Build/Products/*.xctestrun | head -1)" -destination "id=$udid" \
  -only-testing:RotatorUITests/NotificationTapTests/testTaps > "$out/test.log" 2>&1 < /dev/null & test=$!
wait $test; code=$?; test=""
verdict="xcodebuild $code, $(grep -c '^ok' "$dir/results.txt") ok, $(grep -c '^FAIL' "$dir/results.txt") failed"
