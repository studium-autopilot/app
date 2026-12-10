import { describe, expect, it } from "vitest";
import { LIMITS } from "../config";
import { createHostContact } from "./hostContact";

describe("createHostContact", () => {
  it("gives a host not heard from the short first answer, one that answered lately the request's whole limit", () => {
    let now = 0;
    const contact = createHostContact({ clock: { now: () => now } });
    expect(contact.answerLimitMs("ovidius.uni-tuebingen.de", 60_000)).toBe(LIMITS.firstAnswerTimeoutMs);
    // Never longer than the request's own limit (the website probe's 10 s).
    expect(contact.answerLimitMs("uni-tuebingen.de", 10_000)).toBe(10_000);
    contact.answered("ovidius.uni-tuebingen.de");
    now += LIMITS.contactFreshMs - 1;
    expect(contact.answerLimitMs("ovidius.uni-tuebingen.de", 60_000)).toBe(60_000);
    // Each host on its own: the IdP answering says nothing about ILIAS.
    expect(contact.answerLimitMs("idp.uni-tuebingen.de", 60_000)).toBe(LIMITS.firstAnswerTimeoutMs);
    now += 1;
    expect(contact.answerLimitMs("ovidius.uni-tuebingen.de", 60_000)).toBe(LIMITS.firstAnswerTimeoutMs);
  });

  it("watches whether a host answered since, whatever the clock says", () => {
    const contact = createHostContact({ clock: { now: () => 0 } });
    contact.answered("ovidius.uni-tuebingen.de");
    const heard = contact.watch("ovidius.uni-tuebingen.de");
    expect(heard()).toBe(false);
    contact.answered("ovidius.uni-tuebingen.de");
    expect(heard()).toBe(true);
    expect(contact.watch("ovidius.uni-tuebingen.de")()).toBe(false);
    contact.answered("alma.uni-tuebingen.de");
    expect(contact.watch("ovidius.uni-tuebingen.de")()).toBe(false);
  });
});
