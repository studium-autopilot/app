import { shortDate, weekdayLong } from "../../../../ui/text";
import type { WeekDay } from "./cells";

/** A folded day as VoiceOver reads it: its name, then every class with what the open day would show. */
export function spokenDay({ date, blocks, free }: WeekDay): string {
  const what = blocks.length ? blocks.map((block) => block.spoken) : [free ?? "keine Veranstaltung"];
  return [`${weekdayLong(date)}, ${shortDate(date, date).split(" ")[1] ?? ""}`, ...what].join("; ");
}
