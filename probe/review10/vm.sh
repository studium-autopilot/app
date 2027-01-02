#!/usr/bin/env bash
# The real app's package on a virtual Windows. vm.sh <package folder> <out> <what> <10|11>, with account control on. Times are seconds after the app handed over its plan and closed.
set -euo pipefail
pkg=$(realpath "$1"); what=$3; win=$4; mkdir -p "$2"; out=$(realpath "$2"); work=/mnt/win; sudo mkdir -p $work/{storage,share,oem,mon}; sudo chown -R "$USER" $work; mkdir -p "$out/frames"
cp -r "$pkg"/. $work/oem/
printf 'powershell -NoProfile -ExecutionPolicy Bypass -File C:\\OEM\\setup.ps1 -From C:\\OEM -Share \\\\host.lan\\Data > \\\\host.lan\\Data\\setup.log 2>&1\r\n' > $work/oem/install.bat
boot() {
docker run -d --name win --device=/dev/kvm --device=/dev/net/tun --cap-add NET_ADMIN --stop-timeout 150 -e VERSION=${win}e -e RAM_SIZE=8G -e CPU_CORES=4 -e DISK_SIZE=40G \
  -e ARGUMENTS="-global ICH9-LPC.disable_s3=0 -global ICH9-LPC.disable_s4=0${1:+ -rtc base=$1}" -e MONITOR="unix:/mon/qemu.sock,server=on,wait=off" -v $work/storage:/storage -v $work/share:/shared -v $work/oem:/oem -v $work/mon:/mon \
  dockurr/windows@sha256:16fd7c39a3e48bb946d29c59dc6015942e5b900a1fa5d7e5552053bfc48ee2ea; }
boot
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
  [ $(($(date +%s) - began)) -lt 6000 ] || { echo "Windows never got there"; cat $work/share/setup.log; exit 1; }; done
echo "$(date -u +%T) ready after $(($(date +%s) - began)) s"; tr -d '\r' < $work/share/setup.log
# Account control on, then everything else after that restart.
ask "& C:\\probe\\uac.ps1 $what"; for _ in $(seq 120); do [ "$(tr -d '\r\000' < $work/share/watch.log | grep -o 'Windows started.*' | sort -u | wc -l)" -ge 2 ] && break; sleep 5; done; sleep 20
ask "'UAC ' + (Get-ItemProperty HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System).EnableLUA + ', elevated ' + ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators') + ', Windows ' + (Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion').CurrentBuild"
seen "UAC 1, elevated False" || { echo "account control is not on, or Windows is silent after the restart"; shot silent; logs; tr -d '\r' < "$out/watch.log"; exit 1; }
ask "Open-App '/einstellungen/mitteilungen'; Drive state; Drive shot '\\\\host.lan\\Data\\settings.png'"; for _ in $(seq 30); do seen 'WAITING [1-9]' && break; sleep 2; done; shot app-open
at() { local s=$((t0 + $1 - $(date +%s))); [ $s -gt 0 ] && sleep $s; echo "$(date -u +%T) t0+$1 $2"; }
off() { for _ in $(seq "$1"); do [ "$(docker inspect -f '{{.State.Running}}' win)" = false ] && break; sleep 2; done; echo "$(date -u +%T) running: $(docker inspect -f '{{.State.Running}}' win)"; }
plan() { ask "Drive plan $1"; t0=$(tr -d '\r\000' < $work/share/watch.log | grep -o 't0 [0-9]*' | tail -1 | cut -c4-); echo "$(date -u +%T) t0 $t0"; }
# Waits for the timed task to show a reminder as missed, from one second to another.
missed() { for s in $(seq "$2" 30 "$3"); do at $s "waiting for $1"; seen "SHOWN.*Verpasste.*Abgabe $1" && break; done; sleep 15; shot "$1-missed"; }
# What our program still keeps, and whether Windows' log tells sleep and sign-ins.
left='$f = @(Get-ChildItem "$env:LOCALAPPDATA\Packages\$family" -Recurse -Filter windows-reminders.json -ErrorAction SilentlyContinue)[0]; "kept: " + (@(Get-Content $f.FullName -Raw | ConvertFrom-Json | % { $_ } | % { $_.body -replace " in S100.*" }) -join ", ")'
# The student at the lock screen (the throwaway machine's own password, dockur's default).
unlock() { qemu "sendkey spc" 1 > /dev/null; sleep 4; for k in a d m i n ret; do qemu "sendkey $k" .3 > /dev/null; done; sleep 6; shot "$1"; }
case $what in
hybrid) # "Shut down" in the start menu with fast startup, Windows' default. A stays in the centre, B comes due while off, C after it.
  plan "A=60 B=420 C=2500"; at 130 "A was shown"; shot A; at 180 "shut down as the start menu does"; ask "shutdown /s /hybrid /t 0" 3 || true; off 75
  at 700 "on"; docker start win > /dev/null; missed B 760 2000; ask "$left"; ask "Wipe"; at 2530 "C is due"; ask "$left"; shot C; ask "Wipe"
  for s in $(seq 2700 200 4000); do at $s "nothing may come back"; done; ask "$left"; shot end;;
click) # By hand: the banner with the app closed, "clear all", the timed task and a restart after it, then one from the notification centre. Uninstalled with two waiting.
  plan "A=60"; at 50 "A is due"; film 8; ask "& C:\\probe\\hand.ps1 click 'Abgabe A'"; film 20; shot A-clicked; ask "'app runs: ' + [bool](Get-Process 'Studium Autopilot' -ErrorAction SilentlyContinue)"
  ask "Get-Process 'Studium Autopilot' -ErrorAction SilentlyContinue | Stop-Process -Force; Wipe; Open-App"; plan "B=60 C=90 X=9000"; at 125 "B and C were shown"; ask "& C:\\probe\\hand.ps1 clear"; shot cleared; ask "$left"
  for s in $(seq 300 300 2100); do at $s "nothing may come back"; done; ask "$left"; ask "shutdown /r /t 0" 3 || true
  for s in $(seq 2400 300 3600); do at $s "restarted, nothing may come back"; done; ask "$left"; shot after-restart
  ask "Open-App"; plan "D=60"; at 110 "D's banner is gone"; shot D-before; ask "& C:\\probe\\hand.ps1 click 'Abgabe D' centre"; film 20; shot D-clicked
  ask "Get-Process 'Studium Autopilot' -ErrorAction SilentlyContinue | Stop-Process -Force; Wipe; Open-App"; plan "E=150 F=3600"
  ask "Get-AppxPackage *StudiumAutopilot | Remove-AppxPackage; 'left of its data: ' + (Test-Path \"\$env:LOCALAPPDATA\\Packages\\\$family\")"; sleep 170; shot uninstalled;;
night) # A reviewer's night: hibernated, and the PC's clock stands ten hours later on waking. A, B and C came due 10, 8 and 3 hours before; D comes after.
  ask "(Get-Service w32time).Status"
  plan "A=240 B=7200 C=25200 D=37500"; at 60 "hibernates"; ask "shutdown /h" 3 || true; off 60; docker stop win > /dev/null 2>&1 || true; docker rm win > /dev/null
  at 200 "on again, the clock ten hours later"; boot "$(date -u -d '+10 hours' +%Y-%m-%dT%H:%M:%S)" > /dev/null
  at 300 "awake"; ask "(Get-Date).ToUniversalTime().ToString('s'); $left"; shot night-after-waking; at 400 "unlocks"; unlock night-unlocked; ask "$left"
  for s in 600 900 1200; do at $s "nothing wiped yet"; ask "$left"; done; at 1510 "D is due"; ask "$left"; shot night-D; ask "Wipe"
  for s in $(seq 1600 200 2800); do at $s "nothing may come back"; done; ask "$left"; shot end;;
out) # A stays in the notification centre, C is wiped away alone, B comes due while nobody is signed in and the PC is on. Then a restart.
  plan "A=60 C=90 B=420"; at 130 "A and C were shown"; ask "foreach (\$t in @([Windows.UI.Notifications.ToastNotificationManager]::History.GetHistory(\$id))) { if (\$t.Content.GetXml() -match 'Abgabe C') { [Windows.UI.Notifications.ToastNotificationManager]::History.Remove(\$t.Tag, \$t.Group, \$id); 'C wiped away' } }"
  at 180 "signs out"; ask "shutdown /l" 3 || true; at 240 "signed out"; shot out-signed-out; at 480 "B was due"; shot out-B-due; docker stop win > /dev/null 2>&1 || true; off 5
  at 680 "on again"; docker start win > /dev/null; missed B 740 2000; ask "$left"; ask "Open-App"; sleep 40; ask "Get-Process 'Studium Autopilot' | Stop-Process -Force; $left"; shot out-app-opened
  ask "Wipe"; began2=$(($(date +%s) - t0)); for s in $(seq $((began2 + 200)) 200 $((began2 + 2100))); do at $s "nothing may come back"; done; ask "$left"; shot end
  ask "Open-App; Drive plan Z=3600"; sleep 6; ask "Open-App; Drive plan"; sleep 6; ask "$left";;
cut) # As the first review's, but the power goes through QEMU itself: a killed container installs Windows anew. A and C shown and wiped away, B and D due while off.
  plan "A=60 B=320 C=1100 D=1300"; at 75 "A was shown"; ask "Wipe"; at 200 "still on"; at 230 "power cut"; qemu quit 1 > /dev/null; off 20; docker logs win 2>&1 | tail -2
  at 440 "on"; docker start win > /dev/null; missed B 500 1080; ask "$left"; at 1120 "C was shown"; shot C; ask "Wipe"; at 1150 "shut down as a student does"; ask "shutdown /s /t 0" 3 || true; off 75
  at 1420 "on"; docker start win > /dev/null; missed D 1480 2500; ask "$left"; ask "Wipe"; n2=$(($(date +%s) - t0)); for k in 200 400 600 800 1000 1200; do at $((n2 + k)) "nothing may come back"; done; ask "$left"; shot end;;
sleep) # A real hibernation of a quarter of an hour, the clock left alone. A came due 12 min before waking, E 2 min before; B comes after. Nothing is wiped away.
  plan "A=240 E=840 B=1500"; at 60 "hibernates"; ask "shutdown /h" 3 || true; off 60; docker stop win > /dev/null 2>&1 || true
  at 960 "on again"; docker start win > /dev/null; at 1060 "awake"; ask "(Get-Date).ToUniversalTime().ToString('s'); $left"; shot sleep-after-waking
  at 1130 "unlocks"; unlock sleep-unlocked; ask "$left"
  for s in 1300 1560 2000 2500 3000; do at $s "nothing wiped"; ask "$left"; done; shot sleep-later
  ask "Open-App"; sleep 60; ask "$left"; shot sleep-app-opened;;
esac
ask "Get-WinEvent -FilterHashtable @{LogName='System'; ProviderName='Microsoft-Windows-Kernel-Power','Microsoft-Windows-Kernel-General','Microsoft-Windows-Winlogon','Microsoft-Windows-Power-Troubleshooter','Microsoft-Windows-Kernel-Boot'} -MaxEvents 200 | ? { \$_.Id -in 12,13,27,41,42,107,506,507,7001,7002 } | % { \$_.TimeCreated.ToUniversalTime().ToString('dd. HH:mm:ss') + ' ' + \$_.Id }"
logs; echo '--- watch.log'; tr -d '\r' < "$out/watch.log"
sudo apt-get update -qq > /dev/null 2>&1; sudo apt-get install -y -qq ffmpeg > /dev/null 2>&1 && ls "$out/frames"/*.png 2>/dev/null | sed "s/.*/file '&'\nduration 0.7/" > /tmp/list && ffmpeg -y -loglevel error -f concat -safe 0 -i /tmp/list -vf "scale=1280:-2" -pix_fmt yuv420p -r 10 "$out/closed-reminders.mp4" && rm -rf "$out/frames" || true
