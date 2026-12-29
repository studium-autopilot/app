import type { MailSummary } from "@studium-autopilot/uni";
import { router } from "expo-router";
import { useMemo, useRef } from "react";
import { showActionSheet } from "../../ui";
import { rowTitle, type RowActions } from "./MailRow";
import type { MailActions } from "./useMailActions";

/** Opens the sheet for an answer to a mail, which it reads itself where the mail wasn't opened before. */
export const answerMail = (mail: Pick<MailSummary, "folder" | "uid">, modus: "antworten" | "allen" | "weiterleiten") =>
  router.push({ pathname: "/mail-neu", params: { modus, ordner: mail.folder, uid: String(mail.uid) } });

export const editDraft = (mail: Pick<MailSummary, "folder" | "uid">) =>
  router.push({ pathname: "/mail-neu", params: { modus: "entwurf", ordner: mail.folder, uid: String(mail.uid) } });

/**
 * A row's tap, swipes and menu. One object for as long as the list lives: the rows are memoised, and new handlers with every
 * change would draw five hundred of them again.
 */
export function useRowActions(now: {
  actions: MailActions;
  open: (mail: MailSummary) => void;
  toggle: (mail: MailSummary) => void;
  /** Starts picking with this mail. */
  pick: (mail: MailSummary) => void;
  /** The mail left the list or is unread again: it closes where it stands beside the list. */
  close: (mail: MailSummary) => void;
}): RowActions {
  const latest = useRef(now);
  latest.current = now;
  return useMemo(() => {
    const remove = (mail: MailSummary) => {
      const { actions, close } = latest.current;
      close(mail);
      void (mail.folder === "trash" ? actions.move([mail], "inbox") : actions.remove([mail]));
    };
    const setSeen = (mail: MailSummary, seen: boolean) => {
      // Open, it would be read again.
      if (!seen) latest.current.close(mail);
      void latest.current.actions.mark([mail], "seen", seen);
    };
    return {
      open: (mail) => (mail.folder === "drafts" ? editDraft(mail) : latest.current.open(mail)),
      toggle: (mail) => latest.current.toggle(mail),
      remove,
      setSeen,
      menu(mail) {
        const { actions, pick, close } = latest.current;
        const written = mail.folder === "sent" || mail.folder === "drafts";
        const draft = mail.folder === "drafts";
        const trash = mail.folder === "trash";
        const entries: { label: string; run: () => void; destructive?: boolean }[] = [
          ...(draft
            ? [{ label: "Bearbeiten", run: () => editDraft(mail) }]
            : [
                { label: "Antworten", run: () => answerMail(mail, "antworten") },
                { label: "Weiterleiten", run: () => answerMail(mail, "weiterleiten") },
              ]),
          ...(written
            ? []
            : [
                {
                  label: mail.seen ? "Als ungelesen markieren" : "Als gelesen markieren",
                  run: () => setSeen(mail, !mail.seen),
                },
              ]),
          {
            label: mail.flagged ? "Markierung entfernen" : "Markieren",
            run: () => void actions.mark([mail], "flagged", !mail.flagged),
          },
          { label: "Verschieben …", run: () => actions.moveSomewhere([mail], () => close(mail)) },
          { label: "Auswählen", run: () => pick(mail) },
          trash
            ? { label: "In den Eingang zurückholen", run: () => remove(mail) }
            : { label: "Löschen", run: () => remove(mail), destructive: true },
        ];
        const last = entries.length - 1;
        showActionSheet(
          {
            title: rowTitle(mail),
            options: [...entries.map((entry) => entry.label), "Abbrechen"],
            cancelButtonIndex: entries.length,
            ...(entries[last]?.destructive ? { destructiveButtonIndex: last } : {}),
          },
          (index) => entries[index]?.run(),
        );
      },
    };
  }, []);
}
