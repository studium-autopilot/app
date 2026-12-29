import { campusDirectory, type Portal } from "@studium-autopilot/core";
import { useMemo, useState } from "react";
import { openPageLink } from "../../runtime/navigation";
import { useSnapshotSelector } from "../../state/store";
import { Columns, Footnote, fullDate, RowGroup, Screen, Section, Segmented, useLayout } from "../../ui";
import { useNow } from "../model/useNow";
import { openCampusLink } from "./ContactActions";
import { ContactCard, ContactRow } from "./ContactCard";
import { contactLines, keepNumbers } from "./contactText";
import { LinkRows, LinkTiles, useLinkColumns, type LinkTile } from "./LinkTiles";
import { byOwner } from "./openingStatus";
import { PlaceRows } from "./PlaceRows";
import { PortalGrid } from "./PortalGrid";
import { linkSymbol } from "./tileColumns";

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
  onPress: () => openPageLink("/postfach"),
  hint: "Öffnet das Postfach",
  browser: false,
};

type Part = "contacts" | "links" | "places";

const PARTS: readonly { key: Part; label: string }[] = [
  { key: "contacts", label: "Kontakte" },
  { key: "links", label: "Links" },
  { key: "places", label: "Orte" },
];

/**
 * Kontakte & Orte: the offices with their hours for the student's degree, the portals and the Fachbereich's pages, the
 * buildings. One order on every device (Philip, 23.12.): offices, links, places. An iPad shows them on one page, as cards and
 * tiles; on a phone, where they ran to more than thirty rows alike, each is a part of its own behind the switch, about a screen
 * long. The data is bundled (`core/campus`), with the day it was checked on the university's pages.
 */
export function ContactsScreen() {
  const study = useSnapshotSelector((s) => s.study);
  const { now } = useNow();
  const { regular, wide } = useLayout();
  const [part, setPart] = useState<Part>("contacts");
  const directory = useMemo(() => campusDirectory(study.catalog), [study.catalog]);
  const checked = [...directory.contacts, ...directory.places, ...directory.links, ...directory.portals]
    .map((entry) => entry.source.checked)
    .sort()[0];
  const portals = directory.portals.map(webTile);
  portals.splice(portals.findIndex((tile) => tile.id === "ilias") + 1, 0, POSTFACH);
  const pages = directory.links.map(webTile);
  const columns = useLinkColumns([portals, pages]);
  const footnote = checked ? <Footnote>{`Stand der Angaben: ${fullDate(checked)}`}</Footnote> : null;
  if (!regular)
    return (
      <Screen head={{ title: "Kontakte & Orte", below: <Segmented options={PARTS} value={part} onChange={setPart} /> }}>
        {part === "contacts"
          ? byOwner(directory.contacts).map((group) => (
              <RowGroup key={group.key} label={group.label}>
                {group.entries.map((contact) => (
                  <ContactRow key={contact.id} contact={contact} now={now} />
                ))}
              </RowGroup>
            ))
          : null}
        {part === "links" ? (
          <>
            <PortalGrid label="Portale" tiles={portals} />
            <LinkRows label="Studium & Beratung" tiles={pages} />
          </>
        ) : null}
        {part === "places"
          ? byOwner(directory.places).map((group) => (
              <PlaceRows key={group.key} label={group.label} places={group.entries} now={now} />
            ))
          : null}
        {footnote}
      </Screen>
    );
  return (
    <Screen head={{ title: "Kontakte & Orte" }}>
      <RowGroup label="Ansprechpersonen" bare>
        <Columns columns={wide ? 3 : 2} heights={directory.contacts.map(contactLines)} measured>
          {directory.contacts.map((contact) => (
            <ContactCard key={contact.id} contact={contact} now={now} />
          ))}
        </Columns>
      </RowGroup>
      <Section>
        <LinkTiles label="Portale" tiles={portals} columns={columns} />
        <LinkTiles label="Studium & Beratung" tiles={pages} columns={columns} />
      </Section>
      <PlaceRows label="Orte" places={directory.places} now={now} />
      {footnote}
    </Screen>
  );
}
