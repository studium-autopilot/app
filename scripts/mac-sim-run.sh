#!/usr/bin/env bash
# Screenshots of this working tree's app in iOS simulators on the Mac, into artifacts/screens/<run>/ on the PC (or --out).
#
#   scripts/mac-sim-run.sh [--demo] [--routes "/,heute=/,/termine::tap=Seiten,/studium/suche::type=Elastizität,/studium::scroll"]
#                          [--devices "iPhone 18 Pro,iPad Air 11-inch (M4)"] [--appearance light,dark] [--landscape]
#                          [--text-size <size>] [--tap <label>] [--type <text>] [--turn portrait|landscape] [--scroll] [--drag]
#                          [--first-name <name>] [--set <device_value key>=<JSON>]... [--name <run> | --out <dir>]
#                          [--connector <state>] [--date <yyyy-mm-dd>] [--app <id>] [--clean] [--fresh] [--wait <s>]
#
# Every shot is identified by what it shows: the app (native fingerprint and JS sources, scripts/mac-build-sim.sh), the day (Heute
# and the dates depend on it), device, orientation, text size, appearance, demo mode, first name, settings, route and gestures. A shot taken before, by any run of any
# worktree, is never taken again: it comes from the PC's cache ($LOCALAPPDATA/studium-autopilot/shots) or the Mac's shared store
# (~/Developer/studium-autopilot-shots, kept three days). While a run waits for the Mac it fetches every few seconds what the
# running one has just shot, and leaves the queue once it has all it asked for. --fresh takes the shots again anyway.
#
# Routes: comma-separated, each "[<name>=]<expo-router path>[::tap=<labels>][::type=<text>][::scroll][::drag]"; the name (else
# the path) ends the file name. Each route is a fresh launch with the launch arguments -saRoute <path> (and -saDemo 1 with
# --demo: a fresh install signs in to the demo university), read only by simulator screenshot builds. --tap presses the button
# with that accessibility label, else the tab of that name, else the first button whose label contains it ("Seiten|Mensa" taps twice,
# "Seiten|Mensa|swipe-back" then swipes from the left edge);
# --type then types into the page's search field and presses Return. --scroll adds "<name>-gescrollt.png" after scrolling up,
# down, pulling past the top and to the end; --drag adds "<name>-gezogen.png" after pulling the open sheet up; a route with a
# tap or typing gets no scroll shot. --turn turns the device after the route opened and back afterwards. --landscape turns
# iPhones and iPads to landscape (else iPads are turned to portrait). --text-size sets Dynamic Type (simctl's names, e.g.
# extra-extra-extra-large; default large). --first-name sets the demo profile's Vorname, --set writes a device setting, e.g.
# --set 'darkVariant="grau"'. --connector makes the AI connector the web harness's stand-in in that state (-saConnector, e.g.
# text-off: links without App Attest, which a simulator lacks, and pairs nothing by itself). --date runs the app on another day (-saDate). --app shoots a build made before (its id from mac-build-sim.sh) instead of this tree's.
#
# The Mac lock (scripts/mac-lock.sh) is taken once for all of the run's devices, not per device, and only when shots are missing.
# After 10 minutes with others waiting, a run gives it up and queues again for the rest: before its next device, or within a
# device when more than 5 minutes of it are left at its pace so far (a shorter rest is finished, since coming back costs a new
# boot and install). Simulators are shut down after every device: the Mac has 8 GB and its owner uses it.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
. scripts/mac-lock.sh
demo=0 routes="/" devices="iPhone 18 Pro,iPad Air 11-inch (M4)" appearance="light,dark" wait=5 name="" out="" landscape=0
tap="" type_text="" text_size=large turn="" scroll=0 drag=0 first_name="" app="" clean="" fresh=0 connector="" date=""
settings=()
while [ $# -gt 0 ]; do
  case "$1" in
    --demo) demo=1 ;;
    --routes) routes=$2; shift ;;
    --devices) devices=$2; shift ;;
    --appearance) appearance=$2; shift ;;
    --wait) wait=$2; shift ;;
    --name) name=$2; shift ;;
    --out) out=$2; shift ;;
    --landscape) landscape=1 ;;
    --tap) tap=$2; shift ;;
    --type) type_text=$2; shift ;;
    --text-size) text_size=$2; shift ;;
    --turn) turn=$2; shift ;;
    --scroll) scroll=1 ;;
    --drag) drag=1 ;;
    --first-name) first_name=$2; shift ;;
    --set) settings+=("$2"); shift ;;
    --connector) connector=$2; shift ;;
    --date) date=$2; shift ;;
    --app) app=$2; shift ;;
    --clean) clean=--clean ;;
    --fresh) fresh=1 ;;
    -h|--help) sed -n '2,30p' "$0"; exit 0 ;;
    *) echo "unknown option $1" >&2; exit 2 ;;
  esac
  shift
done
TURN_LIMIT=600
run=${name:-$(date +%Y%m%d-%H%M%S)}
# The name goes into a path on the Mac and into the command that copies from it.
sa_safe_name --name "$run"
out=${out:-artifacts/screens/$run}
cache=$(sa_pc_cache)/shots
# Not in the trap alone: mac_lock replaces it while waiting, so a run that gave up leaves its folder for the next one to remove.
runs=$(sa_pc_cache)/sim-runs
work=$runs/$$-$RANDOM
mkdir -p "$cache" "$out" "$work"
trap 'rm -rf "$work"' EXIT
find "$cache" -type f -mtime +7 -delete 2> /dev/null || true
find "$runs" -mindepth 1 -maxdepth 1 -mtime +1 -exec rm -rf {} + 2> /dev/null || true

[ -n "$app" ] || app=$(scripts/mac-build-sim.sh $clean | tee /dev/stderr | sed -n 's/^app //p' | tail -1)
[ -n "$app" ] || { echo "no app to shoot" >&2; exit 1; }

slug() { local s; s=$(printf '%s' "${1#/}" | tr -cs 'A-Za-z0-9' '-' | sed 's/^-//; s/-$//'); printf '%s' "${s:-home}"; }
day=${date:-$(TZ=Europe/Berlin date +%F)}
key() { printf '%s' "shot1|$app|$day|$*" | sha256sum | cut -c1-24; }

# The plan: per device a unit (one boot, one install), per appearance and route a launch with up to two shots.
# $work/unit-<u>.env and .rows (the columns of mac-shoot-unit.sh's plan.tsv); $work/names: key, file name.
settings_sorted=$( (( ${#settings[@]} )) && printf '%s\n' "${settings[@]}" | LC_ALL=C sort | paste -sd';' || true)
orientation=portrait
[ "$landscape" = 1 ] && orientation=landscape
IFS=, read -r -a device_list <<< "$devices"
IFS=, read -r -a looks <<< "$appearance"
IFS=, read -r -a route_list <<< "$routes"
: > "$work/names"
u=0
for device in "${device_list[@]}"; do
  u=$((u + 1))
  unit="$device|$orientation|$text_size|demo=$demo|$first_name|$settings_sorted|connector=$connector"
  base=$(slug "$device")
  [ "$orientation" = portrait ] || base="$base-landscape"
  : > "$work/unit-$u.rows"
  for look in "${looks[@]}"; do
    for entry in "${route_list[@]}"; do
      rname="" spec=$entry
      case "$spec" in /*) ;; *=*) rname=${spec%%=*}; spec=${spec#*=} ;; esac
      path=${spec%%::*} opts=""
      [ "$path" = "$spec" ] || opts="::${spec#*::}::"
      rtap=$tap rtype=$type_text rscroll=$scroll rdrag=$drag
      case "$opts" in *::tap=*) rtap=${opts#*::tap=}; rtap=${rtap%%::*} ;; esac
      case "$opts" in *::type=*) rtype=${opts#*::type=}; rtype=${rtype%%::*} ;; esac
      case "$opts" in *::scroll::*) rscroll=1 ;; esac
      case "$opts" in *::drag::*) rdrag=1 ;; esac
      action=-
      if [ "$rdrag" = 1 ]; then action=drag; elif [ "$rscroll" = 1 ] && [ -z "$rtap$rtype" ]; then action=scroll; fi
      file="$base-$look"
      [ "$text_size" = large ] || file="$file-$text_size"
      file="$file-${rname:-$(slug "$path")}"
      shot="$unit|$look|$path|tap=$rtap|type=$rtype|turn=$turn"
      main=$(key "$shot|main")
      printf '%s\t%s\n' "$main" "$file" >> "$work/names"
      after=-
      if [ "$action" != - ]; then
        after=$(key "$shot|$action")
        suffix=gescrollt
        [ "$action" = scroll ] || suffix=gezogen
        printf '%s\t%s\n' "$after" "$file-$suffix" >> "$work/names"
      fi
      printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$look" "$path" "${rtap:--}" "${rtype:--}" "${turn:--}" "$main" "$action" "$after" \
        >> "$work/unit-$u.rows"
    done
  done
  {
    printf '%s=%q\n' DEVICE "$device" ORIENTATION "$orientation" TEXT_SIZE "$text_size" DEMO "$demo" FIRST_NAME "$first_name" \
      WAIT "$wait" APP_ID "$app" CONNECTOR "$connector" DATE "$date"
  } > "$work/unit-$u.env"
done
units=$u
: > "$work/settings.tsv"
for s in ${settings[@]+"${settings[@]}"}; do printf '%s\t%s\n' "${s%%=*}" "${s#*=}" >> "$work/settings.tsv"; done

missing() { cut -f1 "$work/names" | sort -u | while read -r k; do [ -f "$cache/$k.png" ] || echo "$k"; done; }

# Copies shots from the Mac's store into the PC's cache; a file appears in the cache only once complete.
pull() { # file names
  [ $# -gt 0 ] || return 0
  rm -rf "$work/pull" && mkdir -p "$work/pull"
  ssh mac "cd ~/Developer/studium-autopilot-shots && COPYFILE_DISABLE=1 tar --no-xattrs -cf - $*" | tar -C "$work/pull" -xf - \
    || { echo "fetching shots from the Mac failed" >&2; return 1; }
  mv -f "$work/pull"/*.png "$cache/"
}

# Moves the shots another run has put into the Mac's store since into the PC's cache. Succeeds when nothing is missing any more.
fetch() {
  local want have
  want=$(missing)
  [ -n "$want" ] || return 0
  have=$(printf '%s\n' "$want" | ssh -q mac 'cd ~/Developer/studium-autopilot-shots 2> /dev/null && while read -r k; do
    [ -f "$k.png" ] && echo "$k.png"; done; true') || return 1
  [ -n "$have" ] || return 1
  pull $have || return 1
  [ -z "$(missing)" ]
}

if [ "$fresh" = 1 ]; then
  keys=$(cut -f1 "$work/names" | sort -u)
  for k in $keys; do rm -f "$cache/$k.png"; done
  printf '%s\n' "$keys" | ssh mac 'cd ~/Developer/studium-autopilot-shots 2> /dev/null && while read -r k; do rm -f "$k.png"; done; true'
fi
before=$(missing | wc -l)
taken=0 spoilt=()
rotator=$( (cd scripts/rotator && find . -type f ! -path './SARotator.xcodeproj/*' | LC_ALL=C sort | xargs sha256sum) \
  | sha256sum | cut -c1-12)
fetch || true
while [ -n "$(missing)" ]; do
  echo "$(missing | wc -l) shot(s) to take"
  rc=0
  SA_LOCK_POLL=5 SA_LOCK_WAIT_HOOK=fetch mac_lock || rc=$?
  # mac_lock sets its own EXIT trap.
  trap 'mac_unlock; rm -rf "$work"' EXIT
  [ $rc -ne 3 ] || { echo "the shots were taken by another run while this one waited"; break; }
  [ $rc -eq 0 ] || exit $rc
  turn_start=$(date +%s) yielded=0
  fetch || true
  ssh mac "test -d ~/Developer/studium-autopilot-rotator/$rotator/src" || {
    ssh mac "mkdir -p ~/Developer/studium-autopilot-rotator/$rotator/src"
    tar -C scripts/rotator -cf - --exclude SARotator.xcodeproj . | ssh mac "tar -C ~/Developer/studium-autopilot-rotator/$rotator/src -xf -"
  }
  for u in $(seq 1 "$units"); do
    have=$(missing)
    awk -F'\t' -v have="$have" 'BEGIN { n = split(have, k, "\n"); for (i = 1; i <= n; i++) m[k[i]] = 1 }
      ($6 in m) || ($8 in m) { if (!($6 in m)) $6 = "-"; if (!($8 in m)) { $7 = "-"; $8 = "-" }; print }' OFS='\t' \
      "$work/unit-$u.rows" > "$work/plan.tsv"
    [ -s "$work/plan.tsv" ] || continue
    left=$(( TURN_LIMIT - ($(date +%s) - turn_start) ))
    [ $left -gt 0 ] || left=0
    # Booting another simulator for a turn that is over would only keep the others waiting.
    if [ $left -eq 0 ] && [ -n "${SA_TICKET:-}" ] \
      && ssh mac "ls ~/Developer/.studium-autopilot.queue | grep -v -x -F '$SA_TICKET' | grep -q ."; then
      yielded=1
      echo "others are waiting: queueing again for the rest"
      break
    fi
    dir=$work/u$u && rm -rf "$dir" && mkdir -p "$dir"
    cp "$work/plan.tsv" "$work/settings.tsv" "$dir/"
    { cat "$work/unit-$u.env"; printf '%s=%q\n' TICKET "${SA_TICKET:-}" TURN_LEFT "$left" ROTATOR "$rotator"; } > "$dir/unit.env"
    remote=Library/Logs/agents/studium-autopilot/runs/$run-$u-$$
    tar -C "$dir" -cf - . | ssh mac "mkdir -p ~/$remote && tar -C ~/$remote -xf -"
    echo "${device_list[$((u - 1))]}: $(wc -l < "$dir/plan.tsv") launch(es)"
    ssh mac "nice -n 10 bash -s -- ~/$remote" < scripts/mac-shoot-unit.sh | tee "$dir/log" | grep '^note' >&2 || true
    shots=$(sed -n 's/^shot //p' "$dir/log")
    [ -z "$shots" ] || pull $(printf '%s.png ' $shots) || true
    taken=$(( taken + $(printf '%s' "$shots" | grep -c . || true) ))
    # Shots that showed the splash or followed a failed gesture: delivered for a look, never cached.
    while read -r what k; do
      f=$(awk -F'\t' -v k="$k" '$1 == k { print $2; exit }' "$work/names")
      suffix=leer
      [ "$what" = blank ] || suffix=fehler
      spoilt+=("$f-$suffix.png")
      scp -q "mac:$remote/$k.png" "$out/$f-$suffix.png" || true
    done < <(grep -E '^(blank|failed) ' "$dir/log" || true)
    grep -qx yield "$dir/log" && { yielded=1; echo "others are waiting: queueing again for the rest"; break; }
  done
  mac_unlock
  [ "$yielded" = 1 ] || break
done

got=0
while IFS=$'\t' read -r k f; do
  [ -f "$cache/$k.png" ] && cp "$cache/$k.png" "$out/$f.png" && got=$((got + 1))
done < "$work/names"
total=$(wc -l < "$work/names")
echo "screenshots: $out/ ($got of $total; $taken taken now, $(( got - taken )) taken before)"
[ ${#spoilt[@]} -eq 0 ] || echo "not cached (splash after retakes, or a gesture failed; see the notes above): ${spoilt[*]}" >&2
[ "$got" -eq "$total" ] || { echo "missing: $(missing | wc -l) shot(s)" >&2; exit 1; }
