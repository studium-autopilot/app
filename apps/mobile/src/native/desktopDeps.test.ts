import { describe, expect, it } from "vitest";
import { CENTRAL_BASE_URL } from "@studium-autopilot/core";
import { isUniError } from "@studium-autopilot/uni";
import type { AppStoreDeps } from "../services/runtime";
import type { DesktopBridge, DesktopCentral } from "./desktopBridge";
import { createDesktopDeps } from "./desktopDeps";

const MANIFEST = `${CENTRAL_BASE_URL}manifest.json?t=1`;

/** The web deps as `expoDeps.web.ts` makes them for the Windows app: their central data is offline. */
const web = {
  centralGet: async () => {
    throw new Error("offline");
  },
} as unknown as AppStoreDeps;

function deps(central: DesktopCentral): AppStoreDeps {
  return createDesktopDeps(web, { version: 1, documentsFolder: "", attachmentsFolder: "", central } as unknown as DesktopBridge);
}

describe("the Windows app's deps", () => {
  it("fetch the central data through the main process, and throw its refusals as the UniError the phone's GET would", async () => {
    const asked: string[] = [];
    const answer = { status: 200, bytes: new Uint8Array([123, 125]) };
    const ok = deps({ get: async (url) => (asked.push(url), { ok: true, value: answer }) });
    expect(await ok.centralGet(MANIFEST)).toEqual(answer);
    expect(asked).toEqual([MANIFEST]);
    const refused = deps({ get: async () => ({ ok: false, error: { kind: "network", host: "studium-autopilot.github.io", status: null } }) });
    const error = await refused.centralGet(MANIFEST).catch((caught: unknown) => caught);
    expect(isUniError(error) && error.kind).toBe("network");
  });

  it("say that no background refresh continues a document sync, so a foreground refresh finishes it", () => {
    expect(deps({ get: async () => ({ ok: true, value: { status: 200, bytes: new Uint8Array() } }) }).noBackgroundRefresh).toBe(true);
    expect(web.noBackgroundRefresh).toBeUndefined();
  });

  it("sync through the relay at most once in 5 minutes when the window comes to the front, as its focus does", () => {
    expect(deps({ get: async () => ({ ok: true, value: { status: 200, bytes: new Uint8Array() } }) }).relayForegroundEveryMs).toBe(5 * 60_000);
    expect(web.relayForegroundEveryMs).toBeUndefined();
  });

  it("check every minute whether a refresh is due while the window stays open behind others", () => {
    expect(deps({ get: async () => ({ ok: true, value: { status: 200, bytes: new Uint8Array() } }) }).refreshWhileOpenEveryMs).toBe(60_000);
    expect(web.refreshWhileOpenEveryMs).toBeUndefined();
  });
});
