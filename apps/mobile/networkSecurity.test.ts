import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CENTRAL_BASE_URL, SUGGESTION_URL } from "@studium-autopilot/core";
import { MAIL_SERVERS, SERVICE_HOSTS } from "@studium-autopilot/uni";
import type { ExpoConfig } from "expo/config";
import { describe, expect, it } from "vitest";
import config from "./app.config";
import { CONNECTOR_ORIGIN } from "./src/services/connector/deps";
import { RELAY_ORIGIN } from "./src/services/relay/relayBackend";

type Mod<T> = (config: unknown) => Promise<{ modResults: T }>;
type Manifest = { manifest: { application: { $: Record<string, string> }[] } };
// A CommonJS config plugin, as Expo loads it.
const withNetworkSecurity = createRequire(import.meta.url)("./plugins/android/withNetworkSecurity.js") as {
  (config: ExpoConfig): ExpoConfig & { mods: { android: { manifest: Mod<Manifest>; dangerous: Mod<object> } } };
  KNOWN_DOMAINS: readonly string[];
};
const { KNOWN_DOMAINS } = withNetworkSecurity;

const mobile = import.meta.dirname;
const bare = { name: config.name, slug: config.slug };
const modRequest = { platform: "android", nextMod: async (next: unknown) => next };

/** Every host the app connects to by name; the student's own server is the one it can't name. */
const KNOWN_HOSTS = [
  ...Object.values(SERVICE_HOSTS).flat(),
  ...Object.values(MAIL_SERVERS).map((server) => server.host),
  ...[CENTRAL_BASE_URL, SUGGESTION_URL, CONNECTOR_ORIGIN, RELAY_ORIGIN, config.updates?.url ?? ""].map(
    (url) => new URL(url).hostname,
  ),
];
/** Hosts of named addresses that only open in the browser or a store, which have rules of their own. */
const OPENED_OUTSIDE = ["app.eduvpn.org", "apps.apple.com", "github.com", "play.google.com"];
const isUnder = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

/** The TypeScript a device runs, below `folder`: no tests, no stand-ins, nothing only the browser or the Windows app loads. */
const deviceFiles = (folder: string) =>
  readdirSync(join(mobile, folder), { recursive: true, encoding: "utf8" })
    .map((file) => `${folder}/${file.replaceAll("\\", "/")}`)
    .filter((file) => /\.tsx?$/.test(file) && !/\.(test|web)\.|\/testing[./]|\/(web|desktop)[A-Z]/.test(file));
const read = (file: string) => readFileSync(join(mobile, file), "utf8");

/** The file a build variant gets. */
async function written(variant: string): Promise<string> {
  const platformProjectRoot = mkdtempSync(join(tmpdir(), "network-security-"));
  try {
    await withNetworkSecurity(bare).mods.android.dangerous({
      ...bare,
      modResults: {},
      modRequest: { ...modRequest, modName: "dangerous", projectRoot: platformProjectRoot, platformProjectRoot },
    });
    return readFileSync(join(platformProjectRoot, `app/src/${variant}/res/xml/sa_network_security.xml`), "utf8");
  } finally {
    rmSync(platformProjectRoot, { recursive: true, force: true });
  }
}
const block = (xml: string, tag: string) => new RegExp(`<${tag} [\\s\\S]*?</${tag}>`).exec(xml)?.[0] ?? "";
const authorities = (xml: string) => Array.from(xml.matchAll(/<certificates src="(\w+)"/g), (match) => match[1]);

describe("Android's network rules", () => {
  it("names every host the app knows, and nothing else", () => {
    expect(KNOWN_HOSTS.filter((host) => !KNOWN_DOMAINS.some((domain) => isUnder(host, domain)))).toEqual([]);
    expect(KNOWN_DOMAINS.filter((domain) => !KNOWN_HOSTS.some((host) => isUnder(host, domain)))).toEqual([]);
  });

  it("knows every way out of the app: a new one brings its host into KNOWN_HOSTS", () => {
    const connects =
      /\bfetch\(|from "expo\/fetch"|XMLHttpRequest|\bWebSocket\b(?= as|\()|downloadFileAsync|uploadAsync/;
    const device = ["src", "app"].flatMap(deviceFiles);
    expect(device.filter((file) => connects.test(read(file))).sort()).toEqual([
      "src/debug/emulatorRelay.ts", // the relay
      "src/native/expoDeps.ts", // the connector, the student's own server
      "src/native/expoTransport.ts", // the university, the meal plans, the central data, "Fehlt etwas?"
      "src/native/relayLive.ts", // the relay
    ]);
    const mail = readFileSync(
      join(
        mobile,
        "modules/mail-socket/android/src/main/java/io/github/pdotwalt/studiumautopilot/mailsocket/MailServer.kt",
      ),
      "utf8",
    );
    const mailHosts = Array.from(mail.matchAll(/"([a-z0-9-]+(?:\.[a-z0-9-]+)+)"/g), (match) => match[1]);
    expect(mailHosts.sort()).toEqual(
      Object.values(MAIL_SERVERS)
        .map((server) => server.host)
        .sort(),
    );
  });

  it("sorts every named address in the code: on the list, or only opened outside the app", () => {
    const packages = readdirSync(join(mobile, "../../packages")).map((name) => `../../packages/${name}/src`);
    const named = ["src", "app", ...packages]
      .flatMap(deviceFiles)
      .flatMap((file) =>
        Array.from(read(file).matchAll(/\b[A-Z_]*(?:URL|ORIGIN) =\s*"(https:[^"]+)"/g), (match) => match[1]),
      )
      .map((url) => new URL(url ?? "").hostname);
    expect(named).toContain(new URL(SUGGESTION_URL).hostname);
    const elsewhere = named.filter((host) => !KNOWN_DOMAINS.some((domain) => isUnder(host, domain)));
    expect([...new Set(elsewhere)].sort()).toEqual(OPENED_OUTSIDE);
  });

  it("trusts an authority the student installed only for other hosts", async () => {
    const xml = await written("main");
    expect(authorities(block(xml, "domain-config"))).toEqual(["system"]);
    expect(authorities(block(xml, "base-config"))).toEqual(["system", "user"]);
    const named = Array.from(
      block(xml, "domain-config").matchAll(/<domain includeSubdomains="true">([^<]+)</g),
      (match) => match[1],
    );
    expect(named).toEqual(KNOWN_DOMAINS);
  });

  it("allows no http:// (rule 10), except to Metro in a development build", async () => {
    const cleartext = (xml: string) =>
      Array.from(xml.matchAll(/cleartextTrafficPermitted="(\w+)"/g), (match) => match[1]);
    expect(cleartext(await written("main"))).toEqual(["false", "false"]);
    for (const variant of ["debug", "debugOptimized"]) {
      const xml = await written(variant);
      expect(cleartext(block(xml, "base-config"))).toEqual(["true"]);
      expect(cleartext(block(xml, "domain-config"))).toEqual(["false"]);
    }
  });

  it("is the config the manifest names", async () => {
    expect(config.plugins).toContain("./plugins/android/withNetworkSecurity");
    const { modResults } = await withNetworkSecurity(bare).mods.android.manifest({
      ...bare,
      modResults: { manifest: { application: [{ $: { "android:name": ".MainApplication" } }] } },
      modRequest: { ...modRequest, modName: "manifest", projectRoot: "." },
    });
    expect(modResults.manifest.application[0]?.$["android:networkSecurityConfig"]).toBe("@xml/sa_network_security");
  });
});
