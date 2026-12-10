#!/usr/bin/env bash
# Takes phase 3 of the connector back (docs/connector.md › Deploying › Rollback and the address): detaches the custom domain
# mcp.studium-autopilot.de (`cf-detach.mjs`), then deletes the Worker (its secrets go with it) and the D1 database, each only if
# it is there and stopping at the first that fails, and puts the placeholder id back into wrangler.toml. A rerun is harmless.
# Runs from Git Bash on the PC with the repo's wrangler, logged in to Philip's account by OAuth, as deploy-phase3.sh does.
#
#   apps/connector/scripts/rollback-phase3.sh          prints what it would do; its dry run
#   apps/connector/scripts/rollback-phase3.sh --yes    does it
#   (`deploy-phase3.sh rollback [--yes]` runs this script.) --dry-run --yes stops before anything: --dry-run promises that
#   nothing reaches Cloudflare.
self=$(cd "$(dirname "$0")" && pwd)/$(basename "$0") # before phase3-common.sh moves into the connector, for the usage text
source "$(dirname "$self")/phase3-common.sh"

dry= yes=
while [ $# -gt 0 ]; do
  case "$1" in
  --dry-run) dry=1 ;;
  --yes) yes=1 ;;
  *) awk 'NR > 1 && !/^#/ { exit } NR > 1' "$self"; exit 2 ;;
  esac
  shift
done

# This script deletes for real and has no dry run but the one without --yes: asked for both, do neither.
[ -z "$dry" ] || [ -z "$yes" ] || die "rollback --dry-run --yes: --dry-run promises that nothing reaches Cloudflare, --yes deletes; nothing was done. rollback without --yes prints what it would do"
# The way back a stopped deploy kept (way-back.sh) goes with the Worker. A path that can't be removed is found before anything
# is deleted: found after the Worker, it would stop this with D1 left behind, and every rerun the same way.
[ -n "${LOCALAPPDATA:-}" ] || die "LOCALAPPDATA isn't set (Git Bash on the PC sets it), so the way back a stopped deploy kept can't be found: nothing was deleted"
way_back_file=$(cygpath -u "$LOCALAPPDATA")/studium-autopilot/connector-rollback-to
[ ! -d "$way_back_file" ] || die "$way_back_file is a folder, not the way back a stopped deploy kept, which this removes with the Worker: delete it, then run again; nothing was deleted"
preflight
make_tmp
trap on_exit EXIT
exit_on_signals

say "rollback: the custom domain $HOST, then the Worker $WORKER (with its secrets) and the D1 database $DATABASE"
if [ -z "$yes" ]; then
  say "  would run: cf-detach.mjs $HOST $WORKER; wrangler delete --env=\"\" (and remove the way back a stopped deploy kept,"
  say "  %LOCALAPPDATA%/studium-autopilot/connector-rollback-to); wrangler d1 delete $DATABASE -y; database_id back to"
  say "  the placeholder; each only if it is there, in this order, stopping at the first that fails. Run again with --yes to do"
  say "  it. ~/.studium-autopilot/connector-invite stays; delete it by hand if the invite is done with."
  exit 0
fi
# The domain first: `wrangler delete` leaves it, and a domain left behind a deleted Worker can keep a DNS record that neither the
# dashboard nor the API removes. If it can't be detached, nothing is deleted.
detached=$(node scripts/cf-detach.mjs "$HOST" "$WORKER" 2> "$tmp/detach.err") || {
  sed 's/^/  /' "$tmp/detach.err" >&2
  die "could not detach $HOST from the Worker, so nothing was deleted: detach it in the dashboard (Workers & Pages › the Worker › Settings › Domains & Routes), then run again"
}
if [ "$(printf '%s' "$detached" | jq_ "j.detached")" = 0 ]; then
  say "  $HOST was not the Worker's custom domain: nothing to detach"
else
  say "  detached $HOST from the Worker"
fi
if wrangler delete --env="" > "$tmp/delete.log" 2>&1; then
  say "  deleted the Worker"
elif grep -q "code: 10007" "$tmp/delete.log"; then
  say "  the Worker was not there (10007): nothing to delete"
else
  cat "$tmp/delete.log"; die "wrangler delete failed"
fi
# The way back went with the Worker. Checked above; should it fail all the same, D1 still goes (the next deploy finds no Worker
# and replaces the file).
rm -f "$way_back_file" 2> /dev/null || say "  could not remove $way_back_file: delete it by hand"
id=$(d1_listed)
current=$(toml_id)
if [ -z "$id" ]; then
  say "  the database was not there: nothing to delete"
else
  # `d1 delete` deletes the id wrangler.toml names when it has one, so that must be this one.
  if [ "$current" = "$PLACEHOLDER" ]; then
    write_id "$PLACEHOLDER" "$id"
  elif [ "$current" != "$id" ]; then
    die "wrangler.toml names database $current, Cloudflare has $DATABASE as $id: check which one is meant"
  fi
  if wrangler d1 delete "$DATABASE" -y > "$tmp/d1-delete.log" 2>&1; then
    say "  deleted the database $id"
  elif grep -qiE "code: 7404|not found|couldn't find" "$tmp/d1-delete.log"; then
    say "  the database $id was gone by the time it was deleted"
  else
    cat "$tmp/d1-delete.log"; die "wrangler d1 delete failed"
  fi
  [ -z "$(d1_listed)" ] || die "d1 list still shows $DATABASE"
fi
[ "$(toml_id)" = "$PLACEHOLDER" ] || write_id "$(toml_id)" "$PLACEHOLDER"
if domains=$(cf_read domain "$HOST" 2> "$tmp/domain.err"); then
  [ "$domains" = "[]" ] || say "  $HOST is still a custom domain ($domains): another Worker's, or attached again since the detach; check the dashboard (Workers & Pages › that Worker › Domains)"
else
  say "  could not read the custom domains ($(head -n 1 "$tmp/domain.err")): check $HOST in the dashboard"
fi
say "done: wrangler.toml has the placeholder id (commit it if a deploy had committed the real one). The certificate Cloudflare"
say "issued for $HOST stays in SSL/TLS › Edge Certificates (Cloudflare doesn't delete it with the domain); it costs nothing."
