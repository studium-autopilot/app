# skip: ^docs/|\.test\.tsx?$
# Builds the native part of "SA 2.0 Test" on the Mac, unsigned and without its script; the PC puts both together and signs.
set -eu
export SA_TEST_APP=1 EXPO_NO_TELEMETRY=1
here=$(pwd)
echo "free: $(df -h /System/Volumes/Data | awk 'NR==2 {print $4}')"
tr -d '\r' < scripts/pnpm.sh > .pnpm.sh
. ./.pnpm.sh
pnpm_cmd install --frozen-lockfile > .install.log 2>&1 || { tail -15 .install.log; exit 1; }
cd apps/mobile
CI=1 npx expo prebuild --platform ios --clean --no-install > "$here/.prebuild.log" 2>&1 || { tail -20 "$here/.prebuild.log"; exit 1; }
(cd ios && pod install --silent) 2>&1 | tail -5
workspace=$(ls -d ios/*.xcworkspace | head -1)
scheme=$(basename "$workspace" .xcworkspace)
SKIP_BUNDLING=1 xcodebuild -workspace "$workspace" -scheme "$scheme" -configuration Release -sdk iphoneos \
  -destination 'generic/platform=iOS' -derivedDataPath "$here/.dd" CODE_SIGNING_ALLOWED=NO COMPILER_INDEX_STORE_ENABLE=NO \
  build > "$here/.build.log" 2>&1 || { grep -E "error:|BUILD FAILED" "$here/.build.log" | head -30; exit 1; }
app=$(ls -d "$here"/.dd/Build/Products/Release-iphoneos/*.app | head -1)
cd "$here"
rm -rf .payload native.zip && mkdir -p .payload/Payload
cp -R "$app" .payload/Payload/ && rm -f .payload/Payload/*.app/main.jsbundle
(cd .payload && zip -qry ../native.zip Payload) && rm -rf .payload
echo "built $(basename "$app")"
