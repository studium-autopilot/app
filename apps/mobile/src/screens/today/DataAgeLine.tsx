import { useSnapshotSelector } from "../../state/store";
import { Txt } from "../../ui";
import { useNow } from "../model/useNow";
import { dataAge } from "./dataState";

/** At the top of Heute, under the exams still to register, how old everything below is (`dataAge`): one line for the tiles, the day and the week; none while fresh. */
export function DataAgeLine() {
  const connections = useSnapshotSelector((s) => s.connections);
  const { today, ms } = useNow();
  const age = dataAge(connections, ms, today);
  return age ? (
    <Txt variant="meta" tone={age.warn ? "warn" : "muted"} tabular>
      {age.text}
    </Txt>
  ) : null;
}
