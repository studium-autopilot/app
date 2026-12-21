/**
 * The registration windows the fixture hides for the finished student (docs/demo.md › Finished study), so Anmeldungen is empty.
 * The app shows every student the windows of passed modules and of no module (`isRelevantEvent`), and those of the ILIAS groups
 * they are in: among these are the tutorial sign-ups of five modules this student passed. Whether a student who is done should
 * see them at all is an open product question; hiding them all is the fixture's choice, not the app's. The central ones are read
 * from the bundled snapshot with the app's own reader, so the ids are the ones the app stores; the ILIAS group's is the id its
 * reader gives the S100 tutorial's sign-up.
 */
import { readCentralFile, type CentralFileName, type StudyEvent } from "@studium-autopilot/core";
import angebote from "../../data/central-v1/angebote.json";
import termine from "../../data/central-v1/termine.json";
import { s100Tutorial } from "../ilias/coursesBasics";

// The ids and windows don't depend on teaching days.
const teaching = () => true;

function eventsOf(
  name: Extract<CentralFileName, "termine.json" | "angebote.json">,
  json: unknown,
): readonly StudyEvent[] {
  const read = readCentralFile(name, json, teaching);
  return read.ok ? read.data : [];
}

/** The ids of every registration window in the snapshot's `termine.json` and `angebote.json`, and of the tutorial group's. */
export function doneHiddenEvents(): string[] {
  const central = [...eventsOf("termine.json", termine), ...eventsOf("angebote.json", angebote)];
  return [
    ...central.filter((event) => event.registration !== undefined).map((event) => event.id),
    `ilias:grp/${s100Tutorial().ref}/registration`,
  ];
}
