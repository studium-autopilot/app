import type { IsoDate } from "@studium-autopilot/core";
import { router, type Href } from "expo-router";
import type { ReactElement } from "react";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { DenseRow, joinParts, pageColours, RowGroup, useTheme } from "../../ui";
import { MiniTile, TilePair } from "../today/MiniTile";
import { BOARD_ICONS, boardHref, figureText, madeBy } from "./boardText";
import { hueOf } from "./useBoardColours";

const open = (id: string) => router.push(boardHref(id) as Href);

/** The boards the student shows on Heute, each with its headline. */
function useShown(today: IsoDate) {
  const boards = useSnapshotSelector((s) => s.boards.filter((b) => b.state === "on" && b.onToday), shallowEqual);
  return boards.flatMap(({ board, entries }) =>
    board.headline
      ? [{ board, label: board.headline.label, text: figureText(board, board.headline, entries, today) }]
      : [],
  );
}

/** On an iPhone: a tile per board under Heute's own, two a row, a single or odd one across. */
export function BoardTiles({ today }: { today: IsoDate }) {
  const { look } = useTheme();
  const shown = useShown(today);
  const tile = ({ board, label, text }: (typeof shown)[number], half: boolean) => (
    <MiniTile
      key={board.id}
      half={half}
      page={pageColours(look, hueOf(board))}
      warn={text.over === true}
      label={board.title}
      value={text.value}
      unit={text.of && `/ ${text.of}`}
      sub={label}
      bar={text.bar}
      onPress={() => open(board.id)}
    />
  );
  const rows: ReactElement[] = [];
  const lead = shown.length % 2;
  if (lead) rows.push(tile(shown[0]!, false));
  for (let i = lead; i < shown.length; i += 2)
    rows.push(
      <TilePair key={shown[i]!.board.id}>
        {tile(shown[i]!, true)}
        {tile(shown[i + 1]!, true)}
      </TilePair>,
    );
  return <>{rows}</>;
}

/** On an iPad: a row per board with the notices, whose strip Heute measures, so the week and the lists keep their one screen. */
export function useBoardRows(today: IsoDate): ReactElement[] {
  const { look } = useTheme();
  return useShown(today).map(({ board, label, text }) => (
    <DenseRow
      key={board.id}
      title={board.title}
      meta={joinParts(`${label}: ${text.value}`, text.sub)}
      block={{ symbol: BOARD_ICONS[board.symbol], color: pageColours(look, hueOf(board)).text }}
      end={{ kind: "chevron" }}
      onPress={() => open(board.id)}
    />
  ));
}

/** A page an assistant proposed, atop Heute until the student looked at it and decided. */
export function BoardOfferLine() {
  const { look } = useTheme();
  const offered = useSnapshotSelector((s) => s.boards.find((b) => b.state === "offered"));
  if (!offered) return null;
  const { board, from } = offered;
  return (
    <RowGroup>
      <DenseRow
        title={`Neue Seite: ${board.title}`}
        meta={`Vorschlag von ${madeBy(from)}`}
        block={{ symbol: BOARD_ICONS[board.symbol], color: pageColours(look, hueOf(board)).text }}
        end={{ kind: "chevron" }}
        onPress={() => open(board.id)}
      />
    </RowGroup>
  );
}
