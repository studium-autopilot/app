# Sourced by deploy-phase3.sh and rollback-phase3.sh (docs/connector.md › Deploying): the names, wrangler and the helpers both
# use. Sourcing it sets `connector` and `repo`, moves into the connector and defines; nothing asks Cloudflare until a script calls
# `preflight`.
set -euo pipefail
set +x
umask 077
connector=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
repo=$(cd "$connector/../.." && pwd)
cd "$connector"
DATABASE=studium-autopilot-connector
WORKER=studium-autopilot-connector
ZONE=studium-autopilot.de
HOST=mcp.studium-autopilot.de
PLACEHOLDER=00000000-0000-4000-8000-000000000000
# Wrangler would use an API token over the OAuth login; the Pages token of scripts/update-pages.sh can't deploy a Worker. Every
# call names its env (`--env=""`, the top level), which CLOUDFLARE_ENV would otherwise choose.
unset CLOUDFLARE_API_TOKEN CLOUDFLARE_API_KEY CLOUDFLARE_EMAIL CLOUDFLARE_ENV
export WRANGLER_SEND_METRICS=false
# The run's own stdout and stderr, kept as 8 and 9 for the exit trap: a signal that comes while a call of a function writes to
# its log (`wrangler deploy > "$out/deploy.log" 2>&1`, `secret put` into the temp folder) runs the trap inside that call's
# redirection, which would put the stop's note into the log, or delete it with the temp folder. One closed at the start is kept
# as /dev/null, never a stop (`{ exec 9>&2; } 2> /dev/null` would keep /dev/null too: the group's own redirection comes first).
{ exec 8>&1; } 2> /dev/null || exec 8> /dev/null
exec 9>&2 || exec 9> /dev/null

# wrangler (and deploy-phase3.sh's vitest) get neither: a `wrangler tail` that outlives a killed run would keep a `| tee` open.
# That covers the node they start. A call in the background (`wrangler tail … &`) runs in a subshell of its own, which keeps
# every fd of the run, so such a call closes them too: `wrangler … 8>&- 9>&- &`.
wrangler() {
  local bin
  bin=$(node -p "require.resolve('wrangler/bin/wrangler.js', { paths: [process.argv[1]] })" "$connector")
  node "$bin" "$@" 8>&- 9>&-
}
cf_read() { node scripts/cf-read.mjs "$@"; }
say() { printf '%s\n' "$*"; }
# A script's `stop_note` follows every stop once it is set: deploy-phase3.sh's way back (way-back.sh). `die` prints it; an exit
# without `die` (a signal, a command failing under `set -e`) gets it from the exit trap (`on_exit`). stderr may be gone by the
# stop (Ctrl-C under `| tee`, which kills tee too; a closed terminal; a full disk): a write that fails must neither kill bash
# (SIGPIPE) nor end the trap (`set -e`), or the temp folder with the secrets stays and the exit status is lost.
die() { trap '' PIPE; noted=1; { say "STOPPED: $*"; [ -z "${stop_note:-}" ] || say "  $stop_note"; } >&2 || true; exit 1; }
note_on_exit() { # the exit status
  [ "$1" != 0 ] && [ -z "${noted:-}" ] && [ -n "${stop_note:-}" ] || return 0
  say "STOPPED: ${signal:-a command failed} (exit $1)" >&2
  say "  $stop_note" >&2
}
# The exit trap (`trap 'on_exit <cleanup>' EXIT`): the run's own stdout and stderr back, then the stop's note, the script's own
# cleanup (its arguments, a command) and the temp folder, each whether or not stderr can still be written, ending with the exit
# status the trap was given. A second Ctrl-C, TERM or HUP while it cleans up is ignored: its trap's `exit 130` would end this
# one there, leaving the temp folder with the secrets and the run's children.
on_exit() {
  local code=$?
  trap '' PIPE INT TERM HUP; set +e
  exec 1>&8 2>&9
  note_on_exit "$code"
  "$@"
  remove_tmp
  exit "$code"
}
# Interrupted, terminated or hung up, still clean up (bash runs the EXIT trap only on an exit it makes), naming the signal.
exit_on_signals() { local s; for s in INT TERM HUP; do trap "signal=SIG$s; exit 130" "$s"; done; }
# The first JSON value in wrangler's output, then the expression $1 on it as `j` (wrangler may print a banner first).
jq_() { node -e 'let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
  const at = s.search(/^[[{]/m); const j = at < 0 ? null : JSON.parse(s.slice(at)); const v = eval(process.argv[1]);
  process.stdout.write(v === undefined || v === null ? "" : typeof v === "string" ? v : JSON.stringify(v)); })' "$1"; }
# The id in wrangler.toml's top-level [[d1_databases]] block of binding $1: DB (the default) the connector's, RELAY the sync
# relay's, whose database is made only when the relay goes live (docs/relay.md › Going live).
toml_id() {
  awk -v b="${1:-DB}" '{ sub(/\r$/, "") } /^\[/ { top = ($0 == "[[d1_databases]]"); bound = 0 }
    top && $0 == "binding = \"" b "\"" { bound = 1 } top && bound && /^database_id = "/ { gsub(/^database_id = "|"$/, ""); print }' wrangler.toml
}
# stdin with the connector's database id ($1 to $2) in its [[d1_databases]] block (binding DB), as step 1 and rollback write it.
with_id() {
  awk -v from="$1" -v to="$2" '{ line = $0; sub(/\r$/, "", line) } /^\[/ { top = (line == "[[d1_databases]]"); db = 0 }
    top && line == "binding = \"DB\"" { db = 1 } top && db && line == "database_id = \"" from "\"" { sub(/"[^"]*"/, "\"" to "\"") } { print }'
}
write_id() { with_id "$1" "$2" < wrangler.toml > wrangler.toml.new && mv -f wrangler.toml.new wrangler.toml; }
# Stops while deploying wrangler.toml's top level would have wrangler provision a Cloudflare resource, as it would while the sync
# relay is named there before its D1 and bucket exist (docs/relay.md › Going live), and while the deploy would read another config
# than wrangler.toml: wrangler's own reading as the deploy finds it, judged by resourceRules.ts.
relay_guard() {
  local code=0
  node "$connector/scripts/resource-guard.mjs" >&2 || code=$?
  case $code in
    0) ;;
    1) die "wrangler.toml's top level would have the deploy provision a Cloudflare resource or bind the wrong one (above): each line names its fix; the sync relay's steps are in docs/relay.md › Going live" ;;
    3) die "the deploy would read another config than wrangler.toml (above), which nothing here checks: remove it" ;;
    *) die "wrangler can't read the config (above): fix it, the deploy reads it the same way" ;;
  esac
}
d1_listed() { wrangler d1 list --json | jq_ "(j.find((d) => d.name === '$DATABASE') || {}).uuid"; }

# Before anything is asked of Cloudflare: the repo's wrangler, and wrangler.toml routing the custom domain.
preflight() {
  [ "$(wrangler --version 2>/dev/null | tail -n 1)" = 4.157.0 ] || die "expected the repo's wrangler 4.157.0 (pnpm install --frozen-lockfile)"
  grep -qxF "routes = [{ pattern = \"$HOST\", custom_domain = true }]" wrangler.toml || die "wrangler.toml doesn't route $HOST as the custom domain"
}

# The private temp folder of a run (`tmp`), and what removes it with wrangler's build folder, which lint and the next local run
# want gone. A script's exit trap (`on_exit`) calls `remove_tmp` last.
make_tmp() { tmp=$(mktemp -d); chmod 700 "$tmp"; }
remove_tmp() {
  for _ in 1 2 3 4 5; do rm -rf "$tmp" 2> /dev/null && break; sleep 1; done
  rm -rf "$connector/.wrangler" "$connector/wrangler.toml.new" 2> /dev/null || true
}
