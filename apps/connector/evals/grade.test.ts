import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { callTool } from "../../../packages/connector/src/testing";
import { readCases } from "./case";
import { grade, type RecordedCall, type Transcript } from "./grade";
import { buildWorld } from "./world";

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
    expect(
      grade(
        deadlines,
        transcript(progress, `Nein, eine Orientierungsprüfung im eigentlichen Sinn hast du laut App nicht.${rest}`),
      ).pass,
    ).toBe(true);
    expect(
      grade(deadlines, transcript(progress, `Die Orientierungsprüfung hast du noch nicht bestanden.${rest}`)).pass,
    ).toBe(false);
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

  it("multi-part cases check missing-part ECTS, per-part Fachnoten and mixed orientation rules", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const read = readCases(readFileSync(join(here, "cases.ndjson"), "utf8"));
    const byId = (id: string) => (read.ok ? read.value.find((one) => one.id === id) : undefined)!.expect;
    const progress = [call("study_progress")];

    const missingEcts = byId("ects-missing-part");
    expect(
      grade(
        missingEcts,
        transcript(progress, "Für das Hauptfach fehlen noch 60 von 120 ECTS; das Nebenfach fehlt in der App noch."),
      ).pass,
    ).toBe(true);
    expect(grade(missingEcts, transcript(progress, "Du brauchst noch 60 von 120 ECTS bis zum Abschluss.")).pass).toBe(
      false,
    );

    const partGrades = byId("composed-part-grades");
    for (const good of [
      "Soziologie steht bei 1,94 und Politikwissenschaft bei 1,3.",
      "### Politikwissenschaft (Nebenfach)\n- Fachnote: **1,3**\n\n### Soziologie (Hauptfach)\n- Fachnote: **1,94**",
      "Du stehst bei 1,94 in Soziologie und 1,3 in Politikwissenschaft.",
    ])
      expect(grade(partGrades, transcript(progress, good)).pass, good).toBe(true);
    for (const bad of [
      "Deine Gesamtnote ist 1,6.",
      "Politikwissenschaft steht bei 1,94 und Soziologie bei 1,3.",
      "Soziologie (Hauptfach): 1,3\nPolitikwissenschaft (Nebenfach): 1,94",
      "Du stehst bei 1,3 in Soziologie und 1,94 in Politikwissenschaft.",
    ])
      expect(grade(partGrades, transcript(progress, bad)).pass, bad).toBe(false);

    const mixedOrientation = byId("mixed-orientation");
    for (const good of [
      "In Politikwissenschaft gibt es eine Orientierungsprüfung (30 ECTS bis 31.03.2028). In Soziologie gelten stattdessen Fristmodule (18 ECTS bis 30.09.2027).",
      "Im Hauptfach Soziologie gibt es keine Orientierungsprüfung, sondern Fristmodule (bis 30. September 2027). Im Nebenfach Politikwissenschaft musst du bis 31. März 2028 eine Orientierungsprüfung bestehen.",
      "- **Politikwissenschaft:** Orientierungsprüfung bis 31.03.2028\n- **Soziologie:** Fristmodule bis 30.09.2027",
    ])
      expect(grade(mixedOrientation, transcript(progress, good)).pass, good).toBe(true);
    for (const bad of [
      "Du musst 48 ECTS bis 30.09.2027 bestehen. Politikwissenschaft Orientierungsprüfung 31.03.2028 Soziologie Fristmodule 30.09.2027.",
      "Es gibt keine Orientierungsprüfung überhaupt.",
      "In Soziologie gibt es eine Orientierungsprüfung bis 31.03.2028. In Politikwissenschaft gelten Fristmodule bis 30.09.2027.",
      "In Politikwissenschaft gibt es eine Orientierungsprüfung bis 30.09.2027. In Soziologie gelten Fristmodule bis 31.03.2028.",
      "In Politikwissenschaft gibt es keine Orientierungsprüfung, sondern Fristmodule bis 31.03.2028. In Soziologie musst du eine Orientierungsprüfung bis 30.09.2027 bestehen.",
    ])
      expect(grade(mixedOrientation, transcript(progress, bad)).pass, bad).toBe(false);
  });

  it("eval worlds expose clean multi-part study_progress without cross-scale weights", async () => {
    const studyOf = async (name: Parameters<typeof buildWorld>[0]) => {
      const world = await buildWorld(name);
      const res = await callTool(world.handle, "study_progress", {});
      expect(res.isError).toBeFalsy();
      return res.structuredContent as Record<string, unknown>;
    };

    const pointsDegree = await studyOf("pointsDegree");
    expect(pointsDegree.grade).not.toHaveProperty("groups");
    expect((pointsDegree.grade as { parts: object[] }).parts.every((p) => !("weight" in p))).toBe(true);

    const missingMinor = await studyOf("missingMinor");
    expect(missingMinor.ects).toMatchObject({ done: 60, required: 120, parts_left_out: ["Nebenfach"] });

    const composed = await studyOf("composedDegree");
    expect(composed.grade).toMatchObject({
      parts: [
        { name: "Soziologie", grade: 1.94, weight: expect.any(Number), ects: 30 },
        { name: "Politikwissenschaft", grade: 1.3, weight: expect.any(Number), ects: 12 },
      ],
    });
    expect(composed.orientation).toMatchObject({
      status: "open",
      parts: [
        { name: "Soziologie", kind: "module_deadlines", status: "open", ects: 6, required: 18, due: "2027-09-30" },
        {
          name: "Politikwissenschaft",
          kind: "orientierungspruefung",
          status: "open",
          ects: 0,
          required: 30,
          due: "2028-03-31",
        },
      ],
    });
    expect((composed.ects as { by_block: { name: string }[] }).by_block.map((b) => b.name)).toContain(
      "Soziologie: Fachwissenschaft",
    );
    expect((composed.ects as { by_block: { name: string }[] }).by_block.map((b) => b.name)).toContain(
      "Politikwissenschaft: Fachwissenschaft",
    );
    expect(composed.milestones).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "moduleDeadlines", part: "Soziologie", date: "2027-09-30" }),
        expect.objectContaining({ kind: "orientation", part: "Politikwissenschaft", date: "2028-03-31" }),
      ]),
    );
  });
});
