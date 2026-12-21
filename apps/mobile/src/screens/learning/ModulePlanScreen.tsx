import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { useSnapshotSelector } from "../../state/store";
import { moduleDetailTitle } from "../model/modules";

import { ChapterSheet } from "./ChapterSheet";

import { EmptyState, Screen } from "../../ui";

/**
 * One module's plan: its state on the page as Lernplan's headline (the state in chapters, the chapters as a strip, the target
 * and the exam) and the module alone on "Stunden je Woche", whose picked week has the menu for less time; then the weeks up to
 * the exam with the chapters due in each (past weeks fixed; those with everything understood folded) as compact rows. Each
 * chapter has a check and opens its sheet. Last, how the plan times the chapters and where they come from. One column on the
 * iPad too, each chapter's time beside its check. ⋯ on the title's line: Kapitel bearbeiten (the own list, No. 16), the switch between the own and the
 * central list, Eigene Liste löschen; when a central list came after the own one, a card offers the switch once.
 */
import { ModuleCards, Overview, PlanSource, SwitchCard, useListMenu, Weeks } from "./ModulePlanSections";

export function ModulePlanScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const plans = useSnapshotSelector((s) => s.plan);
  const [open, setOpen] = useState<string | null>(null);
  const listMenu = useListMenu();
  const module = plans.modules.find((p) => p.moduleCode === code);
  if (!module || !code) {
    return (
      <Screen head={{ title: code ? moduleDetailTitle("Lernplan", code) : "Lernplan", back: true }}>
        <EmptyState
          text="Für dieses Modul gibt es in diesem Semester keine Kapitelliste."
          action={
            code
              ? { label: "Lernplan anlegen", onPress: () => router.push({ pathname: "/kapitel", params: { code } }) }
              : undefined
          }
        />
      </Screen>
    );
  }
  return (
    <>
      <Screen
        head={{
          title: moduleDetailTitle("Lernplan", code),
          back: true,
          actions: [{ icon: "ellipsis.circle", label: "Kapitelliste", onPress: () => listMenu(module) }],
        }}
      >
        {module.askSwitch ? <SwitchCard module={module} /> : null}
        <Overview module={module} />
        <Weeks module={module} onOpen={setOpen} />
        <ModuleCards code={module.moduleCode} />
        <PlanSource module={module} />
      </Screen>
      <ChapterSheet
        moduleCode={module.moduleCode}
        chapter={module.chapters.find((c) => c.key === open) ?? null}
        onClose={() => setOpen(null)}
      />
    </>
  );
}

/** Switches between the own and the central list; a tick that finds no chapter of its title is said. */
