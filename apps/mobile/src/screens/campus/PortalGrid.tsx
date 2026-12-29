import { Pressable, StyleSheet, View } from "react-native";
import { Icon, ICON, PRESSED_OPACITY, RADIUS, RowGroup, SPACE, TileGrid, Txt, useTheme } from "../../ui";
import type { LinkTile } from "./LinkTiles";
import { EVERYDAY_PORTALS, tileName } from "./tileColumns";

/** Three to a row: a third of the narrowest iPhone still holds "Semesterticket" on one line. */
const COLUMNS = 3;

/**
 * The portals on a phone, as a home screen: known by symbol and name, so twelve take a third of the height their rows did. The
 * ones used every day lead, their symbols on the accent's fill. What each is for stays in its label for VoiceOver.
 */
export function PortalGrid({ label, tiles }: { label: string; tiles: readonly LinkTile[] }) {
  return (
    <RowGroup label={label} bare>
      <TileGrid columns={COLUMNS}>
        {tiles.map((tile) => (
          <PortalTile key={tile.id} tile={tile} lead={EVERYDAY_PORTALS.has(tile.id)} />
        ))}
      </TileGrid>
    </RowGroup>
  );
}

function PortalTile({ tile, lead }: { tile: LinkTile; lead: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={tile.onPress}
      accessibilityRole="link"
      accessibilityLabel={`${tile.name}, ${tile.about}`}
      accessibilityHint={tile.hint}
      style={({ pressed }) => [
        styles.tile,
        lead ? styles.lead : null,
        { backgroundColor: colors.card, borderColor: colors.frame },
        pressed ? styles.pressed : null,
      ]}
    >
      {lead ? (
        <View style={[styles.disc, { backgroundColor: colors.accent }]}>
          <Icon name={tile.symbol} size={ICON.bar} color={colors.onAccent} />
        </View>
      ) : (
        <Icon name={tile.symbol} size={ICON.bar} color={colors.accentText} />
      )}
      <View style={styles.name}>
        <Txt variant={lead ? "denseTitle" : "label"} center>
          {tileName(tile)}
        </Txt>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: SPACE.xs + 2,
    minHeight: 76,
    paddingVertical: SPACE.s,
    paddingHorizontal: SPACE.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.card,
  },
  lead: { minHeight: 92 },
  disc: { width: 40, height: 40, borderRadius: RADIUS.pill, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: PRESSED_OPACITY },
  name: { alignSelf: "stretch" },
});
