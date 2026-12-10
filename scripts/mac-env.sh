#!/usr/bin/env bash
# Sourced by the Mac scripts (through scripts/mac-lock.sh): where their two sides run.
#
# The PC side (the plan, the fingerprint, the JS bundle, the shot cache) runs where the script was started. The Mac side (Xcode,
# simulators, the shared stores under ~/Developer) runs "on the Mac", which the scripts reach as `ssh mac "<cmd>"` and
# `scp mac:<path> <file>`. Unset, that is Sara's Mac over SSH and the PC's caches under %LOCALAPPDATA%. Three settings change it:
# - SA_MAC=local: the Mac is this machine, a GitHub macOS runner (.github/workflows/sim-shots.yml). `ssh mac "<cmd>"` runs <cmd>
#   with the Mac side's bash in the home folder (SSH on the Mac hands it to the login shell, zsh), its input on a pipe as SSH
#   gives it, and `scp` copies with mac:<path> read as a path in the home folder.
# - SA_MAC_PATH: with SA_MAC=local, the PATH the Mac side gets (default: the caller's). The runner gives the PC side GNU tools
#   and bash 5, as Git Bash has, and the Mac side macOS's own (BSD cp -c, stat -f, bash 3.2), as the two machines have.
# - SA_PC_CACHE: the PC side's caches (fingerprints, JS bundles, shots, run folders); default %LOCALAPPDATA%\studium-autopilot.

if [ "${SA_MAC:-}" = local ]; then
  ssh() { # [-q] [-o <option>] mac <command>
    while [ "${1:-}" != mac ]; do
      case "${1:-}" in
        -o) shift 2 || shift ;;
        -?*) shift ;;
        *) echo "ssh: with SA_MAC=local the only host is mac, not '${1:-}'" >&2; return 255 ;;
      esac
    done
    shift
    # SSH hands <command> its input on a pipe, never the caller's file, and so does this, through cat. Bash 3.2 reading its
    # script from a file (`bash -s < mac-shoot-unit.sh`) goes on at a wrong place once a background subshell with its own
    # `< /dev/null` has started (the unit's burner loop): the subshell rewinds the file offset it shares with bash to where bash
    # had parsed up to, and bash rewinds it again before its next process. Over a pipe bash reads byte by byte and never seeks.
    # A terminal stays the command's own, since cat would take the next line typed after the call. The call ends with <command>
    # as an SSH session does: cat isn't waited for, and stops at the end of its input or at its next write.
    if [ -t 0 ]; then
      (cd ~ && PATH=${SA_MAC_PATH:-$PATH} exec bash -c "$*")
    else
      (cd ~ && PATH=${SA_MAC_PATH:-$PATH} exec bash -c "$*") < <(exec cat 2> /dev/null)
    fi
  }
  scp() { # [-q] <from> <to>; either may be mac:<path>
    local a args=()
    for a in "$@"; do
      case "$a" in
        -?*) ;;
        mac:/*) args+=("${a#mac:}") ;;
        mac:*) args+=("$HOME/${a#mac:}") ;;
        *) args+=("$a") ;;
      esac
    done
    cp "${args[@]}"
  }
  export -f scp
else
  # The Mac sleeps or leaves with its owner; without a timeout an SSH to it then hangs for good instead of failing. Exported, so
  # the scripts these call (mac-sync.sh) get it too.
  ssh() { command ssh -o ConnectTimeout=20 -o ServerAliveInterval=15 -o ServerAliveCountMax=4 "$@"; }
fi
export -f ssh

# Fails, as `$(cygpath …)` in the callers did, when there is no %LOCALAPPDATA% to convert: never a cache under Git's own folder.
sa_pc_cache() {
  local d
  if [ -n "${SA_PC_CACHE:-}" ]; then printf '%s' "$SA_PC_CACHE"; return; fi
  d=$(cygpath -u "$LOCALAPPDATA") || return
  printf '%s/studium-autopilot' "$d"
}
