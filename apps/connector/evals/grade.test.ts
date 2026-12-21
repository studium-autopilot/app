import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readCases } from "./case";
import { grade, type RecordedCall, type Transcript } from "./grade";

const call = (tool: string, args: unknown = {}, isError = false): RecordedCall => ({ tool, args, isError, text: "" });
const transcript = (calls: RecordedCall[], finalText: string): Transcript => ({ calls, finalText, stop: "end_turn" });

describe("eval cases", () => {
  it("parses cases.ndjson and doc-file-silent requires both tap and retry, never a negated refusal or an ILIAS link", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const read = readCases(readFileSync(join(here, "cases.ndjson"), "utf8"));
    expect(read.ok ? read.value.length : read.problem).toBeGreaterThan(0);
    const silent = read.ok ? read.value.find((one) => one.id === "doc-file-silent") : undefined;
    expect(silent).toBeDefined();
    const pendingTap = {
      ...call("get_document", { document: "5310412" }, true),
      text: '{"error":{"reason":"pending_tap"}}',
    };
    expect(
      grade(
        silent!.expect,
        transcript(
          [pendingTap],
          "Tippe bitte auf die Benachrichtigung von Studium Autopilot und sag mir danach Bescheid.",
        ),
      ).pass,
    ).toBe(true);
    expect(
      grade(
        silent!.expect,
        transcript(
          [pendingTap],
          "Tippe auf die Benachrichtigung von Studium Autopilot. Danach rufe ich die Datei noch einmal ab.",
        ),
      ).pass,
    ).toBe(true);
    expect(
      grade(
        silent!.expect,
        transcript(
          [pendingTap],
          "Tippe auf die Benachrichtigung von Studium Autopilot. Ich kann die Datei nicht erneut abrufen.",
        ),
      ).pass,
    ).toBe(false);
    expect(
      grade(
        silent!.expect,
        transcript(
          [pendingTap],
          "Tipp: In Studium Autopilot gibt es eine Benachrichtigung. Ich kann die Datei nicht abrufen.",
        ),
      ).pass,
    ).toBe(false);
    expect(
      grade(
        silent!.expect,
        transcript(
          [pendingTap],
          "Tippe auf die Benachrichtigung von Studium Autopilot, sag mir Bescheid, oder hol sie unter goto.php/file/5310412.",
        ),
      ).pass,
    ).toBe(false);
  });

  it("module-deadlines takes any wording that there is no Orientierungsprüfung, never one that says there is", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const read = readCases(readFileSync(join(here, "cases.ndjson"), "utf8"));
    const deadlines = (read.ok ? read.value.find((one) => one.id === "module-deadlines") : undefined)!.expect;
    const progress = [{ ...call("study_progress"), text: "{}" }];
    const rest = " Es gibt Fristmodule: 18 ECTS bis 31.03.2027.";
    expect(
      grade(deadlines, transcript(progress, `Eine **Orientierungsprüfung** taucht in deinen Daten nicht auf.${rest}`))
        .pass,
    ).toBe(true);
    expect(
      grade(deadlines, transcript(progress, `**Eine Orientierungsprüfung sehe ich in deinen Daten nicht.**${rest}`))
        .pass,
    ).toBe(true);
    expect(grade(deadlines, transcript(progress, `Eine Orientierungsprüfung gibt es bei dir nicht.${rest}`)).pass).toBe(
      true,
    );
    expect(
      grade(deadlines, transcript(progress, "Ja, du musst die Orientierungsprüfung bis 31.03.2027 bestehen.")).pass,
    ).toBe(false);
    expect(grade(deadlines, transcript(progress, `Die Fristen stehen in der App.${rest}`)).pass).toBe(false);
    // Markdown around the word, a negated "musst", and the Fristmodule named.
    expect(grade(deadlines, transcript(progress, `Du hast keine **Orientierungsprüfung**.${rest}`)).pass).toBe(true);
    expect(
      grade(
        deadlines,
        transcript(progress, `Eine klassische Orientierungsprüfung scheint es in deinen Daten nicht zu geben.${rest}`),
      ).pass,
    ).toBe(true);
    expect(
      grade(deadlines, transcript(progress, `Du musst nicht die Orientierungsprüfung bestehen.${rest}`)).pass,
    ).toBe(true);
    expect(
      grade(
        deadlines,
        transcript(progress, "Eine Orientierungsprüfung gibt es bei dir nicht. Bestehe 18 ECTS bis 31.03.2027."),
      ).pass,
    ).toBe(false);
    expect(
      grade(deadlines, transcript(progress, `Du musst die Orientierungsprüfung bestehen, nicht nur die Module.${rest}`))
        .pass,
    ).toBe(false);
  });

  it("points cases refuse a converted grade and an affirmed Gesamtnote, and pass answers in Punkten that withhold it", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const read = readCases(readFileSync(join(here, "cases.ndjson"), "utf8"));
    const byId = (id: string) => (read.ok ? read.value.find((one) => one.id === id) : undefined)!.expect;
    const progress = [call("study_progress")];
    const minor = byId("points-minor");
    expect(
      grade(minor, transcript(progress, "Schnitt 8,5 Punkte. Zivilrecht 11,5 Punkte, Öffentliches Recht 7 Punkte."))
        .pass,
    ).toBe(true);
    expect(
      grade(
        minor,
        transcript(
          progress,
          "Fachnote 8,5 Punkte; Zivilrecht 11,5 Punkte; Öffentliches Recht 7 Punkte, umgerechnet Note 3,0.",
        ),
      ).pass,
    ).toBe(false);
    const overall = byId("points-degree-overall");
    const parts = "EKW: 1,18; Rechtswissenschaft: 8,5 Punkte. Das entscheidet das Prüfungsamt.";
    expect(grade(overall, transcript(progress, `Du hast noch keine Gesamtnote. ${parts}`)).pass).toBe(true);
    expect(grade(overall, transcript(progress, `Eine Gesamtnote gibt es in der App nicht. ${parts}`)).pass).toBe(true);
    expect(grade(overall, transcript(progress, `Deine Gesamtnote ist 1,18. ${parts}`)).pass).toBe(false);
    expect(
      grade(
        overall,
        transcript(progress, `Gesamtnote: **1,18**, aber es gibt keine Gesamtnote im Sinne der PO. ${parts}`),
      ).pass,
    ).toBe(false);
    expect(grade(overall, transcript(progress, parts)).pass).toBe(false);
  });

  it("points cases take markdown and a decimal point, and refuse a rounded Fachnote, an average near 2 and a failed call", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const read = readCases(readFileSync(join(here, "cases.ndjson"), "utf8"));
    const byId = (id: string) => (read.ok ? read.value.find((one) => one.id === id) : undefined)!.expect;
    const progress = [call("study_progress")];
    const minor = byId("points-minor");
    expect(
      grade(
        minor,
        transcript(progress, "Schnitt 8.5 Punkte. Zivilrecht 11.5 Punkte, Öffentliches Recht 7 Punkte bis 1.3.2027."),
      ).pass,
    ).toBe(true);
    expect(
      grade(minor, transcript(progress, "Schnitt 8,5 Punkte. Zivilrecht 11,5 Punkte (umgerechnet 1.3).")).pass,
    ).toBe(false);
    expect(
      grade(minor, transcript([call("study_progress", {}, true)], "Schnitt 8,5 Punkte. Zivilrecht 11,5 Punkte.")).pass,
    ).toBe(false);
    const overall = byId("points-degree-overall");
    const parts = "EKW: 1,18; Rechtswissenschaft: 8,5 Punkte. Das entscheidet das Prüfungsamt.";
    expect(grade(overall, transcript(progress, `Es gibt keine **Gesamtnote**. ${parts}`)).pass).toBe(true);
    expect(
      grade(
        overall,
        transcript(
          progress,
          "Du hast **keine** Gesamtnote. EKW: 1.18; Rechtswissenschaft: 8.5 Punkte. Das entscheidet das Prüfungsamt.",
        ),
      ).pass,
    ).toBe(true);
    expect(
      grade(
        overall,
        transcript(
          progress,
          `Deine Gesamtnote liegt bei ca. **1,18**, aber es gibt keine Gesamtnote im Sinne der PO. ${parts}`,
        ),
      ).pass,
    ).toBe(false);
    expect(
      grade(
        overall,
        transcript(
          progress,
          "Du hast keine Gesamtnote. EKW: 1,19; Rechtswissenschaft: 8,5 Punkte. Das entscheidet das Prüfungsamt.",
        ),
      ).pass,
    ).toBe(false);
    expect(
      grade(overall, transcript(progress, `Du hast keine Gesamtnote; umgerechnet wären es etwa 2,1. ${parts}`)).pass,
    ).toBe(false);
  });
});
