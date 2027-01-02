#!/usr/bin/env bash
# A virtual Windows 11 that restarts and is switched off while reminders come due. vm.sh <package folder> <out>
# After t0 (the app handed over its reminders and quit): A 90 s · restart at 150 · B 450, after the restart, the app never opened again ·
# off from 480 · C 560, more than 5 min before the next start · D 870, less than 5 min before it · on at 930 · E 1260 · click on E · then the timed task.
set -euo pipefail
pkg=$(realpath "$1"); mkdir -p "$2"; out=$(realpath "$2"); work=/mnt/win; sudo mkdir -p $work/{storage,share,oem,mon}; sudo chown -R "$USER" $work
cp -r "$pkg"/. $work/oem/
echo '{"task":15,"reminders":[{"tag":"A","after":90},{"tag":"B","after":450},{"tag":"C","after":560},{"tag":"D","after":870},{"tag":"E","after":1260},{"tag":"cancelled","after":100}]}' > $work/oem/plan.json
printf 'powershell -NoProfile -ExecutionPolicy Bypass -File C:\\OEM\\setup.ps1 -From C:\\OEM -Share \\\\host.lan\\Data > \\\\host.lan\\Data\\setup.log 2>&1\r\n' > $work/oem/install.bat
docker run -d --name win --device=/dev/kvm --device=/dev/net/tun --cap-add NET_ADMIN --stop-timeout 150 -e VERSION=11e -e RAM_SIZE=8G -e CPU_CORES=4 -e DISK_SIZE=40G \
  -e MONITOR="unix:/mon/qemu.sock,server=on,wait=off" -v $work/storage:/storage -v $work/share:/shared -v $work/oem:/oem -v $work/mon:/mon \
  dockurr/windows@sha256:16fd7c39a3e48bb946d29c59dc6015942e5b900a1fa5d7e5552053bfc48ee2ea
shot() { sudo python3 - "$1" <<'P' || echo "no picture $1"
import socket,sys,time
s=socket.socket(socket.AF_UNIX); s.connect("/mnt/win/mon/qemu.sock"); time.sleep(.3); s.recv(9999); s.sendall(f"screendump /mon/{sys.argv[1]}.png -f png\n".encode()); time.sleep(1.5)
P
sudo cp "$work/mon/$1.png" "$out/" 2>/dev/null || true; }
logs() { cp $work/share/*.log "$out/" 2>/dev/null || true; docker logs win > "$out/docker.txt" 2>&1 || true; }
trap logs EXIT
began=$(date +%s); n=0
until grep -qs ' t0 ' $work/share/app.log; do
  sleep 10; n=$((n + 1)); [ $((n % 18)) = 0 ] && { echo "$(date -u +%T) still installing"; docker logs --tail 2 win 2>&1 | tail -c 300; shot install; }
  [ $(($(date +%s) - began)) -lt 3000 ] || { echo "Windows never got there"; cat $work/share/setup.log 2>/dev/null; exit 1; }
done
t0=$(grep -o ' t0 [0-9]*' $work/share/app.log | grep -o '[0-9]*$' | tail -1); echo "$(date -u +%T) t0 after $(($(date +%s) - began)) s"
at() { local s=$((t0 + $1 - $(date +%s))); [ $s -gt 0 ] && sleep $s; echo "$(date -u +%T) t0+$1 $2"; }
at 94 "A is due, app closed"; shot A-app-closed
at 150 "restart"; docker stop win > /dev/null; docker start win > /dev/null
at 300 "after the restart"; shot restarted
at 454 "B is due, app not opened since the restart"; shot B-after-restart
at 480 "off"; docker stop win > /dev/null; echo "$(date -u +%T) is off"
at 930 "on"; docker start win > /dev/null
for s in 960 990 1020 1080; do at $s "after C and D were missed"; shot "after-off-$s"; done
at 1264 "E is due"; shot E-after-off; touch $work/share/click; at 1285 "clicked"; shot E-clicked
for s in $(seq 1400 100 3000); do at $s "waiting for the timed task"; tr -d '\r\000' < $work/share/app.log | grep -q 'refresh done' && break; done; shot end; logs
for f in setup app watch task; do echo "--- $f.log"; tr -d '\r' < "$out/$f.log" 2>/dev/null || true; done
