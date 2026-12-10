# Sourced by deploy-phase3.sh after phase3-common.sh (docs/connector.md › HTTPS only): the way back, the version that was active
# before the first deploy of a series of runs, which every stop names (`stop_note`). A rerun after a run that had deployed finds
# that run's code active, so the first run keeps what step 3 read in `way_back_file` (`<version id or none> <run> <commit>`,
# written once before its deploy, then the names of the secrets step 4 puts, ` PEPPER,INVITE`, never a value), every rerun
# names that, and the record goes once the deployed version stays: at done (`way_back_done`), at a stop after which it stays
# (`way_back_kept`), or by hand when Philip keeps it after another stop. rollback-phase3.sh removes it once the Worker is gone.
# The caller sets `way_back_file` and `started` (the run's time, as its logs' folder names it).

# The way back to version $1 (`none`: a Worker without one), read by this run, or by the run of $2 at commit $3, after which
# that run or a rerun put the secrets $4 (`PEPPER,INVITE`; empty when none). `way_back_line` is the record's first three fields.
way_back_note() {
  local secrets=${4:-}
  way_back_to=$1 way_back_by="this run's deploy" way_back_recorded= way_back_run=${2:-}
  way_back_earlier=${secrets//,/ } way_back_put=${secrets//,/ } way_back_mine=
  [ -z "${2:-}" ] || way_back_by="the deploy of the run of $2 (commit $3)" way_back_recorded=1
  way_back_say
}

# `stop_note`, made from the way back's state: the version, whose deploy it came before, whether a record keeps it, whether this
# run's version stays (`way_back_stays`, `way_back_kept`), the secrets put since (`way_back_put`: this run's, `way_back_mine`,
# and the record's, `way_back_earlier`). The command runs as printed from the repo root in Git Bash (this PC has no global
# wrangler). A record left behind a version that stays would make the next deploy, weeks later perhaps, name the version before
# it: older code than D1's migrations since. So every note says to delete it then.
way_back_say() {
  local rollback="\`cd apps/connector && npx wrangler rollback $way_back_to\` from the repo root"
  local not="Not \`deploy-phase3.sh rollback\`: that deletes the Worker and its D1 database."
  local stays="if the deployed version stays instead, delete $way_back_file, or the next deploy's stops"
  if [ -n "${way_back_stays:-}" ]; then
    local undo="no version was active before $way_back_by"
    [ "$way_back_to" = none ] || undo="should Philip undo it all the same, the version active before $way_back_by is $rollback"
    stop_note="The deployed version stays (docs/connector.md › Deploying › If step 7 stops): $way_back_stays, so the next deploy names it as the way back; $undo. $not"
  elif [ "$way_back_to" = none ]; then
    stop_note="No version was active before $way_back_by, so \`wrangler rollback\` has none to go back to ($stays say so too). \`deploy-phase3.sh rollback\` is something else: it deletes the Worker and its D1 database (Philip's call)."
  else
    stop_note="The way back to the version active before $way_back_by is $rollback (Philip's call${way_back_recorded:+; $way_back_file keeps it until a run reaches done}; $stays name $way_back_to). $not"
  fi
  [ "$way_back_to" != none ] && [ -n "${way_back_put:-}" ] || return 0
  local who="this run"
  [ -z "${way_back_earlier:-}" ] || who="${way_back_mine:+this run and }the run of $way_back_run (or a rerun after it)"
  # wrangler 4.157's `handleRollback`: Cloudflare refuses it past a changed secret (10220), and `confirm2` answers yes without a terminal.
  stop_note+=" ${who^} put ${way_back_put// / and } (step 4): the rollback goes past that change, which wrangler asks about in a terminal and says yes to by itself without one, and the version that comes back may run with the values it had"
  [[ " $way_back_put " != *" INVITE "* ]] || stop_note+=", so ~/.studium-autopilot/connector-invite may not match the Worker's INVITE until a deploy with --rotate-invite"
  stop_note+=" (docs/connector.md › HTTPS only)."
}

# Step 4 put the secret $1 (its name; never a value): every later stop says what a rollback does with it, and so does every stop
# of a rerun, which reads it from the record. A dry run puts none.
way_back_secret() {
  [ -n "${way_back_to:-}" ] || return 0
  way_back_mine="${way_back_mine:+$way_back_mine }$1"
  [[ " $way_back_put " == *" $1 "* ]] || way_back_put="${way_back_put:+$way_back_put }$1"
  way_back_say
  { printf '%s %s\n' "$way_back_line" "${way_back_put// /,}" > "$way_back_file.new" && mv -f "$way_back_file.new" "$way_back_file"; } 2> /dev/null ||
    say "  could not add $1 to $way_back_file: a rerun's stops won't say that it was put"
}

# An earlier run's record, before anything can stop: from here on every stop names its way back. `recorded` is the record or empty.
# A stop asks to write it by hand at times, and PowerShell 5.1 writes UTF-16 with `>` and Out-File (UTF-8 with a BOM where set up
# so, as on this PC): a BOM and CRLF are read past, anything else this can't read stops the run, saying why.
way_back_load() {
  recorded=
  [ -e "$way_back_file" ] || return 0
  local fix="find that version (\`wrangler deployments list\`, read-only), then write it there as one line of plain text or delete the file"
  [ ! -d "$way_back_file" ] || die "$way_back_file is a folder, not the way back a run that stopped after its deploy kept: $fix"
  case "$(head -c 2 "$way_back_file" | od -An -tx1 | tr -d ' \n')" in
  fffe | feff) die "$way_back_file is UTF-16 (PowerShell 5.1's \`>\` and Out-File write it so), not plain text: $fix (Set-Content -Encoding ascii in PowerShell)" ;;
  esac
  recorded=$(tr -d '\r' < "$way_back_file") || die "could not read $way_back_file: $fix"
  recorded=${recorded#$'\xef\xbb\xbf'}
  [[ "$recorded" =~ ^([0-9a-f-]{36}|none)\ ([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{6})\ ([0-9a-f]{7,40})(\ ((PEPPER|INVITE)(,(PEPPER|INVITE))?))?$ ]] ||
    die "$way_back_file holds no '<version id or none> <time> <commit>' ($(printf '%s' "$recorded" | head -c 80 | cat -vT | paste -sd ' ')), the way back a run that stopped after its deploy kept: $fix"
  recorded_run=${BASH_REMATCH[2]} way_back_line="${BASH_REMATCH[1]} ${BASH_REMATCH[2]} ${BASH_REMATCH[3]}"
  way_back_note "${BASH_REMATCH[1]}" "${BASH_REMATCH[2]}" "${BASH_REMATCH[3]}" "${BASH_REMATCH[5]}"
}

# Step 3, before the deploy: the active version (`wrangler deployments status`, read-only; only version ids are printed, the
# answer also names the author's address). Kept unless an earlier run's record is there; a Worker without a deployment (new, or
# deleted since that record) has no way back, and that is kept instead.
way_back_read() {
  local active before
  if active=$(wrangler deployments status --env="" --json 2> "$out/deployments-status.log"); then
    before=$(printf '%s' "$active" | jq_ "j && j.versions && j.versions.length === 1 && j.versions[0].percentage === 100 ? j.versions[0].version_id : ''")
    [[ "$before" =~ ^[0-9a-f-]{36}$ ]] || die "the active deployment has no single version at 100 % ($(printf '%s' "$active" | jq_ "((j && j.versions) || []).map((v) => v.version_id + ' ' + v.percentage + ' %').join(', ')")): no one version to go back to; Philip decides"
  elif grep -qE "10007|does not exist|has no deployments" "$out/deployments-status.log"; then
    before=none
  else
    die "could not read the Worker's active version, which a rollback would go back to ($out/deployments-status.log)"
  fi
  # Another run may have kept its record since this one started (two at once; agents start runs in the background), and then
  # deployed: read it again right before deciding, and make one only where none is, or this run would keep that run's code.
  way_back_load
  if [ -n "$recorded" ] && [ "$before" != none ]; then
    # The recorded version itself after a deploy that failed outright, or after the printed rollback.
    if [ "$before" = "${recorded%% *}" ]; then
      say "  active now: version $before, still or again the one from before the run of $recorded_run; it stays the way back ($way_back_file)"
    else
      say "  active now: version $before, an earlier run's deploy; the way back stays ${recorded%% *} ($way_back_file)"
    fi
    return 0
  fi
  local line cannot="could not keep the way back in $way_back_file, which a rerun names: nothing was deployed"
  line="$before $started $(git -C "$repo" rev-parse --short HEAD)"
  mkdir -p "$(dirname "$way_back_file")" || die "$cannot"
  if [ -n "$recorded" ]; then
    # The record's version went with the Worker: replace it.
    { printf '%s\n' "$line" > "$way_back_file.new" && mv -f "$way_back_file.new" "$way_back_file"; } || die "$cannot"
  elif ! (set -C; printf '%s\n' "$line" > "$way_back_file") 2> /dev/null; then
    [ ! -e "$way_back_file" ] || cannot="another run kept its way back in $way_back_file at the same moment, and two deploys at once can't tell their versions apart: nothing was deployed; run again once that run has ended"
    die "$cannot"
  fi
  way_back_line=$line
  way_back_note "$before"
  if [ "$before" = none ]; then
    say "  no version active before this deploy: a new Worker${recorded:+ (the way back an earlier run kept, ${recorded%% *}, went with the Worker)}"
  else
    say "  active before this deploy: version $before (kept for a rerun in $way_back_file)"
  fi
}

way_back_done() { rm -f "$way_back_file"; }

# A stop after which the deployed version stays (step 7's, docs/connector.md › Deploying › If step 7 stops): the record goes, so
# the next deploy's way back is this version, and the stop says so instead of advising a rollback.
way_back_kept() {
  [ -n "${way_back_to:-}" ] || return 0 # a dry run reads and keeps nothing
  way_back_stays="$way_back_file is removed"
  rm -f "$way_back_file" 2> /dev/null || way_back_stays="$way_back_file couldn't be removed: delete it by hand"
  way_back_say
}
