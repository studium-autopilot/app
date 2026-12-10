import type { IsoDate } from "@studium-autopilot/core";
import { ALMA_ORIGIN, ALMA_PATHS } from "@studium-autopilot/uni";
import { Linking } from "react-native";
import { DenseRow } from "../../ui/DenseRow";
import { joinParts, shortDate } from "../../ui/format";
import { RowGroup } from "../../ui/RowGroup";
import { useTheme } from "../../ui/useTheme";
import type { AlmaLeftOver } from "./almaEnrollments";

const ALMA_ENROLMENTS = ALMA_ORIGIN + ALMA_PATHS.enrollments;

/**
 * What Alma's page "Belegungen" lists that no exam of Prüfungen takes (an exam of another module or day, a course, a unit the app
 * doesn't know): as Alma names it, its status and day, each opening Alma's page. Nothing on Alma's page gets lost (AGENTS.md).
 */
export function AlmaLeftOverGroup({ items, today }: { items: readonly AlmaLeftOver[]; today: IsoDate }) {
  const { categories } = useTheme();
  if (!items.length) return null;
  return (
    <RowGroup label="Weitere Belegungen in Alma">
      {items.map((item, index) => {
        const meta = joinParts(item.status, item.date ? shortDate(item.date, today) : null);
        return (
          <DenseRow
            key={`${index}-${item.title}`}
            title={item.title}
            block={{ symbol: "doc.text", color: categories.neutral }}
            meta={meta}
            end={{ kind: "safari" }}
            onPress={() => void Linking.openURL(ALMA_ENROLMENTS)}
            accessibilityLabel={joinParts(item.title, meta, "öffnet Alma, Belegungen")}
          />
        );
      })}
    </RowGroup>
  );
}
