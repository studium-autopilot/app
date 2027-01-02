/**
 * Android's network security config: whose certificates the app accepts, and no `http://` anywhere, whatever a library asks
 * (rule 10's HTTPS-only promises).
 *
 * The hosts the app knows by name (`KNOWN_DOMAINS`) need a certificate from the system's authorities, Android's default. Any other
 * host can only be the student's own server (`src/native/mirrorHttp.ts`): there an authority the student installed on the device
 * counts too, as it does on iOS. A wrong host name or an expired certificate is refused on both. `networkSecurity.test.ts` holds
 * the list against the addresses in the code.
 *
 * With such a config Android no longer reads the manifest's `usesCleartextTraffic`, so a development build, which loads its
 * JavaScript from Metro over `http://`, gets its own copy that lets other hosts use it.
 */
// Expo loads config plugins with require(), so this file is CommonJS and runs in Node.
/* global require, module */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a CommonJS config plugin, see above
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require("expo/config-plugins");
// eslint-disable-next-line @typescript-eslint/no-require-imports -- as above
const { mkdirSync, writeFileSync } = require("node:fs");
// eslint-disable-next-line @typescript-eslint/no-require-imports -- as above
const { join } = require("node:path");

/**
 * Each with its subdomains: the university, the meal plans, the app's own services, the central data, "Fehlt etwas?". The last by
 * its full name: a student's own server can be another one under `ts.net`.
 */
const KNOWN_DOMAINS = [
  "uni-tuebingen.de",
  "my-stuwe.de",
  "studium-autopilot.de",
  "studium-autopilot.github.io",
  "studium.tail32828b.ts.net",
];

const NAME = "sa_network_security";

const networkSecurity = (httpElsewhere) => `<?xml version="1.0" encoding="utf-8"?>
<!-- Written by apps/mobile/plugins/android/withNetworkSecurity.js at prebuild. -->
<network-security-config>
  <base-config cleartextTrafficPermitted="${httpElsewhere}">
    <trust-anchors>
      <certificates src="system"/>
      <certificates src="user"/>
    </trust-anchors>
  </base-config>
  <domain-config cleartextTrafficPermitted="false">
${KNOWN_DOMAINS.map((domain) => `    <domain includeSubdomains="true">${domain}</domain>`).join("\n")}
    <trust-anchors>
      <certificates src="system"/>
    </trust-anchors>
  </domain-config>
</network-security-config>
`;

function withNetworkSecurity(config) {
  const withManifest = withAndroidManifest(config, (config) => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults).$["android:networkSecurityConfig"] =
      `@xml/${NAME}`;
    return config;
  });
  return withDangerousMod(withManifest, [
    "android",
    (config) => {
      for (const variant of ["main", "debug", "debugOptimized"]) {
        const xml = join(config.modRequest.platformProjectRoot, "app", "src", variant, "res", "xml");
        mkdirSync(xml, { recursive: true });
        writeFileSync(join(xml, `${NAME}.xml`), networkSecurity(variant !== "main"));
      }
      return config;
    },
  ]);
}

module.exports = withNetworkSecurity;
module.exports.KNOWN_DOMAINS = KNOWN_DOMAINS;
