/**
 * The IMAP commands every mail operation is made of: opening a folder, UID SEARCH, FETCH. Expected outcomes are values; an answer
 * these readers don't know throws `MailProtocolError`, so it becomes `unknown`, never an empty list.
 */
import { MailProtocolError } from "./failure";
import { fetchedMail, type FetchedMail } from "./imapFetch";
import { codeWord, numberOf } from "./imapParse";
import { quoteMailbox, type ImapConnection, type ImapReply } from "./imapConnection";

export function expectOk(reply: ImapReply, name: string): void {
  if (reply.status !== "OK")
    throw new MailProtocolError(`${name} ${reply.status}${codeWord(reply.code) ? ` ${codeWord(reply.code)}` : ""}`);
}

/** "3,5:9,12" for a set of UIDs. */
export function uidSet(uids: readonly number[]): string {
  const sorted = [...new Set(uids)].sort((a, b) => a - b);
  const ranges: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const from = sorted[i] ?? 0;
    let to = from;
    while (sorted[i + 1] === to + 1) to = sorted[++i] ?? to;
    ranges.push(from === to ? String(from) : `${from}:${to}`);
  }
  return ranges.join(",");
}

/** SELECT or EXAMINE unless the folder is open in a fitting mode; the number of mails, or null when there is no such folder. */
export async function select(connection: ImapConnection, name: string, readOnly: boolean): Promise<number | null> {
  const open = connection.selected;
  if (open && open.name === name && (readOnly || !open.readOnly)) return open.exists;
  connection.selected = null;
  const reply = await connection.command(
    `${readOnly ? "EXAMINE" : "SELECT"} ${quoteMailbox(name)}`,
    readOnly ? "EXAMINE" : "SELECT",
  );
  if (reply.status === "NO") return null;
  expectOk(reply, readOnly ? "EXAMINE" : "SELECT");
  const exists = reply.data.find((data) => data.name === "EXISTS")?.number;
  if (exists === undefined || exists === null) throw new MailProtocolError("SELECT without EXISTS");
  const validity = reply.codes.map((code) => /^UIDVALIDITY (\d{1,10})$/i.exec(code)?.[1]).find(Boolean);
  connection.selected = { name, readOnly, exists, generation: Number(validity ?? 0) };
  return exists;
}

export async function search(connection: ImapConnection, criteria: string | readonly string[]): Promise<number[]> {
  const [first = "", ...rest] = typeof criteria === "string" ? [criteria] : criteria;
  const reply = await connection.command([`UID SEARCH ${first}`, ...rest], "UID SEARCH");
  expectOk(reply, "UID SEARCH");
  const found = reply.data.filter((data) => data.name === "SEARCH");
  if (!found.length) throw new MailProtocolError("UID SEARCH without SEARCH");
  return found.flatMap((data) => data.values.map(numberOf).filter((uid): uid is number => uid !== null));
}

export async function fetch(
  connection: ImapConnection,
  set: string,
  items: string,
  byUid = true,
): Promise<FetchedMail[]> {
  const name = byUid ? "UID FETCH" : "FETCH";
  const reply = await connection.command(`${name} ${set} (${items})`, name);
  expectOk(reply, name);
  return reply.data
    .filter((data) => data.name === "FETCH" && data.number !== null)
    .map((data) => fetchedMail(data.number ?? 0, data.values));
}
