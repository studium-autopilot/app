# Getting the app onto iPhone, iPad and Android

Binaries build via EAS (iOS, `@pp11/studium-autopilot`, free plan — 15 builds/month; fallback `eas build --local` on Mac) and locally via Gradle (Android, on `D:`). Releases ship all platforms together via `release.sh train` (`docs/release.md`), reaching Philip first via his internal TestFlight group before promotion. Over-the-air updates (`release.sh update`) are reserved for freezing old runtimes and emergency same-version fixes.

## Für Philip
- **Installieren & testen:** TestFlight-App öffnen, neue Version aus der internen Gruppe „Team (Expo)“ installieren und testen; erst danach Freigabe für App Store, Microsoft Store und Android.
- **Notfall-Updates (OTA):** App öffnen, im App-Umschalter schließen, wieder öffnen (lädt beim ersten Start, läuft ab dem zweiten).

## Commands (Git Bash on PC)
```
scripts/release.sh train [--dry-run] <commit>           # full multi-platform release (docs/release.md)
scripts/release.sh status [<commit>]                    # channel alignment (read-only)
scripts/release.sh build [--older-runtime] [<commit>]   # iOS EAS build + TestFlight upload
scripts/release.sh build --platform android [<commit>]  # Android AAB + universal APK (checked, no upload)
scripts/release.sh update [--platform android] [--fresh-site] [--dry-run] [<commit>]   # signed OTA update
scripts/release.sh fingerprint [<commit>]               # print iOS & Android runtimes + native fingerprints
node scripts/update-check.mjs [--platform android] <manifest url> [<update id>]
node scripts/update-serve.mjs <site>/public             # local Pages simulator on http://127.0.0.1:8787/
```
All `release.sh` commands export `<commit>` cleanly into `SA_PC_CACHE\release` (default `%LOCALAPPDATA%\studium-autopilot\release`; set `SA_PC_CACHE` on `D:` if `C:` is tight), never shipping uncommitted working-tree state.

## Runtime Versions, Certificates and Freezing
- **Build records:** in the main checkout's `artifacts/builds/`. **Copy `artifacts/builds/` when migrating PCs.**
- **Per-platform fingerprints (`apps/mobile/fingerprint.config.js`):** keep Android plugin files inside `plugins/android/` so Android's fingerprint hashes them.
- **Safety gates:** `update` refuses mismatched native fingerprints, mismatched signing certificates, or frozen runtimes. `build` refuses changing native code on an already-built runtime or building an older runtime (pass `--older-runtime` only for an App Store hotfix on an older line).
- **TestFlight:** ASC API keys live only in `%USERPROFILE%\.studium-autopilot\asc\` (`asc.mjs`, `downloads.mjs`).
- **Frozen runtimes (Philip, 07.12.):** once a newer iOS runtime is live in the App Store:
  1. Add old runtime to `FROZEN_IOS_RUNTIMES` (`screens/today/storeUpdate.ts`) on `main`.
  2. Publish one final freeze-card OTA to the old runtime from a temporary `release/runtime-<n>` branch matching its fingerprint.
  3. Set `"frozen": { "ios": true }` in `runtime-<n>.json` (keep its folder on the update site forever).

## Signed Over-the-Air Updates (`updates.studium-autopilot.de`)
- **Signing:** manifests are RSA-signed with `%USERPROFILE%\.studium-autopilot\code-signing\` (this PC only, never in git) matching `apps/mobile/certs/certificate.pem` (valid until 2036). Losing the key requires a new certificate + bumped `runtimeVersion` + new binary.
- **Local mirror (`%LOCALAPPDATA%\studium-autopilot\update-site`):** the local copy of the full Pages site (`update-pages.sh` deploys it atomically so other runtimes aren't dropped; `--fresh-site` only for initial bootstrap). Backed up alongside `artifacts/builds/` to the private Cloudflare R2 bucket via `scripts/release.sh backup` (`docs/release.md` › The ledger and R2 backup); never delete it without a verified backup. On machines without wrangler OAuth, place `CLOUDFLARE_API_TOKEN` (Pages Edit + R2 Edit, on Philip's account only) + `CLOUDFLARE_ACCOUNT_ID` in `%USERPROFILE%\.studium-autopilot\cloudflare.env`.
- **Cache & Browser Integrity Check:** never add Cloudflare Cache/Page Rules matching `updates.studium-autopilot.de`. Before shipping a binary pointing to a new Pages address, test `update-check.mjs` on a preview branch and verify a real device fetch (TestFlight → `Einstellungen › Version` shows `"Update vom …"` after 2 launches).
- **Privacy:** Cloudflare zone analytics retain request samples (IP, path, UA, country) for 31 days (declared in `privacyManifests`).

## Paid Apple Account Bootstrap (one-time)
1. Philip creates an Admin App Store Connect API key (`.p8`, key id, issuer id, team id) and creates the App Store Connect app record (`io.github.pdotwalt.studiumautopilot` → `eas.json` `ascAppId`).
2. Run `npx eas-cli@27.5.0 credentials -p ios` once in a PTY (`pywinpty`) with `EXPO_ASC_*` env vars to create `preview` signing credentials and link App Group `group.io.github.pdotwalt.studiumautopilot` + iCloud container (via Apple ID login or developer portal + profile regen).

## Android (local build on `D:`)
- **Invariants:** SAF folder picker only; a real Uni-Login is refused without a picked folder.
- **Screenshot / local emulator build (Git Bash):**
  ```
  . /d/android/env.sh
  cd apps/mobile && EXPO_PUBLIC_SA_DEBUG=1 npx expo prebuild --platform android --clean --no-install
  cd android && sed -i 's/^org.gradle.jvmargs=.*/org.gradle.jvmargs=-Xmx3g -XX:MaxMetaspaceSize=1g/' gradle.properties
  printf 'sdk.dir=D:/android/sdk\ncmake.dir=D:/android/sdk/cmake/3.31.6\n' > local.properties
  EXPO_PUBLIC_SA_DEBUG=1 ./gradlew assembleRelease --max-workers=2 -PreactNativeArchitectures=x86_64
  ```
  (Unset `EXPO_PUBLIC_SA_DEBUG` for release-like builds; Gradle refuses mismatches between prebuild and build flags. CMake 3.31+ ninja is required for >260-char Windows paths.) Launch debug URLs via `adb shell am start -a android.intent.action.VIEW -d "studiumautopilot://sa-debug?demo=1&route=…"`.
- **Release build for Google Play:**
  ```
  . /d/android/env.sh && export SA_PC_CACHE=/d/<cache-dir>
  scripts/release.sh build --platform android [<commit>]
  ```
  The upload key `%USERPROFILE%\.studium-autopilot\android\upload-key.p12` is never in the repo or a cloud; Play App Signing holds Google's app key. Test the APK on a 16 KB emulator (`android-36;google_apis_ps16k;x86_64`) before uploading to Play Console (Philip's OK).
- **Local OTA emulator test:** build a release-like APK in a scratch clone with `AndroidManifest.xml` pointed at `http://10.0.2.2:8787/runtime-a<n>/` + `usesCleartextTraffic="true"`, publish a `--dry-run` update of a newer same-fingerprint commit, serve a 1-byte-tampered copy via `update-serve.mjs` (verify `adb logcat` rejects signature), then serve the untampered copy (verify update applies on second launch). Pin `ANDROID_SERIAL=emulator-5554` so `adb` never touches a USB phone.
