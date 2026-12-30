import { MAX_DAILY_MINUTES, type ListSuggestion, type ModuleCode } from "@studium-autopilot/core";
import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { Button, Card, SPACE, StepButton, Txt, useLayout, useToast } from "../../ui";
import { moduleShort } from "../model/modules";
import { useNow } from "../model/useNow";
import { AssistantChangesLine } from "./AssistantChangesLine";
import { linkedAssistants } from "./assistantHandoff";
import { ModuleStand } from "./ModuleStand";
import { PlanHeadline } from "./PlanHeadline";
import { PlanSetupAssistant } from "./PlanSetupAssistant";
import {
  answerOf,
  atLecture,
  setupModules,
  setupPace,
  standsSetBy,
  stepWeek,
  stillProposing,
  weekTimeText,
  type Stands,
} from "./planSetupModel";

/**
 * "Wo stehst du?": the Lernplan before it knows the student, once per semester, in place of a page that called everything overdue
 * (Philip, 29.12.: a new student is overwhelmed and doesn't use it). One bar per module, which the student fills up to the last
 * chapter they understood: the bars the page shows from then on. Untouched, every bar says "nothing yet", so one tap on the button
 * is enough. Under them the hours a week that leaves, moving with every bar, against the study time. An assistant can do the same in a
 * conversation (`PlanSetupAssistant`): first where one is linked, last where not. `again`: the same page later, for a student whose
 * plan no longer knows where they stand; it asks only about modules with a plan.
 */
export function PlanSetup({
  again = false,
  minutes,
  onMinutes,
  onClose,
  onDays,
}: {
  again?: boolean;
  /** The study time as changed here or day by day in the settings, kept only with the answer; null: as stored. */
  minutes: readonly number[] | null;
  onMinutes: (minutes: readonly number[]) => void;
  onClose?: () => void;
  onDays: () => void;
}) {
  const { plan, study, connector } = useSnapshotSelector(
    (s) => ({ plan: s.plan, study: s.study, connector: s.connector }),
    shallowEqual,
  );
  const actions = useActions();
  const toast = useToast();
  const { today } = useNow();
  const { wide, gap, stack } = useLayout();
  const without = again ? NONE : plan.without;
  const found = useSuggestions(without.map((m) => m.moduleCode));
  const { stands, setStands, guessed, setGuessed } = useStands();
  const [leftOut, setLeftOut] = useState<readonly ModuleCode[]>([]);
  const [busy, setBusy] = useState(false);
  const all = useMemo(
    () => setupModules(again ? { ...plan, without: [] } : plan, found, study.calendar, today),
    [again, plan, found, study.calendar, today],
  );
  const modules = all.filter((m) => !leftOut.includes(m.moduleCode));
  const week = minutes ?? plan.settings.minutes;
  const pace = setupPace(modules, stands, study, { ...plan.settings, minutes: week }, today);
  const time = weekTimeText(week);

  const move = (code: ModuleCode, stand: number) => {
    setStands((held) => new Map(held).set(code, stand));
    setGuessed((held) => held.filter((c) => c !== code));
  };
  const keepUp = () => {
    void Haptics.selectionAsync();
    setStands(atLecture(modules));
    setGuessed(modules.filter((m) => m.lecture.estimated).map((m) => m.moduleCode));
  };
  const leave = (code: ModuleCode) => {
    setLeftOut((held) => [...held, code]);
    toast({
      text: `${moduleShort(study.catalog, code)} bleibt ohne Lernplan.`,
      action: { label: "Rückgängig", onPress: () => setLeftOut((held) => held.filter((c) => c !== code)) },
    });
  };
  const finish = async () => {
    setBusy(true);
    try {
      const before = await actions.learning.setUpPlan({
        modules: answerOf(modules, stands),
        ...(minutes ? { minutes } : {}),
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast({
        text: again ? "Lernplan angepasst." : "Dein Lernplan steht.",
        action: { label: "Rückgängig", onPress: () => void actions.learning.undoPlanSetup(before) },
      });
      onClose?.();
    } finally {
      setBusy(false);
    }
  };

  const bars = (
    <Card>
      <View style={styles.modules}>
        {modules.map((module) => (
          <ModuleStand
            key={module.moduleCode}
            module={module}
            stands={stands}
            guessed={guessed.includes(module.moduleCode)}
            onMove={(stand) => move(module.moduleCode, stand)}
            onLeave={() => leave(module.moduleCode)}
          />
        ))}
      </View>
    </Card>
  );
  const studyTime = (
    <Card label="Lernzeit">
      <View style={styles.time}>
        <View style={styles.grow}>
          <Txt variant="rowTitle">{time.value}</Txt>
          <Txt variant="meta" tone="muted">
            {time.meta}
          </Txt>
        </View>
        {([-1, 1] as const).map((direction) => (
          <StepButton
            key={direction}
            icon={direction > 0 ? "plus" : "minus"}
            label={direction > 0 ? "Mehr Lernzeit" : "Weniger Lernzeit"}
            disabled={stepWeek(week, direction, MAX_DAILY_MINUTES).every((m, i) => m === week[i])}
            onPress={() => onMinutes(stepWeek(week, direction, MAX_DAILY_MINUTES))}
          />
        ))}
      </View>
      <Button label="Tage einzeln einstellen" variant="quiet" small flush="leading" onPress={onDays} />
    </Card>
  );
  const result = (
    <View style={styles.result}>
      <PlanHeadline state={{ headline: pace.headline, lead: pace.text }} />
      <View style={styles.buttons}>
        <Button
          label={again ? "Plan anpassen" : "Lernplan erstellen"}
          variant="main"
          busy={busy || stillProposing(without, found)}
          onPress={() => void finish()}
        />
        {again ? <Button label="Abbrechen" variant="quiet" onPress={() => onClose?.()} /> : null}
      </View>
    </View>
  );
  const linked = connector.linked && linkedAssistants(connector.connections).length > 0;
  const assistant = <PlanSetupAssistant without={without.map((m) => m.moduleCode)} />;
  const intro = (
    <View style={styles.result}>
      <PlanHeadline
        state={{
          headline: again ? "Wo stehst du jetzt?" : "Wo stehst du gerade?",
          lead: `Zieh ${modules.length === 1 ? "die Leiste" : "jede Leiste"} bis zum letzten Kapitel, das du verstanden hast. Den Rest verteilt der Plan bis zu deinen Prüfungen.`,
        }}
      />
      {modules.some((m) => m.lecture.count) ? (
        // Above the bars: for a student who keeps up it is the whole answer.
        <View style={styles.buttons}>
          <Button label="Ich bin auf dem Stand der Vorlesung" onPress={keepUp} />
        </View>
      ) : null}
    </View>
  );
  if (wide)
    return (
      <>
        {intro}
        <AssistantChangesLine inset />
        <View style={[styles.columns, { gap }]}>
          <View style={styles.main}>{bars}</View>
          <View style={[styles.side, { gap: stack }]}>
            {linked ? assistant : null}
            {studyTime}
            {result}
            {linked ? null : assistant}
          </View>
        </View>
      </>
    );
  return (
    <>
      {intro}
      <AssistantChangesLine inset />
      {linked ? assistant : null}
      {bars}
      {studyTime}
      {result}
      {linked ? null : assistant}
    </>
  );
}

const NONE: readonly { moduleCode: ModuleCode }[] = [];

/**
 * The chapters the device can propose per module without a list, read when the modules or their documents change. A module it was
 * asked about is in the map, also with nothing to propose (`stillProposing`). While a first refresh brings one document after the
 * other, each reading still counts unless a later one was faster: waiting for the last would keep the page waiting as long.
 */
function useSuggestions(codes: readonly ModuleCode[]): ReadonlyMap<ModuleCode, readonly ListSuggestion[]> {
  const documents = useSnapshotSelector((s) => s.documents);
  const actions = useActions();
  const [found, setFound] = useState<ReadonlyMap<ModuleCode, readonly ListSuggestion[]>>(new Map());
  const key = codes.join("\n");
  const reading = useRef({ begun: 0, shown: 0 });
  useEffect(() => {
    const mine = ++reading.current.begun;
    const suggest = (code: ModuleCode) => actions.learning.chapterSuggestions(code).catch(() => []);
    const asked = key.split("\n").filter(Boolean);
    void Promise.all(asked.map(async (code) => [code, await suggest(code)] as const)).then((pairs) => {
      if (mine < reading.current.shown) return;
      reading.current.shown = mine;
      setFound(new Map(pairs));
    });
  }, [actions, key, documents]);
  return found;
}

/**
 * The student's bars. What an assistant ticks in a module after the student moved its bar shows: the bar goes back to what is
 * stored, or the page would hide the answer the student is just giving in the chat.
 */
function useStands() {
  const changes = useSnapshotSelector((s) => s.assistantChanges);
  const [stands, setStands] = useState<Stands>(new Map());
  /** The bars "Stand der Vorlesung" set by an estimate, until the student moves them. */
  const [guessed, setGuessed] = useState<readonly ModuleCode[]>([]);
  const [seen, setSeen] = useState<readonly string[]>(() => changes.map((c) => c.id));
  const fresh = changes.filter((c) => !seen.includes(c.id));
  if (fresh.length) {
    setSeen(changes.map((c) => c.id));
    const stored = standsSetBy(fresh);
    setStands(new Map([...stands].filter(([code]) => !stored.has(code))));
    setGuessed(guessed.filter((code) => !stored.has(code)));
  }
  return { stands, setStands, guessed, setGuessed };
}

const styles = StyleSheet.create({
  modules: { gap: SPACE.l },
  time: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
  result: { gap: SPACE.m },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s },
  grow: { flex: 1, minWidth: 0 },
  columns: { flexDirection: "row", alignItems: "flex-start" },
  main: { flex: 7, minWidth: 0 },
  side: { flex: 5, minWidth: 0 },
});
