/**
 * The web harness's scenarios on top of a demo: states the demo never reaches by itself, each behind a
 * switch of its own, so the normal demo App Review and the screenshots see stays as it is. Only the web build's `expoDeps.web.ts`
 * reads the switches (`saCentral`, `saMensa`, `saMail`, `saReminder`); the device's never does.
 */

import { BOARD_SCENARIOS, type BoardScenario } from "./student/boards";

/** The central data after the demo's first sync: the emergency stop set (`paused`), or the manifest unreadable (`stale`). */
export const CENTRAL_SCENARIOS = ["paused", "stale"] as const;
export type CentralScenario = (typeof CENTRAL_SCENARIOS)[number];

/**
 * The Studierendenwerk's feed: HTTP 503 for every canteen (`down`), a body that isn't the feed (`broken`), or the plan with two
 * entries the reader can't read (`partial`). `break`: the overview of opening hours closes every canteen from two days ago until
 * the day after tomorrow, while the feed still lists those days, as over Christmas 2026.
 */
export const MENSA_SCENARIOS = ["down", "broken", "partial", "break"] as const;
export type MensaScenario = (typeof MENSA_SCENARIOS)[number];

/**
 * The demo Postfach: sending takes 3 s (`slow`), sends without the copy under Gesendet (`no-copy`) or is refused (`fails`, for its
 * recipient `wrong-recipient`, for its size `too-large`); no mails at all (`empty`), one (`one`) or 500 (`many`); the normal mails
 * and one more with a mailto link and no sender (`edge`). Lists and mails load but searching, changing and sending find no
 * network (`offline`); deleting loses the connection after the server moved the mail (`lost`), finds that another device deleted
 * it first (`gone`) or finds no trash (`no-trash`).
 */
export const MAIL_SCENARIOS = [
  "slow",
  "no-copy",
  "fails",
  "wrong-recipient",
  "too-large",
  "empty",
  "one",
  "many",
  "edge",
  "offline",
  "lost",
  "gone",
  "no-trash",
] as const;
export type MailScenario = (typeof MAIL_SCENARIOS)[number];

export interface DemoScenarios {
  central?: CentralScenario;
  mensa?: MensaScenario;
  mail?: MailScenario;
  /** `saReminder=1`: Heute shows its card asking to link an assistant, which the demo otherwise never shows. */
  reminder?: true;
  /** `saBoards=thesis,gym`: pages an assistant made (`student/boards.ts`). */
  boards?: readonly BoardScenario[];
}

const oneOf = <T extends string>(allowed: readonly T[], value: string | null): T | null =>
  value !== null && (allowed as readonly string[]).includes(value) ? (value as T) : null;

/**
 * The scenarios a page's query asks for (`saCentral`, `saMensa`, `saMail`, `saReminder`), unknown values left out; null for none. `saCentral`'s
 * `bundled` is not a demo scenario (it serves the first start the bundled central data, `expoDeps.web.ts`), so it is left out too.
 */
export function demoScenariosOf(query: (name: string) => string | null): DemoScenarios | null {
  const central = oneOf(CENTRAL_SCENARIOS, query("saCentral"));
  const mensa = oneOf(MENSA_SCENARIOS, query("saMensa"));
  const mail = oneOf(MAIL_SCENARIOS, query("saMail"));
  const reminder = query("saReminder") === "1";
  const boards = (query("saBoards") ?? "").split(",").flatMap((name) => oneOf(BOARD_SCENARIOS, name) ?? []);
  if (!central && !mensa && !mail && !reminder && !boards.length) return null;
  return {
    ...(central ? { central } : {}),
    ...(mensa ? { mensa } : {}),
    ...(mail ? { mail } : {}),
    ...(reminder ? { reminder: true as const } : {}),
    ...(boards.length ? { boards } : {}),
  };
}
