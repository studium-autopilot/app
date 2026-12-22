import {
  familyOf,
  partOptions,
  partSlot,
  programmeFamilies,
  type DegreeParts,
  type ProgrammeFamily,
} from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { Row, RowGroup, SPACE } from "../../ui";
import { partInSlot, partSections } from "../settings/profileChoices";

/**
 * The picker's step per part (docs/study-model.md › Degrees made of parts): after a Hauptfach its Nebenfach, after a Lehramt
 * subject the second one. Only the catalogs that may fill the slot beside the first part (`partOptions`: its frame or one the slot
 * accepts, no Fachgebiet twice, neither side's exclusions), one row per subject, the caller picking its PO by the study start as
 * the programme step does. Under them "Mein Fach fehlt", picked while the slot is empty: the degree then runs with the parts it
 * has and says which one is missing. The Bildungswissenschaften are no step: their slot fills itself. Also the sheet of
 * Einstellungen' Nebenfach row.
 */
export function PartStep({
  degree,
  onPicked,
}: {
  degree: DegreeParts;
  onPicked: (family: ProgrammeFamily | null) => void;
}) {
  const slot = partSlot(degree.frame);
  const [head] = degree.parts;
  if (!slot || head === undefined) return null;
  const options = partOptions(degree.frame, slot, [head]);
  const chosen = partInSlot(degree);
  const current = chosen === undefined ? null : (familyOf(chosen, programmeFamilies(options))?.family ?? null);
  return (
    <View style={styles.stack}>
      {options.length > 0
        ? partSections(options).map((section) => (
            <RowGroup key={section.faculty} {...(section.label ? { label: section.label } : {})}>
              {section.rows.map((row) => (
                <Row
                  key={`${row.family.family}:${row.name}`}
                  title={row.name}
                  end={{ kind: "pick", picked: current === row.family.family }}
                  onPress={() => onPicked(row.family)}
                />
              ))}
            </RowGroup>
          ))
        : null}
      <RowGroup>
        <Row
          title="Mein Fach fehlt"
          end={{ kind: "pick", picked: chosen === undefined }}
          onPress={() => onPicked(null)}
        />
      </RowGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACE.l },
});
