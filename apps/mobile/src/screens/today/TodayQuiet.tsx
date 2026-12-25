import { Txt } from "../../ui";
import { AssistantChangesLine } from "../learning/AssistantChangesLine";
import { VpnNotice } from "../shared/VpnNotice";
import { AssistantReminder } from "./AssistantReminder";

/** Heute's quiet notices under what comes next: the VPN, the assistant's changes and reminder, a line about the central data. */
export function TodayQuiet({ central }: { central: string | null }) {
  return (
    <>
      <VpnNotice />
      <AssistantChangesLine />
      <AssistantReminder />
      {central ? (
        <Txt variant="meta" tone="muted">
          {central}
        </Txt>
      ) : null}
    </>
  );
}
