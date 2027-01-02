#!/usr/bin/env bash
# Publishes a signed update (scripts/update-manifest.mjs) on the Cloudflare Pages project studium-autopilot, whose custom domain
# https://updates.studium-autopilot.de/ the apps of runtime 4 and later ask. scripts/release.sh calls it:
#
#   scripts/update-pages.sh <update dir> <ios|android|windows> <runtime> <commit> [--fresh-site]
#
# A deploy replaces the whole site, so it must carry every runtime's current update. That site is kept only on this PC, in
# $LOCALAPPDATA/studium-autopilot/update-site (scripts/update-site.mjs). Pages can't give it back: it serves no list of runtimes,
# no signature as a file and nothing of the update before the current one. A missing site is therefore refused, not started
# empty, which would leave the apps of every other runtime with 404; --fresh-site starts it for the very first deploy only. iOS's
# runtimes, Android's (a1, …) and the Windows app's versions (w2.0.0, …) share the site, each in its runtime-<n>/ folder.
#
# wrangler is the repo's own (node_modules/.bin/wrangler, pinned and checked by pnpm-lock.yaml) when it is installed, else
# exactly $WRANGLER through npx. It deploys with its own login on this PC (`wrangler login`). On another machine, ~/.studium-autopilot/cloudflare.env
# holds CLOUDFLARE_API_TOKEN (Account / Cloudflare Pages / Edit, on Philip's account only) and CLOUDFLARE_ACCOUNT_ID; when the
# file is there, both are required. They are read, not sourced, and given to wrangler alone. Tokens in the caller's environment
# are never used.
#
# Every step stops the script when it fails (set -e). Functions are therefore only ever called as statements of their own: in
# `f && …`, `f || …`, `if f` or `! f` bash ignores set -e inside f, and a failed rename went on to deploy an old site.
set -euo pipefail
WRANGLER=wrangler@4.157.0
PROJECT=studium-autopilot
# What the apps ask, so "what Pages serves" below is what devices get. A dry run points this at a local server of a folder;
# never set otherwise.
PAGES_URL=${SA_PAGES_URL:-https://updates.studium-autopilot.de}
usage() { awk 'NR > 1 && !/^#/ { exit } NR > 1' "$0"; exit 2; }
[ $# -ge 4 ] && { [ $# -eq 4 ] || [ "$5" = --fresh-site ]; } || usage
update=$1 platform=$2 runtime=$3 commit=$4 fresh=${5:-}
case "$platform" in ios | android | windows) ;; *) usage ;; esac
id=$(basename "$update")
scripts=$(cd "$(dirname "$0")" && pwd)
# Where the repo's wrangler is; tests point this elsewhere (empty: none, so npx).
local_wrangler=${SA_WRANGLER_BIN-$scripts/../node_modules/.bin/wrangler}

env_file=$HOME/.studium-autopilot/cloudflare.env
value() {
  node -e 'const fs = require("node:fs");
  const key = process.argv[2];
  let out = "";
  for (const raw of fs.readFileSync(process.argv[1], "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const body = line.startsWith("export ") ? line.slice(7).trimStart() : line;
    if (!body.startsWith(key + "=")) continue;
    let v = body.slice(key.length + 1).trim();
    if (v.length >= 2 && ((v.startsWith("\"") && v.endsWith("\"")) || (v.startsWith("\x27") && v.endsWith("\x27")))) v = v.slice(1, -1);
    out = v;
  }
  process.stdout.write(out);' "$env_file" "$1"
}
token= account=
if [ -f "$env_file" ]; then
  token=$(value CLOUDFLARE_API_TOKEN)
  account=$(value CLOUDFLARE_ACCOUNT_ID)
  [ -n "$token" ] || { echo "no CLOUDFLARE_API_TOKEN in $env_file (docs/device-setup.md › Updates)" >&2; exit 1; }
  [ -n "$account" ] || { echo "no CLOUDFLARE_ACCOUNT_ID in $env_file (docs/device-setup.md › Updates)" >&2; exit 1; }
fi

site=$(cygpath -u "$LOCALAPPDATA")/studium-autopilot/update-site
# One run at a time: two would both copy $site to $site.next and the second deploy would drop the first one's update. mkdir is
# atomic; the lock goes when this run ends, however it ends.
mkdir -p "$(dirname "$site")"
mkdir "$site.lock" 2> /dev/null || {
  echo "another update-pages.sh holds $site.lock; when none runs (a crash left it), delete that folder and run again" >&2
  exit 1
}
trap 'rmdir "$site.lock"' EXIT
# The update id Pages serves for runtime $1 of platform $2 now, or "none". Any other answer than the manifest or 404 fails, and so
# stops us.
live_id() {
  # As a device of the platform asks (scripts/update-check.mjs): a host may answer an unknown client otherwise.
  node -e 'const agents = { ios: "Studium%20Autopilot/4 CFNetwork/1568.100.1 Darwin/24.0.0", android: "okhttp/4.9.2",
    windows: "StudiumAutopilot/2.0.0-windows (+https://github.com/studium-autopilot)" };
  const headers = { "expo-platform": process.argv[2], "expo-protocol-version": "1", "user-agent": agents[process.argv[2]] };
  fetch(process.argv[1], { headers }).then(async (r) => {
    if (r.status === 404) return console.log("none");
    if (!r.ok) throw new Error(`${process.argv[1]}: HTTP ${r.status}`);
    console.log((await r.json()).id);
  }).catch((e) => {
    console.error(`cannot tell what Pages serves: ${process.argv[1]}: ${e.cause?.message ?? e.message}`);
    process.exit(1);
  })' "$PAGES_URL/runtime-$1/manifest.json" "$2"
}
# The update id the site folder $1 holds for runtime $2, or "none".
site_id() {
  if [ -f "$1/public/runtime-$2/manifest.json" ]; then
    node -p 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).id' "$(cygpath -w "$1/public/runtime-$2/manifest.json")"
  else
    echo none
  fi
}
# Makes the deployed copy $site.next the kept site. Run again after a crash or a failed rename, it finishes what was left.
keep_deployed() {
  if [ -d "$site.next" ]; then
    rm -rf "$site.old"
    if [ -d "$site" ]; then mv "$site" "$site.old"; fi
    mv "$site.next" "$site"
  fi
  rm -f "$site.deployed"
  rm -rf "$site.old"
}

# Stops when an interrupted deploy can't be settled from here. Deleting only the marker would be wrong: the next run would
# then drop $site.next, and if that is what Pages serves, its next deploy rolls back the update $site.next carried.
unsettled() {
  echo "$1" >&2
  echo "Nothing can be deployed until $site holds what Pages serves. Check every runtime the folders hold with" >&2
  echo "scripts/update-check.mjs $PAGES_URL/runtime-<n>/manifest.json (--platform android or windows first for a<n> or w<x.y.z>), then:" >&2
  echo "  if Pages serves $site.next:  mv $site $site.old; mv $site.next $site; rm -rf $site.old" >&2
  echo "  if Pages serves $site:       rm -rf $site.next" >&2
  echo "and only then delete $site.deploying." >&2
  exit 1
}

# How far the last run got. $site.deploying ("<runtime> <id> <platform>") is written before wrangler starts: whether Pages
# switched to $site.next is unknown, so Pages is asked. $site.deployed replaces it once wrangler succeeded: $site.next is live.
# A marker without a platform is from before Android's runtimes, so iOS's.
if [ -f "$site.deploying" ]; then
  last_runtime= last_id= last_platform=
  read -r last_runtime last_id last_platform extra < "$site.deploying" || true
  last_platform=${last_platform:-ios}
  if [ -z "$last_runtime" ] || [ -z "$last_id" ] || [ -n "${extra:-}" ] || ! [[ $last_platform =~ ^(ios|android|windows)$ ]]; then
    unsettled "$site.deploying should read \"<runtime> <update id> <platform>\" but reads \"$(head -c 200 "$site.deploying")\"."
  fi
  live=$(live_id "$last_runtime" "$last_platform")
  kept=$(site_id "$site" "$last_runtime")
  # "none" says nothing: a runtime the interrupted deploy added, or a marker naming a runtime that was never published.
  if [ "$live" = none ]; then
    unsettled "Pages serves nothing for runtime $last_runtime, which the interrupted deploy of update $last_id names."
  elif [ "$live" = "$last_id" ] && [ -d "$site.next" ]; then
    mv "$site.deploying" "$site.deployed"
    echo "the interrupted deploy of update $last_id (runtime $last_runtime) is live"
  elif [ "$live" = "$kept" ]; then
    rm -rf "$site.next"
    rm "$site.deploying"
    echo "the interrupted deploy of update $last_id (runtime $last_runtime) never went live"
  else
    unsettled "Pages serves $live for runtime $last_runtime: neither $last_id of the interrupted deploy nor $kept of $site."
  fi
fi
if [ -f "$site.deployed" ]; then
  keep_deployed
  echo "kept the site of the last deploy, which ended before it replaced $site"
elif [ ! -d "$site" ] && [ -d "$site.old" ]; then
  mv "$site.old" "$site"
  echo "restored $site from $site.old"
fi
if [ ! -d "$site" ]; then
  [ "$fresh" = --fresh-site ] || {
    echo "no $site: it is the only copy of what Pages serves, and a deploy without it drops every other runtime." >&2
    echo "Restore it from a backup, or pass --fresh-site only if nothing was ever deployed to $PROJECT." >&2
    exit 1
  }
  mkdir -p "$site/public"
elif [ "$fresh" = --fresh-site ]; then
  echo "--fresh-site, but $site exists and holds the live site" >&2
  exit 1
fi

rm -rf "$site.next"
cp -r "$site" "$site.next"
node "$scripts/update-site.mjs" "$site.next" "$update" "$runtime"
echo "$runtime $id $platform" > "$site.deploying"
# Exported in this subshell only, for wrangler; never `env NAME=…`, which would put the token on a command line.
(
  unset CLOUDFLARE_API_TOKEN CLOUDFLARE_API_KEY CLOUDFLARE_EMAIL
  if [ -n "$token" ]; then export CLOUDFLARE_API_TOKEN=$token CLOUDFLARE_ACCOUNT_ID=$account; fi
  if [ -n "$local_wrangler" ] && [ -x "$local_wrangler" ]; then wrangler=("$local_wrangler"); else wrangler=(npx --yes "$WRANGLER"); fi
  WRANGLER_SEND_METRICS=false "${wrangler[@]}" pages deploy "$(cygpath -w "$site.next/public")" --project-name "$PROJECT" \
    --branch main --commit-hash "$commit" --commit-message "update $id (${commit:0:8})"
)
mv "$site.deploying" "$site.deployed"
keep_deployed
