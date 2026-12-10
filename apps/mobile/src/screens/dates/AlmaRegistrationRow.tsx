import { SwitchRow } from "../../ui/SwitchRow";
import { useNow } from "../model/useNow";
import { almaRegistrationDetail, type AlmaRegistration } from "./almaRegistration";
import { useAlmaSwitch } from "./useAlmaSwitch";

/**
 * "In Alma angemeldet" on an exam's page: the student records their registration in Alma, and the module turns "angemeldet".
 * What the module was before the switch went on is kept for this visit, so switching off again puts back exactly that.
 */
export function AlmaRegistrationRow({ registration }: { registration: AlmaRegistration }) {
  const { today } = useNow();
  const toggle = useAlmaSwitch();
  return (
    <SwitchRow
      title="In Alma angemeldet"
      detail={almaRegistrationDetail(registration, today)}
      value={registration.on}
      onChange={(on) => toggle(registration.code, registration.sitting, on, registration.mainExamAhead)}
    />
  );
}
