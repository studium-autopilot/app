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
# Then it builds whatever isn't already built for this exact commit & version (local checks before EAS):
#   1. Windows Store package (`pnpm run dist:store` in a clean commit clone).
#   2. Android universal APK + AAB (`release.sh build --platform android`).
#   3. iOS TestFlight build (`release.sh build`, internal group for Philip only).
#   4. The App Store version's record and its screenshots from the main checkout's artifacts/store (scripts/store-listing.mjs).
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
trap 'rm -f "$runs" "$fingerprints" "$plan_file"' EXIT
gh run list --commit "$commit" --workflow checks.yml --event push --json status,conclusion,url --limit 20 > "$runs"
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
bash scripts/release.sh fingerprint "$commit" | tee "$fingerprints"
node scripts/release-train.mjs fingerprints "$(native "$fingerprints")" "$commit"

# The exports, the Store clone and its dependency install are several GB, made anew by every train.
[ -n "${SA_PC_CACHE:-}" ] || echo "train: SA_PC_CACHE is unset, so its exports and the Store clone go to C:, which is small" >&2

if [ -n "$windows_built" ]; then
  appx="$artifacts/desktop/$windows_built"
  say "Windows Store package already built for $short ($windows_built)"
else
  say "Windows Store package, built and checked"
  # A clone sharing this repo's objects, at the commit: dist:store asks git that its tree is exactly one commit.
  store=${SA_PC_CACHE:-$(cygpath -u "$LOCALAPPDATA")/studium-autopilot}/train-store
  rm -rf "$store"
  # From the repository itself, not this checkout: a worktree's folder holds only a link to it.
  git clone -q --shared --no-checkout "$(git rev-parse --path-format=absolute --git-common-dir)" "$store"
  git -C "$store" checkout -q --detach "$commit"
  if [ -f "$store/pnpm-lock.yaml" ]; then
    (cd "$store" && if command -v pnpm >/dev/null 2>&1; then pnpm install --frozen-lockfile && pnpm run dist:store; else corepack pnpm install --frozen-lockfile && corepack pnpm run dist:store; fi)
  else
    (cd "$store" && npm ci --no-audit --no-fund --loglevel=error && npm run dist:store)
  fi
  built=("$store"/artifacts/desktop/Studium-Autopilot-*.appx)
  [ ${#built[@]} -eq 1 ] && [ -f "${built[0]}" ] || { echo "train: dist:store left no single package in $store/artifacts/desktop" >&2; exit 1; }
  appx=${built[0]}
fi

if [ -n "$dry" ]; then
  echo "dry run: nothing sent or recorded; the package stays in $appx"
  echo "  Android: $([ -n "$android_built" ] && echo "already built (versionCode $android_built)" || echo "would build via release.sh build --platform android $short")"
  echo "  iOS:     $([ -n "$ios_built" ] && echo "already built (TestFlight build $ios_built)" || echo "would build via release.sh build $short (Philip's TestFlight only)")"
else
  if [ -z "$windows_built" ]; then
    say "Windows Store package"
    mkdir -p "$artifacts/desktop"
    cp "$appx" "$artifacts/desktop/"
    appx="$artifacts/desktop/$(basename "$appx")"
    node scripts/release-train.mjs package "$(native "$records")" "$commit" "$(native "$appx")"
    site_dir="${LOCALAPPDATA:+$(cygpath -u "$LOCALAPPDATA")/studium-autopilot/update-site}"
    [ -z "$site_dir" ] || node scripts/release-backup.mjs push --if-configured "$(native "$records")" "$(native "$site_dir")" ||
      echo "BACKUP FAILED: run scripts/release.sh backup push again" >&2
  fi
  if [ -n "$android_built" ]; then
    say "Android binary already built for $short (versionCode $android_built)"
  else
    say "Android binary (public APK + AAB)"
    if { [ -z "${ANDROID_HOME:-}" ] || [ -z "${JAVA_HOME:-}" ]; } && [ -f /d/android/env.sh ]; then
      # shellcheck disable=SC1091
      . /d/android/env.sh
    fi
    bash scripts/release.sh build --platform android "$commit"
  fi
  if [ -n "$ios_built" ]; then
    say "iOS binary already built for $short (TestFlight build $ios_built)"
  else
    say "iOS binary (Philip's TestFlight only)"
    bash scripts/release.sh build "$commit"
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
