/** The inks on the poster's field, each readable on every field colour (`contrast`, checked in the tests). */
import { mix, ON_FIELD } from "../../../../ui";

/** Second to `ON_FIELD.ink`. */
export const paleOn = (field: string) => mix(ON_FIELD.ink, field, 0.78);
/** A quiet surface on the field: a day of the calendar. */
export const veilOn = (field: string) => mix(ON_FIELD.paper, field, 0.13);
/** A line that only divides. */
export const lineOn = (field: string) => mix(ON_FIELD.paper, field, 0.4);
/** The foot under the field, the field's own colour in its shade. */
export const footOn = (field: string) => mix(ON_FIELD.print, field, 0.42);
/** A class's colour as a light surface with dark type on it. */
export const paperOf = (colour: string) => mix(colour, ON_FIELD.paper, 0.35);
/** The same once it is over: sunk into the field, light type on it. */
export const pastOf = (colour: string, field: string) => mix(paperOf(colour), field, 0.14);
