/**
 * App Store Connect API requests with one of our two keys (docs/device-setup.md › TestFlight (Philip only)):
 * "Agent TestFlight" (App Manager) for builds and testers, "Agent Zahlen" (Sales) for the sales reports only.
 * The keys stay in `~/.studium-autopilot/asc/`, beside the update signing key, and so do the account's IDs, which this public-to-be
 * repo doesn't carry: `config.json` there holds
 *
 *   { "issuerId": "<UUID>", "keyIds": { "agent": "<key id>", "sales": "<key id>" }, "vendorNumber": "<number>" }
 *
 * and the environment may set each instead: ASC_ISSUER_ID, ASC_AGENT_KEY_ID, ASC_SALES_KEY_ID, ASC_VENDOR_NUMBER.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** The app's own App Store ID: public, in its App Store link. */
export const APP_ID = "6833452900";

const folder = (home) => path.join(home, ".studium-autopilot", "asc");

/**
 * The account's IDs from `config.json` in the keys' folder, each overridden by its environment variable. Throws naming what is
 * missing and where it goes; `vendorNumber` is needed only for the sales reports and may be absent otherwise.
 */
export function ascConfig({ env = process.env, home = os.homedir() } = {}) {
  const file = path.join(folder(home), "config.json");
  let stored = {};
  if (fs.existsSync(file)) {
    try {
      stored = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (error) {
      throw new Error(`${file} is not valid JSON (${error.message})`, { cause: error });
    }
  }
  const config = {
    issuerId: env.ASC_ISSUER_ID || stored.issuerId,
    keyIds: {
      agent: env.ASC_AGENT_KEY_ID || stored.keyIds?.agent,
      sales: env.ASC_SALES_KEY_ID || stored.keyIds?.sales,
    },
    vendorNumber: env.ASC_VENDOR_NUMBER || stored.vendorNumber,
  };
  const missing = [
    !config.issuerId && "issuerId (ASC_ISSUER_ID)",
    !config.keyIds.agent && "keyIds.agent (ASC_AGENT_KEY_ID)",
    !config.keyIds.sales && "keyIds.sales (ASC_SALES_KEY_ID)",
  ].filter(Boolean);
  if (missing.length > 0) throw new Error(`App Store Connect: no ${missing.join(", ")} in ${file} or the environment`);
  return config;
}

/** Apple's API takes an ES256 JWT that lives at most 20 minutes. */
function token(config, keyId) {
  const key = fs.readFileSync(path.join(folder(os.homedir()), `AuthKey_${keyId}.p8`));
  const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: config.issuerId, iat: now, exp: now + 15 * 60, aud: "appstoreconnect-v1" };
  const unsigned = `${part({ alg: "ES256", kid: keyId, typ: "JWT" })}.${part(claims)}`;
  const signature = crypto.sign("sha256", Buffer.from(unsigned), { key, dsaEncoding: "ieee-p1363" });
  return `${unsigned}.${signature.toString("base64url")}`;
}

/**
 * The raw response, for bodies that aren't JSON (the sales reports come gzipped). `route` goes without its leading slash; `key`
 * is which of the two keys signs it, "agent" or "sales"; `signal` can end the request and the reading of its body.
 */
export function ascFetch(method, route, { body, key = "agent", signal } = {}) {
  const config = ascConfig();
  return fetch(`https://api.appstoreconnect.apple.com/${route.replace(/^\/+/, "")}`, {
    method,
    headers: {
      Authorization: `Bearer ${token(config, config.keyIds[key])}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body,
    signal,
  });
}

/** One request with the agent's key; returns the status and the parsed body, if any. */
export async function ascRequest(method, route, body, { signal } = {}) {
  const response = await ascFetch(method, route, { body, signal });
  const text = await response.text();
  let json;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    throw new Error(
      `App Store Connect answered ${response.status} to ${route} with something that isn't JSON: ${text.slice(0, 200)}`,
    );
  }
  return { status: response.status, ok: response.ok, json };
}
