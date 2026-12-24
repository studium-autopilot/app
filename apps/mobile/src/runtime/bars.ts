import type { SFSymbol } from "expo-symbols";
import { PROGRAMME_PAGES, type Tab } from "./pages";

/**
 * Which pages a phone's five tabs name. Every page is a tab of one navigator (`app/(seiten)/_layout.tsx`); the bar draws the ones
 * named here, and the marks, the rows on top of Einstellungen and the way back from a page without a name all follow from it.
 * A sidebar names every page and reads none of this.
 */
export type BarVersion = "a" | "b" | "c";

/** Philip tries all three and then chooses; the other two and `BAR_TRIAL` go with that. */
export const BAR_VERSION: BarVersion = "a";
/** Whether Einstellungen offers the three versions: only ever on in a build of Philip's own. */
export const BAR_TRIAL: boolean = false;

export interface BarTab {
  key: "heute" | "termine" | "studium" | "lernen" | "postfach" | "mehr";
  label: string;
  symbol: SFSymbol;
  /** The chosen tab's symbol, filled where Apple has it so. */
  filled: SFSymbol;
  /** The tab's pages: two share its title line, and the tab opens the one used last. */
  pages: readonly Tab[];
}

interface Bar {
  tabs: readonly BarTab[];
  /** The pages no tab names, listed on top of Einstellungen, and that page's title there. */
  list: { title: string; pages: readonly Tab[] };
}

const HEUTE: BarTab = { key: "heute", label: "Heute", symbol: "sun.max", filled: "sun.max.fill", pages: ["heute"] };
const TERMINE: BarTab = {
  key: "termine",
  label: "Termine",
  symbol: "calendar",
  filled: "calendar",
  pages: ["termine"],
};
const DATES: BarTab = { ...TERMINE, pages: ["termine", "pruefungen"] };
const STUDIUM: BarTab = {
  key: "studium",
  label: "Studium",
  symbol: "graduationcap",
  filled: "graduationcap.fill",
  pages: ["studium"],
};
const LERNEN: BarTab = {
  key: "lernen",
  label: "Lernen",
  symbol: "rectangle.stack",
  filled: "rectangle.stack.fill",
  pages: ["lernplan", "karteikarten"],
};
const POSTFACH: BarTab = {
  key: "postfach",
  label: "Postfach",
  symbol: "envelope",
  filled: "envelope.fill",
  pages: ["postfach"],
};
const MEHR: BarTab = {
  key: "mehr",
  label: "Mehr",
  symbol: "ellipsis",
  filled: "ellipsis",
  pages: ["einstellungen"],
};

export const BARS: Readonly<Record<BarVersion, Bar>> = {
  a: {
    tabs: [HEUTE, DATES, STUDIUM, LERNEN, MEHR],
    list: { title: "Mehr", pages: ["postfach", "mensa", "kontakte"] },
  },
  b: {
    tabs: [HEUTE, TERMINE, STUDIUM, POSTFACH, MEHR],
    list: { title: "Mehr", pages: ["pruefungen", "lernplan", "karteikarten", "mensa", "kontakte"] },
  },
  c: {
    tabs: [HEUTE, DATES, STUDIUM, LERNEN, POSTFACH],
    list: { title: "Campus & Einstellungen", pages: ["mensa", "kontakte"] },
  },
};

/** The tabs without the pages a programme the app doesn't have lacks (`other`). */
export function pagesOf(pages: readonly Tab[], other: boolean): readonly Tab[] {
  return other ? pages.filter((tab) => !PROGRAMME_PAGES.has(tab)) : pages;
}

/** Where ‹ leads from the first page of a tab the bar doesn't name: to the page that lists it; null for one in the bar. */
export function listedOn(version: BarVersion, tab: Tab): Tab | null {
  if (BARS[version].tabs.some(({ pages }) => pages.includes(tab))) return null;
  return tab === "einstellungen" ? "heute" : "einstellungen";
}

/** The bar's tab that is marked while a page of `tab` is open: its own, else the one that leads there (Mehr; Heute in C). */
export function markedTab(version: BarVersion, tab: Tab): BarTab {
  const { tabs } = BARS[version];
  const own = (page: Tab) => tabs.find(({ pages }) => pages.includes(page));
  return own(tab) ?? own("einstellungen") ?? HEUTE;
}

/**
 * The page a tap on `bar` opens, from the open page's tab and the ones used last by the bar's tabs: one of its own, the first until
 * another was used. Mehr also opens a page it lists again, as the student left it. Null: it is open already.
 */
export function tapped(input: {
  version: BarVersion;
  bar: BarTab;
  open: Tab;
  last: Tab | undefined;
  other: boolean;
}): { tab: Tab; atStart: boolean } | null {
  const { version, bar, open, last, other } = input;
  const own = pagesOf(bar.pages, other);
  const first = own[0] ?? "heute";
  if (own.includes(open)) return null;
  // On a page only this tab leads to (Mensa: Mehr): back to the list.
  if (markedTab(version, open).key === bar.key) return { tab: first, atStart: true };
  const kept = bar.key === "mehr" ? [...own, ...pagesOf(BARS[version].list.pages, other)] : own;
  return { tab: last && kept.includes(last) ? last : first, atStart: false };
}
