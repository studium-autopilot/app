import { BOARD_COLOURS, type Board, type BoardEntry, type BoardLog } from "@studium-autopilot/core";
import { useMemo } from "react";
import { pageColours, useTheme, type PageColours } from "../../ui";

const HUES = BOARD_COLOURS.length;

/** A page's hue as the module colours number theirs: 1–6. */
export const hueOf = ({ color }: Pick<Board, "color">): number => BOARD_COLOURS.indexOf(color) + 1;

/** The choice whose options carry colours: a log's first, while each option has a hue of its own. */
export function colouredChoice(log: BoardLog): { field: string; options: readonly string[] } | null {
  const field = log.fields.find((candidate) => candidate.kind === "choice");
  return field?.options && field.options.length <= HUES ? { field: field.id, options: field.options } : null;
}

export interface BoardColours {
  page: PageColours;
  /** An option's colour wherever it shows: its chip, its entries, its chart. The first one has the page's. */
  option(log: BoardLog, field: string, option: unknown): PageColours | undefined;
  entry(log: BoardLog, entry: BoardEntry): PageColours;
}

export function useBoardColours(board: Pick<Board, "color">): BoardColours {
  const { look } = useTheme();
  const hue = hueOf(board);
  return useMemo(() => {
    const colours = Array.from({ length: HUES }, (_, i) => pageColours(look, ((hue - 1 + i) % HUES) + 1));
    const page = colours[0]!;
    const option: BoardColours["option"] = (log, field, value) => {
      const choice = colouredChoice(log);
      return choice?.field === field && typeof value === "string" ? colours[choice.options.indexOf(value)] : undefined;
    };
    return {
      page,
      option,
      entry(log, entry) {
        const choice = colouredChoice(log);
        return (choice && option(log, choice.field, entry.values[choice.field])) ?? page;
      },
    };
  }, [look, hue]);
}
