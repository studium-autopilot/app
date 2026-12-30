import { useMemo } from "react";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import type { PlanAnswer } from "../../services/planSetup";
import { copyText } from "../../platform/copyText";
import { Button, Poster, useToast } from "../../ui";
import { enteredSince, type LinkedAssistant } from "./assistantHandoff";
import { chooseFrom } from "./deckMenus";
import { PlanRings } from "./PlanRings";
import { ringsNow } from "./ringModel";
import { askedHeadline } from "./planSetupOfferModel";
import { useAnswers, useHandoff } from "./useHandoff";
import { answerOf, type Stands } from "./planSetupModel";
import { useSetupModules } from "./useSetupModules";

/** No bar moved here: every module stays as the assistant entered it. */
const UNTOUCHED: Stands = new Map();

/**
 * The lock while an assistant fills the Lernplan: every ring dark until the chat has entered something, then lit by what is really
 * understood. Before the first entry it says where to answer, and "Klappt nicht?" has what helps when the chat is empty, doesn't
 * know Studium Autopilot or is best begun again. From the first entry on the button makes the plan of what is stored
 * (the student confirmed it in the chat) and the lock opens; `onReview` leads to the bars for a student who wants to look first.
 */
export function PlanSetupAsked({
  assistant,
  onReview,
  onUnlock,
}: {
  assistant: LinkedAssistant;
  onReview: () => void;
  onUnlock: (answer: PlanAnswer) => Promise<void>;
}) {
  const { plan, changes } = useSnapshotSelector((s) => ({ plan: s.plan, changes: s.assistantChanges }), shallowEqual);
  const { since, taskFor, open } = useHandoff();
  const toast = useToast();
  useAnswers(true);
  const setup = useSetupModules();
  const modules = useMemo(() => ringsNow(plan), [plan]);
  const entered = (since === null ? [] : enteredSince(changes, since)).filter((code) =>
    modules.some((m) => m.code === code),
  ).length;
  const name = assistant.name ?? "deinem Assistenten";
  const copy = async () => {
    const copied = await copyText(taskFor(assistant));
    toast({ text: copied ? `Auftrag kopiert. Füg ihn in ${name} ein.` : "Der Auftrag ließ sich nicht kopieren." });
  };
  const help = () =>
    chooseFrom(assistant.inChat, [
      { label: "Auftrag kopieren", onPress: () => void copy() },
      ...(assistant.chat ? [{ label: "Neuen Chat starten", onPress: () => void open(assistant) }] : []),
    ]);
  return (
    <Poster
      title="Lernplan"
      headline={askedHeadline(assistant.name, entered, modules.length)}
      text={entered ? undefined : "Antworte im Chat. Hier leuchtet auf, was schon sitzt."}
      art={(size) => <PlanRings modules={modules} size={size} />}
      quiet={<Button label={entered ? "Erst ansehen" : "Selbst eintragen"} variant="quiet" wide onPress={onReview} />}
    >
      {entered ? (
        <Button
          label="Lernplan freischalten"
          variant="main"
          large
          wide
          busy={!setup.ready}
          onPress={() => void onUnlock({ modules: answerOf(setup.modules, UNTOUCHED) })}
        />
      ) : (
        <Button label="Klappt nicht?" variant="recommended" large wide onPress={help} />
      )}
    </Poster>
  );
}
