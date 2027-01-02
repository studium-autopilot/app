import { useMemo } from "react";
import { Linking } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { Button, NoticeLine } from "../../ui";
import { elsewhereText, planElsewhere } from "../model/planElsewhere";

/** Where the student's timetable, exam dates or files are when the app can't have them (`planElsewhere`), with the portals a tap away. */
export function ElsewhereNote({ place, inset }: { place: "week" | "day" | "exams" | "documents"; inset?: boolean }) {
  const catalog = useSnapshotSelector((s) => s.study.catalog);
  const elsewhere = useMemo(() => planElsewhere(catalog), [catalog]);
  const text = elsewhereText(elsewhere, place);
  if (text === null) return null;
  const portals =
    place === "documents"
      ? [elsewhere.documents]
      : [place === "exams" ? undefined : elsewhere.timetable, place === "week" ? undefined : elsewhere.exams];
  return (
    <NoticeLine text={text} inset={inset}>
      {portals.map((portal) =>
        portal ? (
          <Button
            key={portal.id}
            label={portal.name}
            icon="safari"
            variant="quiet"
            small
            onPress={() => void Linking.openURL(portal.url)}
          />
        ) : null,
      )}
    </NoticeLine>
  );
}
