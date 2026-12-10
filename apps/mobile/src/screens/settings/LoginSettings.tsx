import { router } from "expo-router";
import type { ConnectionsSnapshot } from "../../state/connections";
import { useActions, useSnapshot } from "../../state/store";
import { LOGIN_STATE_WORD, consentDetailText } from "../../ui/labels";
import { RowGroup } from "../../ui/RowGroup";
import { SettingRow } from "./SettingRow";

/** The login row's second line: what it does, or what is wrong with the stored login. */
function loginDetail(login: ConnectionsSnapshot["uniLogin"]): string {
  switch (login.state) {
    case "rejected":
      return "Uni-Login abgelehnt, bitte neu verbinden";
    case "paused":
      return "Unklare Antwort der Uni, neuer Versuch später";
    case "interactive":
      return login.interactive === "mfa" ? "Zweiter Faktor wird noch nicht unterstützt" : consentDetailText();
    default:
      return "Lädt Unterlagen, Kalender und Stundenplan";
  }
}

/**
 * Uni-Login: the account (its user name once stored), its state and what it does or what is wrong, opening the sheet with the
 * form or "Abmelden"; in the demo also "Demo beenden", which signs the demo student out.
 */
export function LoginSettings() {
  const { connections, demo } = useSnapshot();
  const actions = useActions();
  const login = connections.uniLogin;
  const problem = login.state === "rejected" || login.state === "interactive" || login.state === "paused";
  return (
    <>
      <RowGroup>
        <SettingRow
          symbol="key"
          title={login.stored && login.userName ? login.userName : "Uni-Login"}
          detail={loginDetail(login)}
          state={LOGIN_STATE_WORD[login.state]}
          tone={problem ? "warn" : login.state === "none" ? "accent" : "muted"}
          active={login.state !== "none"}
          onPress={() => router.push("/uni-login")}
        />
      </RowGroup>
      {demo ? (
        <RowGroup>
          <SettingRow symbol="xmark.circle" title="Demo beenden" detail="Löscht die Daten der Demo" onPress={() => void actions.removeUniLogin()} chevron={false} />
        </RowGroup>
      ) : null}
    </>
  );
}
