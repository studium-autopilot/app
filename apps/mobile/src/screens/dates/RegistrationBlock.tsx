import { type IsoDate, type ProgrammeCatalog, type Registration } from "@studium-autopilot/core";
import { ALMA_ORIGIN, ALMA_PATHS } from "@studium-autopilot/uni";
import { router } from "expo-router";
import { Linking, StyleSheet, View } from "react-native";
import {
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
import type { ChecklistItem, RegistrationChecklist } from "./registrationChecklist";
import { useAlmaSwitch } from "./useAlmaSwitch";
import { windowText } from "./windowText";

/** Alma's start page: the app links no deeper (no documented deep link; research 05.12. § 5). */
const ALMA_START = ALMA_ORIGIN + ALMA_PATHS.start;
/** Alma's "Belegungen": the exams the student is registered for. */
const ALMA_ENROLMENTS = ALMA_ORIGIN + ALMA_PATHS.enrollments;

/**
 * The season card's registration part while a window is coming up or open (Philip, 05.12.: "Anmeldungen für Prüfungen prominently
 * on the Prüfungen screen"): the window and how much of it is left, how many of the sitting's modules are registered, a row per
 * module with one tap to say so (the exam page's switch) or, where Alma's page "Belegungen" lists it, "laut Alma", and Alma. No
 * paragraphs on how to register (Philip, 13.12.: no instructions on screens); the button's VoiceOver name says where in Alma.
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
  const open = window.phase === "open";
  const soon = open && window.until !== undefined && endsSoon(window.until, today);
  return (
    <View style={[styles.block, { borderTopColor: colors.border }]}>
      <View style={[styles.head, { paddingHorizontal: pad }]}>
        <View style={styles.titleLine}>
          <Txt variant="rowTitle" style={styles.shrink}>{`Anmeldung ${sitting}`}</Txt>
          <Txt variant="meta" tone={done === items.length ? "good" : "muted"} tabular>
            {`${done} von ${items.length} angemeldet`}
          </Txt>
        </View>
        <Txt variant="meta" tone={soon ? "warn" : "text"} tabular>
          {keepParts(joinParts(span, state))}
        </Txt>
      </View>
      <RowGroup bare>
        {items.map((item) => (
          <ChecklistRow
            key={item.code}
            item={item}
            catalog={catalog}
            today={today}
            open={open}
            soon={soon}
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

/**
 * One module: still to register while the window is open (registered, its check says so, filled, and the head counts it; a word
 * as well left "angemeldet ·" wider than a phone's column at large text sizes); its exam's day or "Termin folgt"; the tap to say it.
 * Where Alma's page lists the registration, "laut Alma" (with the day of the read when it isn't today's) and a check the tap
 * can't undo: what Alma says isn't the student's switch. Another status Alma gives stands in Alma's word.
 */
function ChecklistRow({
  item,
  catalog,
  today,
  open,
  soon,
  onOpenExam,
}: {
  item: ChecklistItem;
  catalog: ProgrammeCatalog;
  today: IsoDate;
  open: boolean;
  soon: boolean;
  onOpenExam: (eventId: string) => void;
}) {
  const colourOf = useModuleColour();
  const toggle = useAlmaSwitch();
  const { code, exam, ownWindow, alma } = item;
  const own = ownWindow ? windowState(ownWindow.phase, ownWindow.until, today) : null;
  const read = alma?.kind === "registered";
  const states: RowState[] = read
    ? [{ label: alma.on === today ? "laut Alma" : `laut Alma, Stand ${dayMonth(alma.on)}`, tone: "good" }]
    : alma?.kind === "status" && !item.on
      ? [{ label: alma.text, tone: "warn" }]
      : item.on
        ? []
        : own
          ? own.state
          : open
            ? [{ label: "noch anmelden", tone: soon ? "warn" : "neutral" }]
            : [];
  const meta = joinParts(
    exam ? joinParts(shortDate(exam.date, today), distance(exam.date, today)) : "Termin folgt",
    own?.meta,
  );
  return (
    <DenseRow
      title={moduleShort(catalog, code)}
      block={{ code, color: colourOf(code) }}
      states={states}
      meta={meta}
      end={
        read
          ? { kind: "check", checked: true, label: `${code} laut Alma angemeldet` }
          : {
              kind: "check",
              checked: item.on,
              onToggle: () => toggle(code, item.sitting, !item.on, item.mainExamAhead),
              label: `${code} in Alma angemeldet`,
            }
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
