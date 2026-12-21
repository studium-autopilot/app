import { useEffect, useState } from "react";
import { useActions } from "../../state/store";
import { settleSearch, type SearchState } from "./searchOutcome";

/** Waits this long after the last keystroke before it searches. */
const DEBOUNCE_MS = 250;

/**
 * The search of the documents for what is typed, null while nothing is. The last result stays until the next one arrives, so
 * the list doesn't flicker while typing.
 */
export function useDocumentSearch(query: string): SearchState | null {
  const actions = useActions();
  const [result, setResult] = useState<SearchState | null>(null);
  const typed = query.trim();
  useEffect(() => {
    if (!typed) return;
    let current = true;
    const timer = setTimeout(() => {
      settleSearch(actions.documents.searchDocuments(typed), typed).then((search) => current && setResult(search));
    }, DEBOUNCE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [actions, typed]);
  return typed ? result : null;
}
