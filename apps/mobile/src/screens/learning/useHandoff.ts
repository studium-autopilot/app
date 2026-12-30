import { router } from "expo-router";
import { useEffect } from "react";
import { AppState, Linking } from "react-native";
import { copyText } from "../../platform/copyText";
import { openHandoff } from "../../state/planHandoff";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { useToast } from "../../ui";
import { useNow } from "../model/useNow";
import { choiceNamed } from "../settings/assistantGuide";
import { assistantOf, handOver, linkedAssistants, setupTask, type LinkedAssistant } from "./assistantHandoff";
import { chooseFrom } from "./deckMenus";

/** While the student talks to the assistant, how often the page asks the server for what it wrote, and for how long. */
const ASK_MS = 8_000;
const ASK_FOR_MS = 30 * 60_000;

/**
 * The Lernplan's setup in the hands of an assistant: `begin` opens the chat of the one that is connected with the task in it, asks
 * which where there are several, and leads to connecting one where there is none (the guide's end then starts the task itself,
 * `AssistantDone`). `assistant` is the one whose turn it is.
 */
export function useHandoff() {
  const { connector, without } = useSnapshotSelector(
    (s) => ({ connector: s.connector, without: s.plan.without }),
    shallowEqual,
  );
  const actions = useActions();
  const toast = useToast();
  const { ms } = useNow();
  const linked = connector.linked ? linkedAssistants(connector.connections) : [];
  const handoff = openHandoff(connector, ms);
  const choice = handoff ? choiceNamed(handoff.choice) : null;
  const taskFor = (assistant: LinkedAssistant) =>
    setupTask(
      without.map((m) => m.moduleCode),
      assistant.files,
    );
  const open = async (assistant: LinkedAssistant) => {
    const task = taskFor(assistant);
    const keep = (turn: typeof handoff) => actions.connector.keepPlanHandoff(turn).catch(() => undefined);
    const turn = { choice: assistant.choice, at: ms };
    const how = await handOver(task, assistant.chat, {
      copy: copyText,
      // Kept before the other app comes to the front: the system may end this one there.
      open: (url) => keep(turn).then(() => Linking.openURL(url)),
    });
    if (how === "chat") return;
    // The task reached nobody: the lock doesn't wait for an answer, or waits for the one it did before.
    await keep(how === "copied" ? turn : handoff);
    toast({
      text:
        how === "copied"
          ? `Auftrag kopiert. Füg ihn in ${assistant.name ?? "deinem Assistenten"} ein.`
          : "Der Auftrag ließ sich nicht kopieren.",
    });
  };
  const begin = () => {
    const [first, ...others] = linked;
    if (!first) return router.push("/ki-assistent");
    if (!others.length) return void open(first);
    chooseFrom(
      "Wer soll ihn ausfüllen?",
      linked.map((a) => ({ label: a.name ?? "Anderer Assistent", onPress: () => void open(a) })),
    );
  };
  return {
    linked,
    /** Since when, for what it wrote (`AssistantChange.appliedAt`). */
    since: handoff?.at ?? null,
    assistant: choice ? assistantOf(choice) : null,
    taskFor,
    open,
    begin,
    end: () => void actions.connector.keepPlanHandoff(null).catch(() => undefined),
  };
}

/**
 * While an assistant's turn lasts: what it wrote, asked for when the student comes back from the chat and every few seconds while
 * the page is in front (a listing that names a change applies it, `planChanges.ts`).
 */
export function useAnswers(asked: boolean) {
  const actions = useActions();
  useEffect(() => {
    if (!asked) return;
    const ask = () => void actions.connector.refreshConnections().catch(() => undefined);
    let every: ReturnType<typeof setInterval> | null = null;
    const stop = () => {
      if (every) clearInterval(every);
      every = null;
    };
    const start = () => {
      stop();
      every = setInterval(ask, ASK_MS);
    };
    if (AppState.currentState !== "background") start();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return stop();
      ask();
      start();
    });
    const end = setTimeout(() => {
      stop();
      subscription.remove();
    }, ASK_FOR_MS);
    return () => {
      stop();
      subscription.remove();
      clearTimeout(end);
    };
  }, [actions, asked]);
}
