#!/usr/bin/env bash
# The same board test in a virtual Windows 11 (P3's way, `probe/closed-reminders`): x64, its Store untouched. vm.sh <package folder> <out>
set -euo pipefail
pkg=$(realpath "$1"); here=$(cd "$(dirname "$0")" && pwd); mkdir -p "$2"; out=$(realpath "$2"); work=/mnt/win
sudo mkdir -p $work/{storage,share/out,oem,mon}; sudo chown -R "$USER" $work; cp "$pkg"/* "$here"/{board,screen}.ps1 $work/oem/
printf 'powershell -NoProfile -ExecutionPolicy Bypass -File C:\\OEM\\board.ps1 -Package C:\\OEM -Out C:\\out -Way vm,api > C:\\board.log 2>&1\r\ncopy C:\\board.log \\\\host.lan\\Data\\\r\nxcopy /y C:\\out \\\\host.lan\\Data\\out\\\r\necho x > \\\\host.lan\\Data\\done\r\n' > $work/oem/install.bat
docker run -d --name win --device=/dev/kvm --device=/dev/net/tun --cap-add NET_ADMIN --stop-timeout 150 -e VERSION=11e -e RAM_SIZE=8G -e CPU_CORES=4 -e DISK_SIZE=40G \
  -e MONITOR="unix:/mon/qemu.sock,server=on,wait=off" -v $work/storage:/storage -v $work/share:/shared -v $work/oem:/oem -v $work/mon:/mon \
  dockurr/windows@sha256:16fd7c39a3e48bb946d29c59dc6015942e5b900a1fa5d7e5552053bfc48ee2ea > /dev/null
shot() { sudo python3 - "$1" <<'P' || echo "no picture $1"
import socket,sys,time
s=socket.socket(socket.AF_UNIX); s.connect("/mnt/win/mon/qemu.sock"); time.sleep(.3); s.recv(9999); s.sendall(f"screendump /mon/{sys.argv[1]}.png -f png\n".encode()); time.sleep(1.5)
P
sudo cp "$work/mon/$1.png" "$out/" 2>/dev/null || true; }
trap 'cp -r $work/share/out/. "$out/" 2>/dev/null || true; cp $work/share/*.log "$out/" 2>/dev/null || true; docker logs win > "$out/docker.txt" 2>&1 || true' EXIT
began=$(date +%s); n=0
until [ -e $work/share/done ]; do
  sleep 10; n=$((n + 1)); t=$(($(date +%s) - began)); [ $((n % 12)) = 0 ] && { echo "$t s"; shot "vm-$t"; }
  [ $t -lt 2100 ] || { echo "never done"; shot never; exit 1; }
done
echo "done after $(($(date +%s) - began)) s"; tr -d '\r' < $work/share/board.log
