/**
 * Linking an assistant on Android through the store, against the web's stand-in connector made to answer as the Worker does for
 * an emulator (its software-rooted chain refused, 403 `device_not_verified`; `open`'s challenge naming its work): the link is made
 * through `open`, the code shows, the first snapshot goes, and Trennen and Alle trennen und löschen work. An iPhone's link is pinned
 * to the bytes the apps already out send: App Attest, a challenge asked with `{}`, an attestation without a kind.
 */
import { afterEach, describe, expect, it } from "vitest";
import type { AppHttp, AppHttpRequest } from "@studium-autopilot/connector/client";
import type { KeyAttestation } from "@studium-autopilot/relay";
import { androidKeyProof } from "../native/androidKeyProof";
import { relayPlatformForTests } from "../services/relay/testing/relayWorld";
import { closeStores, connector, NOON, open } from "./testing/connectorStore";

afterEach(async () => {
  await closeStores();
  serverNow = NOON;
});

/** The stand-in's clock: its 4 s until claude.ai connects run on it. */
let serverNow = NOON;
const clock = { now: () => serverNow };
const EMULATOR_CHAIN: KeyAttestation = { kind: "ok", chain: ["bGVhZg==", "Y2E=", "cm9vdA=="] };

/** The stand-in as the Worker answers an emulator: `android-key` refused, `open` with its work. */
function android(keys: { supported: () => boolean; attest: () => Promise<KeyAttestation> } = { supported: () => true, attest: async () => EMULATOR_CHAIN }) {
  const server = connector(clock);
  const standIn = server.deps.http;
  const asked: AppHttpRequest[] = [];
  const http: AppHttp = async (request) => {
    // Answered here or by the stand-in, every request is recorded once (the stand-in's wrapper records what reaches it).
    if (request.url.endsWith("/v1/link") || request.url.endsWith("/v1/link/challenge")) asked.push(request);
    const body = typeof request.body === "string" ? (JSON.parse(request.body) as { kind?: string; attestation?: { kind?: string } }) : {};
    if (request.url.endsWith("/v1/link") && request.method === "POST" && body.attestation?.kind === "android-key") return { status: 403, body: '{"error":"device_not_verified"}', retryAfter: null };
    const answer = await standIn(request);
    if (!request.url.endsWith("/v1/link/challenge") || body.kind !== "open" || answer === null) return answer;
    return { ...answer, body: JSON.stringify({ ...(JSON.parse(answer.body) as object), work: { bits: 6, parts: 2 } }) };
  };
  server.deps.http = http;
  Object.assign(server.deps, { proof: androidKeyProof(relayPlatformForTests, keys, async () => undefined) });
  return { ...server, asked };
}

const kindsSent = (server: ReturnType<typeof android>) =>
  server.asked.filter((request) => request.method === "POST").map((request) => {
    const body = JSON.parse(request.body as string) as { kind?: string; attestation?: { kind?: string } };
    return `${request.url.endsWith("/challenge") ? "challenge" : "link"} ${body.kind ?? body.attestation?.kind ?? "-"}`;
  });

describe("linking an assistant on Android", () => {
  it("offers the link, falls back to open when its chain is refused, shows the code and sends the first snapshot", async () => {
    const server = android();
    const { store, env, advance } = await open({ server });
    expect(store.getSnapshot().connector.available).toBe(true);
    const outcome = await store.actions.connectAssistant();
    expect(outcome.kind, JSON.stringify(outcome)).toBe("code");
    expect(kindsSent(server)).toEqual(["challenge android-key", "link android-key", "challenge open", "link open"]);
    expect(server.routes().find((route) => !route.startsWith("POST /v1/link"))).toBe("PUT /v1/snapshot");
    expect(store.getSnapshot().connector).toMatchObject({ linked: true, uploadAt: NOON });
    expect(await env.secrets.get("connector.link")).not.toBeNull();

    advance(5_000);
    serverNow += 5_000;
    expect(await store.actions.refreshConnections()).toMatchObject([{ id: "grant-new", new: true }]);
    expect(await store.actions.endConnection("grant-new")).toBe(true);
    expect(store.getSnapshot().connector.connections).toEqual([]);
    expect(await store.actions.disconnectAll()).toBe("deleted");
    expect(server.routes().at(-1)).toBe("DELETE /v1/link");
    expect(await env.secrets.get("connector.link")).toBeNull();
    expect(store.getSnapshot().connector.linked).toBe(false);
  });

  it("asks for open alone without the module, and links nothing where open is off too", async () => {
    const bare = android({ supported: () => false, attest: async () => ({ kind: "unsupported" }) });
    const { store } = await open({ server: bare });
    expect(store.getSnapshot().connector.available).toBe(true);
    expect((await store.actions.connectAssistant()).kind).toBe("code");
    expect(kindsSent(bare)).toEqual(["challenge open", "link open"]);

    const off = android();
    const linkHttp = off.deps.http;
    off.deps.http = async (request) => {
      if (!request.url.endsWith("/v1/link/challenge")) return linkHttp(request);
      off.asked.push(request);
      const kind = (JSON.parse(request.body as string) as { kind: string }).kind;
      return { status: 403, body: JSON.stringify({ error: `${kind.replace("-", "_")}_off` }), retryAfter: null };
    };
    const second = await open({ server: off });
    expect(await second.store.actions.connectAssistant()).toEqual({ kind: "failed", reason: "gate-off", retryAfter: null });
    expect(kindsSent(off)).toEqual(["challenge android-key", "challenge open"]);
    expect(await second.env.secrets.get("connector.link")).toBeNull();
    expect(second.store.getSnapshot().connector.linked).toBe(false);
  });
});

describe("linking an assistant on an iPhone", () => {
  it("asks its challenge with {} and sends App Attest's attestation without a kind, as the apps already out do", async () => {
    const { store, server } = await open();
    expect((await store.actions.connectAssistant()).kind).toBe("code");
    expect(server.requests[0]?.body).toBe("{}");
    const body = JSON.parse(server.requests[1]?.body as string) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["attestation", "key", "upload_secret"]);
    expect(Object.keys(body.attestation as object).sort()).toEqual(["challenge", "key_id", "object"]);
  });
});
