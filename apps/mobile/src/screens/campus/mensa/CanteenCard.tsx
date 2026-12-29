import type { IsoDate } from "@studium-autopilot/core";
import type { Canteen } from "@studium-autopilot/uni";
import { Linking, Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import type { StoredOpening } from "../../../state/store";
import { asOf, count, DenseRow, Footnote, fullDate, grownWidth, RowGroup, SPACE, Txt, useLayout } from "../../../ui";
import { openCampusLink } from "../ContactActions";
import { PersonLine } from "../ContactCard";
import { openAddress } from "../contactText";
import { tidyDays, tidyHours, weeklyOpening } from "./canteenHours";

const SITE = "https://www.my-stuwe.de/mensa";

/** Where the canteen is, its hours as the Studierendenwerk's overview writes them now, whom to ask, and the pages behind them. */
export function CanteenCard({
  canteen,
  opening,
  skipped,
  today,
}: {
  canteen: Canteen;
  opening: StoredOpening | undefined;
  skipped: number;
  today: IsoDate;
}) {
  const { pad, stack } = useLayout();
  const hours = opening ? asOf(opening.readAt, today) : `Stand ${fullDate(canteen.hoursSource.checked)}`;
  return (
    <View style={{ gap: stack }}>
      <RowGroup label={canteen.name}>
        <DenseRow
          title={canteen.address.street}
          meta={`${canteen.address.postcode} ${canteen.address.city}`}
          end={{ kind: "maps" }}
          onPress={() => void openAddress(canteen.address, Platform.OS, (url) => Linking.openURL(url))}
          accessibilityLabel={`${canteen.name}, ${canteen.address.street}, in Karten öffnen`}
        />
        <View style={[styles.block, { paddingHorizontal: pad }]}>
          <Hours canteen={canteen} opening={opening} />
        </View>
        {canteen.people.length ? (
          <View style={[styles.block, { paddingHorizontal: pad }]}>
            {canteen.people.map((person) => (
              <PersonLine key={person.name} person={person} />
            ))}
          </View>
        ) : null}
      </RowGroup>
      <RowGroup label="Beim Studierendenwerk">
        <SiteRow title="Speiseplan" url={canteen.page} />
        <SiteRow title="Öffnungszeiten" url={canteen.hoursSource.url} />
        <SiteRow title="Allergene und Zusatzstoffe" url={`${SITE}/allergene-zusatzstoffe/`} />
        <SiteRow title="Bezahlen und Karte aufladen" url={`${SITE}/bezahlung/`} />
      </RowGroup>
      {skipped > 0 ? (
        <Footnote tone="warn">{`${count(skipped, "Eintrag", "Einträge")} des Speiseplans nicht lesbar`}</Footnote>
      ) : null}
      <Footnote>
        {`Angaben des Studierendenwerks, Öffnungszeiten ${hours}. Kurzfristige Änderungen sind möglich; verbindlich ist die Kennzeichnung der Allergene und Zusatzstoffe an der Ausgabe.`}
      </Footnote>
    </View>
  );
}

function SiteRow({ title, url }: { title: string; url: string }) {
  return <DenseRow title={title} lightTitle end={{ kind: "safari" }} onPress={() => openCampusLink(url)} />;
}

/** The overview's lines as they are; before it was read, the week's hours the app brings. */
function Hours({ canteen, opening }: { canteen: Canteen; opening: StoredOpening | undefined }) {
  const { fontScale } = useWindowDimensions();
  if (!opening) return <Txt variant="meta">{weeklyOpening(canteen)}</Txt>;
  return opening.lines.map((line, index) => {
    const tone = /^geschlossen\b/i.test(line.text) ? "warn" : "text";
    return (
      <View key={index} style={styles.line} accessible>
        <Txt
          variant="meta"
          tone={tone === "warn" ? "warn" : "muted"}
          tabular
          style={{ width: grownWidth(LABEL, fontScale) }}
        >
          {tidyDays(line.label)}
        </Txt>
        <Txt variant="meta" tone={tone} tabular style={styles.text}>
          {tidyHours(line.text)}
        </Txt>
      </View>
    );
  });
}

/** Room for "23.12.26–06.01.27" on one line. */
const LABEL = 124;

const styles = StyleSheet.create({
  block: { paddingVertical: SPACE.s, gap: SPACE.xs },
  line: { flexDirection: "row", gap: SPACE.s },
  text: { flex: 1, minWidth: 0 },
});
