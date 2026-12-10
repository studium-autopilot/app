/**
 * Pins the rule "Nothing on ILIAS or Alma gets lost" (AGENTS.md) for the Unterlagen screens: every object a fixture page shows,
 * and every word of its page-editor text, ends up in `documentsView` after a sync. The inventory is deliberately naive and
 * independent of the readers: every element with class `il_ContainerItemTitle`, every content-page file link, every page video,
 * every word of page-editor text (inside an `ilc_*` element) outside the item blocks, and the address of every web link in that
 * text. Five pages are anonymised real ones (09.11.2026, `ilias-markup.md`).
 *
 * Losses that a planned step still has to fix are listed in `pending` with that step (App rework 16: 12's R1–R5 and S1–S6) and
 * run as `it.fails`; whoever builds the step deletes its entry, and the case must then pass.
 */
import { mayContainPassword } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import contentPageAccordion from "../../fixtures/ilias-pages/content-page-accordion.html?raw";
import contentPage from "../../fixtures/ilias-pages/content-page.html?raw";
import courseObjects from "../../fixtures/ilias-pages/course-objects.html?raw";
import coursePage from "../../fixtures/ilias-pages/course-page.html?raw";
import courseTools from "../../fixtures/ilias-pages/course-tools.html?raw";
import course from "../../fixtures/ilias-pages/course.html?raw";
import folder from "../../fixtures/ilias-pages/folder.html?raw";
import groupFolder from "../../fixtures/ilias-pages/group-folder.html?raw";
import groupsClosed from "../../fixtures/ilias-pages/groups-closed.html?raw";
import session from "../../fixtures/ilias-pages/session.html?raw";
import videos from "../../fixtures/ilias-pages/videos.html?raw";
import { attr, byId, closest, findAll, hasClass } from "../html/query";
import { parseHtml, type ElementNode, type HtmlNode } from "../html/tree";
import { readContainer } from "../ilias/listing";
import { pageLinks } from "../ilias/pageLinks";
import { documentsView } from "./queries";
import { createHarness, I, membershipsPage, serve, type PageItem } from "./testing";

type Aspect = "linked" | "unlinked" | "files" | "text" | "links";

interface Page {
  name: string;
  html: string;
  /** Checks that still fail, with the step that fixes them. */
  pending?: Partial<Record<Aspect, string>>;
}

const PAGES: Page[] = [
  { name: "course.html", html: course },
  { name: "folder.html", html: folder },
  { name: "session.html", html: session },
  { name: "group-folder.html", html: groupFolder },
  { name: "content-page.html", html: contentPage },
  { name: "course-page.html", html: coursePage },
  { name: "course-objects.html (real)", html: courseObjects },
  { name: "course-tools.html (real)", html: courseTools },
  { name: "groups-closed.html (real)", html: groupsClosed },
  { name: "content-page-accordion.html (real)", html: contentPageAccordion },
  { name: "videos.html (real)", html: videos },
];

const CONTAINERS = new Set(["fold", "grp", "sess", "copa"]);
const SKIPPED = new Set(["script", "style", "template", "noscript", "dialog", "form", "button", "select", "textarea", "nav", "svg"]);
const UNIT = new Set(["p", "li", "td", "th"]);
const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
const norm = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

interface Inventory {
  objects: { ref: string | null; title: string }[];
  files: string[];
  videos: number;
  /** Words of the page-editor text, and those a password cut may drop (a unit with a marker, a column headed by one). */
  words: Map<string, number>;
  cut: Set<string>;
  /** Addresses of the http(s) links in that text, outside what a password cut may drop and without a password of their own. */
  links: Set<string>;
}

/** The object a link opens. Some links carry `ref_id` twice (a test: the course's, then its own); PHP keeps the last. */
function refOf(href: string): string | null {
  const permalink = /\/goto\.php\/[a-z]+\/(\d+)|[?&]target=[a-z]+_(\d+)/.exec(href)?.slice(1).find(Boolean);
  return permalink ?? [...href.matchAll(/[?&](?:amp;)?ref_id=(\d+)/g)].at(-1)?.[1] ?? null;
}

function textNodes(element: ElementNode, out: { node: string; parent: ElementNode }[]): void {
  for (const child of element.children as HtmlNode[]) {
    if (child.type === "text") out.push({ node: child.text, parent: element });
    else if (!SKIPPED.has(child.name)) textNodes(child, out);
  }
}

function inventory(html: string): Inventory {
  const center = byId(parseHtml(html), "il_center_col");
  if (!center) throw new Error("no centre column");
  const titles = findAll(center, (e) => hasClass(e, "il_ContainerItemTitle") && !closest(e.parent ?? e, (p) => p !== e && hasClass(p, "il_ContainerItemTitle")));
  const objects = titles.map((title) => {
    const link = title.name === "a" ? title : findAll(title, (e) => e.name === "a" && !!attr(e, "href"))[0] ?? null;
    const texts: { node: string; parent: ElementNode }[] = [];
    textNodes(title, texts);
    return { ref: link ? refOf(attr(link, "href")) : null, title: norm(texts.map((t) => t.node).join(" ")) };
  });
  const files = findAll(center, (e) => e.name === "a" && hasClass(e, "ilc_flist_a_FileListItemLink"))
    .map((e) => `f${/file_id=\D*(\d+)/.exec(attr(e, "href"))?.[1] ?? ""}`);
  const videos = findAll(center, (e) => e.name === "video" && !!closest(e, (p) => hasClass(p, "ilc_media_cont_MediaContainer"))).length;
  const outside = (e: ElementNode) => attr(e, "id") === "ilPageShowAdvContent" || e.name === "figure" ||
    ["ilContainerBlock", "ilContainerListItemOuter", "il_ContainerItemTitle"].some((c) => hasClass(e, c)) || /(^|\s)ilc_flist_/.test(attr(e, "class"));
  const texts: { node: string; parent: ElementNode }[] = [];
  textNodes(center, texts);
  const counted = new Map<string, number>();
  const cut = new Set<string>();
  const links = new Set<string>();
  const cutColumns = new Map<ElementNode, Set<number>>();
  const editorText = texts.filter(({ parent }) => !closest(parent, outside) && closest(parent, (e) => /(^|\s)ilc_/.test(attr(e, "class"))));
  const unitOf = (parent: ElementNode) => closest(parent, (e) => UNIT.has(e.name) || hasClass(e, "ilc_Paragraph"));
  // A marker and its code can sit in separate text nodes ("<b>Kenncode</b>: 4242"), so a unit is judged by all of its text.
  const unitText = new Map<ElementNode, string>();
  for (const { node, parent } of editorText) {
    const unit = unitOf(parent);
    if (unit) unitText.set(unit, `${unitText.get(unit) ?? ""}${node}`);
  }
  const cutUnits = new Set([...unitText].filter(([, text]) => mayContainPassword(text)).map(([unit]) => unit));
  for (const { node, parent } of editorText) {
    const unit = unitOf(parent);
    const cell = closest(parent, (e) => e.name === "td" || e.name === "th");
    const row = cell?.parent ?? null;
    const table = row ? closest(row, (e) => e.name === "table") : null;
    const column = cell && row ? row.children.filter((c) => c.type === "element" && (c.name === "td" || c.name === "th")).indexOf(cell) : -1;
    const firstRow = table ? findAll(table, (e) => e.name === "tr")[0] === row : false;
    if (unit && cutUnits.has(unit) && table && firstRow) cutColumns.set(table, new Set([...(cutColumns.get(table) ?? []), column]));
    const dropped = (unit && cutUnits.has(unit)) || (table && !firstRow && cutColumns.get(table)?.has(column));
    for (const word of words(node)) {
      counted.set(word, (counted.get(word) ?? 0) + 1);
      if (dropped) cut.add(word);
    }
    const link = parent.name === "a" ? parent : closest(parent, (e) => e.name === "a");
    const href = attr(link, "href").trim();
    if (!dropped && node.trim() && /^(https?:\/\/|\/[^/])/i.test(href) && !mayContainPassword(href)) links.add(href.startsWith("/") ? I + href : href);
  }
  return { objects, files, videos, words: counted, cut, links };
}

function blockWords(blocks: readonly unknown[]): Set<string> {
  const found = new Set<string>();
  const visit = (value: unknown): void => {
    if (typeof value === "string") for (const word of words(value)) found.add(word);
    else if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === "object") Object.values(value).forEach(visit);
  };
  visit(blocks);
  return found;
}

/** One course whose crawl reaches the page: the page itself as the course root, or one item of it. */
async function synced(html: string) {
  // The invented group-folder.html has no permalink; its first breadcrumb (`dir="rtl"`) is the page itself.
  const own = /copyText\("[^"]*goto\.php\\?\/([a-z]+)\\?\/(\d+)/.exec(html) ??
    /class="breadcrumb-crumb"[^>]*><a href="[^"]*goto\.php\/([a-z]+)\/(\d+)"/.exec(html);
  if (!own?.[1] || !own[2]) throw new Error("no permalink");
  const [type, ref] = [own[1], own[2]];
  const root = type === "crs" ? ref : "8000000";
  const h = createHarness();
  h.ilias.pages.set("memberships", membershipsPage([{ ref: root, type: "crs", title: "B110 Einführung in die BWL" }]));
  // A session needs a property to be fetched at all (sessions without one had empty pages in every measurement).
  const props = type === "sess" ? ["Materialien zur Sitzung: 2"] : [];
  if (type !== "crs") serve(h, root, "crs", [{ ref, type: type as "fold", title: "Seite", props }]);
  h.ilias.pages.set(ref, html);
  const read = readContainer(parseHtml(html), `${I}/ilias.php?ref_id=${ref}`, { today: "2026-10-16" });
  if (read.kind !== "ok") throw new Error(`fixture reads as ${read.kind}: ${read.signature}`);
  // Containers below are served empty, except a session ILIAS expanded on this page: its own page lists the same items, and the
  // app keeps them from there.
  for (const item of read.value.items) {
    if (!item.refId || item.refId === ref || !CONTAINERS.has(item.type)) continue;
    const expanded = read.value.items.filter((child) => child.parentSessionRefId === item.refId && child.refId);
    serve(h, item.refId, item.type, expanded.map((child) => ({ ref: child.refId ?? "", type: child.type as PageItem["type"], title: child.title })));
  }
  await h.sync();
  const view = await documentsView(h.store);
  const rows = [...view.folders.values()].flat();
  return {
    ids: new Set(rows.map((row) => row.id)),
    titles: new Set(rows.map((row) => norm(row.title))),
    videoRows: rows.filter((row) => row.id.startsWith("mob:")).length,
    stored: blockWords([...view.coursePages.filter((page) => page.refId === ref).map((page) => page.blocks), view.pages.get(ref) ?? []]),
    links: new Set(pageLinks([...view.coursePages.filter((page) => page.refId === ref).flatMap((page) => page.blocks), ...view.pages.get(ref) ?? []])
      .flatMap((link) => (link.target.kind === "web" || link.target.kind === "ilias" ? [link.target.url] : []))),
  };
}

for (const page of PAGES) {
  describe(`nothing on ${page.name} gets lost`, () => {
    const found = inventory(page.html);
    const check = (aspect: Aspect, name: string, body: () => Promise<void>) => {
      const step = page.pending?.[aspect];
      (step ? it.fails : it)(step ? `${name} (pending ${step})` : name, body);
    };
    const linked = found.objects.filter((object) => object.ref !== null);
    const unlinked = found.objects.filter((object) => object.ref === null);
    if (linked.length) {
      check("linked", `every object with a link appears (${linked.length})`, async () => {
        const { ids } = await synced(page.html);
        expect(linked.filter((object) => !ids.has(object.ref ?? "")).map((object) => object.title)).toEqual([]);
      });
    }
    if (unlinked.length) {
      check("unlinked", `every object ILIAS lists without a link appears (${unlinked.length})`, async () => {
        const { titles } = await synced(page.html);
        expect(unlinked.filter((object) => !titles.has(object.title)).map((object) => object.title)).toEqual([]);
      });
    }
    if (found.files.length || found.videos) {
      check("files", "every content-page file and page video appears", async () => {
        const { ids, videoRows } = await synced(page.html);
        expect(found.files.filter((id) => !ids.has(id))).toEqual([]);
        expect(videoRows).toBeGreaterThanOrEqual(found.videos);
      });
    }
    if (found.words.size) {
      check("text", `every word of the page text is stored (${found.words.size} words)`, async () => {
        const { stored } = await synced(page.html);
        expect([...found.words.keys()].filter((word) => !stored.has(word) && !found.cut.has(word))).toEqual([]);
      });
    }
    if (found.links.size) {
      check("links", `every web link of the page text keeps its address (${found.links.size})`, async () => {
        const { links } = await synced(page.html);
        expect([...found.links].filter((url) => !links.has(url))).toEqual([]);
      });
    }
  });
}
