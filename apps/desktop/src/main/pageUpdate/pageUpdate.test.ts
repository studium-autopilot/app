import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { serveExport } from "../protocol";
import { checkPageUpdate } from "./check";
import { createPageLoader } from "./loader";
import { createPageStore } from "./store";

const pair = () =>
  generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
const OURS = pair();
const STRANGERS = pair();
const SITE = "https://updates.example.org";
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

/** What the built-in page and the site hold. */
const BUILT_IN = { "index.html": "built-in", "_expo/static/js/web/[code]-1.js": "the same in both" };
let root = "";
let site: Map<string, Response | (() => Response)>;
let asked: string[];
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "sa-page-update-"));
  for (const [path, text] of Object.entries(BUILT_IN)) {
    mkdirSync(join(root, "web", path, ".."), { recursive: true });
    writeFileSync(join(root, "web", path), text);
  }
  site = new Map();
  asked = [];
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

interface Made {
  id?: number;
  day?: number;
  files?: Record<string, string>;
  key?: string;
  platform?: string;
  runtime?: string;
  size?: number;
  change?: (text: string) => string;
}
/** Puts a signed package on the site, as the release script does. */
function publish({
  id = 1,
  day = 1,
  files = {},
  key = OURS.privateKey,
  platform = "windows",
  runtime = "w2.0.0",
  size,
  change = (text) => text,
}: Made) {
  const all: Record<string, string> = { ...BUILT_IN, "index.html": `fix ${id}`, ...files };
  const name = `00000000-0000-4000-8000-${String(id).padStart(12, "0")}`;
  const text = JSON.stringify({
    id: name,
    platform,
    runtimeVersion: runtime,
    createdAt: new Date(Date.UTC(2027, 0, day)).toISOString(),
    files: Object.entries(all).map(([path, body]) => ({ path, sha256: sha(body), size: size ?? body.length })),
  });
  const signature = `sig="${sign("sha256", Buffer.from(text), key).toString("base64")}", keyid="main", alg="rsa-v1_5-sha256"`;
  const at = `${SITE}/runtime-w2.0.0`;
  site.set(`${at}/manifest.json`, () => new Response(change(text), { headers: { "expo-signature": signature } }));
  for (const [path, body] of Object.entries(all))
    site.set(`${at}/${name}/${path.split("/").map(encodeURIComponent).join("/")}`, () => new Response(body));
  return name;
}
const fileOf = (id: string, path = "index.html") => `${SITE}/runtime-w2.0.0/${id}/${path}`;

/** The app's next start. */
function start(runtime = "w2.0.0") {
  const trust = { certificate: OURS.publicKey, runtime };
  const store = createPageStore(join(root, "page-update"), join(root, "web"), trust);
  const check = () =>
    checkPageUpdate({
      fetch: async (url) => {
        asked.push(url);
        const answer = site.get(url);
        return typeof answer === "function" ? answer() : (answer ?? new Response(null, { status: 404 }));
      },
      site: SITE,
      userAgent: "StudiumAutopilot/2.0.0-windows",
      trust,
      store,
    });
  const shown = async () => {
    const page = await store.choose();
    return page && { ...page, text: Buffer.from(page.files.get("index.html") ?? []).toString() };
  };
  return { ...store, check, shown };
}

describe("urgent fixes of the page", () => {
  it("downloads what the built-in page doesn't have, and shows the fix from the next window on", async () => {
    const id = publish({});
    const app = start();
    expect(await app.shown()).toBeNull();
    expect(await app.check()).toBe("ready");
    expect(asked).toEqual([`${SITE}/runtime-w2.0.0/manifest.json`, fileOf(id)]);
    const page = await start().shown();
    expect(page?.text).toBe("fix 1");
    expect(page?.files.size).toBe(2);
    expect(await app.check()).toBe("kept");
  });

  it("asks once and keeps the built-in page while nothing is published", async () => {
    expect(await start().check()).toBe("none");
    expect(asked).toHaveLength(1);
    expect(await start().shown()).toBeNull();
  });

  it.each<[string, Made]>([
    ["another key", { key: STRANGERS.privateKey }],
    ["a changed byte", { change: (text) => text.replace("2027-01-01", "2028-01-01") }],
    ["the phones' package", { platform: "ios" }],
    ["another version", { runtime: "w2.0.1" }],
    ["a file larger than the site takes", { size: 26 * 1024 * 1024 }],
    ["more than one fix may download", { size: 20 * 1024 * 1024, files: { "a.js": "a", "b.js": "b" } }],
  ])("refuses %s before it downloads any file", async (_what, made) => {
    publish(made);
    expect(await start().check()).toBe("refused");
    expect(asked).toHaveLength(1);
    expect(await start().shown()).toBeNull();
  });

  it("follows no redirect and takes no answer over the limit", async () => {
    const manifest = `${SITE}/runtime-w2.0.0/manifest.json`;
    site.set(manifest, new Response(null, { status: 302, headers: { location: "https://elsewhere.example/" } }));
    expect(await start().check()).toBe("failed");
    site.set(manifest, new Response("x".repeat(1024 * 1024 + 1)));
    expect(await start().check()).toBe("failed");
    expect(asked).toEqual([manifest, manifest]);
  });

  it("goes on after a cut download with what is missing", async () => {
    const id = publish({ files: { "a.js": "first", "b.js": "second" } });
    site.set(fileOf(id, "b.js"), () => new Response("seco"));
    expect(await start().check()).toBe("failed");
    expect(await start().shown()).toBeNull();
    site.set(fileOf(id, "b.js"), () => new Response("second"));
    asked = [];
    expect(await start().check()).toBe("ready");
    expect(asked.slice(1)).toEqual([fileOf(id, "b.js")]);
    expect((await start().shown())?.text).toBe("fix 1");
  });

  it("never goes back to an older package, though we signed it", async () => {
    publish({ id: 2, day: 5 });
    await start().check();
    publish({ id: 1, day: 4 });
    expect(await start().check()).toBe("kept");
    expect((await start().shown())?.text).toBe("fix 2");
  });

  it("doesn't show a package whose file was changed on the disk", async () => {
    publish({});
    await start().check();
    writeFileSync(join(root, "page-update/files", sha("fix 1")), "evil!");
    expect(await start().shown()).toBeNull();
  });

  it("after a crash goes to the fix before or the built-in page, and never takes the package again", async () => {
    publish({ id: 1 });
    await start().check();
    const good = start();
    good.drawn((await good.shown())!.id);
    publish({ id: 2, day: 2 });
    await good.check();
    const app = start();
    const bad = await app.shown();
    expect(bad?.text).toBe("fix 2");
    app.failed(bad!.id);
    expect((await app.shown())?.text).toBe("fix 1");
    expect(await start().check()).toBe("kept");
    publish({ id: 2, day: 3 });
    expect(await start().check()).toBe("kept");
    expect((await start().shown())?.text).toBe("fix 1");
  });

  it("gives up a package that showed nothing twice, but not one that did in between", async () => {
    const id = publish({});
    await start().check();
    expect((await start().shown())?.text).toBe("fix 1");
    const second = start();
    await second.shown();
    second.drawn(id);
    expect([(await start().shown())?.text, (await start().shown())?.text]).toEqual(["fix 1", "fix 1"]);
    expect(await start().shown()).toBeNull();
  });

  it("drops everything when the Store brings another version", async () => {
    publish({});
    await start().check();
    expect(await start("w2.0.1").shown()).toBeNull();
    expect(readdirSync(join(root, "page-update/files"))).toEqual([]);
  });

  it("keeps two packages and no file they don't need", async () => {
    for (const id of [1, 2, 3]) {
      publish({ id, day: id });
      expect(await start().check()).toBe("ready");
    }
    expect(readdirSync(join(root, "page-update/packages"))).toHaveLength(2);
    expect(readdirSync(join(root, "page-update/files")).sort()).toEqual([sha("fix 2"), sha("fix 3")].sort());
  });

  it("starts with the built-in page when its own notes are damaged", async () => {
    publish({});
    await start().check();
    writeFileSync(join(root, "page-update/state.json"), "{");
    expect(await start().shown()).toBeNull();
    expect(await start().check()).toBe("ready");
    expect(JSON.parse(readFileSync(join(root, "page-update/state.json"), "utf8")).runtime).toBe("w2.0.0");
  });

  it("serves the fix under the built-in page's rules", async () => {
    publish({ files: { "a.js": "1" } });
    await start().check();
    const page = await start().shown();
    const net = { fetch: async () => Promise.reject(new Error("the built-in page was asked for")) };
    const serve = serveExport(join(root, "web"), net, false, () => page!.files);
    const get = async (path: string) => {
      const answer = await serve(new Request(`app://studium${path}`));
      return [answer.status, answer.headers.get("content-type"), await answer.text()];
    };
    expect(await get("/termine")).toEqual([200, "text/html; charset=utf-8", "fix 1"]);
    expect(await get("/a.js")).toEqual([200, "text/javascript; charset=utf-8", "1"]);
    expect(await get("/_expo/static/js/web/%5Bcode%5D-1.js")).toMatchObject([200, {}, "the same in both"]);
    expect((await get("/b.js"))[0]).toBe(404);
    expect((await get("/?saDemo=1"))[0]).toBe(404);
    const answer = await serve(new Request("app://studium/"));
    expect(answer.headers.get("content-security-policy")).toContain("default-src 'self'");
  });

  /** The window of one start, with the page's own words and its crashes. */
  async function open(source: { site: string; certificate: string } | null) {
    const log: string[] = [];
    let gone: (event: unknown, details: { reason: string }) => void = () => undefined;
    const loads: (string | null)[] = [];
    const page = createPageLoader({
      source,
      folder: join(root, "page-update"),
      builtIn: join(root, "web"),
      version: "2.0.0",
      userAgent: "StudiumAutopilot/2.0.0-windows",
      fetch: async (url) => {
        asked.push(url);
        const answer = site.get(url);
        return typeof answer === "function" ? answer() : new Response(null, { status: 404 });
      },
      log: (line) => log.push(line),
    });
    const contents = { on: (_name: string, run: typeof gone) => void (gone = run) } as never;
    await page.open(contents, async () => {
      const index = page.files()?.get("index.html");
      loads.push(index ? Buffer.from(index).toString() : null);
    });
    const crash = async (reason: string) => {
      gone({}, { reason });
      await new Promise((resolve) => setImmediate(resolve));
    };
    return { page, loads, log, crash };
  }

  it("shows the fix at the next start, and after a crash the built-in page at once", async () => {
    publish({});
    const source = { site: SITE, certificate: OURS.publicKey };
    const first = await open(source);
    expect([first.loads, first.page.madeAt()]).toEqual([[null], null]);
    const second = await open(source);
    expect([second.loads, second.page.madeAt()]).toEqual([["fix 1"], Date.UTC(2027, 0, 1)]);
    second.page.drawn();
    await second.crash("killed");
    expect(second.loads).toEqual(["fix 1"]);
    await second.crash("crashed");
    expect(second.loads).toEqual(["fix 1", null]);
    await second.crash("crashed");
    expect(second.loads).toHaveLength(2);
    expect((await open(source)).loads).toEqual([null]);
  });

  it("asks nothing and keeps no folder in a build without a source", async () => {
    publish({});
    expect((await open(null)).loads).toEqual([null]);
    expect(asked).toEqual([]);
    expect(readdirSync(root)).toEqual(["web"]);
  });
});
