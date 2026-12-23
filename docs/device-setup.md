# Getting the app onto iPhone, iPad and Android

## Commands (Git Bash on PC)
```
scripts/release.sh train [--dry-run] <commit>
scripts/release.sh status [<commit>]
scripts/release.sh build [--older-runtime] [<commit>]
scripts/release.sh build --platform android [<commit>]
scripts/release.sh update [--platform android] [--fresh-site] [--dry-run] [<commit>]
scripts/release.sh fingerprint [<commit>]
node scripts/update-check.mjs [--platform android] <manifest url> [<update id>]
node scripts/update-serve.mjs <site>/public
```

## Runtime versions
- **TestFlight:** the App Store Connect API keys stay in `%USERPROFILE%\.studium-autopilot\asc\`, never in git.
- **Frozen runtimes** (Philip, 07.12.): once a newer iOS runtime is live in the App Store:
  1. Add the old runtime to `FROZEN_IOS_RUNTIMES` (`screens/today/storeUpdate.ts`) on `main`.
  2. Publish one last OTA, carrying the freeze card, to the old runtime from a temporary `release/runtime-<n>` branch that
     matches its fingerprint.
  3. Set `"frozen": { "ios": true }` in `runtime-<n>.json`; keep its folder on the update site forever.

## Signed over-the-air updates (`updates.studium-autopilot.de`)
- The signing key `%USERPROFILE%\.studium-autopilot\code-signing\` stays on this PC, never in git. Losing it means a new
  certificate, a raised `runtimeVersion` and a new binary.
- Never delete `%LOCALAPPDATA%\studium-autopilot\update-site` without a verified backup (`docs/release.md` › The ledger and R2
  backup).
- Without wrangler's login: `CLOUDFLARE_API_TOKEN` (Pages Edit + R2 Edit, Philip's account only) and `CLOUDFLARE_ACCOUNT_ID` in
  `%USERPROFILE%\.studium-autopilot\cloudflare.env`.
- Never add Cloudflare Cache or Page Rules matching `updates.studium-autopilot.de`.
- Before shipping a binary that points at a new Pages address, run `update-check.mjs` against a preview branch and check a real
  device: `Einstellungen › Version` shows "Update vom …" after two launches.

## Signing credentials (once)
Philip creates the App Store Connect API key and the app record (`eas.json` `ascAppId`), then, in a PTY with `EXPO_ASC_*` set:
```
npx eas-cli@27.5.0 credentials -p ios
```

## Android (local build on `D:`)
- A real Uni-Login is refused until the student picked a folder (SAF picker only).
- Emulator build:
  ```
  . /d/android/env.sh
  cd apps/mobile && EXPO_PUBLIC_SA_DEBUG=1 npx expo prebuild --platform android --clean --no-install
  cd android && sed -i 's/^org.gradle.jvmargs=.*/org.gradle.jvmargs=-Xmx3g -XX:MaxMetaspaceSize=1g/' gradle.properties
  printf 'sdk.dir=D:/android/sdk\ncmake.dir=D:/android/sdk/cmake/3.31.6\n' > local.properties
  EXPO_PUBLIC_SA_DEBUG=1 ./gradlew assembleRelease --max-workers=2 -PreactNativeArchitectures=x86_64
  adb shell am start -a android.intent.action.VIEW -d "studiumautopilot://sa-debug?demo=1&route=…"
  ```
- Google Play build:
  ```
  . /d/android/env.sh && export SA_PC_CACHE=/d/<cache-dir>
  scripts/release.sh build --platform android [<commit>]
  ```
  The upload key `%USERPROFILE%\.studium-autopilot\android\upload-key.p12` is never in the repo or a cloud. Test the APK on a
  16 KB emulator (`android-36;google_apis_ps16k;x86_64`) before the upload to Play Console (Philip's OK).
