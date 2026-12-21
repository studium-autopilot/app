import { type Look, mark } from "../../ui/tokens";

/**
 * The colours of the session tiles' badges and the files bar on the mark steps (`theme.mark`), by brightness first as Heute's semester strip (Philip, 11.11.: categories
 * part by brightness, not hue alone): what is new is the far step, 3:1 beyond the middle; sessions with files (the module's
 * colour) and the other files are the middle step, 3:1 from the card; a session without files is an outline in the middle
 * step, one to come a dashed one. So "neu" stands out of any module's colour, also a blue one.
 */
export interface DocumentColours {
  /** New files and versions, sessions with something new. */
  news: string;
  /** Sessions with files, in the module's colour. */
  files: string;
  /** The files bar's other files. */
  rest: string;
  /** Outlines: a session that passed without files, one to come. */
  edge: string;
}

export function documentColours(
  look: Look,
  colours: { info: string; module: string; neutral: string },
): DocumentColours {
  return {
    news: mark(look, colours.info, "strong"),
    files: mark(look, colours.module, "middle"),
    rest: mark(look, colours.neutral, "middle"),
    edge: mark(look, colours.neutral, "middle"),
  };
}
