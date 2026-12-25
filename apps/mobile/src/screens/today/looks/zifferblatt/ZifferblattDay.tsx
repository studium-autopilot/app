import { StyleSheet, useWindowDimensions, View } from "react-native";
import { Button, RADIUS, SPACE, textScale, Txt, useLayout, useTheme } from "../../../../ui";
import type { Day } from "../dayTypes";
import type { LookProps } from "../lookProps";
import { RegistrationBars } from "../parts";
import { Serif, serifFit } from "../Serif";
import { captionOf, centreFit, centreWords, nameLines, type CentreWords } from "./centre";
import { Entries } from "./Entries";
import { changesOf, CROWD, entriesOf } from "./entryList";
import { Face } from "./Face";
import { Figures } from "./Figures";

const LARGEST = 312;
/** The smallest face with room for a name, a room and its building. */
const SMALLEST = 240;
/** A phone lower than this has room for the face and three rows. */
const LOW = 700;
/** A class's name under the face. */
const BELOW = 25;

/**
 * "Zifferblatt": the day as a clock's face, with what its hand points at inside it. Under it the rest of the day and what is due
 * as pieces of the ring in the same colours, then the day's counts.
 */
export function ZifferblattDay({ day, greeting }: LookProps) {
  const { width, margin } = useLayout();
  const { height, fontScale } = useWindowDimensions();
  const { colors } = useTheme();
  const room = width - 2 * margin;
  const scale = textScale("denseTitle", fontScale);
  const words = centreWords(day);
  const low = height < LOW;
  const groups = entriesOf(day, { amber: colors.warnBar, exam: colors.bad }, low);
  // A low phone keeps the next deadline over its bar, on a full day with a smaller face.
  const crowded = low && groups.flat().length > CROWD;
  const full = Math.round(Math.min(room, LARGEST, Math.max(SMALLEST, crowded ? 0 : height * 0.4)));
  const fit = centreFit(words, full, scale);
  // Without the class in it the face can be smaller, unless its own figures grow.
  const roomy = textScale("small", fontScale) > 1.4;
  const size = fit || roomy ? full : Math.round(Math.max(SMALLEST, full * 0.8));
  return (
    <View style={styles.page}>
      <View style={styles.head}>
        {greeting}
        {day.age ? (
          <Txt variant="meta" tone={day.age.warn ? "warn" : "muted"} tabular>
            {day.age.text}
          </Txt>
        ) : null}
      </View>
      <View style={styles.dial}>
        <Face day={day} size={size} words={words} fit={fit} label={spokenOf(day, words)} />
        {fit ? null : <Below words={words} room={room} fontScale={fontScale} />}
        <Caption day={day} />
      </View>
      {day.login ? <Login login={day.login} /> : null}
      <RegistrationBars due={day.registrations} style={styles.due} />
      <Entries groups={groups} room={room} />
      <Figures day={day} room={room} />
    </View>
  );
}

/** The face in one sentence; a class with everything the app knows of it. */
function spokenOf(day: Day, words: CentreWords): string {
  const { before, value, unit, name, place, under } = words;
  if (!day.lead) return [`${value} Uhr`, name, under].filter(Boolean).join(", ");
  const time = [before, value, unit].filter(Boolean).join(" ");
  return day.moment === "far"
    ? [time, name, place].join(", ") + (name === day.lead.name ? "" : `: ${day.lead.spoken}`)
    : `${time}: ${day.lead.spoken}`;
}

/** At large text, or with a name or a room too long for the circle: what the number is about, under the face. */
function Below({ words, room, fontScale }: { words: CentreWords; room: number; fontScale: number }) {
  const { name, place, under } = words;
  const scale = textScale("display", fontScale);
  // Its own lines: the serif would hyphenate a long word where the line ends.
  const lines = nameLines(name, room / scale / 1.03, BELOW);
  const size = Math.min(...lines.map((line) => serifFit(line, BELOW, room, scale)));
  return (
    <View aria-hidden style={styles.below}>
      {lines.map((line) => (
        <Serif key={line} size={size} center>
          {line}
        </Serif>
      ))}
      {place || under ? (
        <Txt variant="denseTitle" center hyphens={false}>
          {[place, under].filter(Boolean).join(", ")}
        </Txt>
      ) : null}
    </View>
  );
}

/** Under the face its class's kind and hours, and in amber what differs from the usual week. */
function Caption({ day }: { day: Day }) {
  const caption = captionOf(day);
  const changes = day.lead && day.moment !== "far" ? changesOf(day.lead) : [];
  if (!caption && !changes.length) return null;
  return (
    <View aria-hidden style={styles.caption}>
      {caption ? (
        <Txt variant="meta" tone="muted" center tabular hyphens={false}>
          {caption}
        </Txt>
      ) : null}
      {changes.map(({ text, tone }) => (
        <Txt
          key={text}
          variant="meta"
          weight={tone === "warn" ? "semibold" : "regular"}
          tone={tone === "warn" ? "warn" : "muted"}
          center
          hyphens={false}
        >
          {text}
        </Txt>
      ))}
    </View>
  );
}

function Login({ login }: { login: NonNullable<Day["login"]> }) {
  return (
    <View style={styles.login}>
      {login.refused ? null : (
        <Serif size={20} center wraps>
          Mit der Uni verbinden
        </Serif>
      )}
      <Txt center tone={login.refused ? "warn" : "text"}>
        {login.text}
      </Txt>
      <View style={styles.buttons}>
        <Button label={login.button} variant="main" onPress={login.open} />
        {login.later ? <Button label="Später" variant="quiet" onPress={login.later} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: SPACE.m },
  head: { gap: SPACE.xs },
  dial: { alignItems: "center", gap: SPACE.s },
  below: { alignItems: "center", gap: 2 },
  due: { borderRadius: RADIUS.control },
  caption: { alignItems: "center" },
  login: { alignItems: "center", gap: SPACE.s, paddingVertical: SPACE.s },
  buttons: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: SPACE.s },
});
