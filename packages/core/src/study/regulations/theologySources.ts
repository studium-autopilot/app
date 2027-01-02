/**
 * The ordinances of the Katholisch-Theologische Fakultät's own degrees and of the Zentrum für Islamische Theologie's Master, as the
 * rules cite them: the B.A. of 2015, the Magister of 2015 with its amendments of 2016 and 2021, the diocese's ordinance for the
 * Theologische Hauptprüfung, and the M.A. of 2018 with the amendment that renamed it.
 */
import type { RuleSource } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const KATHTHEOL =
  "https://uni-tuebingen.de/fakultaeten/katholisch-theologische-fakultaet/studium/im-studium/studiengaenge/";

const from =
  (doc: string, url: string, kind: RuleSource["kind"] = "ordinance") =>
  (ref: string, page: string): RuleSource => ({ doc, ref, page, kind, url });

/** AmtlBek 2015 Nr. 16, S. 602-624. */
export const kathBaAt = from("AT B.A. Katholische Theologie 2015", `${AMTLBEK}2015/`);
/** AmtlBek 2015 Nr. 16, S. 625-631. */
export const kathBa = from("BT B.A. Katholische Theologie 2015", `${AMTLBEK}2015/`);
/** AmtlBek 2019 Nr. 19, S. 541. */
export const kathBa2019 = from("BT B.A. Katholische Theologie, Änderung 2019", `${AMTLBEK}2019/`);
/** AmtlBek 2015 Nr. 16, S. 632-654. */
export const magister = from("PO Magister theologiae 2015", `${AMTLBEK}2015/`);
/** AmtlBek 2016 Nr. 24, S. 746-747. */
export const magister2016 = from("PO Magister theologiae, Änderung 2016", `${AMTLBEK}2016/`);
/** AmtlBek 2021 Nr. 7, S. 243-247. */
export const magister2021 = from("PO Magister theologiae, Änderung 2021", `${AMTLBEK}2021/`);
/** The Diözese Rottenburg-Stuttgart's own, in the reading version of 2021 on the faculty's page. */
export const kirchlich = from(
  "Ordnung des Kirchlichen Abschlusses (Lesefassung 2021)",
  `${KATHTHEOL}magister-theologiae-theologische-hauptpruefung/`,
);
export const magisterHandbook = from(
  "Modulhandbuch Magister theologiae 2026",
  `${KATHTHEOL}modulhandbuecher-der-derzeit-angebotenen-studiengaenge/`,
  "handbook",
);
export const kathBaHandbook = (part: "Hauptfach" | "Nebenfach") =>
  from(
    `Modulhandbuch B.A. Katholische Theologie, ${part} 2026`,
    `${KATHTHEOL}modulhandbuecher-der-derzeit-angebotenen-studiengaenge/`,
    "handbook",
  );
/** AmtlBek 2018 Nr. 22, S. 958-975. */
export const iptAt = from("AT M.A. Praktische Islamische Theologie 2018", `${AMTLBEK}2018/`);
/** AmtlBek 2018 Nr. 22, S. 976-980. */
export const iptBt = from("BT M.A. Praktische Islamische Theologie 2018", `${AMTLBEK}2018/`);
/** AmtlBek 2020 Nr. 9, S. 178-180: the name of today. */
export const ipt2020 = from("M.A. Islamische Praktische Theologie, Änderung 2020", `${AMTLBEK}2020/`);
