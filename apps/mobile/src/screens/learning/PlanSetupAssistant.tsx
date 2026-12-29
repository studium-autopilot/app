import type { ModuleCode } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { AppState, Linking, StyleSheet, View } from "react-native";
import { copyText } from "../../platform/copyText";
import { useActions, useSnapshotSelector } from "../../state/store";
import { Button, Card, SPACE, Txt, useToast } from "../../ui";
import { useNow } from "../model/useNow";
import { linkedAssistants, setupTask, type LinkedAssistant } from "./assistantHandoff";
import { chooseFrom } from "./deckMenus";

/** While the student talks to the assistant, how often the page asks the server for what it wrote, and for how long. */
const ASK_MS = 15_000;
const ASK_FOR_MS = 30 * 60_000;

/**
 * The setup's other way: a linked assistant asks the student where they stand, checks a doubt with questions from their own slides,
 * ticks the chapters and makes the missing chapter lists; the bars above fill as it does. Not linked, one card offers to connect
 * one; on a device that can't, nothing. The page works without either (Philip, 29.12.: no AI is no reason to have no plan).
 */
export function PlanSetupAssistant({ without }: { without: readonly ModuleCode[] }) {
  const connector = useSnapshotSelector((s) => s.connector);
  const assistants = linkedAssistants(connector.connections);
  if (connector.linked && assistants.length) return <Linked assistants={assistants} without={without} />;
  if (!connector.available) return null;
  return (
    <Card>
      <Txt variant="rowTitle">Lieber im Gespräch?</Txt>
      <Txt variant="meta" tone="muted">
        Claude oder ChatGPT fragt dich ab, auch mit Fragen aus deinen Folien, und füllt den Plan für dich aus.
      </Txt>
      <Button label="Assistenten verbinden" onPress={() => router.push("/ki-assistent")} />
    </Card>
  );
}

function Linked({ assistants, without }: { assistants: readonly LinkedAssistant[]; without: readonly ModuleCode[] }) {
  const toast = useToast();
  const { ms } = useNow();
  const [asked, setAsked] = useState<{ assistant: LinkedAssistant; at: number } | null>(null);
  useAnswers(asked?.at ?? null);
  const task = setupTask(without);
  const open = async (assistant: LinkedAssistant) => {
    const copied = await copyText(task);
    setAsked({ assistant, at: ms });
    if (assistant.chat) {
      const opened = await Linking.openURL(assistant.chat(task)).then(
        () => true,
        () => false,
      );
      if (opened) return;
    }
    toast({
      text: copied ? "Auftrag kopiert. Füg ihn in deinem Assistenten ein." : "Der Auftrag ließ sich nicht kopieren.",
    });
  };
  const [first] = assistants;
  const start = () =>
    assistants.length === 1
      ? void open(first!)
      : chooseFrom(
          "Mit wem?",
          assistants.map((a) => ({ label: a.name ?? "Anderer Assistent", onPress: () => void open(a) })),
        );
  if (asked) {
    const name = asked.assistant.name ?? "Dein Assistent";
    return (
      <Card>
        <Txt variant="rowTitle">{`${name} ist dran`}</Txt>
        <Txt variant="meta" tone="muted">
          Antworte im Chat. Was dort abgehakt wird, füllt hier die Leisten. Ist der Chat leer, füg den kopierten Auftrag
          ein.
        </Txt>
        <Button
          label="Chat noch einmal öffnen"
          variant="quiet"
          flush="leading"
          onPress={() => void open(asked.assistant)}
        />
      </Card>
    );
  }
  const only = assistants.length === 1 ? first!.name : null;
  return (
    <Card>
      <Txt variant="rowTitle">{`${only ?? "Dein Assistent"} kann das mit dir machen`}</Txt>
      <Txt variant="meta" tone="muted">
        {without.length
          ? "Er fragt dich ab, auch mit Fragen aus deinen Folien, hakt ab, was sitzt, und sucht die fehlenden Kapitel."
          : "Er fragt dich ab, auch mit Fragen aus deinen Folien, und hakt ab, was sitzt."}
      </Txt>
      <View style={styles.button}>
        <Button
          label={only ? `Mit ${only} einrichten` : "Mit Assistent einrichten"}
          variant="recommended"
          onPress={start}
        />
      </View>
    </Card>
  );
}

/**
 * From the task's start on: what the assistant wrote, asked for when the student comes back from the chat and every few seconds
 * while the page is in front (a listing that names a change applies it, `planChanges.ts`).
 */
function useAnswers(askedAt: number | null) {
  const actions = useActions();
  useEffect(() => {
    if (askedAt === null) return;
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
  }, [actions, askedAt]);
}

const styles = StyleSheet.create({ button: { paddingTop: SPACE.xs } });
