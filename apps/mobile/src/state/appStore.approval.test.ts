/**
 * Approving a sign-in in the app (docs/connector.md › Approving in the app, AGENTS.md rule 10's AI connector rules): the request
 * is read and answered only for a linked device, only at the connector's address, with U only in `Authorization` and K only in a
 * Ja's body, as a code request sends it; Nein sends no K. Each refusal reaches the sheet as its own reason, and a link the server
 * no longer has is forgotten.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { webApprovalToken } from "../native/webConnectorApproval";
import { CONNECTOR_ORIGIN } from "../services/connector/deps";
import { closeStores, DEMO_REFRESH_TEST_MS, linked, open } from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

afterEach(closeStores);

describe("approving a sign-in", () => {
  it("asks nothing before the device has a link: the consent comes first", async () => {
    const { store, server } = await open();
    expect(await store.actions.readApproval(webApprovalToken("web"))).toEqual({ kind: "stop", problem: "unlinked", retryAfter: null });
    expect(await store.actions.answerApproval(webApprovalToken("web"), true)).toEqual({ kind: "stop", problem: "unlinked", retryAfter: null });
    expect(server.requests).toEqual([]);
  });

  it("reads who asks, answers Ja with the link's K in the body and U in Authorization only, and the new connection shows", async () => {
    const { store, env, server, advance } = await linked();
    const token = webApprovalToken("local");
    const before = server.requests.length;
    expect(await store.actions.readApproval(token)).toEqual({
      kind: "request",
      request: { client: "claude.ai", kind: "local", to: null, expiresAt: expect.any(Number) as number, maxConnections: 3, full: false },
    });
    expect(await store.actions.answerApproval(token, true)).toEqual({ kind: "answered" });
    const stored = JSON.parse((await env.secrets.get("connector.link")) ?? "{}") as { id: string; secret: string; key: string };
    const [ask, answer] = server.requests.slice(before);
    for (const request of [ask, answer]) {
      expect(request?.url.startsWith(`${CONNECTOR_ORIGIN}/v1/link/approval`)).toBe(true);
      expect(request?.headers.authorization).toBe(`Bearer ${stored.id}.${stored.secret}`);
      expect(String(request?.body)).not.toContain(stored.secret);
    }
    expect(JSON.parse(ask?.body as string)).toEqual({ token });
    expect(JSON.parse(answer?.body as string)).toEqual({ token, answer: "yes", key: stored.key });
    // Answered once: a second Ja is refused, as the server refuses it.
    expect(await store.actions.answerApproval(token, true)).toEqual({ kind: "stop", problem: "answered", retryAfter: null });
    advance(5_000);
    expect(await store.actions.refreshConnections()).toMatchObject([{ client: "claude.ai", new: true }]);
    // Neither secret reaches the screens' snapshot.
    expect(JSON.stringify(store.getSnapshot().connector)).not.toContain(stored.key);
  });

  it("Nein sends no K; each refusal comes back as its reason; a link the server lost is forgotten", async () => {
    const { store, server } = await linked();
    expect(await store.actions.answerApproval(webApprovalToken("web"), false)).toEqual({ kind: "answered" });
    expect(JSON.parse(server.requests.at(-1)?.body as string)).toEqual({ token: webApprovalToken("web"), answer: "no" });
    const stop = (problem: string) => ({ kind: "stop", problem, retryAfter: null });
    expect(await store.actions.readApproval(webApprovalToken("expired"))).toEqual(stop("expired"));
    expect(await store.actions.readApproval(webApprovalToken("answered"))).toEqual(stop("answered"));
    expect(await store.actions.readApproval("A".repeat(64))).toEqual(stop("invalid"));
    expect(await store.actions.readApproval(webApprovalToken("full"))).toMatchObject({ kind: "request", request: { full: true } });
    expect(await store.actions.answerApproval(webApprovalToken("full"), true)).toEqual(stop("full"));
    server.net.offline = true;
    expect(await store.actions.readApproval(webApprovalToken("to"))).toEqual(stop("offline"));
    server.net.offline = false;
    // The link deleted on the server behind the app's back (its janitor after 30 days): 404, and the app forgets it.
    const authorization = server.requests.at(-1)?.headers.authorization ?? "";
    expect((await server.deps.http({ method: "DELETE", url: `${CONNECTOR_ORIGIN}/v1/link`, headers: { authorization } }))?.status).toBe(204);
    expect(await store.actions.readApproval(webApprovalToken("to"))).toEqual(stop("gone"));
    expect(store.getSnapshot().connector.linked).toBe(false);
    expect(await store.actions.readApproval(webApprovalToken("to"))).toEqual(stop("unlinked"));
  });
});
