#!/usr/bin/env bash
# The invented university again, now with five more big files in course A.
pkill -f probeUniversity || true; sleep 2; git checkout -q FETCH_HEAD -- apps/mobile/src/state/testing/probeUniversity.test.ts
PROBE_MORE=1 PROBE_UNI=/tmp/uni.jsonl setsid nohup pnpm exec vitest run --project mobile apps/mobile/src/state/testing/probeUniversity.test.ts > /tmp/uni.log 2>&1 < /dev/null &
for i in $(seq 40); do curl -sf http://127.0.0.1:8700/rate/300000 && break; sleep 1; done; echo " more files, slow line"
