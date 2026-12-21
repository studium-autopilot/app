import { literatureOf, stateOf, type ModuleCode } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useState, type ReactElement, type ReactNode } from "react";
import { Linking, View } from "react-native";
import type { CoursePage } from "../../state/documents";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { count, DenseRow, joinParts, MODULE_STATUS_LABEL, RowGroup, useLayout } from "../../ui";
import { CoursePages } from "../documents/CoursePage";
import { moduleFolderId } from "../documents/ModuleIlias";
import { pageLayout } from "../documents/pageLayout";
import { authorsOf } from "./literatureAuthors";
import { ModuleLiterature, useReading } from "./ModuleLiterature";
import { almaPage } from "./studyModel";

interface Fold {
  key: string;
  title: string;
  meta?: string;
  body: ReactNode;
}

/** The Kursseite's sections by their titles, or with several courses the courses' names. */
function courseMeta(pages: readonly CoursePage[]): string | undefined {
  const names =
    pages.length > 1
      ? pages.map((page) => page.courseName)
      : pageLayout(pages[0]?.blocks ?? [], []).sections.flatMap((s) => (s.title ? [s.title] : []));
  return joinParts(...names) || undefined;
}

/**
 * What a student looks up about a module now and then, the body of its Modulinfo page (`ModuleInfoScreen`; Philip, 30.11.:
 * "Stuff that's Never needed needs to be hidden in Info section or sth"; as "Zum Modul" it was the module page's last third):
 * the handbook's facts (`facts`: "6 ECTS · 1. FS · Klausur 90 Min.", where it counts), then one card of rows: the status, which
 * opens the module's settings, the Kursseite and the literature, each opening in place under its row across the width (a week
 * plan's table keeps its columns), "Lesen je Kapitel" with what to read per chapter, and "In Alma öffnen" (review o4: as three
 * cards in a row they stood at three heights). An edit of the Kursseite is "Neu und geändert"'s on the module page, so its row
 * here doesn't repeat it. The semester's weeks are Heute's (Philip, 17.11.: not here as well).
 */
export function ModuleReference({ code, facts }: { code: ModuleCode; facts: ReactNode }) {
  const {
    study,
    timetable,
    documents,
    literature: allLiterature,
  } = useSnapshotSelector(
    (s) => ({ study: s.study, timetable: s.timetable, documents: s.documents, literature: s.literature }),
    shallowEqual,
  );
  const { stack } = useLayout();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const flip = (key: string) => {
    const next = new Set(open);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setOpen(next);
  };
  const pages = documents.coursePages.filter((page) => page.folderId === moduleFolderId(code));
  const literature = literatureOf(allLiterature, code);
  const status = stateOf(study.modules, code)?.status ?? "open";
  const alma = almaPage(timetable, code);
  const reading = useReading(literature && literature.reading.length ? literature : null);
  const works = literature?.works ?? [];
  const main = works.filter((work) => !work.further);
  const further = works.length - main.length;
  const folds: Fold[] = [
    ...(pages.length
      ? [{ key: "page", title: "Kursseite", meta: courseMeta(pages), body: <CoursePages pages={pages} /> }]
      : []),
    ...(literature && works.length
      ? [
          {
            key: "literature",
            title: "Literatur",
            meta: joinParts(
              ...main.map((work) => authorsOf(work.citation)),
              further ? count(further, "weiteres Werk", "weitere Werke") : null,
            ),
            body: <ModuleLiterature list={literature} />,
          },
        ]
      : []),
  ];
  // One card of rows; an open row's body stands under it across the width, and the rows after it go on in a card of their own.
  const parts: ReactNode[] = [];
  let rows: ReactElement[] = [
    <DenseRow
      key="status"
      inline
      title="Status"
      meta={MODULE_STATUS_LABEL[status]}
      end={{ kind: "chevron" }}
      onPress={() => router.push({ pathname: "/modulstatus", params: { code } })}
      accessibilityLabel={`Status ${MODULE_STATUS_LABEL[status]}, ändern`}
    />,
  ];
  for (const fold of folds) {
    const shown = open.has(fold.key);
    rows.push(
      <DenseRow
        key={fold.key}
        inline
        title={fold.title}
        meta={fold.meta}
        end={{ kind: "disclosure", open: shown }}
        onPress={() => flip(fold.key)}
        accessibilityLabel={`${fold.title}, ${shown ? "zuklappen" : "aufklappen"}`}
      />,
    );
    if (shown) {
      parts.push(
        <RowGroup key={`rows:${fold.key}`}>{rows}</RowGroup>,
        <View key={`body:${fold.key}`}>{fold.body}</View>,
      );
      rows = [];
    }
  }
  // What to read per chapter, after the works it reads in (module page redesign, 30.11.: beside the Lernplan it was a third of
  // the column and the literature's own list).
  rows.push(...reading.rows);
  if (alma)
    rows.push(
      <DenseRow
        key="alma"
        inline
        title="In Alma öffnen"
        meta="Termine, Gruppen, Belegung"
        end={{ kind: "safari" }}
        onPress={() => void Linking.openURL(alma)}
      />,
    );
  if (rows.length) parts.push(<RowGroup key="rows:end">{rows}</RowGroup>);
  return (
    <View style={{ gap: stack }}>
      {facts}
      {parts}
      {reading.source}
    </View>
  );
}
