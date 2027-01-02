import { loginLock } from "../../runtime/loginLock";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { LockCard, useToast } from "../../ui";
import { planElsewhere } from "../model/planElsewhere";

/**
 * Heute without a working Uni-Login: the way to it (UI review 22.12.: Heute never asked for it). "Später" puts the card away for
 * good, unlike the assistant's: the student has then declined twice, in the setup and here, and every page that needs the login
 * still shows its own card. A login the university refused has no "Später": what the student sees is going stale.
 */
export function LoginCard() {
  const { uniLogin, putAway } = useSnapshotSelector(
    (s) => ({ uniLogin: s.connections.uniLogin, putAway: s.settings.loginCardPutAway }),
    shallowEqual,
  );
  const catalog = useSnapshotSelector((s) => s.study.catalog);
  const { timetable, partner } = planElsewhere(catalog);
  const actions = useActions();
  const toast = useToast();
  const lock = loginLock(uniLogin);
  if (!lock || (lock === "none" && putAway)) return null;
  const later = () => {
    void actions.settings.putAwayLoginCard();
    toast({ text: "Jederzeit unter Einstellungen › Uni-Login." });
  };
  return (
    <LockCard
      title="Mit der Uni verbinden"
      text={`Mit deinem Uni-Login kommen Abgaben und Unterlagen aus ${partner ? "dem Tübinger ILIAS" : "ILIAS"}${timetable ? "" : " und dein Stundenplan aus Alma"} dazu.`}
      lock={lock}
      onLater={lock === "none" ? later : undefined}
    />
  );
}
