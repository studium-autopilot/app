import { StyleSheet, View } from "react-native";
import { ON_FIELD, RADIUS, SPACE, TAP, Txt } from "../../../../ui";
import type { Day } from "../dayTypes";
import { Press } from "../parts";
import { Serif, serifFit } from "../Serif";
import { paleOn } from "./onField";
import { usePoster } from "./usePoster";

/** Nothing ahead: the poster is about the login, or says what the calendar knows of the time. */
export function NoPlan({ day, field }: { day: Day; field: string }) {
  const { width, serif, large } = usePoster();
  const { login, empty } = day;
  const title = login ? (login.refused ? "Neu verbinden" : "Mit der Uni verbinden") : (empty?.title ?? "");
  const longest = title.split(" ").reduce((a, b) => (b.length > a.length ? b : a), "");
  const text = login?.text ?? empty?.meta;
  return (
    <View style={styles.all}>
      <Serif
        size={serifFit(longest, title.length > 22 ? 40 : 52, width, serif)}
        colour={ON_FIELD.ink}
        leading={1.06}
        wraps
      >
        {title}
      </Serif>
      {text ? <Txt style={{ color: paleOn(field) }}>{text}</Txt> : null}
      {login ? (
        <View style={[styles.buttons, large ? styles.stacked : null]}>
          <Press onPress={login.open} label={login.button} style={[styles.button, { backgroundColor: ON_FIELD.paper }]}>
            <Txt variant="rowTitle" center style={{ color: ON_FIELD.print }}>
              {login.button}
            </Txt>
          </Press>
          {login.later ? (
            <Press onPress={login.later} label="Später" style={styles.button}>
              <Txt variant="rowTitle" center style={{ color: ON_FIELD.ink }}>
                Später
              </Txt>
            </Press>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: SPACE.l, paddingTop: SPACE.xl, paddingBottom: SPACE.l },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s, alignItems: "center" },
  stacked: { flexDirection: "column", alignItems: "stretch" },
  button: { minHeight: TAP, borderRadius: RADIUS.control, paddingHorizontal: SPACE.l, justifyContent: "center" },
});
