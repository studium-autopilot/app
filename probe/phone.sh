#!/bin/bash
# In the running emulator: the phone's text size and dark mode change while the app is open. $1 api level, $2 apk name.
set -uo pipefail
out=$PWD/out/$1-$2; mkdir -p "$out"; app=io.github.pdotwalt.studiumautopilot; api=$1; apk=$2; n=0
adb install -r "$2.apk" > /dev/null || exit 1
dump() { adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1; adb shell cat /sdcard/ui.xml > "$out/ui.xml"; }
at() { python3 - "$out/ui.xml" "$1" "${2:-middle}" <<'PY'
import re, sys, xml.etree.ElementTree as E
try: nodes = list(E.parse(sys.argv[1]).iter("node"))
except Exception: nodes = []
for n in nodes:
    if re.search(sys.argv[2], f"{n.get('text')}|{n.get('content-desc')}".replace("\u00ad", "")):
        a, b, c, d = map(int, re.findall(r"-?\d+", n.get("bounds"))); print((a + c) // 2, (b + d) // 2); break
PY
}
# Every word on the screen with its place: the layout to compare.
places() { dump; python3 - "$out/ui.xml" > "$1" <<'PY'
import sys, xml.etree.ElementTree as E
for n in E.parse(sys.argv[1]).iter("node"):
    words = (n.get("text") or n.get("content-desc") or "").strip()
    if words and n.get("package") == "io.github.pdotwalt.studiumautopilot": print(n.get("bounds"), words[:60].replace("\n", " "))
PY
}
sees() { dump; [ -n "$(at "$1")" ]; }
await() { for _ in $(seq "${2:-20}"); do sees "$1" && return 0; sleep 1; done; return 1; }
press() { await "$1" 15 || return 1; adb shell input tap $(at "$1"); sleep 3; }
shot() { n=$((n + 1)); adb exec-out screencap -p > "$out/$(printf %02d $n)-$1.png"; }
start() { adb shell am force-stop $app; adb shell am start -W -a android.intent.action.VIEW -d "'studiumautopilot://sa-debug?demo=1&route=$1'" $app > /dev/null; }
say() { printf '%-4s %-8s %-40s %s\n' "$api" "$apk" "$1" "$2" | tee -a "$out/results.txt"; }
# Mean brightness of the button bar (the lowest strip, left of the buttons) and of the page just above it.
bar() { adb exec-out screencap > "$out/raw"; python3 - "$out/raw" <<'PY'
import struct, sys
b = open(sys.argv[1], "rb").read(); w, h = struct.unpack("<II", b[:8]); o = len(b) - w * h * 4
mean = lambda y: sum(sum(b[o + (y * w + x) * 4:][:3]) for x in range(10, 60)) // 150
print(f"bar {mean(h - 20)} page {mean(h - 300)}")
PY
rm -f "$out/raw"; }
adb shell cmd overlay enable com.android.internal.systemui.navbar.threebutton; adb shell cmd uimode night no; adb shell settings put system font_scale 1.0; sleep 5

start /; await 'Guten |Gute Nacht' 180 || { shot first-start; say "first start" "NO PAGE"; }
sleep 12
mensa() { start /; await 'Seiten und Einstellungen' 90; sleep 5; press 'Seiten und Einstellungen'; press '(^|\|)Mensa'; sleep 5; await 'Filter und Preise' 30 || say "$1" "MENSA NOT OPENED"; }
back() { adb shell am start -W -n $app/.MainActivity -a android.intent.action.MAIN -c android.intent.category.LAUNCHER > /dev/null; sleep 6; }
size() { adb shell settings put system font_scale $1; sleep ${2:-6}; }
same() { cmp -s <(sed 's/ [^ ]* [0-9:]*$//;s/[0-9][0-9]:[0-9][0-9]$//' "$out/$1.txt") <(sed 's/ [^ ]* [0-9:]*$//;s/[0-9][0-9]:[0-9][0-9]$//' "$out/$2.txt") && echo "as after a fresh start" || echo "DIFFERS from a fresh start"; }
for s in 1.0 1.3; do size $s; mensa "fresh $s"; places "$out/fresh-$s.txt"; shot fresh-$s; done
# As a student does it: out of the app, the size changed there, back.
size 1.0; mensa away; adb shell input keyevent 3; sleep 3; size 1.3; back; places "$out/away-1.3.txt"; shot away-1.3
say "changed outside, back in the app: 1.3" "$(grep -q 'Filter und Preise' "$out/away-1.3.txt" && echo page stays || echo PAGE GONE), $(same away-1.3 fresh-1.3)"
adb shell input keyevent 3; sleep 3; size 1.0; back; places "$out/away-1.0.txt"; shot away-1.0
say "changed outside, back in the app: 1.0" "$(grep -q 'Filter und Preise' "$out/away-1.0.txt" && echo page stays || echo PAGE GONE), $(same away-1.0 fresh-1.0)"
# From the quick settings' tile: the app stays in front, and then the shade is opened and closed.
mensa front; size 1.3; places "$out/front-1.3.txt"; shot front-1.3
say "changed while in front: 1.3" "$(same front-1.3 fresh-1.3)"
adb shell input keyevent 3; sleep 3; back; places "$out/front-then-back-1.3.txt"; shot front-then-back-1.3
say "... then away and back" "$(same front-then-back-1.3 fresh-1.3)"
size 1.0; adb logcat -d | grep -iE "FATAL|ReactNoCrash|DeviceInfo" | head -20 > "$out/crashes.txt"; say "crashes" "$(grep -c FATAL "$out/crashes.txt")"
rm -f "$out/ui.xml"; exit 0
