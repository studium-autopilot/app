import { type IsoDate, type ProgrammeCatalog, type Registration } from "@studium-autopilot/core";
import { ALMA_ORIGIN, ALMA_PATHS } from "@studium-autopilot/uni";
import { router } from "expo-router";
import { Linking, StyleSheet, View } from "react-native";
import { Button } from "../../ui/Button";
import { DenseRow, type RowState } from "../../ui/DenseRow";
import { dayMonth, distance, joinParts, keepParts, partRuns, shortDate } from "../../ui/format";
import { endsSoon } from "../../ui/labels";
import { RowGroup } from "../../ui/RowGroup";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { eventHref } from "../model/events";
import { moduleLabel, moduleShort, useModuleColour } from "../model/modules";
import type { ChecklistItem, RegistrationChecklist } from "./registrationChecklist";
import { useAlmaSwitch } from "./useAlmaSwitch";
import { windowText } from "./windowText";

/** Alma's start page: the app links no deeper (no documented deep link; research 05.12. § 5). */
const ALMA_START = ALMA_ORIGIN + ALMA_PATHS.start;
/** Alma's "Belegungen": the exams the student is registered for. */
const ALMA_ENROLMENTS = ALMA_ORIGIN + ALMA_PATHS.enrollments;
/** Where registering is in Alma's menu today (ZDV's Alma FAQ 10; the FAQs' "Prüfungsverwaltung" item is gone). */
const ALMA_PATH = "Mein Studium › Studienplaner (mit Modulplan) › Modul › Anmelden";
/** The Spezialisierung (BWL, VWL, ohne) exists in B.Sc. Economics and Business Administration only. */
const ECOBA = "ecoba-po2023";

/**
 * The season card's registration part while a window is coming up or open (Philip, 05.12.: "Anmeldungen für Prüfungen prominently
 * on the Prüfungen screen"): the window and how much of it is left, how many of the sitting's modules are registered, a row per
 * module with one tap to say so (the exam page's switch) or, where Alma's page "Belegungen" lists it, "laut Alma", how to
 * register, and Alma.
 */
export function RegistrationBlock({ checklist, catalog, today }: { checklist: RegistrationChecklist; catalog: ProgrammeCatalog; today: IsoDate }) {
  const { colors } = useTheme();
  const { pad, regular } = useLayout();
  const { window, items, entry } = checklist;
  const { span, state } = windowText(window, today);
  const done = items.filter((item) => item.on).length;
  const sitting = entry.period.sitting === "resit" ? "Nachholtermin" : "Haupttermin";
  const open = window.phase === "open";
  const soon = open && window.until !== undefined && endsSoon(window.until, today);
  const [track, trackBasis] = partRuns(["Unter einer Spezialisierung anmelden (BWL, VWL oder ohne), später per Mail ans Prüfungsamt umbuchbar", "laut Infoveranstaltung EcoBA"]);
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
          <ChecklistRow key={item.code} item={item} catalog={catalog} today={today} open={open} soon={soon} />
        ))}
      </RowGroup>
      <View style={[styles.howTo, { paddingHorizontal: pad, paddingBottom: pad }]}>
        <Txt variant="meta" tone="text">{`In Alma: ${ALMA_PATH}`}</Txt>
        <Txt variant="meta" tone="muted">
          Keine automatische Anmeldung: jede Prüfung einzeln. Seminare, Blockkurse und Kolloquien können eigene Fristen haben.
        </Txt>
        {/* The department's slides say it, no ordinance (research 05.12. § 1e): named as such, and for EcoBA only. */}
        {catalog.id === ECOBA ? (
          <Txt variant="meta" tone="muted">
            {track}
            {trackBasis}
          </Txt>
        ) : null}
        {open ? (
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
        ) : null}
      </View>
    </View>
  );
}

/**
 * One module: still to register while the window is open (registered, its check says so, filled, and the head counts it; a word
 * as well left "angemeldet ·" wider than a phone's column at large text sizes); its exam's day or "Termin folgt"; the tap to say it.
 * Where Alma's page lists the registration, "laut Alma" (with the day of the read when it isn't today's) and a check the tap
 * can't undo: what Alma says isn't the student's switch. Another status Alma gives stands in Alma's word.
 */
function ChecklistRow({ item, catalog, today, open, soon }: { item: ChecklistItem; catalog: ProgrammeCatalog; today: IsoDate; open: boolean; soon: boolean }) {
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
  const meta = joinParts(exam ? joinParts(shortDate(exam.date, today), distance(exam.date, today)) : "Termin folgt", own?.meta);
  return (
    <DenseRow
      title={moduleShort(catalog, code)}
      block={{ code, color: colourOf(code) }}
      states={states}
      meta={meta}
      end={
        read
          ? { kind: "check", checked: true, label: `${code} laut Alma angemeldet` }
          : { kind: "check", checked: item.on, onToggle: () => toggle(code, item.sitting, !item.on, item.mainExamAhead), label: `${code} in Alma angemeldet` }
      }
      onPress={() => router.push(exam ? eventHref(exam.event.id) : { pathname: "/studium/[code]", params: { code } })}
      accessibilityLabel={joinParts(moduleLabel(catalog, code), item.on ? "angemeldet" : null, ...states.map((s) => s.label), meta)}
    />
  );
}

/** An exam's own window (a chair's): "Anmeldung bis Mi 09.12.", in amber in its last week; once it closed, "Anmeldung vorbei". */
function windowState(phase: Registration["phase"], until: IsoDate | undefined, today: IsoDate): { state: RowState[]; meta: string | null } {
  if (phase === "closed") return { state: [{ label: "Anmeldung vorbei", tone: "warn" }], meta: null };
  const meta = until ? `Anmeldung bis ${shortDate(until, today)}` : null;
  if (phase === "upcoming") return { state: [], meta };
  return { state: [{ label: "noch anmelden", tone: until !== undefined && endsSoon(until, today) ? "warn" : "neutral" }], meta };
}

const styles = StyleSheet.create({
  block: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: SPACE.m, gap: SPACE.s },
  head: { gap: SPACE.xs },
  titleLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", columnGap: SPACE.m },
  shrink: { flexShrink: 1 },
  howTo: { gap: SPACE.xs },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s, marginTop: SPACE.xs },
  buttonsWide: { gap: SPACE.m },
});
