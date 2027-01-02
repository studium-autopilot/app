import { describe, expect, it, vi } from "vitest";
import { basicAuthorization, mirrorHttp, parseMirrorAddress, type MirrorFetch } from "./mirrorHttp";
import { createWebMirror } from "./webMirror";

const ADDRESS = "https://dav.example.org/ablage/";
const AUTH = async () => basicAuthorization("student", "geheim");
const SHA = "a".repeat(64);

function recording(answer: Partial<Awaited<ReturnType<MirrorFetch>>> | Error = {}) {
  const calls: { url: string; init: Parameters<MirrorFetch>[1] }[] = [];
  const send: MirrorFetch = async (url, init) => {
    calls.push({ url, init });
    if (answer instanceof Error) throw answer;
    return { status: 200, url, text: async () => "", ...answer };
  };
  return { calls, send };
}

describe("parseMirrorAddress", () => {
  it("takes an https folder address and gives it a trailing slash", () => {
    expect(parseMirrorAddress(" https://DAV.example.org/ablage ")).toBe(ADDRESS);
    expect(parseMirrorAddress("https://dav.example.org")).toBe("https://dav.example.org/");
    expect(parseMirrorAddress("https://dav.example.org:8443/remote.php/dav/files/me/")).toBe(
      "https://dav.example.org:8443/remote.php/dav/files/me/",
    );
    expect(parseMirrorAddress("https://dav.example.org:443/x")).toBe("https://dav.example.org/x/");
    expect(parseMirrorAddress("https://box.tail1234.ts.net/Meine%20Ablage")).toBe(
      "https://box.tail1234.ts.net/Meine%20Ablage/",
    );
  });

  it("refuses http, credentials in the address, a query, dot segments and anything that isn't a host", () => {
    for (const text of [
      "http://dav.example.org/",
      "https://student:geheim@dav.example.org/",
      "https://dav.example.org@evil.example/",
      "https://dav.example.org/a?x=1",
      "https://dav.example.org/a#b",
      "https://dav.example.org/a/../b",
      "https://dav.example.org/a/./b",
      "https://dav.example.org/a/%2e%2e/b",
      "https://dav.example.org/a/%2E./b",
      "https://dav.example.org/a/%2e/b",
      "https://dav.example.org/a%2Fb/",
      "https://dav.example.org/a%5cb/",
      "https://dav.example.org/a%00b/",
      "https://dav.example.org\\evil.example/",
      "https://dav.example.org/mit leerzeichen",
      "https://dav.example.org:99999/",
      "https:///x",
      "ftp://dav.example.org/",
      "dav.example.org",
    ]) {
      expect(parseMirrorAddress(text), text).toBeNull();
    }
  });

  it("spells each folder's escapes one way: unreserved characters decoded, the rest in upper case", () => {
    expect(parseMirrorAddress("https://dav.example.org/%41blage/meine%c3%a4%2etxt")).toBe(
      "https://dav.example.org/Ablage/meine%C3%A4.txt/",
    );
  });
});

describe("basicAuthorization", () => {
  it("refuses a user name with a colon or a control character, which the server would split or misread", () => {
    expect(basicAuthorization("stu:dent", "geheim")).toBeNull();
    expect(basicAuthorization("stu\ndent", "geheim")).toBeNull();
    expect(basicAuthorization("student", "ge:heim")).toBe(
      `Basic ${Buffer.from("student:ge:heim", "utf8").toString("base64")}`,
    );
  });
});

describe("mirrorHttp", () => {
  it("sends only below studium-autopilot/ to the paths the mirror writes, without cookies and without following a redirect", async () => {
    const { calls, send } = recording();
    const http = mirrorHttp(ADDRESS, AUTH, send);
    for (const path of ["", "blobs/", `blobs/${SHA}`, "manifest.json", "probe-x1.txt"]) {
      expect(await http({ method: "HEAD", path }), path).toEqual({ status: 200, body: "" });
    }
    for (const path of [
      "../x",
      "blobs/../manifest.json",
      `blobs/${SHA.toUpperCase()}`,
      "blobs/abc",
      "other.json",
      "/manifest.json",
      "manifest.json?x",
      "https://evil.example/",
    ]) {
      expect(await http({ method: "PUT", path, body: "x" }), path).toBeNull();
    }
    expect(calls.map((call) => call.url)).toEqual([
      `${ADDRESS}studium-autopilot/`,
      `${ADDRESS}studium-autopilot/blobs/`,
      `${ADDRESS}studium-autopilot/blobs/${SHA}`,
      `${ADDRESS}studium-autopilot/manifest.json`,
      `${ADDRESS}studium-autopilot/probe-x1.txt`,
    ]);
    for (const call of calls) {
      expect(call.init).toMatchObject({
        credentials: "omit",
        redirect: "error",
        headers: { authorization: "Basic c3R1ZGVudDpnZWhlaW0=" },
      });
    }
  });

  it("sends nothing to an address the parser wouldn't give, or without a password", async () => {
    const { calls, send } = recording();
    expect(
      await mirrorHttp("http://dav.example.org/", AUTH, send)({ method: "GET", path: "manifest.json" }),
    ).toBeNull();
    expect(
      await mirrorHttp("https://dav.example.org/ablage", AUTH, send)({ method: "GET", path: "manifest.json" }),
    ).toBeNull();
    expect(await mirrorHttp(ADDRESS, async () => null, send)({ method: "GET", path: "manifest.json" })).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("counts an answer from another address, a redirect and a network failure as none", async () => {
    const moved = recording({ url: "https://evil.example/studium-autopilot/manifest.json" });
    expect(await mirrorHttp(ADDRESS, AUTH, moved.send)({ method: "GET", path: "manifest.json" })).toBeNull();
    const server = createWebMirror("up", { address: ADDRESS, user: "student", password: "geheim" });
    server.state = "redirect";
    expect(await mirrorHttp(ADDRESS, AUTH, server.fetch)({ method: "GET", path: "manifest.json" })).toBeNull();
    server.state = "offline";
    expect(await mirrorHttp(ADDRESS, AUTH, server.fetch)({ method: "GET", path: "manifest.json" })).toBeNull();
  });

  it("reads the password at each request, and the UTF-8 of user and password", async () => {
    let reads = 0;
    const { calls, send } = recording();
    const http = mirrorHttp(ADDRESS, async () => (reads++, basicAuthorization("jürgen", "pässwort")), send);
    await http({ method: "HEAD", path: "" });
    await http({ method: "HEAD", path: "" });
    expect(reads).toBe(2);
    expect(calls[0]?.init.headers.authorization).toBe(
      `Basic ${Buffer.from("jürgen:pässwort", "utf8").toString("base64")}`,
    );
  });

  it("tells the size a HEAD names, and none when the server names none or would compress", async () => {
    const head = (headers: Record<string, string>) => {
      const { send } = recording({ headers: { get: (name) => headers[name] ?? null } });
      return mirrorHttp(ADDRESS, AUTH, send)({ method: "HEAD", path: `blobs/${SHA}` });
    };
    expect(await head({ "content-length": "12" })).toEqual({ status: 200, body: "", size: 12 });
    expect(await head({ "content-length": "12", "content-encoding": "gzip" })).toEqual({ status: 200, body: "" });
    expect(await head({})).toEqual({ status: 200, body: "" });
  });

  it("works against the stand-in server: folders, a blob, the manifest, and a wrong password is a 401", async () => {
    const server = createWebMirror("up", { address: ADDRESS, user: "student", password: "geheim" });
    const http = mirrorHttp(ADDRESS, AUTH, server.fetch);
    expect(await http({ method: "PUT", path: `blobs/${SHA}`, body: new Uint8Array([1, 2]) })).toEqual({
      status: 409,
      body: "",
    });
    expect((await http({ method: "MKCOL", path: "" }))?.status).toBe(201);
    expect((await http({ method: "MKCOL", path: "blobs/" }))?.status).toBe(201);
    expect((await http({ method: "PUT", path: `blobs/${SHA}`, body: new Uint8Array([1, 2]) }))?.status).toBe(201);
    expect(
      (await http({ method: "PUT", path: "manifest.json", body: "{}", contentType: "application/json" }))?.status,
    ).toBe(201);
    expect(await http({ method: "GET", path: "manifest.json" })).toEqual({ status: 200, body: "{}" });
    expect(
      (
        await mirrorHttp(
          ADDRESS,
          async () => basicAuthorization("student", "falsch"),
          server.fetch,
        )({ method: "HEAD", path: "" })
      )?.status,
    ).toBe(401);
  });

  it("still takes an address stored with lower-case escapes, and sends it in the one spelling", async () => {
    const { calls, send } = recording();
    expect(await mirrorHttp("https://dav.example.org/meine%c3%a4/", AUTH, send)({ method: "HEAD", path: "" })).toEqual({
      status: 200,
      body: "",
    });
    expect(calls.map((call) => call.url)).toEqual(["https://dav.example.org/meine%C3%A4/studium-autopilot/"]);
  });

  it("cancels the body nobody reads, and gives up on a GET's body that stalls past the time limit", async () => {
    let cancelled = 0;
    const body = { cancel: async () => void cancelled++ };
    const put = recording({ body });
    expect(await mirrorHttp(ADDRESS, AUTH, put.send)({ method: "PUT", path: "manifest.json", body: "{}" })).toEqual({
      status: 200,
      body: "",
    });
    expect(cancelled).toBe(1);
    vi.useFakeTimers();
    try {
      const stalled = recording({ text: () => new Promise<string>(() => undefined) });
      const answer = mirrorHttp(ADDRESS, AUTH, stalled.send)({ method: "GET", path: "manifest.json" });
      await vi.advanceTimersByTimeAsync(20_000);
      expect(await answer).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("stops a request when the push's deadline passes", async () => {
    const deadline = new AbortController();
    deadline.abort();
    const { calls, send } = recording();
    expect(await mirrorHttp(ADDRESS, AUTH, send)({ method: "HEAD", path: "", signal: deadline.signal })).toBeNull();
    expect(calls).toHaveLength(0);
  });
});
