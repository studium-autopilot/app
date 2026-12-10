#!/usr/bin/env bash
# Sourced by the Mac scripts: one Xcode build or simulator run at a time (the Mac has 8 GB), first come first served.
# Paths on the Mac follow the fleet's rules for it: the tree in ~/Developer/studium-autopilot, build output in Xcode's
# DerivedData, logs and screenshots in ~/Library/Logs/agents/studium-autopilot.
#
# The lock is the directory mac:~/Developer/.studium-autopilot.lock (mkdir is atomic); its file `owner` names the holder's
# ticket. Every waiting run puts a ticket into mac:~/Developer/.studium-autopilot.queue, named <PC time>-<script>-<pid>-<random>
# so that sorting by name is the order of arrival, and only the oldest ticket may take the lock. Waiters touch their ticket on
# every poll (20 s), the holder from a background loop (60 s), so the Mac can tell dead runs from slow ones: a waiting ticket
# without a touch for 3 minutes is dropped (a live waiter recreates it under the same name and keeps its place), and a lock whose
# owner's ticket went 10 minutes without one is broken. A run gives up after 30 minutes at the head of the queue, or 3 hours in
# all. A caller that holds the lock for several steps (build, then screenshots of that build) exports SA_LOCK_HELD=1 for them.
# A build whose SSH connection dropped keeps running on the Mac after its lock is gone, so the lock also waits for it.
# A waiter may stop needing the Mac while it waits (another run took the screenshots it wanted): SA_LOCK_WAIT_HOOK names a
# function called after every poll, and when it succeeds mac_lock leaves the queue and returns 3. SA_LOCK_POLL sets the poll
# interval (default 20 s). A run that holds the Mac for long gives others a turn with mac_unlock and a new mac_lock, which
# queues it again behind everyone waiting.
# SA_LOCK_NAME (default studium-autopilot) renames lock and queue; only for testing this file.

# `ssh mac` with timeouts, or this machine on a CI runner.
. "$(dirname "${BASH_SOURCE[0]}")/mac-env.sh"
. "$(dirname "${BASH_SOURCE[0]}")/safe-name.sh"
# It goes into the command that runs on the Mac and into the lock's path there.
sa_safe_name SA_LOCK_NAME "${SA_LOCK_NAME:-studium-autopilot}"

_mac_lock_remote() { # $1: poll | heartbeat | release
  ssh -q mac "T='$SA_TICKET' NAME='${SA_LOCK_NAME:-studium-autopilot}' ACTION='$1' bash -s" <<'REMOTE'
set -u
q=~/Developer/.$NAME.queue lock=~/Developer/.$NAME.lock
case "$ACTION" in
  heartbeat)
    # Only while it still owns the lock: a holder whose lock was broken must not put itself back at the head.
    [ "$(cat "$lock/owner" 2>/dev/null)" = "$T" ] && touch "$q/$T"
    exit 0 ;;
  release)
    [ "$(cat "$lock/owner" 2>/dev/null)" = "$T" ] && rm -f "$lock/owner" && rmdir "$lock"
    rm -f "$q/$T"
    exit 0 ;;
esac
mkdir -p "$q"
touch "$q/$T"
owner=$(cat "$lock/owner" 2>/dev/null || true)
find "$q" -type f -mmin +3 ! -name "${owner:-.}" -delete
if [ -n "$owner" ] && [ -z "$(find "$q" -type f -name "$owner" -mmin -10)" ]; then
  rm -f "$q/$owner" "$lock/owner"
  rmdir "$lock" 2>/dev/null && echo "broke the lock of $owner (no heartbeat for 10 min)" >&2
elif [ -d "$lock" ] && [ -z "$owner" ] && [ -n "$(find "$lock" -maxdepth 0 -mmin +60)" ]; then
  # A lock without owner is from the older version of this file, which had no heartbeat; its runs never took an hour.
  rmdir "$lock" 2>/dev/null && echo "broke an ownerless lock older than 60 min" >&2
fi
ahead=$(ls "$q" | LC_ALL=C sort | awk -v t="$T" '$0 == t { print NR - 1; exit }')
[ "$ahead" = 0 ] || { echo "$ahead"; exit 3; }
{ ! pgrep -x xcodebuild > /dev/null && mkdir "$lock" 2>/dev/null; } || { echo 0; exit 3; }
echo "$T" > "$lock/owner"
REMOTE
}

mac_unlock() {
  [ -z "${SA_HEARTBEAT:-}" ] || kill "$SA_HEARTBEAT" 2> /dev/null || true
  SA_HEARTBEAT=""
  [ -z "${SA_TICKET:-}" ] || _mac_lock_remote release < /dev/null > /dev/null 2>&1 || true
  SA_TICKET=""
}

mac_lock() {
  [ "${SA_LOCK_HELD:-}" = 1 ] && return 0
  SA_TICKET=$(date +%s)-$(basename "$0" .sh | tr -cd 'A-Za-z0-9-')-$$-$RANDOM
  trap mac_unlock EXIT
  local start now head_since="" said="" out rc
  start=$(date +%s)
  while :; do
    out=$(_mac_lock_remote poll) && break
    rc=$?
    now=$(date +%s)
    if [ $rc -ne 3 ]; then
      out="?"
      [ "$said" = "$out" ] || echo "Mac not reachable (exit $rc); trying again every ${SA_LOCK_POLL:-20} s" >&2
    elif [ "$out" = 0 ]; then
      head_since=${head_since:-$now}
      [ "$said" = "$out" ] || echo "Mac busy: next in line" >&2
    else
      head_since=""
      [ "$said" = "$out" ] || echo "Mac busy: $out run(s) ahead in mac:~/Developer/.${SA_LOCK_NAME:-studium-autopilot}.queue" >&2
    fi
    said=$out
    if { [ -n "$head_since" ] && [ $(( now - head_since )) -ge 1800 ]; } || [ $(( now - start )) -ge 10800 ]; then
      echo "Mac busy for too long (30 min next in line or 3 h in all); giving up" >&2
      exit 1
    fi
    if [ -n "${SA_LOCK_WAIT_HOOK:-}" ] && "$SA_LOCK_WAIT_HOOK"; then
      mac_unlock
      return 3
    fi
    sleep "${SA_LOCK_POLL:-20}"
  done
  # $$ is this script even inside the subshell: the loop ends when the script is gone, also when it was killed without its trap.
  ( exec < /dev/null > /dev/null 2>&1; while sleep 60 && kill -0 $$; do _mac_lock_remote heartbeat || true; done ) &
  SA_HEARTBEAT=$!
}
