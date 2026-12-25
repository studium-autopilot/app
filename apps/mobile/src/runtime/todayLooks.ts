/** The three designs of Heute on a phone. */
export type TodayLook = "plakat" | "zifferblatt" | "wandtafel";

/** Philip tries all three and then chooses; the other two and `LOOK_TRIAL` go with that. */
export const TODAY_LOOK: TodayLook = "plakat";
/** Whether Einstellungen offers the three designs and Heute shows the chosen one: only ever on in a build of Philip's own. */
export const LOOK_TRIAL: boolean = true;

export const TODAY_LOOKS: readonly { key: TodayLook; label: string }[] = [
  { key: "plakat", label: "Plakat" },
  { key: "zifferblatt", label: "Zifferblatt" },
  { key: "wandtafel", label: "Wandtafel" },
];
