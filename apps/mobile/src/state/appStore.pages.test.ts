/** Pages of the student's own an assistant proposed or changed, from the server's listing to Rückgängig (consent 9). */
import { PAGES_HEADER } from "@studium-autopilot/connector/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WEB_PAGE } from "../native/webConnectorPlan";
import { atConsent, closeStores, DEMO_REFRESH_TEST_MS, linked } from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);

const opened = async () => {
  const world = await linked("plan-page");
  await world.store.actions.connector.checkPlanChanges();
  const page = () => world.store.getSnapshot().boards.find((view) => view.board.title === WEB_PAGE.title);
  return { ...world, page };
};

describe("a page an assistant sends", () => {
  it("comes as a proposal with its entries, once, and asks for itself instead of on the line", async () => {
    const { store, server, page } = await opened();
    const upload = server.requests.find((request) => request.method === "PUT" && request.url.endsWith("/v1/snapshot"));
    expect(upload?.headers[PAGES_HEADER]).toBe("1");
    expect(page()).toMatchObject({
      board: { ...WEB_PAGE, id: expect.stringMatching(/^leseliste-[0-9a-z]{5}$/) as string },
      state: "offered",
      from: { client: "claude.ai", kind: "web" },
      onToday: false,
    });
    expect(page()?.entries.map((entry) => entry.values)).toEqual([
      { text: "Mankiw", seiten: 20 },
      { text: "Skript", seiten: 15 },
    ]);
    expect(store.getSnapshot().assistantChanges).toEqual([]);
    expect(server.routes()).toContain("DELETE /v1/plan/planWeb000000000000000");
  });

  it("is not announced nor sent below consent 9", async () => {
    const { store, server } = await atConsent(await linked("connected"), 8);
    await store.actions.connector.refreshConnections();
    expect(server.requests.at(-1)?.headers[PAGES_HEADER]).toBeUndefined();
    expect(store.getSnapshot().connector.consentNotice).toBe(8);
  });
});
