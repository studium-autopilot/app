import { useState, type ReactNode } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { copyText } from "../../platform/copyText";
import { shareText } from "../../platform/shareText";
import { Button, Card, CopyButton, Icon, ICON, SPACE, Txt, useLayout, useTheme } from "../../ui";
import { computerMessage, FIRST_QUESTIONS, GUIDES } from "./assistantGuide";
import type { AssistantChoice, GuideStep } from "./assistantGuideTypes";
import { needsComputer, placeLine, thisDevice } from "./assistantSteps";
import { deviceWord } from "./deviceWord";
import { GuideHelp } from "./GuideHelp";
import { GuideShot } from "./GuideShot";
import { addressLine } from "./sourceText";
import { TerminalShot } from "./TerminalShot";

/**
 * A step of the chosen assistant, one thing to do: where it happens, what to do there in sentences, the button to the exact page
 * (its tap copies the address too) or, for a computer, the way over; the screen with the place to tap marked, or the terminal with
 * the step's command; what the student sees once it worked; the values to copy; "Weiter"; and what can go wrong. Until the page
 * was opened, opening it is the main button; after that "Weiter" is.
 */
export function AssistantStep({
  choice,
  step,
  url,
  busy,
  opened,
  onOpened,
  onByHand,
  onNext,
}: {
  choice: AssistantChoice;
  step: GuideStep;
  url: string;
  busy: boolean;
  opened: boolean;
  onOpened: () => void;
  onByHand: () => void;
  onNext: () => void;
}) {
  const guide = GUIDES[choice];
  const device = deviceWord();
  const { pad, regular, largeText } = useLayout();
  const { colors } = useTheme();
  const [copied, setCopied] = useState(false);
  const away = needsComputer(guide.place, device);
  const page = step.open?.page(url) ?? null;
  // The address first, so it is on the clipboard when the other app comes to the front.
  const open = async (target: string) => {
    setCopied(await copyText(url));
    onOpened();
    await Linking.openURL(target).catch(() => undefined);
  };
  const send = (target: string) => {
    onOpened();
    void shareText(computerMessage(choice, target, url));
  };
  const command = step.command?.(url);
  const picture = step.shot ? (
    <GuideShot shot={step.shot} url={url} />
  ) : command ? (
    <TerminalShot command={command} url={url} />
  ) : null;
  const sideBySide = Boolean(picture) && regular && !largeText;
  const words = (
    <View style={[styles.words, sideBySide ? { paddingLeft: pad } : { paddingHorizontal: pad }]}>
      {step.where ? (
        <Hint symbol={away ? "laptopcomputer" : "hand.tap"} text={placeLine(guide.place, step.where, device)} />
      ) : null}
      <View style={styles.lines}>
        {step.lines.map((line) => (
          <Txt key={line} variant="body">
            {line}
          </Txt>
        ))}
      </View>
      {step.open && page !== null ? (
        <View style={styles.open}>
          {away ? (
            <>
              <Button
                label="An meinen Computer schicken"
                icon="square.and.arrow.up"
                variant={opened ? "normal" : "main"}
                onPress={() => send(page)}
              />
              <Txt variant="meta" tone="muted">
                Schickt die Seite, den Namen und die Adresse, zum Beispiel per AirDrop oder Mail an dich selbst.
              </Txt>
            </>
          ) : null}
          <Button
            label={away ? `Auf ${thisDevice(device)} öffnen` : step.open.label}
            icon="safari"
            variant={away ? "quiet" : opened ? "normal" : "main"}
            {...(away ? { flush: "leading" as const } : {})}
            onPress={() => void open(page)}
          />
          {copied || !away ? (
            <View accessibilityLiveRegion="polite">
              <Txt variant="meta" tone={copied ? "good" : "muted"}>
                {copied ? "Adresse kopiert." : "Kopiert dabei auch die Adresse von Studium Autopilot."}
              </Txt>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
  return (
    <>
      {picture ? <Pictured picture={picture} words={words} /> : words}
      {step.copy ? (
        <Card flush>
          {step.copy.map((item, i) => (
            <CopyRow
              key={item.label}
              label={item.label}
              text={typeof item.value === "string" ? item.value : url}
              shown={typeof item.value === "string" ? item.value : addressLine(url)}
              divider={i > 0}
            />
          ))}
        </Card>
      ) : null}
      {step.aside ? (
        <Card label={step.aside.label}>
          <Txt variant="body">{step.aside.text}</Txt>
        </Card>
      ) : null}
      {step.after ? (
        <View style={[styles.after, { paddingHorizontal: pad }]}>
          <Icon name="checkmark.circle" size={ICON.row} color={colors.good} />
          <Txt variant="body" style={styles.fill}>
            {step.after}
          </Txt>
        </View>
      ) : null}
      <Button
        label="Weiter"
        variant={page !== null && !opened ? "normal" : "main"}
        wide
        busy={busy}
        disabled={busy}
        onPress={onNext}
      />
      <GuideHelp
        troubles={step.troubles ?? []}
        help={guide.help}
        actions={{
          byHand: { label: "Von Hand hinzufügen", run: onByHand },
          ...(page !== null ? { send: { label: "Link schicken", run: () => send(page) } } : {}),
        }}
      />
    </>
  );
}

/** A quiet line with its symbol: where the step happens. */
function Hint({ symbol, text }: { symbol: "laptopcomputer" | "hand.tap"; text: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.hint}>
      <Icon name={symbol} size={ICON.symbol} color={colors.muted} />
      <Txt variant="meta" tone="muted" style={styles.fill}>
        {text}
      </Txt>
    </View>
  );
}

/** A value to copy: what it is, the value as shown (an address broken only where `addressLine` lets it) and its Kopieren. */
function CopyRow({ label, text, shown, divider }: { label: string; text: string; shown: string; divider: boolean }) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  return (
    <View
      style={[
        styles.copy,
        { paddingHorizontal: pad },
        divider ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border } : null,
      ]}
    >
      <View style={styles.copyText}>
        <Txt variant="meta" tone="muted">
          {label}
        </Txt>
        <Txt variant="rowTitle" hyphens={false}>
          {shown}
        </Txt>
      </View>
      <CopyButton text={text} />
    </View>
  );
}

/**
 * A picture with the step's words: under them on an iPhone or at AX1+ text sizes, beside them on an iPad, where a dialog drawn
 * across the whole sheet stood stretched and half empty.
 */
export function Pictured({ picture, words }: { picture: ReactNode; words: ReactNode }) {
  const { regular, largeText } = useLayout();
  if (!regular || largeText) {
    return (
      <>
        {words}
        {picture}
      </>
    );
  }
  return (
    <View style={styles.beside}>
      <View style={styles.besideWords}>{words}</View>
      <View style={styles.picture}>{picture}</View>
    </View>
  );
}

/**
 * The end of the guide, once the assistant's connection came: who is connected, how to switch it on in a chat and what to ask
 * first. The "Warst du das?" alert (`useConnectionAlerts`) comes over it, as anywhere in the app.
 */
export function AssistantDone({
  choice,
  names,
  onDone,
}: {
  choice: AssistantChoice;
  names: string;
  onDone: () => void;
}) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  return (
    <>
      <View style={[styles.done, { paddingHorizontal: pad }]} accessibilityLiveRegion="polite">
        <View style={[styles.seal, { backgroundColor: colors.good }]}>
          <Icon name="checkmark" size={ICON.check} color={colors.card} weight="semibold" />
        </View>
        <Txt variant="metric" center>
          Verbunden
        </Txt>
        <Txt variant="body" tone="muted" center>
          {names}
        </Txt>
      </View>
      <Card label="Im Chat">
        <Txt variant="body">{GUIDES[choice].inChat}</Txt>
      </Card>
      <Card label="Frag zum Beispiel">
        <View style={styles.questions}>
          {FIRST_QUESTIONS.map((question) => (
            <View key={question} style={[styles.question, { borderLeftColor: colors.accentText }]}>
              <Txt variant="body">{question}</Txt>
            </View>
          ))}
        </View>
      </Card>
      <Button label="Fertig" variant="main" wide onPress={onDone} />
    </>
  );
}

const SEAL = 64;

const styles = StyleSheet.create({
  words: { gap: SPACE.s },
  lines: { gap: SPACE.s },
  hint: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  open: { gap: SPACE.s, paddingTop: SPACE.xs },
  after: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.s },
  fill: { flex: 1 },
  copy: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.s, paddingVertical: SPACE.s },
  copyText: { flexGrow: 1, flexShrink: 1, flexBasis: 160, gap: 2 },
  beside: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.l },
  picture: { flex: 7 },
  besideWords: { flex: 5 },
  done: { alignItems: "center", gap: SPACE.s, paddingVertical: SPACE.m },
  seal: {
    width: SEAL,
    height: SEAL,
    borderRadius: SEAL / 2,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: SPACE.s,
  },
  questions: { gap: SPACE.m },
  question: { borderLeftWidth: 3, paddingLeft: SPACE.m },
});
