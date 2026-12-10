import { readJoinCode } from "@studium-autopilot/relay";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useActions } from "../../state/store";
import { Button } from "../../ui/Button";
import { RowGroup } from "../../ui/RowGroup";
import { SheetScreen } from "../../ui/SheetScreen";
import { Txt } from "../../ui/Text";
import { TextField } from "../../ui/TextField";
import { SPACE } from "../../ui/theme";
import { useToast } from "../../ui/Toast";
import { useLayout } from "../../ui/useLayout";
import { relayConsentParts, relayLabel } from "../settings/relayText";
import { CODE_HINT, SET_UP_ON_PHONE_FIRST, joinAnswerText } from "./joinText";
import { goBack } from "../../ui/navigation";
import { useAsyncAction } from "../../ui/useAsyncAction";

const CONSENT = relayConsentParts("joins");

/**
 * The Windows app's "Mit deinen Geräten verbinden" (`/verbinden`, from the welcome's "Ich nutze die App schon auf einem anderen
 * Gerät"): where the code comes from, the relay's consent for a device that joins, all of it before the button, then the code
 * field, which takes a pasted code in any spelling the other device's could become (`readJoinCode`), and "Zustimmen und
 * verbinden", the store's join (the main process keeps the keys). The first sync follows within 10 s: when it brings a finished
 * first start, the app opens on Heute; otherwise the sheet closes and the first start goes on.
 */
export function JoinSheet() {
  const { pad } = useLayout();
  const actions = useActions();
  const toast = useToast();
  const [code, setCode] = useState("");
  const { busy: running, run } = useAsyncAction();
  const busy = running !== null;
  const [answer, setAnswer] = useState<string | null>(null);
  const shown = useRef(true);
  useEffect(() => () => void (shown.current = false), []);
  const read = readJoinCode(code);
  // Only once it is long enough to be meant as one: no hint while the student types.
  const typed = code.replace(/[\s-]/g, "").length;
  const hint = read.kind === "invalid" && (read.reason === "character" || typed > 20) ? CODE_HINT : null;

  const connect = async () => {
    if (read.kind !== "ok" || busy) return;
    setAnswer(null);
    const done = await run("run", () => actions.joinRelay(code, relayLabel("PC"))).catch(() => null);
    // A profile from the other devices ended the first start: the router left this sheet already.
    if (!shown.current || (done && !done.ran)) return;
    const outcome = done ? done.value : ({ kind: "failed", reason: "offline" } as const);
    if (outcome.kind === "failed") return setAnswer(joinAnswerText(outcome));
    toast({ text: joinAnswerText(outcome) });
    goBack();
  };

  return (
    <SheetScreen title="Mit deinen Geräten verbinden" closeLabel="Abbrechen" keyboard>
      <Txt variant="body" style={{ paddingHorizontal: pad }}>
        {SET_UP_ON_PHONE_FIRST}
      </Txt>
      {CONSENT.map((part) => (
        <RowGroup key={part.label} label={part.label}>
          <View style={{ padding: pad }}>
            <Txt variant="body" selectable>
              {part.text}
            </Txt>
          </View>
        </RowGroup>
      ))}
      <View style={styles.form}>
        <TextField
          label="Code"
          value={code}
          onChangeText={(text) => {
            setCode(text);
            setAnswer(null);
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          spellCheck={false}
          placeholder="K7Q2M 9XH4T 3RW8B ZP6NA"
          returnKeyType="go"
          onSubmitEditing={() => void connect()}
          problem={hint}
        />
        <Button label="Zustimmen und verbinden" variant="main" wide busy={busy} disabled={read.kind !== "ok" || busy} onPress={() => void connect()} />
        {answer ? (
          <Txt variant="meta" tone="muted">
            {answer}
          </Txt>
        ) : null}
      </View>
    </SheetScreen>
  );
}

const styles = StyleSheet.create({
  form: { gap: SPACE.l },
});
