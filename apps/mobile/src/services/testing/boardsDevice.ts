/** Test support: a device whose assistant proposes the demo's thesis page, and what it sends. */
import type { BoardChange } from "@studium-autopilot/connector/client";
import { seededUnit } from "@studium-autopilot/core";
import { demoBoards } from "@studium-autopilot/demo";
import { loadUserState } from "../../data/userRepo";
import type { Act } from "../../state/learningActions";
import { applyPlanChange, undoAssistantChanges } from "../assistantChanges";
import { boardActions } from "../boardActions";
import { mathe, MINUTE, NOON } from "./cardsDevice";

const [thesis] = demoBoards({ now: () => NOON }, ["thesis"]);
export const PAGE = thesis!.board;
export const SESSION = PAGE.logs[0]!;
export const values = Object.fromEntries(
  SESSION.fields.map((field) => [field.id, field.kind === "number" ? 300 : (field.options?.[0] ?? "x")]),
);
export const ENTRY = { log: SESSION.id, date: "2026-11-15", values };

/** A device without the page, and an assistant that proposes it. */
export async function fresh(by = "d") {
  const m = await mathe();
  // Every device draws its own ids.
  let drawn = 0;
  m.rt.deps.random = () => seededUnit(`${by}${++drawn}`);
  m.later(MINUTE);
  const act: Act = ((run: (rt: typeof m.rt, ...args: never[]) => unknown) =>
    (...args: never[]) =>
      run(m.rt, ...args)) as unknown as Act;
  const claude = { client: "claude.ai", kind: "web" as const };
  let sentId = 0;
  const apply = async (board: BoardChange, sent = NOON, from: { client: string; kind: "web" } = claude) =>
    applyPlanChange(
      m.rt,
      { id: `${by}${++sentId}`, sent, from, change: { v: 1 as const, board }, late: false },
      (d) => d,
    );
  const pages = async () => (await loadUserState(m.rt.db)).boards;
  return { ...m, apply, pages, boards: boardActions(act), undo: () => undoAssistantChanges(m.rt) };
}
export const PROPOSED = { id: PAGE.id, layout: PAGE, entries: [ENTRY, ENTRY] };
