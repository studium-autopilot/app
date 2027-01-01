import type { Mailbox, MailMessage } from "@studium-autopilot/uni";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { useActions } from "../../state/store";
import { SheetScreen, Txt } from "../../ui";
import { ComposeForm } from "./ComposeForm";
import { composeMode, startFields, type ComposeMode } from "./composeFields";
import { composeView } from "./composeView";
import { failureText } from "./mailFailureText";
import { folderOf } from "./mailFolders";
import { openedMail, openMail } from "./mailSession";
import { useMailAccess } from "./useMailAccess";

const TITLE: Readonly<Record<ComposeMode, string>> = {
  neu: "Neue Mail",
  antworten: "Antworten",
  allen: "Allen antworten",
  weiterleiten: "Weiterleiten",
  entwurf: "Entwurf",
};

/** What must be known before the first letter is typed: a signature or a quote that came later would move the text. */
interface Ready {
  mailbox: Mailbox;
  account: string;
  original: MailMessage | null;
  signature: string | null;
  from: string | null;
}

/**
 * Neue Mail, Antworten, Allen antworten, Weiterleiten, or a draft taken up again. The mail it answers was usually opened a moment
 * ago; from a list's menu or after the Windows app reloaded it is read here. Without it there is no form: an answer without the
 * mail it answers, or a draft shown empty, would lose what the student counts on.
 */
export function ComposeSheet() {
  const params = useLocalSearchParams<{
    modus?: string;
    ordner?: string;
    uid?: string;
    an?: string;
    kopie?: string;
    blindkopie?: string;
    betreff?: string;
    text?: string;
  }>();
  const mode = composeMode(params.modus);
  const folder = folderOf(params.ordner);
  const uid = Number(params.uid);
  const access = useMailAccess();
  const actions = useActions();
  const { mailbox, account } = access?.kind === "ready" ? access : { mailbox: null, account: "" };
  const [ready, setReady] = useState<Ready | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    // Read once: asked again after another login, the number would open (and mark read) a mail of that account.
    if (!mailbox || ready) return;
    let current = true;
    const read = async (): Promise<MailMessage | string | null> => {
      if (mode === "neu") return null;
      const known = openedMail(mailbox, folder, uid);
      if (known) return known;
      if (!Number.isInteger(uid) || uid <= 0) return "Diese Mail gibt es nicht mehr.";
      const result = await openMail(mailbox, folder, uid);
      return result.kind === "ok" ? result.value : (failureText(result) ?? "Die Uni hat deinen Uni-Login abgelehnt.");
    };
    void Promise.all([read(), actions.mail.mailSignature(), actions.mail.mailFrom()])
      .then(([original, signature, from]) => {
        if (!current) return;
        if (typeof original === "string") return setProblem(original);
        // Saved again, only its beginning would be left.
        if (mode === "entwurf" && original?.truncated)
          return setProblem("Dieser Entwurf ist zu lang für die App. Schreib ihn im Webmail der Uni weiter.");
        // A draft goes out from the address it was written with.
        const stored = mode === "entwurf" && original?.summary.from ? original.summary.from.address : null;
        setReady({ mailbox, account, original, signature, from: stored ?? from });
      })
      .catch(() => current && setProblem("Der Mailserver der Uni ist gerade nicht erreichbar."));
    return () => {
      current = false;
    };
  }, [mailbox, account, ready, actions, mode, folder, uid]);

  const { an = "", kopie = "", blindkopie = "", betreff = "", text = "" } = params;
  const fields = useMemo(
    () =>
      ready &&
      startFields(
        mode,
        ready.original,
        { to: an, cc: kopie, bcc: blindkopie, subject: betreff, text },
        ready.signature,
      ),
    [ready, mode, an, kopie, blindkopie, betreff, text],
  );
  const view = composeView(ready, access, problem);
  if (view.kind === "form" && ready && fields)
    return (
      <ComposeForm
        mailbox={view.mailbox}
        otherAccount={view.otherAccount}
        original={ready.original}
        from={ready.from}
        title={TITLE[mode]}
        mode={mode}
        start={fields}
      />
    );
  return (
    <SheetScreen title={TITLE[mode]} closeLabel="Abbrechen">
      <Txt tone={view.kind === "problem" ? "warn" : "muted"}>{view.kind === "form" ? "" : view.text}</Txt>
    </SheetScreen>
  );
}
