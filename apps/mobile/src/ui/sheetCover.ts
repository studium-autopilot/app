import { createContext, useCallback, useContext, useEffect, useState } from "react";

/** The pages' layout counts the sheets of a page's own that are up (`Sheet`), so its band can cover the head (`StatusBand`). */
const SheetCoverContext = createContext<(by: 1 | -1) => void>(() => undefined);

export const SheetCoverProvider = SheetCoverContext.Provider;

/** For the pages' layout: how many sheets are up, and the function they report with (pass it to `SheetCoverProvider`). */
export function useSheetCount(): [number, (by: 1 | -1) => void] {
  const [count, setCount] = useState(0);
  const report = useCallback((by: 1 | -1) => setCount((now) => now + by), []);
  return [count, report];
}

/** A sheet that isn't a route reports itself while it is up; outside the pages nobody listens. */
export function useSheetCover(open: boolean) {
  const report = useContext(SheetCoverContext);
  useEffect(() => {
    if (!open) return;
    report(1);
    return () => report(-1);
  }, [open, report]);
}
