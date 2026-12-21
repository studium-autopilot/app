import { useState, type ReactNode } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { Button, Card, CopyButton, Icon, ICON, Row, RowGroup, SPACE, Txt, useLayout, useTheme } from "../../ui";
import {
  FIRST_QUESTIONS,
  GUIDES,
  OPTIONAL_CHOICES,
  shotFor,
  STANDARD_CHOICES,
  type AssistantChoice,
} from "./assistantGuide";
import { GuideShot } from "./GuideShot";
import { addressLine } from "./sourceText";
import { TerminalShot } from "./TerminalShot";

/**
 * The guide's first step: which assistant, so the pictures and steps after it are that one's. Standard assistants sit in the main
 * card; developer/terminal tools and generic MCP clients stay folded under "Weitere Programme (optional)" so students don't think
 * they need a terminal.
 */
export function AssistantPick({ onPick }: { onPick: (choice: AssistantChoice) => void }) {
  const [moreOpen, setMoreOpen] = useState(false);
  return (
    <>
      <RowGroup>
        {STANDARD_CHOICES.map((choice) => (
          <Row
            key={choice}
            title={GUIDES[choice].name}
            meta={GUIDES[choice].where}
            end={{ kind: "chevron" }}
            onPress={() => onPick(choice)}
          />
        ))}
      </RowGroup>
      <RowGroup>
        <Row
          title="Weitere Programme (optional)"
          meta="Für Entwickler-Tools wie Claude Code, Codex, Antigravity oder andere MCP-Apps"
          expanded={moreOpen}
          onPress={() => setMoreOpen((open) => !open)}
        />
        {moreOpen
          ? OPTIONAL_CHOICES.map((choice) => (
              <Row
                key={choice}
                title={GUIDES[choice].name}
                meta={GUIDES[choice].where}
                end={{ kind: "chevron" }}
                onPress={() => onPick(choice)}
              />
            ))
          : null}
      </RowGroup>
    </>
  );
}

/**
 * A step of the chosen assistant, one thing to do: what to do in sentences (the title over it says it short), a place to open
 * from the phone, the vendor's own guide for when its menus moved, the drawn dialog/menu or terminal with the step's command,
 * the values to copy into the assistant, a second way for the few who need it, and "Weiter".
 */
export function AssistantStep({
  choice,
  n,
  url,
  busy,
  onNext,
}: {
  choice: AssistantChoice;
  n: number;
  url: string;
  busy: boolean;
  onNext: () => void;
}) {
  const guide = GUIDES[choice];
  const step = guide.steps[n - 1];
  const { pad, regular, largeText } = useLayout();
  if (!step) return null;
  const shot = shotFor(choice, n);
  const command = step.command?.(url);
  const picture = shot ? (
    <GuideShot shot={shot} url={url} step={n} />
  ) : command ? (
    <TerminalShot command={command} url={url} />
  ) : null;
  const sideBySide = Boolean(picture) && regular && !largeText;
  const words = (
    <View style={[styles.words, sideBySide ? { paddingLeft: pad } : { paddingHorizontal: pad }]}>
      <View style={styles.lines}>
        {step.lines.map((line) => (
          <Txt key={line} variant="body">
            {line}
          </Txt>
        ))}
      </View>
      {step.open ? (
        <Button
          label={step.open.label}
          icon="safari"
          small
          onPress={() => void Linking.openURL(step.open?.url ?? "")}
          style={styles.start}
        />
      ) : null}
      {guide.help ? (
        <Button
          label={guide.help.label}
          icon="safari"
          variant="quiet"
          small
          onPress={() => void Linking.openURL(guide.help?.url ?? "")}
          style={styles.help}
        />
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
      <Button label="Weiter" variant="main" wide busy={busy} disabled={busy} onPress={onNext} />
    </>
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
  start: { alignSelf: "flex-start" },
  help: { alignSelf: "flex-start", marginLeft: -SPACE.s },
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
