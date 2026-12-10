import type { PlanChapter } from "../../services/planView";
import { CellStrip } from "../../ui/CellStrip";
import { useTheme } from "../../ui/useTheme";
import { chapterCells } from "./planChartModel";
import { planColours } from "./planColours";

/**
 * A module's chapters as a strip of equal cells in list order: understood filled, overdue in the warning mark (filled, or its
 * outline: `planColours`), the rest an outline; a chapter with some sub-chapters ticked fills that share. The words beside it
 * ("3 überfällig", "2 von 12 Kapiteln verstanden") name the cells, so the strip needs no legend.
 */
export function ChapterStrip({ chapters, height = 12 }: { chapters: readonly PlanChapter[]; height?: number }) {
  const { look } = useTheme();
  const colours = planColours(look);
  const overdue = colours.overdueOutlined ? { edge: colours.overdue } : { rest: colours.overdue };
  const cells = chapterCells(chapters).map(({ key, state, share }) =>
    state === "understood"
      ? { key, fill: colours.understood }
      : { key, fill: colours.understood, share, ...(state === "overdue" ? overdue : { edge: colours.open }) },
  );
  return <CellStrip cells={cells} height={height} gap={chapters.length > 24 ? 2 : 3} />;
}
