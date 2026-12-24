import { useMemo } from "react";
import type { DocumentsSnapshot } from "../../state/documents";
import { shallowEqual, useSnapshotSelector, type AppSnapshot } from "../../state/store";
import { count } from "../../ui/text";
import { BARS, pagesOf, type BarTab, type BarVersion } from "../../runtime/bars";
import type { Tab } from "../../runtime/pages";

/** What waits on the pages: a number where the page shows the counted things, a mark where they are one step further in. */
export interface NavCounts {
  /** Cards to learn today, unread mails. */
  pages: Readonly<Partial<Record<Tab, number>>>;
  /** New files or changes, which Heute leads to. */
  today: boolean;
  /** New files by module. */
  modules: ReadonlyMap<string, number>;
}

type Counted = Pick<AppSnapshot, "learning" | "mail" | "documents" | "timetableChanges">;

/** Unread mails are left out while their number is unknown: no login, no answer yet. That is no zero, and says nothing. */
export function navCounts({ learning, mail, documents, timetableChanges }: Counted): NavCounts {
  const { due } = learning;
  const cards = due.new + due.review + due.learning;
  const mails = mail.unread.kind === "known" ? mail.unread.count : 0;
  return {
    pages: { ...(cards > 0 ? { karteikarten: cards } : {}), ...(mails > 0 ? { postfach: mails } : {}) },
    today: documents.newFiles.length > 0 || documents.changes.length > 0 || timetableChanges.length > 0,
    modules: newFilesByModule(documents),
  };
}

function newFilesByModule(documents: DocumentsSnapshot): ReadonlyMap<string, number> {
  const files = new Map<string, number>();
  for (const { topFolderId } of documents.newFiles) {
    const code = documents.folder(topFolderId)?.folder.moduleCode;
    if (code) files.set(code, (files.get(code) ?? 0) + 1);
  }
  return files;
}

export function useNavCounts(): NavCounts {
  const counted = useSnapshotSelector(
    (s): Counted => ({
      learning: s.learning,
      mail: s.mail,
      documents: s.documents,
      timetableChanges: s.timetableChanges,
    }),
    shallowEqual,
  );
  return useMemo(() => navCounts(counted), [counted]);
}

/** A page's name with what waits there, for VoiceOver: "Karteikarten, 13 Karten fällig". */
export function spokenPage(page: { tab: Tab; label: string }, counts: NavCounts): string {
  const n = counts.pages[page.tab];
  if (page.tab === "heute" && counts.today) return `${page.label}, Neues`;
  if (!n) return page.label;
  return `${page.label}, ${page.tab === "postfach" ? count(n, "ungelesene Mail", "ungelesene Mails") : `${count(n, "Karte", "Karten")} fällig`}`;
}

/** What a tab of the bar or an entry of the sidebar shows at its symbol: a number, a dot, or nothing. */
export type Mark = number | "dot" | null;

export function pageMark(tab: Tab, counts: NavCounts): Mark {
  return counts.pages[tab] ?? (tab === "heute" && counts.today ? "dot" : null);
}

/** A tab of the bar: its pages' own mark; Mehr has a dot while something waits on a page it lists. */
export function barNews(
  bar: BarTab,
  { version, other, counts }: { version: BarVersion; other: boolean; counts: NavCounts },
): { mark: Mark; spoken: string } {
  const news = pagesOf(bar.pages, other).find((tab) => pageMark(tab, counts) !== null);
  if (news) return { mark: pageMark(news, counts), spoken: spokenPage({ tab: news, label: bar.label }, counts) };
  const inside = bar.key === "mehr" ? pagesOf(BARS[version].list.pages, other).filter((tab) => counts.pages[tab]) : [];
  if (!inside.length) return { mark: null, spoken: bar.label };
  const words = inside.map((tab) => (tab === "postfach" ? "ungelesene Mails" : "Karten fällig"));
  return { mark: "dot", spoken: [bar.label, ...words].join(", ") };
}

/** A module's name with its new files: "B180 Jahresabschluss, 2 neue Dateien". */
export function spokenModule(name: string, files: number): string {
  return files ? `${name}, ${count(files, "neue Datei", "neue Dateien")}` : name;
}
