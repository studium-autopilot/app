import {
  ADDITIVES,
  ALLERGEN_KINDS,
  ALLERGENS,
  type Allergen,
  type AllergenKind,
  type Meat,
} from "@studium-autopilot/uni";
import { StyleSheet, View } from "react-native";
import type { MealCode, MensaPrefs } from "../../../state/store";
import { Button, Footnote, RowGroup, Segmented, Sheet, SPACE, ToggleChips, Txt } from "../../../ui";
import { codeWord } from "./codeWords";
import { filters } from "./mensaFilter";

const MEATS: readonly Meat[] = ["pork", "beef", "veal", "lamb", "poultry", "game", "fish"];
const kindsOf = (group: Allergen): MealCode[] =>
  (Object.keys(ALLERGEN_KINDS) as AllergenKind[])
    .filter((kind) => ALLERGEN_KINDS[kind] === group)
    .map((kind) => `kind:${kind}` as const);

const GROUPS: readonly { label: string; codes: readonly MealCode[] }[] = [
  { label: "Ohne Fleisch und Fisch von", codes: MEATS.map((meat) => `meat:${meat}` as const) },
  { label: "Ohne Allergene", codes: ALLERGENS.map((allergen) => `allergen:${allergen}` as const) },
  { label: "Nur einzelnes Getreide meiden", codes: kindsOf("gluten") },
  { label: "Nur einzelne Nüsse meiden", codes: kindsOf("nuts") },
  { label: "Ohne Zusatzstoffe", codes: [...ADDITIVES.map((additive) => `additive:${additive}` as const), "alcohol"] },
];

/** The filters of the Studierendenwerk's plan and whose prices show. They hold for every canteen and stay on this device. */
export function MensaFilterSheet({
  visible,
  prefs,
  onChange,
  onLeaveOut,
  onClose,
}: {
  visible: boolean;
  prefs: MensaPrefs;
  onChange: (prefs: Partial<MensaPrefs>) => void;
  /** One code, not the new list: a second tap before the first is stored would carry the old list and drop it. */
  onLeaveOut: (code: MealCode, on: boolean) => void;
  onClose: () => void;
}) {
  const chosen = new Set<string>(prefs.without);
  const toggle = (codes: readonly MealCode[]) => (key: string, on: boolean) => {
    const code = codes.find((candidate) => candidate === key);
    if (code) onLeaveOut(code, on);
  };
  return (
    <Sheet visible={visible} title="Filter und Preise" onClose={onClose}>
      <RowGroup label="Preise für">
        <View style={styles.block}>
          <Segmented
            options={[
              { key: "student", label: "Studierende" },
              { key: "guest", label: "Beschäftigte, Gäste" },
            ]}
            value={prefs.price}
            onChange={(price) => onChange({ price })}
          />
          {prefs.price === "guest" ? (
            <Txt variant="meta" tone="muted">
              Beschäftigte der Uni zahlen den Gästepreis abzüglich des Zuschusses des Arbeitgebers: ab 4,60 €, höchstens
              2,70 €.
            </Txt>
          ) : null}
        </View>
      </RowGroup>
      <RowGroup label="Nur anzeigen">
        <View style={styles.block}>
          <Segmented
            options={[
              { key: "all", label: "Alles" },
              { key: "vegetarian", label: "Vegetarisch" },
              { key: "vegan", label: "Vegan" },
            ]}
            value={prefs.diet}
            onChange={(diet) => onChange({ diet })}
          />
        </View>
      </RowGroup>
      {GROUPS.map((group) => (
        <RowGroup key={group.label} label={group.label}>
          <View style={styles.block}>
            <ToggleChips
              options={group.codes.map((code) => ({ key: code, label: codeWord(code) }))}
              chosen={chosen}
              onToggle={toggle(group.codes)}
            />
          </View>
        </RowGroup>
      ))}
      {filters(prefs) ? (
        <Button label="Filter zurücksetzen" onPress={() => onChange({ diet: "all", without: [] })} />
      ) : null}
      <Footnote>
        Kreuzkontaminationen können auftreten, und kurzfristig kann sich der Speiseplan ändern. Verbindlich ist die
        Kennzeichnung an der Ausgabe. Deine Auswahl bleibt auf diesem Gerät.
      </Footnote>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  block: { padding: SPACE.m, gap: SPACE.s },
});
