import type { SFSymbol } from "expo-symbols";
import { decodeComponent } from "./decode";

interface Page {
  href: string;
  label: string;
  symbol: SFSymbol;
  /** The page's tab, as its route group is named (`(termine)`). */
  tab: string;
  /** The page's own route in that tab's stack. */
  route: string;
}

/** The pages of the study, in the order of the ≡ menu, first in it. */
export const STUDY_PAGES = [
  { href: "/", label: "Heute", symbol: "sun.max", tab: "heute", route: "index" },
  { href: "/termine", label: "Termine", symbol: "calendar", tab: "termine", route: "termine/index" },
  { href: "/pruefungen", label: "Prüfungen", symbol: "pencil.line", tab: "pruefungen", route: "pruefungen" },
  { href: "/studium", label: "Studium", symbol: "graduationcap", tab: "studium", route: "studium/index" },
  { href: "/lernplan", label: "Lernplan", symbol: "checklist", tab: "lernplan", route: "lernplan/index" },
  {
    href: "/karteikarten",
    label: "Karteikarten",
    symbol: "rectangle.stack",
    tab: "karteikarten",
    route: "karteikarten/index",
  },
  { href: "/postfach", label: "Postfach", symbol: "envelope", tab: "postfach", route: "postfach/index" },
] as const satisfies readonly Page[];

/** Pages around the study, one per line under the study's pages, above the "Module" row. */
export const CAMPUS_PAGES = [
  { href: "/mensa", label: "Mensa", symbol: "fork.knife", tab: "mensa", route: "mensa" },
  { href: "/kontakte", label: "Kontakte & Orte", symbol: "mappin.and.ellipse", tab: "kontakte", route: "kontakte" },
] as const satisfies readonly Page[];

/**
 * The pages only the student's programme's regulations fill (the study plan by module, the faculty's exams and contacts): away
 * while the app doesn't have the programme yet (core `isOtherProgramme`), from ≡ and as a route (`ProgrammePage`, also on
 * Studium's module pages). Studium stays: it lists the ILIAS courses (`OtherProgrammeStudy`).
 */
const PROGRAMME_PAGES: ReadonlySet<string> = new Set(["/lernplan", "/pruefungen", "/kontakte"]);

/** ≡'s two lists of pages, without the programme's pages where the app doesn't have it (`other`). */
export function menuPages(other: boolean): { study: readonly StudyPage[]; campus: readonly CampusPage[] } {
  if (!other) return { study: STUDY_PAGES, campus: CAMPUS_PAGES };
  return {
    study: STUDY_PAGES.filter((page) => !PROGRAMME_PAGES.has(page.href)),
    campus: CAMPUS_PAGES.filter((page) => !PROGRAMME_PAGES.has(page.href)),
  };
}

type StudyPage = (typeof STUDY_PAGES)[number];
type CampusPage = (typeof CAMPUS_PAGES)[number];

/** Every page of the app but Einstellungen, which closes the menu after a divider; each is one tap away. */
export const PAGES = [...STUDY_PAGES, ...CAMPUS_PAGES] as const;

/** Einstellungen, a page like the others since ≡ lists it (Obsidian's "Einstellungen & Hilfe" was a page in its sidebar). */
export const SETTINGS_PAGE = {
  href: "/einstellungen",
  label: "Einstellungen",
  symbol: "gearshape",
  tab: "einstellungen",
  route: "einstellungen/index",
} as const satisfies Page;

/** Every page ≡ lists, each a tab with a stack of its own (`app/(seiten)/_layout.tsx`). */
export const EVERY_PAGE = [...PAGES, SETTINGS_PAGE] as const;
export type Tab = (typeof EVERY_PAGE)[number]["tab"];

/** A tab's route: the group its pages lie in, which no address shows. */
export const tabRoute = (tab: Tab) => `(${tab})` as const;

export type PageHref = (typeof EVERY_PAGE)[number]["href"];

/** The page an address lies under (`/termine/x` under Termine); undefined for one no tab is named after (a folder, a sheet). */
const pageOf = (path: string) => {
  const first = path.split(/[?#]/)[0]?.split("/").filter(Boolean)[0] ?? "";
  return EVERY_PAGE.find((page) => page.href === `/${first}`);
};

/**
 * The address that opens `route` in its page's own tab: the router opens a plain `/termine` in whichever tab is open, over what is
 * there. A route without a tab of its own stays plain.
 */
export function inOwnTab(route: string): string {
  const page = pageOf(route);
  if (!page) return route;
  return page.href === "/" ? `/${tabRoute(page.tab)}${route.slice(1)}` : `/${tabRoute(page.tab)}${route}`;
}

/** Pages without a tab of their own, which open over whatever page is there. */
const TABLESS = /^\/(?:aenderungen|unterlagen)(?:[/?#]|$)/;

/** The address that opens `route` over the open page of `tab`; a sheet lies over every tab, and Heute is only ever its own. */
export function inTab(tab: Tab, route: string): string {
  const page = pageOf(route);
  if (page?.href === "/") return inOwnTab(route);
  return page || TABLESS.test(route) ? `/${tabRoute(tab)}${route}` : route;
}

/** Heute in its own tab, where a screen without a way back leads. */
export const HOME = "/(heute)";

/** Studium's own pages under it, not modules: the Musterstudienplan (`/studium/musterplan`) and the search (`/studium/suche`). */
const UNDER_STUDY: ReadonlySet<string> = new Set(["musterplan", "suche"]);

/**
 * What the menu highlights, from the open route's `segments`: the open tab's page, whatever was opened over it, or in Studium the
 * open module instead (the menu highlights its "Module" row while the modules are folded).
 */
export function openInMenu(
  segments: readonly string[],
  path: string,
): { page: PageHref | null; module: string | null } {
  const page = EVERY_PAGE.find((p) => segments.includes(tabRoute(p.tab)));
  const module = page?.tab === "studium" ? moduleOf(path) : null;
  return { page: module ? null : (page?.href ?? null), module };
}

/** The module whose page or Modulinfo (`/studium/info/[code]`) a path names, or null. */
function moduleOf(path: string): string | null {
  const [first, second, third] = path.split("/").filter(Boolean);
  if (first !== "studium" || !second || UNDER_STUDY.has(second)) return null;
  const code = second === "info" ? third : second;
  return code === undefined ? null : decodeComponent(code);
}

/** A folder or module named by a link, or null where it would leave its place: empty, `.` or `..`, also escaped. */
function segment(raw: string): string | null {
  const decoded = decodeComponent(raw);
  return decoded && decoded !== "." && decoded !== ".." && !/[/\\]/.test(decoded) ? raw : null;
}

/** Termine at its registrations: today's that close today, else "Läuft" (`useWindowFocus`). */
export const RUNNING_WINDOWS = "/termine?ab=laeuft";

/**
 * A link to a page that is gone, rewritten to the place that took it over: Anmeldungen is Termine's "Läuft" (Philip, 23.12.), and
 * since 11.11. the Stundenplan is Heute's week;
 * Unterlagen's module list is Studium's, a module's folder and its Kursseite are the module's page, a Kursseite of a course
 * without a module is in that course's folder. For links from outside (`+native-intent`) and `-saRoute`; any other path stays as
 * it is, so the folder screen and "Neue Unterlagen" keep their links.
 */
export function replacedPath(path: string): string {
  const route = path.replace(/^[a-z][\w+.-]*:\/\//i, "/").replace(/^\/+/, "/");
  if (/^\/stundenplan(?:[/?#]|$)/.test(route)) return "/";
  if (/^\/anmeldungen(?:[/?#]|$)/.test(route)) return RUNNING_WINDOWS;
  const module = /^\/unterlagen\/(?:kursseite\?(?:[^#]*&)?folder=)?module(?::|%3A)([^/?&#]+)/i.exec(route);
  if (module?.[1]) return segment(module[1]) ? `/studium/${module[1]}` : "/studium";
  // Only one segment: `folder=../abgleich` opened a sheet outside Unterlagen.
  const course = /^\/unterlagen\/kursseite\?(?:[^#]*&)?folder=([^&#]*)/.exec(route);
  if (course?.[1] !== undefined)
    return /^[^/?&#]+$/.test(course[1]) && segment(course[1]) ? `/unterlagen/${course[1]}` : "/studium";
  return /^\/unterlagen(?:\/kursseite)?\/?(?:[?#]|$)/.test(route) ? "/studium" : path;
}

/**
 * Where a link that starts the app opens (`-saRoute`, a link from outside): in its page's own tab. Opened with the router's
 * `withAnchor`, a detail lies over that page (a topic of Einstellungen over its list), so back leads there. Null for Heute, where
 * the app is anyway.
 */
export function startAddress(link: string): string | null {
  const route = replacedPath(link);
  const address = inOwnTab(route);
  return pageOf(route)?.href === "/" ? null : address;
}
