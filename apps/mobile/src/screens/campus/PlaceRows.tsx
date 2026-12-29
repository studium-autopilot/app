import { groupSlots, type BerlinTime, type Place } from "@studium-autopilot/core";
import { Linking, Platform } from "react-native";
import { DenseRow, joinParts, keepParts, RowGroup, Txt, useLayout, weeklyHours } from "../../ui";
import { caption, openAddress } from "./contactText";
import { OpeningMark, statusWord } from "./OpeningMark";
import { placeStatus } from "./openingStatus";

/** "Mo–Fr 09:00–20:00 · Sa, So 10:00–22:00" */
function openingHours(place: Place): string {
  return joinParts(
    ...groupSlots(place.hours ?? []).map((group) => weeklyHours(group.weekdays, group.start, group.end)),
  );
}

/**
 * Buildings, each opening the platform's maps. On a phone a building with hours says at its title's end whether it is open, as
 * the offices do, and keeps the week's hours on a line of their own; in an iPad's one line they stay with the rest.
 */
export function PlaceRows({ label, places, now }: { label: string; places: readonly Place[]; now: BerlinTime }) {
  const { regular, largeText } = useLayout();
  return (
    <RowGroup label={label}>
      {places.map((place) => {
        const street = place.address.street === place.name ? "" : place.address.street;
        const hours = openingHours(place);
        const status = regular ? null : placeStatus(place, now);
        return (
          <DenseRow
            key={place.id}
            title={place.name}
            aside={status && !largeText ? <OpeningMark status={status} /> : undefined}
            states={status && largeText ? [statusWord(status)] : undefined}
            meta={keepParts(caption(joinParts(street, place.about, regular ? hours : "")))}
            below={
              !regular && hours ? (
                <Txt variant="meta" tone="muted" tabular>
                  {keepParts(hours)}
                </Txt>
              ) : undefined
            }
            inline
            end={{ kind: "maps" }}
            onPress={() => void openAddress(place.address, Platform.OS, (url) => Linking.openURL(url))}
            accessibilityLabel={[place.name, status?.spoken, place.address.street, "in Karten öffnen"]
              .filter(Boolean)
              .join(", ")}
          />
        );
      })}
    </RowGroup>
  );
}
