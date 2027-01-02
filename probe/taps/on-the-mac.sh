#!/usr/bin/env bash
# On the PC, in a checkout of this branch with `pnpm install` done: builds the app as scripts/mac-sim-run.sh does and runs testTaps on
# Sara's Mac, one turn of its lock per device.   bash probe/taps/on-the-mac.sh <out folder> ["iPad Air 11-inch (M4)" "iPhone 18 Pro"]
set -euo pipefail
out=${1:?out folder}; shift; mkdir -p "$out"; out=$(cd "$out" && pwd)
[ $# -gt 0 ] || set -- "iPad Air 11-inch (M4)" "iPhone 18 Pro"
cd "$(git rev-parse --show-toplevel)"
id=$(scripts/mac-build-sim.sh | tee /dev/stderr | sed -n 's/^app //p' | tail -1); [ -n "$id" ]
. scripts/mac-lock.sh
at=Developer/studium-autopilot-taps failed=0
stop() { ssh mac "pkill -TERM -f '$at/[u]nit.sh'" < /dev/null > /dev/null 2>&1 || true; mac_unlock; }
for device in "$@"; do
  slug=$(printf %s "$device" | tr -cs 'A-Za-z0-9' -)
  mac_lock; trap stop EXIT
  tar -C probe/taps -cf - Host UITests project.yml unit.sh | ssh mac "mkdir -p ~/$at && rm -rf ~/$at/UITests ~/$at/out && tar -C ~/$at -xf - && tr -d '\r' < ~/$at/unit.sh > ~/$at/u && mv ~/$at/u ~/$at/unit.sh"
  ssh mac "nohup caffeinate -s -i -t 3600 bash ~/$at/unit.sh '$device' '$id' > ~/$at/unit.log 2>&1 < /dev/null &" < /dev/null
  echo "$(date +%H:%M) $device runs"
  until ssh mac "test -f ~/$at/out/finished" < /dev/null; do
    sleep ${SA_LOCK_POLL:-20}; [ $((waited = ${waited:-0} + ${SA_LOCK_POLL:-20})) -lt 3000 ] || { echo "no end after 50 min"; break; }
  done; waited=0
  mkdir -p "$out/$slug"; ssh mac "tar -C ~/$at/out -cf - ." < /dev/null | tar -C "$out/$slug" -xf -
  stop
  cat "$out/$slug/results.txt" "$out/$slug/finished" || true
  grep -q '^xcodebuild 0, .* 0 failed' "$out/$slug/finished" 2> /dev/null || failed=1
done
exit $failed
