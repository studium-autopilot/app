# mail-socket: the Android core on a plain JDK

`../src/main/java/…/mailsocket` is the Android half of the `MailSocket` Expo module without the Expo wrapper: plain JVM Kotlin,
no `android.*`, compiled unchanged by the module's Android build. This build compiles those same files with JUnit tests against
local fake IMAP and SMTP servers, with certificates `keytool` makes for each run (`TestCerts.kt`), so every rule-10 mail promise
is checked on this machine, not only on a phone.

```sh
./gradlew test        # any JDK 17 or newer; the wrapper fetches Gradle 9.4.1 and checks its SHA-256
```

By hand, not in `npm test` or CI, like `selfhost/`. A separate build rather than a test source set of the module's
`build.gradle`: that one needs the Android Gradle plugin, an SDK and Expo's autolinking, and its `src/test` would run on
Robolectric's or the SDK's classes; here nothing but a JDK is involved, and the module's build stays free of JUnit 5.

What only a device or emulator proves: the trust store is Android's (system CAs, and a user-added CA refused under
the default Network Security Config from API 24), Conscrypt runs `ServerTrust` inside the handshake as the JDK does here, and
the Expo wrapper maps `MailException.code` to the iOS codes.
