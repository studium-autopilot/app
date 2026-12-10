#!/usr/bin/env bash
# Sends the working tree (tracked and untracked files that git doesn't ignore) to ~/Developer/studium-autopilot on the Mac. Files deleted here
# since the last sync are deleted there; node_modules, ios/ and build output on the Mac stay.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
list=$(mktemp)
trap 'rm -f "$list"' EXIT
git ls-files -co --exclude-standard -z | while IFS= read -r -d '' f; do [ -e "$f" ] && printf '%s\0' "$f"; done > "$list"
count=$(tr -cd '\0' < "$list" | wc -c)
{ tar --null -T "$list" -cf - ; } | ssh mac '
  set -e
  mkdir -p ~/Developer/studium-autopilot && cd ~/Developer/studium-autopilot
  tar xf -
' 
# The manifest of this sync, NUL-separated; the Mac deletes what the previous one had and this one hasn't.
ssh mac 'cd ~/Developer/studium-autopilot && cat > .sa-manifest.new' < "$list"
ssh mac '
  cd ~/Developer/studium-autopilot
  if [ -f .sa-manifest ]; then
    comm -23 <(tr "\0" "\n" < .sa-manifest | sort) <(tr "\0" "\n" < .sa-manifest.new | sort) | while IFS= read -r f; do
      [ -n "$f" ] && rm -f -- "$f"
    done
  fi
  mv .sa-manifest.new .sa-manifest
'
echo "synced $count files to mac:~/Developer/studium-autopilot"
