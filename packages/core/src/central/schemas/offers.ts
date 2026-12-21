/**
 * `angebote.json` v1: offers of the university for everyone (talks, library courses, university sport, Welcome Center). Keys
 * stay as the contract names them; `adaptV1/offers.ts` keeps only the talks and turns each into a `StudyEvent`.
 */
import * as v from "valibot";
import { parseClock } from "../../time/berlin";
import type { IsoDate } from "../../time/isoDate";
import {
  clock,
  contractDate,
  entryId,
  flag,
  groupRef,
  isAllowedLink,
  isContractDate,
  optionalLine,
  requiredLine,
  topic,
} from "../fields";
import { parseListFile, type ListParse } from "../listFile";

/** Offers link only to the university's own pages, stricter than `quelle_url` of events. */
const OFFER_LINK_DOMAINS: readonly string[] = ["uni-tuebingen.de"];

const MOMENT = /^(\d{4}-\d{2}-\d{2})(?:T((?:[01]\d|2[0-3]):[0-5]\d))?$/;

/** A registration bound: "JJJJ-MM-TT" or "JJJJ-MM-TTTHH:MM" (wall time) → its day and, if given, the minute. */
const moment = v.pipe(
  v.string("type"),
  v.rawTransform(({ dataset, addIssue, NEVER }) => {
    const match = MOMENT.exec(dataset.value);
    if (!match?.[1] || !isContractDate(match[1])) {
      addIssue({ message: "moment" });
      return NEVER;
    }
    const date: IsoDate = match[1];
    const minute = match[2] ? parseClock(match[2]) : null;
    return minute === null ? { date } : { date, minute };
  }),
);

const registration = v.pipe(
  v.object({ ab: v.optional(moment), bis: v.optional(moment) }, "registration"),
  v.check((r) => !r.ab || !r.bis || r.bis.date >= r.ab.date, "registration-order"),
);

export const v1OfferSchema = v.pipe(
  v.object(
    {
      id: entryId,
      kategorie: v.picklist(["vortrag", "ub", "sport", "welcome"], "category"),
      reihe: requiredLine(80),
      titel: requiredLine(120),
      datum: contractDate,
      von: v.optional(clock),
      bis: v.optional(clock),
      ort: optionalLine(120),
      online: flag,
      url: v.pipe(
        v.string("type"),
        v.check((value: string) => isAllowedLink(value, OFFER_LINK_DOMAINS), "link"),
      ),
      anmeldung: v.optional(registration),
      gruppe: groupRef,
      thema: topic,
    },
    "not-object",
  ),
  v.check((offer) => offer.bis === undefined || (offer.von !== undefined && offer.bis > offer.von), "end-before-start"),
);

export type V1Offer = v.InferOutput<typeof v1OfferSchema>;

export function parseOffersFile(json: unknown): ListParse<V1Offer> {
  return parseListFile(json, { key: "angebote", maxEntries: 1000, entry: v1OfferSchema });
}
