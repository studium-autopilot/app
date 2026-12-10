import { createHash } from "node:crypto";
import { CENTRAL_FILE_NAMES, fetchCentralData, type Clock } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { bundledCentralGet } from "./webCentral";

// `saCentral=bundled`: the first start in the web harness reads the bundled snapshot through the live fetch.
const clock: Clock = { now: () => Date.UTC(2026, 10, 16, 13, 0) };
const sha256 = async (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const utf8 = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

describe("the bundled central data on the web", () => {
  it("passes the live fetch's size and checksum checks for every file", async () => {
    const result = await fetchCentralData({ get: bundledCentralGet(sha256), sha256, utf8, clock }, {});
    if (result.kind !== "ok") throw new Error(result.kind);
    expect(result.manifest.paused).toBe(false);
    for (const name of CENTRAL_FILE_NAMES) expect(result.files[name].status, name).toBe("updated");
  });

  it("is offline for any other address", async () => {
    await expect(bundledCentralGet(sha256)("https://example.org/manifest.json")).rejects.toThrow();
  });
});
