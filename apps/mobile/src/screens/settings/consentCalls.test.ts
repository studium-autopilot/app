/** The app sends the student's data to the server in two calls only, whose fields `consentFields.test.ts` holds the consent to. */
import { createLinkClient, type LinkClient } from "@studium-autopilot/connector/client";
import { expect, it } from "vitest";

/**
 * What each call to the server carries of the student's studies. The others carry the link's credential and key, a proof of the
 * device, or the id of a connection, a deck or a change the server named; the app uploads no file. A call that carries more
 * needs its fields in `consentFields.test.ts` (`SentField`) and words in the consent.
 */
const CARRIES = {
  upload: "snapshot",
  putText: "text",
  challenge: null,
  link: null,
  newCode: null,
  checked: null,
  state: null,
  endConnection: null,
  acknowledge: null,
  deleteLink: null,
  deck: null,
  deleteDeck: null,
  planChange: null,
  deletePlanChange: null,
  deleteText: null,
  approval: null,
  answerApproval: null,
} as const satisfies Record<keyof LinkClient, "snapshot" | "text" | null>;

it("says of every call to the server what it carries", () => {
  const client = createLinkClient("https://connector.test", () => Promise.resolve(null));
  expect(Object.keys(CARRIES).sort()).toEqual(Object.keys(client).sort());
});
