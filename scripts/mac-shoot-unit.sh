#!/usr/bin/env bash
# Runs on the Mac, sent by scripts/mac-sim-run.sh under the Mac lock: one simulator, one install, the shots listed in plan.tsv of
# the run folder $1 (with unit.env and settings.tsv). Each shot is moved into the shared store
# ~/Developer/studium-autopilot-shots/<key>.png the moment it is taken, so a run waiting for the same shot fetches it at once.
# Prints "shot <key>" per stored shot; "blank <key>" for one that still showed the splash after retakes and "failed <key>" for one
# whose gesture failed (both left in the run folder, never stored: a wrong shot would be served for days); "note …" for something
# the caller should pass on; and "yield" when it stopped early because its turn of the lock was used up and others are waiting.
#
# plan.tsv, one launch per line, "-" for an empty field (bash's read merges empty tab-separated fields):
#   look  route  tap  type  turn  main-key  action  after-key
# The route is opened by a fresh launch; then the device turns, the taps and typing happen, main-key is shot, the action (scroll
# or drag) runs and after-key is shot, and the device turns back. Gestures go to one DriverTests session (scripts/rotator), which
# costs one UI test start per run instead of one per gesture.
set -uo pipefail
dir=$1
. "$dir/unit.env"
bundle=io.github.pdotwalt.studiumautopilot
app=~/Developer/studium-autopilot-apps/$APP_ID.app
store=~/Developer/studium-autopilot-shots
logs=~/Library/Logs/agents/studium-autopilot
films=/tmp/sa-dumps/films
queue=~/Developer/.studium-autopilot.queue
mkdir -p "$store" "$logs"
[ -d "$app" ] || { echo "note no app $APP_ID on the Mac"; exit 1; }
find "$store" -type f -mtime +3 -delete 2> /dev/null
find "$logs/runs" -mindepth 1 -maxdepth 1 -mtime +1 -exec rm -rf {} + 2> /dev/null
deadline=$(( $(date +%s) + TURN_LEFT ))
drive_dir=$dir/drive
driver_pid="" burner_loop="" n=0 answer="" seen_ready=0 noready=0

# Simulator extensions that burn CPU for nothing on the 8 GB Mac (wallpaper posters, on-device intelligence); stopped, not killed,
# because launchd would start them again at once.
burners() { pkill -STOP -f 'simruntime.*(MercuryPosterExtension|intelligencecontextd)' 2> /dev/null || true; }

drive() { # op [argument]: one command for DriverTests; its answer lands in $answer
  n=$((n + 1))
  printf '%s\n%s\n' "$1" "${2:-}" > "$drive_dir/$n.tmp" && mv "$drive_dir/$n.tmp" "$drive_dir/$n.cmd"
  local until=$(( $(date +%s) + 400 ))
  while [ ! -f "$drive_dir/$n.done" ]; do
    if [ "$(date +%s)" -ge "$until" ] || ! kill -0 "$driver_pid" 2> /dev/null; then
      answer="error: the UI test driver stopped (mac:~/Library/Logs/agents/studium-autopilot/driver.log)"
      # A late answer would land on the next route: the rest of the run goes without gestures.
      [ -z "$driver_pid" ] || kill "$driver_pid" 2> /dev/null
      driver_pid=""
      return 1
    fi
    sleep 0.1
  done
  answer=$(cat "$drive_dir/$n.done")
  [ "$answer" = ok ]
}

cleanup() {
  film_stop
  if [ -n "$driver_pid" ]; then
    drive quit || true
    [ -z "$driver_pid" ] || kill "$driver_pid" 2> /dev/null
    driver_pid=""
  fi
  [ -z "$burner_loop" ] || kill "$burner_loop" 2> /dev/null
  burner_loop=""
  # Only this run's simulator: after a lost connection, this may run while the next holder's is up.
  [ -z "${udid:-}" ] || xcrun simctl shutdown "$udid" > /dev/null 2>&1 || true
  # The wallpaper extension's renders grew to 21 GB in one iPad simulator (11.11.2026); they are made again on the next boot.
  [ -z "${udid:-}" ] || rm -rf ~/Library/Developer/CoreSimulator/Devices/"$udid"/data/Library/Application\ Support/PRBPosterExtensionDataStore
}
trap cleanup EXIT
# A dropped SSH connection shows as SIGPIPE at the next output.
trap 'exit 1' HUP TERM INT PIPE

start_driver() {
  local rot=~/Developer/studium-autopilot-rotator/$ROTATOR xctestrun
  xctestrun=$(ls "$rot"/dd/Build/Products/*.xctestrun 2> /dev/null | head -1)
  if [ -z "$xctestrun" ]; then
    { (cd "$rot/src" && xcodegen generate --quiet) &&
      nice -n 15 xcodebuild build-for-testing -project "$rot/src/SARotator.xcodeproj" -scheme Rotator \
        -destination 'generic/platform=iOS Simulator' -derivedDataPath "$rot/dd" -quiet; } < /dev/null > "$logs/rotator-build.log" 2>&1 \
      || { echo "note the UI test driver didn't build (mac:~/Library/Logs/agents/studium-autopilot/rotator-build.log)"; return 1; }
    xctestrun=$(ls "$rot"/dd/Build/Products/*.xctestrun | head -1)
    (cd ~/Developer/studium-autopilot-rotator && ls -t | tail -n +4 | while read -r old; do rm -rf "$old"; done)
  fi
  rm -rf "$drive_dir" && mkdir -p "$drive_dir"
  /usr/libexec/PlistBuddy -c "Set :RotatorUITests:SystemAttachmentLifetime keepNever" "$xctestrun" 2> /dev/null \
    || /usr/libexec/PlistBuddy -c "Add :RotatorUITests:SystemAttachmentLifetime string keepNever" "$xctestrun" 2> /dev/null || true
  TEST_RUNNER_SA_DRIVE_DIR=$drive_dir xcodebuild test-without-building -xctestrun "$xctestrun" -destination "id=$udid" \
    -only-testing:RotatorUITests/DriverTests > "$logs/driver.log" 2>&1 < /dev/null &
  driver_pid=$!
  local until=$(( $(date +%s) + 420 ))
  while [ ! -f "$drive_dir/started" ]; do
    if [ "$(date +%s)" -ge "$until" ] || ! kill -0 "$driver_pid" 2> /dev/null; then
      echo "note the UI test driver didn't start (mac:~/Library/Logs/agents/studium-autopilot/driver.log)"
      return 1
    fi
    sleep 0.5
  done
}

wait_ready() { # longest wait in s. The screenshot build writes Library/Caches/sa-ready once the screen has drawn; a build from
  # before that signal existed gets a fixed wait instead.
  if [ "$noready" = 1 ]; then sleep "$WAIT"; return; fi
  local until=$(( $(date +%s) + $1 ))
  while [ ! -f "$ready" ]; do
    if [ "$(date +%s)" -ge "$until" ]; then
      if [ "$seen_ready" = 0 ]; then
        echo "note no ready signal from this build: waiting $WAIT s per screen instead"
        noready=1
      fi
      return
    fi
    sleep 0.25
  done
  seen_ready=1
  sleep 0.5
}

film_pid=""
# Trial only: what the gestures of a route do, as a film the workflow collects.
film_start() { # name
  mkdir -p "$films"
  xcrun simctl io "$udid" recordVideo --codec h264 --force "$films/$1.mp4" > "$films/$1.log" 2>&1 < /dev/null &
  film_pid=$!
  local until=$(( $(date +%s) + 10 ))
  while ! grep -q 'Recording started' "$films/$1.log" 2> /dev/null && [ "$(date +%s)" -lt "$until" ]; do sleep 0.2; done
}
film_stop() {
  [ -n "$film_pid" ] || return 0
  kill -INT "$film_pid" 2> /dev/null || true
  wait "$film_pid" 2> /dev/null || true
  film_pid=""
}

launch() { # route ("-" for none), longest wait
  xcrun simctl terminate "$udid" "$bundle" > /dev/null 2>&1 || true
  rm -f "$ready"
  local args=()
  [ "$DEMO" = 1 ] && args=(-saDemo 1)
  [ -z "${CONNECTOR:-}" ] || args+=(-saConnector "$CONNECTOR")
  [ "$1" = - ] || args+=(-saRoute "$1")
  # macOS's bash 3.2 calls an empty array unbound under set -u, hence the ${a[@]+...} form.
  xcrun simctl launch "$udid" "$bundle" ${args[@]+"${args[@]}"} > /dev/null
  wait_ready "$2"
}

shoot() { # key, 1 when the gestures before it worked. Without the ready signal, a shot as small as the splash is retaken until
  # two in a row match.
  local file=$dir/$1.png small=150000 size last="" try
  if [ "$2" != 1 ]; then
    xcrun simctl io "$udid" screenshot --type=png "$file" > /dev/null 2>&1
    echo "failed $1"
    return
  fi
  [[ "$DEVICE" == iPad* ]] && small=250000
  for try in 1 2 3 4; do
    xcrun simctl io "$udid" screenshot --type=png "$file" > /dev/null 2>&1
    size=$(stat -f %z "$file" 2> /dev/null || echo 0)
    if [ "$noready" = 0 ] || [ "$size" -ge "$small" ] || [ "$size" = "$last" ]; then
      mv "$file" "$store/$1.png" && echo "shot $1"
      return
    fi
    last=$size
    sleep 3
  done
  echo "blank $1"
}

udid=$(xcrun simctl list devices available | grep -F "    $DEVICE (" | head -1 | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/')
[ -n "$udid" ] || { echo "note no simulator named $DEVICE"; exit 1; }
xcrun simctl boot "$udid" 2> /dev/null || true
xcrun simctl bootstatus "$udid" -b > /dev/null
burners
( while sleep 10 && kill -0 $$ 2> /dev/null; do burners; done ) < /dev/null > /dev/null 2>&1 &
burner_loop=$!
# A freshly booted simulator runs dozens of daemons for a while; launching into that makes the app look slow. Wait until the
# 1-minute load is below 6, at most 60 s.
settle_until=$(( $(date +%s) + 60 ))
while [ "$(date +%s)" -lt "$settle_until" ] && [ "$(sysctl -n vm.loadavg | awk '{print int($2)}')" -ge 6 ]; do sleep 3; done
xcrun simctl ui "$udid" content_size "$TEXT_SIZE"

# Always, portrait too: a simulator keeps the orientation of its last run, and shots are stored under their orientation.
start_driver || exit 1
drive turn "$ORIENTATION" || { echo "note turning to $ORIENTATION: $answer"; exit 1; }
xcrun simctl status_bar "$udid" override --time 9:41 --batteryState charged --batteryLevel 100 --wifiBars 3 --cellularBars 4 \
  2> /dev/null || true
xcrun simctl uninstall "$udid" "$bundle" 2> /dev/null || true
xcrun simctl install "$udid" "$app"
ready="$(xcrun simctl get_app_container "$udid" "$bundle" data)/Library/Caches/sa-ready"
# The first launch sets up (demo sign-in, first refresh); later launches only open a route. Its ready signal comes once that
# refresh has ended, which a busy simulator can take more than a minute for; the next launch would kill it halfway.
launch - 180

if [ -n "$FIRST_NAME" ] || [ -s "$dir/settings.tsv" ]; then
  xcrun simctl terminate "$udid" "$bundle" 2> /dev/null || true
  sleep 1
  db="$(dirname "$(dirname "$ready")")/Application Support/SQLite/studium-autopilot.db"
  # SQL quotes doubled through a variable: bash 3.2 keeps the backslashes of ${x//\'/\'\'}.
  q="'" sql=""
  [ -z "$FIRST_NAME" ] || sql="UPDATE user_row SET value = json_set(value, '\$.firstName', '${FIRST_NAME//$q/$q$q}')
    WHERE kind = 'profile' AND deleted = 0;"
  while IFS=$'\t' read -r key value; do
    sql="$sql INSERT OR REPLACE INTO device_value (key, value) VALUES ('${key//$q/$q$q}', '${value//$q/$q$q}');"
  done < "$dir/settings.tsv"
  sqlite3 "$db" "$sql" || echo "note the demo settings could not be written"
fi

look_now="" done_count=0 rows=$(wc -l < "$dir/plan.tsv") rows_start=$(date +%s)
while IFS=$'\t' read -r look route tap type turn main action after <&3; do
  # Past the turn and others waiting: stop only when more than 5 minutes of this device are left (at its pace so far). Coming
  # back costs a new boot, driver start and install (1.5-3 min), more than finishing a short rest would keep the others waiting.
  now=$(date +%s)
  if [ "$done_count" -gt 0 ] && [ -n "$TICKET" ] && [ "$now" -ge "$deadline" ] \
    && [ $(( (rows - done_count) * (now - rows_start) / done_count )) -gt 300 ] \
    && ls "$queue" 2> /dev/null | grep -v -x -F "$TICKET" | grep -q .; then
    echo yield
    break
  fi
  # A run whose connection dropped may still be going; the lock has moved on, so it stops.
  if [ -n "$TICKET" ] && [ "$(cat ~/Developer/.studium-autopilot.lock/owner 2> /dev/null)" != "$TICKET" ]; then
    echo "note the Mac lock is no longer this run's"
    exit 1
  fi
  done_count=$((done_count + 1))
  [ "$look" = "$look_now" ] || { xcrun simctl ui "$udid" appearance "$look"; look_now=$look; }
  launch "$route" 20
  ok=1
  [ "$turn" = - ] || drive turn "$turn" || { ok=0; echo "note turn on $route: $answer"; }
  [ "$tap" = - ] || film_start "$done_count-$look"
  [ "$tap" = - ] || drive tap "$tap" || { ok=0; echo "note tap $tap on $route: $answer"; }
  [ "$type" = - ] || drive type "$type" || { ok=0; echo "note typing on $route: $answer"; }
  [ "$tap" = - ] || { sleep 1; film_stop; }
  [ "$main" = - ] || shoot "$main" "$ok"
  if [ "$action" != - ]; then
    drive "$action" || { ok=0; echo "note $action on $route: $answer"; }
    shoot "$after" "$ok"
  fi
  [ "$turn" = - ] || drive turn "$ORIENTATION" || true
done 3< "$dir/plan.tsv"
xcrun simctl ui "$udid" appearance light
xcrun simctl ui "$udid" content_size large
