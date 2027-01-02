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
# 1. Heute was opened first, then another page through the menu: that page has to stay.
start /; await 'Seiten und Einstellungen' 90; sleep 5; press 'Seiten und Einstellungen'; press '(^|\|)Mensa'; sleep 5
await 'Filter und Preise' 30 || say "Mensa through the menu" "NOT OPENED"
places "$out/mensa-100.txt"; shot mensa-100; pid=$(adb shell pidof $app)
adb shell settings put system font_scale 1.3; sleep 8
sees 'Filter und Preise' && say "text size 1.3: page" "stays" || say "text size 1.3: page" "GONE"
places "$out/mensa-130-live.txt"; shot mensa-130-live
adb shell settings put system font_scale 1.0; sleep 8; places "$out/mensa-100-back.txt"; shot mensa-100-back
[ "$pid" = "$(adb shell pidof $app)" ] && say "same process" yes || say "same process" no
cmp -s "$out/mensa-100.txt" "$out/mensa-100-back.txt" && say "back at 1.0: layout" "as before" || say "back at 1.0: layout" "DIFFERS"
adb shell settings put system font_scale 1.3; sleep 5
start /; await 'Seiten und Einstellungen' 90; sleep 5; press 'Seiten und Einstellungen'; press '(^|\|)Mensa'; sleep 5; await 'Filter und Preise' 30
places "$out/mensa-130-fresh.txt"; shot mensa-130-fresh
cmp -s "$out/mensa-130-live.txt" "$out/mensa-130-fresh.txt" && say "1.3 live and after a new start" "same layout" || say "1.3 live and after a new start" "DIFFERS"
adb shell settings put system font_scale 1.0; sleep 3
# 2. A half-written mail.
start /mail-neu; await 'Betreff' 90; sleep 4; python3 - "$out/ui.xml" > "$out/field" <<'PY'
import re, sys, xml.etree.ElementTree as E
f = [n for n in E.parse(sys.argv[1]).iter("node") if n.get("class") == "android.widget.EditText"]
a, b, c, d = map(int, re.findall(r"-?\d+", f[1].get("bounds"))); print((a + c) // 2, (b + d) // 2)
PY
adb shell input tap $(cat "$out/field"); sleep 1; adb shell input text Klausur; sleep 2; sees Klausur || say "mail" "NOT TYPED"
adb shell settings put system font_scale 1.3; sleep 8; sees Klausur && say "text size 1.3: half-written mail" "stays" || say "text size 1.3: half-written mail" "GONE"
shot mail-130; adb shell settings put system font_scale 1.0; sleep 3
# 3. The bar with the three buttons.
start /; await 'Guten |Gute Nacht' 90; sleep 6; say "light, started light" "$(bar)"; shot bar-light
adb shell cmd uimode night yes; sleep 6; say "dark, changed while open" "$(bar)"; shot bar-dark-live
start /; await 'Guten |Gute Nacht' 90; sleep 6; say "dark, started dark" "$(bar)"; shot bar-dark-start
adb shell cmd uimode night no; sleep 6; say "light, changed while open" "$(bar)"; shot bar-light-live
start /einstellungen/darstellung; await '(^|\|)Dunkel' 90; sleep 4; press '(^|\|)Dunkel'; sleep 4; say "phone light, app dark" "$(bar)"; shot bar-app-dark
start /einstellungen/darstellung; await '(^|\|)Hell' 90; sleep 4; say "phone light, app dark, new start" "$(bar)"; shot bar-app-dark-start
adb shell cmd uimode night yes; sleep 4; press '(^|\|)Hell'; sleep 4; say "phone dark, app light" "$(bar)"; shot bar-app-light
press '(^|\|)Automatisch'; sleep 4; say "phone dark, app automatic" "$(bar)"; shot bar-app-auto
adb shell cmd uimode night no
adb logcat -d | grep -E "FATAL" | head -20 > "$out/crashes.txt"; say "crashes" "$(wc -l < "$out/crashes.txt")"
rm -f "$out/ui.xml" "$out/field"; exit 0
