import { useMemo, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import type { LineRun } from "@studium-autopilot/uni";
import type { CoursePage } from "../../state/documents";
import { useSnapshot } from "../../state/store";
import { DenseRow } from "../../ui/DenseRow";
import { dateRange, joinParts } from "../../ui/format";
import { RowGroup } from "../../ui/RowGroup";
import { textScale, Txt } from "../../ui/Text";
import { TYPE } from "../../ui/theme";
import { typeset } from "../../ui/typeset";
import { useLayout } from "../../ui/useLayout";
import { useLineRoom } from "../../ui/useLineRoom";
import { useTheme } from "../../ui/useTheme";
import { useNow } from "../model/useNow";
import { joinRuns, keptDetails, topicLines, weekDigest } from "./courseWeek";
import { WHOLE_LINK } from "./pageLink";
import { RunsText } from "./PageLinkText";
import { namedDetails, placesByName } from "./weekNames";

/** What the rows are, on every page that shows them. */
const NAME = "Diese Woche";

/** A row's details, each kept whole only where it fits the line they are set in (`keptDetails`' room, measured here). */
function WeekDetails({ details, places }: { details: readonly LineRun[][]; places: Parameters<typeof namedDetails>[1] }) {
  const { fontScale } = useWindowDimensions();
  const texts = details.map((runs) => ({ text: runs.map((run) => run.text).join("") }));
  const line = useLineRoom(texts, TYPE.meta * textScale("meta", fontScale), (text, room) => keptDetails([[{ text, target: null }]], room)[0]?.[0]?.text ?? text);
  return (
    <View onLayout={line.onLayout}>
      <Txt variant="meta" tone="muted">
        <RunsText runs={joinRuns(namedDetails(keptDetails(details, line.room()), places))} shown={typeset} line={WHOLE_LINK.meta} />
      </Txt>
    </View>
  );
}

/**
 * This week's rows of the course page's week plan, which name the topic and the sheets to work on. Each row says the topic,
 * with several rows the topic's column and the row's days ("Themen · 09.–14.11.", which tells a lecture's and an exercise's row
 * apart; one row needs neither), and the other cells after their heads ("Tutorium: Übungsblatt 3"), their links tappable where
 * they stand ("Video: Aufzeichnung", `RunsText`), and a sheet a cell only names opening that sheet (`namedDetails`: "Tutorium:
 * Übungsblatt 7"). A long topic shows its first sentence; the rest opens in place, in full (on a phone it ran nine lines).
 * `course` names the group when the module has several courses.
 *
 * On a course's own page a group under "Diese Woche", the topic as each row's title. `among`: on a module's page a row among
 * its next dates, in their card and their form, a week's symbol where they have the day, "Diese Woche" as its title and the
 * topic under it: as a card of its own under a label it was a third thing under "Als Nächstes" and its quietest (module page
 * declutter, round 3), without the symbol at the largest text sizes, where the block grows and left the details a column
 * "Tutorium: Übungsblatt 5" broke inside. "laut ILIAS" is gone from the name: where it comes from is no part of what to do.
 */
export function ThisWeek({ page, course, among = false }: { page: CoursePage; course?: string; among?: boolean }) {
  const { today } = useNow();
  const { documents } = useSnapshot();
  const { categories } = useTheme();
  const { largeText } = useLayout();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const rows = weekDigest(page, today);
  const places = useMemo(() => placesByName(documents.folder(page.folderId), (id) => documents.folder(id)), [documents, page.folderId]);
  if (!rows.length) return null;
  const flip = (key: string) => {
    const next = new Set(open);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setOpen(next);
  };
  const name = joinParts(NAME, course);
  return (
    <RowGroup label={among ? undefined : name} bare={among}>
      {rows.map((row) => {
        const { title, rest } = topicLines(row.topic);
        const shown = open.has(row.key);
        // One row is this week's: its column and day say nothing the name doesn't; several are told apart by them.
        const which = rows.length > 1 ? joinParts(row.column, dateRange(row.from, row.to, today)) : undefined;
        return (
          <DenseRow
            key={row.key}
            block={among && !largeText ? { symbol: "calendar", color: categories.teaching } : undefined}
            title={among ? name : title}
            meta={which}
            below={
              among || (rest && shown) || row.details.length ? (
                <>
                  {among ? (
                    <Txt variant="meta" tone="text">
                      {title}
                    </Txt>
                  ) : null}
                  {rest && shown ? (
                    <Txt variant="meta" tone="muted">
                      {rest}
                    </Txt>
                  ) : null}
                  {row.details.length ? <WeekDetails details={row.details} places={places} /> : null}
                </>
              ) : undefined
            }
            end={rest ? { kind: "disclosure", open: shown } : undefined}
            onPress={rest ? () => flip(row.key) : undefined}
            accessibilityLabel={rest ? `${among ? `${name}, ` : ""}${title}, ${shown ? "zuklappen" : "aufklappen"}` : undefined}
          />
        );
      })}
    </RowGroup>
  );
}
