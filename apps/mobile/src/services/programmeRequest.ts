/**
 * "Mein Studiengang fehlt" (Philip, 05.12.): a student whose programme the app doesn't have yet names it before they go on, and
 * the app sends that as a "Fehlt etwas?" request of the kind `programme`. Unlike the sheet's requests this one is kept on the
 * device and sent once there is a connection (Philip: "Save offline and upload once connected"), so naming it is enough to go
 * on: at once when asked, else with the next refresh. Only the programme's name from the university's list (Philip, 12.12.: no
 * typed names) and the app version go out, as from the sheet; nothing in demo mode.
 */
import { listedProgramme, sendSuggestion } from "@studium-autopilot/core";
import type { ProgrammeRequest } from "../data/deviceRepo";
import { setDevice, type Runtime } from "./runtime";

/**
 * The name as it would go out: a programme of the university's list the app has no catalog for. Null for anything else, a name
 * typed before the list existed too, which the student picks again.
 */
export function requestableProgramme(name: string): string | null {
  const programme = listedProgramme(name);
  return programme && programme.inApp === null ? programme.name : null;
}

/**
 * Keeps the request and tries it at once. The same name again, sent or waiting, asks nothing new: going back and forth through
 * the first start sends one request.
 */
export async function askForProgramme(rt: Runtime, name: string): Promise<void> {
  const programme = requestableProgramme(name);
  if (!programme) return;
  if (rt.device.programmeRequest?.programme !== programme)
    await setDevice(rt, "programmeRequest", { programme, sentAt: null });
  await sendProgrammeRequest(rt);
}

/**
 * Sends a waiting request; it keeps waiting without a connection, on the receiver's limit or a server error. A refusal (another
 * 4xx) would come again with the same body, so the request is dropped; the programme stays for its name. A name that isn't
 * requestable, typed in an earlier version that kept it waiting while offline, never goes out: the request is deleted unsent,
 * and the student picks their programme again in Studiengang.
 */
export async function sendProgrammeRequest(rt: Runtime): Promise<void> {
  const waiting = rt.device.programmeRequest;
  const post = rt.deps.postJson;
  if (!waiting || waiting.sentAt !== null || !post || rt.device.demo) return;
  if (!requestableProgramme(waiting.programme)) {
    await setDevice(rt, "programmeRequest", null);
    rt.changed();
    return;
  }
  const result = await sendSuggestion(post, {
    kind: "programme",
    programme: waiting.programme,
    appVersion: rt.deps.appVersion,
  });
  const refused =
    result.kind === "invalid" || (result.kind === "failed" && result.status >= 400 && result.status < 500);
  if (result.kind !== "sent" && !refused) return;
  // Only if no newer name replaced it meanwhile.
  if (rt.device.programmeRequest !== waiting) return;
  const done: ProgrammeRequest = { ...waiting, sentAt: rt.deps.clock.now() };
  await setDevice(rt, "programmeRequest", done);
  rt.changed();
}
