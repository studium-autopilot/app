import type { ReactNode } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { CopyButton } from "../../ui/CopyButton";
import { Icon } from "../../ui/Icon";
import { Row } from "../../ui/Row";
import { RowGroup } from "../../ui/RowGroup";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { ASSISTANT_CHOICES, FIRST_QUESTIONS, GUIDES, type AssistantChoice, type GuideStep } from "./assistantGuide";
import { GuideShot, StepMark } from "./GuideShot";
import { addressLine } from "./sourceText";
import { TerminalShot } from "./TerminalShot";

/** The guide's first step: which assistant, so the pictures and steps after it are that one's. A tap picks and goes on. */
export function AssistantPick({ onPick }: { onPick: (choice: AssistantChoice) => void }) {
  return (
    <RowGroup>
      {ASSISTANT_CHOICES.map((choice) => (
        <Row key={choice} title={GUIDES[choice].name} meta={GUIDES[choice].where} end={{ kind: "chevron" }} onPress={() => onPick(choice)} />
      ))}
    </RowGroup>
  );
}

/**
 * Where the connector goes in the chosen assistant: the picture of its dialog with the address filled in, the numbered steps
 * that lead there, the address itself to share to the computer, and the vendor's own guide for when its menus moved. For a
 * terminal program the commands carry the address, each to copy, and a note says how to sign in on a computer without a browser.
 */
export function AssistantAdd({ choice, url, code }: { choice: AssistantChoice; url: string; code: string }) {
  const guide = GUIDES[choice];
  const { add } = guide;
  const { pad } = useLayout();
  return (
    <>
      {add.kind === "dialog" ? (
        <>
          <Pictured picture={<GuideShot shot={add.shot} url={url} code={code} />} steps={add.steps} />
          <Card label="URL">
            <View style={styles.block}>
              <Txt variant="rowTitle" hyphens={false}>
                {addressLine(url)}
              </Txt>
              <CopyButton text={url} style={styles.share} />
            </View>
          </Card>
        </>
      ) : (
        <>
          <Pictured picture={<TerminalShot commands={add.commands(url)} url={url} />} steps={add.steps} />
          <Card label="Ohne Browser">
            <Txt variant="body">{NO_BROWSER}</Txt>
          </Card>
        </>
      )}
      {guide.help ? (
        <View style={{ paddingHorizontal: pad }}>
          <Button label={guide.help.label} icon="safari" variant="quiet" small onPress={() => void Linking.openURL(guide.help?.url ?? "")} style={styles.help} />
        </View>
      ) : null}
    </>
  );
}

/**
 * A picture with its steps: under it on an iPhone, beside it on an iPad, where a dialog drawn across the whole sheet stood
 * stretched and half empty.
 */
export function Pictured({ picture, steps }: { picture: ReactNode; steps: readonly GuideStep[] }) {
  const { regular, gap } = useLayout();
  if (!regular) {
    return (
      <>
        {picture}
        <Steps steps={steps} />
      </>
    );
  }
  return (
    <View style={[styles.beside, { gap }]}>
      <View style={styles.picture}>{picture}</View>
      <View style={styles.besideSteps}>
        <Steps steps={steps} />
      </View>
    </View>
  );
}

/** The steps under a picture, each led by the number the picture carries where it acts. */
export function Steps({ steps }: { steps: readonly GuideStep[] }) {
  const { pad } = useLayout();
  return (
    <View style={[styles.steps, { paddingHorizontal: pad }]}>
      {steps.map((step, i) => (
        <View key={step.title} style={styles.step}>
          <StepMark n={i + 1} />
          <View style={styles.stepText}>
            <Txt variant="rowTitle">{step.title}</Txt>
            {step.detail ? (
              <Txt variant="meta" tone="muted">
                {step.detail}
              </Txt>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * The end of the guide, once the assistant's connection came: who is connected, how to switch it on in a chat and what to ask
 * first. The "Warst du das?" alert (`useConnectionAlerts`) comes over it, as anywhere in the app.
 */
export function AssistantDone({ choice, names, onDone }: { choice: AssistantChoice; names: string; onDone: () => void }) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  return (
    <>
      <View style={[styles.done, { paddingHorizontal: pad }]} accessibilityLiveRegion="polite">
        <View style={[styles.seal, { backgroundColor: colors.good }]}>
          <Icon name="checkmark" size={30} color={colors.card} weight="semibold" />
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

/** A computer without a browser (over SSH): the login prints its address, and takes back the one the browser ends on. */
const NO_BROWSER =
  "An den zweiten Befehl „-\u2060-\u2060no-\u2060browser“ anhängen, die Adresse, die er zeigt, hier öffnen und danach die Adresse aus der " +
  "Adresszeile ins Terminal kopieren.";

const SEAL = 64;

const styles = StyleSheet.create({
  block: { gap: SPACE.s, alignItems: "flex-start" },
  share: { marginTop: SPACE.xs },
  help: { alignSelf: "flex-start" },
  steps: { gap: SPACE.l },
  beside: { flexDirection: "row", alignItems: "center" },
  picture: { flex: 3 },
  besideSteps: { flex: 2 },
  step: { flexDirection: "row", gap: SPACE.m, alignItems: "flex-start" },
  stepText: { flex: 1, gap: 2 },
  done: { alignItems: "center", gap: SPACE.s, paddingVertical: SPACE.l },
  seal: { width: SEAL, height: SEAL, borderRadius: SEAL / 2, alignItems: "center", justifyContent: "center", marginBottom: SPACE.s },
  questions: { gap: SPACE.m },
  question: { borderLeftWidth: 3, paddingLeft: SPACE.m },
});
