# Getting the app onto iPhone and iPad

Binaries are built by EAS (Expo's build service, project `@pp11/studium-autopilot`, free plan) and reach Philip first through
his internal TestFlight group before promotion to the App Store. Over-the-air updates (`release.sh update`) are reserved for
freezing old runtimes and emergency same-version fixes, not normal version bumps (`docs/release.md`). The Mac only builds for
the simulator (`scripts/README.md`).

## Für Philip

- **Installieren & testen:** TestFlight-App öffnen, die neue Version aus der internen Gruppe „Team (Expo)“ installieren und
  testen. Erst nach dem Test wird dieselbe Version im App Store, Microsoft Store und als Android-APK für alle freigegeben.
- **Notfall-Updates (OTA):** App öffnen, im App-Umschalter schließen, wieder öffnen. Beim ersten Start lädt sie das Update, ab
  dem nächsten läuft es.

## For the agent

### Commands (Git Bash on the PC)
```
scripts/release.sh update [--platform android] [--fresh-site] [--dry-run] [<commit>]
                                                        # signed over-the-air update on the runtime's host (default HEAD, iOS),
                                                        # checked; --dry-run makes it, checks it from a local server, sends nothing
scripts/release.sh build  [--older-runtime] [<commit>]  # EAS build (profile preview), upload to App Store Connect, TestFlight
scripts/release.sh build --platform android [<commit>]  # Play's AAB and a universal APK, built here and checked; uploads nothing
scripts/release.sh fingerprint [<commit>]               # each platform's runtime and native fingerprint; publishes nothing
scripts/release.sh train [--dry-run] <commit>           # a release of every platform: docs/release.md
scripts/release.sh status [<commit>]                    # what every channel runs; publishes nothing
node scripts/update-check.mjs [--platform android] <manifest url> [<update id>]   # a published update as a device sees it
node scripts/update-serve.mjs <site>/public             # an update site as Pages serves it, on http://127.0.0.1:8787/
```
All three work on the commit exported and installed outside the repo (`SA_PC_CACHE\release`, default
`%LOCALAPPDATA%\studium-autopilot\release`; point `SA_PC_CACHE` at D: when C: is short), never on the working tree, so other
threads' uncommitted work never ships. iOS builds need the PC logged in to Expo as `pp11`; Android builds run here (Android ›
Release for Google Play).

### Runtime versions
An update reaches only binaries of one platform with the same `runtimeVersion` (`app.config.ts`). Every build records the native
fingerprint of its platform and runtime in the main checkout's `artifacts/builds` (on this PC), also when the script runs in a
worktree: `runtime-<n>.json` (Android's `runtime-a<n>.json`), with `fingerprints.<platform>`, `certificates.<platform>` (below) and the build's commit and time in
`builds.<platform>` (`scripts/build-record.mjs`). A build of one platform changes only its own entries: an Android build never
takes away the iOS fingerprint, which would stop every iOS update of that runtime. `update` refuses when the commit's fingerprint
differs: native code changed, so raise `runtimeVersion` and build. `build` refuses when its runtime was already built with other
native code, and when its runtime is older than one already built (`scripts/build-order.mjs`): TestFlight gives every tester the
highest build number, and Google Play every device the highest versionCode, so such a build replaces the newer runtime on their
devices and takes its features away. Only a store fix of an older line passes `build --older-runtime`.

**One fingerprint per platform** (`scripts/fingerprint.mjs`). @expo/fingerprint hashes the whole Expo config and every local
config plugin for either platform, so an Android key would change the iOS fingerprint and stop every iOS update of that runtime.
`apps/mobile/fingerprint.config.js` lists once what only Android's build reads (the `android` block, Android-only plugin options,
the local plugins in `apps/mobile/plugins/android/`) and leaves it out of the iOS fingerprint; a plugin whose options were all
Android's counts as its bare name. A change that adds such a part lists it there, and `release.sh fingerprint` must then print the
iOS fingerprint as the build's. The config acts only when `SA_FINGERPRINT_PLATFORM` is set, which `scripts/fingerprint.mjs` does
for `release.sh` and `mac-build-sim.sh`; unset (eas-cli, EAS's build server, `npx @expo/fingerprint`) it changes nothing, so those
hash as before. Our scripts fail when the config throws or wasn't applied: @expo/fingerprint alone would hash without it and say
nothing.

**The certificate of the binaries.** A binary checks every update's signature against the `certs/certificate.pem` it was built
with, and @expo/fingerprint doesn't hash that file: a commit with a new certificate keeps the runtime's fingerprint. Putting it
into the fingerprint would change the fingerprint of every installed binary and stop all their updates, so the record holds it
beside: `certificates.<platform>`, the SHA-256 of the certificate's DER
(`openssl x509 -in apps/mobile/certs/certificate.pem -outform der | sha256sum`) as the build's commit has it. `update` refuses a
commit whose certificate differs: those binaries would refuse its updates without a word. Their updates need their certificate and
its key; a new certificate (after a lost key) needs a new binary, so raise `runtimeVersion` (Android: `android.runtimeVersion`)
and build. `build` refuses such a commit for a runtime already built, for the same reason. A record from before `certificates`
gets the digest of the certificate its build's commit has, from git, written into the record on the next `update` or `build`
(`scripts/build-record.mjs --check`, which prints it); a record whose build commit is missing or not in the repo stops both.

A record from before per-platform fingerprints holds one `fingerprint` of both platforms; `update` and `build` need its
`fingerprints.ios` and never fall back to the combined one; its `commit` and `built` are its iOS build's, and the next build of
that runtime moves them to `builds.ios`. `release.sh fingerprint <the record's commit>` prints the iOS fingerprint and the
combined one beside the record's: only when the combined one is the build's is the iOS one too, and then it goes into the record
(main checkout's `artifacts/builds`, outside git; keep a copy of the file first). Every runtime still updated needs it: the
release branches of the older runtimes below are rebuilt from main, whose config gains Android parts. `update --dry-run` then
shows the comparison without publishing.

**Frozen runtimes** (Philip, 07.12.). Only the runtime of the current App Store binary stays active; older iOS runtimes get no
further updates once a newer runtime is live in the App Store, so every student converges onto the single current App Store
version. A runtime is frozen only once the App Store's approved version has a newer runtime that isn't frozen, so its card sends
students to the current store binary:
1. Add the runtime to `FROZEN_IOS_RUNTIMES` (`screens/today/storeUpdate.ts`); land it on main.
2. Publish that freeze card once to the old runtime from a temporary `release/runtime-<n>` branch (restoring that runtime's
   native files, `RUNTIME_VERSION` and original version so the fingerprint matches): its last update, showing Heute's card asking
   to install the App Store's version.
3. Mark its record frozen: `"frozen": { "ios": true }` in `runtime-<n>.json` (keep a copy of the file first). `update` then refuses
   it (`scripts/frozen-runtime.mjs`), however its branch is made.

Its folder on the update site stays as it is, never deleted: its devices keep asking it, and `update-pages.sh` deploys the whole
kept site, so a folder gone from it is gone from the address.

### App version
Once the App Store approved a version, Apple takes no further build of it or a lower one, TestFlight included, but only says so
in its processing after EAS reported the submission as finished. So `build` asks App Store Connect first and refuses while
`version` in `app.config.ts` isn't higher than the newest approved one, and after EAS waits for Apple's result of the upload,
printing Apple's errors when it failed (`scripts/testflight-check.mjs`); the record is written only once Apple took it. Raising
`version` doesn't change the fingerprint, so the runtime and its updates stay. When to raise it and how to take an update back:
`docs/release.md`.

### Updates
- **Signed by us.** Apps run an update only if its manifest's signature matches `apps/mobile/certs/certificate.pem` (valid until
  2036) and every file matches its hash. The private key is in `%USERPROFILE%\.studium-autopilot\code-signing\`, on this PC only,
  never in a repo. A lost key means no more updates until the next binary, which then carries a new certificate and a new
  runtime: `release.sh update` refuses a commit whose certificate isn't the one the runtime's binaries carry (Runtime versions).
- **Where.** Each binary asks the `updates.url` its `app.config.ts` had, forever; an Android binary asks the same site for its
  own runtime, `runtime-a<n>/` (`plugins/android/withUpdateUrl.js`). `release.sh update` publishes only when that URL is exactly
  one of the two below for the commit's runtime, then reads it back as a device of the platform would
  (`scripts/update-check.mjs`); a failed check fails the release. `--platform android` publishes Android's update: its own export
  and runtime, into the same site and the same deploy as iOS's runtimes.
- **Dry run.** `release.sh update --dry-run` makes and signs the update (so it needs the key), puts it into a site of its own
  (`site/` in the export's folder) and checks it there as a device would, from a local server that serves the site as Pages
  does (`scripts/update-serve.mjs`). It sends nothing and leaves the kept site alone.
- **Runtime 3 and older: oracle**, served by `scripts/update-host.py`, which keeps no request log (fleet `oracle/app-updates.md`).
  Keep it as long as such binaries are installed.
- **Runtime 4 and later: `https://updates.studium-autopilot.de/`**, a name in our own zone `studium-autopilot.de` on Philip's
  Cloudflare account, which the Cloudflare Pages project `studium-autopilot` serves as its custom domain. The apps never name
  `*.pages.dev`, so a move of the host (another Cloudflare product, another server) needs DNS and the same paths
  (`runtime-<n>/manifest.json` at the root), not a native build. The privacy policy names Cloudflare for updates; keep it so.
  `scripts/update-pages.sh` adds the update to the whole site kept in `%LOCALAPPDATA%\studium-autopilot\update-site` and deploys
  it with wrangler as one piece; devices see the old update or the new one. That folder is the **only copy** of the live site:
  Pages can't give it back, and a deploy without it would drop every other runtime. The script refuses when it is missing,
  finishes a swap a crash or a locked file interrupted, and settles a deploy wrangler didn't finish by asking the update address
  what it serves; where it can't, it refuses and prints how to make the folder match. `release.sh update --fresh-site` starts an
  empty site for the very first deploy only. Don't delete the folder; copy it along to a new PC.
- **Cloudflare login.** On this PC wrangler deploys with its own login (fleet `windows/cloudflare.md`; its scopes include Pages
  write). On another machine: an API token with only **Account › Cloudflare Pages › Edit** on that one account
  ([direct upload in CI](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)), handed
  over through the secret prompt into `%USERPROFILE%\.studium-autopilot\cloudflare.env`, never into a repo:
  ```
  CLOUDFLARE_API_TOKEN=…
  CLOUDFLARE_ACCOUNT_ID=…
  ```
  When that file is there, `update-pages.sh` requires both and passes them to wrangler only, never on a command line, and never
  prints them. Cloudflare tokens in the caller's environment are never used.
- **Setting up Pages:** the project (`npx wrangler@4.160.1 pages project create studium-autopilot --production-branch main`,
  Pages write); then its custom domain in the dashboard (Workers & Pages › `studium-autopilot` › Custom domains › Set up a
  domain › `updates.studium-autopilot.de`), which also adds the proxied CNAME `updates` → the project's `pages.dev` name. The
  wrangler login can't write DNS, so that step is Philip's. A CNAME made before the domain is attached to the project answers 522
  ([custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/)); before the CNAME exists, the zone's
  wildcard parking record answers the name with 525.
- **Never cache the update address in the zone.** No Cache Rule or Page Rule may match `updates.studium-autopilot.de`: such a
  rule caches before Pages and serves a stale manifest after a deploy
  ([serving Pages](https://developers.cloudflare.com/pages/configuration/serving-pages/)), which keeps devices on an old
  update. `update-check.mjs` fails without `no-cache` and when the manifest isn't the update just published. The wrangler
  login can't read the zone's rules.
- **A binary that will ask a new address on Pages:** before its build, prove that Pages keeps the quotes in `expo-signature`
  as the site's `_headers` file (written by `update-site.mjs`) gives them, and that it serves iOS at all. Pages runs
  Cloudflare's Browser Integrity Check on custom domains too, nobody can switch it off, and it answers some default user agents
  with 403 or a challenge page ([known issues](https://developers.cloudflare.com/pages/platform/known-issues/)); a device
  refused that way stays on its embedded bundle without a word. Deploy to a preview branch, which only its `pages.dev` preview
  address serves, run `update-check.mjs` on that address (it asks every file with iOS's agent and fails on a 403 or a
  challenge, `cf-mitigated`; with `--platform android` as Android, with OkHttp's agent), then delete that deployment. The
  first Android binary on Google Play is such a binary. Then, before that binary goes to the App Store, one real update
  fetch from its TestFlight build (`release.sh update` to that address, then as below): once in the App Store, every student's
  copy asks that address for good, and the script's agent is iOS's shape, not one seen on a device, so only a device proves
  the real one is served.
- **Seeing an update on a device:** publish an update of a commit after the build's own, open the app twice (close it in the
  app switcher between), and Einstellungen › Version must say „Update vom …“ with that update's time („Update von heute, …“ on
  the same day), not „Stand der Installation“.
- **What Cloudflare keeps.** The zone's analytics keep a sample of single requests for 31 days, with IP address, path, user
  agent and country, and daily totals per country for a year (the zone's GraphQL settings). Of the headers expo-updates sends
  they keep only the user agent, so neither the install id nor the error message; the zone also has Referer fields, which
  expo-updates doesn't send. 31 days is Cloudflare's minimum, not a deletion date, and covers every request to the zone, the
  connector's on `mcp.studium-autopilot.de` too. The App Store label and the privacy manifest declare these records
  (`app.config.ts` › `privacyManifests`).
- **No limits or costs.** One update is about 7.3 MB (the Hermes bundle, uncompressed; the assets beside it are 0.3 MB), an
  Android one about 8.3 MB; Pages' free plan allows 25 MiB per file.

### Before the first build (paid Apple account)
1. Philip creates an App Store Connect API key with role Admin and hands over the `.p8` file, key id, issuer id and team id through
   the secret prompt.
2. The first certificate can't be made non-interactively (eas-cli refuses), so an agent runs `npx eas-cli@27.5.0 credentials -p
   ios` once through a pseudo-terminal (`pywinpty` in a throwaway venv), with `EXPO_ASC_API_KEY_PATH`, `EXPO_ASC_KEY_ID`,
   `EXPO_ASC_ISSUER_ID`, `EXPO_APPLE_TEAM_ID` and `EXPO_APPLE_TEAM_TYPE=INDIVIDUAL` set. There: build credentials for `preview`,
   set up all; then the API key for EAS Submit.
   With only the API key, eas-cli switches the App Groups and iCloud capabilities on but skips creating and linking their
   identifiers: the widgets' App Group `group.io.github.pdotwalt.studiumautopilot` and the iCloud container. Either Philip logs
   in with his Apple ID once in that session (password and 6-digit code through the secret prompt, and eas-cli does it all),
   or he creates both in developer.apple.com › Identifiers and ticks them on the bundle ids, after which the agent regenerates
   the profiles.
3. Philip creates the App Store Connect record (Apple's API can't), with bundle id `io.github.pdotwalt.studiumautopilot`. Its
   numeric Apple ID goes into `eas.json` as `submit.preview.ios.ascAppId`; `eas submit` then sets up the internal TestFlight
   group.

### TestFlight (Philip only)
- TestFlight is strictly for Philip to test each new version first before releasing it to everyone else (Philip, 09.12.). There
  is only one internal group, `"Team (Expo)"` (`d2217046-cc2c-4fd3-80b6-d5082d13b002`), with Philip as its sole tester and
  `hasAccessToAllBuilds: true`. No external group, no public join link, and no Beta App Review: every `eas submit` delivers
  straight to Philip, while everyone else gets the single App Store release.
- `node scripts/testflight-check.mjs audience` checks App Store Connect and refuses if any external group, public link, extra
  group, or tester count other than 1 exists; both `release.sh build` and `release.sh train` run it before building.
- `node scripts/asc.mjs <METHOD> v1/...` sends one App Store Connect API request with the key "Agent TestFlight" (App Manager),
  which stays in `%USERPROFILE%\.studium-autopilot\asc\`, on this PC only. The Admin key "[Expo] EAS Submit" is EAS's.
- `node scripts/downloads.mjs` lists the App Store downloads per day and their sums (`--json`: the sums only) from Apple's daily
  sales reports, with the key "Agent Zahlen" (role Sales: it reads reports and changes nothing), beside the other key. The
  App Manager key may not read sales reports. Oracle keeps a copy of the script and of this key alone, so Philip's daily
  eduVPN message can carry the count (fleet repo, `instructions/oracle/eduvpn-uni.md`).

### Build limits (Expo free plan)
- Builds: 15 iOS builds a month, low-priority queue. A native build is needed only per runtime version. Fallback:
  `eas build --local` on the Mac, which brings its signing credentials in a temporary keychain.

## Android (this PC, on D:)

### What the Android binary keeps to
- **Package name `io.github.pdotwalt.studiumautopilot`**, the iOS bundle id's, for good: Google Play and Android's own update
  check know the app by it, and an APK with another name or signing key never replaces an installed one.
- **Its own runtime line** (`android.runtimeVersion`, `a1`, `a2`, …): Android's native code differs from iOS's, and no update may
  cross between them. Raise it in the commit that changes Android's native code. The Android binary asks the same site as iOS for
  `runtime-<android.runtimeVersion>/manifest.json` (`plugins/android/withUpdateUrl.js` writes it over the iOS address that
  `updates.url` names). The site keeps iOS's runtimes as `runtime-<number>/`, so the plugin refuses an Android runtime that isn't
  `a<number>`, and `scripts/update-check.mjs` fails an update whose bundle is another platform's: an Android binary must never
  load an update built for iOS.
- **No storage permission.** expo-file-system declares `READ_`/`WRITE_EXTERNAL_STORAGE`; `blockedPermissions` takes them out. The
  app reads and writes its own files and the folder the student picks through the system's picker, which needs neither.
- **Documents only in the student's folder.** Where the document-files module has no folder (its Android half is a native
  module of its own), the app keeps its files in memory and signs in to the demo only; a real Uni-Login is refused with a
  sentence (`UniLoginForm`), so a student's documents never live only inside the app.
- Every Android-only part (a key under `android`, a plugin under `apps/mobile/plugins/android/`) stays out of the iOS fingerprint
  (`fingerprint.config.js`); after adding one, `release.sh fingerprint` must print the iOS fingerprint as the build's. The Android
  fingerprint hashes every file in `plugins/android/`, also those a plugin copies into the native project (`notifications/*.kt`),
  which @expo/fingerprint alone doesn't see. Keep such files in that folder.
- **Only the permissions in `scripts/android-release.json`**, each with the reason it is there; the release build refuses any
  other the merged manifest asks for. A library that adds one the app doesn't need gets it removed through
  `android.blockedPermissions`; one the app needs goes into the list with its reason, and into Play's data safety form.

### Build and run (Git Bash)
```
. /d/android/env.sh                                           # JDK 17, SDK, Gradle and temp on D:, for this shell
cd apps/mobile && EXPO_PUBLIC_SA_DEBUG=1 npx expo prebuild --platform android --clean --no-install   # android/: generated (CNG)
cd android && sed -i 's/^org.gradle.jvmargs=.*/org.gradle.jvmargs=-Xmx3g -XX:MaxMetaspaceSize=1g/' gradle.properties
printf 'sdk.dir=D:/android/sdk\ncmake.dir=D:/android/sdk/cmake/3.31.6\n' > local.properties          # a ninja that takes long paths
EXPO_PUBLIC_SA_DEBUG=1 ./gradlew assembleRelease --max-workers=2 -PreactNativeArchitectures=x86_64          # screenshot build
```
That is the screenshot build. The release-like build is the same block with both `EXPO_PUBLIC_SA_DEBUG=1` taken out and the flag
unset (`unset EXPO_PUBLIC_SA_DEBUG`), run from the repo root; only right after a screenshot build, whose shell is still in
`android/`, `cd ../../..` gets there first. Each kind needs its own prebuild: the flag turns over-the-air updates off at prebuild, in
`AndroidManifest.xml`, which expo-updates reads and Gradle never changes, and decides at Gradle time whether the JavaScript keeps
the debug code. A screenshot build on a release prebuild would ask the update site and run the newest update from its second
start, without the launch-URL reader, so the Gradle build refuses when the flag and the manifest disagree
(`plugins/android/withUpdateUrl.js`). The APK lands in `android/app/build/outputs/apk/release/`, which the next `--clean`
deletes: copy it away first. The screenshot build is a release build with the debug flag, as on iOS (`scripts/README.md`):
`assembleDebug` would load its JavaScript from a Metro server and draw the development overlays. The generated project signs both
with the SDK's debug key; only `release.sh build --platform android` signs with the upload key (below). On Windows the native build needs the
SDK's CMake 3.31 or later (`cmake.dir`): its ninja (1.12) takes paths over 260 characters, which react-native-gesture-handler's
generated code reaches from a worktree, and CMake 3.22's ninja stops there. Builds, emulator images and Gradle's caches stay on D:
(C: is small); the emulator runs one at a time.

A screenshot build reads Android's launch arguments from its start URL (`src/ui/launchUrl.ts`), read once at start, so stop the
app first:
```
adb shell am force-stop io.github.pdotwalt.studiumautopilot
adb shell am start -a android.intent.action.VIEW -d "studiumautopilot://sa-debug?demo=1&route=/termine&date=2027-02-08&network=outside"
```
`demo=1` signs a fresh install in to the demo university, `route`, `date` and `network` are iOS's `-saRoute`, `-saDate` and
`-saNetwork`. Other builds don't know the URL: its reader is folded out of their bundle.

### Release for Google Play
```
. /d/android/env.sh && export SA_PC_CACHE=/d/<a folder of your own>      # JDK, SDK, CMake 3.31.6; the export on D:
scripts/release.sh build --platform android [<commit>]   # last lines: one "ok:" per check, "built …", "recorded …: versionCode <n>"
```
It exports the commit, prebuilds with the release env (no `EXPO_PUBLIC_SA_DEBUG`, `EXPO_NO_DOTENV`), builds Play's AAB and a
universal APK for the emulator in one Gradle run (`scripts/android-release.sh`), checks both (`scripts/android-release.mjs`), and
only then copies them to the main checkout's `artifacts/android/studium-autopilot-<versionCode>-<commit>.aab` and `.apk` and
records the build in `artifacts/builds/runtime-a<n>.json`. A failed check records nothing. It uploads nothing: the AAB goes to
Play Console by hand, with Philip's OK (AGENTS.md › Git).
- **The upload key** is in `%USERPROFILE%\.studium-autopilot\android\`, readable by this user only: `upload-key.p12` (PKCS12,
  alias `upload`, RSA 4096) and `upload-key.password`. Gradle reads the password from its file at build time and runs without a
  daemon, so it is in no argument, environment variable, log or long-lived process. Never in a repo, `artifacts/`, a cloud folder
  (OneDrive, iCloud, a vault), a message or oracle. Philip keeps an offline copy of both on a USB stick or in a password manager;
  an agent that makes a new key writes key and password into one `OFFLINE-KOPIE-….txt` there, which says how to restore them,
  for him to move. Under Play App Signing Google signs the app with its own key and ours signs only uploads: a lost upload key is
  reset in Play Console (App integrity), the app keeps its package and its users. `scripts/android-release.json` names the upload
  certificate's SHA-256; the build refuses an APK or AAB signed by any other key, so a new upload key changes that line.
- **versionCode** is one higher than every Android build in the records (`builds.android.versionCode`), 1 for the first: Play
  refuses an upload whose versionCode isn't higher than every one it has, and the records on this PC are the only memory of
  them. Copy `artifacts/builds` along to a new PC.
- **Checks**, one line each: the APK and the AAB signed by the upload key alone; package and versionCode; updates on and asking
  `runtime-<android.runtimeVersion>/`; every permission in the allowlist; `zipalign -c -P 16 -v 4` and every 64-bit library's
  ELF segments aligned to 16 KB, which Play requires of apps targeting Android 15 and later; and the licence list of what ships
  (Maven modules and native libraries; `scripts/README.md` › Licence list), whose failure names the command that rewrites it.
- **Before an upload**, the universal APK runs on an emulator in the App Review demo mode (`docs/demo.md`), once also on a 16 KB
  image (`system-images;android-36;google_apis_ps16k;x86_64`); a real Uni-Login only on Philip's device.

### An update on the emulator
A release-like build that asks a local server instead of the update site, and an update of a later commit served there, prove
an Android update end to end without publishing anything; a tampered copy of the update and the screenshot build prove what the
device refuses. Work in a scratch clone, so the test's build record stays out of the main checkout's `artifacts/builds`, and sign
with the real key, so the binary keeps the real certificate. `<build>` and `<later>` are two commits whose Android fingerprints
`release.sh fingerprint` prints the same; `SA_PC_CACHE` keeps `release.sh`'s export on D:, away from another thread's run, which
empties its own folder first. Every shell of this block is Git Bash with the emulator booted and starts with the `env.sh` and
`ANDROID_SERIAL` of the second line below, so each adb call reaches the emulator only: with a phone on USB, an unpinned
`adb uninstall` fails with „more than one device“, or removes the app and its data from the phone if the emulator is down. The
first shell runs from the main checkout's root:
```
rm -rf /d/ota /d/ota-build /d/ota-cache /d/ota-site /d/ota-tampered /d/ota-apk  # look first: only an earlier run of this block
. /d/android/env.sh && export ANDROID_SERIAL=emulator-5554 SA_PC_CACHE=/d/ota-cache && unset EXPO_PUBLIC_SA_DEBUG  # flag unset
git clone -q --branch <branch> "$PWD" /d/ota && cd /d/ota
scripts/release.sh fingerprint <build>                                   # android: runtime a<n>, fingerprint <fp>
node scripts/build-record.mjs artifacts/builds/runtime-a<n>.json android "$(git rev-parse <build>)" <fp> "$(date -Iseconds)"
mkdir /d/ota-build && git archive <build> | tar -x -C /d/ota-build && (cd /d/ota-build && npm ci)
cd /d/ota-build/apps/mobile && npx expo prebuild --platform android --no-install && cd android
sed -i 's/^org.gradle.jvmargs=.*/org.gradle.jvmargs=-Xmx3g -XX:MaxMetaspaceSize=1g/' gradle.properties
printf 'sdk.dir=D:/android/sdk\ncmake.dir=D:/android/sdk/cmake/3.31.6\n' > local.properties
sed -i -e 's|https://updates.studium-autopilot.de/runtime-a<n>/|http://10.0.2.2:8787/runtime-a<n>/|' \
  -e 's|android:usesCleartextTraffic="false"|android:usesCleartextTraffic="true"|' app/src/main/AndroidManifest.xml
grep -E 'updates\.(ENABLED|EXPO_UPDATE_URL)|usesCleartextTraffic' app/src/main/AndroidManifest.xml   # "true", http://10.0.2.2:8787/runtime-a<n>/…, cleartext "true"
./gradlew assembleRelease --max-workers=2 -PreactNativeArchitectures=x86_64
mkdir /d/ota-apk && cp app/build/outputs/apk/release/app-release.apk /d/ota-apk/release-like.apk
adb uninstall io.github.pdotwalt.studiumautopilot; adb install /d/ota-apk/release-like.apk
```
Open the app, sign in as `demo` (docs/demo.md): Einstellungen › Über die App › Version says „Stand der Installation“. Then make
the update, only now: a device takes an update only when it is newer than the bundle its APK carries, so one made before the
Gradle run is signed, checked and ignored. `<ms>` is the update's `createdAt` milliseconds, `<ms+1>` the same with its first
digit one higher (the run: `249` → `349`). `update-serve.mjs` logs no requests; the device's log runs in a second shell, the
starts in a third:
```
cd /d/ota && scripts/release.sh update --platform android --dry-run <later>   # last lines: ok: update <id> …, dry run: … its site
cp -r /d/ota-cache/release/site/public /d/ota-site && cp -r /d/ota-site /d/ota-tampered   # the next release.sh run empties it
grep -o '"createdAt":"[^"]*"' /d/ota-tampered/runtime-a<n>/manifest.json   # "2026-…T…:…:….<ms>Z"
sed -i 's/\.<ms>Z"/.<ms+1>Z"/' /d/ota-tampered/runtime-a<n>/manifest.json   # one byte of the signed JSON, a newer time
node scripts/update-serve.mjs /d/ota-tampered        # leave it running; 10.0.2.2 is the PC to the emulator

. /d/android/env.sh && export ANDROID_SERIAL=emulator-5554 && adb logcat -c   # second shell: the old lines gone
adb logcat | grep -i -E 'A12|expo-updates|dev.expo.updates'

. /d/android/env.sh && export ANDROID_SERIAL=emulator-5554 && P=io.github.pdotwalt.studiumautopilot   # third shell
adb shell am force-stop $P && adb shell log -t A12 "'=== <start>'" && adb shell monkey -p $P -c android.intent.category.LAUNCHER 1
```
Start the app twice with the last line, each with a new `<start>`, and read the log below its marker: the log says „Code
signing verification failed for manifest: Incorrect signature“ and Version still says „Stand der Installation“. Stop the server,
serve `/d/ota-site` the same way and start twice again: the first start logs „Manifest code signing signature verified
successfully“ and loads the update, the second runs it, and Version says „Update von heute, …“ with the update's time.

The screenshot build must never ask, and the build refuses a flag that doesn't match its prebuild either way. With the
release-like APK copied away above, so the `--clean` can't take it, in the third shell:
```
cd /d/ota-build/apps/mobile/android && unset EXPO_PUBLIC_SA_DEBUG
EXPO_PUBLIC_SA_DEBUG=1 ./gradlew assembleRelease --max-workers=2 -PreactNativeArchitectures=x86_64  # refused: "EXPO_PUBLIC_SA_DEBUG=1, but android/ was prebuilt without it, …"
cd .. && EXPO_PUBLIC_SA_DEBUG=1 npx expo prebuild --platform android --clean --no-install && cd android
sed -i 's/^org.gradle.jvmargs=.*/org.gradle.jvmargs=-Xmx3g -XX:MaxMetaspaceSize=1g/' gradle.properties
printf 'sdk.dir=D:/android/sdk\ncmake.dir=D:/android/sdk/cmake/3.31.6\n' > local.properties
sed -i -e 's|https://updates.studium-autopilot.de/runtime-a<n>/|http://10.0.2.2:8787/runtime-a<n>/|' \
  -e 's|android:usesCleartextTraffic="false"|android:usesCleartextTraffic="true"|' app/src/main/AndroidManifest.xml
grep -E 'updates\.(ENABLED|EXPO_UPDATE_URL)|usesCleartextTraffic' app/src/main/AndroidManifest.xml   # "false", the local address, cleartext "true"
./gradlew assembleRelease --max-workers=2 -PreactNativeArchitectures=x86_64     # refused: "No EXPO_PUBLIC_SA_DEBUG=1, but android/ was prebuilt with it, …"
EXPO_PUBLIC_SA_DEBUG=1 ./gradlew assembleRelease --max-workers=2 -PreactNativeArchitectures=x86_64
adb uninstall $P; adb install app/build/outputs/apk/release/app-release.apk
```
With the server still running, start it twice as above: each start logs „The expo-updates system is explicitly disabled“ and
no check, no address. The address and cleartext edits exist only in these builds' generated projects; a build for students
never carries them.
