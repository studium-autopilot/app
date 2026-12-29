/**
 * The tool list, in a fixed order so clients can cache it (a new tool goes last), as advertised: name, title, description, flat
 * input and output schemas and honest annotations: the reading tools read only and are idempotent (Claude's plan mode blocks tools
 * without that), `send_flashcards` declares its own. `overview` is the entry point that clients deferring tool loading keep loaded.
 * `send_flashcards` is listed only for an access with an inbox, which a token has when its link's app announced it shows sent decks
 * (`access.ts`): a link of an app that doesn't (1.0.0) and the dev token get the reading tools and instructions, byte for byte as
 * before the tool existed. A link whose app also applies Lernplan changes gets `update_study_plan` tenth and `study_plan`'s variant
 * in its place; a deck link without that keeps its nine tools byte for byte. A plan link whose app also deletes decks gets
 * `delete_flashcards` eleventh, the plan tier before it byte for byte. One whose app also uploads its cards gets `flashcards` and
 * `update_flashcards` after those, and a `send_flashcards` that takes longer decks and several at once; one whose app also takes changes of the student's own pages
 * `pages`, `save_page` and `add_page_entries` after those. A link with a text pack
 * gets the two text tools last, whatever its tier, and one whose app also answers file requests `get_document` after them.
 */
import { PAGE_INSTRUCTIONS } from "../boards/boardText";
import { addPageEntries, savePage } from "../boards/saveTool";
import { pages } from "../boards/readTool";
import { CARD_INSTRUCTIONS } from "../cards/cardText";
import { flashcards } from "../cards/readTool";
import { updateFlashcards } from "../cards/updateTool";
import { getDocument } from "../file/fileTool";
import { sendFlashcards, sendFlashcardsQueued } from "../inbox/sendTool";
import { deleteFlashcards } from "../plan/deleteTool";
import { updateStudyPlan } from "../plan/updateTool";
import type { Access } from "../store";
import { DECK_INSTRUCTIONS, INSTRUCTIONS } from "../text";
import { readDocument, searchDocuments } from "../text/textTools";
import { TEXT_INSTRUCTIONS } from "../text/toolText";
import { dates } from "./dates";
import { documents } from "./documents";
import { mensa } from "./mensa";
import { overview } from "./overview";
import { inputSchema } from "./params";
import { studyPlan, studyPlanWithChapters } from "./studyPlan";
import { studyProgress } from "./studyProgress";
import { timetable } from "./timetable";
import { todos } from "./todos";
import { hintsOf, type Endpoint, type ToolDefinition } from "./types";

export const READING_TOOLS: readonly ToolDefinition[] = [
  overview,
  timetable,
  dates,
  studyProgress,
  studyPlan,
  documents,
  todos,
  mensa,
];
export const TOOLS: readonly ToolDefinition[] = [...READING_TOOLS, sendFlashcards];
export const PLAN_TOOLS: readonly ToolDefinition[] = [
  ...TOOLS.map((tool) => (tool === studyPlan ? studyPlanWithChapters : tool)),
  updateStudyPlan,
];
export const DELETE_TOOLS: readonly ToolDefinition[] = [...PLAN_TOOLS, deleteFlashcards];
export const CARD_TOOLS: readonly ToolDefinition[] = [
  ...DELETE_TOOLS.map((tool) => (tool === sendFlashcards ? sendFlashcardsQueued : tool)),
  flashcards,
  updateFlashcards,
];
export const PAGE_TOOLS: readonly ToolDefinition[] = [...CARD_TOOLS, pages, savePage, addPageEntries];

export const TEXT_TOOLS: readonly ToolDefinition[] = [searchDocuments, readDocument];

const READING: Endpoint = { tools: READING_TOOLS, instructions: INSTRUCTIONS, cacheScope: "private" };
const SENDING: Endpoint = { tools: TOOLS, instructions: DECK_INSTRUCTIONS, cacheScope: "private" };
const PLANNING: Endpoint = { tools: PLAN_TOOLS, instructions: DECK_INSTRUCTIONS, cacheScope: "private" };
const DELETING: Endpoint = { tools: DELETE_TOOLS, instructions: DECK_INSTRUCTIONS, cacheScope: "private" };
const CARDS: Endpoint = {
  tools: CARD_TOOLS,
  instructions: DECK_INSTRUCTIONS + CARD_INSTRUCTIONS,
  cacheScope: "private",
};

const PAGES: Endpoint = {
  tools: PAGE_TOOLS,
  instructions: DECK_INSTRUCTIONS + CARD_INSTRUCTIONS + PAGE_INSTRUCTIONS,
  cacheScope: "private",
};

/** A tier with the text tools after its own and their sentence after its instructions; the tier itself stays byte for byte. */
const withText = (tier: Endpoint): Endpoint => ({
  ...tier,
  tools: [...tier.tools, ...TEXT_TOOLS],
  instructions: tier.instructions + TEXT_INSTRUCTIONS,
});
const TIERS = new Map<Endpoint, Endpoint>(
  [READING, SENDING, PLANNING, DELETING, CARDS, PAGES].map((tier) => [tier, withText(tier)]),
);
/** A text tier with `get_document` last; its instructions and other tools stay byte for byte (the tool's description says when). */
const FILE_TIERS = new Map<Endpoint, Endpoint>(
  [...TIERS.values()].map((tier) => [tier, { ...tier, tools: [...tier.tools, getDocument] }]),
);

/**
 * The student's endpoint: what a token gets, for `createConnector` and a handler built outside it (dev mode's demo token). The plan
 * tier needs the inbox too: the consent that allows Lernplan changes includes decks, so a plan link without one isn't made. A link
 * that stored a text pack gets `search_documents` and `read_document` after its tier's tools (`text/textTools.ts`), and if its app
 * answers file requests `get_document` after those (`file/fileTool.ts`): the ids come from the text tools.
 */
export const PERSONAL = {
  endpoint: (access: Access | null): Endpoint => {
    const planning = access?.deletes ? (access.cards ? (access.pages ? PAGES : CARDS) : DELETING) : PLANNING;
    const tier = access?.deck ? (access.plan ? planning : SENDING) : READING;
    if (!access?.text) return tier;
    const text = TIERS.get(tier) as Endpoint;
    return access.file ? (FILE_TIERS.get(text) as Endpoint) : text;
  },
} as const;

export function advertisedTools(tools: readonly ToolDefinition[]): Record<string, unknown>[] {
  return tools.map((tool) => {
    const hints = hintsOf(tool);
    return {
      name: tool.name,
      title: tool.title,
      description: tool.description,
      inputSchema: inputSchema(tool.params),
      outputSchema: tool.outputSchema,
      annotations: {
        title: tool.title,
        readOnlyHint: hints.readOnly,
        destructiveHint: hints.destructive,
        idempotentHint: hints.idempotent,
        openWorldHint: tool.openWorld === true,
      },
      ...(tool.alwaysLoad ? { _meta: { "anthropic/alwaysLoad": true } } : {}),
    };
  });
}
