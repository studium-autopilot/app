import type { SFSymbol } from "expo-symbols";
import { decodeComponent } from "./decode";

interface Page {
  href: string;
  label: string;
  /** Under the symbol in the narrow sidebar, where the label doesn't fit. */
  short?: string;
  symbol: SFSymbol;
  /** The open page's symbol, filled where Apple has it so. */
  filled: SFSymbol;
  /** The page's tab, as its route group is named (`(termine)`). */
  tab: string;
  /** The page's own route in that tab's stack. */
  route: string;
}

/** The pages of the study, in the sidebar's order, first in it. */
const STUDY_PAGES = [
  { href: "/", label: "Heute", symbol: "sun.max", filled: "sun.max.fill", tab: "heute", route: "index" },
  {
    href: "/termine",
    label: "Termine",
    symbol: "calendar",
    filled: "calendar",
    tab: "termine",
    route: "termine/index",
  },
  {
    href: "/pruefungen",
    label: "Prüfungen",
    symbol: "pencil.line",
    filled: "pencil.line",
    tab: "pruefungen",
    route: "pruefungen",
  },
  {
    href: "/studium",
    label: "Studium",
    symbol: "graduationcap",
    filled: "graduationcap.fill",
    tab: "studium",
    route: "studium/index",
  },
  {
    href: "/lernplan",
    label: "Lernplan",
    symbol: "checklist",
    filled: "checklist",
    tab: "lernplan",
    route: "lernplan/index",
  },
  {
    href: "/karteikarten",
    label: "Karteikarten",
    symbol: "rectangle.stack",
    filled: "rectangle.stack.fill",
    tab: "karteikarten",
    route: "karteikarten/index",
  },
  {
    href: "/postfach",
    label: "Postfach",
    symbol: "envelope",
    filled: "envelope.fill",
    tab: "postfach",
    route: "postfach/index",
  },
] as const satisfies readonly Page[];

/** Pages around the study, under a line below the study's pages. */
export const CAMPUS_PAGES = [
  { href: "/mensa", label: "Mensa", symbol: "fork.knife", filled: "fork.knife", tab: "mensa", route: "mensa" },
  {
    href: "/kontakte",
    label: "Kontakte & Orte",
    short: "Kontakte",
    symbol: "mappin.and.ellipse",
    filled: "mappin.and.ellipse",
    tab: "kontakte",
    route: "kontakte",
  },
] as const satisfies readonly Page[];

/** Every page of the app but Einstellungen, which stands at the sidebar's foot. */
export const PAGES = [...STUDY_PAGES, ...CAMPUS_PAGES] as const;

/** Einstellungen, a page like the others; on a phone the pages without a tab stand on top of it (`bars.ts`). */
export const SETTINGS_PAGE = {
  href: "/einstellungen",
  label: "Einstellungen",
  symbol: "gearshape",
  filled: "gearshape.fill",
  tab: "einstellungen",
  route: "einstellungen/index",
} as const satisfies Page;

/** Every page, each a tab with a stack of its own (`app/(seiten)/_layout.tsx`). */
export const EVERY_PAGE = [...PAGES, SETTINGS_PAGE] as const;
export type Tab = (typeof EVERY_PAGE)[number]["tab"];

/**
 * The pages only the student's programme's regulations fill (the study plan by module, the faculty's exams and contacts): away
 * while the app doesn't have the programme yet (core `isOtherProgramme`), from the bar and the sidebar and as a route
 * (`ProgrammePage`, also on Studium's module pages). Studium stays: it lists the ILIAS courses (`OtherProgrammeStudy`).
 */
export const PROGRAMME_PAGES: ReadonlySet<Tab> = new Set<Tab>(["lernplan", "pruefungen", "kontakte"]);

/** What the bar and the sidebar draw of a tab's page. */
export const pageOfTab = (tab: Tab): Page => EVERY_PAGE.find((page) => page.tab === tab) ?? STUDY_PAGES[0];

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
