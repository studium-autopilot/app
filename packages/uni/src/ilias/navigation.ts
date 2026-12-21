/** Where to go next from an ILIAS page: the content tab, collapsed sessions, a file's download URL, the logout link. */
import { attr, byId, findFirst } from "../html/query";
import type { ElementNode } from "../html/tree";
import { originOf, queryParam, resolveUrl } from "../http/url";
import type { ContainerItem } from "./items";
import { metabarOf } from "./pageKind";
import { refIdOf } from "./objectType";

/**
 * A page to fetch instead of this one, else null (PFERD `get_next_stage_element`): the content tab when another tab (such as
 * the info page) is active, or "show all sessions" when the course collapses past or future sessions.
 */
export function nextPageUrl(root: ElementNode, url: string): string | null {
  const tab = byId(root, "tab_view_content");
  if (tab && !/(^|\s)active(\s|$)/.test(attr(tab, "class"))) {
    const link = findFirst(tab, (e) => e.name === "a" && !!attr(e, "href"));
    if (link) return resolveUrl(attr(link, "href"), url);
  }
  const more = findFirst(root, (e) => e.name === "a" && /crs_(next|prev)_sess=1/.test(attr(e, "href")));
  return more ? resolveUrl(attr(more, "href"), url) : null;
}

/**
 * Download URL of a file item: its listing link when that sends the file directly (cmd=sendfile, content-page file_id),
 * else the permalink form `goto.php/file/<ref>/download` (one redirect). Page videos on ILIAS: their tokenised deliver URL. Null
 * for anything that isn't a file (folders, links, interactive videos, a video on another host, a media pool's objects) and for
 * items listed without a link.
 */
export function downloadUrl(item: ContainerItem): string | null {
  if (item.url === null || (item.type === "mob" && item.kind === "video")) return item.url;
  if (item.kind !== "file") return null;
  if (/[?&]cmd=sendfile\b/i.test(item.url) || queryParam(item.url, "file_id") !== null) return item.url;
  const refId = item.refId ?? refIdOf(item.url);
  const origin = originOf(item.url);
  return refId && origin ? `${origin}/goto.php/file/${refId}/download` : null;
}

/** The metabar's logout link (`cmd=doLogout&rtoken=…`, older `logout.php`) on the page's own origin, else null. */
export function logoutUrl(root: ElementNode, url: string): string | null {
  const metabar = metabarOf(root);
  const link = metabar
    ? findFirst(
        metabar,
        (e) => e.name === "a" && /[?&]cmd=doLogout(&|$)|(^|\/)logout\.php([?#]|$)/i.test(attr(e, "href")),
      )
    : null;
  const target = link ? resolveUrl(attr(link, "href"), url) : null;
  return target && target.startsWith("https://") && originOf(target) === originOf(url) ? target : null;
}
