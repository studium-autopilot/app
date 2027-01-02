/**
 * "Meine Kurse und Gruppen" (ilias.php?baseClass=ilmembershipoverviewgui): the courses and groups the student is a member of.
 * Titles and descriptions often name times, rooms and people: never put them in logs or notifications. Course join passwords in
 * titles, descriptions and headings are cut here (`passwordFree`).
 *
 * Fails closed like the container reader: every course or group linked in the centre column must come out as an item, and an
 * empty result needs a centre column without any such link.
 */
import {
  moduleCodeInText,
  titleModuleCode,
  type IsoDate,
  type ModuleCode,
  type ProgrammeCatalog,
} from "@studium-autopilot/core";
import { attr, closest, findAll, findFirst, hasClass, linesOf, previousElementSibling, textOf } from "../html/query";
import { readFailed, readOk, type Read } from "../html/read";
import type { ElementNode } from "../html/tree";
import { resolveUrl } from "../http/url";
import { iliasTypeOf, refIdOf } from "./objectType";
import { pageSignature, readIliasPage } from "./pageKind";
import { passwordFree } from "./passwords";
import { parseIliasPeriod } from "./values";

export interface Membership {
  refId: string;
  type: "crs" | "grp";
  title: string;
  /** The module code the title names (via `titleModuleCode` when a catalog is given, else a leading distinctive code), else null. */
  moduleCode: ModuleCode | null;
  url: string;
  description: string;
  /** The description with its line breaks; absent where it has none. */
  descriptionLines?: string;
  /**
   * Heading of the group the page lists it under, "" when there is none. By default ILIAS groups by location: the study programme
   * for a course, the parent course or folder for a group (measured 09.11.2026), not the semester.
   */
  heading: string;
  /** "Veranstaltungszeitraum": when the course or group runs, where ILIAS lists one (measured 09.11.2026: most do). */
  period: { start: IsoDate; end: IsoDate } | null;
}

export interface Memberships {
  courses: Membership[];
  /** Groups are listed flat, without their course. */
  groups: Membership[];
}

const MEMBERSHIP_LINK = /\/goto\.php\/(crs|grp)\/(\d+)|[?&]target=(crs|grp)_(\d+)/;

function membershipModuleCode(title: string, catalog?: ProgrammeCatalog): ModuleCode | null {
  if (catalog) return titleModuleCode(catalog, title);
  const code = moduleCodeInText(title);
  return code && title.trimStart().startsWith(code) ? code : null;
}

const isHeading = (element: ElementNode | null) => !!element && /^h[2-4]$/.test(element.name);

/** The item group's own heading, or the heading right before the group (measured: `h2` before `.il-item-group`, 10/2026). */
function headingOf(item: ElementNode | null): string {
  const group = item ? closest(item, (e) => hasClass(e, "il-item-group")) : null;
  if (!group) return "";
  const own =
    group.children.find((child): child is ElementNode => child.type === "element" && isHeading(child)) ?? null;
  const before = previousElementSibling(group);
  return passwordFree(textOf(own ?? (isHeading(before) ? before : null)));
}

/** The item's "Veranstaltungszeitraum" property: a name span followed by its value span. */
function periodOf(item: ElementNode | null): Membership["period"] {
  const name = item
    ? findFirst(item, (e) => hasClass(e, "il-item-property-name") && textOf(e).trim() === "Veranstaltungszeitraum")
    : null;
  const siblings = name?.parent?.children ?? [];
  const value = siblings
    .slice(siblings.indexOf(name as ElementNode) + 1)
    .find((n): n is ElementNode => n.type === "element");
  return value && hasClass(value, "il-item-property-value") ? parseIliasPeriod(textOf(value)) : null;
}

export function readMemberships(root: ElementNode, url: string, catalog?: ProgrammeCatalog): Read<Memberships> {
  const signature = pageSignature(root, url);
  const page = readIliasPage(root, url, signature);
  if (page.kind === "failed") return page.read;
  const courses: Membership[] = [];
  const groups: Membership[] = [];
  const parsed = new Set<string>();
  const titleLinks = findAll(page.center, (e) => hasClass(e, "il-item-title"))
    .map((title) => findFirst(title, (e) => e.name === "a" && !!attr(e, "href")))
    .filter((link): link is ElementNode => link !== null);
  const containerLinks = findAll(page.center, (e) => e.name === "a" && hasClass(e, "il_ContainerItemTitle"));
  for (const link of [...titleLinks, ...containerLinks]) {
    const href = resolveUrl(attr(link, "href"), url);
    if (!href) continue;
    const item = closest(link, (e) => hasClass(e, "il-std-item") || hasClass(e, "ilContainerListItemOuter"));
    const icon = item ? findFirst(item, (e) => e.name === "img") : null;
    const type = iliasTypeOf(href, attr(icon, "src"), attr(icon, "alt"));
    const refId = refIdOf(href);
    if ((type !== "crs" && type !== "grp") || !refId || parsed.has(refId)) continue;
    parsed.add(refId);
    const title = passwordFree(textOf(link));
    const descriptionBox = item
      ? findFirst(item, (e) => hasClass(e, "il-item-description") || hasClass(e, "il_Description"))
      : null;
    const description = passwordFree(textOf(descriptionBox));
    const descriptionLines = passwordFree(linesOf(descriptionBox));
    const entry: Membership = {
      refId,
      type,
      title,
      moduleCode: membershipModuleCode(title, catalog),
      url: href,
      description,
      ...(descriptionLines !== description ? { descriptionLines } : {}),
      heading: headingOf(item),
      period: periodOf(item),
    };
    (type === "crs" ? courses : groups).push(entry);
  }
  const linked = new Set<string>();
  for (const link of findAll(page.center, (e) => e.name === "a")) {
    const match = MEMBERSHIP_LINK.exec(resolveUrl(attr(link, "href"), url) ?? "");
    if (match) linked.add(match[2] ?? match[4] ?? "");
  }
  for (const refId of linked) if (!parsed.has(refId)) return readFailed("unknown", `${signature};unparsed=memberships`);
  return readOk({ courses, groups }, signature);
}
