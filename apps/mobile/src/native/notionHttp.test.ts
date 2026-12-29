import { describe, expect, it } from "vitest";
import { formOf, notionBroker, notionHttp, type NotionFetch } from "./notionHttp";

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
    expect(await notionHttp(send, token)({ method: "POST", path, body: {} }, 1000)).toMatchObject({
      body: { ok: true },
    });
    expect(sent[0]?.url).toBe(`https://api.notion.com/v1/${path}`);
    expect(sent[0]?.init).toMatchObject({ credentials: "omit", redirect: "error" });
    expect(sent[0]?.init.headers.authorization).toBe("Bearer ntn_x");
  });

  it.each(["../oauth/token", "https://example.org", "//example.org", "pages/../../x", "pages/1#x", "pages\\1", ""])(
    "never sends to %s",
    async (path) => {
      const { sent, send } = recording();
      expect(await notionHttp(send, token)({ method: "GET", path }, 1000)).toBeNull();
      expect(sent).toEqual([]);
    },
  );

  it("sends a file as a form with its bytes untouched", async () => {
    const { sent, send } = recording();
    const bytes = Uint8Array.from([0, 255, 13, 10, 45, 45]);
    const file = { name: 'Übung "1".pdf', type: "application/pdf", bytes };
    await notionHttp(send, token)({ method: "POST", path: "file_uploads/1f-2/send", file }, 1000);
    const { headers, body } = sent[0]?.init ?? {};
    // React Native's type of a form has no `get`; this runs on Node's.
    const form = (await new Response(body, { headers }).formData()) as unknown as Map<string, File>;
    const got = form.get("file") as File;
    expect([got.name, got.type]).toEqual(["Übung _1_.pdf", "application/pdf"]);
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(bytes);
    expect(form.has("part_number")).toBe(false);
    const part = formOf({ ...file, part: 3 });
    const third = (await new Response(part.body, {
      headers: { "content-type": part.type },
    }).formData()) as unknown as Map<string, unknown>;
    expect(third.get("part_number")).toBe("3");
    expect(new Uint8Array(await (third.get("file") as File).arrayBuffer())).toEqual(bytes);
  });

  it("sends a file whole that holds the mark of another request", async () => {
    const mark = /boundary=(.+)/.exec(formOf({ name: "a.txt", type: "text/plain", bytes: new Uint8Array() }).type)?.[1];
    const bytes = new TextEncoder().encode(`before\r\n--${mark}--\r\nafter`);
    const form = formOf({ name: "a.txt", type: "text/plain", bytes });
    const got = (await new Response(form.body, {
      headers: { "content-type": form.type },
    }).formData()) as unknown as Map<string, File>;
    expect(new Uint8Array(await (got.get("file") as File).arrayBuffer())).toEqual(bytes);
  });

  it("ends a request with the time it is given, also where the platform lets it run on", async () => {
    const never: NotionFetch = () => new Promise(() => undefined);
    expect(await notionHttp(never, token)({ method: "GET", path: "pages/1" }, 20)).toBeNull();
    const file = { name: "a.pdf", type: "application/pdf", bytes: new Uint8Array(1000) };
    const upload = { method: "POST", path: "file_uploads/1f-2/send", file } as const;
    expect(await notionHttp(never, token)(upload, 20)).toBeNull();
    const end = new AbortController();
    const asked = notionHttp(never, token, [end.signal])({ method: "GET", path: "pages/1" }, Infinity);
    end.abort();
    expect(await asked).toBeNull();
  });

  it("counts the wait for the Keychain towards the time, and lets go of it when the sync ends", async () => {
    const { sent, send } = recording();
    let release = () => undefined as void;
    const slow = () => new Promise<string>((resolve) => (release = () => resolve("ntn_x")));
    expect(await notionHttp(send, slow)({ method: "GET", path: "pages/1" }, 20)).toBeNull();
    release();
    const end = new AbortController();
    const asked = notionHttp(send, slow, [end.signal])({ method: "GET", path: "pages/1" }, Infinity);
    end.abort();
    expect(await asked).toBeNull();
    release();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(sent).toEqual([]);
    const locked = () => Promise.reject(new Error("keychain"));
    await expect(notionHttp(send, locked)({ method: "GET", path: "pages/1" }, 1000)).rejects.toThrow("keychain");
  });

  it("counts an answer from another address as none, and sends nothing without an access", async () => {
    const other = recording("https://example.org/");
    expect(await notionHttp(other.send, token)({ method: "GET", path: "pages/1" }, 1000)).toBeNull();
    const { sent, send } = recording();
    expect(await notionHttp(send, async () => null)({ method: "GET", path: "pages/1" }, 1000)).toMatchObject({
      status: 401,
    });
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
