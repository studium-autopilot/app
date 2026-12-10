import { View } from "react-native";
import { RowGroup } from "../../ui/RowGroup";
import { Txt } from "../../ui/Text";
import { useLayout } from "../../ui/useLayout";
import { CONSENT_PARTS } from "./consentText";

/**
 * The consent (`consentText.ts`) as groups under their labels, each a paragraph in its frame; on the sheet before the button, and
 * read-only from Einstellungen › KI-Assistenten › "Was dein Assistent darf".
 */
export function AssistantConsent() {
  const { pad } = useLayout();
  return (
    <>
      {CONSENT_PARTS.map((part) => (
        <RowGroup key={part.label} label={part.label}>
          <View style={{ padding: pad }}>
            <Txt variant="body" selectable>
              {part.text}
            </Txt>
          </View>
        </RowGroup>
      ))}
    </>
  );
}
