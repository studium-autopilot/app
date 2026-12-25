/** The board's colours: slate, ivory type and the modules' colours as chalk, all from the theme. */
import { atLuminance, mix, ON_FIELD, type Theme } from "../../../../ui/tokens";

/** Bright enough for small words on the slate in both schemes (4.5:1), and a ground dark ink stands on. */
const CHALK_LUMINANCE = 0.42;

export interface Slate {
  board: string;
  /** The open day's column, a trace lighter than the board. */
  open: string;
  ink: string;
  soft: string;
  /** The ruled lines between the hours. */
  line: string;
  amber: string;
  /** An exam's red as chalk. */
  exam: string;
  /** Dark words on a chalk fill. */
  print: string;
  paper: string;
  chalk: (colour: string) => string;
}

export function slateOf({ colors, scheme }: Pick<Theme, "colors" | "scheme">): Slate {
  // Dark's stage lies under the page's level: the board has to stand out from the page there too.
  const board = scheme === "dark" ? mix(colors.stageTrack, colors.stage, 0.5) : colors.stage;
  return {
    board,
    open: mix(colors.onStage, board, 0.07),
    ink: colors.onStage,
    soft: colors.onStageMuted,
    line: mix(colors.onStageMuted, board, 0.28),
    amber: ON_FIELD.amber,
    exam: atLuminance(colors.bad, CHALK_LUMINANCE),
    print: ON_FIELD.print,
    paper: ON_FIELD.paper,
    chalk: (colour) => atLuminance(colour, CHALK_LUMINANCE),
  };
}
