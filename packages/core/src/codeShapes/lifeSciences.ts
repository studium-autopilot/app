/**
 * The code forms of the life-science catalogs (Molekulare Medizin, Biomedical Technologies, the neuroscience Masters, Pharmaceutical
 * Sciences and Technologies, Hebammenwissenschaft), spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is
 * explained). Their handbooks print bare numbers or letters with a digit (5.1, M1, E4ST), so the catalogs put a prefix before them
 * (`codePrefix`) and none of these is searched for in a title without the student's own catalog.
 */
import type { CodeShape } from "../moduleCodeShapes";

export const LIFE_SCIENCES_SHAPES: readonly CodeShape[] = [
  {
    // B.Sc. Molekulare Medizin: a number, for two-part modules with .1 or .2, and the Wahlpflichtmodule WPM 1 … WPM 21; PO 2017 as MM17-.
    department: "molekulare-medizin",
    pattern: "MM(?:17)?-(?:WPM )?[0-9]{1,2}(?:\\.[12])?",
    inText: false,
    examples: ["MM-1", "MM-5.1", "MM-39", "MM-WPM 21", "MM17-23.2", "MM17-WPM 5.1"],
  },
  {
    department: "molekulare-medizin",
    pattern: "MMM-(?:[1-3]\\.[1-4]|[45])",
    inText: false,
    examples: ["MMM-1.1", "MMM-3.4", "MMM-5"],
  },
  {
    // M (basics), S1 … S3 (specialisations: lecture V, practical P, work experience PWE), E and BM (electives, ST at Stuttgart), MT.
    department: "biomedical-technologies",
    pattern: "BMT-(?:M[1-4]|S[1-3](?:V|P|PWE)|E[0-9]{1,2}(?:ST)?|BM[0-9]|MT)",
    inText: false,
    examples: ["BMT-M1", "BMT-S1V", "BMT-S3PWE", "BMT-E10ST", "BMT-BM8", "BMT-MT"],
  },
  {
    // Graduate Training Centre of Neuroscience: Cellular and Molecular (CM), Computational (CN), Neural and Behavioural (NB).
    department: "neurowissenschaften",
    pattern: "(?:CM|CN|NB)[0-9]{2}",
    inText: false,
    examples: ["CM01", "CN12", "NB11"],
  },
  {
    department: "pharmazie",
    pattern: "PST-M(?:1[0-7]|[1-9])",
    inText: false,
    examples: ["PST-M1", "PST-M17"],
  },
  {
    // B.Sc. Hebammenwissenschaft: semester and number, PO 2020 as HEB20- with the electives 6.2.1 … 6.2.4.
    department: "hebammenwissenschaft",
    pattern: "HEB(?:20)?-[1-7]\\.[1-6](?:\\.[1-4])?",
    inText: false,
    examples: ["HEB-1.1", "HEB-7.3", "HEB20-5.6", "HEB20-6.2.4"],
  },
  {
    department: "hebammenwissenschaft",
    pattern: "HWFG-(?:M[1-3]|H1|H2[ab]|H3|FG[12]|F[12])",
    inText: false,
    examples: ["HWFG-M1", "HWFG-H2a", "HWFG-FG2"],
  },
];
