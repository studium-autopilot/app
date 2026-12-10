import { campusDirectory, groupSlots, programmeOf, type Place, type Portal } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useMemo } from "react";
import { Linking, Platform } from "react-native";
import { useSnapshot } from "../../state/store";
import { Columns } from "../../ui/Columns";
import { DenseRow } from "../../ui/DenseRow";
import { Footnote } from "../../ui/Footnote";
import { fullDate, joinParts, keepParts, weeklyHours } from "../../ui/format";
import { RowGroup } from "../../ui/RowGroup";
import { Screen, Section } from "../../ui/Screen";
import { useLayout } from "../../ui/useLayout";
import { useNow } from "../model/useNow";
import { ContactCard, ContactRow, openCampusLink } from "./ContactCard";
import { caption, contactLines, keepNumbers, openAddress } from "./contactText";
import { LinkTiles, useLinkColumns, type LinkTile } from "./LinkTiles";
import { linkSymbol } from "./tileColumns";

/** "Mo–Fr 09:00–20:00 · Sa, So 10:00–22:00" */
function openingHours(place: Place): string {
  return joinParts(...groupSlots(place.hours ?? []).map((group) => weeklyHours(group.weekdays, group.start, group.end)));
}

const BROWSER = "Öffnet im Browser";

const webTile = (link: Portal): LinkTile => ({
  id: link.id,
  name: link.name,
  about: keepNumbers(link.about),
  symbol: linkSymbol(link.id),
  onPress: () => openCampusLink(link.url),
  hint: BROWSER,
  browser: true,
});

/** Obsidian's "Webmail" is the app's own Postfach now: its tile opens the page, after ILIAS as there. */
const POSTFACH: LinkTile = {
  id: "postfach",
  name: "Postfach",
  about: "Uni-Mail in der App",
  symbol: linkSymbol("postfach"),
  onPress: () => router.push("/postfach"),
  hint: "Öffnet das Postfach",
  browser: false,
};

/**
 * Kontakte & Orte (feature list no. 22; Obsidian's "Kontakte & Links"): the portals and the Fachbereich's pages as tiles, and
 * the offices with their hours for the student's degree, "Termin buchen", mail, phone and website: on an iPad the tiles first
 * and the offices as cards in columns, on a phone the offices first, a row each saying when it is open today and opening in
 * place, then the links as rows; last the buildings, each opening the platform's maps. The data is bundled (`core/campus`), with the
 * day it was checked on the university's pages.
 */
export function ContactsScreen() {
  const { study } = useSnapshot();
  const { now } = useNow();
  const { regular, wide } = useLayout();
  const directory = useMemo(() => campusDirectory(programmeOf(study.profile)), [study.profile]);
  const checked = [...directory.contacts, ...directory.places, ...directory.links, ...directory.portals].map((entry) => entry.source.checked).sort()[0];
  const portals = directory.portals.map(webTile);
  portals.splice(portals.findIndex((tile) => tile.id === "ilias") + 1, 0, POSTFACH);
  const pages = directory.links.map(webTile);
  const columns = useLinkColumns([portals, pages]);
  const tiles = (
    <Section>
      <LinkTiles label="Portale" tiles={portals} columns={columns} />
      <LinkTiles label="Studium & Beratung" tiles={pages} columns={columns} />
    </Section>
  );
  // On an iPad the tiles come first, as Obsidian's, and the cards follow on the same screen. On a phone the twenty links take
  // two screens, so the offices come first: seven rows with today's hours, a third of the screen.
  return (
    <Screen head={{ title: "Kontakte & Orte" }}>
      {regular ? (
        <>
          {tiles}
          <RowGroup label="Ansprechpersonen" bare>
            <Columns columns={wide ? 3 : 2} heights={directory.contacts.map(contactLines)} measured>
              {directory.contacts.map((contact) => (
                <ContactCard key={contact.id} contact={contact} now={now} />
              ))}
            </Columns>
          </RowGroup>
        </>
      ) : (
        <>
          <RowGroup label="Ansprechpersonen">
            {directory.contacts.map((contact) => (
              <ContactRow key={contact.id} contact={contact} now={now} />
            ))}
          </RowGroup>
          {tiles}
        </>
      )}
      <RowGroup label="Orte">
        {directory.places.map((place) => (
          <DenseRow
            key={place.id}
            title={place.name}
            meta={keepParts(caption(joinParts(place.address.street === place.name ? "" : place.address.street, place.about, openingHours(place))))}
            inline
            end={{ kind: "maps" }}
            onPress={() => void openAddress(place.address, Platform.OS, (url) => Linking.openURL(url))}
            accessibilityLabel={`${place.name}, ${place.address.street}, in Karten öffnen`}
          />
        ))}
      </RowGroup>
      {checked ? <Footnote>{`Stand der Angaben: ${fullDate(checked)}`}</Footnote> : null}
    </Screen>
  );
}
