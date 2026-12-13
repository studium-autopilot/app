import { mondayOf, type ModuleCode } from "@studium-autopilot/core";
import { router, useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { PAST_EXAMS_FOR_TIME, type PlanModule } from "../../services/planView";
import { useActions, useSnapshot } from "../../state/store";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { EmptyState } from "../../ui/EmptyState";
import { Footnote } from "../../ui/Footnote";
import { cardKinds, cardsForToday, count, joinParts, keepParts, shortDate } from "../../ui/format";
import { MenuRow } from "../../ui/MenuRow";
import { RowGroup } from "../../ui/RowGroup";
import { Screen } from "../../ui/Screen";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { useToast } from "../../ui/Toast";
import { moduleDetailTitle } from "../model/modules";
import { useNow } from "../model/useNow";
import { ChapterSheet, setChapter } from "./ChapterSheet";
import { chooseFrom } from "./deckMenus";
import { DenseRow } from "../../ui/DenseRow";
import { chapterMeta, planSections } from "./modulePlanModel";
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
export function ModulePlanScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { plan: plans } = useSnapshot();
  const [open, setOpen] = useState<string | null>(null);
  const listMenu = useListMenu();
  const module = plans.modules.find((p) => p.moduleCode === code);
  if (!module || !code) {
    return (
      <Screen head={{ title: code ? moduleDetailTitle("Lernplan", code) : "Lernplan", back: true }}>
        <EmptyState
          text="Für dieses Modul gibt es in diesem Semester keine Kapitelliste."
          action={code ? { label: "Lernplan anlegen", onPress: () => router.push({ pathname: "/kapitel", params: { code } }) } : undefined}
        />
      </Screen>
    );
  }
  return (
    <>
      <Screen head={{ title: moduleDetailTitle("Lernplan", code), back: true, actions: [{ icon: "ellipsis.circle", label: "Kapitelliste", onPress: () => listMenu(module) }] }}>
        {module.askSwitch ? <SwitchCard module={module} /> : null}
        <Overview module={module} />
        <Weeks module={module} onOpen={setOpen} />
        <ModuleCards code={module.moduleCode} />
        <PlanSource module={module} />
      </Screen>
      <ChapterSheet moduleCode={module.moduleCode} chapter={module.chapters.find((c) => c.key === open) ?? null} onClose={() => setOpen(null)} />
    </>
  );
}

/** Switches between the own and the central list; a tick that finds no chapter of its title is said. */
function useSwitch() {
  const actions = useActions();
  const toast = useToast();
  return async (module: PlanModule, active: boolean) => {
    const lost = await actions.updateChapterList({ moduleCode: module.moduleCode, semester: module.semester }, { active });
    toast({ text: lost ? `${count(lost, "Haken", "Haken")} ohne Kapitel.` : active ? "Deine Kapitelliste gilt wieder." : "Die zentrale Kapitelliste gilt." });
  };
}

function useListMenu() {
  const actions = useActions();
  const toast = useToast();
  const switchTo = useSwitch();
  return (module: PlanModule) => {
    const id = { moduleCode: module.moduleCode, semester: module.semester };
    const remove = async () => {
      const before = await actions.deleteChapterList(id);
      toast({ text: "Eigene Kapitelliste gelöscht.", action: { label: "Rückgängig", onPress: () => void actions.restoreChapterList(id, before) } });
    };
    chooseFrom(undefined, [
      { label: "Kapitel bearbeiten", onPress: () => router.push({ pathname: "/kapitel", params: { code: module.moduleCode } }) },
      ...(module.own && module.central ? [{ label: "Zur zentralen Liste wechseln", onPress: () => void switchTo(module, false) }] : []),
      ...(module.ownStored ? [{ label: "Zurück zu meiner Liste", onPress: () => void switchTo(module, true) }] : []),
      ...(module.own ? [{ label: "Eigene Liste löschen", destructive: true, onPress: () => void remove() }] : []),
    ]);
  };
}

/** Once, when the central data brings a list for a module the student made their own list for. */
function SwitchCard({ module }: { module: PlanModule }) {
  const actions = useActions();
  const switchTo = useSwitch();
  return (
    <Card label="Zentrale Kapitelliste">
      <Txt>{`Für ${module.moduleCode} gibt es jetzt eine zentrale Kapitelliste.`}</Txt>
      <View style={styles.buttons}>
        <Button label="Wechseln" variant="recommended" onPress={() => void switchTo(module, false)} />
        <Button
          label="Bei meiner bleiben"
          onPress={() => void actions.updateChapterList({ moduleCode: module.moduleCode, semester: module.semester }, { kept: true })}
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
function Overview({ module }: { module: PlanModule }) {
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
          {keepParts(joinParts(`Alles verstanden bis ${shortDate(module.target, today)}`, `Prüfung ${module.examEstimated ? "ca. " : ""}${shortDate(module.exam, today)}`))}
        </Txt>
      </View>
      {module.chart && planWeeks(module.chart, overdueModules([module]), today) ? (
        <Card label="Stunden je Woche">
          <PlanChart chart={module.chart} modules={[module]} weekAction={(monday) => <WeekTimeMenu monday={monday} />} />
        </Card>
      ) : null}
    </>
  );
}

/** The module's cards for today, a link as on its module page (the plugin's module plan listed them under "Üben"). */
function ModuleCards({ code }: { code: ModuleCode }) {
  const { learning } = useSnapshot();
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
        meta={due ? cardKinds({ new: deck.newCount, learning: deck.learningCount, review: deck.dueCount }) : count(deck.cardCount, "Karte", "Karten")}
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
function PlanSource({ module }: { module: PlanModule }) {
  const { plan: plans } = useSnapshot();
  const actions = useActions();
  const { stack } = useLayout();
  const { today } = useNow();
  const { settings } = plans;
  const timeByPastExams = (on: boolean) =>
    void actions.setPlanSettings({ timeByPastExams: on ? [...settings.timeByPastExams, module.moduleCode] : settings.timeByPastExams.filter((c) => c !== module.moduleCode) });
  const menu = (module.pastExams ?? 0) >= PAST_EXAMS_FOR_TIME;
  const source = module.own ? `Eigene Kapitelliste${module.source ? ` ${module.source}` : ""}` : module.source ? `Kapitel laut ${module.source}` : null;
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
              void actions.updateChapterList({ moduleCode: module.moduleCode, semester: module.semester }, { since: key === "since" ? (module.since ?? mondayOf(today)) : null })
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

/**
 * The weeks up to the exam in one card (review o1 #14: a card per week, each with its label and "volle Zeit" menu, for one row
 * each): past weeks with everything understood folded into one row, then per week a head on a hairline (its dates, "nichts
 * fällig" where it holds nothing) and its chapters as rows to tick, the time at the right beside the check on an iPad. A week's
 * time is set at the chart's picked week; a week with less time says so in its head, as the menu that sets it back (review o4
 * #10: a clock on every head).
 */
function Weeks({ module, onOpen }: { module: PlanModule; onOpen: (key: string) => void }) {
  const actions = useActions();
  const { today } = useNow();
  const { colors } = useTheme();
  const [unfolded, setUnfolded] = useState(false);
  const { pad } = useLayout();
  const parts: ReactNode[] = [];
  planSections(module, today, unfolded).forEach((section, index) => {
    if (index > 0) parts.push(<View key={`line-${index}`} style={[styles.line, { backgroundColor: colors.border }]} />);
    if (section.kind === "past") {
      parts.push(
        <DenseRow
          key="past"
          title="Vergangene Wochen"
          states={[{ label: "alles verstanden", tone: "good" }]}
          meta={count(section.weeks, "Woche", "Wochen")}
          end={{ kind: "chevron" }}
          onPress={() => setUnfolded(true)}
        />,
      );
      return;
    }
    // A week without chapters is its header alone, "nichts fällig" beside the week's menu (a card around the one sentence took a
    // row's height). A week without time says so in the menu.
    const nothing = section.chapters.length || section.factor === 0 ? null : (
      <Txt variant="meta" tone="muted">
        nichts fällig
      </Txt>
    );
    const menu = section.past || section.factor === 1 ? null : <WeekTimeMenu monday={section.monday} />;
    parts.push(
      <View key={`head-${section.monday}`} style={[styles.weekHead, { paddingLeft: pad, paddingRight: menu ? pad - SPACE.s : pad }]}>
        <Txt variant="caps" tone="muted" style={styles.weekLabel}>
          {keepParts(joinParts(section.label, section.past && "vorbei"))}
        </Txt>
        {nothing}
        {menu}
      </View>,
    );
    section.chapters.forEach((i, k) => {
      const chapter = module.chapters[i]!;
      if (k > 0) parts.push(<View key={`rule-${chapter.key}`} style={[styles.line, { backgroundColor: colors.border, marginLeft: pad }]} />);
      parts.push(
        <DenseRow
          key={chapter.key}
          title={`${chapter.number} ${chapter.title}`}
          states={chapter.share < 1 && chapter.flags.overdue ? [{ label: "überfällig", tone: "warn" }] : undefined}
          meta={keepParts(chapterMeta(chapter, today))}
          inline
          end={{ kind: "check", checked: chapter.share >= 1, onToggle: () => setChapter(actions, module.moduleCode, chapter, chapter.share < 1), label: "Kapitel abhaken" }}
          onPress={() => onOpen(chapter.key)}
        />,
      );
    });
  });
  return parts.length ? <Card flush>{parts}</Card> : null;
}

const styles = StyleSheet.create({
  head: { gap: SPACE.xs },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s, marginTop: SPACE.s },
  // One caps line close above its first row, as a group's label sits over its rows; a week's menu may make it taller.
  weekHead: { flexDirection: "row", alignItems: "center", gap: SPACE.s, paddingTop: SPACE.m },
  weekLabel: { flex: 1 },
  line: { height: StyleSheet.hairlineWidth },
});
