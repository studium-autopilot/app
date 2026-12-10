import { beforeEach, describe, expect, it, vi } from "vitest";
import { postJson } from "./expoTransport";

const sent = vi.hoisted((): { url: string; init: Record<string, unknown> }[] => []);

// Node has no expo/fetch; the stand-in records what postJson asks of it.
vi.mock("expo/fetch", () => ({
  fetch: async (url: string, init: Record<string, unknown>) => (sent.push({ url, init }), { status: 201 }),
}));

describe("postJson", () => {
  beforeEach(() => void sent.splice(0));

  it("posts over HTTPS without cookies and without following a redirect", async () => {
    expect(await postJson("https://studium.example/v1/wunsch", "{}")).toBe(201);
    expect(sent[0]?.init).toMatchObject({ method: "POST", credentials: "omit", redirect: "error", body: "{}" });
  });

  it("sends nothing to an address that isn't HTTPS", async () => {
    await expect(postJson("http://studium.example/v1/wunsch", "{}")).rejects.toThrow("https only");
    expect(sent).toHaveLength(0);
  });
});
