#!/usr/bin/env bash
# One virtual Windows 11 for several rounds. livevm.sh start | round <n>; a round waits for probe/live/<n>.ps1 on the branch probe/windows-widgets-live-$GITHUB_RUN_ID.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); work=/mnt/win
if [ "$1" = start ]; then
  sudo chmod 666 /dev/kvm; sudo mkdir -p $work/{storage,share/in,share/out,oem}; sudo chown -R "$USER" $work; cp "$here/live.ps1" $work/oem/
  printf 'powershell -NoProfile -ExecutionPolicy Bypass -File C:\\OEM\\live.ps1\r\n' > $work/oem/install.bat
  docker run -d --name win --device=/dev/kvm --device=/dev/net/tun --cap-add NET_ADMIN -e VERSION=10e -e RAM_SIZE=8G -e CPU_CORES=4 -e DISK_SIZE=40G \
    -v $work/storage:/storage -v $work/share:/shared -v $work/oem:/oem dockurr/windows@sha256:16fd7c39a3e48bb946d29c59dc6015942e5b900a1fa5d7e5552053bfc48ee2ea > /dev/null; exit
fi
n=$2; mkdir -p "out/$n"; [ -e $work/stopped ] && exit 0
for i in $(seq 600); do
  git fetch -q --depth 1 origin probe/windows-widgets-live-$GITHUB_RUN_ID 2>/dev/null || true
  git cat-file -e FETCH_HEAD:probe/live/stop 2>/dev/null && { touch $work/stopped $work/share/stop; echo stopped; exit 0; }
  git cat-file -e "FETCH_HEAD:probe/live/$n.ps1" 2>/dev/null && break; sleep 5
  [ "$i" -lt 600 ] || { touch $work/stopped; echo "no round $n"; exit 0; }
done
mkdir -p "$work/share/in/$n"; git archive FETCH_HEAD probe | tar x -C "$work/share/in/$n"; 
# What the round needs done on this side of the virtual PC, before Windows gets its script.
[ -e "$work/share/in/$n/probe/live/$n.sh" ] && { bash "$work/share/in/$n/probe/live/$n.sh" "$work" 2>&1 | tee "out/$n/host.txt" || true; }
touch "$work/share/in/$n.ready"
for i in $(seq 900); do [ -e "$work/share/out/$n.done" ] && break; sleep 1; done
cp -r "$work/share/out/$n/." "out/$n/" || echo "round $n gave nothing"; tr -d '\r\000' < "out/$n/log.txt" | head -150 || true; cat "out/$n/errors.txt" "out/$n/limit.txt" 2>/dev/null | head -20 || true

[ -e $work/tap ] && { gzip -c $work/tap/flows.jsonl > "out/$n/flows.jsonl.gz"; sudo cp $work/tap/headers.pcap "out/$n/" 2>/dev/null || true; cp $work/tap/tap.log "out/$n/"; sudo chmod -R a+r "out/$n"; } || true
