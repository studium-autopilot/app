#!/usr/bin/env bash
# Test, typecheck and lint one thread's changes on a clean tree of HEAD, then optionally commit exactly that tree.
#
#   scripts/clean-check.sh <name> [--patch FILE]... [--commit MSGFILE] PATH...
#
# The tree is HEAD plus the working-tree state of each PATH (added, changed or deleted) plus each patch applied to HEAD's
# version (`git apply --cached`; for shared files that also carry other threads' hunks). It never touches the shared index or
# the other threads' changes. The checks run in a worktree of its own, `$SA_CHECK_ROOT/<name>` (default ~/sa-check, not /tmp:
# Windows' Storage Sense empties the temp folder when the disk runs low), with its own node_modules (`pnpm install --frozen-lockfile` only when the
# lockfile changed); logs go next to it as `<name>.{test,typecheck,lint,format-check}.log`.
# --commit: on green, a signed commit of that tree moves the branch with a compare-and-swap, and the paths' index entries are
# reset to it. If other commits landed meanwhile but touch none of these paths, the change is rebuilt on top of them and lands
# without a second run (they were checked on their own). Exit 0 green, 1 a check failed, 2 usage or setup, 3 another commit
# changed one of the paths meanwhile (run again).
set -u
repo=$(git rev-parse --show-toplevel) || exit 2
cd "$repo" || exit 2
name=${1:-}; shift || true
[[ "$name" =~ ^[A-Za-z0-9_-]+$ ]] || { echo "usage: scripts/clean-check.sh <name> [--patch FILE]... [--commit MSGFILE] PATH..." >&2; exit 2; }
patches=(); msg=""; paths=()
while (($#)); do
  case "$1" in
    --patch) patches+=("$(realpath "$2")"); shift 2 ;;
    --commit) msg=$(realpath "$2"); shift 2 ;;
    *) paths+=("$1"); shift ;;
  esac
done
((${#paths[@]} + ${#patches[@]})) || { echo "nothing to check" >&2; exit 2; }

branch=$(git symbolic-ref -q HEAD) || { echo "HEAD is not on a branch" >&2; exit 2; }
sign=(); [ -n "$msg" ] && sign=(-S)
patched=(); for p in "${patches[@]}"; do mapfile -t -O "${#patched[@]}" patched < <(git apply --numstat "$p" | cut -f3); done
# Sets tree and commit: the change on top of base $1.
build() {
  # A fresh folder for the index: git refuses an empty file as one, and a name mktemp -u only made up may be taken meanwhile.
  local scratch index p status=1; scratch=$(mktemp -d); index=$scratch/index
  if GIT_INDEX_FILE=$index git read-tree "$1" && { ((${#paths[@]} == 0)) || GIT_INDEX_FILE=$index git add -A -- "${paths[@]}"; }; then
    status=0
    for p in "${patches[@]}"; do GIT_INDEX_FILE=$index git apply --cached "$p" || { status=1; break; }; done
  fi
  ((status == 0)) && tree=$(GIT_INDEX_FILE=$index git write-tree) &&
    commit=$(git commit-tree "${sign[@]}" -p "$1" -F "${msg:-/dev/null}" "$tree" </dev/null) || status=1
  rm -rf "$scratch"; return $status
}
old=$(git rev-parse HEAD)
build "$old" || exit 2
git diff --stat "$old" "$tree"

root=${SA_CHECK_ROOT:-$HOME/sa-check}; wt="$root/$name"; mkdir -p "$root"
[ -e "$wt/.git" ] || git worktree add -q --detach "$wt" "$commit" || exit 2
git -C "$wt" checkout -q --force --detach "$commit" || exit 2
# Files an earlier run added but this one doesn't have would still be tested; node_modules is ignored, so it stays.
git -C "$wt" clean -fdq || exit 2
pnpm_cmd() { if command -v pnpm >/dev/null 2>&1; then pnpm "$@"; else corepack pnpm "$@"; fi; }
lock=$(git -C "$wt" hash-object pnpm-lock.yaml)
if [ "$(cat "$wt/node_modules/.sa-lock" 2>/dev/null)" != "$lock" ]; then
  echo "pnpm install --frozen-lockfile (lockfile changed or first run)"
  (cd "$wt" && pnpm_cmd install --frozen-lockfile >"$root/$name.pnpm.log" 2>&1) || { echo "pnpm install failed: $root/$name.pnpm.log"; exit 2; }
  echo "$lock" >"$wt/node_modules/.sa-lock"
fi
fail=0
for check in test typecheck lint format:check; do
  if (cd "$wt" && pnpm_cmd run "$check" >"$root/$name.${check/:/-}.log" 2>&1); then echo "$check: ok"; else echo "$check: FAILED ($root/$name.${check/:/-}.log)"; fail=1; fi
done
grep -E "^ +Tests " "$root/$name.test.log" | tail -1
((fail)) && exit 1
[ -z "$msg" ] && exit 0
if ! git update-ref "$branch" "$commit" "$old" 2>/dev/null; then
  now=$(git rev-parse "$branch")
  touched=$(git diff --name-only "$old" "$now" -- "${paths[@]}" "${patched[@]}")
  [ -z "$touched" ] || { echo "another commit changed these meanwhile, run again: $touched"; exit 3; }
  build "$now" && git update-ref "$branch" "$commit" "$now" || { echo "another commit landed meanwhile: run again"; exit 3; }
  echo "rebuilt on $(git log -1 --format=%h "$now"): the commits in between touch none of these paths"
fi
((${#paths[@]} + ${#patched[@]})) && git reset -q -- "${paths[@]}" "${patched[@]}"
git log -1 --format="committed %h %s" "$commit"
