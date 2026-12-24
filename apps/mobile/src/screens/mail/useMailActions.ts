import type { Mailbox, MailSummary } from "@studium-autopilot/uni";
import { useToast } from "../../ui";
import { deleteMail, markMail, restoreMail, type Deleted } from "./mailChanges";
import { deleteFailureText, markFailureText, restoreFailureText } from "./mailFailureText";

/**
 * What a mail page's buttons do, with what the student is told. Deleting closes the mail at once; only the server's answer says
 * "In den Papierkorb verschoben", with "Rückgängig" beside it.
 */
export function useMailActions(mailbox: Mailbox, close: () => void) {
  const toast = useToast();
  const takeBack = async (deleted: Deleted) => {
    const result = await restoreMail(mailbox, deleted);
    if (result.kind !== "ok") toast({ text: restoreFailureText(result) });
  };
  return {
    remove(mail: MailSummary): void {
      close();
      void deleteMail(mailbox, mail).then((result) => {
        if (result.kind !== "ok") return toast({ text: deleteFailureText(result) });
        const deleted = result.value;
        toast({
          text: "In den Papierkorb verschoben.",
          ...(deleted ? { action: { label: "Rückgängig", onPress: () => void takeBack(deleted) } } : {}),
        });
      });
    },
    /** Closes the mail, or it would be read again; the list shows its dot. */
    markUnread(mail: MailSummary): void {
      close();
      void markMail(mailbox, mail, "seen", false).then(
        (result) => result.kind !== "ok" && toast({ text: markFailureText(result) }),
      );
    },
    /** Whether the server did it. */
    async setFlagged(mail: MailSummary, on: boolean): Promise<boolean> {
      const result = await markMail(mailbox, mail, "flagged", on);
      if (result.kind !== "ok") toast({ text: markFailureText(result) });
      return result.kind === "ok";
    },
  };
}
