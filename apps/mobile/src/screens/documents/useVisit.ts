import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { useActions } from "../../state/store";

/** The page shows this folder: whenever the student comes to it, what it holds is read again quietly (`visitFolders`). */
export function useVisit(folder: string | null): void {
  const { visitFolders } = useActions().documents;
  useFocusEffect(useCallback(() => void (folder && visitFolders([folder])), [folder, visitFolders]));
}
