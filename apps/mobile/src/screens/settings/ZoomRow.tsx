import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { windowZoom } from "../../native/desktopPlatform";
import { RowGroup } from "../../ui/RowGroup";
import { StepButton } from "../../ui/StepButton";
import { Txt } from "../../ui/Text";
import { LINE_GAP, SPACE, TAP } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { SettingSymbol } from "./SettingRow";

type Zoom = NonNullable<Awaited<ReturnType<typeof windowZoom>>>;

/**
 * Darstellung › Größe, in the Windows app only: the window's size, as a browser zooms, which a student there has in place of
 * iOS's text size. The size between − and +, as Heute lernen sets its time, each greyed at its end (80 %, 200 %); Strg + Plus,
 * Strg + Minus and Strg + 0 do the same (the detail says so), so the row reads the size again whenever the page's width changes,
 * as a zoom changes it. Nothing until the window has answered, and nothing outside the app (`windowZoom` is null there).
 */
export function ZoomRow() {
  const { pad } = useLayout();
  const [zoom, setZoom] = useState<Zoom | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => void windowZoom("get").then((size) => live && setZoom(size), () => undefined);
    read();
    window.addEventListener("resize", read);
    return () => {
      live = false;
      window.removeEventListener("resize", read);
    };
  }, []);
  if (zoom === null) return null;
  const step = (change: "in" | "out") => void windowZoom(change).then(setZoom, () => undefined);
  return (
    <RowGroup>
      <View style={[styles.row, { paddingHorizontal: pad }]}>
        <SettingSymbol name="textformat.size" tone={zoom.percent === 100 ? "muted" : "accent"} />
        <View style={styles.body}>
          <Txt variant="title500">Größe</Txt>
          <Txt variant="meta" tone="muted">
            Auch mit Strg + Plus und Strg + Minus, Strg + 0 setzt sie zurück
          </Txt>
        </View>
        <View style={styles.stepper}>
          <StepButton icon="minus" label="Kleiner" disabled={!zoom.smaller} onPress={() => step("out")} />
          <Txt variant="rowTitle" tabular>{`${zoom.percent} %`}</Txt>
          <StepButton icon="plus" label="Größer" disabled={!zoom.larger} onPress={() => step("in")} />
        </View>
      </View>
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.m, minHeight: TAP, paddingVertical: SPACE.s },
  body: { flex: 1, gap: LINE_GAP },
  stepper: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
});
