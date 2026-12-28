/**
 * Isolated component library gallery (`/debug-ui`), reachable only in debug/screenshot builds (`EXPO_PUBLIC_SA_DEBUG=1`)
 * through `app/debug-ui.tsx` and verified stripped from every release bundle (`scripts/release-bundle.mjs check`).
 * Supports `?part=all|tokens|primitives|rows|chrome` and `?colourSet=obsidian|app` for targeted screenshot sweeps across
 * Obsidian vs Cobalt, Light vs Dark, iPhone vs iPad, and default vs AX1+ Dynamic Type.
 */
import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  Card,
  ChoiceChips,
  ColourSetProvider,
  Footnote,
  joinParts,
  Screen,
  Segmented,
  SPACE,
  ToastProvider,
  Txt,
  useLayout,
  useTheme,
  type ColourSet,
} from "../ui";
import { ChromeChartsSection } from "./gallery/ChromeChartsSection";
import { FormulaSection } from "./gallery/FormulaSection";
import { PrimitivesSection } from "./gallery/PrimitivesSection";
import { RowsSection } from "./gallery/RowsSection";
import { TokensSection } from "./gallery/TokensSection";

type Part = "all" | "tokens" | "primitives" | "rows" | "chrome" | "formulas";

const PARTS: readonly { key: Part; label: string }[] = [
  { key: "all", label: "Alle" },
  { key: "tokens", label: "Tokens" },
  { key: "primitives", label: "Bausteine" },
  { key: "rows", label: "Zeilen" },
  { key: "chrome", label: "Chrome & Diagramme" },
  { key: "formulas", label: "Formeln" },
];

const COLOUR_SETS: readonly { key: ColourSet; label: string }[] = [
  { key: "obsidian", label: "Obsidian" },
  { key: "app", label: "Cobalt" },
];

function parsePart(raw: string | undefined): Part {
  if (raw === "tokens" || raw === "primitives" || raw === "rows" || raw === "chrome" || raw === "formulas") return raw;
  return "all";
}

function parseColourSet(raw: string | undefined): ColourSet {
  return raw === "app" ? "app" : "obsidian";
}

export default function ComponentGalleryScreen() {
  const params = useLocalSearchParams<{ part?: string; colourSet?: string }>();
  const [colourSet, setColourSet] = useState<ColourSet>(() => parseColourSet(params.colourSet));
  const [part, setPart] = useState<Part>(() => parsePart(params.part));

  useEffect(() => {
    if (params.colourSet !== undefined) setColourSet(parseColourSet(params.colourSet));
  }, [params.colourSet]);

  useEffect(() => {
    if (params.part !== undefined) setPart(parsePart(params.part));
  }, [params.part]);

  return (
    <ColourSetProvider value={colourSet}>
      <ToastProvider>
        <GalleryBody colourSet={colourSet} onColourSet={setColourSet} part={part} onPart={setPart} />
      </ToastProvider>
    </ColourSetProvider>
  );
}

function GalleryBody({
  colourSet,
  onColourSet,
  part,
  onPart,
}: {
  colourSet: ColourSet;
  onColourSet: (next: ColourSet) => void;
  part: Part;
  onPart: (next: Part) => void;
}) {
  const theme = useTheme();
  const { regular, largeText } = useLayout();
  const summary = joinParts(
    colourSet === "obsidian" ? "Obsidian" : "Cobalt",
    theme.scheme === "dark" ? "Dunkel" : "Hell",
    regular ? "iPad" : "iPhone",
    largeText ? "Große Schrift" : "Standard",
  );
  const show = (target: Exclude<Part, "all">) => part === "all" || part === target;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <Screen keyboard head={{ title: "Komponenten", back: true }}>
        <View testID="ComponentGallery" style={styles.stack}>
          <Card label="Ansicht">
            <Txt variant="meta" tone="muted">
              {summary}
            </Txt>
            <Segmented options={COLOUR_SETS} value={colourSet} onChange={onColourSet} />
            <ChoiceChips label="Bereich" options={PARTS} value={part} onChange={onPart} />
          </Card>
          {show("tokens") ? <TokensSection /> : null}
          {show("primitives") ? <PrimitivesSection /> : null}
          {show("rows") ? <RowsSection /> : null}
          {show("chrome") ? <ChromeChartsSection /> : null}
          {show("formulas") ? <FormulaSection /> : null}
          <Footnote>Nur in Debug- und Screenshot-Builds enthalten (ComponentGallery).</Footnote>
        </View>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACE.l },
});
