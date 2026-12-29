import type { Mailbox } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import type { MailAccess } from "../../services/mail";
import { composeView } from "./composeView";

const mailbox = {} as Mailbox;
const refused = { kind: "refused" } as MailAccess;

describe("the sheet of a new mail", () => {
  it("keeps the form when the university refuses the login while the student writes", () => {
    expect(composeView({ mailbox }, refused, null)).toEqual({ kind: "form", mailbox });
    expect(composeView({ mailbox }, null, "Der Mailserver ist weg.").kind).toBe("form");
  });

  it("sends through the mailbox of a login that works again", () => {
    const again = {} as Mailbox;
    const view = composeView({ mailbox }, { kind: "ready", mailbox: again } as MailAccess, null);
    expect(view.kind === "form" && view.mailbox).toBe(again);
  });

  it("says what is missing before there is a form", () => {
    expect(composeView(null, refused, null)).toEqual({
      kind: "waiting",
      text: "Zum Schreiben braucht die App deinen Uni-Login.",
    });
    expect(composeView(null, null, null)).toEqual({ kind: "waiting", text: "Lädt …" });
    expect(composeView(null, null, "Diese Mail gibt es nicht mehr.").kind).toBe("problem");
  });
});
