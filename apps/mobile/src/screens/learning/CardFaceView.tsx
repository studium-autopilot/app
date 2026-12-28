import { parseClozeText, parseRichText, plainLines, type CardFace, type RichLine } from "@studium-autopilot/core";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { RichText, SPACE, useTheme } from "../../ui";

const hidden = (hint: string | null) => `[${hint ?? "…"}]`;
const hiddenSaid = (hint: string | null) => (hint ? `[${hint}]` : "Lücke");

/** What a face shows: the question, and once revealed the answer under it; a cloze shows its one text, the gap closed or open. */
function faceLines(
  face: CardFace,
  revealed: boolean,
  hide = hidden,
): { question: RichLine[]; answer: RichLine[] | null } {
  if (face.kind === "text")
    return { question: parseRichText(face.prompt), answer: revealed ? parseRichText(face.answer) : null };
  return {
    question: parseClozeText(face.text, face.active, revealed ? null : hide),
    answer: revealed && face.extra ? parseRichText(face.extra) : null,
  };
}

/** The face in words, for a screen reader: "Frage … Antwort: …"; a closed gap is "Lücke". */
export function faceText(face: CardFace, revealed: boolean): string {
  const { question, answer } = faceLines(face, revealed, hiddenSaid);
  const words = plainLines(question);
  return answer ? `${words}. ${face.kind === "text" ? "Antwort" : "Zusatz"}: ${plainLines(answer)}` : words;
}

/** A card's front, and with `revealed` its answer; cloze cards hide the active gap as "[…]" (or its hint) until revealed. */
export function CardFaceView({
  face,
  revealed,
  size = "large",
}: {
  face: CardFace;
  revealed: boolean;
  size?: "large" | "small";
}) {
  const { colors } = useTheme();
  const { question, answer } = useMemo(() => faceLines(face, revealed), [face, revealed]);
  const large = size === "large";
  const cloze = face.kind === "cloze";
  return (
    <View style={styles.face}>
      <RichText lines={question} variant={large ? "section" : "body"} center={large} selectable />
      {answer && !cloze ? <View style={[styles.rule, { backgroundColor: colors.border }]} /> : null}
      {answer ? (
        <RichText
          lines={answer}
          variant={cloze || !large ? "meta" : "body"}
          tone={cloze ? "muted" : "text"}
          center={large}
          selectable
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  face: { gap: SPACE.m },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: SPACE.s },
});
