import {
  addDays,
  chooseShare,
  MAX_DAILY_MINUTES,
  mondayOf,
  semesterOfDate,
  targetAsGrade,
} from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import {
  joinParts,
  MenuRow,
  minutes,
  Row,
  RowGroup,
  Segmented,
  Sheet,
  shortDate,
  SPACE,
  SwitchRow,
  Txt,
  weekdayLong,
} from "../../ui";
import { useNow } from "../model/useNow";
import { planStart } from "./planSetupModel";

const SHARES = ["60", "70", "80"] as const;
const MINUTE_CHOICES = Array.from({ length: 360 / 15 + 1 }, (_, i) => i * 15).filter((m) => m <= MAX_DAILY_MINUTES);
/** Quarter hours, plus a stored value between them. */
const choicesWith = (value: number) =>
  MINUTE_CHOICES.includes(value) ? MINUTE_CHOICES : [...MINUTE_CHOICES, value].sort((x, y) => x - y);

/** The Lernplan's settings, for all modules: when everything should be understood, pre-learning, study time, plan start. */
export function PlanSettingsSheet({
  visible,
  onClose,
  onUpdate,
  setup,
}: {
  visible: boolean;
  onClose: () => void;
  /** Asks "Wo stehst du jetzt?" again; absent while the page asks already. */
  onUpdate?: () => void;
  /**
   * While the page asks "Wo stehst du?": its study time, which nothing keeps before the student is done there, and whether it is
   * the first answer this semester. That answer sets when the plan begins, so the choice isn't offered: made here it would count as
   * the answer, and the page would go with everything the student entered.
   */
  setup?: { first: boolean; minutes: readonly number[]; onMinutes: (minutes: readonly number[]) => void };
}) {
  const { plan, study } = useSnapshotSelector((s) => ({ plan: s.plan, study: s.study }), shallowEqual);
  const actions = useActions();
  const { today, ms } = useNow();
  const { settings } = plan;
  const daily = setup?.minutes ?? settings.minutes;
  const setDaily = (next: readonly number[]) =>
    setup ? setup.onMinutes(next) : void actions.learning.setPlanSettings({ minutes: next });
  const share =
    settings.sharePercent ??
    Math.round(chooseShare(null, targetAsGrade(study.catalog.grades, study.profile.targetGrade)).share * 100);
  const semester = semesterOfDate(today);
  const monday = mondayOf(today);
  const from = settings.start?.semester === semester ? settings.start.from : null;
  return (
    <Sheet visible={visible} title="Lernplan" onClose={onClose}>
      {onUpdate && plan.modules.length ? (
        <RowGroup>
          <Row
            title="Stand neu angeben"
            meta="Was du verstanden hast, für alle Module auf einmal"
            end={{ kind: "chevron" }}
            onPress={() => {
              onClose();
              onUpdate();
            }}
          />
        </RowGroup>
      ) : null}
      <RowGroup label="Alles verstanden nach">
        <View style={styles.share}>
          <Segmented
            options={SHARES.map((key) => ({ key, label: `${key} %` }))}
            value={String(share) as (typeof SHARES)[number]}
            onChange={(key) => void actions.learning.setPlanSettings({ sharePercent: Number(key) })}
          />
          <Txt variant="meta" tone="muted">
            {joinParts(
              "der Zeit bis zur Prüfung",
              ...plan.modules.map((m) => `${m.moduleCode} bis ${shortDate(m.target, today)}`),
            )}
          </Txt>
        </View>
      </RowGroup>
      <RowGroup>
        <SwitchRow
          title="Vor der Vorlesung lernen"
          detail={settings.preLearn ? "Kapitel schon vor ihrer Vorlesung" : "Kapitel erst nach ihrer Vorlesung"}
          value={settings.preLearn}
          onChange={(preLearn) => void actions.learning.setPlanSettings({ preLearn })}
        />
        {setup?.first ? null : (
          <MenuRow
            title="Plan beginnt"
            value={from ? "week" : "start"}
            options={[
              { key: "start", label: "mit Semesterbeginn" },
              { key: "week", label: from && from !== monday ? `ab ${shortDate(from, today)}` : "ab dieser Woche" },
            ]}
            onChange={(key) =>
              void actions.learning.setPlanSettings({ start: planStart(key, settings.start, { semester, monday, ms }) })
            }
          />
        )}
      </RowGroup>
      <RowGroup label="Lernzeit">
        {daily.map((value, i) => (
          <MenuRow
            key={i}
            title={weekdayLong(addDays(monday, i))}
            value={String(value)}
            options={choicesWith(value).map((m) => ({ key: String(m), label: m ? minutes(m) : "keine" }))}
            onChange={(key) => setDaily(daily.map((m, j) => (j === i ? Number(key) : m)))}
          />
        ))}
      </RowGroup>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  share: { padding: SPACE.l, gap: SPACE.s },
});
