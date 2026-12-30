/** What the sheet of a new mail shows. Pure; `ComposeSheet.tsx` reads what must be known first. */
import type { Mailbox } from "@studium-autopilot/uni";
import type { MailAccess } from "../../services/mail";

export type ComposeView =
  | { kind: "form"; mailbox: Mailbox }
  | { kind: "problem"; text: string }
  | { kind: "waiting"; text: string };

/**
 * Once there is a form (`ready`: the mailbox it began with) it stays, also when the university refuses the login meanwhile: what
 * was typed must not go with it. A login that works again brings the mailbox it sends through.
 */
export function composeView(
  ready: { mailbox: Mailbox } | null,
  access: MailAccess | null,
  problem: string | null,
): ComposeView {
  if (ready) return { kind: "form", mailbox: access?.kind === "ready" ? access.mailbox : ready.mailbox };
  return problem ? { kind: "problem", text: problem } : { kind: "waiting", text: waitingText(access) };
}

function waitingText(access: MailAccess | null): string {
  if (access?.kind === "no-module") return "Das Postfach kommt mit der nächsten App-Version.";
  if (access && access.kind !== "ready") return "Zum Schreiben braucht die App deinen Uni-Login.";
  return "Lädt …";
}
