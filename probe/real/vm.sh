#!/usr/bin/env bash
# The real app's package on a virtual Windows 11. vm.sh <package folder> <out>. Seconds after t0, when the app handed over its plan and closed:
# A shown, wiped away · B due in a long sleep · C in a long hibernation · D shown, wiped away, then the power is cut · E due meanwhile ·
# F shown, wiped away, then a clean shutdown · G due meanwhile · H clicked with the app closed · uninstalled with I and J waiting.
# No shown one may come back, and none of the others may be missing.
set -euo pipefail
pkg=$(realpath "$1"); mkdir -p "$2"; out=$(realpath "$2"); work=/mnt/win; sudo mkdir -p $work/{storage,share,oem,mon}; sudo chown -R "$USER" $work; mkdir -p "$out/frames"
cp -r "$pkg"/. $work/oem/
printf 'powershell -NoProfile -ExecutionPolicy Bypass -File C:\\OEM\\setup.ps1 -From C:\\OEM -Share \\\\host.lan\\Data > \\\\host.lan\\Data\\setup.log 2>&1\r\n' > $work/oem/install.bat
docker run -d --name win --device=/dev/kvm --device=/dev/net/tun --cap-add NET_ADMIN --stop-timeout 150 -e VERSION=11e -e RAM_SIZE=8G -e CPU_CORES=4 -e DISK_SIZE=40G \
  -e ARGUMENTS="-global ICH9-LPC.disable_s3=0 -global ICH9-LPC.disable_s4=0" -e MONITOR="unix:/mon/qemu.sock,server=on,wait=off" -v $work/storage:/storage -v $work/share:/shared -v $work/oem:/oem -v $work/mon:/mon \
  dockurr/windows@sha256:16fd7c39a3e48bb946d29c59dc6015942e5b900a1fa5d7e5552053bfc48ee2ea
cat > /tmp/qemu.py <<'P'
import socket,sys,time
s=socket.socket(socket.AF_UNIX); s.settimeout(5); s.connect("/mnt/win/mon/qemu.sock"); time.sleep(.2); s.recv(9999); s.sendall((sys.argv[1]+"\n").encode()); time.sleep(float(sys.argv[2])); print(s.recv(9999).decode(errors="replace")[-200:])
P
qemu() { sudo python3 /tmp/qemu.py "$1" "${2:-1}" 2>&1 || true; }
shot() { qemu "screendump /mon/$1.png -f png" 1.2 > /dev/null; sudo cp "$work/mon/$1.png" "$out/" 2>/dev/null || echo "no picture $1"; }
film() { local end=$(($(date +%s) + $1)); while [ "$(date +%s)" -lt $end ]; do qemu "screendump /mon/f.png -f png" .5 > /dev/null; sudo cp $work/mon/f.png "$out/frames/$(date +%s%N | cut -c1-12).png" 2>/dev/null || true; done; }
logs() { cp $work/share/*.log $work/share/*.png "$out/" 2>/dev/null || true; docker logs win > "$out/docker.txt" 2>&1 || true; }
trap logs EXIT
seen() { tr -d '\r\000' < $work/share/watch.log 2>/dev/null | grep -qE "$1"; }
# Has Windows do something and waits for its answer in the log.
n=0; ask() { n=$((n + 1)); printf '. C:\\probe\\lib.ps1\r\n%s\r\n"answer %s"\r\n' "$1" $n > $work/share/do.tmp; mv $work/share/do.tmp $work/share/do.ps1
  for _ in $(seq "${2:-90}"); do seen "answer $n"'$' && { tr -d '\r\000' < $work/share/watch.log | grep "answer $n"'$' | tail -1; return; }; sleep 2; done; echo "NO ANSWER to: $1"; }
began=$(date +%s); i=0
until grep -qs 'ready ' $work/share/setup.log && seen watching; do sleep 10; i=$((i + 1)); [ $((i % 18)) = 0 ] && { echo "$(date -u +%T) still installing"; shot install; }
  [ $(($(date +%s) - began)) -lt 3000 ] || { echo "Windows never got there"; cat $work/share/setup.log; exit 1; }; done
echo "$(date -u +%T) ready after $(($(date +%s) - began)) s"; tr -d '\r' < $work/share/setup.log
ask "Open-App '/einstellungen/mitteilungen'; Drive state; Drive shot '\\\\host.lan\\Data\\settings.png'"; for _ in $(seq 30); do seen 'WAITING [1-9]' && break; sleep 2; done; shot app-open
ask "Drive plan A=60 B=200 C=1040 D=1820 E=1920 F=2460 G=2640 H=3240"; t0=$(tr -d '\r\000' < $work/share/watch.log | grep -o 't0 [0-9]*' | tail -1 | cut -c4-); echo "$(date -u +%T) t0 $t0"
at() { local s=$((t0 + $1 - $(date +%s))); [ $s -gt 0 ] && sleep $s; echo "$(date -u +%T) t0+$1 $2"; }
off() { for _ in $(seq "$1"); do [ "$(docker inspect -f '{{.State.Running}}' win)" = false ] && break; sleep 2; done; echo "$(date -u +%T) running: $(docker inspect -f '{{.State.Running}}' win)"; }
at 50 "A is due, app closed"; film 16; shot A-app-closed; ask "Wipe"
at 120 "sleeps (S3)"; ask "powercfg /h off; Start-Process rundll32 'powrprof.dll,SetSuspendState 0,1,0'" 5 || true; sleep 15; qemu "info status"
at 900 "B was due 700 s ago; wakes"; qemu "info status"; qemu system_wakeup; sleep 5; qemu "info status"; sleep 25; shot B-after-sleep; ask "Wipe; powercfg /h on"
at 990 "hibernates"; ask "shutdown /h" 3 || true; off 60; docker stop win > /dev/null 2>&1 || true
at 1700 "C was due 660 s ago; on again"; docker start win > /dev/null; at 1790 "after hibernation"; shot C-after-hibernation; ask "Wipe"
at 1830 "D was shown"; ask "Wipe"
at 1880 "power cut, D wiped away before, E due while off"; logs; docker kill win > /dev/null
at 2040 "on"; docker start win > /dev/null
for s in $(seq 2100 30 2440); do at $s "the timed task"; seen 'SHOWN.*Verpasste.*Abgabe E' && break; done; sleep 15; shot E-missed
at 2475 "F was shown"; ask "Wipe"; at 2510 "shut down as a student does"; ask "shutdown /s /t 0" 3 || true; off 75; docker stop win > /dev/null 2>&1 || true
at 2760 "on, G was due while off"; docker start win > /dev/null
for s in $(seq 2820 30 3200); do at $s "the timed task"; seen 'SHOWN.*Verpasste.*Abgabe G' && break; done; sleep 15; shot G-missed; ask "Wipe"
at 3230 "H is due"; film 25; ask "powershell -NoProfile -ExecutionPolicy Bypass -File C:\\probe\\click.ps1"; film 25; shot H-clicked
ask "Get-Process 'Studium Autopilot' -ErrorAction SilentlyContinue | Stop-Process -Force; Wipe; Open-App; Drive plan I=120 J=3600"
ask "Get-AppxPackage *StudiumAutopilot | Remove-AppxPackage; 'left of its data: ' + (Test-Path \"\$env:LOCALAPPDATA\\Packages\\\$family\")"
sleep 130; shot uninstalled
ask "Get-WinEvent -FilterHashtable @{LogName='System'; ProviderName='Microsoft-Windows-Kernel-Power','Microsoft-Windows-Kernel-General','Microsoft-Windows-Winlogon','Microsoft-Windows-Power-Troubleshooter'} -MaxEvents 200 | ? { \$_.Id -in 12,13,41,42,107,506,507,7001,7002 } | % { \$_.TimeCreated.ToUniversalTime().ToString('HH:mm:ss') + ' ' + \$_.Id }"
logs; echo '--- watch.log'; tr -d '\r' < "$out/watch.log"
sudo apt-get update -qq > /dev/null 2>&1; sudo apt-get install -y -qq ffmpeg > /dev/null 2>&1 && ls "$out/frames"/*.png | sed "s/.*/file '&'\nduration 0.7/" > /tmp/list && ffmpeg -y -loglevel error -f concat -safe 0 -i /tmp/list -vf "scale=1280:-2" -pix_fmt yuv420p -r 10 "$out/closed-reminders.mp4" && rm -rf "$out/frames"
