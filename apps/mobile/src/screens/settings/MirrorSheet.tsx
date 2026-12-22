import { router } from "expo-router";
import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import type { MirrorCheck } from "../../state/mirror";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { useAsyncAction } from "../../runtime/useAsyncAction";
import { Button, RowGroup, SheetScreen, SPACE, TextField, Txt, useLayout, useToast } from "../../ui";
import { CHECK_TEXT, MIRROR_CONSENT_PARTS, MIRROR_DEMO_TEXT } from "./mirrorText";

/**
 * "Eigener Server" (`/eigener-server`, docs/mirror.md › The app side): the consent, all of it before the button, then the WebDAV
 * folder's address, user name and password. "Verbindung prüfen" tries them without storing anything; "Zustimmen und einschalten"
 * checks them again and only then stores them and starts copying. Set up already, the same fields change the server ("Sichern"),
 * and "Server entfernen" forgets it on this device.
 */
export function MirrorSheet() {
  const { mirror, demo } = useSnapshotSelector((s) => ({ mirror: s.mirror, demo: s.demo }), shallowEqual);
  const actions = useActions();
  const toast = useToast();
  const { pad } = useLayout();
  const [address, setAddress] = useState(mirror.address ?? "");
  const [user, setUser] = useState(mirror.user ?? "");
  const [password, setPassword] = useState("");
  const { busy, run: runAction, alive } = useAsyncAction<"check" | "save">();
  const [result, setResult] = useState<MirrorCheck | null>(null);
  const close = () => (router.canGoBack() ? router.back() : router.replace("/einstellungen/daten"));
  const login = { address: address.trim(), user: user.trim(), password };
  // Nothing leaves in demo mode (docs/mirror.md): the demo's documents are invented and its student is no one's.
  const complete = !demo && Boolean(login.address && login.user && login.password);

  const run = async (kind: "check" | "save") => {
    if (demo) return;
    setResult(null);
    const done = await runAction(kind, () =>
      kind === "check" ? actions.mirror.checkMirrorLogin(login) : actions.mirror.enableMirror(login),
    );
    if (!done.ran || !alive()) return;
    const outcome = done.value;
    if (kind === "save" && (outcome === "ok" || outcome === "other-device")) {
      toast({
        text: outcome === "ok" ? "Eingeschaltet. Die App kopiert deine Unterlagen." : CHECK_TEXT["other-device"],
      });
      close();
      return;
    }
    setResult(outcome);
  };
  const forget = () =>
    Alert.alert(
      "Server entfernen?",
      "Adresse, Benutzername und Passwort gehen von diesem Gerät. Die Kopie auf dem Server bleibt.",
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Entfernen",
          style: "destructive",
          onPress: () =>
            void runAction("save", () => actions.mirror.forgetMirror()).then((done) => {
              if (!done.ran || !alive()) return;
              toast({ text: "Server entfernt." });
              close();
            }),
        },
      ],
    );

  return (
    <SheetScreen title="Eigener Server" closeLabel="Abbrechen" keyboard>
      {mirror.setUp ? null : (
        <>
          <Txt variant="body" style={{ paddingHorizontal: pad }}>
            Die App kopiert deine Unterlagen aus ILIAS auf einen WebDAV-Server, der dir gehört, etwa deinen eigenen VPS.
            Ein Programm dort gibt sie deinem KI-Assistenten.
          </Txt>
          {MIRROR_CONSENT_PARTS.map((part) => (
            <RowGroup key={part.label} label={part.label}>
              <View style={{ padding: pad }}>
                <Txt variant="body" selectable>
                  {part.text}
                </Txt>
              </View>
            </RowGroup>
          ))}
        </>
      )}
      <View style={styles.form}>
        {demo ? (
          <Txt variant="body" tone="muted">
            {MIRROR_DEMO_TEXT}
          </Txt>
        ) : null}
        <TextField
          label="Adresse"
          editable={!demo}
          value={address}
          onChangeText={setAddress}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          textContentType="URL"
          placeholder="https://dav.example.org/ablage"
          returnKeyType="next"
        />
        <TextField
          label="Benutzername"
          value={user}
          onChangeText={setUser}
          editable={!demo}
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="username"
          autoComplete="username"
          returnKeyType="next"
        />
        <TextField
          label={mirror.setUp ? "Passwort (neu eingeben)" : "Passwort"}
          value={password}
          onChangeText={setPassword}
          editable={!demo}
          secureTextEntry
          textContentType="password"
          autoComplete="password"
          returnKeyType="go"
          problem={result && result !== "ok" ? CHECK_TEXT[result] : null}
        />
        {result === "ok" ? (
          <Txt variant="meta" tone="muted">
            {CHECK_TEXT.ok}
          </Txt>
        ) : null}
        <Button
          label={mirror.setUp ? "Sichern" : "Zustimmen und einschalten"}
          variant="main"
          wide
          busy={busy === "save"}
          disabled={!complete || busy !== null}
          onPress={() => void run("save")}
        />
        <Button
          label="Verbindung prüfen"
          wide
          busy={busy === "check"}
          disabled={!complete || busy !== null}
          onPress={() => void run("check")}
        />
      </View>
      {mirror.setUp ? (
        <Button label="Server entfernen" variant="quiet" destructive disabled={busy !== null} onPress={forget} />
      ) : null}
    </SheetScreen>
  );
}

const styles = StyleSheet.create({
  form: { gap: SPACE.l },
});
