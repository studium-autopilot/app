import { readJoinCode } from "@studium-autopilot/relay";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { desktopScreens } from "../../native/desktopPlatform";
import { StyleSheet, View } from "react-native";
import { useActions, useSnapshot } from "../../state/store";
import { Button } from "../../ui/Button";
import { RowGroup } from "../../ui/RowGroup";
import { SheetScreen } from "../../ui/SheetScreen";
import { Txt } from "../../ui/Text";
import { TextField } from "../../ui/TextField";
import { SPACE } from "../../ui/theme";
import { useToast } from "../../ui/Toast";
import { useAsyncAction } from "../../ui/useAsyncAction";
import { useLayout } from "../../ui/useLayout";
import { useNow } from "../model/useNow";
import { SET_UP_ON_PHONE_FIRST } from "../onboarding/joinText";
import { deviceWord } from "./deviceWord";
import { RelayDevices } from "./RelayDevices";
import { connectedText, RELAY_CONSENT_PARTS, RELAY_FAILURE_TEXT, relayConsentParts, relayDetail, relayLabel } from "./relayText";

/**
 * "Über unseren Server abgleichen" (`/abgleich`, docs/sync.md › The relay's switch). Not set up (or this device removed, its key
 * missing, its lone space ended): the consent, all of it before either button, then **Zustimmen und einrichten** where this device
 * can start a space and, with a code typed, **Zustimmen und verbinden**. Nothing goes to our server before one of them. The Windows
 * app can't start a space yet: it says where the code comes from and shows the consent of a device that joins. Set up: the
 * devices (`RelayDevices`); `?code=1` shows a code at once.
 */
export function RelaySheet() {
  const { code: codeParam } = useLocalSearchParams<{ code?: string }>();
  const { settings, demo } = useSnapshot();
  const actions = useActions();
  const toast = useToast();
  const { today } = useNow();
  const { pad } = useLayout();
  const device = deviceWord();
  const label = relayLabel(device);
  const relay = settings.relay;
  const setUp = relay.on && relayDetail(relay, demo, device, today).end === null;
  const [justSetUp, setJustSetUp] = useState(false);
  const [typed, setTyped] = useState("");
  const { busy, run, alive } = useAsyncAction<"create" | "join">();
  const [problem, setProblem] = useState<string | null>(null);
  const close = () => (router.canGoBack() ? router.back() : router.replace("/einstellungen/daten"));
  const complete = readJoinCode(typed).kind === "ok";
  const pc = desktopScreens();

  if (setUp && !demo) {
    return (
      <SheetScreen title="Deine Geräte">
        <RelayDevices label={label} codeAtOnce={codeParam === "1" || justSetUp} />
      </SheetScreen>
    );
  }

  const create = async () => {
    if (demo || busy) return;
    setProblem(null);
    // Before the action: the snapshot that shows the devices arrives with its answer, and the code shows only if asked at once.
    setJustSetUp(true);
    const done = await run("create", () => actions.setUpRelay(label)).catch(() => null);
    if (!alive() || (done && !done.ran)) return;
    const outcome = done ? done.value : ({ kind: "failed", reason: "offline" } as const);
    if (outcome.kind === "failed") {
      setJustSetUp(false);
      return setProblem(RELAY_FAILURE_TEXT[outcome.reason]);
    }
    toast({ text: "Eingerichtet. Verbinde jetzt dein anderes Gerät." });
  };
  const join = async () => {
    if (demo || busy) return;
    setProblem(null);
    const done = await run("join", () => actions.joinRelay(typed, label)).catch(() => null);
    if (!alive() || (done && !done.ran)) return;
    const outcome = done ? done.value : ({ kind: "failed", reason: "offline" } as const);
    if (outcome.kind === "failed") return setProblem(RELAY_FAILURE_TEXT[outcome.reason]);
    toast({ text: connectedText(outcome.by) });
    close();
  };

  return (
    <SheetScreen title="Über unseren Server" closeLabel="Abbrechen" keyboard>
      <Txt variant="body" style={{ paddingHorizontal: pad }}>
        {pc ? SET_UP_ON_PHONE_FIRST : "Deine Daten gehen Ende-zu-Ende verschlüsselt über unseren Server an deine anderen Geräte, auch an deinen Windows-PC."}
      </Txt>
      {(pc ? relayConsentParts("joins") : RELAY_CONSENT_PARTS).map((part) => (
        <RowGroup key={part.label} label={part.label}>
          <View style={{ padding: pad }}>
            <Txt variant="body" selectable>
              {part.text}
            </Txt>
          </View>
        </RowGroup>
      ))}
      <View style={styles.form}>
        {demo ? (
          <Txt variant="body" tone="muted">
            {RELAY_FAILURE_TEXT.demo}
          </Txt>
        ) : null}
        {relay.canCreate ? (
          <Button label="Zustimmen und einrichten" variant="main" wide busy={busy === "create"} disabled={demo || busy !== null} onPress={() => void create()} />
        ) : null}
        <TextField
          label="Code von deinem anderen Gerät"
          value={typed}
          onChangeText={setTyped}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          placeholder="K7Q2M 9XH4T 3RW8B ZP6NA"
          returnKeyType="go"
          editable={!demo}
          problem={problem}
        />
        <Button
          label="Zustimmen und verbinden"
          variant={relay.canCreate ? "normal" : "main"}
          wide
          busy={busy === "join"}
          disabled={demo || !complete || busy !== null}
          onPress={() => void join()}
        />
      </View>
    </SheetScreen>
  );
}

const styles = StyleSheet.create({
  form: { gap: SPACE.l },
});
