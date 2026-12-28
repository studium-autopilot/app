/** Test support: every field the app sends for the assistant, by type (`consentNames.ts`, `consentFields.test.ts`). */
import type { AgentCard, AgentCardsIndex, AgentSnapshot } from "@studium-autopilot/core";
import type { TextSource } from "@studium-autopilot/connector/client";

type Plain = string | number | boolean | null | undefined;
/** A type's fields as dotted paths: objects by their keys, lists by their items, a list of plain values or page ranges as one. */
type FieldsOf<T, P extends string = ""> = [NonNullable<T>] extends [
  Plain | readonly Plain[] | readonly (readonly number[])[],
]
  ? P
  : NonNullable<T> extends readonly (infer Item)[]
    ? FieldsOf<Item, P>
    : {
        [K in keyof NonNullable<T> & string]-?: FieldsOf<NonNullable<T>[K], P extends "" ? K : `${P}.${K}`>;
      }[keyof NonNullable<T> & string];
/** The fields of every member of a union, not only those they share. */
type FieldsOfEach<T> = T extends unknown ? FieldsOf<T> : never;
type CardField = FieldsOf<Omit<AgentCard, "text">> | `text.${FieldsOfEach<AgentCard["text"]>}`;
/** Everything about the student that leaves the device for the assistant: the snapshot, the documents' text and the cards. */
export type SentField =
  | FieldsOf<AgentSnapshot>
  | `text.${FieldsOf<TextSource>}`
  | `card.${CardField}`
  | `cardIndex.${FieldsOf<AgentCardsIndex>}`;
