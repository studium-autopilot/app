import { bundledCatalog } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import subscription from "../../fixtures/ilias-pages/calendar-subscription.html?raw";
import calendar from "../../fixtures/ilias-pages/calendar.html?raw";
import course from "../../fixtures/ilias-pages/course.html?raw";
import folder from "../../fixtures/ilias-pages/folder.html?raw";
import iliasLogin from "../../fixtures/ilias-pages/ilias-login.html?raw";
import memberships from "../../fixtures/ilias-pages/memberships.html?raw";
import otherAccount from "../../fixtures/ilias-pages/other-account.html?raw";
import {
  fakeSession,
  html,
  redirect,
  routes,
  type FakeReply,
  type FakeServer,
  type SentRequest,
} from "../http/fakeTransport";
import { queryParam } from "../http/url";
import type { LoginAttempt } from "../login/attempt";
import { containerUrl, createIliasClient, dispositionFileName } from "./client";
import type { ContainerItem } from "./items";
import { POOL, poolRows, videoRow, withPoolRows } from "./testing";

const I = "https://ovidius.uni-tuebingen.de";
const PDF: FakeReply = { status: 200, headers: { "content-type": "application/pdf" }, body: "%PDF-1.7 data" };
const OK: LoginAttempt = { kind: "done", outcome: { kind: "ok", passwordSent: true } };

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
  it("logs in on demand, shares one login concurrently, and caches rejected login", async () => {
    const { client, state } = ilias({ "GET ovidius.uni-tuebingen.de/ilias.php": html(folder) });
    const results = await Promise.all([1, 2, 3].map(() => client.container({ refId: "2000100", type: "fold" })));
    expect(results.map((r) => r.kind)).toEqual(["ok", "ok", "ok"]);
    expect(state.logins).toBe(1);

    const rejected = ilias({}, false);
    expect(await rejected.client.memberships()).toEqual({
      kind: "login-failed",
      attempt: { kind: "done", outcome: { kind: "rejected" } },
    });
    const sent = rejected.transport.sent.length;
    expect((await rejected.client.container({ refId: "1", type: "fold" })).kind).toBe("login-failed");
    expect([rejected.state.logins, rejected.transport.sent.length]).toEqual([1, sent]);
  });

  it("handles 503 Retry-After, follows the content tab, finds calendar feed and logs out", async () => {
    const busy = ilias({
      "GET ovidius.uni-tuebingen.de/ilias.php": { status: 503, headers: { "retry-after": "120" }, body: "" },
    });
    busy.state.in = true;
    expect(await busy.client.memberships()).toEqual({ kind: "unavailable", status: 503, retryAfterSeconds: 120 });

    const info = course.replace('<li id="tab_view_content" class="active"', '<li id="tab_view_content" class=""');
    const tabbed = ilias({
      "GET ovidius.uni-tuebingen.de/ilias.php": (r) => html(/cmd=view/.test(r.url) ? course : info),
    });
    tabbed.state.in = true;
    expect((await tabbed.client.container({ refId: "2000001", type: "crs" })).kind).toBe("ok");
    expect(tabbed.transport.sent).toHaveLength(2);

    const cal = ilias({
      "GET ovidius.uni-tuebingen.de/ilias.php": (r) =>
        html(/getModalForSubscription/.test(r.url) ? subscription : calendar),
    });
    expect(await cal.client.calendarFeedUrl()).toMatchObject({
      kind: "ok",
      value: `${I}/calendar.php?client_id=pr02&token=Erfunden0Schluessel0fuer0Tests0x&limited=1`,
    });

    const out = ilias({ "GET ovidius.uni-tuebingen.de/ilias.php": html(otherAccount) });
    out.state.in = true;
    await out.client.logOut();
    expect(out.transport.sent.some((r) => r.url.includes("cmd=doLogout"))).toBe(true);
    expect(out.transport.cleared).toBe(1);
  });

  it("downloads files with login retry on expired HTML, reads filename and refuses non-files", async () => {
    const file = {
      kind: "file",
      type: "file",
      refId: "7",
      id: "7",
      extension: "pdf",
      url: `${I}/ilias.php?cmd=sendfile&ref_id=7`,
    } as ContainerItem;
    const named: FakeReply = {
      ...PDF,
      headers: { ...PDF.headers, "content-disposition": 'attachment; filename="Skript.pdf"' },
    };
    const { client, state, transport } = ilias({
      "GET ovidius.uni-tuebingen.de/ilias.php": (r) => (/sendfile/.test(r.url) ? named : html(folder)),
    });
    expect(await client.download(file, { destination: "tmp/7", maxBytes: 100_000 })).toMatchObject({
      kind: "ok",
      bytes: 13,
      fileName: "Skript.pdf",
    });
    expect([state.logins, transport.files.get("tmp/7")]).toEqual([1, "%PDF-1.7 data"]);
    expect(await client.download({ ...file, kind: "folder", type: "fold" }, { destination: "x", maxBytes: 1 })).toEqual(
      { kind: "not-downloadable" },
    );
    expect(dispositionFileName("attachment; filename=\"x.pdf\"; filename*=UTF-8''%C3%9Cbung%201.PDF")).toBe(
      "Übung 1.PDF",
    );
    expect(() => containerUrl({ refId: "5&x=1", type: "fold" })).toThrow();
  });

  it("lists media pool root and paged folders through table links and never downloads pool objects", async () => {
    const nav = `${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdNode=l6:q9&cmdClass=ilObjMediaPoolGUI&cmd=listMedia&ref_id=9600000&mepitem_id=9600005&mepfold_table_nav=:asc:3`;
    const more = [videoRow("9600019", "Aufgabe 4", "datei-4.mp4"), videoRow("9600020", "Aufgabe 5", "datei-5.mp4")];
    const { client, state, transport } = ilias({
      "GET ovidius.uni-tuebingen.de/goto.php/mep/9600000": redirect(
        `${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdNode=l6:q9&cmdClass=ilObjMediaPoolGUI&ref_id=9600000`,
      ),
      "GET ovidius.uni-tuebingen.de/ilias.php": (r) => {
        if (queryParam(r.url, "mepitem_id") === null) return html(POOL.root);
        if (queryParam(r.url, "mepfold_table_nav"))
          return html(withPoolRows(POOL.folder, more, { from: 4, to: 5, total: 5 }));
        return html(withPoolRows(POOL.folder, poolRows(POOL.folder), { from: 1, to: 3, total: 5 }, nav));
      },
    });
    state.in = true;
    const root = await client.container({ refId: "9600000", type: "mep" });
    expect(root.kind === "ok" && root.value.items.map((item) => item.type)).toEqual(["mepfold", "mepfold", "mepfold"]);
    const paged = await client.container({ refId: "9600000", type: "mepfold", folderId: "9600005" });
    expect(paged.kind === "ok" && paged.value.items).toHaveLength(5);
    expect(transport.sent.some((r) => /_trows=|showPreview|deliver\.php/.test(r.url))).toBe(false);
    const video = {
      kind: "link",
      type: "mob",
      refId: null,
      id: "mep:9600000:9600016",
      url: `${I}/ilias.php?cmd=showPreview`,
    } as ContainerItem;
    expect(await client.download(video, { destination: "tmp/v", maxBytes: 1 })).toEqual({ kind: "not-downloadable" });
    expect(memberships.length).toBeGreaterThan(0);
  });

  it("forwards an optional catalog through client.memberships to resolve generic module codes", async () => {
    const withGeneric = memberships.replace(">B110 Beispielkurs Betriebswirtschaft<", ">OC1 Organische Chemie I<");
    const { client, state } = ilias({ "GET ovidius.uni-tuebingen.de/ilias.php": html(withGeneric) });
    state.in = true;
    const withoutCatalog = await client.memberships();
    if (withoutCatalog.kind !== "ok") throw new Error(withoutCatalog.kind);
    expect(withoutCatalog.value.courses[0]?.moduleCode).toBeNull();

    const withCatalog = await client.memberships(null, bundledCatalog("bsc-chemie-po2025"));
    if (withCatalog.kind !== "ok") throw new Error(withCatalog.kind);
    expect(withCatalog.value.courses[0]?.moduleCode).toBe("OC1");
  });
});
