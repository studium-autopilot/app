import { SPACE } from "../../ui";

/** The step's page over the keyboard, in points of its content. */
export interface TypingPage {
  /** What is left of the page over the keyboard and the step's button. */
  view: number;
  /** The whole step, without the room this gave it. */
  content: number;
  /** Where the step's heading ends; 0 without one. */
  heading: number;
}

/** A label over its field at the default text size, with its gap. */
const LABEL = 22;

/**
 * Where the page rests while the student types into a field that stands from `top` to `bottom`: the field with its label at the
 * top of what is left, what belongs to it under it (a search's hits, the password under the user name). The heading shows whole
 * or not at all, never cut by the stage: where the page is too short to scroll past it, it stays, if the field fits under it;
 * else `room` under the step lets it go. `labelScale` is how much the label grows with the text size (`textScale`).
 */
export function restForTyping(
  page: TypingPage,
  field: { top: number; bottom: number },
  labelScale: number,
): { y: number; room: number } {
  const wanted = Math.max(page.heading, field.top - LABEL * labelScale - SPACE.s);
  const reach = Math.max(0, page.content - page.view);
  if (wanted <= reach) return { y: wanted, room: 0 };
  if (reach >= page.heading) return { y: reach, room: 0 };
  if (field.bottom + SPACE.s <= page.view) return { y: 0, room: 0 };
  return { y: wanted, room: wanted - reach };
}
