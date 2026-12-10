import type { ModuleCode } from "@studium-autopilot/core";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { keepParts } from "../../ui/format";
import { Swatch } from "../../ui/ModuleTag";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useModuleColour } from "../model/modules";

/**
 * Under a page's title, whose it is (a folder, a session, a deck; reviews o1 and o2: opened from a link, Heute or Lernplan, the
 * page didn't say): with a module, its square and the line ("S100 Mathe · Mi 11.11."), which open the module's page; else the
 * line alone (a course without a module). It breaks only between its parts ("Kupferbau, Hörsaal / 21", review o2).
 */
export function ModuleLine({ code, text }: { code: ModuleCode | null; text: string }) {
  const colourOf = useModuleColour();
  const line = (
    <View style={styles.line}>
      {code ? <Swatch color={colourOf(code)} /> : null}
      <Txt variant="meta" tone="muted" style={styles.text}>
        {keepParts(text)}
      </Txt>
    </View>
  );
  return code ? (
    <Pressable
      onPress={() => router.push({ pathname: "/studium/[code]", params: { code } })}
      accessibilityRole="link"
      accessibilityLabel={`${text}, Modulseite öffnen`}
      // The line is a meta line's height; the touch area reaches 44 pt.
      hitSlop={{ top: 13, bottom: 13 }}
    >
      {line}
    </Pressable>
  ) : (
    line
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  text: { flex: 1 },
});
