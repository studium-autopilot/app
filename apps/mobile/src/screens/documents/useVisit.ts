import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { useActions } from "../../state/store";

/**
 * The page shows these folders, the page's own first: whenever the student comes to it, what they hold is read again quietly
 * (`visitFolders`). One that opens while the page is in sight is the tap's to read.
 */
export function useVisit(folders: readonly string[]): void {
  const { visitFolders } = useActions().documents;
  const page = folders[0];
  const shown = useRef(folders);
  useEffect(() => {
    shown.current = folders;
  });
  useFocusEffect(useCallback(() => void (page && visitFolders(shown.current)), [page, visitFolders]));
}
