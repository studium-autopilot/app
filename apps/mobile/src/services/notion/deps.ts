/** What the Notion link needs from the platform (`AppStoreDeps.notion`). Absent: this build has none and says where it is. */
import type { NotionFetch } from "../../native/notionHttp";

export interface NotionDeps {
  /** Our server, which adds the client secret to the sign-in (`https://mcp.studium-autopilot.de`). */
  origin: string;
  fetch: NotionFetch;
  /** Opens the sign-in in the browser, where the student may be signed in to Notion already. */
  open(url: string): Promise<void>;
  /** The stand-in Notion of the harness and the tests: demo mode may use it, never the student's real one. */
  standIn?: boolean;
}
