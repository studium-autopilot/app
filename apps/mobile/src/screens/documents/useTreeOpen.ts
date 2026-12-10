import { useCallback, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { keptOpen } from "./treeModel";

/**
 * What the module page's tree remembers while the page is shown: the nodes opened or closed by hand, what opened by itself, and
 * the search typed. The page holds it (`ModuleDetail`), so switching to Überblick and back, or turning the iPad between one
 * column and two, finds the tree as it was left. Never stored (Philip, 06.12.).
 */
export interface TreeMemory {
  hand: ReadonlyMap<string, boolean>;
  setHand: Dispatch<SetStateAction<ReadonlyMap<string, boolean>>>;
  opened: MutableRefObject<ReadonlySet<string> | null>;
  query: string;
  setQuery: (query: string) => void;
}

export function useTreeMemory(): TreeMemory {
  const [hand, setHand] = useState<ReadonlyMap<string, boolean>>(new Map());
  const opened = useRef<ReadonlySet<string> | null>(null);
  const [query, setQuery] = useState("");
  return { hand, setHand, opened, query, setQuery };
}

/**
 * Which nodes of the module page's tree are open: what the student opened or closed by hand, else what opened by itself
 * (`auto`, the folders that hold something new). What opened by itself stays open while the page is shown: a folder that closed
 * the moment its new file was opened would pull the rows away under the finger; what a refresh adds meanwhile opens on the next
 * visit (`keptOpen`). Then only what is still new opens, and once nothing is, the tree is plain again.
 */
export function useTreeOpen(auto: ReadonlySet<string>, memory: TreeMemory): { isOpen: (key: string) => boolean; toggle: (key: string) => void } {
  const { hand, setHand, opened } = memory;
  const kept = keptOpen(opened.current, auto);
  opened.current = kept;
  const isOpen = useCallback((key: string) => hand.get(key) ?? kept?.has(key) ?? false, [hand, kept]);
  const toggle = useCallback(
    (key: string) =>
      setHand((now) => {
        const next = new Map(now);
        next.set(key, !(now.get(key) ?? opened.current?.has(key) ?? false));
        return next;
      }),
    [setHand, opened],
  );
  return { isOpen, toggle };
}
