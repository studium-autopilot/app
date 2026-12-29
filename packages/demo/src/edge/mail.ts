/**
 * The mail `saMail=edge` adds to the demo Postfach (web harness only): no sender, as a mail whose From
 * the server can't read arrives, a mailto link with subject and text, which opens a new mail in the app, and a picture in its text. Invented, example.org.
 */
import type { DemoMail } from "../mail/mails";
import { DEMO_STUDENT } from "../mail/mails";

/** Five bars, 240 × 120. */
const CHART =
  "iVBORw0KGgoAAAANSUhEUgAAAPAAAAB4CAIAAABD1OhwAAABqUlEQVR42u3Xwa2FMAxFwfRFOTSRIqiVLVJW6SEKwsaDzv4KPO9L" +
  "v43nln5T8wkEtAS0BLQEtICWgJaAloCWgBbQEtAS0BLQEtACWgJaAlpLHee1PaAFNNACGmgBDTTQQAtooAU00AIaaAENNNBAC2ig" +
  "BTTQAhpoAQ000EAL6HQ/J6CBBlpAAy2ggRbQZUBX/k8faKCBBtpRvTvQQAMNNNBAAw000EADDbSjeneggQYaaKCBBhpooIEGGmhH" +
  "9e5AAw000EADDXSpowINNFJAA20daKCtAw20daCRAhpopIAG2jrQQFsHGmjrQCMFNNBIAQ20daCBtg60o1r/BLSjWgfaUa0Dbd06" +
  "0NaBBto60I5qHWhHtQ60detAWwfaZ7UOtKNaB9pRrQNtHWigrQPts1oH2lGtA+2o1oG2DjTQ1oH2Wa0D7ajWgXZU60BbBxpo60D7" +
  "rNaBdlTrQFu3DrR1oIG2DrTPah1oR7UOtHXrQFsHGmjrQDuqdaAd1TrQ1q0DbR1ooK0D7ajW84HuHk+A5/W/0FK0gBbQEtAS0BLQ" +
  "AloCWgJaAloCWhWb49U1XXTDtfMAAAAASUVORK5CYII=";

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
        {
          text: "sekretariat@wiwi.example.org",
          href: "mailto:sekretariat@wiwi.example.org?subject=Hausarbeit%20B110&body=Guten%20Tag%2C",
        },
        { text: "." },
      ],
    },
  ],
  picture: { fileName: "Notenverteilung.png", png: CHART },
};
