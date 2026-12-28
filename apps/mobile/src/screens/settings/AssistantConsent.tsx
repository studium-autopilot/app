import { Txt, useLayout } from "../../ui";
import { ConsentRows } from "./ConsentRows";
import { CONSENT_GROUPS, CONSENT_LEAD } from "./consentText";

/**
 * The assistants' consent (`consentText.ts`): on the sheets before the button, and read-only from Einstellungen › KI-Assistenten ›
 * "Was dein Assistent darf".
 */
export function AssistantConsent() {
  const { pad } = useLayout();
  return (
    <>
      <Txt variant="body" style={{ paddingHorizontal: pad }}>
        {CONSENT_LEAD}
      </Txt>
      <ConsentRows groups={CONSENT_GROUPS} />
    </>
  );
}
