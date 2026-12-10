/**
 * The files that hand `/approve/*` to the app (`appLinks.ts`): built from the identities the Worker holds for attestation, served
 * before anything else is asked (also by a Worker without its pepper), only for `/approve/*`, and 404 while the identity is unset
 * or malformed, so the link then opens in the browser.
 */
import { describe, expect, it } from "vitest";
import { createWorker, type Sources } from "./app";
import { appLinkFile } from "./appLinks";
import type { D1Database } from "./d1Store";

const NO_SOURCES = { central: { load: async () => ({ kind: "unavailable" }) }, mensa: { plan: async () => ({ kind: "unavailable" }) } } as unknown as Sources;

const APP_ID = "ABCDE12345.io.github.pdotwalt.studiumautopilot";
const DIGEST = "aa".repeat(31) + "0f";
const get = (path: string, method = "GET") => new Request(`https://mcp.studium-autopilot.de${path}`, { method });

describe("apple-app-site-association", () => {
  it("names the App ID and only /approve/* as the app's", async () => {
    const served = appLinkFile(get("/.well-known/apple-app-site-association"), { APP_ATTEST_APP_ID: APP_ID });
    expect(served?.headers.get("content-type")).toBe("application/json");
    expect(await served?.json()).toEqual({ applinks: { details: [{ appIDs: [APP_ID], components: [{ "/": "/approve/*", comment: "Approving a sign-in" }] }] } });
  });

  it.each([[undefined], [""], ["abcde12345.io.github.pdotwalt.studiumautopilot"], [`${APP_ID}\n`]])("is 404 for APP_ATTEST_APP_ID %j", (id) => {
    expect(appLinkFile(get("/.well-known/apple-app-site-association"), id === undefined ? {} : { APP_ATTEST_APP_ID: id })?.status).toBe(404);
  });
});

describe("assetlinks.json", () => {
  it("names the package and every signing digest as AB:CD:…, from either spelling", async () => {
    const colons = DIGEST.toUpperCase().match(/../g)!.join(":");
    const served = appLinkFile(get("/.well-known/assetlinks.json"), { ANDROID_KEY_APP: `io.github.pdotwalt.studiumautopilot:${DIGEST},${colons.toLowerCase()}` });
    expect(await served?.json()).toEqual([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: { namespace: "android_app", package_name: "io.github.pdotwalt.studiumautopilot", sha256_cert_fingerprints: [colons, colons] },
      },
    ]);
  });

  it.each([[undefined], ["io.github.pdotwalt.studiumautopilot"], ["io.github.pdotwalt.studiumautopilot:zz"]])("is 404 for ANDROID_KEY_APP %j", (value) => {
    expect(appLinkFile(get("/.well-known/assetlinks.json"), value === undefined ? {} : { ANDROID_KEY_APP: value })?.status).toBe(404);
  });
});

describe("the Worker", () => {
  it("serves them before the pepper is asked, for GET and HEAD only, with HSTS; every other path is the connector's", async () => {
    const worker = createWorker(() => NO_SOURCES);
    const env = { DB: {} as D1Database, APP_ATTEST_APP_ID: APP_ID };
    const served = await worker.fetch(get("/.well-known/apple-app-site-association"), env);
    expect([served.status, served.headers.get("strict-transport-security")]).toEqual([200, "max-age=31536000; includeSubDomains"]);
    expect((await worker.fetch(get("/.well-known/apple-app-site-association", "HEAD"), env)).status).toBe(200);
    expect((await worker.fetch(get("/.well-known/apple-app-site-association", "POST"), env)).status).toBe(503);
    expect((await worker.fetch(get("/.well-known/apple-app-site-association.json"), env)).status).toBe(503);
  });
});
