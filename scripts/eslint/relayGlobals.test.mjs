/**
 * The sync relay's platform limit in eslint.config.mjs (`RELAY_PLATFORM`; R1's review, M1-4): code in packages/relay/src takes
 * crypto, the text codecs, compression and base64 from the `RelayPlatform` it is passed, as the connector's code does, so every
 * device kind and the Worker compute the same bytes. Tests and testing/ helpers run in Node and may use them.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eslint, LOAD_TIMEOUT_MS, loadProject } from "./testing.mjs";

beforeAll(loadProject, LOAD_TIMEOUT_MS);

/** The rule and line of each platform finding in `code` as the text of `file`. */
async function findings(code, file) {
  const [result] = await eslint.lintText(code, { filePath: file });
  const fatal = result.messages.find((m) => m.fatal);
  if (fatal) throw new Error(fatal.message);
  return result.messages.filter((m) => m.ruleId === "no-restricted-globals" || m.ruleId === "no-restricted-properties").map((m) => [m.ruleId, m.line, m.message]);
}

const SERVER = "packages/relay/src/server/claim.ts";
const ROOT = "packages/relay/src/names.ts";

describe("the relay's platform limit", () => {
  it("rejects crypto.subtle in the relay's code, with a message that names the fix", async () => {
    const [finding] = await findings("export const subtle = crypto.subtle;\n", SERVER);
    expect(finding?.slice(0, 2)).toEqual(["no-restricted-globals", 1]);
    expect(finding?.[2]).toContain("take crypto's work from the RelayPlatform passed in");
  });

  it("rejects each platform global, also through globalThis, in the root and the server", async () => {
    const code = [
      "export const a = new TextEncoder();",
      "export const b = new TextDecoder();",
      "export const c = new CompressionStream('gzip');",
      "export const d = new DecompressionStream('gzip');",
      "export const e = atob('');",
      "export const f = btoa('');",
      "export const g = globalThis.crypto.getRandomValues(new Uint8Array(1));",
      "export const h = Buffer.from('');",
    ].join("\n");
    expect((await findings(code, ROOT)).map(([rule, line]) => `${rule}:${line}`)).toEqual([
      "no-restricted-globals:1",
      "no-restricted-globals:2",
      "no-restricted-globals:3",
      "no-restricted-globals:4",
      "no-restricted-globals:5",
      "no-restricted-globals:6",
      "no-restricted-properties:7",
      "no-restricted-globals:8",
    ]);
  });

  it("passes them in testing/ helpers and tests, and leaves the connector's own limit as it was", async () => {
    const probe = "export const subtle = crypto.subtle;\n";
    expect(await findings(probe, "packages/relay/src/testing/platforms.ts")).toEqual([]);
    expect(await findings(probe, "packages/relay/src/testing/fake/fakeRelay.ts")).toEqual([]);
    expect(await findings(probe, "packages/relay/src/server/relay.test.ts")).toEqual([]);
    expect((await findings(probe, "packages/connector/src/keys.ts")).map(([rule]) => rule)).toEqual(["no-restricted-globals"]);
  });
});
