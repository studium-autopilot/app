import { describe, expect, it } from "vitest";
import { UniError } from "@studium-autopilot/uni";
import {
  DESKTOP_BRIDGE_NAME,
  MAIN_PROCESS_SECRET,
  desktopBridge,
  desktopSecrets,
  memorySecretStore,
  unwrapWired,
} from "./index";
import { APP_MIGRATIONS } from "./schema";

describe("@studium-autopilot/bridge", () => {
  it("returns null for desktopBridge() when no global bridge is attached", () => {
    expect(desktopBridge()).toBeNull();
    expect(DESKTOP_BRIDGE_NAME).toBe("studiumDesktop");
  });

  it("unwraps wired values and throws UniError on wired failures", () => {
    expect(unwrapWired({ ok: true, value: 42 })).toBe(42);
    expect(() =>
      unwrapWired({ ok: false, error: { kind: "timeout", host: "ovidius.uni-tuebingen.de", status: null } }),
    ).toThrow(UniError);
  });

  it("hides relay.* reads and skips relay.* deletes in the renderer secret store adapter", async () => {
    const backed = memorySecretStore();
    await backed.set("relay.space", "main-only");
    const secrets = desktopSecrets(backed);
    expect(MAIN_PROCESS_SECRET.test("relay.space")).toBe(true);
    expect(await secrets.get("relay.space")).toBeNull();
    await secrets.delete("relay.space");
    expect(await backed.get("relay.space")).toBe("main-only");
    await backed.set("uni.session", "main-only");
    expect(await secrets.get("uni.session")).toBeNull();
    await secrets.set("uni.username", "zxabc01");
    expect(await secrets.get("uni.username")).toBe("zxabc01");
  });

  it("exports non-empty SQLite schema migrations", () => {
    expect(APP_MIGRATIONS.length).toBeGreaterThanOrEqual(10);
    expect(APP_MIGRATIONS[0]?.sql).toContain("CREATE TABLE device_value");
  });
});
