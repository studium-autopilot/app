import { afterEach, describe, expect, it, vi } from "vitest";
import { openSnapshot } from "@studium-autopilot/connector";
import { fromBase64url } from "@studium-autopilot/connector/client";
import { assistantState, placesFull, transferLine } from "../screens/settings/assistantText";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import {
  closeStore,
  closeStores,
  DEMO_REFRESH_TEST_MS,
  FIRST_REFRESH_MS,
  linked,
  MINUTE,
  NOON,
  open,
  platform,
} from "./testing/connectorStore";
import { until } from "./testing/until";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

afterEach(closeStores);

describe("linking an assistant", () => {
  it("attests, links, uploads a snapshot only K opens and shows the code; the secrets stay in the Keychain", async () => {
    const { store, env, server, outcome } = await linked();
    expect(outcome.code.code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{2}$/);
    expect(outcome.connectorUrl).toBe("https://mcp.studium-autopilot.de/mcp");
    expect(server.routes().slice(0, 3)).toEqual(["POST /v1/link/challenge", "POST /v1/link", "PUT /v1/snapshot"]);
    const link = JSON.parse(server.requests[1]?.body as string) as {
      key: string;
      upload_secret: string;
      attestation: { challenge: string };
    };
    expect(link.attestation.challenge).toMatch(/\.web$/);
    const stored = JSON.parse((await env.secrets.get("connector.link")) ?? "{}") as {
      id: string;
      secret: string;
      key: string;
    };
    expect(stored.secret).toBe(link.upload_secret);
    expect(server.requests[2]?.headers.authorization).toBe(`Bearer ${stored.id}.${stored.secret}`);
    const opened = await openSnapshot(
      platform,
      fromBase64url(link.key) as Uint8Array,
      stored.id,
      server.requests[2]?.body as Uint8Array,
    );
    expect(opened.kind).toBe("ok");
    const snapshot = store.getSnapshot();
    expect(snapshot.connector).toMatchObject({
      linked: true,
      available: true,
      problem: null,
      uploadAt: NOON,
      deletedAfter: NOON + 30 * 1440 * MINUTE,
    });
    // Neither U nor K reaches the screens' snapshot or the device values.
    const shown = JSON.stringify(snapshot.connector);
    expect(shown).not.toContain(stored.secret);
    expect(shown).not.toContain(stored.key);
  });

  it("shows the connection a code made as new until the student says it was them", async () => {
    const { store, advance } = await linked();
    advance(5_000);
    const connections = await store.actions.connector.refreshConnections();
    expect(connections).toMatchObject([{ id: "grant-new", client: "claude.ai", new: true }]);
    await store.actions.connector.confirmConnection("grant-new");
    expect(store.getSnapshot().connector.connections).toMatchObject([{ id: "grant-new", new: false }]);
    expect(await store.actions.connector.endConnection("grant-new")).toBe(true);
    expect(store.getSnapshot().connector.connections).toEqual([]);
  });

  it("takes the link's places from the server: a link with its own cap is full only at its own number, and keeps it", async () => {
    const { store, server, advance } = await linked();
    expect(store.getSnapshot().connector.maxConnections).toBe(6);
    server.net.places = 5;
    advance(5_000);
    const connections = await store.actions.connector.refreshConnections();
    const { maxConnections } = store.getSnapshot().connector;
    expect(maxConnections).toBe(5);
    expect(connections).toHaveLength(1);
    const times = (n: number) => Array.from({ length: n }, () => connections).flat();
    expect([placesFull(times(4), maxConnections), placesFull(times(5), maxConnections)]).toEqual([false, true]);
    server.net.places = null;
    await store.actions.connector.refreshConnections();
    expect(store.getSnapshot().connector.maxConnections).toBe(6);
  });

  it("asks for a fresh code for a further assistant without linking again", async () => {
    const { store, server } = await linked();
    const before = server.requests.length;
    const again = await store.actions.connector.connectAssistant();
    expect(again.kind).toBe("code");
    expect(server.routes().slice(before)).toEqual(["POST /v1/link/code"]);
  });

  it("never calls the server on a device without App Attest", async () => {
    const { store, server } = await open({ start: "unsupported" });
    await store.actions.account.saveUniLogin("demo", "x");
    expect(store.getSnapshot().connector.available).toBe(false);
    expect(await store.actions.connector.connectAssistant()).toEqual({
      kind: "failed",
      reason: "unsupported",
      retryAfter: null,
    });
    expect(server.requests).toEqual([]);
  });

  it("says offline and keeps nothing when the server can't be reached", async () => {
    const { store, env, server } = await open({ start: "offline" });
    await store.actions.account.saveUniLogin("demo", "x");
    expect(await store.actions.connector.connectAssistant()).toMatchObject({ kind: "failed", reason: "offline" });
    expect(await env.secrets.get("connector.link")).toBeNull();
    expect(store.getSnapshot().connector.linked).toBe(false);
    expect(server.routes()).toEqual(["POST /v1/link/challenge"]);
  });
});

describe("the setup guide's place", () => {
  it("is there again after the app was closed, and gone with the link", async () => {
    const { store, env, server } = await linked();
    const setup = { choice: "claude", byHand: false, at: 2, opened: false, before: ["old"], savedAt: NOON };
    await store.actions.connector.keepAssistantSetup(setup);
    await closeStore(store);
    const { store: again } = await open({ env, server });
    expect(again.getSnapshot().connector.setup).toEqual(setup);
    await again.actions.connector.disconnectAll();
    expect(again.getSnapshot().connector.setup).toBeNull();
  });
});

describe("the Lernplan's setup, handed to an assistant", () => {
  it("is still its turn after the app was closed in the background, and over with the link", async () => {
    const { store, env, server } = await linked();
    await store.actions.connector.keepPlanHandoff({ choice: "claude", at: NOON });
    await closeStore(store);
    const { store: again } = await open({ env, server });
    expect(again.getSnapshot().connector.handoff).toEqual({ choice: "claude", at: NOON });
    await again.actions.connector.disconnectAll();
    expect(again.getSnapshot().connector.handoff).toBeNull();
  });

  it("isn't back with the next link, whether the server could delete the old one at once or not", async () => {
    for (const offline of [false, true]) {
      const { store, server } = await linked();
      // What follows the code on its own is through: an answer to the old link would end the new one.
      await until(() => expect(server.routes()).toContain("PUT /v1/text"));
      await store.actions.connector.keepPlanHandoff({ choice: "claude", at: NOON });
      server.net.offline = offline;
      await store.actions.connector.disconnectAll();
      server.net.offline = false;
      expect((await store.actions.connector.connectAssistant()).kind).toBe("code");
      expect(store.getSnapshot().connector.linked).toBe(true);
      expect(store.getSnapshot().connector.handoff, offline ? "deleted later" : "deleted at once").toBeNull();
    }
  });
});

describe("uploads", () => {
  it("sends a changed snapshot after a refresh at most every 30 minutes, else a heartbeat after 3 hours", async () => {
    const { store, server, advance } = await linked();
    const puts = () => server.routes().filter((route) => route === "PUT /v1/snapshot").length;
    expect(puts()).toBe(1);
    advance(10 * MINUTE);
    await store.actions.study.addTodo({ text: "Blatt 3 abgeben" });
    await store.background();
    expect(puts()).toBe(1);
    advance(25 * MINUTE);
    await store.background();
    expect(puts()).toBe(2);
    advance(3 * 60 * MINUTE + MINUTE);
    await store.background();
    expect(server.routes().at(-1)).toBe("POST /v1/snapshot/checked");
    expect(store.getSnapshot().connector.deletedAfter).toBe(NOON + (10 + 25 + 181) * MINUTE + 30 * 1440 * MINUTE);
  });
});

describe("deleting", () => {
  it("deletes everything at once with Alle trennen und löschen", async () => {
    const { store, env, server } = await linked();
    expect(await store.actions.connector.disconnectAll()).toBe("deleted");
    expect(server.routes().at(-1)).toBe("DELETE /v1/link");
    expect(await env.secrets.get("connector.link")).toBeNull();
    expect(store.getSnapshot().connector).toMatchObject({ linked: false, deleting: false, connections: [] });
  });

  it("keeps an offline deletion in the Keychain and finishes it at the next foreground", async () => {
    const { store, env, server } = await linked();
    server.net.offline = true;
    expect(await store.actions.connector.disconnectAll()).toBe("pending");
    expect(store.getSnapshot().connector).toMatchObject({ linked: false, deleting: true });
    expect(await env.secrets.get("connector.link")).toBeNull();
    expect(await env.secrets.get("connector.delete")).not.toBeNull();
    server.net.offline = false;
    await store.foreground();
    await until(() => expect(store.getSnapshot().connector.deleting).toBe(false));
    expect(server.routes().at(-1)).toBe("DELETE /v1/link");
    expect(await env.secrets.get("connector.delete")).toBeNull();
  });

  it("forgets a link the server no longer has", async () => {
    const { store, env, server } = await linked();
    server.net.gone = true;
    await store.actions.connector.refreshConnections();
    expect(store.getSnapshot().connector.linked).toBe(false);
    expect(await env.secrets.get("connector.link")).toBeNull();
  });

  it("deletes on the server the link an earlier install left in the Keychain", async () => {
    const first = await linked();
    const left = await first.env.secrets.get("connector.link");
    const env = createTestEnvironment();
    await env.secrets.set("connector.link", left as string);
    const before = first.server.requests.length;
    const { store, server } = await open({ env, server: first.server });
    expect(store.getSnapshot().connector.linked).toBe(false);
    await until(() => expect(server.routes().slice(before)).toContain("DELETE /v1/link"));
    await until(async () => expect(await env.secrets.get("connector.delete")).toBeNull());
  });

  it("deletes the demo's link when the demo ends", async () => {
    const { store, server } = await linked();
    await store.actions.account.removeUniLogin();
    expect(server.routes()).toContain("DELETE /v1/link");
    expect(store.getSnapshot().connector.linked).toBe(false);
  });
});

describe("a snapshot this device can't seal", () => {
  it("ends linking in a failure the sheet shows, and takes the new link back", async () => {
    const { store, env, server } = await open();
    await store.actions.account.saveUniLogin("demo", "x");
    await vi.waitFor(
      () => expect(store.getSnapshot().connections.refresh).toMatchObject({ running: false, lastSuccessAt: NOON }),
      { timeout: FIRST_REFRESH_MS },
    );
    server.net.sealThrows = true;
    expect(await store.actions.connector.connectAssistant()).toEqual({
      kind: "failed",
      reason: "broken",
      retryAfter: null,
    });
    expect(server.routes()).toEqual(["POST /v1/link/challenge", "POST /v1/link", "DELETE /v1/link"]);
    expect(await env.secrets.get("connector.link")).toBeNull();
    expect(store.getSnapshot().connector).toMatchObject({
      linked: false,
      deleting: false,
      connections: [],
      problem: null,
    });
    server.net.sealThrows = false;
    expect((await store.actions.connector.connectAssistant()).kind).toBe("code");
  });

  it("after a refresh, says so on the Daten row and the topic until an upload is taken, whatever else the server answers", async () => {
    const { store, server, advance } = await linked();
    server.net.sealThrows = true;
    advance(31 * MINUTE);
    await store.actions.study.addTodo({ text: "Blatt 4 abgeben" });
    await store.actions.account.refresh();
    const now = NOON + 31 * MINUTE;
    await until(() => expect(store.getSnapshot().connector.problem).toBe("app"));
    expect(server.routes().filter((route) => route === "PUT /v1/snapshot")).toHaveLength(1);
    expect(assistantState(store.getSnapshot().connector, now)).toEqual({ text: "Fehler", tone: "warn" });
    expect(transferLine(store.getSnapshot().connector, now, "2026-11-11")).toEqual({
      text: "Letzte Übertragung fehlgeschlagen",
      warn: true,
    });
    // Opening Einstellungen › KI-Assistenten asks for the connections: that answer says nothing about the snapshot.
    await store.actions.connector.refreshConnections();
    expect(store.getSnapshot().connector.problem).toBe("app");
    server.net.sealThrows = false;
    advance(31 * MINUTE);
    await store.actions.study.addTodo({ text: "Blatt 5 abgeben" });
    await store.background();
    expect(store.getSnapshot().connector.problem).toBeNull();
  });
});

describe("the stand-in's scenarios", () => {
  it("lists a link's known connections, an ended one among them", async () => {
    const { store } = await linked("ended");
    const connections = await store.actions.connector.refreshConnections();
    expect(connections.map((connection) => [connection.client, connection.new, connection.ended !== null])).toEqual([
      ["claude.ai", false, false],
      ["chatgpt.com", true, false],
      ["claude.ai", true, true],
    ]);
  });
});
