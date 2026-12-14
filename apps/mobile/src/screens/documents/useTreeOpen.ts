import { useCallback, useState, type Dispatch, type SetStateAction } from "react";

/**
 * What the module page's tree remembers while the page is shown: the nodes opened or closed by hand, and the search typed. The
 * page holds it (`ModuleDetail`), so switching to Überblick and back, or turning the iPad between one column and two, finds the
 * tree as it was left. Never stored (Philip, 06.12.).
 */
export interface TreeMemory {
  hand: ReadonlyMap<string, boolean>;
  setHand: Dispatch<SetStateAction<ReadonlyMap<string, boolean>>>;
  query: string;
  setQuery: (query: string) => void;
}

export function useTreeMemory(): TreeMemory {
  const [hand, setHand] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [query, setQuery] = useState("");
  return { hand, setHand, query, setQuery };
}

/**
 * Which nodes of the module page's tree are open: only what the student opened by hand. Nothing opens because something new came
 * (Philip, 14.12.); the new is tinted where it lies and "Alle 28 neuen Unterlagen" leads the tree.
 */
export function useTreeOpen(memory: TreeMemory): { isOpen: (key: string) => boolean; toggle: (key: string) => void } {
  const { hand, setHand } = memory;
  const isOpen = useCallback((key: string) => hand.get(key) ?? false, [hand]);
  const toggle = useCallback(
    (key: string) =>
      setHand((now) => {
        const next = new Map(now);
        next.set(key, !(now.get(key) ?? false));
        return next;
      }),
    [setHand],
  );
  return { isOpen, toggle };
}
