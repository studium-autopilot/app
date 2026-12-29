import { describe, expect, it } from "vitest";
import { base64Encode, utf8Encode } from "./bytes";
import { fakeMail, fakeMailbox as setup, ok, TEXT_STRUCTURE } from "./testing";

const box = () => ({ INBOX: [1, 2, 3, 4, 5].map((uid) => fakeMail(uid, { flags: uid < 3 ? ["\\Seen"] : [] })) });

describe("filters and previews", () => {
  it("narrows a list and a search in the whole folder and pages through what passes", async () => {
    const { mailbox } = setup({ folders: box() });
    const first = ok(await mailbox.list("inbox", { count: 2, filter: "unread" }));
    expect([first.mails.map((mail) => mail.uid), first.total, first.unseen, first.older]).toEqual([[5, 4], 3, 3, 4]);
    const second = ok(await mailbox.list("inbox", { count: 2, filter: "unread", before: first.older }));
    expect([second.mails.map((mail) => mail.uid), second.older]).toEqual([[3], null]);
    expect(ok(await mailbox.list("inbox", { count: 2, filter: "flagged" })).mails).toEqual([]);
    expect(ok(await mailbox.search("inbox", "erika", { count: 9, filter: "unread" })).total).toBe(3);
  });

  it("reads the first words without marking a mail as read, whatever part and encoding they are in", async () => {
    const html = `("text" "html" ("charset" "utf-8") NIL NIL "base64" 400 5 NIL NIL NIL NIL)`;
    const folders = {
      INBOX: [
        fakeMail(1, { parts: { "1": "Hallo Max,=\r\n gr=C3=BC=C3=9F dich!\r\n\r\n> altes Zitat\r\n" } }),
        fakeMail(2, {
          bodystructure: `(${TEXT_STRUCTURE}${html} "alternative" ("boundary" "b") NIL NIL NIL)`,
          parts: { "1": "Kurz =\r\nund knapp" },
        }),
        fakeMail(3, {
          bodystructure: html,
          parts: { "1": base64Encode(utf8Encode("<style>p{color:red}</style><p>Neue <b>Datei</b> im Kurs</p>")) },
        }),
        fakeMail(4, { bodystructure: '("application" "pdf" NIL NIL NIL "base64" 1400 NIL NIL NIL NIL)', parts: {} }),
        fakeMail(6, {
          bodystructure:
            '("text" "plain" ("charset" "utf-8" "format" "flowed" "delsp" "yes") NIL NIL "7bit" 60 3 NIL NIL)',
          parts: { "1": "Interna \r\ntional" },
        }),
        fakeMail(5, {
          parts: {
            "1": "Am Montag passt es.\r\n\r\nOn Mon, 9 Nov 2026 at 10:00, Anna Muster <\r\nanna@example.org> wrote:\r\n\r\n> Wann?\r\n",
          },
        }),
      ],
    };
    const { mailbox, writes } = setup({ folders });
    const { mails } = ok(await mailbox.list("inbox", { count: 9 }));
    expect([...ok(await mailbox.previews(mails))].sort(([a], [b]) => a - b)).toEqual([
      [1, "Hallo Max, grüß dich!"],
      [2, "Kurz und knapp"],
      [3, "Neue Datei im Kurs"],
      [4, ""],
      [5, "Am Montag passt es."],
      [6, "International"],
    ]);
    expect(folders.INBOX.flatMap((mail) => mail.flags)).toEqual([]);
    expect(writes().some((write) => /STORE| BODY\[/.test(write))).toBe(false);
    const again = mails.map((mail) => ({ ...mail, generation: 6 }));
    expect(await mailbox.previews(again)).toEqual({ kind: "not-found" });
  });
});

describe("a conversation", () => {
  const references = (ids: string) => ({ "1": "Text", HEADER: `References: ${ids}\r\n\r\n` });
  it("finds the first mail, its answers and the student's own replies, oldest first", async () => {
    const folders = {
      INBOX: [
        fakeMail(1, { parts: { "1": "Text" } }),
        fakeMail(2, { parts: { "1": "Anderes Thema" } }),
        fakeMail(4, { parts: references("<m1@example.org> <s3@example.org>") }),
      ],
      "Mail/sent": [fakeMail(3, { parts: references("<m1@example.org>") })],
      "Mail/drafts": [],
    };
    const { mailbox } = setup({ folders });
    const newest = ok(await mailbox.open("inbox", 4));
    expect(newest.references).toEqual(["<m1@example.org>", "<s3@example.org>"]);
    expect(ok(await mailbox.conversation(newest)).map((mail) => [mail.folder, mail.uid])).toEqual([
      ["inbox", 1],
      ["sent", 3],
    ]);
    const first = ok(await mailbox.open("inbox", 1));
    expect(ok(await mailbox.conversation(first)).map((mail) => mail.uid)).toEqual([3, 4]);
  });

  it("follows programs that name only the mail before, whichever mail is open", async () => {
    const chained = (uid: number) =>
      fakeMail(uid, {
        envelope: `("Mon, 9 Nov 2026 09:00:00 +0100" "Mail ${uid}" NIL NIL NIL NIL NIL NIL ${uid > 1 ? `"<m${uid - 1}@example.org>"` : "NIL"} "<m${uid}@example.org>")`,
        parts: { "1": "Text" },
      });
    const folders = {
      INBOX: [chained(1), chained(3), fakeMail(9, { parts: { "1": "Anderes Thema" } })],
      "Mail/sent": [chained(2), chained(4)],
      "Mail/drafts": [],
    };
    const { mailbox } = setup({ folders });
    const around = async (folder: "inbox" | "sent", uid: number) =>
      ok(await mailbox.conversation(ok(await mailbox.open(folder, uid)))).map((mail) => mail.uid);
    expect([await around("inbox", 1), await around("sent", 2), await around("sent", 4)]).toEqual([
      [2, 3, 4],
      [1, 3, 4],
      [1, 2, 3],
    ]);
  });

  it("asks nothing for an id that could end the string and start a command", async () => {
    const { mailbox, writes } = setup();
    const mail = ok(await mailbox.open("inbox", 5));
    const evil = { ...mail, references: [], inReplyTo: null, messageId: "<a\r\nb1 LOGOUT@x>" };
    expect(ok(await mailbox.conversation(evil))).toEqual([]);
    expect(writes().some((write) => write.includes("b1 LOGOUT"))).toBe(false);
  });
});
