# mail-socket on the emulator

What `../../jvm-test` can't show: Android's own TLS (Conscrypt) and trust store under the app's Network Security Config, and the
Expo wrapper's calls off Expo's one queue for all modules. The servers are local ones on the emulator's loopback, dialled under
the university's host names, with certificates made on the device for each run (BouncyCastle, test APK only); nothing is
committed but code.

From the prebuilt `apps/mobile/android` (`docs/device-setup.md` › Build and run), with one emulator running and `ANDROID_SERIAL`
naming it:
```sh
./gradlew :mail-socket:connectedAndroidTest --max-workers=2 -PreactNativeArchitectures=x86_64
```
`UserCaTest` and `RealHostsTest` are skipped there. The real servers, without a login (needs the network; logs the greetings'
first word and yes/no answers only, never AUTH):
```sh
./gradlew :mail-socket:connectedAndroidTest -Pandroid.testInstrumentationRunnerArguments.realHosts=1 \
  -Pandroid.testInstrumentationRunnerArguments.class=io.github.pdotwalt.studiumautopilot.mailsocket.RealHostsTest
adb logcat -d -s MailRealHosts
```
A CA the user added, refused: two runs with a root shell between them, on an emulator image that allows `adb root` (Google APIs,
not Google Play). The test APK stays installed between the runs (`adb shell am instrument`, not Gradle, which uninstalls it):
```sh
pkg=io.github.pdotwalt.studiumautopilot.mailsocket.test; runner=$pkg/androidx.test.runner.AndroidJUnitRunner
cls=io.github.pdotwalt.studiumautopilot.mailsocket.UserCaTest
adb install -r -t ../../modules/mail-socket/android/build/outputs/apk/androidTest/debug/mail-socket-debug-androidTest.apk
adb shell am instrument -w -e userCa prepare -e class $cls#prepare $runner
adb root && adb wait-for-device
adb shell cat /data/data/$pkg/files/user-ca.pem > user-ca.pem
hash=$(openssl x509 -inform PEM -subject_hash_old -noout -in user-ca.pem)
adb shell mkdir -p /data/misc/user/0/cacerts-added
adb push user-ca.pem /data/misc/user/0/cacerts-added/$hash.0
adb shell "chown system:system /data/misc/user/0/cacerts-added/$hash.0; chmod 644 /data/misc/user/0/cacerts-added/$hash.0"
adb shell am instrument -w -e userCa installed -e class $cls#aServerCertificateFromAUserAddedCaIsRefused $runner
adb shell rm /data/misc/user/0/cacerts-added/$hash.0 && adb unroot
```
