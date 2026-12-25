import type { ReactNode } from "react";
import type { Day } from "./dayTypes";

/** What each design gets; it draws the page's head, the day and what is due, and nothing of the store itself. */
export interface LookProps {
  day: Day;
  /** The page's own head with search and, in the bar's version C, the round button (`TodayGreeting`); Plakat draws its own. */
  greeting: ReactNode;
  name: string | undefined;
  /** The study semester's forms, longest first ("3. FS · WS 2026/27"). */
  semester: readonly string[];
  /** The week's card with ‹ ›, the group choice and every room; null while the exams' card stands in its place. */
  week: ReactNode;
  /** A design whose colour reaches the screen's top edge says which one and how far down the page it goes; null: none. */
  onField: (field: LookField | null) => void;
}

export interface LookField {
  colour: string;
  height: number;
}
