import { describe, expect, it } from "vitest";
import { onlyEdited } from "./formEdit";

interface Input {
  title: string;
  start: string;
  startMinute?: number;
  place?: string;
}
const opened: Input = { title: "Klausur", start: "2027-02-01", startMinute: 600, place: "Raum 1" };

describe("a form open while another device changes the same thing", () => {
  it("saves the student's edit and leaves the other device's", () => {
    const now = { ...opened, place: "Raum 9" };
    expect(onlyEdited({ ...opened, title: "Klausur Makro" }, opened, now)).toEqual({ ...now, title: "Klausur Makro" });
  });

  it("keeps a field cleared here, and one cleared there", () => {
    const { place: _place, ...bare } = opened;
    expect(onlyEdited<Input>(bare, opened, { ...opened, title: "Neu" })).toEqual({ ...bare, title: "Neu" });
    expect(onlyEdited<Input>({ ...opened, title: "Neu" }, opened, bare)).toEqual({ ...bare, title: "Neu" });
  });

  it("takes day and time as one choice", () => {
    const now = { ...opened, start: "2027-02-08", startMinute: 840 };
    const typed = { ...opened, startMinute: 660 };
    expect(onlyEdited(typed, opened, now, [["start", "startMinute"]])).toEqual(typed);
  });
});
