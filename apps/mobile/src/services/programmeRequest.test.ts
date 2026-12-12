import { describe, expect, it } from "vitest";
import { requestableProgramme } from "./programmeRequest";

describe("requestableProgramme", () => {
  it("sends only a programme of the university's list that the app doesn't have", () => {
    expect(requestableProgramme("B.Sc. Psychologie")).toBe("B.Sc. Psychologie");
    // The app has it: picking it leads to its setup, never to a request.
    expect(requestableProgramme("B.Sc. Economics and Business Administration")).toBeNull();
  });

  it("refuses a typed name, as the first versions sent them (11.12.: a request named a programme Tübingen doesn't have)", () => {
    expect(requestableProgramme("Biotechnologie")).toBeNull();
    expect(requestableProgramme("b.sc. psychologie")).toBeNull();
    expect(requestableProgramme("")).toBeNull();
  });
});
