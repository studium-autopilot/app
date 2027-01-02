import type { SFSymbol } from "expo-symbols";
import { decodeComponent } from "./decode";

/** The pages of the study, in the order of the ≡ menu, first in it. */
export const STUDY_PAGES = [
  { href: "/", label: "Heute", symbol: "sun.max" },
  { href: "/termine", label: "Termine", symbol: "calendar" },
  { href: "/pruefungen", label: "Prüfungen", symbol: "pencil.line" },
  { href: "/studium", label: "Studium", symbol: "graduationcap" },
  { href: "/lernplan", label: "Lernplan", symbol: "checklist" },
  { href: "/karteikarten", label: "Karteikarten", symbol: "rectangle.stack" },
  { href: "/postfach", label: "Postfach", symbol: "envelope" },
] as const satisfies readonly { href: string; label: string; symbol: SFSymbol }[];

/** Pages around the study, one per line under the study's pages, above the "Module" row. */
export const CAMPUS_PAGES = [
  { href: "/mensa", label: "Mensa", symbol: "fork.knife" },
  { href: "/kontakte", label: "Kontakte & Orte", symbol: "mappin.and.ellipse" },
] as const satisfies readonly { href: string; label: string; symbol: SFSymbol }[];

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
} as const satisfies { href: string; label: string; symbol: SFSymbol };

export type PageHref = (typeof PAGES)[number]["href"] | typeof SETTINGS_PAGE.href;

/** Studium's own pages under it, not modules: the Musterstudienplan (`/studium/musterplan`) and the search (`/studium/suche`). */
const UNDER_STUDY: ReadonlySet<string> = new Set(["musterplan", "suche"]);

/**
 * What the menu highlights for the open screen: the page whose path it lies under (an event under Termine), or on a module
 * screen that module instead (the menu highlights its "Module" row while the modules are folded).
 */
export function openInMenu(pathname: string): { page: PageHref | null; module: string | null } {
  const [first = "", second, third] = pathname.split("/").filter(Boolean);
  // A module's Modulinfo (`/studium/info/[code]`) highlights its module, as its page does.
  const code =
    first === "studium"
      ? second === "info"
        ? third
        : second && !UNDER_STUDY.has(second)
          ? second
          : undefined
      : undefined;
  const module = code === undefined ? null : decodeComponent(code);
  if (module) return { page: null, module };
  return { page: [...PAGES, SETTINGS_PAGE].find((p) => p.href === `/${first}`)?.href ?? null, module: null };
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
 * Where an address leads that no screen has (`app/+not-found.tsx`), such as one from an older or newer version: the page it lies
 * under, or Heute.
 */
export function closestPage(path: string): string {
  const first = `/${path.split(/[/?#]/).find(Boolean) ?? ""}`;
  if ([...PAGES, SETTINGS_PAGE].some((page) => page.href === first)) return first;
  const moved = replacedPath(first);
  return moved === first ? "/" : moved;
}

/**
 * A deep link (`-saRoute`) opens the way taps do: a detail screen on top of its page (a topic of Einstellungen on its list), so
 * back leads there. Returns the screens to push after Heute, which is always the first.
 */
export function deepLinkStack(link: string): string[] {
  const route = replacedPath(link);
  const path = route.split("?")[0] ?? route;
  const [first, second] = path.split("/").filter(Boolean);
  if (!first) return [];
  return second && [...PAGES, SETTINGS_PAGE].some((p) => p.href === `/${first}`) ? [`/${first}`, route] : [route];
}
