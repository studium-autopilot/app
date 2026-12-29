import { describe, expect, it } from "vitest";
import { searchCriteria } from "./imapSearch";
import { fakeMail, fakeMailbox as setup, ok } from "./testing";

const EXAMS = '("=?utf-8?Q?Pr=C3=BCfungsamt?=" NIL "amt" "example.org")';
const inbox = [
  fakeMail(1, { subject: "Klausur Mikro", parts: { "1": "Raum N1" } }),
  fakeMail(2, { subject: "=?utf-8?Q?=C3=9Cbungsblatt?=", parts: { "1": "Abgabe am Freitag" } }),
  fakeMail(3, { from: EXAMS, subject: "Frist", parts: { "1": "Anmeldung zur Klausur, Gr=C3=BC=C3=9Fe" } }),
];
const found = async (text: string) => {
  const { mailbox } = setup({ folders: { INBOX: inbox } });
  return ok(await mailbox.search("inbox", text, { count: 50 })).mails.map((mail) => mail.uid);
};

describe("searching on the server", () => {
  it("finds sender, subject and text in mails no list has loaded, every word of it, umlauts too", async () => {
    expect(await found("klausur")).toEqual([3, 1]);
    expect(await found("klausur mikro")).toEqual([1]);
    expect(await found("Prüfungsamt")).toEqual([3]);
    expect(await found("übungsblatt freitag")).toEqual([2]);
    expect(await found("grüße klausur")).toEqual([3]);
    expect(await found("gibtesnicht")).toEqual([]);
  });

  it("pages through very many hits and counts them all", async () => {
    const many = Array.from({ length: 120 }, (_, i) =>
      fakeMail(i + 1, { subject: "ILIAS", date: "11-Nov-2026 09:00:00 +0100" }),
    );
    const { mailbox } = setup({ folders: { INBOX: many } });
    const first = ok(await mailbox.search("inbox", "ilias", { count: 50 }));
    expect([first.total, first.mails.length, first.mails[0]?.uid, first.older]).toEqual([120, 50, 120, 71]);
    const last = ok(await mailbox.search("inbox", "ilias", { count: 100, before: first.older }));
    expect([last.mails.length, last.older]).toEqual([70, null]);
  });

  it("keeps whatever is typed inside its string, so it can't add a command", async () => {
    expect(searchCriteria('a"b\\')).toEqual([
      'OR FROM "a\\"b\\\\" OR TO "a\\"b\\\\" OR SUBJECT "a\\"b\\\\" TEXT "a\\"b\\\\"',
    ]);
    expect(searchCriteria("ü")?.[0]).toBe("CHARSET UTF-8 OR FROM {2}");
    expect(searchCriteria(" \r\n\u0000 ")).toBeNull();
    const { mailbox, writes, folders } = setup({ folders: { INBOX: [fakeMail(1)] } });
    ok(await mailbox.search("inbox", '"\r\na9 UID EXPUNGE 1', { count: 5 }));
    expect(writes().some((write) => /^a9 UID EXPUNGE/m.test(write))).toBe(false);
    expect(folders.INBOX).toHaveLength(1);
  });
});
