/**
 * The mail `saMail=edge` adds to the demo Postfach (web harness only, docs/demo.md › Scenarios): no sender, as a mail whose From
 * the server can't read arrives, and a mailto link in its text, which opens a new mail in the app. Invented, example.org.
 */
import type { DemoMail } from "../mail/mails";
import { DEMO_STUDENT } from "../mail/mails";

export const EDGE_MAIL: DemoMail = {
  uid: 109,
  folder: "inbox",
  from: null,
  to: [DEMO_STUDENT],
  subject: "Rückfragen zur Hausarbeit",
  daysAgo: 1,
  minute: 18 * 60 + 40,
  seen: true,
  blocks: [
    { kind: "paragraph", spans: [{ text: "Hallo," }] },
    {
      kind: "paragraph",
      spans: [
        { text: "Fragen zur Hausarbeit bitte an " },
        { text: "sekretariat@wiwi.example.org", href: "mailto:sekretariat@wiwi.example.org" },
        { text: "." },
      ],
    },
  ],
};
