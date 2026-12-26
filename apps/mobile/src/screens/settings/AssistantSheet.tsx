import type { Connection, PairingCode } from "@studium-autopilot/connector/client";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, StyleSheet, View } from "react-native";
import type { CodeOutcome } from "../../services/connector/link";
import { setupToResume } from "../../state/assistantSetup";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { useNow } from "../model/useNow";
import { EndedUnseen, Note, PlacesFull } from "./AssistantBlocked";
import { AssistantCode } from "./AssistantCode";
import { AssistantConsent } from "./AssistantConsent";
import { choiceNamed, stepsOf } from "./assistantGuide";
import type { AssistantChoice } from "./assistantGuideTypes";
import { AssistantDone, AssistantStep, stepPicture } from "./AssistantGuideViews";
import { AssistantPick } from "./AssistantPick";
import { createRenewalGate, guidePosition, guideTitle, type GuidePage } from "./assistantSteps";
import { failureText, pairingLine, placesFull } from "./assistantText";
import { watchCode } from "./codeWatch";
import { startDesign } from "../onboarding/startDesign";
import { SlateTheme } from "../onboarding/trial/SlateTheme";
import { GUIDE_GAP, GUIDE_WIDTH, GuideHead, GuideSeal } from "./GuideHead";
import { PRIVACY_POLICY_URL } from "./AboutSettings";
import { Button, RowGroup, SettingRow, SheetScreen, useLayout } from "../../ui";
import { goBack } from "../../runtime/navigation";

type Step =
  | { kind: "consent" }
  | { kind: "working" }
  /** Connections that ended before the student saw them: shown and acknowledged before a new code (docs/connector.md). */
  | { kind: "ended" }
  | { kind: "full" }
  | { kind: "code"; code: PairingCode; url: string; before: ReadonlySet<string> }
  /** Back after the app was closed, and the connection came meanwhile. */
  | { kind: "came"; before: ReadonlySet<string> }
  | { kind: "failed"; text: string };

/** Where every assistant's guide begins: the first step of its own way, its page not opened yet. */
const FIRST = { byHand: false, at: 1, opened: false };

/**
 * "KI-Assistent verbinden" (`/ki-assistent`), a guide in steps as the first start is: which assistant; the consent, all of it
 * before the button; then that assistant's steps, one thing to do per page (`assistantGuide.ts`), each page scrolled to its
 * top; then the two ways our page offers, with the code. Meanwhile the connections are asked for every few seconds while the code is
 * up and unused and the app in front (`codeWatch.ts`), so the one the code makes ends the guide here and raises "Warst du das?"
 * (`useConnectionAlerts`). Whatever throws on the way ends in a sentence and "Noch einmal versuchen", never in a spinner.
 * The steps send the student out of the app, so where they stand is kept on the device (`state/assistantSetup.ts`): opened again,
 * the guide goes on there, or says the connection is there already.
 * A device already linked skips the consent: after the choice its connections that ended unseen come first, then a fresh code;
 * with every place taken it says so instead. `?lesen=1` shows the consent alone, read-only (Einstellungen › "Was dein Assistent
 * darf").
 */
export function AssistantSheet() {
  return startDesign() === "umschlag" ? (
    <SlateTheme>
      <Guide />
    </SlateTheme>
  ) : (
    <Guide />
  );
}

function Guide() {
  const { lesen } = useLocalSearchParams<{ lesen?: string }>();
  const { connector, clock } = useSnapshotSelector((s) => ({ connector: s.connector, clock: s.clock }), shallowEqual);
  const actions = useActions();
  const { today } = useNow();
  const { pad } = useLayout();
  const readOnly = lesen === "1";
  const [needsConsent] = useState(() => !connector.linked);
  const [step, setStep] = useState<Step>(() =>
    readOnly || !connector.linked ? { kind: "consent" } : { kind: "working" },
  );
  const [saved] = useState(() => (readOnly ? null : setupToResume(connector, clock.now())));
  const [choice, setChoice] = useState<AssistantChoice | null>(() => choiceNamed(saved?.choice ?? ""));
  const [place, setPlace] = useState(() => saved ?? FIRST);
  /** The step on screen once the code came, from 1; one past the way's last is the code's page. */
  const { at, byHand, opened } = place;
  const [renewing, setRenewing] = useState(false);
  const [, setTick] = useState(0);
  const [inFront, setInFront] = useState(AppState.currentState !== "background");
  const ended = connector.connections.filter((connection) => connection.ended !== null);
  const { maxConnections } = connector;
  const started = useRef(false);
  const wasAway = useRef(false);

  /** A step's work; a throw (the Keychain, the database) ends in a failure the student can retry, not in "Verbinde" for good. */
  const attempt = useCallback(
    (work: () => Promise<void>) => work().catch(() => setStep({ kind: "failed", text: failureText("broken", null) })),
    [],
  );

  /** The code, or why none came; `before` holds the connections there were then, so the one the code makes shows as it comes. */
  const show = useCallback((outcome: CodeOutcome, before: readonly Connection[]) => {
    if (outcome.kind === "failed")
      return setStep({ kind: "failed", text: failureText(outcome.reason, outcome.retryAfter) });
    setStep({
      kind: "code",
      code: outcome.code,
      url: outcome.connectorUrl,
      before: new Set(before.map((connection) => connection.id)),
    });
  }, []);

  /**
   * A fresh code for this device's link, unless ended connections wait to be seen or every place is taken; for a guide gone on with
   * (`saved`), also after a failed try, only if its connection didn't come meanwhile.
   */
  const codeForLink = useCallback(async () => {
    setStep({ kind: "working" });
    const connections = await actions.connector.refreshConnections();
    const since = new Set(saved?.before);
    if (saved && pairingLine(connections, since).connected) return setStep({ kind: "came", before: since });
    if (connections.some((connection) => connection.ended !== null)) return setStep({ kind: "ended" });
    if (placesFull(connections, maxConnections)) return setStep({ kind: "full" });
    const outcome = await actions.connector.newPairingCode();
    show(outcome, connections);
  }, [actions, show, maxConnections, saved]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") wasAway.current = true;
      setInFront(state !== "background");
    });
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (!saved || choice === null || started.current) return;
    started.current = true;
    void attempt(codeForLink);
  }, [saved, choice, attempt, codeForLink]);
  // While the code is up and unused, with the app in front: the connections every few seconds, at once when the student comes back,
  // and a redraw when it runs out.
  const before = step.kind === "code" || step.kind === "came" ? step.before : null;
  const line = before ? pairingLine(connector.connections, before) : null;
  const used = line?.connected ?? false;
  // The connection that came meanwhile was ended here ("Warst du das?" answered "Nein, trennen"): back to the step, with a code.
  useEffect(() => {
    if (step.kind === "came" && !used) void attempt(codeForLink);
  }, [step, used, attempt, codeForLink]);
  useEffect(() => {
    if (step.kind !== "code" || used || !inFront) return;
    const atOnce = wasAway.current;
    wasAway.current = false;
    return watchCode({
      atOnce,
      expiresAt: step.code.expiresAt,
      before: step.before,
      now: () => clock.now(),
      poll: actions.connector.refreshConnections,
      expired: () => setTick((t) => t + 1),
    });
  }, [step, used, inFront, clock, actions]);

  // Where the student stands, kept while a code is out for it and gone once its connection came.
  useEffect(() => {
    if (choice === null || before === null) return;
    const setup = { choice, at, byHand, opened, before: [...before], savedAt: clock.now() };
    void actions.connector.keepAssistantSetup(used ? null : setup).catch(() => undefined);
  }, [choice, at, byHand, opened, before, used, clock, actions]);

  const go = (to: number) => setPlace({ byHand, at: to, opened: false });
  /** The choice made: a linked device asks for its code now, once; the rest of the guide is that assistant's. */
  const pick = (picked: AssistantChoice) => {
    setChoice(picked);
    setPlace(FIRST);
    if (started.current || readOnly || needsConsent) return;
    started.current = true;
    void attempt(codeForLink);
  };
  const agree = () =>
    attempt(async () => {
      setStep({ kind: "working" });
      const outcome = await actions.connector.connectAssistant();
      // What the first upload heard: a new link has none, so whatever comes later came with this code.
      show(outcome, outcome.kind === "code" ? await actions.connector.refreshConnections() : []);
    });
  const seen = () =>
    attempt(async () => {
      setStep({ kind: "working" });
      for (const connection of ended) await actions.connector.confirmConnection(connection.id);
      await codeForLink();
    });
  // One renewal at a time: the server refuses a second within its cooldown, and a second tap before `renewing` renders must neither
  // start another request nor open the code page with the expired code.
  const [renewal] = useState(createRenewalGate);
  const renew = (): Promise<boolean> =>
    renewal.run(async () => {
      setRenewing(true);
      try {
        let ok = false;
        await attempt(async () => {
          const outcome = await actions.connector.newPairingCode();
          show(outcome, connector.connections);
          ok = outcome.kind === "code";
        });
        return ok;
      } finally {
        setRenewing(false);
      }
    });
  const close = () => goBack();

  if (readOnly) {
    return (
      <SheetScreen title="Was dein Assistent darf">
        <AssistantConsent />
        <Privacy />
      </SheetScreen>
    );
  }

  const steps = choice === null ? [] : stepsOf(choice, byHand);
  const page: GuidePage =
    choice === null
      ? { kind: "pick" }
      : step.kind === "consent"
        ? { kind: "consent" }
        : at > steps.length
          ? { kind: "code" }
          : { kind: "step", n: at };
  const done = choice !== null && line?.connected === true;
  const toPick = () => {
    setChoice(null);
    void actions.connector.keepAssistantSetup(null).catch(() => undefined);
  };
  const back = renewing
    ? null
    : step.kind === "code" && at > 1
      ? () => go(at - 1)
      : step.kind === "code" && byHand
        ? () => setPlace(FIRST)
        : page.kind !== "pick" && step.kind !== "working"
          ? toPick
          : null;
  // The code's page: a code that ran out while the student went through the steps is renewed first, so the page opens with the new
  // one, never struck; "Weiter" waits meanwhile. A failed renewal ends in the sheet's failure as any other.
  const next = () => {
    if (renewal.busy() || renewing) return;
    if (step.kind === "code" && at === steps.length && step.code.expiresAt <= clock.now()) {
      return void renew().then((ok) => {
        if (ok) go(at + 1);
      });
    }
    go(at + 1);
  };
  const titled = page.kind === "pick" || page.kind === "consent" || step.kind === "code";
  const shown = steps[at - 1];
  return (
    // A page of its own per step: the next one starts at its top, not where the student scrolled to reach "Weiter".
    <SheetScreen
      key={page.kind === "step" ? `step-${byHand}-${page.n}` : page.kind}
      title="KI-Assistent"
      closeLabel={done ? "Fertig" : "Abbrechen"}
      gap={GUIDE_GAP}
    >
      {done && line ? (
        <GuideHead place={null} title={<GuideSeal names={line.names} />} onBack={null} />
      ) : (
        <GuideHead
          place={guidePosition(page, needsConsent, steps)}
          title={titled ? guideTitle(page, steps) : null}
          onBack={back}
          picture={step.kind === "code" && shown ? stepPicture(shown, step.url) : null}
        />
      )}
      <View style={styles.column}>
        {page.kind === "pick" ? <AssistantPick connections={connector.connections} onPick={pick} /> : null}
        {page.kind === "consent" ? (
          <>
            <AssistantConsent />
            <Privacy />
            <Button
              label="Zustimmen und verbinden"
              variant="main"
              wide
              disabled={!connector.available}
              onPress={() => void agree()}
            />
            {connector.available ? null : <Note text={failureText("unsupported", null)} pad={pad} />}
          </>
        ) : null}
        {choice !== null && step.kind === "working" ? (
          <Button label="Verbinde" variant="main" wide busy disabled onPress={() => undefined} />
        ) : null}
        {choice !== null && step.kind === "ended" ? (
          <EndedUnseen ended={ended} today={today} onSeen={() => void seen()} />
        ) : null}
        {choice !== null && step.kind === "full" ? <PlacesFull maxConnections={maxConnections} /> : null}
        {choice !== null && step.kind === "failed" ? (
          <>
            <Note text={step.text} pad={pad} warn />
            <Button
              label="Noch einmal versuchen"
              onPress={() => void (connector.linked ? attempt(codeForLink) : agree())}
            />
          </>
        ) : null}
        {done && choice !== null ? <AssistantDone choice={choice} onDone={close} /> : null}
        {!done && choice !== null && step.kind === "code" && shown ? (
          <AssistantStep
            choice={choice}
            step={shown}
            url={step.url}
            busy={renewing}
            opened={opened}
            onOpened={() => setPlace({ byHand, at, opened: true })}
            onByHand={() => setPlace({ byHand: true, at: 1, opened: false })}
            onNext={next}
          />
        ) : null}
        {!done && choice !== null && step.kind === "code" && page.kind === "code" ? (
          <AssistantCode
            choice={choice}
            code={step.code}
            now={clock.now()}
            today={today}
            connections={connector.connections}
            before={step.before}
            renewing={renewing}
            onRenew={() => void renew()}
          />
        ) : null}
      </View>
    </SheetScreen>
  );
}

/** The privacy policy's row under the consent (also on the approval sheet, `ApprovalSheet.tsx`). */
export function Privacy() {
  return (
    <RowGroup>
      <SettingRow
        symbol="hand.raised"
        title="Datenschutzerklärung"
        onPress={() => void Linking.openURL(PRIVACY_POLICY_URL)}
      />
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  column: { width: "100%", maxWidth: GUIDE_WIDTH, alignSelf: "center", gap: GUIDE_GAP },
});
