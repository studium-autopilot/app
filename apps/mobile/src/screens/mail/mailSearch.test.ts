import type { Mailbox } from "@studium-autopilot/uni";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeMail, fakeMailbox } from "../../../../../packages/uni/src/mail/testing";
import { moreHits, searchFor, TYPING_MS } from "./mailSearch";
import { followMailbox, loadFolder } from "./mailSession";
import { searchState } from "./mailStore";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  followMailbox(null);
  vi.useRealTimers();
});

/** 120 mails from ILIAS, of which only the newest 50 are loaded; the oldest has "Klausur" in its text. */
async function postfach() {
  const mails = Array.from({ length: 120 }, (_, i) =>
    fakeMail(i + 1, {
      subject: `ILIAS ${i + 1}`,
      date: "11-Nov-2026 09:00:00 +0100",
      parts: { "1": i ? "Datei" : "Klausur" },
    }),
  );
  const { mailbox } = fakeMailbox({ folders: { INBOX: mails } });
  const asked: string[] = [];
  const watched: Mailbox = {
    ...mailbox,
    search: (folder, text, options) => {
      asked.push(text);
      return mailbox.search(folder, text, options);
    },
  };
  await loadFolder(watched, "inbox", "first", 0);
  return { mailbox: watched, asked };
}
const hits = () => searchState().hits?.mails.map((mail) => mail.uid);

describe("the Postfach's search", () => {
  it("asks the server once typing stops and finds a mail no list has loaded", async () => {
    const { mailbox, asked } = await postfach();
    for (const text of ["K", "Kl", "Klau", "Klausur"]) searchFor(mailbox, "inbox", text);
    expect(searchState().hits?.loading).toBe("first");
    // A space typed after it is the same search, and doesn't stop the one that waits.
    searchFor(mailbox, "inbox", "Klausur ");
    await vi.advanceTimersByTimeAsync(TYPING_MS);
    expect(hits()).toEqual([1]);
    expect(asked).toEqual(["Klausur "]);
    searchFor(mailbox, "inbox", "K");
    expect(searchState().hits).toBeNull();
  });

  it("shows the hits of what was typed last, however late an answer comes", async () => {
    const { mailbox } = await postfach();
    let release = () => undefined as void;
    const waits = new Promise<void>((resolve) => (release = resolve));
    const slow: Mailbox = {
      ...mailbox,
      search: async (folder, text, options) => {
        if (text === "ILIAS") await waits;
        return mailbox.search(folder, text, options);
      },
    };
    searchFor(slow, "inbox", "ILIAS");
    await vi.advanceTimersByTimeAsync(TYPING_MS);
    searchFor(slow, "inbox", "Klausur");
    await vi.advanceTimersByTimeAsync(TYPING_MS);
    release();
    await vi.advanceTimersByTimeAsync(TYPING_MS);
    expect([searchState().text, hits(), searchState().hits?.loading]).toEqual(["Klausur", [1], null]);
  });

  it("counts every hit and loads older ones", async () => {
    const { mailbox } = await postfach();
    searchFor(mailbox, "inbox", "ilias");
    await vi.advanceTimersByTimeAsync(TYPING_MS);
    expect([hits()?.length, searchState().hits?.total]).toEqual([50, 120]);
    await moreHits(mailbox);
    expect([hits()?.length, hits()?.at(-1)]).toEqual([100, 21]);
  });

  it("takes older hits also when a space was typed while they loaded", async () => {
    const { mailbox } = await postfach();
    searchFor(mailbox, "inbox", "ilias");
    await vi.advanceTimersByTimeAsync(TYPING_MS);
    const more = moreHits(mailbox);
    searchFor(mailbox, "inbox", "ilias ");
    await more;
    expect([hits()?.length, searchState().hits?.loading]).toEqual([100, null]);
  });

  it("searches the loaded mails and says so when the server can't be asked", async () => {
    const { mailbox } = await postfach();
    const offline: Mailbox = { ...mailbox, search: async () => ({ kind: "unavailable", error: "network" }) };
    await loadFolder(offline, "inbox", "first", 0);
    searchFor(offline, "inbox", "ilias 120");
    await vi.advanceTimersByTimeAsync(TYPING_MS);
    expect([hits(), searchState().loadedOnly]).toEqual([[120], true]);
  });
});
