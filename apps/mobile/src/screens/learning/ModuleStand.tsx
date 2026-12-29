import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { Button, joinParts, keepParts, SPACE, StepButton, Swatch, Txt, shortDate } from "../../ui";
import { moduleShort, useModuleColour } from "../model/modules";
import { useNow } from "../model/useNow";
import { chooseFrom } from "./deckMenus";
import { proposalLine, sharesOf, standLine, standOf, type SetupModule, type Stands } from "./planSetupModel";
import { StandBar } from "./StandBar";

/** A module's name and exam, its bar between − and + (for chapters too narrow to hit), and under it what the bar says. */
export function ModuleStand({
  module,
  stands,
  guessed,
  onMove,
  onLeave,
}: {
  module: SetupModule;
  stands: Stands;
  /** The bar stands where the lecture is by estimate: the line says so. */
  guessed: boolean;
  onMove: (stand: number) => void;
  onLeave: () => void;
}) {
  const study = useSnapshotSelector((s) => s.study);
  const { today } = useNow();
  const colourOf = useModuleColour();
  const { moduleCode, chapters } = module;
  const name = moduleShort(study.catalog, moduleCode);
  const stand = standOf(module, stands);
  const line = keepParts(joinParts(standLine(module, stands), guessed && "geschätzt"));
  const source = proposalLine(module);
  const change = () =>
    chooseFrom(`${moduleCode} ${name}`, [
      {
        label: "Kapitel bearbeiten",
        onPress: () => router.push({ pathname: "/kapitel", params: { code: moduleCode } }),
      },
      { label: "Ohne Lernplan lassen", onPress: onLeave },
    ]);
  return (
    <View>
      <View style={styles.head}>
        <Swatch color={colourOf(moduleCode)} />
        <Txt variant="label" tabular>
          {moduleCode}
        </Txt>
        <Txt variant="small" tone="muted" style={styles.grow}>
          {name}
        </Txt>
        <Txt variant="small" tone="muted">
          {`Prüfung ${module.examEstimated ? "ca. " : ""}${shortDate(module.exam, today)}`}
        </Txt>
      </View>
      <View style={styles.stand}>
        <StepButton
          icon="minus"
          label={`${moduleCode}: ein Kapitel weniger`}
          disabled={stand === 0}
          onPress={() => onMove(stand - 1)}
        />
        <View style={styles.grow}>
          <StandBar
            label={`${moduleCode} ${name}: verstanden bis`}
            value={line}
            shares={sharesOf(module, stands)}
            stand={stand}
            onChange={onMove}
          />
        </View>
        <StepButton
          icon="plus"
          label={`${moduleCode}: ein Kapitel mehr`}
          disabled={stand === chapters.length}
          onPress={() => onMove(stand + 1)}
        />
      </View>
      <Txt variant="meta" tone={stand ? undefined : "muted"}>
        {line}
      </Txt>
      {source ? (
        <View style={styles.source}>
          <Txt variant="small" tone="muted" style={styles.shrink}>
            {source}
          </Txt>
          <Button
            label="Ändern"
            variant="quiet"
            small
            onPress={change}
            accessibilityLabel={`Kapitel von ${moduleCode} ändern`}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  stand: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
  source: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
});
