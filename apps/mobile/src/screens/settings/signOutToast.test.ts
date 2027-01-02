import { describe, expect, it } from "vitest";
import { signOutAndSay } from "./signOutToast";

describe("signOutAndSay", () => {
  it("says at once that it works on it, and the success only when the removal has finished", async () => {
    const said: [string, boolean][] = [];
    let finish = () => undefined as void;
    const removal = new Promise<void>((resolve) => (finish = resolve));
    const done = signOutAndSay(
      () => removal,
      (...what) => said.push(what),
      false,
    );
    await Promise.resolve();
    // Under way: it stays however long that takes.
    expect(said).toEqual([["Du wirst abgemeldet …", true]]);
    finish();
    await done;
    expect(said.slice(1)).toEqual([["Abgemeldet.", false]]);
  });

  it("says what failed instead of the success when the removal throws", async () => {
    const said: string[] = [];
    await signOutAndSay(
      () => Promise.reject(new Error("disk")),
      (text) => said.push(text),
      true,
    );
    expect(said).toEqual(["Demo wird beendet …", "Die Demo ließ sich nicht beenden."]);
  });

  it("names the demo's end", async () => {
    const said: string[] = [];
    await signOutAndSay(
      () => Promise.resolve(),
      (text) => said.push(text),
      true,
    );
    expect(said).toEqual(["Demo wird beendet …", "Demo beendet."]);
  });
});
