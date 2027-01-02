bash probe/restart-uni.sh 2>/dev/null || { git checkout -q FETCH_HEAD -- probe; bash probe/restart-uni.sh; }
