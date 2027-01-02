/** The code forms of Musikwissenschaft and of the Masters in Soziologie, European politics and sport, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const MUSIC_SOCIAL_SPORT_SHAPES: readonly CodeShape[] = [
  {
    // Musikwissenschaft: MUW-BA-01 to 10, four of them smaller in the Nebenfach (-NF), and the M.A.'s MUW-MA-01 to 09.
    department: "musikwissenschaft",
    pattern: "MUW-(?:BA-(?:0[257]-NF|0[1-9]|10)|MA-0[1-9])",
    inText: true,
    examples: ["MUW-BA-01", "MUW-BA-02-NF", "MUW-BA-10", "MUW-MA-09"],
  },
  {
    // The university's Profillinie Museum & Sammlungen, one module set for every Master that offers it. The M.A. Empirische
    // Kulturwissenschaft writes the same codes behind its prefix, so they count only where the student's own catalog has them.
    department: "phil",
    pattern: "MA-MuSa-0[1-3]",
    inText: false,
    examples: ["MA-MuSa-01", "MA-MuSa-03"],
  },
  {
    // The two M.A. Soziologie: Diversität und Gesellschaft (SD-M1, SD-M4.2), empirische Sozialforschung (So-M1, So-M5.2).
    department: "soziologie",
    pattern: "SD-M(?:4\\.[12]|[1-35-7])|So-M(?:4\\.[1-3]|5\\.[12]|[1-367])",
    inText: true,
    examples: ["SD-M1", "SD-M4.2", "SD-M7", "So-M4.3", "So-M5.2", "So-M7"],
  },
  {
    // M.A. Demokratie und Regieren in der EU: the handbook prints 1 to 18, the catalog the programme's short name before them.
    department: "politikwissenschaft",
    pattern: "MADRE-M(?:1[0-8]|[1-9])",
    inText: true,
    examples: ["MADRE-M1", "MADRE-M18"],
  },
  {
    // The M.Sc. of Sportwissenschaft, whose handbooks both print 1 to 10: modules 1 to 3 are the same in both (SPW-MS-), the others
    // each programme's own (SPW-MSW-, SPW-MSM-).
    department: "sportwissenschaft",
    pattern: "SPW-MS-[1-3]|SPW-MS[MW]-(?:10|[4-9])(?!S)|SPW-MSM-9S[12]",
    inText: true,
    examples: ["SPW-MS-1", "SPW-MSW-9", "SPW-MSM-10", "SPW-MSM-9S2"],
  },
];
