/** Test support, imported only by tests: an invented page of the student's own with two entries, as the snapshot carries it. */
import { agentBoards, readBoard, type AgentSnapshot, type Board, type BoardEntry } from "@studium-autopilot/core";

export const PAGE = {
  id: "leseliste",
  title: "Leseliste",
  symbol: "book",
  color: "pink",
  headline: { label: "Seiten diese Woche", log: "gelesen", fold: "sum", field: "seiten", over: "week", goal: 60 },
  logs: [
    {
      id: "gelesen",
      title: "Gelesen",
      fields: [
        { id: "text", label: "Text", kind: "choice", options: ["Mankiw", "Akerlof"] },
        { id: "seiten", label: "Seiten", kind: "number" },
      ],
    },
  ],
  blocks: [{ kind: "log", log: "gelesen" }],
};

export const LAYOUT: Board = (() => {
  const read = readBoard(PAGE);
  if (read.kind !== "ok") throw new Error(read.problems.join());
  return read.board;
})();

/** `snapshot` with the page in use and 12 and 8 pages read today, `listed` of the two entries in the upload. */
export function withPageRows(snapshot: AgentSnapshot, listed = 1): AgentSnapshot {
  const entries = [12, 8].map((seiten, i): BoardEntry => ({
    id: `e${i}`,
    log: "gelesen",
    date: snapshot.today,
    values: { text: "Mankiw", seiten },
  }));
  return { ...snapshot, boards: agentBoards([{ board: LAYOUT, state: "on", entries }], snapshot.today, listed) };
}
