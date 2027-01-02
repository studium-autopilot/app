/** The code forms of the M.Sc. Astro and Particle Physics, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const ASTRO_PARTICLE_SHAPES: readonly CodeShape[] = [
  {
    // "APP" and three digits (APP101, APP403), listed so the two below stay out.
    department: "physik",
    pattern: "APP(?:10[1-5]|20[1-6]|21[1-6]|22[12]|301|403)",
    inText: true,
    examples: ["APP101", "APP222", "APP301", "APP403"],
  },
  {
    // Both POs print APP401 and APP402, PO 2017 with 15 CP and PO 2025 with 12. Not in text: a title printing one names whichever
    // module the student's own catalog has.
    department: "physik",
    pattern: "APP40[12]",
    inText: false,
    examples: ["APP401", "APP402"],
  },
  {
    // PO 2017's prefixed forms of those two.
    department: "physik",
    pattern: "APP17-APP40[12]",
    inText: true,
    examples: ["APP17-APP401", "APP17-APP402"],
  },
];
