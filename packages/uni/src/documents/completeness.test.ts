/**
 * Pins the rule "Nothing on ILIAS or Alma gets lost" (AGENTS.md) for Unterlagen: every object a fixture page shows, and every
 * word/link of its page-editor text, ends up in `documentsView` after a sync.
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

const PAGES = [
  { name: "course.html", html: course },
  { name: "folder.html", html: folder },
  { name: "session.html", html: session },
  { name: "group-folder.html", html: groupFolder },
  { name: "content-page.html", html: contentPage },
  { name: "course-page.html", html: coursePage },
  { name: "course-objects.html", html: courseObjects },
  { name: "course-tools.html", html: courseTools },
  { name: "groups-closed.html", html: groupsClosed },
  { name: "content-page-accordion.html", html: contentPageAccordion },
  { name: "videos.html", html: videos },
];

const CONTAINERS = new Set(["fold", "grp", "sess", "copa"]);
const SKIPPED = new Set([
  "script",
  "style",
  "template",
  "noscript",
  "dialog",
  "form",
  "button",
  "select",
  "textarea",
  "nav",
  "svg",
]);
const UNIT = new Set(["p", "li", "td", "th"]);
const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
const norm = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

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

function inventory(html: string) {
  const center = byId(parseHtml(html), "il_center_col");
  if (!center) throw new Error("no centre column");
  const titles = findAll(
    center,
    (e) =>
      hasClass(e, "il_ContainerItemTitle") &&
      !closest(e.parent ?? e, (p) => p !== e && hasClass(p, "il_ContainerItemTitle")),
  );
  const objects = titles.map((title) => {
    const link = title.name === "a" ? title : (findAll(title, (e) => e.name === "a" && !!attr(e, "href"))[0] ?? null);
    const texts: { node: string; parent: ElementNode }[] = [];
    textNodes(title, texts);
    return { ref: link ? refOf(attr(link, "href")) : null, title: norm(texts.map((t) => t.node).join(" ")) };
  });
  const files = findAll(center, (e) => e.name === "a" && hasClass(e, "ilc_flist_a_FileListItemLink")).map(
    (e) => `f${/file_id=\D*(\d+)/.exec(attr(e, "href"))?.[1] ?? ""}`,
  );
  const videoCount = findAll(
    center,
    (e) => e.name === "video" && !!closest(e, (p) => hasClass(p, "ilc_media_cont_MediaContainer")),
  ).length;
  const outside = (e: ElementNode) =>
    attr(e, "id") === "ilPageShowAdvContent" ||
    e.name === "figure" ||
    ["ilContainerBlock", "ilContainerListItemOuter", "il_ContainerItemTitle"].some((c) => hasClass(e, c)) ||
    /(^|\s)ilc_flist_/.test(attr(e, "class"));
  const texts: { node: string; parent: ElementNode }[] = [];
  textNodes(center, texts);
  const counted = new Map<string, number>();
  const cut = new Set<string>();
  const links = new Set<string>();
  const cutColumns = new Map<ElementNode, Set<number>>();
  const editorText = texts.filter(
    ({ parent }) => !closest(parent, outside) && closest(parent, (e) => /(^|\s)ilc_/.test(attr(e, "class"))),
  );
  const unitOf = (parent: ElementNode) => closest(parent, (e) => UNIT.has(e.name) || hasClass(e, "ilc_Paragraph"));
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
    const column =
      cell && row
        ? row.children.filter((c) => c.type === "element" && (c.name === "td" || c.name === "th")).indexOf(cell)
        : -1;
    const firstRow = table ? findAll(table, (e) => e.name === "tr")[0] === row : false;
    if (unit && cutUnits.has(unit) && table && firstRow)
      cutColumns.set(table, new Set([...(cutColumns.get(table) ?? []), column]));
    const dropped = (unit && cutUnits.has(unit)) || (table && !firstRow && cutColumns.get(table)?.has(column));
    for (const word of words(node)) {
      counted.set(word, (counted.get(word) ?? 0) + 1);
      if (dropped) cut.add(word);
    }
    const link = parent.name === "a" ? parent : closest(parent, (e) => e.name === "a");
    const href = attr(link, "href").trim();
    if (!dropped && node.trim() && /^(https?:\/\/|\/[^/])/i.test(href) && !mayContainPassword(href))
      links.add(href.startsWith("/") ? I + href : href);
  }
  return { objects, files, videos: videoCount, words: counted, cut, links };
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

async function synced(html: string) {
  const own =
    /copyText\("[^"]*goto\.php\\?\/([a-z]+)\\?\/(\d+)/.exec(html) ??
    /class="breadcrumb-crumb"[^>]*><a href="[^"]*goto\.php\/([a-z]+)\/(\d+)"/.exec(html);
  if (!own?.[1] || !own[2]) throw new Error("no permalink");
  const [type, ref] = [own[1], own[2]];
  const root = type === "crs" ? ref : "8000000";
  const h = createHarness();
  h.ilias.pages.set("memberships", membershipsPage([{ ref: root, type: "crs", title: "B110 Einführung in die BWL" }]));
  const props = type === "sess" ? ["Materialien zur Sitzung: 2"] : [];
  if (type !== "crs") serve(h, root, "crs", [{ ref, type: type as "fold", title: "Seite", props }]);
  h.ilias.pages.set(ref, html);
  const read = readContainer(parseHtml(html), `${I}/ilias.php?ref_id=${ref}`, { today: "2026-10-16" });
  if (read.kind !== "ok") throw new Error(`fixture reads as ${read.kind}: ${read.signature}`);
  for (const item of read.value.items) {
    if (!item.refId || item.refId === ref || !CONTAINERS.has(item.type)) continue;
    const expanded = read.value.items.filter((child) => child.parentSessionRefId === item.refId && child.refId);
    serve(
      h,
      item.refId,
      item.type,
      expanded.map((child) => ({ ref: child.refId ?? "", type: child.type as PageItem["type"], title: child.title })),
    );
  }
  await h.sync();
  const view = await documentsView(h.store);
  const rows = [...view.folders.values()].flat();
  return {
    ids: new Set(rows.map((row) => row.id)),
    titles: new Set(rows.map((row) => norm(row.title))),
    videoRows: rows.filter((row) => row.id.startsWith("mob:")).length,
    stored: blockWords([
      ...view.coursePages.filter((page) => page.refId === ref).map((page) => page.blocks),
      view.pages.get(ref) ?? [],
    ]),
    links: new Set(
      pageLinks([
        ...view.coursePages.filter((page) => page.refId === ref).flatMap((page) => page.blocks),
        ...(view.pages.get(ref) ?? []),
      ]).flatMap((link) => (link.target.kind === "web" || link.target.kind === "ilias" ? [link.target.url] : [])),
    ),
  };
}

describe("nothing on ILIAS gets lost", () => {
  it.each(PAGES)("keeps every object, file, video, word and link on $name", async ({ html }) => {
    const found = inventory(html);
    const out = await synced(html);
    const linked = found.objects.filter((o) => o.ref !== null);
    const unlinked = found.objects.filter((o) => o.ref === null);
    expect(linked.filter((o) => !out.ids.has(o.ref ?? "")).map((o) => o.title)).toEqual([]);
    expect(unlinked.filter((o) => !out.titles.has(o.title)).map((o) => o.title)).toEqual([]);
    expect(found.files.filter((id) => !out.ids.has(id))).toEqual([]);
    expect(out.videoRows).toBeGreaterThanOrEqual(found.videos);
    expect([...found.words.keys()].filter((word) => !out.stored.has(word) && !found.cut.has(word))).toEqual([]);
    expect([...found.links].filter((url) => !out.links.has(url))).toEqual([]);
  });
});
