import { isApprovalToken, type ApprovalRequest, type Connection } from "@studium-autopilot/connector/client";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, StyleSheet, View } from "react-native";
import type { ApprovalProblem } from "../../services/connector/approval";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { useNow } from "../model/useNow";
import { AssistantConsent } from "./AssistantConsent";
import { Note } from "./AssistantBlocked";
import { Privacy } from "./AssistantSheet";
import {
  approvalFull,
  approvalGives,
  approvalHead,
  approvalRetries,
  approvalStopText,
  APPROVAL_FIRST_LINK,
  APPROVAL_WARNING,
  APPROVED,
  DECLINED,
} from "./approvalText";
import { connectionDetail, connectionName, failureText, pairingLine } from "./assistantText";
import { watchCode } from "./codeWatch";
import { Button, Card, Icon, ICON, RowGroup, SettingRow, SheetScreen, SPACE, Txt, useLayout, useTheme } from "../../ui";

type Step =
  | { kind: "working" }
  | { kind: "consent"; failed: string | null }
  /** Connections that ended before the student saw them: shown and acknowledged first, as before a code. */
  | { kind: "ended" }
  | { kind: "request"; request: ApprovalRequest; before: ReadonlySet<string>; answering: boolean }
  | { kind: "approved"; request: ApprovalRequest; before: ReadonlySet<string> }
  | { kind: "declined" }
  | { kind: "stop"; problem: Exclude<ApprovalProblem, "unlinked"> };

/**
 * "Anmeldung bestätigen" (`/ki-bestaetigen?anfrage=<token>`, docs/connector.md): the connector's page
 * opened the app for a sign-in begun in a browser. The sheet names who asks as that page did, says what Ja gives and warns against
 * a link someone else sent, then answers Ja or Nein for this device's link. A device without a link reads the consent first and
 * links (`connectAssistant`); connections that ended unseen are shown before the question, as before a code. After Ja the
 * connections are asked for every few seconds while the app is in front (`codeWatch.ts`), so the new one shows here and raises
 * "Warst du das?" as every new connection does. Whatever fails ends in a sentence, never in a spinner.
 */
export function ApprovalSheet() {
  const { anfrage } = useLocalSearchParams<{ anfrage?: string }>();
  const token = isApprovalToken(anfrage) ? anfrage : null;
  const { connector, clock } = useSnapshotSelector((s) => ({ connector: s.connector, clock: s.clock }), shallowEqual);
  const actions = useActions();
  const { today } = useNow();
  const { pad } = useLayout();
  const [step, setStep] = useState<Step>(() =>
    token === null ? { kind: "stop", problem: "invalid" } : { kind: "working" },
  );
  const [inFront, setInFront] = useState(AppState.currentState !== "background");
  const [, setTick] = useState(0);
  const started = useRef(false);
  const ended = connector.connections.filter((connection) => connection.ended !== null);

  /** The request, once the connections that ended unseen were seen; `known` as the server just listed them. */
  const ask = useCallback(
    async (known: readonly Connection[]) => {
      if (token === null) return;
      if (known.some((connection) => connection.ended !== null)) return setStep({ kind: "ended" });
      const look = await actions.connector.readApproval(token);
      if (look.kind === "request")
        return setStep({
          kind: "request",
          request: look.request,
          before: new Set(known.map((connection) => connection.id)),
          answering: false,
        });
      setStep(
        look.problem === "unlinked" ? { kind: "consent", failed: null } : { kind: "stop", problem: look.problem },
      );
    },
    [actions, token],
  );
  const attempt = useCallback(
    (work: () => Promise<void>) => work().catch(() => setStep({ kind: "stop", problem: "refused" })),
    [],
  );
  const begin = useCallback(
    () =>
      attempt(async () => {
        setStep({ kind: "working" });
        if (!connector.linked) return setStep({ kind: "consent", failed: null });
        await ask(await actions.connector.refreshConnections());
      }),
    [attempt, ask, actions, connector.linked],
  );

  useEffect(() => {
    if (started.current || token === null) return;
    started.current = true;
    void begin();
  }, [begin, token]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setInFront(state !== "background"));
    return () => subscription.remove();
  }, []);
  // After Ja, with the app in front: the connections every few seconds until the new one shows or the sign-in ran out.
  const line = step.kind === "approved" ? pairingLine(connector.connections, step.before) : null;
  const connected = line?.connected ?? false;
  useEffect(() => {
    if (step.kind !== "approved" || connected || !inFront) return;
    return watchCode({
      expiresAt: step.request.expiresAt,
      before: step.before,
      now: () => clock.now(),
      poll: actions.connector.refreshConnections,
      expired: () => setTick((t) => t + 1),
    });
  }, [step, connected, inFront, clock, actions]);

  const agree = () =>
    attempt(async () => {
      setStep({ kind: "working" });
      const outcome = await actions.connector.connectAssistant();
      if (outcome.kind === "failed")
        return setStep({ kind: "consent", failed: failureText(outcome.reason, outcome.retryAfter) });
      await ask(await actions.connector.refreshConnections());
    });
  const seen = () =>
    attempt(async () => {
      setStep({ kind: "working" });
      for (const connection of ended) await actions.connector.confirmConnection(connection.id);
      await ask(await actions.connector.refreshConnections());
    });
  const answer = (yes: boolean) =>
    attempt(async () => {
      if (step.kind !== "request" || token === null) return;
      setStep({ ...step, answering: true });
      const answered = await actions.connector.answerApproval(token, yes);
      if (answered.kind === "stop")
        return setStep(
          answered.problem === "unlinked"
            ? { kind: "consent", failed: null }
            : { kind: "stop", problem: answered.problem },
        );
      setStep(yes ? { kind: "approved", request: step.request, before: step.before } : { kind: "declined" });
    });
  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const answered = step.kind === "approved" || step.kind === "declined";

  return (
    <SheetScreen title="Anmeldung bestätigen" closeLabel={answered ? "Fertig" : "Abbrechen"}>
      {step.kind === "working" ? (
        <Button label="Einen Moment" variant="main" wide busy disabled onPress={() => undefined} />
      ) : null}
      {step.kind === "consent" ? (
        <>
          <Note text={APPROVAL_FIRST_LINK} pad={pad} />
          <AssistantConsent />
          <Privacy />
          {step.failed ? <Note text={step.failed} pad={pad} warn /> : null}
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
      {step.kind === "ended" ? (
        <>
          <RowGroup label="Beendet, bevor du es gesehen hast">
            {ended.map((connection) => (
              <SettingRow
                key={connection.id}
                symbol="exclamationmark.triangle"
                tone="warn"
                title={connectionName(connection)}
                detail={connectionDetail(connection, today)}
                chevron={false}
              />
            ))}
          </RowGroup>
          <Note text="Wenn du das nicht warst, hat jemand deinen Code benutzt. Gib Codes nie weiter." pad={pad} />
          <Button label="Verstanden, weiter" variant="main" wide onPress={() => void seen()} />
        </>
      ) : null}
      {step.kind === "request" ? (
        <>
          <Asking request={step.request} pad={pad} />
          <Card>
            <Txt variant="body">{approvalGives(step.request)}</Txt>
          </Card>
          <Note
            text={step.request.full ? approvalFull(step.request.maxConnections) : APPROVAL_WARNING}
            pad={pad}
            warn
          />
          {step.request.full ? null : (
            <Button
              label="Ja, verbinden"
              variant="main"
              wide
              disabled={step.answering}
              busy={step.answering}
              onPress={() => void answer(true)}
            />
          )}
          <Button
            label={step.request.full ? "Ablehnen" : "Nein"}
            wide
            destructive
            disabled={step.answering}
            onPress={() => void answer(false)}
          />
        </>
      ) : null}
      {step.kind === "approved" ? (
        <Outcome
          icon="checkmark"
          good
          title={APPROVED.title}
          text={APPROVED.text}
          line={line?.connected ? line.text : null}
          pad={pad}
          onDone={close}
        />
      ) : null}
      {step.kind === "declined" ? (
        <Outcome icon="xmark" title={DECLINED.title} text={DECLINED.text} line={null} pad={pad} onDone={close} />
      ) : null}
      {step.kind === "stop" ? (
        <>
          <Note text={approvalStopText(step.problem)} pad={pad} warn />
          {approvalRetries(step.problem) ? (
            <Button label="Noch einmal versuchen" onPress={() => void begin()} />
          ) : (
            <Button label="Schließen" onPress={close} />
          )}
        </>
      ) : null}
    </SheetScreen>
  );
}

/** „Verbinden mit“ and the client as the consent page shows them: the name large, its publisher or where the access goes under it. */
function Asking({ request, pad }: { request: ApprovalRequest; pad: number }) {
  const { name, lines } = approvalHead(request);
  return (
    <View style={[styles.head, { paddingHorizontal: pad }]} accessibilityRole="header">
      <Txt variant="meta" tone="muted" center>
        Verbinden mit
      </Txt>
      <Txt variant="metric" center selectable>
        {name}
      </Txt>
      {lines.map((text) => (
        <Txt key={text} variant="body" tone="muted" center selectable>
          {text}
        </Txt>
      ))}
    </View>
  );
}

/** The answer given: its mark, what happens now, and the connection once the browser made it. */
function Outcome({
  icon,
  good = false,
  title,
  text,
  line,
  pad,
  onDone,
}: {
  icon: "checkmark" | "xmark";
  good?: boolean;
  title: string;
  text: string;
  line: string | null;
  pad: number;
  onDone: () => void;
}) {
  const { colors } = useTheme();
  return (
    <>
      <View style={[styles.head, { paddingHorizontal: pad }]} accessibilityLiveRegion="polite">
        <View style={[styles.seal, { backgroundColor: good ? colors.good : colors.muted }]}>
          <Icon name={icon} size={ICON.check} color={colors.card} weight="semibold" />
        </View>
        <Txt variant="metric" center>
          {title}
        </Txt>
        <Txt variant="body" tone="muted" center>
          {text}
        </Txt>
        {line ? (
          <Txt variant="rowTitle" center>
            {line}
          </Txt>
        ) : null}
      </View>
      <Button label="Fertig" variant="main" wide onPress={onDone} />
    </>
  );
}

const SEAL = 64;

const styles = StyleSheet.create({
  head: { alignItems: "center", gap: SPACE.xs, paddingVertical: SPACE.l },
  seal: {
    width: SEAL,
    height: SEAL,
    borderRadius: SEAL / 2,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: SPACE.s,
  },
});
