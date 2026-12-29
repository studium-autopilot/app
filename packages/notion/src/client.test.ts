import { describe, expect, it } from "vitest";
import { notionClient, type NotionHttp } from "./client";

const client = (http: NotionHttp, deadline = 1000) => {
  const world = { now: 0, slept: [] as number[], deadline };
  return {
    world,
    client: notionClient({
      http,
      sleep: async (ms) => void world.slept.push(ms),
      now: () => world.now,
      get deadline() {
        return world.deadline;
      },
      live: () => undefined,
    }),
  };
};

describe("the time a sync has", () => {
  it("is told to each request, and one that used it up ends the sync for later, not as unreachable", async () => {
    const given: number[] = [];
    const { client: notion, world } = client(async (_request, ms) => {
      given.push(ms);
      world.now += ms;
      return null;
    });
    world.now = 400;
    await expect(notion.find("pages/1")).rejects.toMatchObject({ reason: "later" });
    expect(given).toEqual([600]);
  });

  it("may end early: nothing is asked any more, nor waited for", async () => {
    const { client: notion, world } = client(async () => {
      world.deadline = -Infinity;
      return { status: 429, body: null, retryAfter: 1 };
    });
    await expect(notion.find("pages/1")).rejects.toMatchObject({ reason: "later" });
    expect(world.slept).toEqual([]);
  });

  it("is not blamed for a connection that failed at once", async () => {
    const { client: notion } = client(async () => null);
    await expect(notion.find("pages/1")).rejects.toMatchObject({ reason: "unreachable" });
  });
});
