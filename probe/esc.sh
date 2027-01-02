#!/bin/bash
# In the running emulator: what Esc on a keyboard leaves behind in the app's own sheets and menus. $1 api level, $2 apk name.
set -uo pipefail
out=$PWD/out/$1-$2; mkdir -p "$out"; app=io.github.pdotwalt.studiumautopilot
adb install -r "$2.apk" > /dev/null || exit 1
dump() { adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1; adb shell cat /sdcard/ui.xml > "$out/ui.xml"; }
at() { python3 - "$out/ui.xml" "$1" <<'PY'
import re, sys, xml.etree.ElementTree as E
try: nodes = list(E.parse(sys.argv[1]).iter("node"))
except Exception: nodes = []
for n in nodes:
    if re.search(sys.argv[2], f"{n.get('text')}|{n.get('content-desc')}".replace("\u00ad", "")):
        a, b, c, d = map(int, re.findall(r"-?\d+", n.get("bounds"))); print((a + c) // 2, (b + d) // 2); break
PY
}
sees() { dump; [ -n "$(at "$1")" ]; }
await() { for _ in $(seq "${2:-20}"); do sees "$1" && return 0; sleep 1; done; return 1; }
press() { await "$1" 10 || return 1; adb shell input tap $(at "$1"); sleep 2; }
shot() { adb exec-out screencap -p > "$out/$n-$1.png"; }
start() { adb shell am force-stop $app; adb shell am start -W -a android.intent.action.VIEW -d "'studiumautopilot://sa-debug?demo=1&route=$1'" $app > /dev/null; }
say() { printf '%-4s %-8s %-46s %s\n' "$api" "$apk" "$1" "$2" | tee -a "$out/results.txt"; }
api=$1; apk=$2; n=0

# The demo's very first start signs in and lands on Heute, whatever page it was asked for.
start /; await 'Guten |Gute Nacht' 180 || { n=0; shot first-start; say "first start" "NO PAGE"; }
sleep 10
# name, route, what opens it, what shows only while it is open, the key
round() {
  n=$((n + 1)); start "$2"
  await "$3" 90 || { shot missing; say "$1" "NO PAGE"; return; }
  sleep 4; press "$3"; await "$4" 10 || { shot never; say "$1" "NEVER OPENED"; return; }
  shot open; adb shell input keyevent "$5"; sleep 3; shot closed
  sees "$4" && { say "$1" "STAYS OPEN"; return; }
  # The app knows it is closed only if the same button opens it again.
  press "$3"; shot again
  sees "$4" && say "$1" "closed, opens again" || say "$1" "CLOSED, BUT DOES NOT OPEN AGAIN"
}
round "Mensa filter, Esc" /mensa '(^|\|)Filter und Preise' '(^|\|)Fertig' 111
round "Mensa filter, Back" /mensa '(^|\|)Filter und Preise' '(^|\|)Fertig' 4
round "pages menu, Esc" /termine 'Seiten und Einstellungen' '(^|\|)Mensa' 111
# A question over the half-written mail.
n=$((n + 1)); start /mail-neu
if await 'Betreff' 90; then
  sleep 4; python3 - "$out/ui.xml" > "$out/field" <<'PY'
import re, sys, xml.etree.ElementTree as E
f = [n for n in E.parse(sys.argv[1]).iter("node") if n.get("class") == "android.widget.EditText"]
a, b, c, d = map(int, re.findall(r"-?\d+", f[1].get("bounds"))); print((a + c) // 2, (b + d) // 2)
PY
  adb shell input tap $(cat "$out/field"); sleep 1; adb shell input text Klausur; sleep 1
  press '(^|\|)Abbrechen'; shot question; sees 'Mail verwerfen' && asked=yes || asked=no
  adb shell input keyevent 111; sleep 3; shot answered
  sees 'Mail verwerfen' && gone=no || gone=yes; sees 'Klausur' && kept=yes || kept=no
  press '(^|\|)Abbrechen'; shot again; sees 'Mail verwerfen' && again=yes || again=no
  say "mail's question, Esc" "asked $asked, gone $gone, mail kept $kept, asks again $again"
else shot missing; say "mail's question, Esc" "NO PAGE"; fi
# With nothing open Esc still goes back.
n=$((n + 1)); start /mensa; await '(^|\|)Filter und Preise' 90; sleep 4; adb shell input keyevent 111; sleep 3; shot back
sees 'Guten |Gute Nacht' && say "Mensa, Esc goes back" "Heute" || say "Mensa, Esc goes back" "NOT HEUTE"
# A search field: Esc empties it and typing goes on without a tap; once more from the empty field closes the page.
field() { dump; python3 - "$out/ui.xml" <<'PY'
import sys, xml.etree.ElementTree as E
f = [n for n in E.parse(sys.argv[1]).iter("node") if n.get("class") == "android.widget.EditText"]
print(f"'{f[0].get('text')}' focus={f[0].get('focused')}" if f else "no field")
PY
}
ime() { adb shell dumpsys input_method | grep -o "mInputShown=[a-z]*" | head -1; }
search() {
  n=$((n + 1)); start /studium/suche; await 'suchen' 90 || { shot missing; say "$1" "NO PAGE"; return; }
  sleep 4; adb shell input tap $(at 'android.widget.EditText|suchen'); sleep 2; adb shell input text st; sleep 1
  say "$1, typed" "$(field) $(ime)"; shot typed
  for k in 1 2 3; do
    adb shell input keyevent 111; sleep 2; say "$1, Esc $k" "$(field) $(ime)"; shot "esc$k"
    [ $k = 1 ] && { adb shell input text m; sleep 1; say "$1, then m" "$(field)"; }
  done
}
search "search"
for k in $(adb shell pm list packages -d | tr -d '\r' | sed 's/package://' | grep -i inputmethod); do adb shell pm enable $k > /dev/null; done
adb shell settings put secure show_ime_with_hard_keyboard 1; sleep 3
adb shell ime set $(adb shell ime list -s -a | tr -d '\r' | grep -i latin | head -1) > /dev/null; sleep 3
search "search with the keyboard on screen"
adb shell settings put secure show_ime_with_hard_keyboard 0
for k in $(adb shell ime list -s | tr -d '\r'); do adb shell pm disable-user --user 0 ${k%%/*} > /dev/null; done
adb logcat -d | grep -E "FATAL|AndroidRuntime" | head -20 > "$out/crashes.txt"; say "crashes" "$(grep -c FATAL "$out/crashes.txt")"
exit 0
