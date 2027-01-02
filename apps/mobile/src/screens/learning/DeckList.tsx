import { fromDayNumber, learningDay, semesterModules } from "@studium-autopilot/core";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { useNow } from "../model/useNow";
import { CardStats } from "./CardStats";
import { maturity, sessionMinutes, todayLine } from "./cardStatsModel";
import { CHECK_LABEL, checkLine, stageText } from "./checkText";
import { learn, openCheckMenu } from "./deckMenus";
import {
  Button,
  cardKinds,
  cardsForToday,
  ChoiceChips,
  count,
  DenseRow,
  joinParts,
  keepParts,
  maturityColours,
  partRuns,
  RowGroup,
  SegmentBar,
  Sheet,
  SPACE,
  TextField,
  Txt,
  useLayout,
  useTheme,
} from "../../ui";
import { useCodeBlock } from "./useCodeBlock";

const NO_MODULE = "–";

export interface DeckListProps {
  onOpen: (deckId: string) => void;
}

/**
 * One "Lernen" for all decks and "Abfragen" for the learnt cards, with what today
 * holds under them ("10 neu · 6 fällig · etwa 9 Min.", the plugin's head line; when nothing is left, "Für heute fertig" and when
 * the next cards come) and the learnt and wackelig cards; then the decks as compact rows (module block, the whole name, "6 Karten
 * für heute" and their split as Anki gives it, "pausiert", "gelernt" or "fertig für heute" as a word, "12 von 40 gelernt" when
 * nothing is left today, a thin bar of their cards by maturity), and with two decks or more the statistics of all under them, across the page (review o2 #8: in a column
 * beside the decks they left the page's lower left empty, and the decks' column ended at a third of the screen).
 */
export function DeckList({ onOpen }: DeckListProps) {
  const learning = useSnapshotSelector((s) => s.learning);
  const { categories, look } = useTheme();
  const codeBlock = useCodeBlock();
  const marks = maturityColours(look, categories.learning);
  const { regular } = useLayout();
  const due = learning.due;
  const today = due.new + due.review + due.learning;
  const all = learning.stats(null);
  const { ms } = useNow();
  // The learning day, which begins at the options' hour: after midnight "morgen" is still the coming day.
  const day = fromDayNumber(learningDay(ms, learning.options.dayStartHour));
  const line = todayLine(
    due,
    today ? null : learning.nextDay(),
    day,
    sessionMinutes(due, all.history, learning.options.learningSteps.length),
  );
  const [done, text] = partRuns([line.done && "Für heute fertig", keepParts(line.text)], true);
  const checks = learning.check(null);
  const checkMeta = checkLine(checks);
  const decks = (
    <View style={styles.stack}>
      <View style={[styles.head, regular ? styles.headWide : null]}>
        {/* Each button over its own lines, so what it starts and what that holds read together. */}
        <View style={[styles.part, regular ? styles.partWide : null]}>
          {today > 0 ? (
            <Button
              label={joinParts("Lernen", count(today, "Karte", "Karten"))}
              variant="main"
              icon="play.fill"
              wide={!regular}
              onPress={() => learn()}
            />
          ) : null}
          <Txt variant="meta" tone="muted">
            {done ? (
              <Txt variant="meta" tone="good" weight="semibold">
                {done}
              </Txt>
            ) : null}
            {text}
          </Txt>
        </View>
        {checkMeta ? (
          <View style={[styles.part, regular ? styles.partWide : null]}>
            {checks.open ? (
              <Button
                label={CHECK_LABEL}
                icon="checkmark.seal"
                variant={today ? "normal" : "main"}
                wide={!regular}
                onPress={() => openCheckMenu(learning)}
              />
            ) : null}
            <Txt variant="meta" tone="muted">
              {checkMeta}
            </Txt>
          </View>
        ) : null}
      </View>
      <RowGroup>
        {learning.decks.map((row) => {
          const cards = row.dueCount + row.learningCount + row.newCount;
          const stage = stageText(row.stage, row.learntCount, row.cardCount);
          return (
            <DenseRow
              key={row.deck.id}
              title={row.deck.title}
              block={
                row.deck.moduleCode
                  ? codeBlock(row.deck.moduleCode)
                  : { symbol: "rectangle.stack", color: categories.learning }
              }
              states={
                row.deck.paused
                  ? [{ label: "pausiert" }]
                  : row.stage === "learnt"
                    ? [{ label: "gelernt", tone: "good" }]
                    : cards
                      ? undefined
                      : [{ label: "fertig für heute", tone: "good" }]
              }
              meta={
                row.deck.paused || row.stage === "learnt"
                  ? count(row.cardCount, "Karte", "Karten")
                  : cards
                    ? keepParts(
                        joinParts(
                          cardsForToday(cards),
                          cardKinds({ new: row.newCount, learning: row.learningCount, review: row.dueCount }),
                        ),
                      )
                    : (stage ?? undefined)
              }
              below={
                row.cardCount && !row.deck.paused ? (
                  <View style={styles.bar}>
                    <SegmentBar
                      height={6}
                      segments={maturity(learning.stats(row.deck.id)).map((m) => ({
                        value: m.value,
                        color: marks[m.kind].fill,
                        edge: marks[m.kind].edge,
                      }))}
                    />
                  </View>
                ) : undefined
              }
              end={{ kind: "chevron" }}
              onPress={() => onOpen(row.deck.id)}
            />
          );
        })}
      </RowGroup>
    </View>
  );
  if (learning.decks.length < 2) return decks;
  return (
    <View style={styles.stack}>
      {decks}
      <CardStats deckId={null} label="Alle Stapel" color={categories.learning} />
    </View>
  );
}

/** Neuer Stapel: a name and, optionally, one of this semester's modules (its daily limits are shared with the module's decks). */
export function NewDeckSheet({
  visible,
  onClose,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  onCreated: (deckId: string) => void;
}) {
  const { study, timetable } = useSnapshotSelector((s) => ({ study: s.study, timetable: s.timetable }), shallowEqual);
  const actions = useActions();
  const { today } = useNow();
  const [title, setTitle] = useState("");
  const [moduleCode, setModuleCode] = useState(NO_MODULE);
  const create = async () => {
    if (!title.trim()) return;
    const id = await actions.learning.addDeck({
      title: title.trim(),
      moduleCode: moduleCode === NO_MODULE ? null : moduleCode,
    });
    setTitle("");
    onClose();
    onCreated(id);
  };
  return (
    <Sheet visible={visible} title="Neuer Stapel" onClose={onClose} closeLabel="Abbrechen">
      <TextField
        label="Name"
        value={title}
        onChangeText={setTitle}
        placeholder="z. B. Mikro II – Kapitel 3"
        autoFocus
      />
      <ChoiceChips
        label="Modul"
        value={moduleCode}
        onChange={setModuleCode}
        options={[
          { key: NO_MODULE, label: "ohne" },
          ...semesterModules(study, today, timetable).map((code) => ({ key: code, label: code })),
        ]}
      />
      <Button label="Stapel anlegen" variant="main" wide disabled={!title.trim()} onPress={() => void create()} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACE.l },
  head: { gap: SPACE.l },
  headWide: { flexDirection: "row", gap: SPACE.xl },
  part: { gap: SPACE.s },
  partWide: { flex: 1, alignItems: "flex-start" },
  bar: { marginTop: 4 },
});
