/**
 * Demo mode: a fake university behind the real `Transport` contract and an invented student, for App Review, simulator
 * screenshots and tests. Everything is relative to the injected clock.
 */
import { DEMO_USERNAME } from "./http";

export { createDemoTransport, type DemoNetwork, type DemoTransport } from "./transport";
export { demoUserData } from "./student/userData";
export { demoBoards, type BoardScenario } from "./student/boards";
export { createDemoMailbox } from "./mail/mailbox";
export { demoScenariosOf, type CentralScenario, type DemoScenarios } from "./scenario";
export { demoVariantOf, type DemoVariant } from "./variant";
export { worstCalendar, worstCentralFile } from "./worst";
export { EDGE_NOTICE, edgeCentralFile } from "./edge/central";
export { demoOwnFiles } from "./large/ownFiles";
export { DEMO_USERNAME };

/** True for the user name that switches the app to demo mode ("demo", any case, surrounding spaces ignored). */
export function isDemoUsername(username: string): boolean {
  return username.trim().toLowerCase() === DEMO_USERNAME;
}
