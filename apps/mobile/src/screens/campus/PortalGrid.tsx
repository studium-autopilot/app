import { LinkCard, RowGroup, TileGrid } from "../../ui";
import type { LinkTile } from "./LinkTiles";
import { EVERYDAY_PORTALS, tileName } from "./tileColumns";

/** Three to a row: a third of the narrowest iPhone still holds "Semesterticket" on one line. */
const COLUMNS = 3;

/**
 * The portals on a phone, as a home screen: known by symbol and name, so twelve take a third of the height their rows did. The
 * ones used every day lead. What each is for stays in its label for VoiceOver.
 */
export function PortalGrid({ label, tiles }: { label: string; tiles: readonly LinkTile[] }) {
  return (
    <RowGroup label={label} bare>
      <TileGrid columns={COLUMNS}>
        {tiles.map((tile) => (
          <LinkCard
            key={tile.id}
            layout="stacked"
            name={tileName(tile)}
            symbol={tile.symbol}
            lead={EVERYDAY_PORTALS.has(tile.id)}
            onPress={tile.onPress}
            accessibilityLabel={`${tile.name}, ${tile.about}`}
            accessibilityHint={tile.hint}
          />
        ))}
      </TileGrid>
    </RowGroup>
  );
}
