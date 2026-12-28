import {
  DEFAULT_LEARNING_OPTIONS,
  formatSteps,
  goodPath,
  parseSteps,
  type EditableOptions,
  type NewOrder,
} from "@studium-autopilot/core";
import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { useActions, useSnapshotSelector } from "../../state/store";
import { memoryText, overTotal, pathText } from "./optionsText";
import { Button, count, MenuRow, percent, RowGroup, Sheet, SPACE, SwitchRow, TextField, Txt } from "../../ui";

const NEW_CHOICES = [0, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200];
const REVIEW_CHOICES = [50, 100, 150, 200, 300, 500, 1000, 9999];
const RETENTION_CHOICES = [0.7, 0.75, 0.8, 0.85, 0.88, 0.9, 0.92, 0.94, 0.95, 0.97, 0.99];
const GOAL_CHOICES = [0, 10, 20, 30, 40, 50, 75, 100, 150, 200];
const LEECH_CHOICES = [0, 4, 5, 6, 8, 10, 12, 15, 20];
const HOURS = Array.from({ length: 24 }, (_, h) => h);

/** The choices of a menu, plus a stored value between them (an option set on another device or in an older version). */
function choices(values: readonly number[], value: number, label: (n: number) => string) {
  const all = values.includes(value) ? values : [...values, value].sort((a, b) => a - b);
  return all.map((n) => ({ key: String(n), label: label(n) }));
}

const limit = (n: number) => (n >= 9999 ? "unbegrenzt" : String(n));

/** Steps as text ("1m 10m"); saved when the field is left, or a sentence on what isn't a time. */
function StepsField({
  label,
  hint,
  steps,
  onSave,
}: {
  label: string;
  hint?: string;
  steps: readonly number[];
  onSave: (steps: number[]) => void;
}) {
  const [text, setText] = useState(formatSteps(steps));
  const [problem, setProblem] = useState<string | null>(null);
  const save = () => {
    const parsed = parseSteps(text);
    if (!parsed) return setProblem("Schreib die Abstände so: 1m 10m 1h 1d (höchstens zehn).");
    setProblem(null);
    setText(formatSteps(parsed));
    onSave(parsed);
  };
  return (
    <TextField
      label={label}
      value={text}
      onChangeText={setText}
      onEndEditing={save}
      problem={problem}
      hint={hint}
      autoCapitalize="none"
      autoCorrect={false}
      returnKeyType="done"
      placeholder="keine"
    />
  );
}

/**
 * Lernoptionen, for all decks: what a student may want to set stands first (new cards a day, the daily goal, keeping up with the
 * exam, how much to remember, and under it what that means for a card, `goodPath`, and that the app fits the gaps to them by
 * itself). Anki's other deck options (review limits, learning steps, order, siblings, when a card counts as difficult, when a day
 * begins) wait behind "Mehr Optionen": they work well as they are. A change applies from now on. Anki's maximum interval isn't
 * here: until a card is learnt it comes at least weekly, then only in a check, so no choice of it changed anything.
 */
export function LearningOptionsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const learning = useSnapshotSelector((s) => s.learning);
  const actions = useActions();
  const o = learning.options;
  const [expert, setExpert] = useState(false);
  const set = (patch: Partial<EditableOptions>) => void actions.learning.setLearningOptions(patch);
  const { fuzz: _fuzz, weights: _weights, ...defaults } = DEFAULT_LEARNING_OPTIONS;
  const restore = () =>
    Alert.alert("Standard wiederherstellen?", "Alle Lernoptionen gehen auf ihre ursprünglichen Werte zurück.", [
      { text: "Abbrechen", style: "cancel" },
      { text: "Wiederherstellen", style: "destructive", onPress: () => set(defaults) },
    ]);
  return (
    <Sheet visible={visible} title="Lernoptionen" onClose={onClose}>
      <Txt variant="meta" tone="muted">
        Gilt für alle Stapel und ab jetzt: Karten behalten ihre Termine, die nächsten Bewertungen und der heutige Plan
        nutzen die neuen Werte.
      </Txt>
      <RowGroup label="Pro Tag">
        <MenuRow
          title="Neue Karten je Modul"
          detail={overTotal(o.newPerModule, o.newTotal)}
          value={String(o.newPerModule)}
          options={choices(NEW_CHOICES, o.newPerModule, limit)}
          onChange={(k) => set({ newPerModule: Number(k) })}
        />
        <MenuRow
          title="Neue Karten insgesamt"
          value={String(o.newTotal)}
          options={choices(NEW_CHOICES, o.newTotal, limit)}
          onChange={(k) => set({ newTotal: Number(k) })}
        />
        <MenuRow
          title="Tagesziel"
          value={String(o.dailyGoal)}
          options={choices(GOAL_CHOICES, o.dailyGoal, (n) => (n ? count(n, "Karte", "Karten") : "keins"))}
          onChange={(k) => set({ dailyGoal: Number(k) })}
        />
        <SwitchRow
          title="Vor der Prüfung alles einmal sehen"
          detail={
            o.examPace
              ? "Reicht das Limit bis zur Prüfung nicht, kommen mehr neue Karten. Den Termin kennt die App."
              : "Neue Karten kommen nach dem Limit, auch wenn bis zur Prüfung welche übrig bleiben."
          }
          value={o.examPace}
          onChange={(examPace) => set({ examPace })}
        />
      </RowGroup>
      <RowGroup label="Gedächtnis">
        <MenuRow
          title="So viel willst du behalten"
          detail={pathText(goodPath({ ...o, weights: learning.memory.weights }))}
          value={String(o.desiredRetention)}
          options={choices(RETENTION_CHOICES, o.desiredRetention, percent)}
          onChange={(k) => set({ desiredRetention: Number(k) })}
        />
      </RowGroup>
      <Txt variant="meta" tone="muted">
        {memoryText(learning.memory)}
      </Txt>
      {expert ? (
        <>
          <RowGroup label="Wiederholungen">
            <MenuRow
              title="Wiederholungen je Modul"
              detail={overTotal(o.reviewsPerModule, o.reviewsTotal)}
              value={String(o.reviewsPerModule)}
              options={choices(REVIEW_CHOICES, o.reviewsPerModule, limit)}
              onChange={(k) => set({ reviewsPerModule: Number(k) })}
            />
            <MenuRow
              title="Wiederholungen insgesamt"
              value={String(o.reviewsTotal)}
              options={choices(REVIEW_CHOICES, o.reviewsTotal, limit)}
              onChange={(k) => set({ reviewsTotal: Number(k) })}
            />
            <MenuRow
              title="Schwierig ab"
              value={String(o.leechThreshold)}
              options={choices(LEECH_CHOICES, o.leechThreshold, (n) => (n ? `${n}× vergessen` : "nie"))}
              onChange={(k) => set({ leechThreshold: Number(k) })}
            />
            <MenuRow
              title="Neuer Tag beginnt um"
              value={String(o.dayStartHour)}
              options={choices(HOURS, o.dayStartHour, (h) => `${h} Uhr`)}
              onChange={(k) => set({ dayStartHour: Number(k) })}
            />
          </RowGroup>
          {/* Each field is keyed by its own steps, so a stored change (Standard wiederherstellen) refills it, while saving one
          leaves the other, perhaps being typed in, as it is. */}
          <View style={styles.steps}>
            <StepsField
              key={`learning|${formatSteps(o.learningSteps)}`}
              label="Abstände bei neuen Karten"
              steps={o.learningSteps}
              onSave={(learningSteps) => set({ learningSteps })}
            />
            <StepsField
              key={`relearning|${formatSteps(o.relearningSteps)}`}
              label="Abstände nach „Nochmal“"
              hint="m = Minuten, h = Stunden, d = Tage"
              steps={o.relearningSteps}
              onSave={(relearningSteps) => set({ relearningSteps })}
            />
          </View>
          <RowGroup label="Neue Karten">
            <MenuRow<NewOrder>
              title="Reihenfolge"
              value={o.newOrder}
              options={[
                { key: "deck", label: "wie im Stapel" },
                { key: "random", label: "zufällig" },
              ]}
              onChange={(newOrder) => set({ newOrder })}
            />
            <SwitchRow
              title="Zusammengehörige Karten trennen"
              detail={
                o.burySiblings
                  ? "Beide Seiten einer Karte und die Lücken eines Texts kommen an verschiedenen Tagen"
                  : "Beide Seiten einer Karte und die Lücken eines Texts kommen auch am selben Tag"
              }
              value={o.burySiblings}
              onChange={(burySiblings) => set({ burySiblings })}
            />
          </RowGroup>
        </>
      ) : (
        <Button label="Mehr Optionen" icon="slider.horizontal.3" onPress={() => setExpert(true)} />
      )}
      <Button label="Standard wiederherstellen" variant="quiet" onPress={restore} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  steps: { gap: SPACE.m },
});
