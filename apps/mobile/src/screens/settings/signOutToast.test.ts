import { describe, expect, it } from "vitest";
import { signOutAndSay } from "./signOutToast";

describe("signOutAndSay", () => {
  it("says nothing until the removal has finished, then the success", async () => {
    const said: string[] = [];
    let finish = () => undefined as void;
    const removal = new Promise<void>((resolve) => (finish = resolve));
    const done = signOutAndSay(
      () => removal,
      (text) => said.push(text),
      false,
    );
    await Promise.resolve();
    expect(said).toEqual([]);
    finish();
    await done;
    expect(said).toEqual(["Abgemeldet."]);
  });

  it("says what failed instead of the success when the removal throws", async () => {
    const said: string[] = [];
    await signOutAndSay(
      () => Promise.reject(new Error("disk")),
      (text) => said.push(text),
      true,
    );
    expect(said).toEqual(["Die Demo ließ sich nicht beenden."]);
  });

  it("names the demo's end", async () => {
    const said: string[] = [];
    await signOutAndSay(
      () => Promise.resolve(),
      (text) => said.push(text),
      true,
    );
    expect(said).toEqual(["Demo beendet."]);
  });
});
