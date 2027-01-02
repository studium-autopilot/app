/** The demo student's degree on Alma's page "Meine Studiengänge": Economics and Business Administration in the third semester. */
import type { RecordedDegree } from "@studium-autopilot/core";

export const DEMO_DEGREES: readonly RecordedDegree[] = [
  {
    heading: "Bachelor - Erststudium",
    subjects: [{ name: "Economics and Business Administration", mark: "Hauptfach", poYear: 2023, semester: 3 }],
  },
];
