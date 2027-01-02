#!/usr/bin/env bash
# One APK per part: the native build with that commit's JavaScript, aligned and signed with the debug key again.
set -euo pipefail
tools=$(ls -d "$ANDROID_HOME"/build-tools/*/ | sort -V | tail -1)
mkdir -p ~/apks
while read -r part commit; do
  git checkout -q --detach "$commit"
  work=$(mktemp -d); mkdir -p "$work/assets"
  entry=$(cd apps/mobile && node -p "require.resolve('expo-router/entry.js')")
  (cd apps/mobile && NODE_ENV=production npx expo export:embed --platform android --dev false --entry-file "$entry" \
    --bundle-output "$work/assets/index.android.bundle" --assets-dest "$work/res" --bytecode > "$work/log" 2>&1) || { tail -40 "$work/log"; exit 1; }
  cp ~/native/app.apk "$work/in.apk"
  unzip -l "$work/in.apk" assets/index.android.bundle | tail -1
  (cd "$work" && zip -q -d in.apk assets/index.android.bundle && zip -q -0 in.apk assets/index.android.bundle)
  "$tools/zipalign" -f -P 16 4 "$work/in.apk" "$work/aligned.apk"
  "$tools/apksigner" sign --ks ~/native/debug.keystore --ks-pass pass:android --key-pass pass:android --out ~/apks/"$part".apk "$work/aligned.apk"
  echo "part $part: $commit, $(stat -c %s "$work/assets/index.android.bundle") bytes"
done < "$RUNNER_TEMP/trial/parts.txt"
