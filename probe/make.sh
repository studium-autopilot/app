#!/usr/bin/env bash
# The signed fixes, made on Linux by the release script itself: a shim for Git Bash's cygpath, a key of this run, nothing published.
set -euo pipefail
mkdir -p ~/bin ~/.studium-autopilot/code-signing out; printf '#!/bin/bash\necho "${@: -1}"\n' > ~/bin/cygpath; chmod +x ~/bin/cygpath
export PATH=~/bin:$PATH LOCALAPPDATA=$RUNNER_TEMP/local SA_PC_CACHE=$RUNNER_TEMP/cache; mkdir -p "$LOCALAPPDATA"
git config user.name probe; git config user.email probe@example.org
openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj '/CN=Probe' -keyout ~/.studium-autopilot/code-signing/private-key.pem -out apps/mobile/certs/certificate.pem 2>/dev/null
cp apps/mobile/certs/certificate.pem out/certificate.pem; git commit -qam "the shipped commit, with this run's certificate"; shipped=$(git rev-parse HEAD)
version=$(grep -oP '^\s*version: "\K[0-9.]+' apps/mobile/app.config.ts); echo "$version" > out/version.txt
sed -i 's/title="Fehlt etwas?"/title="Fehlt etwas? (repariert)"/' apps/mobile/src/screens/settings/AboutSettings.tsx; git commit -qam "the fix"; fix=$(git rev-parse HEAD)
say() { echo "make: $*" | tee -a out/make.txt; }
update() { bash scripts/release.sh update --platform windows "$@" > "$RUNNER_TEMP/u.txt" 2>&1 && code=0 || code=$?; tail -4 "$RUNNER_TEMP/u.txt" | tee -a out/make.txt; return $code; }
if update --dry-run "$fix"; then say "FAILED a version without a Store package went through"; exit 1; else say "ok a version nobody has is refused"; fi
node scripts/release-ledger.mjs artifacts/builds add windows-store step=submitted version="$version" commit="$shipped" file="Studium-Autopilot-$version-${shipped:0:9}.appx" sha256="$(printf '0%.0s' {1..64})"
if update "$fix"; then say "FAILED an unreviewed commit would be published"; exit 1; else say "ok an unreviewed commit is refused"; fi
sed -i 's/windowZoom: "window:zoom"/windowZoom: "window:zoom2"/' apps/desktop/src/channels.ts; git commit -qam "a change of the calls"
if update --dry-run HEAD; then say "FAILED a changed contract went through"; exit 1; else say "ok a fix that changes the calls is refused"; fi
update --dry-run "$fix"; say "ok the fix is made and read back as the app reads it"
cp -r "$(grep -oP 'its site: \K.*' "$RUNNER_TEMP/u.txt")" out/site-fix
# Two bad ones, signed the same way: a page that crashes, and one that stays white.
work=$(ls -d "$SA_PC_CACHE"/release.*/ | head -1)
for bad in crash white; do
  cp -r "$work/apps/desktop/dist/web" "$RUNNER_TEMP/$bad"; entry="$RUNNER_TEMP/$bad$(grep -oP 'src="\K/_expo/static/js/web/index-[^"]+' "$RUNNER_TEMP/$bad/index.html" | head -1)"; [ -f "$entry" ]
  [ $bad = crash ] && code='const hold=[];for(;;)hold.push(new Array(3e6).fill(Math.random()));' || code='throw new Error("white");'
  echo "$code" > "$entry"; id=$(node scripts/update-manifest.mjs windows "$RUNNER_TEMP/$bad" "$work/config.json" "$RUNNER_TEMP/up-$bad" "$fix" "$work/apps/mobile"); node scripts/update-site.mjs "$RUNNER_TEMP/s-$bad" "$RUNNER_TEMP/up-$bad/$id" "w$version" > /dev/null; cp -r "$RUNNER_TEMP/s-$bad/public" "out/site-$bad"
done
du -sh out/site-*; say "done"
