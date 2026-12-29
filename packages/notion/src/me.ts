/** Who the app is in the student's workspace: what it made there and what they made can be told apart, and how large a file may be. */
import { isJson, type NotionClient } from "./client";

export interface Me {
  /** The connection's own user: what the app makes is by it. */
  id: string | null;
  /** The student who connected it. */
  owner: string | null;
  /** The largest file the workspace takes: 5 GB on the Education Plan, 5 MB on the free one. */
  largest: number;
}

export async function readMe(client: NotionClient): Promise<Me> {
  const me = await client.find("users/me");
  const bot = isJson(me?.bot) ? me.bot : {};
  const owner = isJson(bot.owner) && isJson(bot.owner.user) ? bot.owner.user.id : undefined;
  const limit = isJson(bot.workspace_limits) ? bot.workspace_limits.max_file_upload_size_in_bytes : undefined;
  return {
    id: typeof me?.id === "string" ? me.id : null,
    owner: typeof owner === "string" ? owner : null,
    largest: typeof limit === "number" ? limit : Infinity,
  };
}
