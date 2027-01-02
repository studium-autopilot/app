import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { folderChoice, type FolderState, type PickProblem } from "../../native/folderChoice";
import { Row, RowGroup, SPACE, Txt } from "../../ui";
import { folderRow, NOT_LOCAL_TEXT } from "./folderText";

/** The student's folder where they pick it (`folderChoice`): the storage step on Android, the login's page on Windows, Einstellungen on both. */
export interface FolderPick {
  /** Null while it is read. */
  state: FolderState | null;
  /** Why the last pick changed nothing. */
  problem: PickProblem | null;
  pick: () => Promise<void>;
}

/**
 * Android's storage step asks for the folder the documents go to (`folderChoice`). Its state is read as the step opens, so after a
 * reinstall the step shows the folder whose grant is gone and the picker opens on it again; the step's button picks until a
 * folder is ready (`OnboardingScreen`). Einstellungen' row picks the same way, and reads the state again when `recheck` changes
 * (a refresh that started or ended).
 */
export function useFolderPick(recheck?: unknown): FolderPick | null {
  const [state, setState] = useState<FolderState | null>(null);
  const [problem, setProblem] = useState<PickProblem | null>(null);
  useEffect(() => {
    let live = true;
    void folderChoice?.state().then((read) => live && setState(read));
    return () => {
      live = false;
    };
  }, [recheck]);
  useEffect(() => folderChoice?.onChange?.(setState), []);
  const pick = useCallback(async () => {
    if (!folderChoice) return;
    const result = await folderChoice.pick();
    setProblem(result.kind === "picked" || result.kind === "cancelled" ? null : result.kind);
    if (result.kind === "picked") setState(await folderChoice.state());
  }, []);
  return folderChoice ? { state, problem, pick } : null;
}

/** The folder as one row, which picks another one when tapped, and the sentence for a refused cloud folder under it. */
export function FolderStep({ folder }: { folder: FolderPick }) {
  const row = folderRow(folder.state);
  return (
    <View style={styles.stack}>
      <RowGroup>
        <Row
          symbol={{ name: "folder" }}
          title={row.title}
          meta={row.meta}
          end={{ kind: "pick", picked: row.picked }}
          onPress={() => void folder.pick()}
        />
      </RowGroup>
      {folder.problem === "notLocal" ? (
        <Txt variant="meta" tone="warn">
          {NOT_LOCAL_TEXT}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACE.s },
});
