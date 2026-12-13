import { useState } from "react";
import { StyleSheet, View } from "react-native";
import licenses from "../../../assets/licenses.json";
import { desktopScreens } from "../../native/desktopPlatform";
import { CompactRow } from "../../ui/CompactRow";
import { RowGroup } from "../../ui/RowGroup";
import { SheetScreen } from "../../ui/SheetScreen";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { joinLicences, licenceText, shownLicences } from "./licenceList";
import { MAVEN_LICENCES } from "./mavenLicences";

/** Android's list also holds the Maven libraries only its app ships. */
const LIST = joinLicences(licenses, MAVEN_LICENCES);

/**
 * The app's own licence and those of everything it ships (`scripts/licenses.mjs`), Electron and Chromium in the Windows app only,
 * the Maven libraries in the Android app only; a tap shows the text.
 */
export function LicensesSheet() {
  const [open, setOpen] = useState<string | null>(null);
  const { pad } = useLayout();
  return (
    <SheetScreen title="Lizenzen">
      <RowGroup>
        {shownLicences(LIST.packages, desktopScreens()).flatMap((pkg) => {
          const key = `${pkg.name}@${pkg.version}`;
          const row = (
            <CompactRow
              key={key}
              title={pkg.name}
              detail={pkg.version || undefined}
              state={pkg.license}
              onPress={() => setOpen(open === key ? null : key)}
              chevron={false}
            />
          );
          if (open !== key) return [row];
          return [
            row,
            <View key={`${key}:text`} style={[styles.text, { paddingHorizontal: pad }]}>
              {/* English licence texts of many KB: German hyphenation patterns only slowed them down. */}
              <Txt variant="small" tone="muted" selectable hyphens={false}>
                {licenceText(LIST, pkg)}
              </Txt>
            </View>,
          ];
        })}
      </RowGroup>
    </SheetScreen>
  );
}

const styles = StyleSheet.create({
  text: { paddingVertical: SPACE.s },
});
