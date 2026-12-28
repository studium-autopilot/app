import { describe, expect, it } from "vitest";
import { notionBroker, notionHttp, type NotionFetch } from "./notionHttp";

function recording(answerUrl?: string) {
  const sent: { url: string; init: Parameters<NotionFetch>[1] }[] = [];
  const send: NotionFetch = async (url, init) => {
    sent.push({ url, init });
    return { status: 200, url: answerUrl ?? url, headers: { get: () => null }, text: async () => '{"ok":true}' };
  };
  return { sent, send };
}
const token = async () => "ntn_x";

describe("HTTP to Notion", () => {
  it("carries the access only to Notion's API, without cookies or redirects", async () => {
    const { sent, send } = recording();
    const path = "data_sources/1f-2/query?filter_properties=F%C3%A4llig";
    expect(await notionHttp(send, token)({ method: "POST", path, body: {} })).toMatchObject({ body: { ok: true } });
    expect(sent[0]?.url).toBe(`https://api.notion.com/v1/${path}`);
    expect(sent[0]?.init).toMatchObject({ credentials: "omit", redirect: "error" });
    expect(sent[0]?.init.headers.authorization).toBe("Bearer ntn_x");
  });

  it.each(["../oauth/token", "https://example.org", "//example.org", "pages/../../x", "pages/1#x", "pages\\1", ""])(
    "never sends to %s",
    async (path) => {
      const { sent, send } = recording();
      expect(await notionHttp(send, token)({ method: "GET", path })).toBeNull();
      expect(sent).toEqual([]);
    },
  );

  it("counts an answer from another address as none, and sends nothing without an access", async () => {
    const other = recording("https://example.org/");
    expect(await notionHttp(other.send, token)({ method: "GET", path: "pages/1" })).toBeNull();
    const { sent, send } = recording();
    expect(await notionHttp(send, async () => null)({ method: "GET", path: "pages/1" })).toMatchObject({ status: 401 });
    expect(sent).toEqual([]);
  });

  it("asks our server only on its Notion paths, with no access in a header", async () => {
    const { sent, send } = recording();
    const ask = notionBroker("https://mcp.example.org", send);
    expect(await ask("/v1/snapshot", {})).toBeNull();
    await ask("/v1/notion/refresh", { refreshToken: "r" });
    expect(sent.map(({ url }) => url)).toEqual(["https://mcp.example.org/v1/notion/refresh"]);
    expect(sent[0]?.init.headers).toEqual({ "content-type": "application/json" });
  });
});
