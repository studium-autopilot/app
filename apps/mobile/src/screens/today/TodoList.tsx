import type { IsoDate, Todo } from "@studium-autopilot/core";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useActions, useSnapshotSelector } from "../../state/store";
import {
  Button,
  count,
  dateWithDistance,
  DenseRow,
  FitRows,
  joinParts,
  keepParts,
  RowGroup,
  SPACE,
  TextField,
  useLayout,
  useToast,
} from "../../ui";
import { weekModuleName } from "../model/modules";

/**
 * Open to-dos with a tick each, and a text field to add one. `fit`: in the panel beside Heute's week, the rows that fit and one
 * naming the rest (`FitRows`), the field under them, both within `fit.height`.
 */
export function TodoList({
  todos,
  today,
  fit,
}: {
  todos: readonly Todo[];
  today: IsoDate;
  fit?: { expanded: boolean; onExpand: (expanded: boolean) => void; height?: number };
}) {
  const actions = useActions();
  const toast = useToast();
  const study = useSnapshotSelector((s) => s.study);
  const { regular, pad } = useLayout();
  const [text, setText] = useState("");
  const [fieldHeight, setFieldHeight] = useState(0);
  const open = todos.filter((t) => !t.done).sort((a, b) => ((a.due ?? "9999") < (b.due ?? "9999") ? -1 : 1));
  const add = () => {
    const value = text.trim();
    if (!value) return;
    void actions.study.addTodo({ text: value });
    setText("");
  };
  const tick = (todo: Todo) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    void actions.study.setTodoDone(todo.id, true);
    toast({
      text: "Erledigt.",
      action: { label: "Rückgängig", onPress: () => void actions.study.setTodoDone(todo.id, false) },
    });
  };
  const rows = open.map((todo) => ({
    key: todo.id,
    node: (
      <DenseRow
        key={todo.id}
        title={todo.text}
        meta={
          keepParts(
            joinParts(
              todo.due ? dateWithDistance(todo.due, today) : null,
              todo.moduleCode ? weekModuleName(study.catalog, todo.moduleCode, regular) : null,
            ),
          ) || undefined
        }
        metaTone={todo.due && todo.due < today ? "warn" : "muted"}
        end={{ kind: "check", checked: false, onToggle: () => tick(todo), label: `${todo.text} erledigt` }}
      />
    ),
  }));
  const field = (
    <View style={[styles.add, fit ? [styles.addBare, { paddingHorizontal: pad }] : null]}>
      <View style={styles.field}>
        <TextField
          value={text}
          onChangeText={setText}
          placeholder="Neues To-do"
          returnKeyType="done"
          onSubmitEditing={add}
          accessibilityLabel="Neues To-do"
        />
      </View>
      <Button label="Hinzufügen" onPress={add} disabled={!text.trim()} />
    </View>
  );
  if (fit) {
    // The rows get the room `fit.height` leaves under the field and the gap before it.
    const rowsRoom =
      fit.height !== undefined && fieldHeight > 0 ? Math.max(0, fit.height - fieldHeight - SPACE.m) : undefined;
    return (
      <View style={styles.list}>
        <FitRows
          rows={rows}
          expanded={fit.expanded}
          onExpand={fit.onExpand}
          moreLabel={(n) => count(n, "weiteres To-do", "weitere To-dos")}
          height={rowsRoom}
        />
        <View onLayout={(e) => setFieldHeight(e.nativeEvent.layout.height)}>{field}</View>
      </View>
    );
  }
  return (
    <View style={styles.list}>
      {open.length ? <RowGroup>{rows.map((row) => row.node)}</RowGroup> : null}
      {field}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: SPACE.m },
  add: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.s },
  addBare: { paddingBottom: SPACE.m },
  field: { flex: 1 },
});
