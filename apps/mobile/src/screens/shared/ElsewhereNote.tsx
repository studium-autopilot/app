import { useMemo } from "react";
import { Linking } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { Button, NoticeLine } from "../../ui";
import { elsewhereText, planElsewhere } from "../model/planElsewhere";

/** Where the student's timetable is when the app can't have it (`planElsewhere`), with that page a tap away. */
export function ElsewhereNote({ place, inset }: { place: "week" | "day"; inset?: boolean }) {
  const catalog = useSnapshotSelector((s) => s.study.catalog);
  const elsewhere = useMemo(() => planElsewhere(catalog), [catalog]);
  const text = elsewhereText(elsewhere, place);
  const { timetable } = elsewhere;
  if (text === null || !timetable) return null;
  return (
    <NoticeLine text={text} inset={inset}>
      <Button
        label={timetable.name}
        icon="safari"
        variant="quiet"
        small
        onPress={() => void Linking.openURL(timetable.url)}
      />
    </NoticeLine>
  );
}
