/**
 * The plan inbox's side of the contract the app reads: entries in the listings, an entry with its blob, and the header with which
 * the app announces it applies Lernplan changes; and the link's places for connections in every listing.
 */
import { describe, expect, it } from "vitest";
import { base64url } from "../bytes";
import { contactOf, DEFAULT_MAX_CONNECTIONS, linkCreatedOf, linkStateOf, MAX_PLAN_ENTRIES, MAX_SEALED_PLAN_BYTES, PLAN_HEADER, planEntriesOf, planEntryOf } from "./contract";
import { createLinkClient, type AppHttpRequest } from "./linkClient";

const entry = (n: number) => ({ id: `plan-${n}-aaaaaaaaaaaaaaa`, connection: "grant-1", sent: 1_000 + n, expires: 9_000 + n });

describe("planEntriesOf", () => {
  it("reads an absent field as none: a server before the plan inbox, or a link that didn't announce it", () => {
    expect(planEntriesOf(undefined)).toEqual([]);
  });

  it(`reads up to ${MAX_PLAN_ENTRIES} entries in their order, and refuses more`, () => {
    const five = Array.from({ length: MAX_PLAN_ENTRIES }, (_, n) => entry(n));
    expect(planEntriesOf(five)).toEqual(five);
    expect(planEntriesOf([...five, entry(5)])).toBeNull();
  });

  it("refuses an entry that isn't what the server sends", () => {
    for (const bad of [null, {}, [{ ...entry(0), sent: -1 }], [{ ...entry(0), id: "" }], [{ ...entry(0), connection: 3 }], "x"]) {
      expect(planEntriesOf(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it("is part of every listing: an upload's or heartbeat's answer and the link's state", () => {
    expect(contactOf({ uploaded: 5, connections: [] })).toEqual({ at: 5, connections: [], maxConnections: 3, decks: [], plan: [] });
    expect(contactOf({ checked: 5, connections: [], plan: [entry(1)] })?.plan).toEqual([entry(1)]);
    expect(contactOf({ checked: 5, connections: [], plan: [{}] })).toBeNull();
    expect(linkStateOf({ created: 1, deleted_after: 2, connections: [], plan: [entry(2)] })?.plan).toEqual([entry(2)]);
    expect(linkStateOf({ created: 1, deleted_after: 2, connections: [], plan: "x" })).toBeNull();
  });
});

describe("max_connections", () => {
  const created = { link_id: "link-aaaaaaaaaaaaaaaaaa", code: "K7QM-4XPA-01", code_expires_at: 1, connector_url: "https://x.example/mcp" };

  it("is the link's places in every listing and in a new link's answer", () => {
    expect(contactOf({ uploaded: 5, connections: [], max_connections: 12 })?.maxConnections).toBe(12);
    expect(linkStateOf({ created: 1, deleted_after: 2, connections: [], max_connections: 12 })?.maxConnections).toBe(12);
    expect(linkCreatedOf({ ...created, max_connections: 12 })?.maxConnections).toBe(12);
  });

  it(`reads an absent field as ${DEFAULT_MAX_CONNECTIONS}: a server from before links had their own places`, () => {
    expect(DEFAULT_MAX_CONNECTIONS).toBe(3);
    expect(contactOf({ checked: 5, connections: [] })?.maxConnections).toBe(3);
    expect(linkStateOf({ created: 1, deleted_after: 2, connections: [] })?.maxConnections).toBe(3);
    expect(linkCreatedOf(created)?.maxConnections).toBe(3);
  });

  it("refuses a value the server doesn't send", () => {
    for (const bad of [0, -1, 2.5, "3", null, Number.POSITIVE_INFINITY]) {
      expect(contactOf({ uploaded: 5, connections: [], max_connections: bad }), String(bad)).toBeNull();
      expect(linkStateOf({ created: 1, deleted_after: 2, connections: [], max_connections: bad }), String(bad)).toBeNull();
      expect(linkCreatedOf({ ...created, max_connections: bad }), String(bad)).toBeNull();
    }
  });
});

describe("planEntryOf", () => {
  it(`reads the entry with its blob up to ${MAX_SEALED_PLAN_BYTES} bytes`, () => {
    const sealed = new Uint8Array(MAX_SEALED_PLAN_BYTES).fill(7);
    expect(planEntryOf({ ...entry(0), sealed: base64url(sealed) })).toEqual({ ...entry(0), sealed });
    expect(planEntryOf({ ...entry(0), sealed: base64url(new Uint8Array(MAX_SEALED_PLAN_BYTES + 1)) })).toBeNull();
    expect(planEntryOf(entry(0))).toBeNull();
  });
});

describe("the link client", () => {
  const sent: AppHttpRequest[] = [];
  const http = async (request: AppHttpRequest) => {
    sent.push(request);
    return { status: 404, body: '{"error":"not_found"}', retryAfter: null };
  };
  const credential = { linkId: "link-aaaaaaaaaaaaaaaaaa", secret: "s" };

  it("announces the plan inbox only when asked to, beside decks", async () => {
    sent.length = 0;
    await createLinkClient("https://x.example", http).state(credential);
    await createLinkClient("https://x.example", http, true).state(credential);
    await createLinkClient("https://x.example", http, true, true).state(credential);
    expect(sent.map((request) => request.headers[PLAN_HEADER] ?? null)).toEqual([null, null, "1"]);
  });

  it("reads a plan change that is gone (404) as null, and its delete as done", async () => {
    sent.length = 0;
    const client = createLinkClient("https://x.example", http, true, true);
    expect(await client.planChange(credential, "plan-1")).toEqual({ kind: "ok", value: null });
    expect(await client.deletePlanChange(credential, "plan-1")).toEqual({ kind: "ok", value: null });
    expect(sent.map((request) => `${request.method} ${request.url}`)).toEqual(["GET https://x.example/v1/plan/plan-1", "DELETE https://x.example/v1/plan/plan-1"]);
  });
});
