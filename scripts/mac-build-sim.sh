#!/usr/bin/env bash
# The simulator screenshot build of this working tree, as mac:~/Developer/studium-autopilot-apps/<id>.app with
# <id> = <native fingerprint>-<JS sources> (12 hex digits each). Prints "app <id>" as its last line; scripts/mac-sim-run.sh shoots
# it. Usage: scripts/mac-build-sim.sh [--clean | --fingerprint]   (--clean builds the native part again; --fingerprint only
# prints the native fingerprint, the key a CI runner keeps the native part under, and contacts no Mac)
#
# Native code changes a few times a month, JavaScript many times an hour, so the two are built apart:
# - The native part is built on the Mac once per iOS fingerprint (scripts/fingerprint.mjs, computed with EXPO_PUBLIC_SA_DEBUG=1,
#   the screenshot build's config) without a JS bundle, and kept as ~/Developer/studium-autopilot-native/<fingerprint>.app.
#   Only this takes the Mac lock.
# - The JavaScript is compiled on the PC (Hermes bytecode, as Xcode's bundle phase would) and put into an APFS clone of that
#   app, re-signed ad hoc: seconds on the Mac and no lock.
# The JS id is the git tree of everything the bundle is made from (apps/mobile, packages, the lockfile), uncommitted and
# untracked files included, tests and docs left out; Hermes output itself differs on every export. An app with the same native
# and JS content, built from any worktree, is used as it is.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
. scripts/mac-lock.sh
clean="" fingerprint_only=""
[ "${1:-}" = --clean ] && clean=1
[ "${1:-}" = --fingerprint ] && fingerprint_only=1
export EXPO_NO_TELEMETRY=1 EXPO_PUBLIC_SA_DEBUG=1
cache=$(sa_pc_cache)/sim-build
mkdir -p "$cache"
start=$(date +%s)

index="$(git rev-parse --absolute-git-dir)/sa-sim-index-$$"
rm -f "$index"
GIT_INDEX_FILE=$index git add -A -- apps/mobile packages package.json pnpm-lock.yaml pnpm-workspace.yaml \
  ':(exclude,glob)**/*.test.ts' ':(exclude,glob)**/*.test.tsx' ':(exclude,glob)**/*.md'
js=$(GIT_INDEX_FILE=$index git write-tree)
rm -f "$index"
# The fingerprint follows from those sources (app config, modules, lockfile); computing it takes 8 s, so it is kept per tree.
fp=$(cat "$cache/fp-ios-$js" 2>/dev/null || true)
if [ -z "$fp" ]; then
  fp=$(node scripts/fingerprint.mjs ios apps/mobile)
  echo "$fp" > "$cache/fp-ios-$js"
fi
[ -z "$fingerprint_only" ] || { echo "$fp"; exit 0; }
id=${fp:0:12}-${js:0:12}
apps=Developer/studium-autopilot-apps
native=Developer/studium-autopilot-native
state=$(ssh mac "if [ -d ~/$apps/$id.app ]; then touch ~/$apps/$id.app; echo app; elif [ -d ~/$native/$fp.app ]; then echo native; else echo none; fi") \
  || { echo "Mac not reachable (asleep, lid closed or away with its owner): try again later" >&2; exit 255; }
[ -z "$clean" ] || state=none
if [ "$state" = app ]; then
  echo "app $id"
  exit 0
fi

# The JS bundle, before the native build: a compile error should not cost a turn of the Mac.
bundle=$cache/bundle-$js
touch "$bundle" 2> /dev/null || true
if [ ! -f "$bundle/main.jsbundle" ]; then
  rm -rf "$bundle.$$" && mkdir -p "$bundle.$$"
  (cd apps/mobile && NODE_ENV=production npx expo export:embed --platform ios --dev false \
    --entry-file ../../node_modules/expo-router/entry.js --bundle-output "$bundle.$$/main.jsbundle" --assets-dest "$bundle.$$" \
    --bytecode > "$bundle.$$/export.log" 2>&1) || {
    tail -25 "$bundle.$$/export.log"
    echo "JS bundle failed (an unresolved module: node_modules may not match pnpm-lock.yaml, run pnpm install --frozen-lockfile)" >&2
    exit 1
  }
  rm -rf "$bundle" && mv -T "$bundle.$$" "$bundle"
  echo "JS bundle compiled in $(( $(date +%s) - start )) s"
fi
# Bundles of trees this PC no longer has are dropped after two days.
find "$cache" -maxdepth 1 -name 'bundle-*' -mtime +2 -exec rm -rf {} + 2>/dev/null || true

if [ "$state" = none ]; then
  mac_lock
  scripts/mac-sync.sh
  # Low priority for every step (pnpm install, prebuild, pods, xcodebuild): the Mac is someone's daily laptop.
  ssh mac "FP='$fp' CLEAN='$clean' nice -n 15 bash -s" <<'REMOTE'
set -euo pipefail
export EXPO_PUBLIC_SA_DEBUG=1
cd ~/Developer/studium-autopilot
logs=~/Library/Logs/agents/studium-autopilot
mkdir -p "$logs" ~/Developer/studium-autopilot-native
start=$(date +%s)
# Another worktree with the same native code may have built it while this one waited for the lock.
if [ -z "$CLEAN" ] && [ -d ~/Developer/studium-autopilot-native/"$FP".app ]; then
  echo "native part $FP built by another run meanwhile"
  exit 0
fi
if ! cmp -s pnpm-lock.yaml .sa-lock-installed; then
  if command -v pnpm >/dev/null 2>&1; then pnpm install --frozen-lockfile; else corepack pnpm install --frozen-lockfile; fi
  cp pnpm-lock.yaml .sa-lock-installed
fi
cd apps/mobile
if [ -n "$CLEAN" ] || [ "$(cat ios/.sa-prebuild 2>/dev/null)" != "$FP" ]; then
  CI=1 npx expo prebuild --platform ios --clean --no-install
  (cd ios && pod install --silent)
  echo "$FP" > ios/.sa-prebuild
fi
workspace=$(ls -d ios/*.xcworkspace | head -1)
scheme=$(basename "$workspace" .xcworkspace)
derived=~/Library/Developer/Xcode/DerivedData/studium-autopilot
# SKIP_BUNDLING: the JS comes from the PC, so Metro doesn't run on the Mac's 8 GB.
set +e
SKIP_BUNDLING=1 xcodebuild -workspace "$workspace" -scheme "$scheme" -configuration Release -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath "$derived" \
  ARCHS=arm64 COMPILER_INDEX_STORE_ENABLE=NO build > "$logs/build.log" 2>&1
rc=$?
set -e
if [ $rc -ne 0 ]; then
  grep -E "error:|BUILD FAILED|❌" "$logs/build.log" | head -40
  echo "native build failed after $(( $(date +%s) - start )) s (full log: mac:~/Library/Logs/agents/studium-autopilot/build.log)"
  exit $rc
fi
product=$(ls -d "$derived"/Build/Products/Release-iphonesimulator/*.app | head -1)
cd ~/Developer/studium-autopilot-native
rm -rf "$FP.app.new" && cp -Rc "$product" "$FP.app.new" && rm -f "$FP.app.new/main.jsbundle"
rm -rf "$FP.app" && mv "$FP.app.new" "$FP.app"
# Three native states are plenty: two branches with different native code, and the one before.
ls -t | grep '\.app$' | tail -n +4 | while read -r old; do rm -rf "$old"; done
echo "native part $FP built in $(( $(date +%s) - start )) s"
REMOTE
  mac_unlock
fi

stage=$apps/.stage-$id-$$
ssh mac "mkdir -p ~/$stage"
tar -C "$bundle" -cf - main.jsbundle assets | ssh mac "tar -C ~/$stage -xf -"
ssh mac "ID='$id' FP='$fp' STAGE='$stage' bash -s" <<'REMOTE'
set -euo pipefail
cd ~/Developer/studium-autopilot-apps
new=$HOME/$STAGE.app
rm -rf "$new"
cp -Rc ~/Developer/studium-autopilot-native/"$FP".app "$new"
cp ~/"$STAGE"/main.jsbundle "$new"/main.jsbundle
rm -rf "$new"/assets && cp -R ~/"$STAGE"/assets "$new"/assets
rm -rf ~/"$STAGE"
codesign --force --sign - --preserve-metadata=entitlements,identifier,flags "$new" 2>&1 | grep -v "replacing existing signature" || true
codesign --verify "$new"
# Another worktree with the same sources may have finished first; its app is the same. (BSD mv has no -T: a directory that
# appeared just now would get the new one inside it.)
if [ -d "$ID.app" ]; then rm -rf "$new"; else mv "$new" "$ID.app"; rm -rf "$ID.app/$(basename "$new")"; fi
touch "$ID.app"
# Clones share their native files, so each kept app costs only its JS; twenty cover a busy evening.
ls -t | grep '\.app$' | tail -n +21 | while read -r old; do rm -rf "$old"; done
REMOTE
echo "built in $(( $(date +%s) - start )) s"
echo "app $id"
