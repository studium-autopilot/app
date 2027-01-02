/** The bundled Staatsexamen programmes, by name. */
import stexRechtswissenschaft from "../../../../data/catalogs/stex-rechtswissenschaft-po2019.json";
import { programme, type Bundled } from "./entry";

export const STATE_EXAM: readonly Bundled[] = [programme("stateExam", stexRechtswissenschaft)];
