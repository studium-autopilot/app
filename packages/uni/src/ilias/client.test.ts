import { describe, expect, it } from "vitest";
import subscription from "../../fixtures/ilias-pages/calendar-subscription.html?raw";
import calendar from "../../fixtures/ilias-pages/calendar.html?raw";
import course from "../../fixtures/ilias-pages/course.html?raw";
import folder from "../../fixtures/ilias-pages/folder.html?raw";
import iliasLogin from "../../fixtures/ilias-pages/ilias-login.html?raw";
import memberships from "../../fixtures/ilias-pages/memberships.html?raw";
import otherAccount from "../../fixtures/ilias-pages/other-account.html?raw";
import { fakeSession, html, redirect, routes, type FakeReply, type FakeServer, type SentRequest } from "../http/fakeTransport";
import { queryParam } from "../http/url";
import type { LoginAttempt } from "../login/attempt";
import { containerTarget, containerUrl, createIliasClient, dispositionFileName } from "./client";
import type { ContainerItem } from "./items";
import { POOL, poolRows, videoRow, withPageHeader, withPoolRows } from "./testing";

const I = "https://ovidius.uni-tuebingen.de";
const PDF: FakeReply = { status: 200, headers: { "content-type": "application/pdf" }, body: "%PDF-1.7 data" };
const OK: LoginAttempt = { kind: "done", outcome: { kind: "ok", passwordSent: true } };

/** ILIAS behind a login: every page answers with the login page until `state.in` is set. */
function ilias(pages: Record<string, FakeReply | FakeServer>, loginWorks = true) {
  const state = { in: false, logins: 0 };
  const table = routes(pages);
  const server: FakeServer = (request: SentRequest) => (state.in ? table(request) : html(iliasLogin));
  const { session, transport } = fakeSession(server);
  const logIn = async (): Promise<LoginAttempt> => {
    state.logins++;
    await Promise.resolve();
    if (!loginWorks) return { kind: "done", outcome: { kind: "rejected" } };
    state.in = true;
    return OK;
  };
  const client = createIliasClient({ session, logIn, today: () => "2026-10-16" });
  return { client, state, transport };
}

describe("createIliasClient", () => {
  it("logs in only when ILIAS shows its login page, then retries the request", async () => {
    const { client, state } = ilias({ "GET ovidius.uni-tuebingen.de/ilias.php": html(memberships) });
    const result = await client.memberships();
    expect([result.kind, state.logins]).toEqual(["ok", 1]);
    expect((await client.memberships()).kind).toBe("ok");
    expect(state.logins).toBe(1);
  });

  it("shares one login between concurrent requests", async () => {
    const { client, state } = ilias({ "GET ovidius.uni-tuebingen.de/ilias.php": html(folder) });
    const results = await Promise.all([1, 2, 3].map(() => client.container({ refId: "2000100", type: "fold" })));
    expect(results.map((r) => r.kind)).toEqual(["ok", "ok", "ok"]);
    expect(state.logins).toBe(1);
  });

  it("returns the failed login for this and every later request, without trying again", async () => {
    const { client, state, transport } = ilias({}, false);
    expect(await client.memberships()).toEqual({ kind: "login-failed", attempt: { kind: "done", outcome: { kind: "rejected" } } });
    const sent = transport.sent.length;
    expect((await client.container({ refId: "1", type: "fold" })).kind).toBe("login-failed");
    expect([state.logins, transport.sent.length]).toEqual([1, sent]);
  });

  it("gives up after two logins that didn't help", async () => {
    const { session } = fakeSession(() => html(iliasLogin));
    let logins = 0;
    const client = createIliasClient({ session, logIn: async () => (logins++, OK), today: () => "2026-10-16" });
    expect((await client.memberships()).kind).toBe("login");
    expect((await client.memberships()).kind).toBe("login");
    expect(logins).toBe(2);
  });

  it("reports 429 and 5xx as unavailable with Retry-After", async () => {
    const { client, state } = ilias({ "GET ovidius.uni-tuebingen.de/ilias.php": { status: 503, headers: { "retry-after": "120" }, body: "" } });
    state.in = true;
    expect(await client.memberships()).toEqual({ kind: "unavailable", status: 503, retryAfterSeconds: 120 });
  });

  it("follows the content tab before reading a container", async () => {
    const info = course.replace('<li id="tab_view_content" class="active"', '<li id="tab_view_content" class=""');
    const { client, state, transport } = ilias({
      "GET ovidius.uni-tuebingen.de/ilias.php": (r) => html(/cmd=view/.test(r.url) ? course : info),
    });
    state.in = true;
    const result = await client.container({ refId: "2000001", type: "crs" });
    expect(result.kind).toBe("ok");
    expect(transport.sent.map((r) => r.url)).toEqual([`${I}/ilias.php?baseClass=ilrepositorygui&ref_id=2000001`,
      `${I}/ilias.php?baseClass=ilrepositorygui&cmdNode=yt:ni&cmdClass=ilObjCourseGUI&cmd=view&ref_id=2000001`]);
  });

  it("follows the content tab and both session switches: three pages after the first", async () => {
    const info = course.replace('<li id="tab_view_content" class="active"', '<li id="tab_view_content" class=""');
    const link = (query: string) => course.replace("</body>", `<a href="ilias.php?ref_id=2000001&${query}">mehr</a></body>`);
    const { client, state, transport } = ilias({
      "GET ovidius.uni-tuebingen.de/ilias.php": (r) =>
        html(/crs_prev_sess/.test(r.url) ? course : /crs_next_sess/.test(r.url) ? link("crs_prev_sess=1") : /cmd=view/.test(r.url) ? link("crs_next_sess=1") : info),
    });
    state.in = true;
    expect((await client.container({ refId: "2000001", type: "crs" })).kind).toBe("ok");
    expect(transport.sent.map((r) => r.url).at(-1)).toBe(`${I}/ilias.php?ref_id=2000001&crs_prev_sess=1`);
    expect(transport.sent).toHaveLength(4);
  });

  it("downloads files; an HTML answer means an expired session (retry once) or no file", async () => {
    const file = { kind: "file", type: "file", refId: "7", id: "7", extension: "pdf", url: `${I}/ilias.php?cmd=sendfile&ref_id=7` } as ContainerItem;
    const { client, state, transport } = ilias({ "GET ovidius.uni-tuebingen.de/ilias.php": (r) => (/sendfile/.test(r.url) ? PDF : html(folder)) });
    expect(await client.download(file, { destination: "tmp/7", maxBytes: 100_000 })).toMatchObject({ kind: "ok", bytes: 13, contentType: "application/pdf" });
    expect([state.logins, transport.files.get("tmp/7")]).toEqual([1, "%PDF-1.7 data"]);
    const page = ilias({ "GET ovidius.uni-tuebingen.de/ilias.php": html(folder) });
    page.state.in = true;
    expect(await page.client.download(file, { destination: "tmp/8", maxBytes: 100_000 })).toEqual({ kind: "not-a-file", status: 200 });
    expect(await client.download({ ...file, kind: "folder", type: "fold" }, { destination: "x", maxBytes: 1 })).toEqual({ kind: "not-downloadable" });
  });

  it("takes an HTML file that arrives as ILIAS's login page for an expired session, logs in and fetches it again", async () => {
    const item = { kind: "file", type: "file", refId: "8", id: "8", extension: "html", url: `${I}/ilias.php?cmd=sendfile&ref_id=8` } as ContainerItem;
    const state = { in: false, logins: 0 };
    const { session, transport } = fakeSession((request) => {
      if (/login\.php/.test(request.url)) return html(iliasLogin);
      if (!state.in) return /sendfile/.test(request.url) ? redirect(`${I}/login.php?target=file_8`) : html(iliasLogin);
      return /sendfile/.test(request.url) ? html("<html><body>Glossar</body></html>") : html(folder);
    });
    const logIn = async (): Promise<LoginAttempt> => (state.logins++, (state.in = true), OK);
    const client = createIliasClient({ session, logIn, today: () => "2026-10-16" });
    expect(await client.download(item, { destination: "tmp/h", maxBytes: 100_000 })).toMatchObject({ kind: "ok", url: item.url });
    expect([state.logins, transport.files.get("tmp/h")]).toEqual([1, "<html><body>Glossar</body></html>"]);
  });

  it("tries the login again after one that failed for the network, never after a rejection", async () => {
    const { session } = fakeSession(() => html(iliasLogin));
    const outcomes: LoginAttempt[] = [
      { kind: "done", outcome: { kind: "unavailable", passwordSent: false, step: "start", status: null, error: "vpn-required", trace: "" } },
      { kind: "done", outcome: { kind: "rejected" } },
    ];
    let logins = 0;
    const client = createIliasClient({ session, logIn: async () => outcomes[logins++] ?? OK, today: () => "2026-10-16" });
    expect(await client.memberships()).toMatchObject({ kind: "login-failed", attempt: { outcome: { kind: "unavailable" } } });
    expect(await client.memberships()).toMatchObject({ kind: "login-failed", attempt: { outcome: { kind: "rejected" } } });
    expect(await client.memberships()).toMatchObject({ kind: "login-failed", attempt: { outcome: { kind: "rejected" } } });
    expect(logins).toBe(2);
  });

  it("finds the calendar feed link through the subscription modal", async () => {
    const { client } = ilias({
      "GET ovidius.uni-tuebingen.de/ilias.php": (r) => html(/getModalForSubscription/.test(r.url) ? subscription : calendar),
    });
    expect(await client.calendarFeedUrl()).toMatchObject({ kind: "ok",
      value: `${I}/calendar.php?client_id=pr02&token=Erfunden0Schluessel0fuer0Tests0x&limited=1` });
  });

  it("logs out with the metabar link and clears the cookies", async () => {
    const { client, state, transport } = ilias({ "GET ovidius.uni-tuebingen.de/ilias.php": html(otherAccount) });
    state.in = true;
    await client.logOut();
    expect(transport.sent.some((r) => r.url.includes("cmd=doLogout"))).toBe(true);
    expect(transport.cleared).toBe(1);
  });

  it("reads the file name a download announces", async () => {
    const file = { kind: "file", type: "file", refId: "7", id: "7", extension: "pdf", url: `${I}/ilias.php?cmd=sendfile&ref_id=7` } as ContainerItem;
    const named: FakeReply = { ...PDF, headers: { ...PDF.headers, "content-disposition": "attachment; filename=\"Skript.pdf\"" } };
    const { client, state } = ilias({ "GET ovidius.uni-tuebingen.de/ilias.php": named });
    state.in = true;
    expect(await client.download(file, { destination: "tmp/9", maxBytes: 100_000 })).toMatchObject({ kind: "ok", fileName: "Skript.pdf" });
    expect(dispositionFileName("attachment; filename=\"x.pdf\"; filename*=UTF-8''%C3%9Cbung%201.PDF")).toBe("Übung 1.PDF");
    expect(dispositionFileName("attachment; filename*=UTF-8''%E0%A4; filename=plain.docx")).toBe("plain.docx");
    expect(dispositionFileName("inline")).toBeNull();
  });

  it("builds container URLs by type, and targets from stored ids", () => {
    expect(containerUrl({ refId: "5", type: "copa" })).toBe(`${I}/goto.php/copa/5`);
    expect(containerUrl({ refId: "5", type: "mep" })).toBe(`${I}/goto.php/mep/5`);
    expect(containerUrl({ refId: "5", type: "mepfold", folderId: "6" }))
      .toBe(`${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdClass=ilObjMediaPoolGUI&cmd=listMedia&ref_id=5&mepitem_id=6`);
    expect(() => containerUrl({ refId: "5", type: "mepfold" })).toThrow();
    expect(containerTarget({ id: "mep:5:6", type: "mepfold" })).toEqual({ refId: "5", type: "mepfold", folderId: "6" });
    expect(containerTarget({ id: "5", type: "fold" })).toEqual({ refId: "5", type: "fold" });
    expect([containerTarget({ id: "5", type: "mepfold" }), containerTarget({ id: "mep:5:6", type: "fold" })]).toEqual([null, null]);
    expect(containerUrl({ refId: "5", type: "sess" })).toBe(`${I}/ilias.php?baseClass=ilrepositorygui&cmd=infoScreen&ref_id=5`);
    expect(containerUrl({ refId: "5", type: "fold" })).toBe(`${I}/ilias.php?baseClass=ilrepositorygui&ref_id=5`);
    expect(() => containerUrl({ refId: "5&x=1", type: "fold" })).toThrow();
  });
});

describe("createIliasClient: media pools", () => {
  const nav = (offset: number) => `${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdNode=l6:q9&cmdClass=ilObjMediaPoolGUI` +
    `&cmd=listMedia&ref_id=9600000&mepitem_id=9600005&mepfold_table_nav=:asc:${offset}`;
  const more = [videoRow("9600019", "Aufgabe 4", "datei-4.mp4"), videoRow("9600020", "Aufgabe 5", "datei-5.mp4")];

  /** Pool 9600000 behind its permalink; folder 9600005 in two pages of three and two rows, the second as `second` says. */
  function pool(second: { from: number; to: number; total: number }, secondNext?: string) {
    const { client, state, transport } = ilias({
      "GET ovidius.uni-tuebingen.de/goto.php/mep/9600000": redirect(`${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdNode=l6:q9&cmdClass=ilObjMediaPoolGUI&ref_id=9600000`),
      "GET ovidius.uni-tuebingen.de/ilias.php": (r) => {
        if (queryParam(r.url, "mepitem_id") === null) return html(POOL.root);
        if (queryParam(r.url, "mepfold_table_nav")) return html(withPoolRows(POOL.folder, more, second, secondNext));
        return html(withPoolRows(POOL.folder, poolRows(POOL.folder), { from: 1, to: 3, total: 5 }, nav(3)));
      },
    });
    state.in = true;
    return { client, transport };
  }

  it("lists a pool's root through its permalink and a folder page by page through the table's own links", async () => {
    const { client, transport } = pool({ from: 4, to: 5, total: 5 });
    const root = await client.container({ refId: "9600000", type: "mep", url: `${I}/ilias.php?baseClass=ilMediaPoolPresentationGUI&ref_id=9600000&cmd=` });
    expect(root.kind === "ok" && root.value.items.map((item) => item.type)).toEqual(["mepfold", "mepfold", "mepfold"]);
    const folder = await client.container({ refId: "9600000", type: "mepfold", folderId: "9600005" });
    expect(folder.kind === "ok" && folder.value.items.map((item) => item.id.slice(-7))).toEqual(["9600016", "9600017", "9600018", "9600019", "9600020"]);
    expect(transport.sent.map((r) => r.url)).toEqual([
      `${I}/goto.php/mep/9600000`, `${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdNode=l6:q9&cmdClass=ilObjMediaPoolGUI&ref_id=9600000`,
      containerUrl({ refId: "9600000", type: "mepfold", folderId: "9600005" }), nav(3),
    ]);
    // Never the rows-per-page links (they change the account's setting), a preview or a file.
    expect(transport.sent.some((r) => /_trows=|showPreview|deliver\.php/.test(r.url))).toBe(false);
  });

  it("reads a pool's own description from its root, never the pool's header on a folder page", async () => {
    const header = "Alle Aufzeichnungen des Semesters";
    const { client, state } = ilias({
      "GET ovidius.uni-tuebingen.de/goto.php/mep/9600000": redirect(`${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdNode=l6:q9&cmdClass=ilObjMediaPoolGUI&ref_id=9600000`),
      "GET ovidius.uni-tuebingen.de/ilias.php": (r) => html(withPageHeader(queryParam(r.url, "mepitem_id") === null ? POOL.root : POOL.folder, header)),
    });
    state.in = true;
    const root = await client.container({ refId: "9600000", type: "mep" });
    const folder = await client.container({ refId: "9600000", type: "mepfold", folderId: "9600005" });
    expect([root.kind === "ok" && root.value.description, folder.kind === "ok" && folder.value.description]).toEqual([header, ""]);
  });

  it("is unknown when a page doesn't continue where the last one stopped", async () => {
    // Rows 2–3 again (ILIAS re-sorted in between), or a table that grew to 6 rows.
    for (const [second, next] of [[{ from: 2, to: 3, total: 5 }, nav(3)], [{ from: 4, to: 5, total: 6 }, nav(5)]] as const) {
      const result = await pool(second, next).client.container({ refId: "9600000", type: "mepfold", folderId: "9600005" });
      expect([result.kind, "signature" in result && result.signature.endsWith(";pool=pages")]).toEqual(["unknown", true]);
    }
  });

  it("never downloads a pool's object or a video on another host", async () => {
    const { client, transport } = ilias({});
    const video = { kind: "link", type: "mob", refId: null, id: "mep:9600000:9600016", url: `${I}/ilias.php?cmd=showPreview` } as ContainerItem;
    expect(await client.download(video, { destination: "tmp/v", maxBytes: 1 })).toEqual({ kind: "not-downloadable" });
    expect(transport.sent).toEqual([]);
  });
});
