#!/usr/bin/env bash
# Sourced by scripts that put a name into a command line or a path on another machine (oracle, the Mac): a run name, a lock
# name, a runtime, an update id. Such a name holds only letters, digits, '.', '-' and '_' and is never a path step of its own
# (`.`, `..`); anything else could run a command over SSH or reach outside the folder it names a place in.
#
#   sa_safe_name <what> <value>    returns when <value> is such a name; else says so, naming <what>, and exits 2

sa_safe_name() {
  # A pattern, not a regex: some bash builds let a regex's `$` match before a line break, which took "a<newline>b".
  if [ -z "$2" ] || [[ $2 == *[!A-Za-z0-9._-]* ]] || [ "$2" = . ] || [ "$2" = .. ]; then
    echo "$1 may hold only letters, digits, '.', '-' and '_' (and is not . or ..): $2" >&2
    exit 2
  fi
}
