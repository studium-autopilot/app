#!/bin/bash
# In the running emulator: what the app accepts from the student's own authority. $1 api level. Writes out/$1/.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd); out=$PWD/out/$1; mkdir -p "$out"; log=$out/server.log; : > "$log"
app=io.github.pdotwalt.studiumautopilot
adb root > /dev/null; adb wait-for-device; sleep 3
adb shell settings put global private_dns_mode off; adb shell settings put global captive_portal_mode 0
adb shell settings put secure show_ime_with_hard_keyboard 0
for k in $(adb shell ime list -s | tr -d '\r'); do adb shell pm disable-user --user 0 ${k%%/*}; done # it would cover the button
for a in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global $a 0; done

user_ca() { # as Android's settings store it: "Installed by user"
  h=$(openssl x509 -in certs/ca.crt -noout -subject_hash_old).0
  adb push certs/ca.crt /data/local/tmp/$h > /dev/null
  adb shell "mkdir -p /data/misc/user/0/cacerts-added && cp /data/local/tmp/$h /data/misc/user/0/cacerts-added/ && chown -R system:system /data/misc/user/0/cacerts-added && chmod 755 /data/misc/user/0/cacerts-added && chmod 644 /data/misc/user/0/cacerts-added/$h && restorecon -R /data/misc/user/0/cacerts-added"
}
system_ca() { # the control: the same authority among the system's
  adb shell "mkdir -p /data/local/tmp/sys && cp /system/etc/security/cacerts/* /data/local/tmp/sys/ && mount -t tmpfs tmpfs /system/etc/security/cacerts && cp /data/local/tmp/sys/* /data/local/tmp/$h /system/etc/security/cacerts/ && chmod 644 /system/etc/security/cacerts/* && chcon u:object_r:system_file:s0 /system/etc/security/cacerts/* && rm /data/misc/user/0/cacerts-added/$h"
}
dump() { adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1; adb shell cat /sdcard/ui.xml > "$out/ui.xml"; }
tap() { # the n-th node whose text or class matches
  python3 - "$out/ui.xml" "$1" "${2:-0}" <<'PY'
import re, sys, xml.etree.ElementTree as E
nodes = [n for n in E.parse(sys.argv[1]).iter("node") if re.search(sys.argv[2], f"{n.get('text')}|{n.get('content-desc')}|{n.get('class')}")]
if len(nodes) > int(sys.argv[3]):
    a, b, c, d = map(int, re.findall(r"\d+", nodes[int(sys.argv[3])].get("bounds"))); print((a + c) // 2, (b + d) // 2)
PY
}
press() { at=$(tap "$@"); [ -n "$at" ] && adb shell input tap $at; }
start() { adb shell am force-stop $app; adb shell am start -W -a android.intent.action.VIEW -d "'studiumautopilot://sa-debug?demo=0&route=$1'" $app > /dev/null; }

onboard() { # past the first start, which takes no route
  adb shell am start -W -n $app/.MainActivity > /dev/null; sleep 20; adb shell am force-stop $app; sleep 1
  dir=/data/data/$app/files/SQLite; rm -rf db; mkdir db
  for f in studium-autopilot.db studium-autopilot.db-wal; do adb pull $dir/$f db/ > /dev/null 2>&1; done
  ls -l db; python3 probe/onboard.py db/studium-autopilot.db || exit 1
  adb shell rm -f $dir/studium-autopilot.db-wal $dir/studium-autopilot.db-shm
  adb push db/studium-autopilot.db /data/local/tmp/app.db > /dev/null
  adb shell "cat /data/local/tmp/app.db > $dir/studium-autopilot.db" # keeps the file's owner and label
}

check() { # case, host: types the address into "Eigener Server" and presses "Verbindung prüfen"
  before=$(wc -l < "$log")
  start /eigener-server
  for _ in $(seq 30); do sleep 2; dump; [ -n "$(tap 'EditText' 2)" ] && break; done
  if [ -z "$(tap 'EditText' 2)" ]; then
    adb exec-out screencap -p > "$out/stuck.png"; echo "the sheet did not open for $1 $2" | tee -a "$out/results.txt"; exit 1
  fi
  press EditText 0; sleep 0.5; adb shell input text "https://$2/ablage"
  press EditText 1; sleep 0.5; adb shell input text probe
  press EditText 2; sleep 0.5; adb shell input text probe
  sleep 1; dump; [ -n "$(tap 'Verbindung prüfen')" ] || { echo "no button for $1 $2" | tee -a "$out/results.txt"; adb exec-out screencap -p > "$out/stuck.png"; exit 1; }
  press 'Verbindung prüfen'
  says=""
  for _ in $(seq 20); do sleep 1.5; dump; says=$(grep -oE 'Verbindung geprüft: [^"]*|Server nicht erreichbar[^"]*|Der Server hat anders[^"]*|Der Server lehnt[^"]*|Gib (eine Adresse|Benutzername)[^"]*' "$out/ui.xml" | head -1); [ -n "$says" ] && break; done
  sleep 1; adb exec-out screencap -p > "$out/$1-$2.png"
  server=$(tail -n +$((before + 1)) "$log" | grep "^$2 " | awk '{print $2}' | sort | uniq -c | xargs)
  printf '%-22s %-34s server: %-26s app: %s\n' "$1" "$2" "${server:-nothing}" "${says:-NOTHING}" | tee -a "$out/results.txt"
}
mail() {
  before=$(wc -l < "$log"); start /debug-mail; sleep 25
  adb exec-out screencap -p > "$out/$1-mail.png"; dump
  for s in mailserv smtpserv; do
    printf '%-22s %-34s server: %s\n' "$1" "$s.uni-tuebingen.de" "$(tail -n +$((before + 1)) "$log" | grep "^$s" | awk '{print $2}' | sort | uniq -c | xargs)" | tee -a "$out/results.txt"; done
}
known="ovidius.uni-tuebingen.de idp.uni-tuebingen.de alma.uni-tuebingen.de uni-tuebingen.de www.my-stuwe.de mcp.studium-autopilot.de updates.studium-autopilot.de studium-autopilot.github.io studium.tail32828b.ts.net"

user_ca
adb install -r today.apk > /dev/null || exit 1
onboard
check today dav.example.test
adb install -r with.apk > /dev/null || exit 1
check with dav.example.test
for h2 in wrongname expired unknown; do check with $h2.example.test; done
check with other.tail32828b.ts.net # a server of the student's own beside a known host
for h2 in $known; do check with $h2; done
mail with
if [ "$1" -lt 34 ]; then
  system_ca; adb shell am force-stop $app
  for h2 in ovidius.uni-tuebingen.de www.my-stuwe.de mcp.studium-autopilot.de studium-autopilot.github.io studium.tail32828b.ts.net; do check control-system $h2; done
  mail control-system
fi
adb logcat -d | grep -iE "CertPath|SSLHandshake|trust anchor|$app.*FATAL" | sort | uniq -c | sort -rn | head -40 > "$out/logcat.txt"
echo done
