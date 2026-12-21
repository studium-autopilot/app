/**
 * Test support, imported only by tests: a fake ILIAS that serves container pages by ref id, files by their ids, and the pages a
 * crawl asks for on the way (memberships, dashboard, media pools), as the harness in `testing.ts` uses it.
 */
import dashboard from "../../fixtures/ilias-pages/dashboard.html?raw";
import { html, redirect, type FakeReply, type SentRequest } from "../http/fakeTransport";
import { parseUrl, queryParam } from "../http/url";

export const I = "https://ovidius.uni-tuebingen.de";

export interface FakeIlias {
  /**
   * Container pages by ref id (a media pool folder's by `mep:<pool ref>:<folder id>`), and "memberships". A string is served as
   * an HTML page.
   */
  pages: Map<string, string | FakeReply>;
  /** File bodies by ref id, "f<file id>" or the video's file name. */
  files: Map<string, string>;
  /** Answers instead of the tables when it returns a reply (errors mid-run). */
  intercept: ((request: SentRequest) => FakeReply | null) | null;
  /** Milliseconds every request takes on the test clock, or each request's own. */
  latencyMs: number | ((request: SentRequest) => number);
}

export function route(ilias: FakeIlias, request: SentRequest): FakeReply {
  const parsed = parseUrl(request.url);
  const path = parsed?.path ?? "";
  const reply = (key: string): FakeReply => {
    const page = ilias.pages.get(key);
    return page === undefined ? { status: 404, body: "" } : typeof page === "string" ? html(page) : page;
  };
  const file = (key: string): FakeReply => {
    const body = ilias.files.get(key);
    return body === undefined
      ? { status: 404, body: "" }
      : { status: 200, headers: { "content-type": "application/octet-stream" }, body };
  };
  if (path.startsWith("/deliver.php/")) return file(path.slice(path.lastIndexOf("/") + 1));
  const fileId = queryParam(request.url, "file_id");
  if (fileId) return file(`f${fileId.replace(/^\D+/, "")}`);
  const copa = /^\/goto\.php\/copa\/(\d+)$/.exec(path);
  if (copa) return reply(copa[1] ?? "");
  // As measured: a pool's permalink redirects to its root folder's view; a folder's page names it by `mepitem_id`.
  const pool = /^\/goto\.php\/mep\/(\d+)$/.exec(path);
  if (pool)
    return redirect(
      `${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdNode=l6:q9&cmdClass=ilObjMediaPoolGUI&ref_id=${pool[1] ?? ""}`,
    );
  const download = /^\/goto\.php\/file\/(\d+)\/download$/.exec(path);
  if (download) return file(download[1] ?? "");
  if (path !== "/ilias.php") return { status: 404, body: "" };
  const baseClass = (queryParam(request.url, "baseClass") ?? "").toLowerCase();
  if (baseClass === "ilmembershipoverviewgui") return reply("memberships");
  if (baseClass === "ildashboardgui") return html(dashboard);
  const ref = queryParam(request.url, "ref_id") ?? "";
  const poolItem = baseClass === "ilmediapoolpresentationgui" ? queryParam(request.url, "mepitem_id") : null;
  if (poolItem)
    return queryParam(request.url, "cmd") === "listMedia" ? reply(`mep:${ref}:${poolItem}`) : { status: 404, body: "" };
  return queryParam(request.url, "cmd") === "sendfile" ? file(ref) : reply(ref);
}
