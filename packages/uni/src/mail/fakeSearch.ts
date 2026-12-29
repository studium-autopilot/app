/**
 * Test support: which mails a SEARCH finds on the fake server (`fakeServers.ts`): ALL, UNSEEN, FLAGGED, UID, OR, HEADER, FROM, TO, SUBJECT and
 * TEXT, one after another meaning "and". Strings match anywhere, without case, in the decoded header or text, as Cyrus' do. A key
 * it doesn't know throws, so a test sees a command the client shouldn't send.
 */
import type { FakeMail } from "./fakeServers";
import { fetchedMail, headerFields, type Envelope } from "./imapFetch";
import { parseValues } from "./imapParse";
import { byteStringToBytes, utf8Decode } from "./bytes";
import { decodeTransfer } from "./transferEncoding";

const text = (bytes: string): string => utf8Decode(byteStringToBytes(bytes)).toLowerCase();
const people = (list: Envelope["from"]): string => list.map((p) => `${p.name ?? ""} ${p.address}`).join(" ");

export function matchesSearch(mail: FakeMail, criteria: string, inSet: (uid: number, set: string) => boolean): boolean {
  const { envelope } = fetchedMail(1, parseValues({ lines: [`(ENVELOPE ${mail.envelope})`], literals: [] }, 0));
  const fields: Record<string, string> = {
    FROM: people(envelope?.from ?? []).toLowerCase(),
    TO: people(envelope?.to ?? []).toLowerCase(),
    SUBJECT: (envelope?.subject ?? "").toLowerCase(),
  };
  fields.TEXT = [
    ...Object.values(fields),
    ...Object.values(mail.parts).map((part) =>
      utf8Decode(decodeTransfer(byteStringToBytes(part), "quoted-printable")).toLowerCase(),
    ),
  ].join("\n");
  const tokens = criteria.replace(/^CHARSET UTF-8 /, "").match(/"(?:[^"\\]|\\.)*"|\S+/g) ?? [];
  let at = 0;
  const key = (): boolean => {
    const word = tokens[at++] ?? "";
    if (word === "ALL") return true;
    if (word === "UNSEEN") return !mail.flags.includes("\\Seen");
    if (word === "FLAGGED") return mail.flags.includes("\\Flagged");
    if (word === "HEADER") {
      const name = (tokens[at++] ?? "").toLowerCase();
      const wanted = (tokens[at++] ?? "").slice(1, -1).replace(/\\(.)/g, "$1");
      const ids: Record<string, string> = {
        "message-id": envelope?.messageId ?? "",
        "in-reply-to": envelope?.inReplyTo ?? "",
        references: headerFields(byteStringToBytes(mail.parts.HEADER ?? "")).get("references") ?? "",
      };
      return (ids[name] ?? "").includes(wanted);
    }
    if (word === "UID") return inSet(mail.uid, tokens[at++] ?? "");
    if (word === "OR") {
      const [one, other] = [key(), key()];
      return one || other;
    }
    const field = fields[word];
    if (field === undefined) throw new Error(`fake SEARCH key ${word}`);
    return field.includes(text((tokens[at++] ?? "").slice(1, -1).replace(/\\(.)/g, "$1")));
  };
  let found = true;
  while (at < tokens.length) found = key() && found;
  return found;
}
