import { mondayOf, type ModuleCode } from "@studium-autopilot/core";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { PAST_EXAMS_FOR_TIME, type PlanModule } from "../../services/planView";
import { useActions, useSnapshotSelector } from "../../state/store";

import { useNow } from "../model/useNow";

import {
  Button,
  Card,
  cardKinds,
  cardsForToday,
  count,
  DenseRow,
  Footnote,
  joinParts,
  keepParts,
  MenuRow,
  RowGroup,
  shortDate,
  SPACE,
  Txt,
  useLayout,
  useTheme,
  useToast,
} from "../../ui";
import { chooseFrom } from "./deckMenus";
import { ChapterStrip } from "./ChapterStrip";
import { PlanChart } from "./PlanChart";
import { PlanHeadline } from "./PlanHeadline";
import { chapterCounts, overdueModules, standing, understoodOf } from "./planChartModel";
import { planWeeks } from "./planWeeksModel";
import { WeekTimeMenu } from "./WeekTimeMenu";

/**
 * One module's plan: its state on the page as Lernplan's headline (the state in chapters, the chapters as a strip, the target
 * and the exam) and the module alone on "Stunden je Woche", whose picked week has the menu for less time; then the weeks up to
 * the exam with the chapters due in each (past weeks fixed; those with everything understood folded) as compact rows. Each
 * chapter has a check and opens its sheet. Last, how the plan times the chapters and where they come from. One column on the
 * iPad too, each chapter's time beside its check. ⋯ on the title's line: Kapitel bearbeiten (the own list, No. 16), the switch between the own and the
 * central list, Eigene Liste löschen; when a central list came after the own one, a card offers the switch once.
 */

function useSwitch() {
  const actions = useActions();
  const toast = useToast();
  return async (module: PlanModule, active: boolean) => {
    const lost = await actions.learning.updateChapterList(
      { moduleCode: module.moduleCode, semester: module.semester },
      { active },
    );
    toast({
      text: lost
        ? `${count(lost, "Haken", "Haken")} ohne Kapitel.`
        : active
          ? "Deine Kapitelliste gilt wieder."
          : "Die zentrale Kapitelliste gilt.",
    });
  };
}

export function useListMenu() {
  const actions = useActions();
  const toast = useToast();
  const switchTo = useSwitch();
  return (module: PlanModule) => {
    const id = { moduleCode: module.moduleCode, semester: module.semester };
    const remove = async () => {
      const before = await actions.learning.deleteChapterList(id);
      toast({
        text: "Eigene Kapitelliste gelöscht.",
        action: { label: "Rückgängig", onPress: () => void actions.learning.restoreChapterList(id, before) },
      });
    };
    chooseFrom(undefined, [
      {
        label: "Kapitel bearbeiten",
        onPress: () => router.push({ pathname: "/kapitel", params: { code: module.moduleCode } }),
      },
      ...(module.own && module.central
        ? [{ label: "Zur zentralen Liste wechseln", onPress: () => void switchTo(module, false) }]
        : []),
      ...(module.ownStored ? [{ label: "Zurück zu meiner Liste", onPress: () => void switchTo(module, true) }] : []),
      ...(module.own ? [{ label: "Eigene Liste löschen", destructive: true, onPress: () => void remove() }] : []),
    ]);
  };
}

/** Once, when the central data brings a list for a module the student made their own list for. */
export function SwitchCard({ module }: { module: PlanModule }) {
  const actions = useActions();
  const switchTo = useSwitch();
  return (
    <Card label="Zentrale Kapitelliste">
      <Txt>{`Für ${module.moduleCode} gibt es jetzt eine zentrale Kapitelliste.`}</Txt>
      <View style={styles.buttons}>
        <Button label="Wechseln" variant="recommended" onPress={() => void switchTo(module, false)} />
        <Button
          label="Bei meiner bleiben"
          onPress={() =>
            void actions.learning.updateChapterList(
              { moduleCode: module.moduleCode, semester: module.semester },
              { kept: true },
            )
          }
        />
      </View>
    </Card>
  );
}

/**
 * Where the module stands, as a row of Lernplan's says it, larger and on the page as Lernplan's headline (`PlanHeadline`): the
 * state in chapters ("3 Kapitel überfällig") with the way back, how many chapters are understood, the chapters as a strip, when
 * all should be understood and the exam; then the module alone on "Stunden je Woche".
 */
export function Overview({ module }: { module: PlanModule }) {
  const { today } = useNow();
  const state = module.chart ? standing([module], module.chart, today) : null;
  const counts = chapterCounts(module.chapters);
  return (
    <>
      <View style={styles.head}>
        {state ? <PlanHeadline state={state} /> : null}
        {/* The overdue count is the headline's; this line says what is understood. */}
        <Txt variant="meta" tone="muted">
          {understoodOf(counts)}
        </Txt>
        <ChapterStrip chapters={module.chapters} />
        <Txt variant="meta" tone="muted">
          {keepParts(
            joinParts(
              `Alles verstanden bis ${shortDate(module.target, today)}`,
              `Prüfung ${module.examEstimated ? "ca. " : ""}${shortDate(module.exam, today)}`,
            ),
          )}
        </Txt>
      </View>
      {module.chart && planWeeks(module.chart, overdueModules([module]), today) ? (
        <Card label="Stunden je Woche">
          <PlanChart
            chart={module.chart}
            modules={[module]}
            weekAction={(monday) => <WeekTimeMenu monday={monday} />}
          />
        </Card>
      ) : null}
    </>
  );
}

/** The module's cards for today, a link as on its module page (the plugin's module plan listed them under "Üben"). */
export function ModuleCards({ code }: { code: ModuleCode }) {
  const learning = useSnapshotSelector((s) => s.learning);
  const { categories } = useTheme();
  const deck = learning.decks.find((d) => d.deck.moduleCode === code && !d.deck.paused);
  if (!deck) return null;
  const due = deck.dueCount + deck.learningCount + deck.newCount;
  return (
    <RowGroup>
      <DenseRow
        title="Karteikarten"
        block={{ symbol: "rectangle.stack", color: categories.learning }}
        states={due ? [{ label: cardsForToday(due), tone: "accent" }] : undefined}
        meta={
          due
            ? cardKinds({ new: deck.newCount, learning: deck.learningCount, review: deck.dueCount })
            : count(deck.cardCount, "Karte", "Karten")
        }
        end={{ kind: "chevron" }}
        onPress={() => router.push({ pathname: "/karteikarten/[deckId]", params: { deckId: deck.deck.id } })}
      />
    </RowGroup>
  );
}

/**
 * How the plan times its chapters, and where they come from: after the weeks, since it is set once a semester and read rarely.
 * An own list has its plan start here ("ab Mo 09.11." from the week it was made, or with the lectures).
 */
export function PlanSource({ module }: { module: PlanModule }) {
  const plans = useSnapshotSelector((s) => s.plan);
  const actions = useActions();
  const { stack } = useLayout();
  const { today } = useNow();
  const { settings } = plans;
  const timeByPastExams = (on: boolean) =>
    void actions.learning.setPlanSettings({
      timeByPastExams: on
        ? [...settings.timeByPastExams, module.moduleCode]
        : settings.timeByPastExams.filter((c) => c !== module.moduleCode),
    });
  const menu = (module.pastExams ?? 0) >= PAST_EXAMS_FOR_TIME;
  const source = module.own
    ? `Eigene Kapitelliste${module.source ? ` ${module.source}` : ""}`
    : module.source
      ? `Kapitel laut ${module.source}`
      : null;
  if (!menu && !source && !module.provisional) return null;
  return (
    <View style={{ gap: stack }}>
      {module.own ? (
        <RowGroup>
          <MenuRow
            title="Plan beginnt"
            value={module.since ? "since" : "lectures"}
            options={[
              { key: "since", label: module.since ? `ab ${shortDate(module.since, today)}` : "ab dieser Woche" },
              { key: "lectures", label: "mit den Vorlesungen" },
            ]}
            onChange={(key) =>
              void actions.learning.updateChapterList(
                { moduleCode: module.moduleCode, semester: module.semester },
                { since: key === "since" ? (module.since ?? mondayOf(today)) : null },
              )
            }
          />
        </RowGroup>
      ) : null}
      {menu ? (
        <RowGroup>
          <MenuRow
            title="Zeit je Kapitel"
            value={module.timeByPastExams ? "exams" : "pages"}
            options={[
              { key: "pages", label: "nach Seiten" },
              { key: "exams", label: `nach ${count(module.pastExams!, "Altklausur", "Altklausuren")}` },
            ]}
            onChange={(key) => timeByPastExams(key === "exams")}
          />
        </RowGroup>
      ) : null}
      {source || module.provisional ? (
        // Where the chapters come from: a footnote, as under the literature.
        <Footnote>{joinParts(source, module.provisional ? "Liste teils geschätzt" : null)}</Footnote>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { gap: SPACE.xs },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s, marginTop: SPACE.s },
});
