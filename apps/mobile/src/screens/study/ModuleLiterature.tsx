import type { LiteratureWork, ModuleLiterature as Literature } from "@studium-autopilot/core";
import { Fragment, useState, type ReactElement } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { DenseRow } from "../../ui/DenseRow";
import { Footnote } from "../../ui/Footnote";
import { joinParts, keepParts } from "../../ui/format";
import { RowGroup } from "../../ui/RowGroup";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";

const open = (url: string) => void Linking.openURL(url);
/** "https://books.core-econ.org/…" → "books.core-econ.org" (the contract allows only https links to a few hosts). */
const host = (url: string) => url.replace(/^https:[/][/]/, "").split("/")[0];

/** A work, then its links: a web link opens; a link to one of the module's documents names them, which are on the same page. */
function WorkRows({ work, role }: { work: LiteratureWork; role: boolean }) {
  const { colors } = useTheme();
  return (
    <>
      <DenseRow
        title={work.citation}
        states={role ? [{ label: work.role }] : undefined}
        meta={work.note ?? (work.catalogueUrl ? "In der Universitätsbibliothek" : undefined)}
        block={{ symbol: "books.vertical", color: colors.muted }}
        end={work.catalogueUrl ? { kind: "chevron" } : undefined}
        onPress={work.catalogueUrl ? () => open(work.catalogueUrl as string) : undefined}
      />
      {work.links.map((link) => (
        <DenseRow
          key={link.text}
          title={link.text}
          meta={link.url ? host(link.url) : "In den Unterlagen"}
          block={{ symbol: link.url ? "safari" : "folder", color: colors.muted }}
          end={link.url ? { kind: "chevron" } : undefined}
          onPress={link.url ? () => open(link.url as string) : undefined}
        />
      ))}
    </>
  );
}

/**
 * The module's literature list from the central data: the works with their role and where to get them, and further literature.
 * A role every work of a group shares goes into the group's label instead of a pill on each row. The list's note (what it is
 * for, "Für die Klausur zählt …") is content: the first row of the list under its label (review o2 #11: above the label it
 * belonged to nothing); its source closes it as one quiet line, "Quelle: S100 Folien 00" (review o1: an explaining sentence in a
 * footnote). Both start where the rows' text does. What to read per chapter is `ReadingGroup`, beside the module's Lernplan.
 */
export function ModuleLiterature({ list }: { list: Literature }) {
  const { pad } = useLayout();
  const main = list.works.filter((work) => !work.further);
  const further = list.works.filter((work) => work.further);
  const shared = (works: readonly LiteratureWork[]) => (works.length > 1 && works.every((work) => work.role === works[0]?.role) ? works[0]?.role : undefined);
  const mainRole = shared(main);
  const furtherRole = shared(further);

  return (
    <View style={styles.stack}>
      <RowGroup label={joinParts("Literatur", list.semester, mainRole)}>
        {list.note ? (
          <View key="note" style={[styles.noteRow, { paddingHorizontal: pad }]}>
            <Txt variant="meta" tone="muted">
              {list.note}
            </Txt>
          </View>
        ) : null}
        {main.map((work) => (
          <Fragment key={work.id}>
            <WorkRows work={work} role={!mainRole} />
          </Fragment>
        ))}
      </RowGroup>
      {further.length ? (
        <RowGroup label={joinParts("Weitere Literatur", furtherRole)}>
          {further.map((work) => (
            <Fragment key={work.id}>
              <WorkRows work={work} role={!furtherRole} />
            </Fragment>
          ))}
        </RowGroup>
      ) : null}
      <Footnote>{`Quelle: ${list.source}`}</Footnote>
    </View>
  );
}

/**
 * "Lesen je Kapitel" (or Sitzung): what to read in which work per chapter, a long table, as one row that opens in place with
 * its first and last topic; open, the rows, and the list's source to close the group they stand in. No rows without such a table.
 */
export function useReading(list: Literature | null): { rows: ReactElement[]; source: ReactElement | null } {
  const [open, setOpen] = useState(false);
  const first = list?.reading[0];
  const last = list?.reading[list.reading.length - 1];
  if (!list || !first || !last) return { rows: [], source: null };
  const header = list.readingHeader ?? "Kapitel";
  const column = (id: string) => list.works.find((work) => work.id === id)?.column ?? id;
  const title = `Lesen je ${header}`;
  return {
    rows: [
      <DenseRow
        key="reading"
        title={title}
        meta={first === last ? first.topic : `${first.topic} bis ${last.topic}`}
        end={{ kind: "disclosure", open }}
        onPress={() => setOpen(!open)}
        accessibilityLabel={`${title}, ${open ? "zuklappen" : "aufklappen"}`}
      />,
      ...(open ? list.reading.map((row) => <DenseRow key={`reading:${row.topic}`} title={row.topic} meta={keepParts(joinParts(...row.places.map((place) => `${column(place.workId)}: ${place.text}`)))} />) : []),
    ],
    source: open ? <Footnote>{`Quelle: ${list.source}`}</Footnote> : null,
  };
}

const styles = StyleSheet.create({
  stack: { gap: SPACE.m },
  noteRow: { paddingVertical: SPACE.s + 2 },
});
