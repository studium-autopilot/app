import { useLocalSearchParams } from "expo-router";
import { BOARD_COLOURS } from "@studium-autopilot/core";
import { Alert } from "react-native";
import { goBack } from "../../runtime/navigation";
import type { BoardView } from "../../state/boards";
import { useActions, useSnapshotSelector } from "../../state/store";
import { Columns, EmptyState, Screen, showActionSheet, SPACE, Txt, useLayout, useToast } from "../../ui";
import { AssistantChangesLine } from "../learning/AssistantChangesLine";
import { useNow } from "../model/useNow";
import { BlockView, blockLines, blockShows } from "./BoardBlocks";
import { BoardDevices } from "./BoardDevices";
import { BoardLead } from "./BoardLead";
import { BoardOffer } from "./BoardOffer";
import { COLOUR_NAMES, madeBy } from "./boardText";
import { useBoardColours } from "./useBoardColours";

/**
 * A page the student's assistant described (core `boards`), drawn with the app's own parts. Under its title it always says who
 * made it, so nothing on it can pass for the app's own word. Proposed, it shows as it will be, with the question on top.
 */
export function BoardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const view = useSnapshotSelector((s) => s.boards.find((candidate) => candidate.board.id === id));
  if (!view) {
    return (
      <Screen head={{ title: "Eigene Seite", back: true }}>
        <EmptyState text="Diese Seite gibt es nicht mehr." />
      </Screen>
    );
  }
  return <Page key={view.board.id} view={view} />;
}

function Page({ view }: { view: BoardView }) {
  const actions = useActions();
  const toast = useToast();
  const { today } = useNow();
  const { regular } = useLayout();
  const { board, entries, onToday, from } = view;
  const colours = useBoardColours(board);
  const offered = view.state === "offered";
  const remove = () => {
    const gone = () => {
      goBack();
      void actions.boards.deleteBoard(board.id);
      toast({ text: `„${board.title}“ gelöscht.` });
    };
    Alert.alert(`„${board.title}“ löschen?`, "Die Seite und alles, was du dort eingetragen hast, wird gelöscht.", [
      { text: "Abbrechen", style: "cancel" },
      { text: "Löschen", style: "destructive", onPress: gone },
    ]);
  };
  const paint = () =>
    showActionSheet(
      {
        title: "Farbe der Seite",
        options: [...BOARD_COLOURS.map((name) => COLOUR_NAMES[name]), "Abbrechen"],
        cancelButtonIndex: BOARD_COLOURS.length,
      },
      (choice) => {
        const color = BOARD_COLOURS[choice];
        if (color) void actions.boards.setBoardColour(board.id, color);
      },
    );
  const more = () => {
    const choices = [
      ...(board.headline
        ? [
            {
              label: onToday ? "Nicht mehr auf Heute zeigen" : "Auf Heute zeigen",
              run: () => void actions.boards.setBoardOnToday(board.id, !onToday),
            },
          ]
        : []),
      { label: "Farbe ändern", run: paint },
      { label: "Seite löschen", run: remove },
    ];
    const last = choices.length;
    showActionSheet(
      {
        options: [...choices.map((choice) => choice.label), "Abbrechen"],
        destructiveButtonIndex: last - 1,
        cancelButtonIndex: last,
      },
      (choice) => choices[choice]?.run(),
    );
  };
  const decline = () => {
    goBack();
    void actions.boards.deleteBoard(board.id);
  };
  const shown = board.blocks.filter((block) => blockShows(board, block));
  const blocks = shown.map((block, i) => (
    <BlockView
      key={i}
      board={board}
      block={block}
      entries={entries}
      today={today}
      colours={colours}
      preview={offered}
    />
  ));
  return (
    <Screen
      keyboard
      gap={regular ? SPACE.m : SPACE.s}
      head={{
        title: board.title,
        ...(offered ? { back: true } : { actions: [{ icon: "ellipsis.circle", label: "Mehr", onPress: more }] }),
        below: (
          <Txt variant="meta" tone="muted">
            {offered ? `Vorschlag von ${madeBy(from)}` : `Angelegt von ${madeBy(from)}`}
          </Txt>
        ),
      }}
    >
      {offered ? (
        <BoardOffer
          board={board}
          from={from}
          page={colours.page}
          onAccept={() => void actions.boards.acceptBoard(board.id)}
          onDecline={decline}
        />
      ) : null}
      <AssistantChangesLine page={board.id} />
      <BoardLead board={board} entries={entries} today={today} page={colours.page} />
      {regular ? (
        <Columns columns={2} heights={shown.map((block) => blockLines(board, block))}>
          {blocks}
        </Columns>
      ) : (
        blocks
      )}
      {offered ? null : <BoardDevices />}
    </Screen>
  );
}
