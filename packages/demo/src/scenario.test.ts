import { describe, expect, it } from "vitest";
import { demoScenariosOf } from "./scenario";

const of = (values: Record<string, string>) => demoScenariosOf((name) => values[name] ?? null);

describe("the web harness's scenarios", () => {
  it("are none without a switch, or with only values they don't know", () => {
    expect(of({})).toBeNull();
    expect(of({ saCentral: "bundled", saMensa: "slow", saMail: "1" })).toBeNull();
  });

  it("read each switch on its own", () => {
    expect(of({ saCentral: "paused" })).toEqual({ central: "paused" });
    expect(of({ saCentral: "stale", saMensa: "partial", saMail: "no-copy" })).toEqual({ central: "stale", mensa: "partial", mail: "no-copy" });
    expect(of({ saMensa: "down", saMail: "bogus" })).toEqual({ mensa: "down" });
    expect(of({ saReminder: "1" })).toEqual({ reminder: true });
    expect(of({ saReminder: "yes" })).toBeNull();
  });
});
