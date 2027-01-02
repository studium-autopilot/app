#!/usr/bin/env bash
node scripts/web-shot.mjs --build 2>&1 | tail -1
s(){ out=$1; d=$2; t=$3; shift 3; node scripts/web-shot.mjs --date $d --time $t --route /termine "$@" --out artifacts/web/look-$out 2>&1 | tail -1; }
s fold-9 2026-11-16 09:00 --viewport iphone & s fold-1330-dark 2026-11-16 13:30 --viewport iphone --dark & s ipad-day 2026-11-16 09:00 --viewport ipad --tap-exact "Monat" --scroll 400 & wait
s ipad-low 2027-01-02 14:49 --viewport ipad --resize 1180x560 & s ipad-lower 2027-01-02 14:49 --viewport ipad --resize 1180x440 & s ipad-low-empty 2027-01-03 14:49 --viewport ipad --resize 1180x560 & wait
s ipad-low-full 2026-11-17 10:40 --viewport ipad --resize 1180x560 & wait
exit 0
