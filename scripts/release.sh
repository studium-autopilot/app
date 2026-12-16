#!/usr/bin/env bash
# Builds and updates from one commit, never from the working tree, where other work may be half done. Runs from Git Bash on the
# PC: logged in to Expo (`npx eas-cli login`) for builds; for updates the signing key in ~/.studium-autopilot/code-signing and,
# from runtime 4, wrangler's Cloudflare login (scripts/update-pages.sh).
#
#   scripts/release.sh build  [--older-runtime] [<commit>]  TestFlight build on EAS (profile preview), upload to App Store Connect
#                                                         for Philip's internal group only; refused for a runtime older than one
#                                                         built (scripts/build-order.mjs), a version the App Store approved, or a
#                                                         TestFlight audience beyond Philip; waits until Apple took the upload
#                                                         (scripts/testflight-check.mjs)
#   scripts/release.sh build --platform android [--older-runtime] [<commit>]
#                                                         Google Play's AAB and a universal APK, built on this PC and checked
#                                                         (scripts/android-release.sh), into artifacts/android/ of the main
#                                                         checkout; the versionCode one higher than every Android build recorded
#                                                         (scripts/build-order.mjs). Uploads nothing
#   scripts/release.sh update [--platform android] [--fresh-site] [--dry-run] [<commit>]
#                                                         signed over-the-air update, published where the commit's
#                                                         app.config.ts points: oracle for runtime 3 and older, Cloudflare Pages
#                                                         as updates.studium-autopilot.de from runtime 4 (scripts/update-pages.sh;
#                                                         --fresh-site only for its very first deploy). iOS's by default; with
#                                                         --platform android Android's, for android.runtimeVersion on the same
#                                                         site (apps/mobile/plugins/android/withUpdateUrl.js). --dry-run makes and
#                                                         signs the update, checks it from a local server of a site with it alone
#                                                         (scripts/update-serve.mjs; the folder stays in the export's, site/) and
#                                                         stops before anything is sent
#   scripts/release.sh fingerprint [<commit>]             each platform's runtime and native fingerprint, beside its build's, and
#                                                         for a record from before they were per platform the combined one;
#                                                         publishes and records nothing
#   SA_RELEASE_EXPORT=<new folder> scripts/release.sh prepare <commit>
#                                                         exports and installs the commit into that folder, once, for a later
#                                                         build or fingerprint of the same commit with SA_RELEASE_EXPORT set (the
#                                                         train's way to install each platform in parallel); its caller removes it
#   scripts/release.sh train [--dry-run] <commit>         one release: the commit of main to every channel, after its gates
#                                                         (scripts/release-train.sh; docs/release.md)
#   scripts/release.sh status [<commit>]                  what every channel runs, against origin/main by default
#                                                         (scripts/release-status.mjs); publishes nothing, needs no login but
#                                                         App Store Connect's key
#   scripts/release.sh record windows-store <appx> | apk <versionCode> <url>
#                                                         records in the ledger what Philip did by hand (scripts/release-record.mjs)
#
# Before anything is sent, an update must pass what Checks asks of a release bundle (scripts/release-bundle.mjs check) and the
# dry run's check from a local site of its own; one publish runs at a time (SA_PC_CACHE/deploy.lock). Every update is then
# checked as a device would see it (scripts/update-check.mjs); a failed check ends in an error.
#
# The commit is exported to a folder of its own outside the repo (SA_PC_CACHE/release.XXXXXX, default under
# %LOCALAPPDATA%\studium-autopilot; removed at the end except after a dry run) and installed with npm ci, with the release env
# (EXPO_NO_DOTENV, no EXPO_PUBLIC_SA_DEBUG). Every build records the native fingerprint of its platform and runtime version in artifacts/builds/
# (scripts/fingerprint.mjs: an update reaches only that platform's binaries, and apps/mobile/fingerprint.config.js keeps what only
# Android's build reads out of the iOS one). An update is refused when its fingerprint differs from that record: the binaries of
# that runtime lack native code the update would call, so raise runtimeVersion and build first. A build is refused when its
# runtime already has a record with another fingerprint, for the same reason. The record also holds the SHA-256 of the certificate
# the build's binaries check every update's signature against (apps/mobile/certs/certificate.pem of its commit; the fingerprint
# leaves it out). An update is refused when its commit has another: those binaries would refuse it without a word, so keep their
# certificate and key, or raise runtimeVersion and build. A build is refused when its runtime's binaries carry another. A record
# from before gets the one of its build's commit (scripts/build-record.mjs --check). An update is refused for a runtime whose
# record marks it frozen (scripts/frozen-runtime.mjs, docs/device-setup.md › Frozen runtimes). The records are the main checkout's,
# also when this runs in a worktree. Builds and updates are for iOS, or for Android with --platform android. Each published update
# and each build adds a line to the release ledger beside the records (scripts/release-ledger.mjs), and each update's manifest
# names its commit (scripts/update-manifest.mjs).
set -euo pipefail
EAS_CLI=eas-cli@27.5.0
# On oracle: scripts/update-host.py serves this folder as https://studium.tail32828b.ts.net/updates/.
UPDATES=/srv/sa-updates
cd "$(git rev-parse --show-toplevel)"
repo=$PWD
# A runtime or update id goes into commands on oracle (sa_safe_name).
. "$repo/scripts/safe-name.sh"
mode=${1:-}
[ $# -eq 0 ] || shift
records="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/artifacts/builds"
case "$mode" in
build | fingerprint | prepare) ;;
update)
  # An update makes its own export: what it publishes must come from a tree no build has touched.
  [ -z "${SA_RELEASE_EXPORT:-}" ] || { echo "update doesn't take SA_RELEASE_EXPORT" >&2; exit 2; }
  ;;
train) exec bash "$repo/scripts/release-train.sh" "$@" ;;
status | record)
  # status compares with origin/main as it is now; without a network it says so and uses the last fetch.
  [ "$mode" = record ] || git fetch -q origin main || echo "status: couldn't fetch origin: origin/main is the last fetch's" >&2
  exec node "$repo/scripts/release-$mode.mjs" "$(cygpath -w "$records")" "$@"
  ;;
*) awk 'NR > 1 && !/^#/ { exit } NR > 1' "$0"; exit 2 ;;
esac
fresh= older= dry= platform=ios
while [ $# -gt 0 ]; do
  case "$mode $1" in
  "update --fresh-site") fresh=--fresh-site ;;
  "update --dry-run") dry=1 ;;
  "update --platform" | "build --platform")
    case "${2:-}" in ios | android) platform=$2 ;; *) echo "--platform takes ios or android" >&2; exit 2 ;; esac
    shift
    ;;
  "build --older-runtime") older=--older-runtime ;;
  "$mode -"*) echo "$mode has no option $1" >&2; exit 2 ;;
  *) break ;;
  esac
  shift
done
# Options go before the commit: one after it would be dropped, and `update <commit> --platform android` would publish for iOS.
[ $# -le 1 ] || { echo "nothing may follow the commit $1, options go before it: ${*:2}" >&2; exit 2; }
commit=$(git rev-parse --verify "${1:-HEAD}^{commit}")
short=$(git rev-parse --short "$commit")

base=${SA_PC_CACHE:-$(cygpath -u "$LOCALAPPDATA")/studium-autopilot}
mkdir -p "$base"
keep= locked= record_locked=
record_lock() { # The train builds both platforms at once, and a record is read, changed and written back: one writer at a time.
  # It is taken after a build or upload finished, so a lock a killed run left must not stop this one from recording: the lock
  # names its owner, and one whose owner is gone is removed. Both platforms may see the same dead owner, so removing is locked
  # too and checks the owner again inside: the second must not remove the lock the first has taken since.
  local lock="$records/.write.lock" tries=0 owner
  mkdir -p "$records"
  until mkdir "$lock" 2> /dev/null; do
    owner=$(cat "$lock/owner" 2> /dev/null || true)
    if [ -n "$owner" ] && ! kill -0 "$owner" 2> /dev/null && mkdir "$lock.reclaim" 2> /dev/null; then
      [ "$(cat "$lock/owner" 2> /dev/null || true)" != "$owner" ] || rm -rf "$lock"
      rmdir "$lock.reclaim"
      continue
    fi
    tries=$((tries + 1))
    [ $tries -lt 600 ] || {
      echo "$lock stays (or $lock.reclaim, which a run killed while taking over a dead owner's lock leaves): when no release.sh" \
        "runs, delete both and run again. A $platform build this run finished, if any, isn't recorded." >&2
      exit 1
    }
    sleep 1
  done
  echo $$ > "$lock/owner"
  record_locked=1
}
record_unlock() { # Only while it is still this run's: another run may have taken it over.
  if [ -n "$record_locked" ] && [ "$(cat "$records/.write.lock/owner" 2> /dev/null)" = "$$" ]; then rm -rf "$records/.write.lock"; fi
  record_locked=
}
if [ -n "${SA_RELEASE_EXPORT:-}" ]; then
  # The train's export: made once by `prepare`, used by this run, removed by its caller. Absolute only: this script has
  # already changed to the repo's top folder and changes again below, so a relative one would name another folder.
  case "$SA_RELEASE_EXPORT" in
  /* | [A-Za-z]:[/\\]*) ;;
  *) echo "SA_RELEASE_EXPORT must be an absolute path, not $SA_RELEASE_EXPORT" >&2; exit 2 ;;
  esac
  work=$SA_RELEASE_EXPORT keep=1
else
  [ "$mode" != prepare ] || { echo "prepare needs SA_RELEASE_EXPORT, the folder to export into" >&2; exit 2; }
  # A folder of its own per run, so two runs never export into each other's tree.
  work=$(mktemp -d "$base/release.XXXXXX")
fi
finish() {
  if [ -n "$locked" ]; then rmdir "$base/deploy.lock" 2> /dev/null || true; fi
  record_unlock
  if [ -z "$keep" ]; then rm -rf "$work"; fi
}
trap finish EXIT
if [ "$mode" = prepare ] || [ -z "${SA_RELEASE_EXPORT:-}" ]; then
  if [ "$mode" = prepare ]; then
    [ ! -e "$work" ] || { echo "prepare: $work exists; it exports only into a new folder" >&2; exit 1; }
    # An earlier export's marker would vouch for this tree if this run stopped before writing its own.
    rm -f "$work.commit"
    mkdir -p "$work"
  fi
  git archive "$commit" | tar -x -C "$work"
  echo "exported $short to $work"
  # A commit from before the per-platform fingerprint gets this checkout's config, which changes nothing in a project without
  # Android-only parts (scripts/fingerprint.test.mjs).
  [ -f "$work/apps/mobile/fingerprint.config.js" ] || {
    cp "$repo/apps/mobile/fingerprint.config.js" "$work/apps/mobile/"
    echo "$short has no apps/mobile/fingerprint.config.js: using this checkout's"
  }
  (cd "$work" && npm ci --no-audit --no-fund --loglevel=error)
  if [ "$mode" = prepare ]; then
    # Beside the folder, not in it: EAS uploads the folder. Written last, so a half-made export is never taken for a whole one.
    echo "$commit" > "$work.commit"
    echo "prepared $short in $work"
    exit 0
  fi
else
  [ "$(cat "$work.commit" 2> /dev/null)" = "$commit" ] || { echo "$work is no prepared export of $short (release.sh prepare)" >&2; exit 1; }
  echo "using the prepared export of $short in $work"
fi
cd "$work/apps/mobile"
unset EXPO_PUBLIC_SA_DEBUG SA_FINGERPRINT_PLATFORM
# No .env file may change what a release holds (git ignores them, so a commit can't show one): as Checks' export.
export EXPO_NO_TELEMETRY=1 EXPO_NO_DOTENV=1
npx expo config --json --type public > "$work/config.json"
runtime_of() { # <platform>: its runtimeVersion, the platform's own over the top level's
  node -p 'const c = require(process.argv[1]); c[process.argv[2]]?.runtimeVersion ?? c.runtimeVersion' "$(cygpath -w "$work/config.json")" "$1"
}
recorded_of() { # <platform> <runtime>: the fingerprint its build recorded, empty when none
  [ -f "$records/runtime-$2.json" ] || return 0
  node -p 'require(process.argv[1]).fingerprints?.[process.argv[2]] ?? ""' "$(cygpath -w "$records/runtime-$2.json")" "$1"
}
ledger() { # <channel> <field>=<value>...: one line in the release ledger, with the commit and its version
  node "$repo/scripts/release-ledger.mjs" "$(cygpath -w "$records")" add "$@" "commit=$commit"     "version=$(node -p 'require(process.argv[1]).version' "$(cygpath -w "$work/config.json")")"
}
compare() { # <fingerprint> <recorded> [<record file>]: how the first stands to the build's
  # A record without the platform's fingerprint is one from before they were per platform (update and build refuse it below).
  if [ -z "$2" ] && [ -f "${3:-}" ]; then echo "the record has no fingerprint of this platform"
  elif [ -z "$2" ]; then echo "no build recorded"
  elif [ "$1" = "$2" ]; then echo "the build's"
  else echo "the build's is $2: native code changed"; fi
}

if [ "$mode" = fingerprint ]; then
  for platform in ios android; do
    runtime=$(runtime_of $platform)
    fingerprint=$(node "$repo/scripts/fingerprint.mjs" $platform "$(cygpath -w "$work/apps/mobile")")
    echo "$platform: runtime $runtime, fingerprint $fingerprint ($(compare "$fingerprint" "$(recorded_of $platform "$runtime")" "$records/runtime-$runtime.json"))"
  done
  # A record from before the per-platform fingerprints (all iOS builds) holds the hash of both platforms. When this run
  # reproduces it, the iOS fingerprint above is the one of that build's native code.
  runtime=$(runtime_of ios)
  legacy=
  [ ! -f "$records/runtime-$runtime.json" ] ||
    legacy=$(node -p 'require(process.argv[1]).fingerprint ?? ""' "$(cygpath -w "$records/runtime-$runtime.json")")
  if [ -n "$legacy" ]; then
    combined=$(node "$repo/scripts/fingerprint.mjs" combined "$(cygpath -w "$work/apps/mobile")")
    echo "combined: runtime $runtime, fingerprint $combined ($(compare "$combined" "$legacy"))"
  fi
  exit 0
fi

runtime=$(runtime_of $platform)
sa_safe_name runtime "$runtime"
fingerprint=$(node "$repo/scripts/fingerprint.mjs" $platform "$(cygpath -w "$work/apps/mobile")")
record="$records/runtime-$runtime.json"
recorded=$(recorded_of $platform "$runtime")
echo "$platform: runtime $runtime, fingerprint $fingerprint${recorded:+ (built: $recorded)}"
# A record without this platform's fingerprint is from before they were per platform, or another platform's runtime.
[ ! -f "$record" ] || [ -n "$recorded" ] || {
  echo "$record has no $platform fingerprint: add the one \`scripts/release.sh fingerprint <its commit>\` prints, as fingerprints.$platform" >&2
  exit 1
}

if [ "$mode" = update ]; then
  [ -n "$recorded" ] || { echo "no build of runtime $runtime from this PC (no $record): build first" >&2; exit 1; }
  [ "$recorded" = "$fingerprint" ] || { echo "native code changed since the runtime $runtime build: raise runtimeVersion and build" >&2; exit 1; }
  # A frozen runtime's release branch still matches its binaries; only its record's mark stops an update from main.
  (cd "$repo" && node scripts/frozen-runtime.mjs "$(cygpath -w "$record")" $platform)
  # Signed for another certificate than the binaries', an update is refused on the device without a word, and the fingerprint
  # doesn't see the certificate.
  # Locked like a record write: a record from before `certificates` gets its certificate written in here.
  record_lock
  (cd "$repo" && node scripts/build-record.mjs --check update "$(cygpath -w "$record")" $platform "$commit")
  record_unlock
  if [ $platform = ios ]; then
    url=$(node -p 'require(process.argv[1]).updates.url' "$(cygpath -w "$work/config.json")")
  else
    # Where the commit's Android binaries ask: the address its plugin writes into their manifest, from the same function.
    plugin=./plugins/android/withUpdateUrl
    [ -f "$work/apps/mobile/$plugin.js" ] && node -e 'process.exit(require(process.argv[1]).plugins?.includes(process.argv[2]) ? 0 : 1)' \
      "$(cygpath -w "$work/config.json")" "$plugin" || {
      echo "$short has no $plugin in app.config.ts: its Android binaries ask no update address of their own" >&2
      exit 1
    }
    url=$(node -p 'require(process.argv[2]).androidUpdateUrl(require(process.argv[1]))' "$(cygpath -w "$work/config.json")" \
      "$(cygpath -w "$work/apps/mobile/$plugin.js")")
  fi
  # The whole URL, not its host: an update published under another path or runtime reaches no device.
  case "$url" in
  "https://updates.studium-autopilot.de/runtime-$runtime/manifest.json") host=pages ;;
  "https://studium.tail32828b.ts.net/updates/runtime-$runtime/manifest.json")
    host=oracle
    [ -z "$fresh" ] || { echo "--fresh-site is for Cloudflare Pages; runtime $runtime asks oracle" >&2; exit 1; }
    ;;
  *) echo "no update host for $url (runtime $runtime)" >&2; exit 1 ;;
  esac
  npx expo export --platform $platform --output-dir "$work/dist" > /dev/null
  # What Checks asks of every release bundle: no debug tools.
  node "$repo/scripts/release-bundle.mjs" check "$(cygpath -w "$work/dist")" --platform $platform
  id=$(node "$repo/scripts/update-manifest.mjs" $platform "$work/dist" "$work/config.json" "$work/update" "$commit" "$work/apps/mobile")
  sa_safe_name "update id" "$id"
  # The update in a site of its own, served as Pages would serve it and read as a device of the platform reads it, before any
  # host gets it: a dry run stops after this, a publish goes on only when it passed.
  node "$repo/scripts/update-site.mjs" "$(cygpath -w "$work/site")" "$(cygpath -w "$work/update/$id")" "$runtime" > /dev/null
  node "$repo/scripts/update-serve.mjs" "$(cygpath -w "$work/site/public")" --check $platform "$runtime" "$id" \
    "$(cygpath -w "$work/apps/mobile")"
  if [ -n "$dry" ]; then
    keep=1
    echo "dry run: $platform update $id ($short) would be published for runtime $runtime at $url; its site: $work/site/public"
    exit 0
  fi
  mkdir "$base/deploy.lock" 2> /dev/null || {
    echo "another release.sh is publishing ($base/deploy.lock); when none runs (a crash left it), delete it and run again" >&2
    exit 1
  }
  locked=1
  case $host in
  pages)
    # Pages switches to a deployment once all its files are there, so devices see the old update or the whole new one.
    bash "$repo/scripts/update-pages.sh" "$work/update/$id" $platform "$runtime" "$commit" $fresh
    ;;
  oracle)
    # The files first, then the manifest link with one rename: devices see the old update or the whole new one. Then only this
    # update and the one it replaced stay (for a device that read the old manifest a moment before the switch), as on Pages.
    ssh oracle "mkdir -p $UPDATES/runtime-$runtime"
    scp -rq "$work/update/$id" "oracle:$UPDATES/runtime-$runtime/"
    ssh oracle "bash -s -- $UPDATES/runtime-$runtime $id" <<'REMOTE'
set -eu
cd "$1"
previous=$(readlink manifest.json 2> /dev/null || true)
previous=${previous%%/*}
ln -sfn "$2/manifest.json" .manifest.new
mv -T .manifest.new manifest.json
for dir in */; do
  dir=${dir%/}
  [ "$dir" = "$2" ] || [ "$dir" = "$previous" ] || rm -rf -- "$dir"
done
REMOTE
    ;;
  esac
  echo "published update $id ($short) for runtime $runtime"
  # Into the ledger once it is out, also when the check below fails: it was published all the same.
  ledger $platform-ota "runtime=$runtime" "updateId=$id"
  # A host may take a few seconds to switch; a check that still fails after that means devices don't get this update.
  for try in 1 2 3; do
    node "$repo/scripts/update-check.mjs" --platform $platform "$url" "$id" "$(cygpath -w "$work/apps/mobile")" && break
    [ "$try" -lt 3 ] || { echo "PUBLISHED, BUT THE CHECK FAILED: devices may not get update $id from $url" >&2; exit 1; }
    sleep 10
  done
else
  [ -z "$recorded" ] || [ "$recorded" = "$fingerprint" ] || { echo "runtime $runtime was built with other native code: raise runtimeVersion" >&2; exit 1; }
  # Locked like a record write: a record from before `certificates` gets its certificate written in here, while the other
  # platform's build of the train may be recording.
  record_lock
  (cd "$repo" && node scripts/build-record.mjs --check build "$(cygpath -w "$record")" $platform "$commit")
  record_unlock
  if [ $platform = android ]; then
    code=$(node "$repo/scripts/build-order.mjs" "$(cygpath -w "$records")" android "$runtime" $older)
    # The address its binaries will ask, from the function the plugin writes into their manifest; the check reads it back.
    url=$(node -p 'require(process.argv[2]).androidUpdateUrl(require(process.argv[1]))' "$(cygpath -w "$work/config.json")" \
      "$(cygpath -w "$work/apps/mobile/plugins/android/withUpdateUrl.js")")
    bash "$repo/scripts/android-release.sh" "$work" "$code" "$url" "$(dirname "$records")/android" "studium-autopilot-$code-$short"
    record_lock
    (cd "$repo" && node scripts/build-record.mjs "$(cygpath -w "$record")" android "$commit" "$fingerprint" "$(date -Iseconds)" "$code")
    ledger android-binary "runtime=$runtime" "versionCode=$code"
    echo "recorded $record: versionCode $code"
    exit 0
  fi
  node "$repo/scripts/build-order.mjs" "$(cygpath -w "$records")" $platform "$runtime" $older
  # Apple refuses builds of an approved version only after EAS called the submission finished: ask before and check after.
  # Also ensure TestFlight has only Philip's internal group and at most the one tester before uploading.
  node "$repo/scripts/testflight-check.mjs" version "$(node -p 'require(process.argv[1]).version' "$(cygpath -w "$work/config.json")")"
  node "$repo/scripts/testflight-check.mjs" audience
  started=$(date -Iseconds)
  # eas-cli hashes the project for the build's page too; with the platform it shows the fingerprint recorded below.
  # The repo's own eas-cli when one is installed at the pinned version, else exactly that version through npx.
  eas=(npx --yes "$EAS_CLI")
  if [ -x "$repo/node_modules/.bin/eas" ] && [ "$("$repo/node_modules/.bin/eas" --version 2> /dev/null | grep -o '[0-9][0-9.]*' | head -n 1)" = "${EAS_CLI#eas-cli@}" ]; then
    eas=("$repo/node_modules/.bin/eas")
  fi
  SA_FINGERPRINT_PLATFORM=$platform EAS_NO_VCS=1 EAS_PROJECT_ROOT="$(cygpath -w "$work")" \
    "${eas[@]}" build --platform $platform --profile preview --auto-submit --non-interactive
  # It prints the build number Apple gave the upload, which App Store Connect shows and the ledger keeps (release.sh status).
  taken=$(node "$repo/scripts/testflight-check.mjs" upload "$started")
  record_lock
  # Into the record, beside the other platform's build of this runtime, with the commit's certificate (scripts/build-record.mjs).
  (cd "$repo" && node scripts/build-record.mjs "$(cygpath -w "$record")" $platform "$commit" "$fingerprint" "$(date -Iseconds)")
  ledger ios-binary "runtime=$runtime" "build=$taken"
  echo "recorded $record"
fi
