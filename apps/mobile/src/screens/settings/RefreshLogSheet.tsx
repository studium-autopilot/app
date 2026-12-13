import type { SFSymbol } from "expo-symbols";
import { Platform } from "react-native";
import type { FeedLog, RefreshKind, RefreshRun } from "../../state/connections";
import { useSnapshot } from "../../state/store";
import { count, instant, joinParts } from "../../ui/format";
import { refreshProblemText } from "../../ui/labels";
import { RowGroup } from "../../ui/RowGroup";
import { SheetScreen } from "../../ui/SheetScreen";
import { Txt } from "../../ui/Text";
import { useNow } from "../model/useNow";
import { emptyLogText, expiredWord } from "./refreshLogText";
import { SettingRow } from "./SettingRow";

const KIND_WORD: Readonly<Record<RefreshKind, string>> = { background: "Im Hintergrund", auto: "Beim Öffnen", user: "Von dir" };
const KIND_SYMBOL: Readonly<Record<RefreshKind, SFSymbol>> = { background: "moon", auto: "clock.arrow.circlepath", user: "hand.tap" };

/** The steps `runRefresh` guards, as the log names them. */
const STEP_WORD: Readonly<Record<string, string>> = {
  central: "zentralen Daten",
  feeds: "Kalendern",
  documents: "Unterlagen",
  notifications: "Mitteilungen",
};

/** Only what is unusual about the feeds: deadlines of a kind the reader doesn't know, entries left out, ICS warnings. */
function feedNotes(feeds: FeedLog | undefined): string[] {
  const notes: string[] = [];
  const { ilias, alma, enrollments, enrollmentOthers } = feeds ?? {};
  if (ilias?.unknownKind) notes.push(`${count(ilias.unknownKind, "ILIAS-Frist", "ILIAS-Fristen")} unbekannter Art`);
  if (alma?.allDaySkipped) notes.push(`${count(alma.allDaySkipped, "ganztägiger Alma-Termin", "ganztägige Alma-Termine")} ausgelassen`);
  const warnings = (ilias?.warnings ?? 0) + (alma?.warnings ?? 0);
  if (warnings) notes.push(count(warnings, "Kalenderwarnung", "Kalenderwarnungen"));
  if (enrollments === "unknown") notes.push("Belegungen in Alma nicht erkannt");
  if (enrollmentOthers) notes.push(`${count(enrollmentOthers, "Belegung", "Belegungen")} unbekannter Art in Alma`);
  return notes;
}

function detailOf(run: RefreshRun): string {
  const parts = [`${Math.max(1, Math.round(run.ms / 1000))} s`];
  if (run.downloads > 0) parts.push(`${count(run.downloads, "Unterlage", "Unterlagen")} geladen`);
  if (run.expired) parts.push(expiredWord(Platform.OS));
  parts.push(...feedNotes(run.feeds));
  // ILIAS listed objects of a type the app doesn't know yet.
  if (run.unknownItems) parts.push(count(run.unknownItems, "Eintrag einer unbekannten Art", "Einträge einer unbekannten Art"));
  if (run.failure) parts.push(`Fehler bei den ${STEP_WORD[run.failure.step] ?? run.failure.step} (${run.failure.error})`);
  else if (run.problem) parts.push(refreshProblemText(run.problem, run.closed ?? null).replace(/\.$/, ""));
  return joinParts(...parts);
}

/** The last 20 refreshes, newest first: when the background refresh really ran, and how it went. */
export function RefreshLogSheet() {
  const { connections } = useSnapshot();
  const { today } = useNow();
  const runs = connections.refreshRuns;
  const empty = emptyLogText(runs);
  return (
    <SheetScreen title="Aktualisierungen">
      {empty !== null ? (
        <Txt variant="meta" tone="muted">
          {empty}
        </Txt>
      ) : (
        <RowGroup label="Zuletzt">
          {runs.map((run, index) => {
            const trouble = run.expired || run.failure !== null || run.problem !== null;
            return (
              <SettingRow
                key={`${run.startedAt}:${index}`}
                symbol={KIND_SYMBOL[run.kind]}
                title={joinParts(KIND_WORD[run.kind], instant(run.startedAt, today))}
                detail={detailOf(run)}
                state={trouble ? "Problem" : "OK"}
                tone={trouble ? "warn" : "muted"}
              />
            );
          })}
        </RowGroup>
      )}
    </SheetScreen>
  );
}
