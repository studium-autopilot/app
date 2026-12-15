#!/usr/bin/env bash
# One unified release: builds one green commit of main at one version for every platform, staged for Philip first
# (docs/release.md). `scripts/release.sh train` runs this from Git Bash on the PC:
#
#   scripts/release.sh train [--dry-run] <commit>
#
# Gates first, each refusing before anything is built or uploaded (scripts/release-train.mjs, scripts/testflight-check.mjs,
# scripts/build-order.mjs): the commit is on origin/main, Checks passed on it, its version is higher than every other commit's
# release in the ledger, TestFlight has only Philip's internal group (1 tester) and at most the external group "Tester" (1 tester, no public link), Apple hasn't
# approved this version yet (when iOS needs a build), neither runtime is older than one already built, and neither platform changed
# native code on an already-built runtime.
#
# Then it builds whatever isn't already built for this exact commit & version, all three at once (local checks before EAS):
#   1. Windows Store package (`npm run dist:store` in a clean commit clone).
#   2. Android universal APK + AAB (`release.sh build --platform android`).
#   3. iOS TestFlight build (`release.sh build`, internal group for Philip only).
#   4. The App Store version's record and its screenshots from the main checkout's artifacts/store (scripts/store-listing.mjs).
# Each platform installs the commit once (`release.sh prepare`), in parallel; the fingerprint gate reads the iOS export before any
# build starts, and the iOS build reuses it. Each build writes to its own log in SA_PC_CACHE/train-<commit>/logs; this prints one
# line per step and, for a step that failed, the end of its log. A failed platform doesn't stop the others: what finished is
# recorded and reused by the next run of the same commit.
# No OTA update is published: Philip tests the version on TestFlight first, then promotes the same version to App Store,
# Microsoft Partner Center and the public APK together.
#
# --dry-run runs all gates and builds & checks the Windows Store package in the scratch clone, without copying it, writing any
# ledger line, building Android/iOS binaries, or changing App Store Connect (it says what the images step would do).
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
repo=$PWD
dry=
while [ $# -gt 0 ]; do
  case "$1" in
  --dry-run) dry=--dry-run ;;
  -*) echo "train has no option $1" >&2; exit 2 ;;
  *) break ;;
  esac
  shift
done
[ $# -eq 1 ] || { echo "usage: scripts/release.sh train [--dry-run] <commit>" >&2; exit 2; }
# Node on Windows reads Windows paths; elsewhere (the tests on Linux) the path as it is.
native() { if command -v cygpath > /dev/null; then cygpath -w "$1"; else printf '%s' "$1"; fi; }
artifacts="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/artifacts"
records="$artifacts/builds"
say() { printf '\n== train: %s\n' "$*"; }

git fetch -q origin main
commit=$(git rev-parse --verify "$1^{commit}")
short=$(git rev-parse --short "$commit")
say "gates for $short${dry:+ (dry run)}"
runs=$(mktemp)
fingerprints=$(mktemp)
plan_file=$(mktemp)
gh run list --commit "$commit" --workflow checks.yml --json status,conclusion,url --limit 20 > "$runs"
node scripts/release-train.mjs preflight "$(native "$records")" "$commit" "$(native "$runs")"
node scripts/release-train.mjs plan "$(native "$records")" "$commit" > "$plan_file"
version= ios_runtime= android_runtime= ios_built= android_built= windows_built=
while IFS='=' read -r k v; do
  case "$k" in
  version) version=$v ;;
  ios_runtime) ios_runtime=$v ;;
  android_runtime) android_runtime=$v ;;
  ios_built) ios_built=$v ;;
  android_built) android_built=$v ;;
  windows_built) windows_built=$v ;;
  esac
done < "$plan_file"

node scripts/testflight-check.mjs audience
echo "ok: TestFlight has only Philip's internal group and at most one tester"
if [ -z "$ios_built" ]; then
  node scripts/testflight-check.mjs version "$version"
  echo "ok: App Store Connect accepts version $version"
  node scripts/build-order.mjs "$(native "$records")" ios "$ios_runtime"
fi
if [ -z "$android_built" ]; then
  node scripts/build-order.mjs "$(native "$records")" android "$android_runtime" > /dev/null
fi

# The exports, the Store clone and their npm ci are several GB, made anew by every train.
[ -n "${SA_PC_CACHE:-}" ] || echo "train: SA_PC_CACHE is unset, so its exports and the Store clone go to C:, which is small" >&2
base=${SA_PC_CACHE:-$(cygpath -u "$LOCALAPPDATA")/studium-autopilot}
here="$base/train-$short"
logs="$here/logs"
# A clone sharing this repo's objects, at the commit: dist:store asks git that its tree is exactly one commit. It stays after the
# run (a dry run names the package in it); the next train replaces it.
store="$base/train-store"

declare -A pid started
# The builds run as background jobs. Native programs (node, Gradle's java, eas) don't die with the bash that started them on
# Windows, so a stop ends each job's whole process tree.
stop_jobs() {
  local name
  for name in "${!pid[@]}"; do
    if [ -r "/proc/${pid[$name]}/winpid" ]; then
      taskkill //F //T //PID "$(cat "/proc/${pid[$name]}/winpid")" > /dev/null 2>&1 || true
    else
      kill "${pid[$name]}" 2> /dev/null || true
    fi
  done
}
owns_lock=
cleanup() {
  stop_jobs
  rm -f "$runs" "$fingerprints" "$plan_file"
  # Only the train that holds the lock touches the shared folders: a refused one would delete a running train's exports.
  [ -n "$owns_lock" ] || return 0
  # The exports hold node_modules; the logs stay until the next train of this commit.
  rm -rf "$here/ios" "$here/ios.commit" "$here/android" "$here/android.commit"
  rmdir "$base/train.lock" 2> /dev/null || true
}
trap cleanup EXIT
trap 'echo "train: stopped" >&2; exit 130' INT TERM
# One train at a time on this PC, dry runs too: they share the Store clone and, for one commit, the exports and logs.
mkdir -p "$base"
mkdir "$base/train.lock" 2> /dev/null ||
  { echo "train: another train is running ($base/train.lock); when none is (a killed one left it), delete it and run again" >&2; exit 1; }
owns_lock=1

start() { # <name> <command>...: runs it in the background, its output into logs/<name>.log
  local name=$1
  shift
  # It notes when it ended: the train waits for the jobs in a fixed order, so a job may end long before its wait returns.
  # A trap, since a failing step ends the job through set -e.
  (
    trap "date +%s > '$logs/$name.end'" EXIT
    "$@"
  ) > "$logs/$name.log" 2>&1 &
  pid[$name]=$!
  started[$name]=$(date +%s)
  echo "started $name (log: $(native "$logs/$name.log"))"
}
finish() { # <name>: waits for it, prints one line, and for a failure the end of its log; fails when it did
  local name=$1 status=0
  wait "${pid[$name]}" || status=$?
  unset "pid[$name]"
  local took=$(($(cat "$logs/$name.end" 2> /dev/null || date +%s) - started[$name]))
  if [ $status -eq 0 ]; then
    printf 'ok: %s (%dm%02ds)\n' "$name" $((took / 60)) $((took % 60))
  else
    printf 'FAILED: %s after %dm%02ds (exit %d). The end of %s:\n' "$name" $((took / 60)) $((took % 60)) $status "$(native "$logs/$name.log")" >&2
    tail -n 40 "$logs/$name.log" | sed 's/^/  | /' >&2
  fi
  return $status
}

windows_job() {
  rm -rf "$store"
  # From the repository itself, not this checkout: a worktree's folder holds only a link to it.
  git clone -q --shared --no-checkout "$(git rev-parse --path-format=absolute --git-common-dir)" "$store"
  git -C "$store" checkout -q --detach "$commit"
  cd "$store"
  npm ci --no-audit --no-fund --loglevel=error
  npm run dist:store
}
android_job() { # Gradle and the NDK read the Android env (JDK 17, SDK, CMake, ccache), sourced for this job only.
  # Always, where there is one: ANDROID_HOME and JAVA_HOME are also user variables on the PC, but ccache and the temp folders on
  # D: come only from the file.
  if [ -f /d/android/env.sh ]; then
    # shellcheck disable=SC1091
    . /d/android/env.sh
  fi
  SA_RELEASE_EXPORT="$here/android" bash scripts/release.sh build --platform android "$commit"
}

rm -rf "$here"
mkdir -p "$logs"
say "builds start at once; logs in $(native "$logs")"
# The fingerprint gate needs an installed export, so iOS's is made even when its binary is built or this is a dry run.
start ios-export env SA_RELEASE_EXPORT="$here/ios" bash scripts/release.sh prepare "$commit"
[ -n "$dry" ] || [ -n "$android_built" ] || start android-export env SA_RELEASE_EXPORT="$here/android" bash scripts/release.sh prepare "$commit"

finish ios-export
SA_RELEASE_EXPORT="$here/ios" bash scripts/release.sh fingerprint "$commit" | tee "$fingerprints"
node scripts/release-train.mjs fingerprints "$(native "$fingerprints")" "$commit"

# Every build only after every gate. Windows takes minutes and Android far longer, so starting it here costs the train nothing.
[ -n "$windows_built" ] || start windows windows_job
failed=
if [ -z "$dry" ] && [ -z "$ios_built" ]; then
  start ios env SA_RELEASE_EXPORT="$here/ios" bash scripts/release.sh build "$commit"
fi
if [ -z "$dry" ] && [ -z "$android_built" ]; then
  if finish android-export; then start android android_job; else failed+=" android"; fi
fi

if [ -n "$windows_built" ]; then
  appx="$artifacts/desktop/$windows_built"
  say "Windows Store package already built for $short ($windows_built)"
elif finish windows; then
  built=("$store"/artifacts/desktop/Studium-Autopilot-*.appx)
  if [ ${#built[@]} -eq 1 ] && [ -f "${built[0]}" ]; then
    appx=${built[0]}
    # Guarded, not left to set -e: a failure here must not end the mobile jobs still running.
    if [ -z "$dry" ]; then
      if mkdir -p "$artifacts/desktop" && cp "$appx" "$artifacts/desktop/"; then
        appx="$artifacts/desktop/$(basename "$appx")"
        node scripts/release-train.mjs package "$(native "$records")" "$commit" "$(native "$appx")" || failed+=" windows"
      else
        failed+=" windows"
      fi
    fi
  else
    echo "train: dist:store left no single package in $store/artifacts/desktop" >&2
    failed+=" windows"
  fi
else
  failed+=" windows"
fi

if [ -n "$dry" ]; then
  [ -z "$failed" ] || { echo "train: dry run failed:$failed" >&2; exit 1; }
  echo "dry run: nothing sent or recorded; the package stays in $appx"
  echo "  Android: $([ -n "$android_built" ] && echo "already built (versionCode $android_built)" || echo "would build via release.sh build --platform android $short")"
  echo "  iOS:     $([ -n "$ios_built" ] && echo "already built (TestFlight build $ios_built)" || echo "would build via release.sh build $short (Philip's TestFlight only)")"
else
  if [ -n "$android_built" ]; then
    say "Android binary already built for $short (versionCode $android_built)"
  elif [ -n "${pid[android]:-}" ]; then
    finish android || failed+=" android"
  fi
  if [ -n "$ios_built" ]; then
    say "iOS binary already built for $short (TestFlight build $ios_built)"
  else
    finish ios || failed+=" ios"
  fi
  if [ -n "$failed" ]; then
    echo "train: failed:$failed. What finished is recorded; after fixing, run the same train again and it builds only those." >&2
    exit 1
  fi
fi

# The App Store images go with the release (scripts/store-listing.mjs): the version's record and its screenshots, never a
# submission. Not syncing them doesn't undo the binaries, so it says so and the train goes on to the checklist.
say "App Store images"
store_images="$(native "$artifacts/store")"
node scripts/store-listing.mjs sync "$version" "$store_images" $dry ||
  printf "train: the App Store images weren't synced (above); after fixing: node scripts/store-listing.mjs sync %q %q %s\n" \
    "$version" "$store_images" "$dry" >&2

say "for Philip"
node scripts/release-train.mjs checklist "$(native "$records")" "$commit" "$(native "$appx")" $dry
echo "train: took $((SECONDS / 60))m$(printf '%02d' $((SECONDS % 60)))s"
