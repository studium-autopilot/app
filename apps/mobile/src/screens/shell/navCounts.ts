import { useMemo } from "react";
import type { DocumentsSnapshot } from "../../state/documents";
import { shallowEqual, useSnapshotSelector, type AppSnapshot } from "../../state/store";
import { count } from "../../ui/text";

/** What waits behind ≡'s rows, a number each and nothing for none. */
export interface NavCounts {
  /** Unread mails, 0 while their number is unknown (no login, no answer yet): the row then says nothing. */
  mails: number;
  /** New files by module. */
  modules: ReadonlyMap<string, number>;
}

type Counted = Pick<AppSnapshot, "mail" | "documents">;

export function navCounts({ mail, documents }: Counted): NavCounts {
  return { mails: mail.unread.kind === "known" ? mail.unread.count : 0, modules: newFilesByModule(documents) };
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
  const counted = useSnapshotSelector((s): Counted => ({ mail: s.mail, documents: s.documents }), shallowEqual);
  return useMemo(() => navCounts(counted), [counted]);
}

/** The number at a page's row. */
export const pageCount = (href: string, counts: NavCounts): number => (href === "/postfach" ? counts.mails : 0);

/** A page's name with what waits there, for VoiceOver: "Postfach, 3 ungelesene Mails". */
export function spokenPage(page: { href: string; label: string }, counts: NavCounts): string {
  const mails = pageCount(page.href, counts);
  return mails ? `${page.label}, ${count(mails, "ungelesene Mail", "ungelesene Mails")}` : page.label;
}

/** A module's name with its new files: "B180 Jahresabschluss, 2 neue Dateien". */
export function spokenModule(name: string, files: number): string {
  return files ? `${name}, ${count(files, "neue Datei", "neue Dateien")}` : name;
}
