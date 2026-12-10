/**
 * Demo mode: a fake university behind the real `Transport` contract and an invented student, for App Review, simulator
 * screenshots and tests. Everything is relative to the injected clock. Spec: docs/demo.md.
 */
import { DEMO_USERNAME } from "./http";

export { createDemoTransport, type DemoNetwork, type DemoTransport, type DemoTransportOptions } from "./transport";
export type { DocumentRevision } from "./documents/files";
export { demoUserData, type DemoUserData } from "./student/userData";
export type { DemoDeck } from "./student/decks";
export { createDemoMailbox } from "./mail/mailbox";
export { demoScenariosOf, type CentralScenario, type DemoScenarios, type MailScenario, type MensaScenario } from "./scenario";
export { demoVariantOf, EDGE_DEMO, LARGE_DEMO, NORMAL_DEMO, type DemoVariant } from "./variant";
export { WORST_FIRST_NAMES, worstCalendar, worstCentralFile } from "./worst";
export { EDGE_NOTICE, edgeCentralFile } from "./edge/central";
export { demoOwnFiles, type DemoOwnFile } from "./large/ownFiles";
export { DEMO_USERNAME };

/** True for the user name that switches the app to demo mode ("demo", any case, surrounding spaces ignored). */
export function isDemoUsername(username: string): boolean {
  return username.trim().toLowerCase() === DEMO_USERNAME;
}
