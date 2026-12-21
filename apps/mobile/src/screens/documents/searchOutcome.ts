/**
 * A document search's outcome as the results show it: the result with the text it was typed as, or "failed" when the search
 * threw, and the line that stands in place of the found documents when there are none to list.
 */
import type { DocumentSearch } from "../../state/documents";

/** A search's result with the text it was typed as (the correction line quotes it as typed). */
export type SearchState = (DocumentSearch & { typed: string }) | { kind: "failed" };

/** The search for `typed`, "failed" when it threw: the student sees that it didn't work, never an empty list. */
export function settleSearch(search: Promise<DocumentSearch>, typed: string): Promise<SearchState> {
  return search.then(
    (result) => ({ ...result, typed }),
    () => ({ kind: "failed" }),
  );
}

/**
 * The line in place of the documents for a search that lists none: the page's empty state, or, with modules found above
 * (`withModules`), a quiet line about the documents.
 */
export function searchNotice(
  search: Exclude<SearchState, { kind: "ok" }>,
  withModules: boolean,
): { text: string; quiet: boolean } {
  if (search.kind === "failed") return { text: "Die Suche hat nicht geklappt. Versuch es noch einmal.", quiet: false };
  return withModules
    ? { text: "Unterlagen ab 3 Buchstaben.", quiet: true }
    : { text: "Mindestens 3 Buchstaben.", quiet: false };
}
