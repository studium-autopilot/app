import Module from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The device's dependencies with every native module a stand-in: only what `createExpoDeps` decides from the launch arguments counts.
const settings = vi.hoisted(() => ({ values: new Map<string, unknown>() }));
const platform = vi.hoisted(() => ({ OS: "ios" }));
vi.mock("react-native", () => ({
  AppState: { currentState: "active" },
  Platform: platform,
  Settings: { get: (key: string) => settings.values.get(key) },
}));
vi.mock("expo-constants", () => ({ default: { expoConfig: { version: "1.0.0" } } }));
vi.mock("expo/fetch", () => ({ fetch: async () => undefined }));
vi.mock("../data/expoDb", () => ({ openExpoDb: async () => undefined, openSearchDb: async () => undefined }));
vi.mock("../services/connector/deps", () => ({ CONNECTOR_ORIGIN: "https://connector.example.org" }));
vi.mock("./appAttest", () => ({ nativeAppAttest: () => ({}) }));
vi.mock("./connectorHttp", () => ({ connectorHttp: () => ({}) }));
vi.mock("./crypto", () => ({ secureRandom: () => 0, sha256: async () => "" }));
vi.mock("./documentFiles", () => ({ deviceMarker: null, excludeFromBackup: () => undefined, iCloudDrive: null, pageTexts: async () => [], studentFolder: {} }));
vi.mock("./iCloudSync", () => ({ iCloudSync: null }));
vi.mock("./mailSockets", () => ({ nativeMailSockets: () => ({}) }));
vi.mock("./expoFiles", () => ({ createExpoFiles: () => ({}) }));
vi.mock("./expoNotifier", () => ({ createExpoNotifier: () => ({}) }));
vi.mock("./expoSecrets", () => ({ createKeychainStore: () => ({ keychain: true }) }));
const transport = vi.hoisted(() => ({ get: async () => ({ status: 200, bytes: new Uint8Array([1]) }) }));
vi.mock("./expoTransport", () => ({ CENTRAL_MAX_BYTES: 1, createExpoTransport: () => transport, postJson: async () => undefined }));
vi.mock("./sealing", () => ({ openPlatform: async () => null, sealPlatform: async () => null, sha256Bytes: async () => "", relayPlatform: { relay: true } }));
// The emulators' relay wiring (`debug/emulatorRelay.ts`) over stand-ins that record what it was built from.
const keyAttest = vi.hoisted(() => ({ android: true }));
vi.mock("./keyAttest.android", () => ({ nativeKeyAttest: () => keyAttest }));
vi.mock("./androidKeyProof", () => ({ androidKeyProof: (over: unknown, keys: unknown) => ({ gate: "android-key", over, keys }) }));
vi.mock("./relayHttp", () => ({ relayHttp: (origin: string) => ({ origin }) }));
vi.mock("../services/relay/relayBackend", () => ({ RELAY_ORIGIN: "https://relay.example.org" }));
vi.mock("../services/relay/keeper", () => ({ storeFailureName: () => "" }));
vi.mock("../services/relay/deps", () => ({ relayDeps: (parts: unknown) => ({ relay: { parts }, relaySetup: { parts } }) }));
vi.mock("./widgets", () => ({ writeWidgetSnapshot: async () => undefined }));

const { createExpoDeps } = await import("./expoDeps");
const emulatorRelay = await import("../debug/emulatorRelay");

describe("the device's dependencies", () => {
  beforeEach(() => {
    vi.stubEnv("EXPO_PUBLIC_SA_DEBUG", "1");
    settings.values.clear();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("never carry a demo scenario, whatever -saDemo says: edge and worst are the web harness's (D420)", () => {
    for (const value of ["1", "edge", "worst", "worst-long"]) {
      settings.values.set("saDemo", value);
      const deps = createExpoDeps();
      expect("demoVariant" in deps, value).toBe(false);
    }
  });

  it("never carry the web harness's scenarios, whatever -saCentral, -saMensa or -saMail say (D420)", async () => {
    for (const [key, values] of [
      ["saCentral", ["paused", "stale", "bundled"]],
      ["saMensa", ["down", "broken", "partial"]],
      ["saMail", ["slow", "no-copy", "fails", "empty", "edge"]],
    ] as const) {
      for (const value of values) {
        settings.values.clear();
        settings.values.set(key, value);
        const deps = createExpoDeps();
        expect("demoScenarios" in deps, `${key} ${value}`).toBe(false);
        // The central data always comes through the device's transport: `bundled` is the web's stand-in.
        expect(await deps.centralGet("https://studium-autopilot.github.io/ecoba-daten/v1/manifest.json"), `${key} ${value}`).toEqual({ status: 200, bytes: new Uint8Array([1]) });
      }
    }
  });

  it("still take -saNetwork, so the check above looks at a build that reads its arguments", () => {
    settings.values.set("saNetwork", "outside");
    expect(createExpoDeps().demoNetwork).toBe("outside");
  });
});

describe("the emulators' relay", () => {
  // Metro resolves the require; in Vitest it is Node's, which reads no TypeScript and no mock, so it gets the module built under
  // the mocks above.
  const loader = Module as unknown as { _load(request: string, ...rest: unknown[]): unknown };
  const load = loader._load.bind(loader);
  beforeEach(() => {
    vi.spyOn(loader, "_load").mockImplementation((request, ...rest) => (request === "../debug/emulatorRelay" ? emulatorRelay : load(request, ...rest)));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    platform.OS = "ios";
  });

  it("is in no release build, Android's included", () => {
    vi.stubEnv("EXPO_PUBLIC_SA_DEBUG", undefined);
    for (const os of ["ios", "android"]) {
      platform.OS = os;
      const deps = createExpoDeps();
      expect("relay" in deps || "relaySetup" in deps, os).toBe(false);
    }
  });

  it("is in no iOS debug build", () => {
    vi.stubEnv("EXPO_PUBLIC_SA_DEBUG", "1");
    const deps = createExpoDeps();
    expect("relay" in deps || "relaySetup" in deps).toBe(false);
  });

  it("is in an Android debug build, over the device's one Keychain store and Android's key attestation", () => {
    vi.stubEnv("EXPO_PUBLIC_SA_DEBUG", "1");
    platform.OS = "android";
    const deps = createExpoDeps();
    const parts = (deps.relay as unknown as { parts: Record<string, unknown> } | undefined)?.parts;
    expect(parts).toBeDefined();
    expect(deps.relaySetup).toEqual(deps.relay);
    expect(parts?.secrets).toBe(deps.secrets);
    expect(parts?.clock).toBe(deps.clock);
    expect(parts?.platform).toEqual({ relay: true });
    expect(parts?.http).toEqual({ origin: "https://relay.example.org" });
    expect(parts?.creation).toEqual({ gate: "android-key", over: { relay: true }, keys: keyAttest });
  });
});
