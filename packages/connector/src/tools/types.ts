/** A tool: what it advertises (name, texts, parameters, output schema, hints) and what it does with the arguments it read. */
import type { Clock } from "@studium-autopilot/core";
import type { OpenCardPack } from "../cards/readCardPack";
import type { MensaSource } from "../mensa";
import type { FileAccess } from "../file/fileAccess";
import type { CentralSource } from "../open/central";
import type { DeckSender, PlanWriter, SnapshotLoad, SnapshotRecord } from "../store";
import type { OpenTextPack } from "../text/readTextPack";
import type { Arguments, Params } from "./params";
import type { ToolOutcome } from "./result";

export interface ToolContext {
  clock: Clock;
  mensa: MensaSource;
  /** The central data, for the public tools. */
  central: CentralSource;
}

export interface PersonalContext extends ToolContext {
  record: SnapshotRecord;
}

/** A tool that sends: the inbox of the token's link, never its snapshot. Only an access with an inbox is offered such a tool. */
export interface SendContext extends ToolContext {
  inbox: DeckSender;
}

/**
 * A tool of the Lernplan: the snapshot and the plan inbox of the token's link. Only an access with a plan inbox is offered such a
 * tool (`registry.ts`).
 */
export interface PlanContext extends PersonalContext {
  plan: PlanWriter;
}

/**
 * A tool of the documents' text: the link's text pack opened, and the snapshot only if the tool needs it (a module's name to
 * resolve). Only an access with a text pack is offered such a tool (`registry.ts`).
 */
export interface TextContext extends ToolContext {
  pack: OpenTextPack;
  snapshot(): Promise<SnapshotLoad>;
}

/**
 * `get_document`: the text pack, whose directory names the documents and their pages, and the file access of the token's link. Only
 * an access with both is offered it (`registry.ts`).
 */
export interface FileContext extends TextContext {
  file: FileAccess;
}

/**
 * A tool of the student's flashcards: the link's card pack opened, the queue its changes go into, and the snapshot only if the tool
 * needs it (a module's name to resolve). Only an access with a card pack and a queue is offered such a tool (`registry.ts`).
 */
export interface CardsContext extends ToolContext {
  pack: OpenCardPack;
  plan: PlanWriter;
  snapshot(): Promise<SnapshotLoad>;
}

/**
 * MCP's annotations, what a client may assume of a call (Claude's plan mode blocks tools that don't say they only read). The
 * reading tools share `READ_ONLY`; a tool that writes declares its own.
 */
export interface ToolHints {
  readOnly: boolean;
  destructive: boolean;
  idempotent: boolean;
}

export const READ_ONLY: ToolHints = { readOnly: true, destructive: false, idempotent: true };

interface ToolBase {
  name: string;
  title: string;
  description: string;
  params: Params;
  outputSchema: Record<string, unknown>;
  /** It reaches beyond the student's data (the Studierendenwerk's feed). */
  openWorld?: boolean;
  /** The entry tool: clients that defer tool loading keep it loaded. */
  alwaysLoad?: boolean;
}

type Plain = { sends?: undefined; plans?: undefined; texts?: undefined; files?: undefined; cards?: undefined };

export type ToolDefinition =
  | (ToolBase & Plain & { personal: true; run(args: Arguments, context: PersonalContext): ToolOutcome })
  /** A tool of the student's endpoint that writes: it declares its hints and gets the inbox, not the snapshot. */
  | (ToolBase &
      Omit<Plain, "sends"> & {
        personal: true;
        sends: true;
        hints: ToolHints;
        run(args: Arguments, context: SendContext): Promise<ToolOutcome>;
      })
  /** A tool of the student's endpoint that reads the snapshot and the plan inbox, and may write to the inbox. */
  | (ToolBase &
      Omit<Plain, "plans"> & {
        personal: true;
        plans: true;
        hints: ToolHints;
        run(args: Arguments, context: PlanContext): Promise<ToolOutcome>;
      })
  /** A tool of the student's endpoint that reads the documents' text; it opens the snapshot only when it must. */
  | (ToolBase &
      Omit<Plain, "texts"> & {
        personal: true;
        texts: true;
        run(args: Arguments, context: TextContext): Promise<ToolOutcome>;
      })
  /** `get_document`: the documents' text names the file, which comes from the student's device. */
  | (ToolBase &
      Omit<Plain, "texts" | "files"> & {
        personal: true;
        texts: true;
        files: true;
        run(args: Arguments, context: FileContext): Promise<ToolOutcome>;
      })
  /** A tool of the student's flashcards, which reads the card pack and may write to the queue: it declares its hints. */
  | (ToolBase &
      Omit<Plain, "cards"> & {
        personal: true;
        cards: true;
        hints: ToolHints;
        run(args: Arguments, context: CardsContext): Promise<ToolOutcome>;
      })
  | (ToolBase & Plain & { personal: false; run(args: Arguments, context: ToolContext): Promise<ToolOutcome> });

/**
 * What an MCP endpoint offers a request: its tools in order, its instructions, and with whom a client may share both. The student's
 * endpoint answers per link (`tools/registry.ts`), so its lists are `private`; the public one's are the same for everyone.
 */
export interface Endpoint {
  tools: readonly ToolDefinition[];
  instructions: string;
  cacheScope: "public" | "private";
}

/** What a tool tells clients about its calls: its own hints if it declares them, else `READ_ONLY`. */
export const hintsOf = (tool: ToolDefinition): ToolHints =>
  tool.sends || tool.plans || tool.cards ? tool.hints : READ_ONLY;
