/**
 * What the app hands each call to the server: the student's data goes in three of them only, whose fields `consentFields.test.ts`
 * holds the consent to. A new call, or one that takes more than it does here (the heartbeat a second argument, a new link another
 * field), fails the typecheck: what it carries of the student's studies needs its fields there and words in the consent.
 */
import type { AppHttp, createLinkClient, Credential, LinkClient } from "@studium-autopilot/connector/client";
import { expect, it } from "vitest";

/** Sealed: the snapshot, the documents' text, and the cards. */
interface WithStudentData {
  upload: [Credential, Uint8Array];
  putText: [Credential, Uint8Array];
  putCards: [Credential, Uint8Array];
}

/** The link's credential and key, a proof of the device, a sign-in's token, or the id of something the server named. */
interface WithoutStudentData {
  challenge: [kind?: string];
  link: [
    {
      key: Uint8Array;
      secret: string;
      attestation?: { challenge: string; keyId: string; object: string };
      proof?: { challenge: string; proof: Record<string, unknown> };
      invite?: string;
    },
  ];
  newCode: [Credential, key: Uint8Array];
  checked: [Credential];
  state: [Credential];
  endConnection: [Credential, id: string];
  acknowledge: [Credential, id: string];
  deleteLink: [Credential];
  deck: [Credential, id: string];
  deleteDeck: [Credential, id: string];
  planChange: [Credential, id: string];
  deletePlanChange: [Credential, id: string];
  deleteText: [Credential];
  deleteCards: [Credential];
  approval: [Credential, token: string];
  answerApproval: [Credential, token: string, key: Uint8Array | null];
}

/** What every call sends besides: the address, and which of decks, plan changes, deck deletions, card changes and own pages the app announces. */
type Client = [
  origin: string,
  http: AppHttp,
  decks?: boolean,
  plan?: boolean,
  deletes?: boolean,
  cards?: boolean,
  pages?: boolean,
];

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Known = WithStudentData & WithoutStudentData;
type Changed =
  | {
      [K in keyof LinkClient]: K extends keyof Known
        ? Same<Parameters<LinkClient[K]>, Known[K]> extends true
          ? never
          : K
        : K;
    }[keyof LinkClient]
  | (Same<Parameters<typeof createLinkClient>, Client> extends true ? never : "createLinkClient")
  | (Same<Credential, { linkId: string; secret: string }> extends true ? never : "Credential");
/** Compiles only while every call takes what it does above; else the error names the ones that don't. */
const changed: Record<Changed, never> = {};

it("knows what every call to the server takes", () => {
  expect(changed).toEqual({});
});
