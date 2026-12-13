import type { SFSymbol } from "expo-symbols";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { DenseRow } from "../../ui/DenseRow";
import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { RowGroup } from "../../ui/RowGroup";
import { Txt } from "../../ui/Text";
import { LINE_GAP, PRESSED_OPACITY, RADIUS, SPACE } from "../../ui/theme";
import { TileGrid } from "../../ui/TileGrid";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { tileColumns, tilesPerRow } from "./tileColumns";

export interface LinkTile {
  id: string;
  name: string;
  about: string;
  symbol: SFSymbol;
  onPress: () => void;
  /** For VoiceOver: where the tap leads ("Öffnet im Browser"). */
  hint: string;
  /** Opens in the browser, or a page of the app. */
  browser: boolean;
}

/**
 * Tiles to a row on an iPad, one number for all groups so their grids line up: as many (up to six) as leave every word whole
 * beside the symbol, fewer where that leaves no cell empty. Four on a landscape 13", where six broke "Universitätsbiblio-/thek"
 * (review o2).
 */
export function useLinkColumns(groups: readonly (readonly LinkTile[])[]): number {
  const { wide, width, margin } = useLayout();
  const { fontScale } = useWindowDimensions();
  const most = tilesPerRow(groups.flat(), width - 2 * margin, SPACE.m, Math.max(1, fontScale), wide ? 6 : 5);
  return tileColumns(groups.map((group) => group.length), most);
}

/**
 * Links as tiles, as Obsidian's "Portale & Werkzeuge": a symbol for what the link is, its name and what one finds there, never
 * cut; on an iPad `columns` to a row (`useLinkColumns`). On a phone, where two to a row broke every title, a row each, the symbol
 * in front.
 */
export function LinkTiles({ label, tiles, columns }: { label: string; tiles: readonly LinkTile[]; columns: number }) {
  const { colors } = useTheme();
  const { regular } = useLayout();
  if (!regular) {
    return (
      <RowGroup label={label}>
        {tiles.map((tile) => (
          <DenseRow
            key={tile.id}
            title={tile.name}
            meta={tile.about}
            block={{ symbol: tile.symbol, color: colors.accentText }}
            end={{ kind: tile.browser ? "safari" : "chevron" }}
            onPress={tile.onPress}
            accessibilityLabel={`${tile.name}, ${tile.about}, ${tile.hint}`}
          />
        ))}
      </RowGroup>
    );
  }
  return (
    <RowGroup label={label} bare>
      <TileGrid columns={columns}>
        {tiles.map((tile) => (
          <Tile key={tile.id} tile={tile} />
        ))}
      </TileGrid>
    </RowGroup>
  );
}

function Tile({ tile }: { tile: LinkTile }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={tile.onPress}
      accessibilityRole="link"
      accessibilityLabel={`${tile.name}, ${tile.about}`}
      accessibilityHint={tile.hint}
      style={({ pressed }) => [styles.tile, { backgroundColor: colors.card, borderColor: colors.frame }, pressed ? styles.pressed : null]}
    >
      <View style={[styles.symbol, { backgroundColor: colors.accentSoft }]}>
        <Icon name={tile.symbol} size={ICON.symbol} color={colors.accentText} />
      </View>
      {/* Every word fits the tile (`tilesPerRow`): lines break between words, none inside one. */}
      <View style={styles.text}>
        <Txt variant="denseTitle" hyphens={false}>
          {tile.name}
        </Txt>
        <Txt variant="meta" tone="muted" hyphens={false}>
          {tile.about}
        </Txt>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.s,
    minHeight: 56,
    paddingVertical: SPACE.s,
    // 8, not 12: the longest meta line (Alma's) stays on one line in an iPad's three-tile row.
    paddingHorizontal: SPACE.s,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.card,
  },
  pressed: { opacity: PRESSED_OPACITY },
  // A round tinted disc, as every link row's symbol (Einstellungen, Termine); squares are for dates and module codes.
  symbol: { width: 28, height: 28, borderRadius: RADIUS.pill, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0, gap: LINE_GAP },
});
