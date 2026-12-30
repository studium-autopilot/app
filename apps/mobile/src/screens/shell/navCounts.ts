import { useMemo } from "react";
import type { DocumentsSnapshot } from "../../state/documents";
import { shallowEqual, useSnapshotSelector, type AppSnapshot } from "../../state/store";
import { count } from "../../ui/text";

/** What waits behind ≡'s rows, a number each and nothing for none. */
export interface NavCounts {
  /** Cards to learn today, as Heute's tile and Karteikarten count them. */
  cards: number;
  /** Unread mails, 0 while their number is unknown (no login, no answer yet): the row then says nothing. */
  mails: number;
  /** New files by module. */
  modules: ReadonlyMap<string, number>;
}

type Counted = Pick<AppSnapshot, "learning" | "mail" | "documents">;

export function navCounts({ learning, mail, documents }: Counted): NavCounts {
  const { due } = learning;
  return {
    cards: due.new + due.review + due.learning,
    mails: mail.unread.kind === "known" ? mail.unread.count : 0,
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
    (s): Counted => ({ learning: s.learning, mail: s.mail, documents: s.documents }),
    shallowEqual,
  );
  return useMemo(() => navCounts(counted), [counted]);
}

/** The number at a page's row. */
export const pageCount = (href: string, counts: NavCounts): number =>
  href === "/karteikarten" ? counts.cards : href === "/postfach" ? counts.mails : 0;

/** A page's name with what waits there, for VoiceOver: "Karteikarten, 13 Karten fällig", "Postfach, 3 ungelesene Mails". */
export function spokenPage(page: { href: string; label: string }, counts: NavCounts): string {
  const n = pageCount(page.href, counts);
  if (!n) return page.label;
  return page.href === "/postfach"
    ? `${page.label}, ${count(n, "ungelesene Mail", "ungelesene Mails")}`
    : `${page.label}, ${count(n, "Karte", "Karten")} fällig`;
}

/** A module's name with its new files: "B180 Jahresabschluss, 2 neue Dateien". */
export function spokenModule(name: string, files: number): string {
  return files ? `${name}, ${count(files, "neue Datei", "neue Dateien")}` : name;
}

/** Whether the "Module" row folds new files away; unfolded, each module's own row says how many. */
export const newsFolded = (modules: readonly string[], counts: NavCounts, unfolded: boolean): boolean =>
  !unfolded && modules.some((code) => counts.modules.has(code));

/** The "Module" row with how many it holds: "Module 6, neue Dateien" (`newsFolded`). */
export const spokenModules = (modules: number, news: boolean): string =>
  `Module ${modules}${news ? ", neue Dateien" : ""}`;
