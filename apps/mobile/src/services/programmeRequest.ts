/**
 * "Mein Studiengang fehlt" (Philip, 05.12.): a student whose programme the app doesn't have yet names it before they go on, and
 * the app sends that as a "Fehlt etwas?" request of the kind `programme`. Unlike the sheet's requests this one is kept on the
 * device and sent once there is a connection (Philip: "Save offline and upload once connected"), so naming it is enough to go
 * on: at once when asked, else with the next refresh. Only the programme's name from the university's list (Philip, 12.12.: no
 * typed names) and the app version go out, as from the sheet; nothing in demo mode.
 */
import { isOtherProgramme, listedProgramme, sendSuggestion } from "@studium-autopilot/core";
import type { ProgrammeRequest } from "../data/deviceRepo";
import { setDevice, type AppStoreDeps, type Runtime } from "./runtime";

/**
 * The name as it would go out: a programme of the university's list the app has no catalog for. Null for anything else, a name
 * typed before the list existed too, which the student picks again.
 */
export function requestableProgramme(name: string): string | null {
  const programme = listedProgramme(name);
  return programme && programme.inApp === null ? programme.name : null;
}

/**
 * The stored request as a launch takes it. In the Windows app one from before it had "Fehlt etwas?" counts as refused: the
 * student was never told that it goes out, so it stays on the PC, and naming the programme again sends it.
 */
export function requestAtStart(
  request: ProgrammeRequest | null,
  { olderRequestsStay }: Pick<AppStoreDeps, "olderRequestsStay">,
): ProgrammeRequest | null {
  if (!olderRequestsStay || !request || request.told || request.sentAt !== null) return request;
  return { ...request, refused: true };
}

/**
 * Keeps the request and tries it at once. The same name again, sent or waiting, asks nothing new: going back and forth through
 * the first start sends one request. A fresh choice after a terminal refusal clears the refusal marker and tries again.
 */
export async function askForProgramme(rt: Runtime, name: string): Promise<void> {
  const programme = requestableProgramme(name);
  if (!programme) return;
  if (rt.device.programmeRequest?.programme !== programme || rt.device.programmeRequest.refused)
    await setDevice(rt, "programmeRequest", {
      programme,
      sentAt: null,
      ...(rt.deps.olderRequestsStay ? { told: true } : {}),
    });
  await sendProgrammeRequest(rt);
}

/**
 * Sends a waiting request while the student is still on "Mein Studiengang fehlt"; it keeps waiting without a connection, on a
 * timeout (408), the receiver's limit (429) or a server error (5xx). A non-retryable 4xx refusal (or invalid body) marks the
 * request refused so the chosen name stays on the device without retrying or claiming it was sent. A listed programme the app
 * now bundles is kept for its displayed name without sending; an unlisted name typed in an earlier version is deleted unsent
 * so the student picks again in Studiengang.
 */
export async function sendProgrammeRequest(rt: Runtime): Promise<void> {
  const waiting = rt.device.programmeRequest;
  const post = rt.deps.postJson;
  if (!waiting || waiting.sentAt !== null || waiting.refused || !post || rt.device.demo) return;
  if (!isOtherProgramme(rt.user.profile)) return;
  const listed = listedProgramme(waiting.programme);
  if (!listed) {
    await setDevice(rt, "programmeRequest", null);
    rt.changed();
    return;
  }
  if (listed.inApp !== null) return;
  const result = await sendSuggestion(post, {
    kind: "programme",
    programme: listed.name,
    appVersion: rt.deps.appVersion,
  });
  const refused =
    result.kind === "invalid" ||
    (result.kind === "failed" && result.status >= 400 && result.status < 500 && result.status !== 408);
  if (result.kind !== "sent" && !refused) return;
  // Only if no newer name replaced it meanwhile.
  if (rt.device.programmeRequest !== waiting) return;
  const next: ProgrammeRequest = refused
    ? { programme: waiting.programme, sentAt: null, refused: true }
    : { programme: waiting.programme, sentAt: rt.deps.clock.now() };
  await setDevice(rt, "programmeRequest", next);
  rt.changed();
}
