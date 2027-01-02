/** The code forms of the religious studies catalogs outside the Lehramt, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const RELIGIOUS_STUDIES_SHAPES: readonly CodeShape[] = [
  {
    // Katholisch-Theologische Fakultät, printed with a space: BAOS 1 and BAHS 5.1 (B.A. Hauptfach), NFOS 1 and NFHS 5.2 (Nebenfach),
    // MOP 1, MGP 9 and MVP 3 (Magister and Theologische Hauptprüfung). No other handbook prints these letters before a number.
    department: "kaththeol",
    pattern:
      "(?:BAOS [1-4]|BAHS (?:5\\.[1-6]|[1-4]|[67])|NFOS [12]|NFHS (?:5\\.[12]|[1-4])|MOP [1-5]|MGP [1-9]|MVP [1-9])",
    inText: true,
    examples: ["BAOS 1", "BAHS 5.6", "NFHS 5.1", "MOP 5", "MGP 9", "MVP 1"],
  },
  {
    // Zentrum für Islamische Theologie: the handbooks print B.A.-HF 1, B.A.-NF 9 and P 1, so the catalogs put ISL- or IPT- before them.
    department: "zith",
    pattern: "ISL-B\\.A\\.-(?:HF (?:1[0-6]|[1-9])|NF [1-9])|IPT-P(?:1[0-2]|[1-9])",
    inText: false,
    examples: ["ISL-B.A.-HF 1", "ISL-B.A.-HF 16", "ISL-B.A.-NF 9", "IPT-P12"],
  },
  {
    // Religionswissenschaft: GRUND-1, M-SB or BA with REL- before them, since M, P, RG and BA alone name no module.
    department: "religionswissenschaft",
    pattern: "REL-(?:GRUND-[1-3]|RGG|RG(?:-NF)?|M(?:-SB)?|SK|S-GM|S-RW|P(?:-SK)?|PB|R-GES|SYST|ÜBK|BA)",
    inText: false,
    examples: ["REL-GRUND-1", "REL-RG-NF", "REL-M-SB", "REL-P", "REL-R-GES", "REL-ÜBK"],
  },
];
