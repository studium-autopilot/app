import { semesterOfDate } from "@studium-autopilot/core";
import { useLocalSearchParams } from "expo-router";
import type { ListSuggestion } from "@studium-autopilot/core";
import { useEffect, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { useActions, useSnapshotSelector } from "../../state/store";
import { Button, count, SheetScreen, SPACE, TextField, Txt, useToast } from "../../ui";
import { moduleDetailTitle } from "../model/modules";
import { useNow } from "../model/useNow";
import { EXAMPLE_HINT, removedTicked, sheetStart, textSummary, withSuggestions } from "./chapterListModel";
import { goBack } from "../../runtime/navigation";

const EXAMPLE = "1 Einführung · 28 S.\n  1.1 Grundbegriffe\n2 Märkte · 90 Min.";

/**
 * "Lernplan anlegen" and "Kapitel bearbeiten" (No. 16): one text field with the module's chapters, a line each, already filled
 * with the module's list (to edit) or the best one found (to make one: its lists of other semesters, then what the device has:
 * a contents page, the ILIAS week table, the slide sets, the sessions; "Andere" goes through them); under it
 * what the list adds up to. An example of a line stays under the bar (`EXAMPLE_HINT`). Saving asks first when ticked chapters would go, and says what it did with "Rückgängig". One sheet
 * for typing, pasting and taking a suggestion.
 */
export function ChapterListSheet() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const plan = useSnapshotSelector((s) => s.plan);
  const actions = useActions();
  const toast = useToast();
  const { today } = useNow();
  const semester = semesterOfDate(today);
  const [start] = useState(() => sheetStart(code ?? "", semester, plan.lists));
  const [found, setFound] = useState<readonly ListSuggestion[]>([]);
  const [picked, setPicked] = useState(0);
  const [text, setText] = useState(start.choices[0]?.text ?? "");
  const choices = withSuggestions(start, found);
  const choice = choices[picked];
  // The suggestions are read from the device once; an empty field takes the best at once.
  useEffect(() => {
    if (start.editing || !code) return;
    let open = true;
    void actions.learning.chapterSuggestions(code).then((suggestions) => {
      if (!open) return;
      setFound(suggestions);
      if (!start.choices.length && suggestions[0])
        setText((now) => (now.trim() ? now : (withSuggestions(start, suggestions)[0]?.text ?? now)));
    });
    return () => {
      open = false;
    };
  }, [actions, code, start]);
  const summary = textSummary(text);
  const module = plan.modules.find((m) => m.moduleCode === code);
  const touched = new Set(module?.chapters.filter((c) => c.share > 0).map((c) => c.key) ?? []);
  const id = { moduleCode: code ?? "", semester };

  const commit = async () => {
    const before = await actions.learning.saveChapterList({ ...id, text, source: choice?.source ?? "" });
    toast({
      text: start.editing ? "Kapitel gesichert." : "Lernplan angelegt.",
      action: { label: "Rückgängig", onPress: () => void actions.learning.restoreChapterList(id, before) },
    });
    goBack("/karteikarten");
  };
  const save = () => {
    const removed = removedTicked(id.moduleCode, semester, start.previous, text, touched);
    if (!removed) return void commit();
    Alert.alert(`${count(removed, "abgehaktes Kapitel fällt", "abgehakte Kapitel fallen")} weg.`, undefined, [
      { text: "Abbrechen", style: "cancel" },
      { text: "Sichern", style: "destructive", onPress: () => void commit() },
    ]);
  };
  const other = () => {
    const next = (picked + 1) % choices.length;
    setPicked(next);
    setText(choices[next]?.text ?? "");
  };

  return (
    <SheetScreen
      title={moduleDetailTitle("Kapitel", code ?? "")}
      closeLabel="Abbrechen"
      action={{
        label: start.editing ? "Sichern" : "Anlegen",
        onPress: save,
        disabled: !code || !summary.chapters || summary.problem !== null,
      }}
      hint={EXAMPLE_HINT}
      keyboard
      gap={SPACE.m}
    >
      {choice?.label ? (
        <View style={styles.choice}>
          <Txt variant="meta" tone="muted" style={styles.label}>
            {choice.label}
          </Txt>
          {choices.length > 1 ? <Button label="Andere" variant="quiet" small onPress={other} /> : null}
        </View>
      ) : null}
      <TextField
        multiline
        lines={14}
        value={text}
        onChangeText={setText}
        placeholder={EXAMPLE}
        autoCorrect={false}
        accessibilityLabel="Kapitel, eine Zeile je Kapitel"
        problem={summary.problem}
      />
      {summary.line ? <Txt variant="meta">{summary.line}</Txt> : null}
    </SheetScreen>
  );
}

const styles = StyleSheet.create({
  choice: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  label: { flex: 1 },
});
