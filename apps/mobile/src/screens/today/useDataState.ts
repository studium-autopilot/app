import { useSnapshotSelector } from "../../state/store";
import { missingData, type MissingData } from "./dataState";

/** What was never loaded on this device (`missingData`), and `login`: whether ILIAS and Alma can bring anything at all. */
export function useMissingData(): MissingData & { login: boolean } {
  const connections = useSnapshotSelector((s) => s.connections);
  const hasCentral = useSnapshotSelector((s) => s.study.events.some((event) => event.source === "central"));
  return { ...missingData(connections, hasCentral), login: connections.uniLogin.stored };
}
