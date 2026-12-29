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
type AgentBoard = NonNullable<AgentSnapshot["boards"]>[number];
/** A page's layout and an entry's values, whose fields the student's assistant names, each as one. */
type BoardField = FieldsOf<
  Omit<AgentBoard, "layout" | "latest"> & { layout: string; latest: { log: string; date: string; values: string } }
>;
export const WHOLE_FIELDS: ReadonlySet<string> = new Set<SentField>(["boards.layout", "boards.latest.values"]);
/** Everything about the student that leaves the device for the assistant: the snapshot, the documents' text and the cards. */
export type SentField =
  | FieldsOf<Omit<AgentSnapshot, "boards">>
  | `boards.${BoardField}`
  | `text.${FieldsOf<TextSource>}`
  | `card.${CardField}`
  | `cardIndex.${FieldsOf<AgentCardsIndex>}`;
