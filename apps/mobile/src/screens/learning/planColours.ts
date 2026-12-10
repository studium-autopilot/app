import { chipColours } from "../../ui/chipColours";
import { MARK_COLOURS, colourSetOf, markStep, schemeOf, type Look } from "../../ui/theme";

export interface PlanColours {
  /**
   * Understood filled in the done mark, overdue (and the weeks' catch-up) in the warning mark, open an outline: a module's
   * chapter strip and the weeks' columns say the same states the same way.
   */
  understood: string;
  overdue: string;
  /** Overdue is a line as open is (1.5 pt), in its own colour: where its mark is as bright as understood's. */
  overdueOutlined: boolean;
  open: string;
  /** An exam as a dot, where a week is too narrow for its chip: the chip's colour at full strength. */
  exam: string;
}

/**
 * The plan's marks by state, never by module: five module colours can't stand 3:1 apart from each other and from a card (the
 * marks have two steps), and in dark mode their tints read as one grey (Philip, 12.11.: "the visualization isn't clear enough
 * it confuses"). Understood is filled and open an outline, a shape of its own. Overdue is filled where its mark stands a step
 * from understood's (light), so the two part by brightness. Where both take the bright step (dark: a deeper amber is a rust
 * on the slate) it is an outline too, the amber one: filled says done, a line says still to do, and the amber line is 3:1
 * brighter than open's. The module colour stays in the code block beside them.
 */
export function planColours(look: Look): PlanColours {
  const marks = MARK_COLOURS[look];
  // The Obsidian set's dot is the chip's mark, the exam colour itself, as its marks are and the phone's month draws it.
  const exam = chipColours(look, "exam");
  const obsidian = colourSetOf(look) === "obsidian";
  // The Obsidian set's marks are the template's colours themselves, without steps: there overdue stays filled, as in the template.
  const overdueOutlined = !obsidian && markStep("warn", schemeOf(look)) === markStep("good", schemeOf(look));
  return { understood: marks.good, overdue: marks.warn, overdueOutlined, open: marks.neutral, exam: obsidian ? exam.mark : exam.fill };
}
