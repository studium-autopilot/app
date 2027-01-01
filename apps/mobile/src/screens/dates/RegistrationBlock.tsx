import { catalogModule, type IsoDate, type ProgrammeCatalog, type Registration } from "@studium-autopilot/core";
import { router } from "expo-router";
import { Linking, StyleSheet, View } from "react-native";
import {
  assessment,
  Button,
  dayMonth,
  DenseRow,
  distance,
  endsSoon,
  joinParts,
  keepParts,
  RowGroup,
  type RowState,
  shortDate,
  SPACE,
  Txt,
  useLayout,
  useTheme,
} from "../../ui";
import { moduleLabel, moduleShort, useModuleColour } from "../model/modules";
import { ALMA_ENROLMENTS, ALMA_START } from "./almaLinks";
import { itemWindow, type ChecklistItem, type RegistrationChecklist } from "./registrationChecklist";
import { useAlmaSwitch } from "./useAlmaSwitch";
import { windowText } from "./windowText";

/**
 * The season card's registration part while a window is coming up or open (Philip, 05.12.: "Anmeldungen für Prüfungen prominently
 * on the Prüfungen screen"): the window and how much of it is left, how many of the sitting's modules are registered, a row per
 * module with one tap to say so or, where Alma's page "Belegungen" lists it, "laut Alma", and Alma. No paragraphs on how to
 * register (Philip, 13.12.: no instructions on screens) but one sentence over the circles, which looked like a registration
 * themselves (Philip, 23.12.); the button's VoiceOver name says where in Alma. Where every exam has a window of its own, the rows
 * say when, not the head.
 */
export function RegistrationBlock({
  checklist,
  catalog,
  today,
  onOpenExam,
}: {
  checklist: RegistrationChecklist;
  catalog: ProgrammeCatalog;
  today: IsoDate;
  /** Opens an exam's row on the page (`useExamFocus`). */
  onOpenExam: (eventId: string) => void;
}) {
  const { colors } = useTheme();
  const { pad, regular } = useLayout();
  const { window, items, entry } = checklist;
  const { span, state } = windowText(window, today);
  const done = items.filter((item) => item.on).length;
  const sitting = entry.period.sitting === "resit" ? "Nachholtermin" : "Haupttermin";
  const soon = window.phase === "open" && window.until !== undefined && endsSoon(window.until, today);
  const general = items.some((item) => !item.ownWindow);
  const open = items.some((item) => itemWindow(item, checklist).phase === "open");
  const toTick = items.some((item) => !read(item.alma) && itemWindow(item, checklist).phase !== "upcoming");
  return (
    <View style={[styles.block, { borderTopColor: colors.border }]}>
      <View style={[styles.head, { paddingHorizontal: pad }]}>
        <View style={styles.titleLine}>
          <Txt variant="rowTitle" style={styles.shrink}>
            {general ? `Anmeldung ${sitting}` : "Anmeldung"}
          </Txt>
          <Txt variant="meta" tone={done === items.length ? "good" : "muted"} tabular>
            {`${done} von ${items.length} angemeldet`}
          </Txt>
        </View>
        {general ? (
          <Txt variant="meta" tone={soon ? "warn" : "text"} tabular>
            {keepParts(joinParts(span, state))}
          </Txt>
        ) : null}
        {toTick ? (
          <Txt variant="meta" tone="muted">
            Erst in Alma anmelden, dann hier abhaken.
          </Txt>
        ) : null}
      </View>
      <RowGroup bare>
        {items.map((item) => (
          <ChecklistRow
            key={item.code}
            item={item}
            catalog={catalog}
            today={today}
            open={window.phase === "open"}
            soon={soon}
            tickable={maySay(item, checklist)}
            onOpenExam={onOpenExam}
          />
        ))}
      </RowGroup>
      {/* While the window is open, Alma; else the card ends with its rows. */}
      {open ? (
        <View style={{ paddingHorizontal: pad, paddingBottom: pad }}>
          <View style={[styles.buttons, regular ? styles.buttonsWide : null]}>
            <Button
              label="In Alma anmelden"
              icon="safari"
              variant="recommended"
              small
              accessibilityLabel="In Alma anmelden: öffnet Alma, dort Mein Studium, Studienplaner mit Modulplan, Modul, Anmelden"
              onPress={() => void Linking.openURL(ALMA_START)}
            />
            <Button
              label="In Alma prüfen"
              icon="safari"
              small
              accessibilityLabel="In Alma prüfen: öffnet Alma, Belegungen"
              onPress={() => void Linking.openURL(ALMA_ENROLMENTS)}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Alma's page lists the exam: registered or in another status, which the student's tick doesn't change. */
const read = (alma: ChecklistItem["alma"]) => alma?.kind === "registered" || alma?.kind === "status";

/** Nobody is registered before the window opens, so there is no circle to say it then; one ticked before can be taken back. */
const maySay = (item: ChecklistItem, checklist: RegistrationChecklist) =>
  item.on || itemWindow(item, checklist).phase !== "upcoming";

/**
 * One module: still to register while the window is open, or "von dir eingetragen" once the student said so; its exam's day or
 * "Termin folgt", or the form of assessment of a module without one; the tap to say it. Where Alma's page lists the registration, "laut Alma" (with the day of the read when it isn't today's) and a check the tap
 * can't undo: what Alma says isn't the student's switch. Another status Alma gives stands in Alma's word.
 */
function ChecklistRow({
  item,
  catalog,
  today,
  open,
  soon,
  tickable,
  onOpenExam,
}: {
  item: ChecklistItem;
  catalog: ProgrammeCatalog;
  today: IsoDate;
  open: boolean;
  soon: boolean;
  /** The student may say they registered (`maySay`). */
  tickable: boolean;
  onOpenExam: (eventId: string) => void;
}) {
  const colourOf = useModuleColour();
  const toggle = useAlmaSwitch();
  const { code, exam, ownWindow, alma } = item;
  const own = ownWindow ? windowState(ownWindow.phase, ownWindow.until, today) : null;
  const states: RowState[] =
    alma?.kind === "registered"
      ? [{ label: alma.on === today ? "laut Alma" : `laut Alma, Stand ${dayMonth(alma.on)}`, tone: "good" }]
      : alma?.kind === "status"
        ? [{ label: alma.text, tone: "warn" }]
        : item.on
          ? [{ label: "von dir eingetragen", tone: "neutral" }]
          : own
            ? own.state
            : open
              ? [{ label: "noch anmelden", tone: soon ? "warn" : "neutral" }]
              : [];
  const meta = joinParts(
    exam
      ? joinParts(shortDate(exam.date, today), distance(exam.date, today))
      : item.dateToFollow
        ? "Termin folgt"
        : assessment(catalogModule(catalog, code)?.assessment ?? ""),
    own?.meta,
  );
  return (
    <DenseRow
      title={moduleShort(catalog, code)}
      block={{ code, color: colourOf(code) }}
      states={states}
      meta={meta}
      end={
        alma?.kind === "registered"
          ? { kind: "check", checked: true, label: `${code} laut Alma angemeldet` }
          : tickable && !read(alma)
            ? {
                kind: "check",
                checked: item.on,
                onToggle: () => toggle(code, item.sitting, !item.on, item.mainExamAhead),
                label: `${code} in Alma angemeldet`,
              }
            : undefined
      }
      onPress={() =>
        exam ? onOpenExam(exam.event.id) : router.push({ pathname: "/studium/[code]", params: { code } })
      }
      accessibilityLabel={joinParts(
        moduleLabel(catalog, code),
        item.on ? "angemeldet" : null,
        ...states.map((s) => s.label),
        meta,
      )}
    />
  );
}

/** An exam's own window (a chair's): "Anmeldung bis Mi 09.12.", in amber in its last week; once it closed, "Anmeldung vorbei". */
function windowState(
  phase: Registration["phase"],
  until: IsoDate | undefined,
  today: IsoDate,
): { state: RowState[]; meta: string | null } {
  if (phase === "closed") return { state: [{ label: "Anmeldung vorbei", tone: "warn" }], meta: null };
  const meta = until ? `Anmeldung bis ${shortDate(until, today)}` : null;
  if (phase === "upcoming") return { state: [], meta };
  return {
    state: [{ label: "noch anmelden", tone: until !== undefined && endsSoon(until, today) ? "warn" : "neutral" }],
    meta,
  };
}

const styles = StyleSheet.create({
  block: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: SPACE.m, gap: SPACE.s },
  head: { gap: SPACE.xs },
  titleLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    columnGap: SPACE.m,
  },
  shrink: { flexShrink: 1 },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s, marginTop: SPACE.xs },
  buttonsWide: { gap: SPACE.m },
});
