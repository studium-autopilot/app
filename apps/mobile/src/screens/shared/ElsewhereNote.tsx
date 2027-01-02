import { useMemo } from "react";
import { Linking } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { Button, NoticeLine } from "../../ui";
import { elsewhereText, partnerModuleText, planElsewhere } from "../model/planElsewhere";

/**
 * Where the student's timetable, exam dates or files are when the app can't have them (`planElsewhere`), with the portals a tap
 * away. `module`: on the page of one the partner university teaches.
 */
export function ElsewhereNote({
  place,
  inset,
}: {
  place: "week" | "day" | "exams" | "documents" | "module";
  inset?: boolean;
}) {
  const catalog = useSnapshotSelector((s) => s.study.catalog);
  const elsewhere = useMemo(() => planElsewhere(catalog), [catalog]);
  const { partner } = elsewhere;
  const text = place !== "module" ? elsewhereText(elsewhere, place) : partner ? partnerModuleText(partner) : null;
  if (text === null) return null;
  const portals =
    place === "documents"
      ? [partner?.documents]
      : [
          place === "exams" ? undefined : (elsewhere.timetable ?? partner?.timetable),
          place === "week" ? undefined : elsewhere.exams,
        ];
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
