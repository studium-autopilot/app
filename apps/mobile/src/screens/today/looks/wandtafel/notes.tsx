/** What stands on the board beside the week: changes of later weeks, the invitation to log in. */
import { Pressable, StyleSheet, View } from "react-native";
import { PRESSED_OPACITY, RADIUS, SPACE, TAP, Txt } from "../../../../ui";
import type { Day, News } from "../dayTypes";
import { Press } from "../parts";
import { Serif } from "../Serif";
import type { WeekDay } from "./cells";
import type { Slate } from "./slate";

/** The changes the week on the board doesn't show whole: of another week, or the same one on more days. */
export function newsBelow(news: readonly News[], days: readonly WeekDay[]): News[] {
  return news.filter(
    (item) =>
      item.more !== null ||
      !days.some(
        ({ date, blocks }) =>
          date === item.date &&
          blocks.some((block) => block.name === item.name && block.off === item.off && block.state !== null),
      ),
  );
}

const MOST = 3;

export function LaterNews({ news, all, slate }: { news: readonly News[]; all: () => void; slate: Slate }) {
  if (!news.length) return null;
  const shown = news.length > MOST + 1 ? news.slice(0, MOST) : news;
  const rest = news.length - shown.length;
  return (
    <Press
      onPress={all}
      label={[
        "Änderungen",
        ...news.map((one) => [one.when, one.name, one.word, one.more].filter(Boolean).join(" ")),
      ].join("; ")}
      reach={{ top: 14, bottom: 12 }}
      style={styles.news}
    >
      {shown.map((one) => (
        <View key={one.key} style={styles.newsLine}>
          <Txt variant="meta" style={{ color: slate.soft }}>
            {one.when}
          </Txt>
          <Txt variant="meta" weight="semibold" strike={one.off} style={{ color: slate.ink }}>
            {one.name}
          </Txt>
          <Txt variant="meta" weight="semibold" style={{ color: slate.amber }}>
            {one.word}
          </Txt>
          {one.more ? (
            <Txt variant="meta" style={{ color: slate.soft }}>
              {one.more}
            </Txt>
          ) : null}
        </View>
      ))}
      {rest ? (
        <Txt variant="meta" style={{ color: slate.soft }}>
          {`und ${rest} weitere`}
        </Txt>
      ) : null}
    </Press>
  );
}

/** Nothing ahead: the way to the Uni-Login, or what the calendar says of the time. */
export function NothingAhead({ day, slate }: { day: Day; slate: Slate }) {
  const { login, empty } = day;
  const title = login ? "Mit der Uni verbinden" : empty?.title;
  return (
    <View style={styles.nothing}>
      {title ? (
        <Serif size={32} colour={slate.ink} leading={1.2} wraps>
          {title}
        </Serif>
      ) : null}
      {login ? (
        <>
          <Txt style={{ color: slate.soft }}>{login.text}</Txt>
          <View style={styles.ways}>
            <Way label={login.button} onPress={login.open} fill={slate.paper} ink={slate.print} />
            {login.later ? <Way label="Später" onPress={login.later} ink={slate.ink} /> : null}
          </View>
          {empty ? (
            <Txt variant="meta" style={{ color: slate.soft }}>
              {[empty.title, empty.meta].filter(Boolean).join(": ")}
            </Txt>
          ) : null}
        </>
      ) : empty?.meta ? (
        <Txt style={{ color: slate.soft }}>{empty.meta}</Txt>
      ) : null}
    </View>
  );
}

function Way({ label, onPress, fill, ink }: { label: string; onPress: () => void; fill?: string; ink: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.way,
        fill ? { backgroundColor: fill } : null,
        pressed ? { opacity: PRESSED_OPACITY } : null,
      ]}
    >
      <Txt variant="rowTitle" center style={{ color: ink }}>
        {label}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  news: { gap: 2 },
  newsLine: { flexDirection: "row", flexWrap: "wrap", columnGap: 6 },
  nothing: { gap: SPACE.m, paddingVertical: SPACE.m },
  ways: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s },
  way: { minHeight: TAP, justifyContent: "center", paddingHorizontal: SPACE.l, borderRadius: RADIUS.control },
});
