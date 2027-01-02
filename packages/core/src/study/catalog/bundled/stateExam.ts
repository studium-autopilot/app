/** The bundled Staatsexamen programmes, by name. */
import stexHumanmedizin from "../../../../data/catalogs/stex-humanmedizin-po2016.json";
import stexPharmazie from "../../../../data/catalogs/stex-pharmazie-po2008.json";
import stexRechtswissenschaft from "../../../../data/catalogs/stex-rechtswissenschaft-po2019.json";
import stexZahnmedizin from "../../../../data/catalogs/stex-zahnmedizin-po2022.json";
import { programme, type Bundled } from "./entry";

export const STATE_EXAM: readonly Bundled[] = [
  programme("stateExam", stexHumanmedizin),
  programme("stateExam", stexPharmazie),
  programme("stateExam", stexRechtswissenschaft),
  programme("stateExam", stexZahnmedizin),
];
