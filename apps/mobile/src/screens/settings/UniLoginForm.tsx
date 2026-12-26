import { isDemoUsername } from "@studium-autopilot/demo";
import { ILIAS_ORIGIN } from "@studium-autopilot/uni";
import { useState, type ReactNode } from "react";
import { Linking, Platform, StyleSheet, View } from "react-native";
import type { LoginOutcome } from "../../state/connections";
import { useActions, useSnapshotSelector } from "../../state/store";
import { desktopScreens } from "../../native/desktopPlatform";
import { studentFolder } from "../../native/documentFiles";
import { folderChoice } from "../../native/folderChoice";
import { eduVpnLink, vpnLoginText } from "../../runtime/eduVpn";
import { useAsyncAction } from "../../runtime/useAsyncAction";
import { Button, Icon, ICON, passwordAutoComplete, SPACE, TextField, Txt, useTheme } from "../../ui";

type Problem = Exclude<LoginOutcome, "verified" | "demo"> | "no-folder" | "pick-folder";

/**
 * Nobody signs in while documents have no place other apps reach. On Android they go only into the folder the student picked
 * (`folderChoice`), the demo's too: without its grant, "pick-folder". A binary without the document-files module keeps its files
 * in memory (`expoDeps.ts`): there only the demo signs in, "no-folder".
 */
async function folderProblem(userName: string): Promise<Problem | null> {
  if (folderChoice) return (await folderChoice.state()).kind === "ready" ? null : "pick-folder";
  return Platform.OS !== "web" && studentFolder === null && !isDemoUsername(userName) ? "no-folder" : null;
}

/** One sentence per result, under the password field. */
const LOGIN_PROBLEM_TEXT: Readonly<Record<Problem, string>> = {
  rejected: "Uni-Login abgelehnt. Prüf Benutzername und Passwort.",
  incomplete: "Benutzername und Passwort eingeben.",
  unclear: "Die Uni hat nicht eindeutig geantwortet. Versuch es später noch einmal.",
  consent: "Die Uni möchte, dass du den Zugang einmal im Browser bestätigst.",
  mfa: "Der zweite Faktor wird noch nicht unterstützt.",
  down: "ILIAS ist gerade nicht erreichbar. Versuch es später noch einmal.",
  offline: "Keine Verbindung zum Internet.",
  "vpn-required": vpnLoginText(desktopScreens()),
  "no-folder":
    "Auf diesem Gerät kann die App deine Unterlagen noch in keinem Ordner ablegen, darum geht vorerst nur die Demo (Benutzername „demo“).",
  "pick-folder": "Wähl zuerst den Ordner für deine Unterlagen.",
};

/**
 * Where the password is kept and where it goes, before the student types it (Philip, 23.12.). True on every platform: sealed by
 * the Keychain, Android's Keystore or Windows' DPAPI (`native/expoSecrets.ts`, `apps/desktop/src/main/store/secrets.ts`), and
 * sent only to the university's login and mail servers.
 */
export const PASSWORD_PROMISE =
  "Dein Passwort wird verschlüsselt auf diesem Gerät gespeichert und nur an die Uni Tübingen gesendet.";

/** The login as parts a screen places itself: what happens with the password, the two fields, the way out of a problem, and what "Verbinden" needs. */
export interface UniLogin {
  fields: ReactNode;
  /** "In ILIAS öffnen" or the eduVPN app after the answer that needs it; null otherwise. */
  remedy: ReactNode;
  connect: { busy: boolean; disabled: boolean; onPress: () => void };
  /** The form's values, for a page that draws its own fields. */
  form: {
    userName: string;
    onUserName: (text: string) => void;
    password: string;
    onPassword: (text: string) => void;
    problem: string | null;
  };
  /** Fills in the Benutzername (Angaben from Obsidian); never a password. */
  prefill: (userName: string) => void;
}

interface LoginAtFirstStart {
  /** What must be done before the password leaves the device: the place for the documents stored. */
  before: () => Promise<void>;
}

/**
 * User name and password of the university, checked against its login before they are kept on this device. The first start
 * (`firstStart`) pins "Verbinden" as its step's button (`OnboardingScreen`) and has the promise under the password, where the
 * doubt arises; the sheet shows the form as a whole (`UniLoginForm`).
 */
export function useUniLogin(onDone: (outcome: LoginOutcome) => void, firstStart?: LoginAtFirstStart): UniLogin {
  const actions = useActions();
  const { colors } = useTheme();
  const initialUserName = useSnapshotSelector((s) => s.connections.uniLogin.userName ?? "");
  const [userName, setUserName] = useState(initialUserName);
  const [password, setPassword] = useState("");
  const { busy: running, run, alive } = useAsyncAction();
  const busy = running !== null;
  const [problem, setProblem] = useState<Problem | null>(null);
  const submit = async () => {
    // Return on the keyboard while the first sign-in runs would send the password twice.
    if (busy || !userName.trim() || !password) return;
    const missing = await folderProblem(userName);
    if (missing) {
      setPassword("");
      setProblem(missing);
      return;
    }
    setProblem(null);
    // The password leaves the field however the sign-in ends, a throw too.
    const done = await run("run", async () => {
      try {
        await firstStart?.before();
        return await actions.account.saveUniLogin(userName.trim(), password);
      } finally {
        if (alive()) setPassword("");
      }
    }).catch(() => null);
    if (!alive() || (done && !done.ran)) return;
    const outcome = done ? done.value : "unclear";
    if (outcome === "verified" || outcome === "demo") onDone(outcome);
    else setProblem(outcome);
  };
  const pickFolder = async () => {
    if ((await folderChoice?.pick())?.kind === "picked") setProblem(null);
  };
  return {
    fields: (
      <>
        {firstStart ? null : (
          <Txt variant="meta" tone="muted">
            {PASSWORD_PROMISE}
          </Txt>
        )}
        <TextField
          label="Benutzername"
          value={userName}
          onChangeText={setUserName}
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="username"
          autoComplete="username"
          placeholder="zxabc01"
          returnKeyType="next"
        />
        <TextField
          label="Passwort"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          textContentType="password"
          autoComplete={passwordAutoComplete(Platform.OS)}
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
          problem={problem ? LOGIN_PROBLEM_TEXT[problem] : null}
        />
        {firstStart ? (
          <View style={styles.promise}>
            <Icon name="lock.fill" size={ICON.symbol} color={colors.accentText} />
            <Txt variant="meta" style={styles.promiseText}>
              {PASSWORD_PROMISE}
            </Txt>
          </View>
        ) : null}
      </>
    ),
    remedy:
      problem === "consent" ? (
        <Button label="In ILIAS öffnen" icon="safari" wide onPress={() => void Linking.openURL(ILIAS_ORIGIN)} />
      ) : problem === "pick-folder" && folderChoice ? (
        <Button label="Ordner wählen" icon="folder" wide onPress={() => void pickFolder()} />
      ) : problem === "vpn-required" ? (
        <Button
          label={eduVpnLink(desktopScreens(), Platform.OS).label}
          icon="safari"
          wide
          onPress={() => void Linking.openURL(eduVpnLink(desktopScreens(), Platform.OS).url)}
        />
      ) : null,
    connect: { busy, disabled: !userName.trim() || !password, onPress: () => void submit() },
    form: {
      userName,
      onUserName: setUserName,
      password,
      onPassword: setPassword,
      problem: problem ? LOGIN_PROBLEM_TEXT[problem] : null,
    },
    prefill: setUserName,
  };
}

/** The login as one form: the fields, "Verbinden" under them, the way out of a problem. Leaving is the sheet's "Abbrechen". */
export function UniLoginForm({ onDone }: { onDone: (outcome: LoginOutcome) => void }) {
  const { fields, remedy, connect } = useUniLogin(onDone);
  return (
    <View style={styles.form}>
      {fields}
      <Button label="Verbinden" variant="main" wide {...connect} />
      {remedy}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: SPACE.l },
  promise: { flexDirection: "row", gap: SPACE.s },
  promiseText: { flex: 1 },
});
