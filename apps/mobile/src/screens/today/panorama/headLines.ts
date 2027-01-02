/** The lines under the greeting in the picture's sky: the date and what it is in the semester. */
import type { IsoDate } from "@studium-autopilot/core";
import { joinParts, textWidth } from "../../../ui/text";
import { SPACE } from "../../../ui/tokens";
import { dateIn } from "../todayHead";
import type { Head } from "../river/riverWords";
import { spireAt } from "./places";

export interface HeadLinesInput {
  today: IsoDate;
  /** What today is in the semester. */
  status: string;
  /** The week the student looks at; null, the boat is at today. */
  week: Head | null;
  /** The card's width, and where its words begin. */
  width: number;
  inset: number;
  /** The text's size as drawn. */
  size: number;
  /** An iPad's picture at a usual text size: there one line may hold both. */
  wide: boolean;
}

/**
 * On a wide picture the date and the week share a line, unless today's would run into the church's spire, which stands as high.
 * Today's decides for every week, or the picture would jump under the finger on the river.
 */
export function headLines({ today, status, week, width, inset, size, wide }: HeadLinesInput): readonly string[] {
  const room = width - 2 * inset;
  const short = dateIn(today, room / 2, size);
  const shared = joinParts(short, status);
  const oneLine = wide && inset + textWidth(shared, "semibold", size) + SPACE.l <= spireAt(width);
  const [day, second] = week ? [week.sub, week.title] : [oneLine ? short : dateIn(today, room, size), status];
  return oneLine ? [joinParts(day, second)] : [day, second];
}
