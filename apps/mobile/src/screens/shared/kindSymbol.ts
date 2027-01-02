import type { SFSymbol } from "expo-symbols";
import type { DateKind } from "../../ui";

/** An exam period's clipboard holds several exams where an exam is one pencil; a lecture-free entry is a pause, as the university names its breaks. */
export const KIND_SYMBOL: Readonly<Record<DateKind, SFSymbol>> = {
  deadline: "hourglass",
  exam: "pencil.line",
  uni: "building.columns",
  event: "person.2",
  examPeriod: "pencil.and.list.clipboard",
  lectureFree: "pause",
};
