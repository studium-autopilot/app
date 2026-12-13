import { moduleScale, orientationKind, orientationRuleOf, trackRules, type Exam, type IsoDate } from "@studium-autopilot/core";
import { useSnapshot } from "../../state/store";
import { Swatch } from "../../ui/ModuleTag";
import { DenseRow } from "../../ui/DenseRow";
import { useLayout } from "../../ui/useLayout";
import { useModuleColour } from "../model/modules";
import { moduleRowParts } from "./moduleRowParts";
import type { ModuleItem } from "./studyModel";

/**
 * A module as Studium plans it (`moduleRowParts`): code and short name as the title ("B110 BWL", or code and name where the
 * catalog has no short one), the ECTS on the right (at the accessibility sizes first in the meta line), the square leading, one
 * meta line with the status, a passed module's grade, "OP" and the full name. The list's `DenseRow` (~48 pt). The meta line
 * takes as many lines as it needs: nothing in it is cut, and the ECTS never share its room. Opt-in, `exam` (the running
 * semester's rows, as Obsidian's Lupe): its coming exam after the status, "Prüfung Sa 30.01." in the text's colour.
 */
export function ModuleRow({
  item,
  onPress,
  choosable,
  exam,
}: {
  item: ModuleItem;
  onPress: () => void;
  choosable?: boolean;
  exam?: { exam: Exam; today: IsoDate } | null;
}) {
  const colourOf = useModuleColour();
  const { study } = useSnapshot();
  const { largeText } = useLayout();
  const rule = orientationRuleOf(trackRules(study.catalog, study.profile.track), item.module.code);
  const orientation = rule ? orientationKind(rule) : null;
  const parts = moduleRowParts(item, { choosable, exam, orientation, largeText, scale: moduleScale(study.catalog, item.module.code) });
  return (
    <DenseRow
      title={parts.title}
      states={parts.states}
      meta={parts.meta}
      leading={<Swatch color={colourOf(item.module.code)} />}
      inline
      value={parts.value}
      onPress={onPress}
      accessibilityLabel={parts.accessibilityLabel}
    />
  );
}
