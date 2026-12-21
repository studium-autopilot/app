#!/usr/bin/env bash
# Phase 3 of the connector (docs/connector.md › Deploying): the production Worker on the custom domain mcp.studium-autopilot.de
# with D1 in the EU, its two secrets, the end-to-end run against the live URL, the checks that only demo data is served, and
# D1's measurements. Runs from Git Bash on the PC with the repo's wrangler, logged in to Philip's account by OAuth (`wrangler
# whoami`). Idempotent: each step looks first and does only what is missing, so a run that stopped can run again. A real run can
# take over half an hour (waiting for the zone, the certificate and D1's analytics): an agent runs it in the background.
#
#   apps/connector/scripts/deploy-phase3.sh [--out <dir>] [--rotate-invite] [--rotate-pepper] [--zone-wait <min>] [--address-wait <min>]
#   apps/connector/scripts/deploy-phase3.sh --dry-run [--out <dir>] [--port <n>]   the same steps against the production Worker
#                                                    on `wrangler dev` (local D1, secrets from a private file); nothing reaches Cloudflare
#   apps/connector/scripts/deploy-phase3.sh rollback [--yes]   runs rollback-phase3.sh [--yes], which says what it does; without
#                                                    --yes it only prints that; --dry-run --yes stops before anything
# The names, wrangler and the helpers both scripts use are in phase3-common.sh.
#
# 0 The zone studium-autopilot.de is active (waits up to --zone-wait, 30 minutes), mcp.studium-autopilot.de is no other
#   Worker's custom domain, and the account has its workers.dev subdomain (step 3 needs it). Read with `cf-read.mjs` (GET
#   only): wrangler has no command for it. Nothing is written before these hold.
# 1 D1 `studium-autopilot-connector` with --jurisdiction eu, made when missing; its id goes into wrangler.toml (commit that).
# 2 The migrations (`d1 migrations apply`, which applies only the new ones).
# 3 `wrangler deploy` to the custom domain (no workers.dev, no preview URLs); Cloudflare adds its DNS record and certificate.
#   First it reads the Worker's active version (`wrangler deployments status`, read-only): every stop after that names
#   `cd apps/connector && npx wrangler rollback <that id>` (from the repo root) as the way back, and what it does past a secret
#   step 4 put, and says that `deploy-phase3.sh rollback` is not it. The first run keeps the
#   id in %LOCALAPPDATA%/studium-autopilot/connector-rollback-to before it deploys (way-back.sh); a rerun finds that run's deploy
#   active and names the kept id in every stop, its first included. A run that reaches done removes the file, and so does a stop
#   in step 7 after which the deployed version stays.
#   Cron Triggers need the account's workers.dev subdomain even with workers_dev = false: without one Cloudflare refuses them
#   (code 10063) after uploading the Worker and attaching the domain, so step 0 checks it. The subdomain is made once by hand
#   (docs/connector.md › Deploying). Afterwards this Worker's own workers.dev and preview routes are read, and the custom
#   domain's own preview URLs: all must be off.
# 4 PEPPER and INVITE, 32 bytes each from Node's CSPRNG, made apart, set with `wrangler secret put` through stdin, only when
#   missing (or with --rotate-*). INVITE is also kept in ~/.studium-autopilot/connector-invite, readable by this Windows user
#   only, for the e2e and the demo link; a lost copy can't be read back from Cloudflare, so the script stops and asks for
#   --rotate-invite (links already made keep working). PEPPER is kept nowhere: a new one only ends sign-ins in flight.
# 5 Waits until https://mcp.studium-autopilot.de answers as a version serving HTTPS only three times in a row, over a valid
#   certificate (up to --address-wait, 20 minutes; a stop at once when it refuses itself as plain HTTP, which only a rollback
#   ends), checks that it serves only HTTPS there (`https-check.mjs`: plain HTTP on 80 and 8080, HTTPS on 8443 and to the host with a trailing dot
#   redirected or refused, HSTS on HTTPS; in a dry run on four more local Workers handed those addresses), then the e2e (pair,
#   revoke, production) against it with E2E_INVITE, while `wrangler tail` (the dev log in a dry
#   run) is searched for alert lines: there must be none, `invite_unset` above all. If the run stops after the e2e linked, the
#   exit trap deletes that link with its credential (`DELETE /v1/link`).
# 6 Demo only: nothing of the e2e's links is left in D1, neither this run's nor one an earlier run left when it was killed (the
#   ids in the ledger the script hands the e2e, which appends each as soon as the link exists), and the run made no other link.
#   Links there before the e2e (Philip's demo link) are counted and never touched. The e2e has read back the demo student, the
#   demo token got 401, and `mensa` answered the Studierendenwerk's meals or `not_available`, none of them the demo's. Its
#   `upstream_unavailable` (the feed didn't answer the Worker) is reported after the e2e and never stops a run: the feed is
#   another site's, so its outage says nothing about this version, and a stop there would skip steps 6 and 7 and name a
#   rollback to a version that had no feed at all.
# 7 `health.mjs` (the alert conditions; no more links than before the e2e) and `d1-measure.mjs` (size_after, within a few pages
#   of `d1 info`'s size, and space given back, which stop a run; writes per statement against Miniflare's, which are advisory
#   and never stop it, D226).
#
# Secrets never reach a command line, a log or the terminal. Values live in shell variables and in files of a private temp folder
# (removed on exit); they reach wrangler on stdin, the dry run's Worker through `wrangler dev --env-file`, and the e2e through its
# environment. The e2e prints no code or token. The output is the URL, counts and names; logs go to --out
# (default %LOCALAPPDATA%/studium-autopilot/connector-deploy/<time>). A run killed outright (SIGKILL, a tool's timeout) runs no
# exit trap: docs/connector.md › Deploying says how to clean up after one.
self=$(cd "$(dirname "$0")" && pwd)/$(basename "$0") # before phase3-common.sh moves into the connector, for the usage text
source "$(dirname "$self")/phase3-common.sh"
source "$(dirname "$self")/way-back.sh"

mode=deploy dry= yes= rotate_invite= rotate_pepper= out= port=8797 zone_wait=30 address_wait=20
while [ $# -gt 0 ]; do
  case "$1" in
  rollback) mode=rollback ;;
  --dry-run) dry=1 ;;
  --yes) yes=1 ;;
  --rotate-invite) rotate_invite=1 ;;
  --rotate-pepper) rotate_pepper=1 ;;
  --out) out=$2; shift ;;
  --port) port=$2; shift ;;
  --zone-wait) zone_wait=$2; shift ;;
  --address-wait) address_wait=$2; shift ;;
  *) awk 'NR > 1 && !/^#/ { exit } NR > 1' "$self"; exit 2 ;;
  esac
  shift
done
# Rollback is its own script, with the two options it reads; it never read the others.
[ "$mode" != rollback ] || exec bash "$connector/scripts/rollback-phase3.sh" ${dry:+--dry-run} ${yes:+--yes}

vitest() {
  local bin
  bin=$(node -p "require.resolve('vitest/vitest.mjs', { paths: [process.argv[1]] })" "$repo")
  node "$bin" "$@" 8>&- 9>&-
}
would() { say "  dry run, would run: $*"; }
random32() { node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("base64url"))'; }
# Only this Windows user may read or change $1 (as ~/.studium-autopilot/code-signing).
private_file() { chmod 600 "$1"; icacls "$(cygpath -w "$1")" /inheritance:r /grant:r "${USERNAME}:F" > /dev/null; }

started=$(date +%Y-%m-%dT%H%M%S)
# The run's local state outside the repo: its logs, the e2e's ledger (below) and the way back a stopped run kept (way-back.sh).
state=$(cygpath -u "$LOCALAPPDATA")/studium-autopilot
way_back_file=$state/connector-rollback-to
[ -n "$dry" ] || way_back_load
preflight
make_tmp
[ -z "$dry" ] || way_back_file=$tmp/connector-rollback-to
pids=() url=
# The e2e's link, if a step failed after `pair` made it: deleted with its credential, so D1 keeps nothing of the run.
drop_e2e_link() {
  [ -s "$tmp/e2e-state.json" ] && [ -n "$url" ] || return 0
  node -e 'const [url, file] = process.argv.slice(1); const { credential } = JSON.parse(require("fs").readFileSync(file, "utf8"));
    fetch(`${url}/v1/link`, { method: "DELETE", headers: { authorization: `Bearer ${credential}` } }).then((r) => console.log(r.status), (e) => console.log(e.cause?.code ?? e.message));' "$url" "$tmp/e2e-state.json" > "$tmp/drop.txt" 2>&1 || true
  case "$(cat "$tmp/drop.txt")" in
  204) say "  cleanup: deleted the link the e2e made (DELETE /v1/link: 204)" ;;
  404) say "  cleanup: the e2e's link was already gone (404)" ;;
  *) say "  cleanup: could not delete the link the e2e made ($(head -c 80 "$tmp/drop.txt")): the next run's step 6 names the remedy" ;;
  esac
}
# The exit trap's own part: `on_exit` (phase3-common.sh) prints the stop's note before it and removes the temp folder after it.
cleanup() {
  drop_e2e_link
  for pid in "${pids[@]}"; do
    # The tree of our own process only: wrangler's workerd children too, nobody else's.
    [ -r "/proc/$pid/winpid" ] && taskkill //T //F //PID "$(cat "/proc/$pid/winpid")" > /dev/null 2>&1 || kill "$pid" 2> /dev/null || true
  done
}
trap 'on_exit cleanup' EXIT
exit_on_signals

out=${out:-$state/connector-deploy/$started${dry:+-dry-run}}
mkdir -p "$out"
# The e2e's links, one line each (`<id> <time>`), appended by the e2e as soon as each exists (E2E_LEDGER): the only record step
# 6 trusts. One file for every run whatever its --out, so a killed run's link is found after its logs are gone; a link made by
# hand (Philip's demo link, `E2E_STEP=pair` without E2E_LEDGER) is never in it. A dry run's D1 dies with its temp folder, and so
# does its ledger, named as the real one is (`/c/…`, which only Git Bash's conversion makes a path Node finds; `/tmp/…` Node
# would find through the C:\tmp junction anyway), so the dry run proves that conversion too.
ledger=$state/connector-e2e-links.txt
if [ -n "$dry" ]; then drive=$(cygpath -m "$tmp"); drive=${drive,}; ledger=/${drive/:/}/e2e-links.txt; fi
say "${dry:+DRY RUN: }connector phase 3; logs in $out"
say "  temp folder (secrets while it runs, removed at the end): $tmp"
# Deploy a commit: no change to the connector, the packages or the lock, nothing untracked (an untracked migration would be
# applied to production), and wrangler.toml as committed or with only the D1 id step 1 writes.
dirty=$(git -C "$repo" status --porcelain --untracked-files=all -- apps/connector packages package.json pnpm-lock.yaml pnpm-workspace.yaml ':!apps/connector/wrangler.toml')
[ -z "$dirty" ] || die "uncommitted or untracked files ($(printf '%s\n' "$dirty" | head -n 5 | paste -sd ';')): deploy a commit"
others=$(git -C "$repo" ls-files --others -- apps/connector/migrations)
[ -z "$others" ] || die "files in migrations/ that git doesn't track (ignored ones too): $others"
if ! git -C "$repo" diff --quiet HEAD -- apps/connector/wrangler.toml; then
  committed=$(git -C "$repo" show HEAD:apps/connector/wrangler.toml | tr -d '\r')
  [ "$(tr -d '\r' < wrangler.toml)" = "$(printf '%s\n' "$committed" | with_id "$PLACEHOLDER" "$(toml_id)")" ] ||
    die "wrangler.toml differs from the commit beyond the D1 id this script writes: commit it or check it out"
fi
# Local state from before: the schema was edited in place while nothing was deployed. With it goes a build tool's redirect
# (.wrangler/deploy/config.json), which the deploy would read instead of wrangler.toml.
rm -rf .wrangler
# The deploy has wrangler provision nothing: the sync relay's D1 and bucket are made when it goes live, with Philip's OK, before
# wrangler.toml names them.
[ -n "$dry" ] || relay_guard
if [ -z "$dry" ]; then
  # whoami exits 0 logged in or not; its output names the account's address, so it is only searched, never shown.
  who=$(wrangler whoami 2>&1 || true)
  [[ "$who" == *"You are logged in"* ]] || die "wrangler is not logged in (wrangler login, docs/connector.md › Deploying)"
  who=
fi

say "0 the zone $ZONE and $HOST"
if [ -n "$dry" ]; then
  would "cf-read.mjs zone $ZONE (wait for active), cf-read.mjs domain $HOST (no other Worker's), cf-read.mjs subdomain (there)"
else
  deadline=$(($(date +%s) + zone_wait * 60))
  while :; do
    zone=$(cf_read zone "$ZONE") || die "could not read the zone $ZONE"
    status=$(printf '%s' "$zone" | jq_ "j.missing ? 'missing' : j.status")
    [ "$status" != missing ] || die "the account has no zone $ZONE"
    [ "$status" != active ] || break
    [ "$(date +%s)" -lt "$deadline" ] || die "the zone $ZONE is still '$status' after $zone_wait minutes: Cloudflare activates it once the registry has its nameservers ($(printf '%s' "$zone" | jq_ "j.name_servers.join(', ')")); run again later"
    say "  zone $status, waiting"
    sleep 60
  done
  say "  zone active ($(printf '%s' "$zone" | jq_ "j.plan"))"
  domains=$(cf_read domain "$HOST") || die "could not read the custom domains"
  other=$(printf '%s' "$domains" | jq_ "j.filter((d) => d.service !== '$WORKER').map((d) => d.service).join(' ')")
  # wrangler, run without a terminal, moves a custom domain from another Worker without asking.
  [ -z "$other" ] || die "$HOST is the custom domain of the Worker '$other': wrangler would move it without asking"
  # It also replaces a DNS record of that exact name without asking. The zone held none on 21.11.2026 (Porkbun's parking:
  # A on the apex, CNAMEs on www and *); the OAuth login can't read DNS records, so this is said, not checked, when refused.
  if [ "$(printf '%s' "$domains" | jq_ "j.length")" != 0 ]; then
    # A rerun: the domain is this Worker's, and the record named $HOST is the one Cloudflare made for it.
    say "  $HOST: already this Worker's custom domain"
  elif records=$(cf_read dns "$ZONE" "$HOST" 2> "$tmp/dns.err"); then
    [ "$records" = "[]" ] || die "$HOST has its own DNS records ($records): wrangler would replace them without asking; Philip decides"
    say "  $HOST: no DNS record of its own, no other Worker's"
  else
    say "  $HOST: no other Worker's; its DNS records are unreadable with this login ($(head -n 1 "$tmp/dns.err" | grep -oE 'HTTP [0-9]+' || echo refused))"
  fi
  # Step 3's Cron Triggers need it (header). Making one is Philip's: its name is public, <name>.workers.dev.
  sub=$(cf_read subdomain) || die "could not read the account's workers.dev subdomain"
  [ "$(printf '%s' "$sub" | jq_ "j.missing === true")" != true ] || die "the account has no workers.dev subdomain, and Cron Triggers need one even with workers_dev = false: Cloudflare refuses them (10063) only after uploading the Worker and attaching $HOST. Philip makes it once with a name he picks that says nothing personal (it is public, <name>.workers.dev): PUT /accounts/<account>/workers/subdomain with {\"subdomain\":\"<name>\"}. The dashboard's first visit to Workers & Pages makes one too, but the name it picks may come from the account: check it there and rename it if needed. Then run again (docs/connector.md › Deploying › workers.dev)"
  say "  the account has its workers.dev subdomain (for the Cron Triggers; this Worker stays off it)"
fi

say "1 D1 $DATABASE (EU)"
if [ -n "$dry" ]; then
  would "wrangler d1 create $DATABASE --jurisdiction eu (if missing), its id into wrangler.toml"
else
  id=$(d1_listed)
  if [ -z "$id" ]; then
    wrangler d1 create "$DATABASE" --jurisdiction eu > "$out/d1-create.log" 2>&1 || { cat "$out/d1-create.log"; die "d1 create failed"; }
    id=$(d1_listed)
    [ -n "$id" ] || die "created, but d1 list doesn't show $DATABASE"
    say "  created $id with --jurisdiction eu"
  elif [ "$(toml_id)" != "$id" ]; then
    # Made outside this script: only an EU database will do, and D1 can't move one.
    where=$(wrangler d1 info "$DATABASE" --json | jq_ "j.jurisdiction")
    [ "$where" = eu ] || die "$DATABASE ($id) exists but its jurisdiction is '${where:-not reported}': delete it or check the dashboard"
  fi
  current=$(toml_id)
  if [ "$current" = "$PLACEHOLDER" ]; then
    write_id "$PLACEHOLDER" "$id"
    say "  wrote $id into wrangler.toml: commit it (\"Connector: the D1 database's id\")"
  elif [ "$current" != "$id" ]; then
    die "wrangler.toml names database $current, Cloudflare has $id"
  fi
fi

say "2 migrations"
if [ -n "$dry" ]; then
  wrangler d1 migrations apply DB --local --env="" --persist-to "$tmp/state" > "$out/migrations.log" 2>&1
  would "wrangler d1 migrations apply DB --remote --env=\"\""
else
  wrangler d1 migrations apply DB --remote --env="" > "$out/migrations.log" 2>&1 || { cat "$out/migrations.log"; die "migrations failed"; }
fi
grep -E "✅|No migrations to apply" "$out/migrations.log" | sed 's/^/  /' || true

say "3 deploy"
wrangler deploy --dry-run --env="" --outdir "$tmp/bundle" > "$out/bundle.log" 2>&1 || { cat "$out/bundle.log"; die "the bundle doesn't build"; }
bundle=("$tmp"/bundle/*.js)
[ -e "${bundle[0]}" ] || die "the bundle has no *.js file ($(ls "$tmp/bundle" | tr '\n' ' ')): the demo-code check can't run"
if grep -lE "Bearer dev|createDemoTransport|demoAgentSnapshot" "${bundle[@]}" > /dev/null; then
  die "the production bundle holds demo code"
else
  found=$?
  [ "$found" = 1 ] || die "the demo-code check failed (grep exit $found)"
fi
say "  bundle $(grep -o 'Total Upload: .*' "$out/bundle.log"), ${#bundle[@]} file(s), no demo code"
if [ -n "$dry" ]; then
  would "wrangler deployments status --env=\"\" --json (the version active before the deploy, which every later stop names; kept for reruns in %LOCALAPPDATA%/studium-autopilot/connector-rollback-to until a run reaches done)"
  would "wrangler deploy --env=\"\" (to $HOST)"
  url=http://127.0.0.1:$port
else
  # Again, since the wait for the zone can take half an hour: a config dropped in meanwhile would be the one the deploy reads.
  relay_guard
  # The way back, read before the deploy (way-back.sh): a bare `wrangler rollback` takes the newest earlier deployment, which
  # after a `secret put` in step 4 is this run's own code, and a rerun finds an earlier run's deploy active.
  way_back_read
  wrangler deploy --env="" > "$out/deploy.log" 2>&1 || { tail -n 20 "$out/deploy.log"; die "deploy failed ($out/deploy.log)"; }
  grep -qF "$HOST (custom domain)" "$out/deploy.log" || { tail -n 20 "$out/deploy.log"; die "deployed, but wrangler names no custom domain $HOST"; }
  domains=$(cf_read domain "$HOST") || die "could not read the custom domains"
  [ "$(printf '%s' "$domains" | jq_ "j.filter((d) => d.service === '$WORKER').length")" = 1 ] || die "$HOST is not this Worker's custom domain: $domains"
  # The domain has preview URLs of its own (each version on its own hostname); the route doesn't ask for them, so they stay off.
  [ "$(printf '%s' "$domains" | jq_ "j.find((d) => d.service === '$WORKER').previews_enabled")" = false ] || die "$HOST serves preview URLs of the Worker's versions ($domains): more addresses beside it, old code included; turn them off for the domain (Workers & Pages › the Worker › Settings › Domains & Routes), then run again"
  # With the account's subdomain there, workers_dev = false and preview_urls = false are all that keep a second address off.
  dev=$(cf_read workers-dev "$WORKER") || die "could not read whether the Worker answers on workers.dev"
  [ "$dev" = '{"enabled":false,"previews_enabled":false}' ] || die "the Worker answers on workers.dev or preview URLs ($dev): a second address beside $HOST, up now and serving once PEPPER is set (on a rerun it is). Turn both off (Workers & Pages › the Worker › Settings › Domains & Routes: workers.dev and Preview URLs), then run again"
  say "  not on workers.dev, no preview URLs (the Worker's or the domain's)"
  url=https://$HOST
fi
say "  $url"

say "4 secrets"
invite_file=$HOME/.studium-autopilot/connector-invite
[ -z "$dry" ] || invite_file=$tmp/connector-invite
mkdir -p "$(dirname "$invite_file")"
if [ -n "$dry" ]; then
  have=""
else
  # `secret list` gives names, never values. A failure ends in a STOPPED line, wrangler's own words in the log.
  list=$(wrangler secret list --env="" --format json 2> "$out/secret-list.log") || die "could not list the Worker's secrets ($out/secret-list.log)"
  have=$(printf '%s' "$list" | jq_ "Array.isArray(j) ? j.map((s) => s.name).join(' ') : '?'")
  [ "$have" != '?' ] || die "wrangler secret list gave no list of secrets"
fi
put_secret() { # name, value on stdin
  if [ -n "$dry" ]; then
    printf '%s=%s\n' "$1" "$(cat)" >> "$tmp/secrets.env"
    would "wrangler secret put $1 --env=\"\" (value on stdin)"
  else
    wrangler secret put "$1" --env="" > "$tmp/secret.log" 2>&1 || { grep -v "^$" "$tmp/secret.log" | tail -n 5; die "secret put $1 failed"; }
    grep -q "Success" "$tmp/secret.log" || die "secret put $1: no success reported"
  fi
}
# Each put is named in every later stop (`way_back_secret`): a rollback goes past it.
if [ -n "$rotate_pepper" ] || [[ " $have " != *" PEPPER "* ]]; then
  # Not `printf … | put_secret`: a pipeline runs put_secret in a subshell, whose `die` the exit trap doesn't see, so a failed put
  # printed its stop twice. printf is a builtin (the value is on no command line) and `<(…)` a pipe, not a file.
  pepper=$(random32); put_secret PEPPER < <(printf '%s' "$pepper"); pepper=; way_back_secret PEPPER
  say "  PEPPER set (kept nowhere else)"
else
  say "  PEPPER already set"
fi
if [ -n "$rotate_invite" ] || { [ ! -s "$invite_file" ] && [[ " $have " != *" INVITE "* ]]; }; then
  # The copy changes only once Cloudflare has the new value: a failed put leaves both as they were.
  random32 > "$tmp/invite.new"
  put_secret INVITE < "$tmp/invite.new"; way_back_secret INVITE
  { : > "$invite_file.new" && private_file "$invite_file.new" && cat "$tmp/invite.new" > "$invite_file.new" && mv -f "$invite_file.new" "$invite_file"; } ||
    die "INVITE is set on Cloudflare, but its copy $invite_file couldn't be written: run again with --rotate-invite"
  say "  INVITE made, set and kept in $invite_file"
elif [ ! -s "$invite_file" ]; then
  die "INVITE is set on Cloudflare but $invite_file is gone, and a secret can't be read back: run with --rotate-invite"
elif [[ " $have " != *" INVITE "* ]]; then
  put_secret INVITE < "$invite_file"; way_back_secret INVITE
  say "  INVITE set from $invite_file"
else
  say "  INVITE already set; its copy is $invite_file"
fi
grep -qE '^[A-Za-z0-9_-]{43}$' "$invite_file" || die "$invite_file doesn't hold 32 bytes as base64url"

say "5 end to end"
where=(--remote); [ -z "$dry" ] || where=(--local --persist-to "$tmp/state")
# The first row D1 (production, or the dry run's local one) answers to the query $1, as JSON.
d1_row() { wrangler d1 execute DB --env="" "${where[@]}" --json --command "$1" | jq_ "j[0].results[0]"; }
# Links there before the e2e aren't its own (Philip's demo link): steps 6 and 7 count them and leave them be.
links_before=$(d1_row "SELECT COUNT(*) AS n FROM links" | jq_ "j.n") || die "could not count the links in D1"
[[ "$links_before" =~ ^[0-9]+$ ]] || die "could not count the links in D1 ($links_before)"
mkdir -p "$(dirname "$ledger")"
ledger_had=0
[ ! -e "$ledger" ] || ledger_had=$(wc -c < "$ledger")
say "  links in D1 before the e2e: $links_before; the e2e records its own in $ledger"
if [ -n "$dry" ]; then
  # With a route in wrangler.toml, `wrangler dev` hands the Worker the route's host as the request's; --local-upstream keeps the
  # local address, or the issuer would name the live domain and the e2e would follow it there.
  wrangler dev --local --env="" --env-file "$tmp/secrets.env" --persist-to "$tmp/state" --ip 127.0.0.1 --port "$port" --local-upstream "127.0.0.1:$port" --show-interactive-dev-session=false < /dev/null > "$tmp/worker.log" 2>&1 8>&- 9>&- &
  pids+=($!)
  wait_min=3
else
  wrangler tail "$WORKER" --env="" --format json < /dev/null > "$tmp/worker.log" 2> "$tmp/tail.err" 8>&- 9>&- &
  pids+=($!)
  wait_min=$address_wait
fi
# The address answers as a version that serves HTTPS only three times in a row (`address-wait.mjs`: its issuer, and over HTTPS
# its HSTS, which the version before sends too since 22.11.2026, so this doesn't tell the two apart), over a certificate Node's
# CA store accepts; the zone's parking already answers on $HOST with a valid one.
say "  waiting for $url to answer as a version that serves HTTPS only, 3 times in a row (DNS, certificate; up to $wait_min minutes)"
node scripts/address-wait.mjs "$url" "$wait_min" || case $? in
  3) die "$url refuses itself as plain HTTP, so no client gets in: only the version before ends it, and a rerun would deploy the same code again (docs/connector.md › HTTPS only)" ;;
  *) die "$url doesn't answer as a version that serves HTTPS only, 3 times in a row, after $wait_min minutes (PEPPER missing answers 503; a new certificate can take longer: run again)" ;;
esac
# Only HTTPS at the address: plain HTTP, Cloudflare's other ports and the host with a trailing dot redirected or refused, HSTS on
# HTTPS. The dry run starts the production Worker four more times, each handed an address as Cloudflare hands it those: http on
# 8080 (wrangler dev rewrites every answer header naming the host it hands the Worker, so with plain $HOST the redirect to
# https://$HOST would read as one to 127.0.0.1; port 80 takes the same path), https, https on 8443, https to "$HOST.".
if [ -n "$dry" ]; then
  views=("http $HOST:8080" "https $HOST" "https $HOST:8443" "https $HOST.") bases=()
  for n in 0 1 2 3; do
    read -r protocol upstream <<< "${views[$n]}"
    wrangler dev --local --env="" --env-file "$tmp/secrets.env" --persist-to "$tmp/https-$n" --ip 127.0.0.1 --port $((port + n + 1)) --local-protocol "$protocol" --local-upstream "$upstream" --show-interactive-dev-session=false < /dev/null > "$tmp/https-$n.log" 2>&1 8>&- 9>&- &
    pids+=($!) bases+=("$protocol://127.0.0.1:$((port + n + 1))")
  done
  checks=(--http "${bases[0]}" --canonical "${bases[1]}" --other-https "${bases[2]}" --other-https "${bases[3]}" --self-signed --wait 180)
else
  checks=(--canonical "https://$HOST" --http "http://$HOST" --http "http://$HOST:8080" --other-https "https://$HOST:8443" --other-https "https://$HOST.")
fi
node scripts/https-check.mjs "$HOST" "${checks[@]}" > "$out/https.json" || die "$HOST doesn't serve HTTPS only: $(jq_ "((j || {}).problems || ['no report']).join('; ')" < "$out/https.json") ($out/https.json; docs/connector.md › HTTPS only)"
say "  only HTTPS: $(jq_ "j.answers.length" < "$out/https.json") answers as they must be (plain HTTP, the other ports and $HOST. redirected or refused, HSTS $(jq_ "j.answers.find((a) => a.role === 'canonical').hsts" < "$out/https.json"))"
[ -n "$dry" ] || sleep 10 # the tail connects
for step in pair revoke production; do
  if E2E_BASE=$url E2E_INVITE=$(cat "$invite_file") E2E_STATE=$tmp/e2e-state.json E2E_LEDGER=$ledger E2E_STEP=$step vitest run --config e2e/vitest.config.ts --silent=false > "$out/e2e-$step.txt" 2>&1; then
    say "  $step: $(grep -oE 'Tests +[0-9]+ passed[^)]*\)' "$out/e2e-$step.txt" | tr -s ' ')"
    ! grep -q '^ADVISORY mensa' "$out/e2e-$step.txt" || say "  mensa: upstream_unavailable, the Studierendenwerk's feed didn't answer the Worker: not a stop; ask /open/mcp again later (docs/connector.md › Deploying › After the deploy)"
  else
    tail -n 30 "$out/e2e-$step.txt"; die "e2e $step failed ($out/e2e-$step.txt)"
  fi
done
# `revoke` deleted the link: nothing left for the exit trap to delete.
rm -f "$tmp/e2e-state.json"
sleep 5
alerts=$(node -e 'const s = require("fs").readFileSync(process.argv[1], "utf8"); const names = [...s.matchAll(/alert\\?":\\?"([a-z0-9_]+)/g)].map((m) => m[1]);
  process.stdout.write([...new Set(names)].join(" "))' "$tmp/worker.log")
say "  alert lines while it ran: ${alerts:-none}"
[ -z "$alerts" ] || die "the Worker logged alerts: $alerts"

say "6 demo only"
# The e2e's links: every id in the ledger, this run's and those of earlier runs killed before they deleted theirs. Only these
# are checked and only these are in the remedy.
recorded=$(tail -c +"$((ledger_had + 1))" "$ledger" 2> /dev/null || true)
grep -qE '^[A-Za-z0-9_-]{16,64}( |$)' <<< "$recorded" || die "the e2e recorded no link in $ledger: its links can't be told from others"
ids=$(tr -d '\r' < "$ledger" | sed -nE "s/^([A-Za-z0-9_-]{16,64})( .*)?$/'\1'/p" | sort -u | paste -sd, -)
left=$(d1_row "SELECT (SELECT group_concat(id, ' ') FROM links WHERE id IN ($ids)) AS e2e, (SELECT COUNT(*) FROM grants WHERE link_id IN ($ids)) AS grants, (SELECT COUNT(*) FROM pending WHERE link_id IN ($ids)) AS pending, (SELECT COUNT(*) FROM links) AS links") || die "could not read D1"
e2e=$(printf '%s' "$left" | jq_ "j.e2e") links_now=$(printf '%s' "$left" | jq_ "j.links")
say "  left of the e2e's links (this run's and earlier ones'): ${e2e:-none}; their grants: $(printf '%s' "$left" | jq_ "j.grants"), codes: $(printf '%s' "$left" | jq_ "j.pending")"
if [ -n "$e2e" ] || [ "$(printf '%s' "$left" | jq_ "j.grants + j.pending")" != 0 ]; then
  only=$(printf "'%s'," $e2e | sed 's/,$//')
  say "  These are e2e links a run couldn't delete (killed, or DELETE /v1/link failed; $ledger names them): demo data, reachable with a credential" >&2
  say "  in its temp folder if that is still there. Delete them and nothing else, then run again (docs/connector.md › Deploying):" >&2
  say "  wrangler d1 execute DB --remote --env= --command \"DELETE FROM pending WHERE link_id IN ($only); DELETE FROM grants WHERE link_id IN ($only); UPDATE totals SET links = links - (SELECT COUNT(*) FROM links WHERE id IN ($only)); DELETE FROM links WHERE id IN ($only)\"" >&2
  # A link's text pack is an R2 object of its own (`text/<id>`), which deleting the rows leaves behind.
  say "  and each one's text pack, if it stored one: $(printf 'wrangler r2 object delete studium-autopilot-texts/text/%s --remote --jurisdiction eu; ' $e2e)" >&2
  die "the e2e's links are left on the server: $e2e"
fi
[ "$links_now" -le "$links_before" ] || die "links in D1: $links_now, before the e2e: $links_before, and none of the new ones is the e2e's: someone made a link while it ran"
say "  links that aren't the e2e's: $links_now (before the e2e: $links_before)"

say "7 health and D1"
status=0 measured=0
# An earlier run's files in a reused --out aren't this run's: a report there would read as measured (below), and an old
# Miniflare count as this run's reference.
rm -f "$out/d1-measure.json" "$out/d1-insights.json" "$out/d1-writes-miniflare.json"
if [ -n "$dry" ]; then
  node scripts/health.mjs --local --persist-to "$tmp/state" --expect-links "$links_before" > "$out/health.json" || status=$?
  node scripts/d1-measure.mjs --local --persist-to "$tmp/state" --out "$out" || measured=$?
else
  node scripts/health.mjs --expect-links "$links_before" > "$out/health.json" || status=$?
  node scripts/d1-measure.mjs --out "$out" || measured=$?
fi
say "  health: $(jq_ "j.alerts.map((a) => a.name).join(' ') || 'no alert'" < "$out/health.json"); warnings: $(jq_ "j.warnings.map((w) => w.name).join(' ') || 'none'" < "$out/health.json")"
[ "$status" = 0 ] || die "health reported a problem ($out/health.json)"
# The write counts never stop a run (advisory, D226: D1's insights measure none); d1-measure printed them. After its stops 3 and
# 1 the deployed version stays (docs/connector.md › Deploying › If step 7 stops), so the way back's record goes; after 4 Philip
# decides. 3: nothing is wrong, but `d1 info` failed, gave no size, or hadn't caught up with the reclaim probe's rows after four
# asks, so size_after wasn't compared with D1's own, at rest or with those rows in.
case $measured in
0) ;;
3) way_back_kept; die "the Worker is live and passed, but d1 info failed, gave no size, or hadn't caught up with the reclaim probe's rows after four asks, so size_after wasn't compared with D1's own size, at rest or with those rows in: unmeasured, not wrong ($out/d1-measure.json's unmeasured says which; docs/connector.md › Deploying › If step 7 stops)" ;;
4) die "size_after missing: the Worker refuses every new link (size_unknown), so nobody can link; report it before anyone gets the invite ($out/d1-measure.json's problems; docs/connector.md › Deploying › If step 7 stops)" ;;
1) [ -s "$out/d1-measure.json" ] || die "d1-measure.mjs failed before it wrote its report ($out)"
  way_back_kept; die "D1's size or space measurement found a problem: size_after beyond d1 info's size by more than the tolerance, or the reclaim probe failed ($out/d1-measure.json's problems; docs/connector.md › Deploying › If step 7 stops)" ;;
*) die "d1-measure.mjs failed (exit $measured, $out)" ;;
esac
# This version stays: the next run's way back is what is active then.
way_back_done
say "${dry:+DRY RUN }done: $url${dry:+ (local)}"
