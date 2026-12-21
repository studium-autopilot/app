/**
 * The two files that let a phone open `https://mcp.studium-autopilot.de/approve/<token>` in the app rather than the browser
 * (docs/connector.md › Approving in the app): Apple's `apple-app-site-association` for universal links and Android's
 * `assetlinks.json` for App Links. Each names the app by the identity the Worker already holds for attestation, both public in
 * every build: `APP_ATTEST_APP_ID` (the App ID, `<team id>.<bundle id>`) and `ANDROID_KEY_APP` (the package and Play App Signing's
 * certificate digests). Unset or malformed, the file is 404: the link then opens the page in the browser, whose button opens
 * the app by its scheme. Only `/approve/*` is the app's; every other path stays the browser's.
 */
import { APPROVAL_PATH } from "@studium-autopilot/connector/client";
import { androidKeyApp, isAppId } from "./attesters";

export interface AppLinkEnv {
  APP_ATTEST_APP_ID?: string;
  ANDROID_KEY_APP?: string;
}

const APPLE = "/.well-known/apple-app-site-association";
const ANDROID = "/.well-known/assetlinks.json";

/** Apple's file: the app's App ID takes `/approve/*` and nothing else. */
export function appleAssociation(appId: string): unknown {
  return {
    applinks: {
      details: [{ appIDs: [appId], components: [{ "/": `${APPROVAL_PATH}*`, comment: "Approving a sign-in" }] }],
    },
  };
}

/** Android's file: the package and each signing digest, as `AB:CD:…`. */
export function androidAssociation(packageName: string, digests: readonly Uint8Array[]): unknown {
  const hex = (digest: Uint8Array) =>
    Array.from(digest, (byte) => byte.toString(16).toUpperCase().padStart(2, "0")).join(":");
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: packageName, sha256_cert_fingerprints: digests.map(hex) },
    },
  ];
}

const file = (body: unknown) =>
  new Response(JSON.stringify(body), {
    headers: {
      "content-type": "application/json",
      "cache-control": "public, max-age=3600",
      "x-content-type-options": "nosniff",
    },
  });

/** The file `request` asks for, or null for any other request; 404 when its identity isn't set. */
export function appLinkFile(request: Request, env: AppLinkEnv): Response | null {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const path = new URL(request.url).pathname;
  if (path === APPLE) {
    const id = env.APP_ATTEST_APP_ID ?? "";
    return isAppId(id) ? file(appleAssociation(id)) : Response.json({ error: "not_found" }, { status: 404 });
  }
  if (path === ANDROID) {
    const app = androidKeyApp(env.ANDROID_KEY_APP ?? "");
    return app
      ? file(androidAssociation(app.packageName, app.digests))
      : Response.json({ error: "not_found" }, { status: 404 });
  }
  return null;
}
