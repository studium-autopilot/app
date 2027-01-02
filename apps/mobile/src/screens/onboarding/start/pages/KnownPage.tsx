import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { displayLineHeight, PRESSED_OPACITY, SPACE, Txt, useTheme } from "../../../../ui";
import type { From } from "../ground/scene";
import { Choices, type Choice } from "../parts/Choices";
import { Numerals } from "../parts/Numerals";
import { headTop, SIDE } from "../parts/place";
import { Show } from "../parts/Show";
import { sized, type Frame } from "../world/shots";
import { FlownTitle } from "./FlownTitle";

const NAME = 23;
const SAID = 30;
/** As many semesters as the row has: whoever is further on says the last. */
const SEMESTERS = 12;
/** What stands under a name that flew here comes once it has landed, in ms. */
const LANDED = 430;
const SOON = 60;

/** Something else that hangs on the student's answers, asked only where there is more than one way. */
export interface Question {
  key: string;
  question: string;
  choices: readonly Choice[];
  chosen: string | null;
  onChoose: (key: string) => void;
}

export interface KnownPageProps {
  on: boolean;
  /** Made before it is shown. */
  early: boolean;
  still: boolean;
  frame: Frame;
  title: string;
  /** Where the tapped name stood; null where the university named it, or the list was an ordinary page. */
  from: From | null;
  /** Said by the university, to confirm; else the student says it here. */
  told: boolean;
  /** Null until it is known or said. */
  semester: number | null;
  /** The semester they began in, which follows from the number. */
  since: string | null;
  /** The year of the examination regulations the university named. */
  po: number | null;
  questions: readonly Question[];
  onSemester: (n: number) => void;
  onTitle: () => void;
  /** Where these words end on the screen: the week lies under them. */
  onFoot: (y: number) => void;
}

/**
 * What the app knows of the student: the programme, the semester, the regulations. After a sign-in it stands there as the
 * university says it, to be confirmed, and each part can be put right in its place; without one the student says it here.
 */
export function KnownPage(props: KnownPageProps) {
  const { on, early, still, frame, title, from, told, semester, since, po, questions, onSemester, onTitle, onFoot } =
    props;
  const { colors } = useTheme();
  const [mending, setMending] = useState(false);
  if (!on && mending) setMending(false);
  const top = headTop(frame);
  const says = told && semester !== null && !mending;
  const after = from ? LANDED : SOON;
  const size = sized(SAID, frame);
  const began = semester === null ? "In welchem Semester bist du?" : since ? `Seit ${since}` : null;
  return (
    <View
      style={[styles.page, { top, maxWidth: frame.wide ? 760 : 640 }]}
      pointerEvents="box-none"
      onLayout={(event) => on && onFoot(top + event.nativeEvent.layout.height)}
    >
      <FlownTitle
        large={sized(NAME, frame)}
        on={on}
        still={still}
        from={from}
        top={top}
        title={title}
        onPress={onTitle}
      />
      {says ? (
        <Show on={on} still={still} order={0} after={SOON} style={styles.said}>
          <View style={styles.line}>
            <Txt variant="display" style={{ fontSize: size, lineHeight: displayLineHeight(size) }}>
              {`${semester}. Semester`}
            </Txt>
            <Pressable
              onPress={() => setMending(true)}
              hitSlop={14}
              accessibilityRole="button"
              accessibilityLabel={`${semester}. Semester, ändern`}
              style={({ pressed }) => (pressed ? styles.pressed : null)}
            >
              <Txt variant="meta" weight="semibold" style={{ color: colors.accentText }}>
                Ändern
              </Txt>
            </Pressable>
          </View>
        </Show>
      ) : (
        <Show on={on} early={early} still={still} order={0} after={after}>
          <Numerals count={SEMESTERS} value={semester} still={still} wide={frame.wide} onChange={onSemester} />
        </Show>
      )}
      <Show key={says ? "told" : "asked"} on={on} early={early} still={still} order={1} after={after}>
        <Txt variant="body" tone="muted" tabular>
          {[began, says && po ? `Prüfungsordnung ${po}` : null].filter(Boolean).join(", ")}
        </Txt>
      </Show>
      {questions.map(({ key, ...question }) => (
        <Choices key={key} on={on} still={still} frame={frame} {...question} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { position: "absolute", left: SIDE, right: SIDE },
  said: { marginTop: 6 },
  line: { flexDirection: "row", alignItems: "baseline", gap: SPACE.m },
  pressed: { opacity: PRESSED_OPACITY },
});
