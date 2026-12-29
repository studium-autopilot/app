import type { Mailbox, MailFolder, MailSummary } from "@studium-autopilot/uni";
import { useMemo } from "react";
import { showActionSheet, useToast } from "../../ui";
import { markAllSeen, markMails, moveMails, restoreMails, type Moved } from "./mailChanges";
import { markFailureText, moveFailureText, restoreFailureText } from "./mailFailureText";
import { folderName, moveTargets } from "./mailFolders";
import { mailStore } from "./mailStore";
import { movedText } from "./mailText";

export type MailActions = ReturnType<typeof useMailActions>;

/**
 * What the Postfach's buttons, swipes and menus do with one mail or several of a folder, with what the student is told. The
 * lists change at once; only the server's answer says "In den Papierkorb verschoben", with "Rückgängig" beside it.
 */
export function useMailActions(mailbox: Mailbox | null) {
  const toast = useToast();
  return useMemo(() => {
    const names = () => mailStore().folders;
    const takeBack = async (moved: Moved) => {
      if (!mailbox) return;
      const result = await restoreMails(mailbox, moved);
      if (result.kind !== "ok")
        toast({ text: restoreFailureText(result, folderName(moved.undo.at, names()), moved.mails.length) });
    };
    const move = async (mails: readonly MailSummary[], to: MailFolder): Promise<void> => {
      if (!mailbox || !mails.length) return;
      const place = to === "trash" ? null : folderName(to, names());
      const result = await moveMails(mailbox, mails, to);
      if (result.kind !== "ok") return toast({ text: moveFailureText(result, place, mails.length) });
      const moved = result.value;
      toast({
        text: movedText(moved?.mails.length ?? mails.length, place),
        ...(moved ? { action: { label: "Rückgängig", onPress: () => void takeBack(moved) } } : {}),
      });
    };
    /** Whether the server did it. */
    const mark = async (mails: readonly MailSummary[], flag: "seen" | "flagged", on: boolean): Promise<boolean> => {
      if (!mailbox) return false;
      const result = await markMails(mailbox, mails, flag, on);
      if (result.kind !== "ok") toast({ text: markFailureText(result) });
      return result.kind === "ok";
    };
    return {
      move,
      mark,
      remove: (mails: readonly MailSummary[]) => move(mails, "trash"),
      /** Asks where to, then moves; `before` runs once the student chose (the mail's page closes). */
      moveSomewhere(mails: readonly MailSummary[], before?: () => void): void {
        const [first] = mails;
        if (!first) return;
        const targets = moveTargets(first.folder, names());
        if (!targets.length)
          return toast({ text: names() ? "Es gibt keinen anderen Ordner." : "Die Ordner sind noch nicht geladen." });
        showActionSheet(
          {
            title: mails.length > 1 ? `${mails.length} Mails verschieben nach` : "Verschieben nach",
            options: [...targets.map((folder) => folderName(folder, names())), "Abbrechen"],
            cancelButtonIndex: targets.length,
          },
          (index) => {
            const target = targets[index];
            if (!target) return;
            before?.();
            void move(mails, target);
          },
        );
      },
      async allSeen(folder: MailFolder, shown: readonly MailSummary[]): Promise<void> {
        if (!mailbox) return;
        const result = await markAllSeen(mailbox, folder, shown);
        if (result.kind !== "ok") toast({ text: markFailureText(result) });
      },
    };
  }, [mailbox, toast]);
}
