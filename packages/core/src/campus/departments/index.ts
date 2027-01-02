/**
 * Verified campus directory entries for all 32 non-WiWi departments bundled in `data/catalogs/`.
 * Spread into `CONTACTS`, `STUDY_LINKS`, `PLACES` and `PORTALS`.
 */
import type { Contact, Place, Portal } from "../types";
import { EVTHEOL_KIRCHE_CONTACTS, EVTHEOL_KIRCHE_LINKS, EVTHEOL_KIRCHE_PLACES } from "./evtheolKirche";
import { JURA_STATE_EXAM_CONTACTS } from "./juraStateExamContacts";
import { MATHNAT_BIO_PHY_CONTACTS } from "./mathnatBioPhyContacts";
import { MATHNAT_CHEM_MATH_CONTACTS } from "./mathnatChemMathContacts";
import { MATHNAT_GEO_BIOCHEM_CONTACTS } from "./mathnatGeoBiochemContacts";
import { MATHNAT_INF_PSY_CONTACTS } from "./mathnatInfPsyContacts";
import { MATHNAT_LINKS_A } from "./mathnatLinksA";
import { MATHNAT_LINKS_B } from "./mathnatLinksB";
import { MATHNAT_PLACES, MATHNAT_PORTALS } from "./mathnatPlaces";
import { MEDIZIN_CONTACTS } from "./medizin";
import { MEDIZIN_LINKS, MEDIZIN_PLACES, MEDIZIN_PORTALS } from "./medizinPages";
import {
  MEDIZINTECHNIK_CONTACTS,
  MEDIZINTECHNIK_LINKS,
  MEDIZINTECHNIK_PLACES,
  MEDIZINTECHNIK_PORTALS,
} from "./medizintechnik";
import { PFLEGE_CONTACTS, PFLEGE_LINKS, PFLEGE_PLACES, PFLEGE_PORTALS } from "./pflege";
import { PHIL_ALTERTUM_CONTACTS } from "./philAltertumContacts";
import { PHIL_AOI_CONTACTS } from "./philAoiContacts";
import { PHIL_LINKS_A } from "./philLinksA";
import { PHIL_LINKS_B } from "./philLinksB";
import { PHIL_NEUPHIL_CONTACTS } from "./philNeuphilContacts";
import { PHIL_PHIL_HIST_CONTACTS } from "./philPhilHistContacts";
import { PHIL_PLACES, PHIL_PORTALS } from "./philPlaces";
import { PHIL_RHET_MEWI_CONTACTS } from "./philRhetMewiContacts";
import { PHIL_SPRACH_NEUPHIL_CONTACTS } from "./philSprachNeuphilContacts";
import { WISO_EZW_EKW_CONTACTS } from "./wisoEzwEkwContacts";
import { WISO_OTHER_PLACES, WISO_OTHER_PORTALS } from "./wisoOtherPlaces";
import { WISO_POL_SOZ_CONTACTS } from "./wisoPolSozContacts";
import { WISO_SOCIAL_LINKS } from "./wisoSocialLinks";
import { WISO_THEOL_JURA_CONTACTS } from "./wisoTheolJuraContacts";
import { WISO_THEOL_JURA_LINKS } from "./wisoTheolJuraLinks";

export const DEPARTMENT_CONTACTS: readonly Contact[] = [
  ...MATHNAT_INF_PSY_CONTACTS,
  ...MATHNAT_BIO_PHY_CONTACTS,
  ...MATHNAT_CHEM_MATH_CONTACTS,
  ...MATHNAT_GEO_BIOCHEM_CONTACTS,
  ...WISO_POL_SOZ_CONTACTS,
  ...WISO_EZW_EKW_CONTACTS,
  ...JURA_STATE_EXAM_CONTACTS,
  ...MEDIZIN_CONTACTS,
  ...MEDIZINTECHNIK_CONTACTS,
  ...PFLEGE_CONTACTS,
  ...EVTHEOL_KIRCHE_CONTACTS,
  ...WISO_THEOL_JURA_CONTACTS,
  ...PHIL_NEUPHIL_CONTACTS,
  ...PHIL_SPRACH_NEUPHIL_CONTACTS,
  ...PHIL_PHIL_HIST_CONTACTS,
  ...PHIL_RHET_MEWI_CONTACTS,
  ...PHIL_AOI_CONTACTS,
  ...PHIL_ALTERTUM_CONTACTS,
];

export const DEPARTMENT_LINKS: readonly Portal[] = [
  ...MATHNAT_LINKS_A,
  ...MATHNAT_LINKS_B,
  ...WISO_SOCIAL_LINKS,
  ...WISO_THEOL_JURA_LINKS,
  ...MEDIZIN_LINKS,
  ...MEDIZINTECHNIK_LINKS,
  ...PFLEGE_LINKS,
  ...EVTHEOL_KIRCHE_LINKS,
  ...PHIL_LINKS_A,
  ...PHIL_LINKS_B,
];

export const DEPARTMENT_PLACES: readonly Place[] = [
  ...MATHNAT_PLACES,
  ...WISO_OTHER_PLACES,
  ...MEDIZIN_PLACES,
  ...MEDIZINTECHNIK_PLACES,
  ...PFLEGE_PLACES,
  ...EVTHEOL_KIRCHE_PLACES,
  ...PHIL_PLACES,
];

export const DEPARTMENT_PORTALS: readonly Portal[] = [
  ...MATHNAT_PORTALS,
  ...WISO_OTHER_PORTALS,
  ...MEDIZIN_PORTALS,
  ...MEDIZINTECHNIK_PORTALS,
  ...PFLEGE_PORTALS,
  ...PHIL_PORTALS,
];
